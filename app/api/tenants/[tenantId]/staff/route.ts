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
    select: { id: true, email: true, role: true, createdAt: true },
  });

  return successResponse(staff);
}

const createStaffSchema = z.object({
  email: z.string().email(),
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

  const { email, password } = parsed.data;

  const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (existing) return errorResponse("A user with this email already exists.", 409);

  const staffMember = await prisma.user.create({
    data: {
      email,
      password: await bcrypt.hash(password, 12),
      role: UserRole.STAFF,
      tenantId,
    },
    select: { id: true, email: true, role: true },
  });

  return successResponse(staffMember, 201);
}
