import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { successResponse, errorResponse } from "@/lib/api-response";
import { AppointmentStatus } from "@prisma/client";
import { computeSlots, dayBounds, type BusySlot } from "@/lib/availability";

/**
 * GET /api/public/[slug]/availability?date=YYYY-MM-DD&serviceId=...
 *
 * Public endpoint — no authentication required.
 * Returns the bookable time slots for a given day and service, derived
 * from the tenant's working hours minus its already-booked appointments.
 *
 * Multi-tenant safety: the tenant is resolved exclusively from the URL
 * `slug`; the service must belong to that tenant or a 404 is returned.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  const { searchParams } = request.nextUrl;
  const date = searchParams.get("date");
  const serviceId = searchParams.get("serviceId");

  if (!date || !serviceId) {
    return errorResponse("`date` and `serviceId` are required.", 422);
  }

  const bounds = dayBounds(date);
  if (!bounds) {
    return errorResponse("`date` must be in YYYY-MM-DD format.", 422);
  }

  const tenant = await prisma.tenant.findUnique({
    where: { slug },
    select: {
      id: true,
      openTime: true,
      closeTime: true,
      slotMinutes: true,
      workingDays: true,
    },
  });

  if (!tenant) {
    return errorResponse("Business not found.", 404);
  }

  const service = await prisma.service.findFirst({
    where: { id: serviceId, tenantId: tenant.id },
    select: { id: true, durationMin: true },
  });

  if (!service) {
    return errorResponse("Service not found.", 404);
  }

  const appointments = await prisma.appointment.findMany({
    where: {
      tenantId: tenant.id,
      status: { not: AppointmentStatus.CANCELLED },
      startTime: { gte: bounds.dayStart, lt: bounds.dayEnd },
    },
    select: {
      startTime: true,
      service: { select: { durationMin: true } },
    },
  });

  const busy: BusySlot[] = appointments.map((a) => ({
    start: a.startTime,
    durationMin: a.service.durationMin,
  }));

  const slots = computeSlots({
    day: bounds.dayStart,
    serviceDuration: service.durationMin,
    config: {
      openTime: tenant.openTime,
      closeTime: tenant.closeTime,
      slotMinutes: tenant.slotMinutes,
      workingDays: tenant.workingDays,
    },
    busy,
  });

  return successResponse({
    date,
    slots: slots.map((s) => s.toISOString()),
  });
}
