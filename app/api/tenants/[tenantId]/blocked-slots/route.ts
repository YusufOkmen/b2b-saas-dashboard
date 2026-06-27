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

const createBlockedSlotSchema = z.object({
  startTime: z.string().datetime({ message: "startTime must be an ISO-8601 datetime" }),
  endTime: z.string().datetime({ message: "endTime must be an ISO-8601 datetime" }),
  staffId: z.string().uuid().optional(),
  reason: z.string().max(200).optional().or(z.literal("")),
});

/**
 * POST /api/tenants/[tenantId]/blocked-slots
 * Block a time interval so customers cannot book it.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ tenantId: string }> }
) {
  const { tenantId } = await params;
  const { error } = await authoriseTenant(tenantId);
  if (error) return error;

  const body: unknown = await request.json().catch(() => null);
  const parsed = createBlockedSlotSchema.safeParse(body);

  if (!parsed.success) {
    return errorResponse(parsed.error.issues[0]?.message ?? "Invalid input.", 422);
  }

  const { startTime, endTime, staffId, reason } = parsed.data;
  const start = new Date(startTime);
  const end = new Date(endTime);

  if (end.getTime() <= start.getTime()) {
    return errorResponse("End time must be after start time.", 422);
  }

  if (staffId) {
    const staff = await prisma.user.findFirst({
      where: {
        id: staffId,
        tenantId,
        role: { in: [UserRole.OWNER, UserRole.STAFF] },
      },
      select: { id: true },
    });
    if (!staff) return errorResponse("Staff member not found.", 404);
  }

  const slot = await prisma.blockedSlot.create({
    data: {
      tenantId,
      staffId: staffId ?? null,
      startTime: start,
      endTime: end,
      reason: reason || null,
    },
  });

  return successResponse(slot, 201);
}
