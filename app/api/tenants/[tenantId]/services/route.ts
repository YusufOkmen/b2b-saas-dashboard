import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { successResponse, errorResponse } from "@/lib/api-response";
import { UserRole } from "@prisma/client";

// ─── Guards ───────────────────────────────────────────────────────────────────

/**
 * Validates the caller owns the tenantId in the URL.
 * SUPER_ADMIN may access any tenant; OWNER/STAFF are locked to their own.
 */
async function authoriseTenant(
  tenantId: string
): Promise<{ error: ReturnType<typeof errorResponse> } | { error: null }> {
  const session = await getSession();
  if (!session) return { error: errorResponse("Unauthorized.", 401) };

  if (
    session.role !== UserRole.SUPER_ADMIN &&
    session.tenantId !== tenantId
  ) {
    return { error: errorResponse("Forbidden.", 403) };
  }

  return { error: null };
}

// ─── Schemas ──────────────────────────────────────────────────────────────────

const createServiceSchema = z.object({
  title: z.string().min(2).max(100),
  durationMin: z.number().int().min(5).max(480),
  price: z.number().positive().optional(),
});

// ─── Handlers ─────────────────────────────────────────────────────────────────

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ tenantId: string }> }
) {
  const { tenantId } = await params;
  const { error } = await authoriseTenant(tenantId);
  if (error) return error;

  const services = await prisma.service.findMany({
    where: { tenantId },
    orderBy: { createdAt: "asc" },
  });

  return successResponse(services);
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ tenantId: string }> }
) {
  const { tenantId } = await params;
  const { error } = await authoriseTenant(tenantId);
  if (error) return error;

  const body: unknown = await request.json().catch(() => null);
  const parsed = createServiceSchema.safeParse(body);

  if (!parsed.success) {
    return errorResponse(parsed.error.issues[0]?.message ?? "Invalid input.", 422);
  }

  const service = await prisma.service.create({
    data: { ...parsed.data, tenantId },
  });

  return successResponse(service, 201);
}

const deleteServiceSchema = z.object({
  serviceId: z.string().uuid(),
});

// DELETE /api/tenants/[tenantId]/services
// Body: { serviceId }
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ tenantId: string }> }
) {
  const { tenantId } = await params;
  const { error } = await authoriseTenant(tenantId);
  if (error) return error;

  const body: unknown = await request.json().catch(() => null);
  const parsed = deleteServiceSchema.safeParse(body);
  if (!parsed.success) {
    return errorResponse(parsed.error.issues[0]?.message ?? "Invalid input.", 422);
  }

  const { serviceId } = parsed.data;

  const existing = await prisma.service.findFirst({
    where: { id: serviceId, tenantId },
    select: { id: true },
  });
  if (!existing) return errorResponse("Service not found.", 404);

  await prisma.service.delete({ where: { id: serviceId } });
  return successResponse({ deleted: true });
}
