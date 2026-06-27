import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { successResponse, errorResponse } from "@/lib/api-response";
import { computeStaffDaySlots, dayBounds } from "@/lib/availability";
import { loadStaffSchedules } from "@/lib/staff-schedule";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await params;
    const { searchParams } = request.nextUrl;
    const date = searchParams.get("date");
    const serviceId = searchParams.get("serviceId");
    const staffId = searchParams.get("staffId") ?? undefined;
    const excludeToken = searchParams.get("excludeToken") ?? undefined;

    if (!date || !serviceId) {
      return errorResponse("`date` and `serviceId` are required.", 422);
    }

    const tenant = await prisma.tenant.findUnique({
      where: { slug },
      select: { id: true, slotMinutes: true, timezone: true },
    });

    if (!tenant) {
      return errorResponse("Business not found.", 404);
    }

    const bounds = dayBounds(date, tenant.timezone);
    if (!bounds) {
      return errorResponse("`date` must be in YYYY-MM-DD format.", 422);
    }

    const service = await prisma.service.findFirst({
      where: { id: serviceId, tenantId: tenant.id },
      select: { id: true, durationMin: true },
    });

    if (!service) {
      return errorResponse("Service not found.", 404);
    }

    let excludeAppointmentId: string | undefined;
    if (excludeToken) {
      const existing = await prisma.appointment.findFirst({
        where: { manageToken: excludeToken, tenantId: tenant.id },
        select: { id: true },
      });
      excludeAppointmentId = existing?.id;
    }

    const schedules = await loadStaffSchedules({
      tenantId: tenant.id,
      dateStr: date,
      timeZone: tenant.timezone,
      dayStart: bounds.dayStart,
      dayEnd: bounds.dayEnd,
      staffId,
      excludeAppointmentId,
    });

    const slots = computeStaffDaySlots({
      dateStr: date,
      timeZone: tenant.timezone,
      dayStart: bounds.dayStart,
      serviceDuration: service.durationMin,
      slotMinutes: tenant.slotMinutes,
      staff: schedules,
    });

    return successResponse({
      date,
      timezone: tenant.timezone,
      slots: slots.map((s) => ({
        start: s.start.toISOString(),
        staffIds: s.staffIds,
      })),
    });
  } catch (err) {
    console.error("[Availability] Failed to load slots:", err);
    return errorResponse("Unable to load available times. Please try again.", 500);
  }
}
