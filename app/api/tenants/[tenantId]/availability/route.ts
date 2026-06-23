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

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

const updateAvailabilitySchema = z
  .object({
    openTime: z.string().regex(TIME_RE, "openTime must be HH:mm"),
    closeTime: z.string().regex(TIME_RE, "closeTime must be HH:mm"),
    slotMinutes: z.number().int().min(5).max(240),
    workingDays: z.array(z.number().int().min(0).max(6)).max(7),
  })
  .refine((d) => d.openTime < d.closeTime, {
    message: "Opening time must be before closing time.",
    path: ["closeTime"],
  });

/**
 * PATCH /api/tenants/[tenantId]/availability
 * Update the self-service booking working hours for a tenant.
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ tenantId: string }> }
) {
  const { tenantId } = await params;
  const { error } = await authoriseTenant(tenantId);
  if (error) return error;

  const body: unknown = await request.json().catch(() => null);
  const parsed = updateAvailabilitySchema.safeParse(body);

  if (!parsed.success) {
    return errorResponse(parsed.error.issues[0]?.message ?? "Invalid input.", 422);
  }

  // De-duplicate and sort working days for stable storage.
  const workingDays = Array.from(new Set(parsed.data.workingDays)).sort((a, b) => a - b);

  const tenant = await prisma.tenant.update({
    where: { id: tenantId },
    data: {
      openTime: parsed.data.openTime,
      closeTime: parsed.data.closeTime,
      slotMinutes: parsed.data.slotMinutes,
      workingDays,
    },
    select: {
      openTime: true,
      closeTime: true,
      slotMinutes: true,
      workingDays: true,
    },
  });

  return successResponse(tenant);
}
