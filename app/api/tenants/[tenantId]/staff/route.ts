import { NextRequest } from "next/server";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { successResponse, errorResponse } from "@/lib/api-response";
import { UserRole } from "@prisma/client";

async function authoriseOwner(tenantId: string) {
  const session = await getSession();
  if (!session) return { session: null, error: errorResponse("Unauthorized.", 401) };
  // Only OWNER (or SUPER_ADMIN) may manage staff
  if (
    session.role !== UserRole.SUPER_ADMIN &&
    (session.role !== UserRole.OWNER || session.tenantId !== tenantId)
  ) {
    return { session: null, error: errorResponse("Forbidden.", 403) };
  }
  return { session, error: null };
}

// GET /api/tenants/[tenantId]/staff
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ tenantId: string }> }
) {
  const { tenantId } = await params;
  const { error } = await authoriseOwner(tenantId);
  if (error) return error;

  const staff = await prisma.user.findMany({
    where: { tenantId },
    orderBy: { createdAt: "asc" },
    select: { id: true, email: true, name: true, role: true, createdAt: true },
  });

  return successResponse(staff);
}

const createStaffSchema = z.object({
  email: z.string().email(),
  name: z.string().min(2).max(80).optional().or(z.literal("")),
  password: z.string().min(8),
});

// POST /api/tenants/[tenantId]/staff
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ tenantId: string }> }
) {
  const { tenantId } = await params;
  const { error } = await authoriseOwner(tenantId);
  if (error) return error;

  const body: unknown = await request.json().catch(() => null);
  const parsed = createStaffSchema.safeParse(body);
  if (!parsed.success) return errorResponse(parsed.error.issues[0]?.message ?? "Invalid input.", 422);

  const { email, name, password } = parsed.data;

  const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (existing) return errorResponse("A user with this email already exists.", 409);

  const staffMember = await prisma.user.create({
    data: {
      email,
      name: name || null,
      password: await bcrypt.hash(password, 12),
      role: UserRole.STAFF,
      tenantId,
    },
    select: { id: true, email: true, name: true, role: true },
  });

  return successResponse(staffMember, 201);
}

const deleteStaffSchema = z.object({
  userId: z.string().uuid(),
});

// DELETE /api/tenants/[tenantId]/staff
// Body: { userId }
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ tenantId: string }> }
) {
  const { tenantId } = await params;
  const { session, error } = await authoriseOwner(tenantId);
  if (error) return error;

  const body: unknown = await request.json().catch(() => null);
  const parsed = deleteStaffSchema.safeParse(body);
  if (!parsed.success) {
    return errorResponse(parsed.error.issues[0]?.message ?? "Invalid input.", 422);
  }

  const { userId } = parsed.data;

  if (session?.sub === userId) {
    return errorResponse("You cannot remove yourself.", 400);
  }

  const member = await prisma.user.findFirst({
    where: { id: userId, tenantId },
    select: { id: true, role: true },
  });

  if (!member) return errorResponse("Staff member not found.", 404);

  if (member.role === UserRole.OWNER) {
    return errorResponse("The tenant owner cannot be removed.", 400);
  }

  await prisma.user.delete({ where: { id: userId } });
  return successResponse({ deleted: true });
}
