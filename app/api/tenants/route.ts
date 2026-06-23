import { NextRequest } from "next/server";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { successResponse, errorResponse } from "@/lib/api-response";
import { UserRole } from "@prisma/client";
import { slugify } from "@/lib/utils";

async function requireSuperAdmin() {
  const session = await getSession();
  if (!session || session.role !== UserRole.SUPER_ADMIN) {
    return { error: errorResponse("Forbidden.", 403) };
  }
  return { error: null };
}

const createTenantSchema = z.object({
  name: z.string().min(2).max(120),
  slug: z.string().min(2).max(60).optional(),
  planId: z.string().uuid(),
  ownerEmail: z.string().email(),
  ownerPassword: z.string().min(8),
});

export async function GET() {
  const { error } = await requireSuperAdmin();
  if (error) return error;

  const tenants = await prisma.tenant.findMany({
    orderBy: { createdAt: "desc" },
    include: { plan: { select: { name: true } }, _count: { select: { users: true } } },
  });

  return successResponse(tenants);
}

export async function POST(request: NextRequest) {
  const { error } = await requireSuperAdmin();
  if (error) return error;

  const body: unknown = await request.json().catch(() => null);
  const parsed = createTenantSchema.safeParse(body);

  if (!parsed.success) {
    return errorResponse(parsed.error.issues[0]?.message ?? "Invalid input.", 422);
  }

  const { name, planId, ownerEmail, ownerPassword } = parsed.data;
  const slug = parsed.data.slug ?? slugify(name);

  // Check slug uniqueness
  const existing = await prisma.tenant.findUnique({ where: { slug } });
  if (existing) {
    return errorResponse(`Slug "${slug}" is already taken.`, 409);
  }

  // Check plan exists
  const plan = await prisma.plan.findUnique({ where: { id: planId } });
  if (!plan) {
    return errorResponse("Plan not found.", 404);
  }

  // Use a transaction so the tenant + owner are created atomically
  const tenant = await prisma.$transaction(async (tx) => {
    const newTenant = await tx.tenant.create({
      data: { name, slug, planId },
    });

    await tx.user.create({
      data: {
        email: ownerEmail,
        password: await bcrypt.hash(ownerPassword, 12),
        role: UserRole.OWNER,
        tenantId: newTenant.id,
      },
    });

    return newTenant;
  });

  return successResponse(tenant, 201);
}
