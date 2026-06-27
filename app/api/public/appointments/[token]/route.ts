import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { successResponse, errorResponse } from "@/lib/api-response";
import { isStaffSlotAvailable, dayBounds } from "@/lib/availability";
import { computeEndTime } from "@/lib/appointment-time";
import { zonedDateString } from "@/lib/timezone";
import { loadStaffSchedules } from "@/lib/staff-schedule";
import { rescheduleStaffAppointment } from "@/lib/booking-lock";
import { AppointmentStatus } from "@prisma/client";

const bodySchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("cancel") }),
  z.object({
    action: z.literal("reschedule"),
    startTime: z.string().datetime({ message: "startTime must be ISO-8601" }),
  }),
]);

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;

  const appointment = await prisma.appointment.findUnique({
    where: { manageToken: token },
    select: {
      id: true,
      status: true,
      staffId: true,
      tenantId: true,
      service: { select: { durationMin: true } },
      tenant: { select: { slotMinutes: true, timezone: true } },
    },
  });

  if (!appointment) {
    return errorResponse("Booking not found.", 404);
  }

  const body: unknown = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(body);

  if (!parsed.success) {
    return errorResponse(parsed.error.issues[0]?.message ?? "Invalid input.", 422);
  }

  if (parsed.data.action === "cancel") {
    if (appointment.status === AppointmentStatus.CANCELLED) {
      return errorResponse("This booking is already cancelled.", 409);
    }
    const updated = await prisma.appointment.update({
      where: { id: appointment.id },
      data: { status: AppointmentStatus.CANCELLED },
      select: { id: true, status: true },
    });
    return successResponse(updated);
  }

  if (appointment.status === AppointmentStatus.CANCELLED) {
    return errorResponse("Cancelled bookings can't be rescheduled.", 409);
  }
  if (!appointment.staffId) {
    return errorResponse(
      "This booking has no assigned provider. Please contact the business.",
      409
    );
  }

  const start = new Date(parsed.data.startTime);
  const end = computeEndTime(start, appointment.service.durationMin);
  const timeZone = appointment.tenant.timezone;
  const dateStr = zonedDateString(start, timeZone);
  const bounds = dayBounds(dateStr, timeZone);

  if (!bounds) {
    return errorResponse("Invalid appointment time.", 422);
  }

  const schedules = await loadStaffSchedules({
    tenantId: appointment.tenantId,
    dateStr,
    timeZone,
    dayStart: bounds.dayStart,
    dayEnd: bounds.dayEnd,
    staffId: appointment.staffId,
    excludeAppointmentId: appointment.id,
  });

  const schedule = schedules[0];
  const available =
    schedule &&
    isStaffSlotAvailable({
      start,
      end,
      slotMinutes: appointment.tenant.slotMinutes,
      schedule,
      timeZone,
    });

  if (!available) {
    return errorResponse("That time slot is not available. Please pick another.", 409);
  }

  const result = await rescheduleStaffAppointment({
    staffId: appointment.staffId,
    appointmentId: appointment.id,
    startTime: start,
    endTime: end,
    update: (tx) =>
      tx.appointment.update({
        where: { id: appointment.id },
        data: {
          startTime: start,
          endTime: end,
          status: AppointmentStatus.PENDING,
        },
        select: { id: true, startTime: true, endTime: true, status: true },
      }),
  });

  if (!result.ok) {
    return errorResponse("That time slot is not available. Please pick another.", 409);
  }

  return successResponse(result.data);
}
