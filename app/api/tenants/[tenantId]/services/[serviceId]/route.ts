import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { successResponse, errorResponse } from "@/lib/api-response";
import { UserRole } from "@prisma/client";

async function authoriseTenant(tenantId: string) {
  const session = await getSession();
  if (!session) return { error: errorResponse("Unauthorized.", 401) };
  if (session.role !== UserRole.SUPER_ADMIN && session.tenantId !== tenantId) {
    return { error: errorResponse("Forbidden.", 403) };
  }
  return { error: null };
}

const updateSchema = z.object({
  title: z.string().min(2).max(100).optional(),
  durationMin: z.number().int().min(5).max(480).optional(),
  price: z.number().nonnegative().nullable().optional(),
});

// GET /api/tenants/[tenantId]/services/[serviceId]
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ tenantId: string; serviceId: string }> }
) {
  const { tenantId, serviceId } = await params;
  const { error } = await authoriseTenant(tenantId);
  if (error) return error;

  const service = await prisma.service.findFirst({
    where: { id: serviceId, tenantId },
  });
  if (!service) return errorResponse("Service not found.", 404);

  return successResponse(service);
}

// PATCH /api/tenants/[tenantId]/services/[serviceId]
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ tenantId: string; serviceId: string }> }
) {
  const { tenantId, serviceId } = await params;
  const { error } = await authoriseTenant(tenantId);
  if (error) return error;

  const body: unknown = await request.json().catch(() => null);
  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) return errorResponse(parsed.error.issues[0]?.message ?? "Invalid input.", 422);

  const existing = await prisma.service.findFirst({ where: { id: serviceId, tenantId }, select: { id: true } });
  if (!existing) return errorResponse("Service not found.", 404);

  const updated = await prisma.service.update({ where: { id: serviceId }, data: parsed.data });
  return successResponse(updated);
}

// DELETE /api/tenants/[tenantId]/services/[serviceId]
export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ tenantId: string; serviceId: string }> }
) {
  const { tenantId, serviceId } = await params;
  const { error } = await authoriseTenant(tenantId);
  if (error) return error;

  const existing = await prisma.service.findFirst({ where: { id: serviceId, tenantId }, select: { id: true } });
  if (!existing) return errorResponse("Service not found.", 404);

  await prisma.service.delete({ where: { id: serviceId } });
  return successResponse({ deleted: true });
}
