import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { successResponse, errorResponse } from "@/lib/api-response";
import { isStaffSlotAvailable, dayBounds } from "@/lib/availability";
import { computeEndTime } from "@/lib/appointment-time";
import { checkAppointmentLimit } from "@/lib/plan-limits";
import { zonedDateString } from "@/lib/timezone";
import { loadStaffSchedules } from "@/lib/staff-schedule";
import { createStaffAppointment } from "@/lib/booking-lock";
import { getClientIp } from "@/lib/client-ip";
import { checkRateLimit } from "@/lib/rate-limit";

const BOOKING_LIMIT = 10;
const BOOKING_WINDOW_MS = 60_000;

const createAppointmentSchema = z.object({
  customerName: z.string().min(2).max(120),
  customerEmail: z.string().email("Enter a valid email address"),
  customerPhone: z
    .string()
    .regex(/^\+?[0-9\s\-().]{7,30}$/, "Invalid phone number")
    .optional()
    .or(z.literal("")),
  serviceId: z.string().uuid(),
  staffId: z.string().uuid().optional(),
  notes: z.string().max(1000).optional().or(z.literal("")),
  startTime: z.string().datetime({ message: "startTime must be an ISO-8601 datetime" }),
});

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;

  const ip = getClientIp(request);
  const rateLimit = checkRateLimit(`booking:${ip}:${slug}`, BOOKING_LIMIT, BOOKING_WINDOW_MS);
  if (!rateLimit.allowed) {
    return errorResponse("Too many booking attempts. Please try again later.", 429);
  }

  const tenant = await prisma.tenant.findUnique({
    where: { slug },
    select: { id: true, slotMinutes: true, timezone: true },
  });

  if (!tenant) {
    return errorResponse("Business not found.", 404);
  }

  const body: unknown = await request.json().catch(() => null);
  const parsed = createAppointmentSchema.safeParse(body);

  if (!parsed.success) {
    return errorResponse(parsed.error.issues[0]?.message ?? "Invalid input.", 422);
  }

  const limitCheck = await checkAppointmentLimit(tenant.id);
  if (!limitCheck.allowed) {
    return errorResponse(limitCheck.message ?? "Appointment limit reached.", 403);
  }

  const { customerName, customerEmail, customerPhone, serviceId, staffId, notes, startTime } =
    parsed.data;

  const service = await prisma.service.findFirst({
    where: { id: serviceId, tenantId: tenant.id },
    select: { id: true, durationMin: true },
  });

  if (!service) {
    return errorResponse("Service not found.", 404);
  }

  const start = new Date(startTime);
  const end = computeEndTime(start, service.durationMin);
  const dateStr = zonedDateString(start, tenant.timezone);
  const bounds = dayBounds(dateStr, tenant.timezone);

  if (!bounds) {
    return errorResponse("Invalid appointment time.", 422);
  }

  const schedules = await loadStaffSchedules({
    tenantId: tenant.id,
    dateStr,
    timeZone: tenant.timezone,
    dayStart: bounds.dayStart,
    dayEnd: bounds.dayEnd,
    staffId,
  });

  const candidates = schedules
    .filter((schedule) =>
      isStaffSlotAvailable({
        start,
        end,
        slotMinutes: tenant.slotMinutes,
        schedule,
        timeZone: tenant.timezone,
      })
    )
    .sort((a, b) => a.busy.length - b.busy.length);

  const assigned = staffId
    ? candidates.find((c) => c.staffId === staffId)
    : candidates[0];

  if (!assigned) {
    return errorResponse(
      "That time slot is no longer available. Please pick another.",
      409
    );
  }

  try {
    const result = await createStaffAppointment({
      staffId: assigned.staffId,
      startTime: start,
      endTime: end,
      create: (tx) =>
        tx.appointment.create({
          data: {
            customerName,
            customerEmail,
            customerPhone: customerPhone || null,
            notes: notes || null,
            startTime: start,
            endTime: end,
            tenantId: tenant.id,
            serviceId: service.id,
            staffId: assigned.staffId,
          },
          select: {
            id: true,
            customerName: true,
            startTime: true,
            endTime: true,
            status: true,
            manageToken: true,
            service: { select: { title: true } },
            staff: { select: { name: true, email: true } },
          },
        }),
    });

    if (!result.ok) {
      return errorResponse(
        "That time slot is no longer available. Please pick another.",
        409
      );
    }

    return successResponse(result.data, 201);
  } catch (err) {
    console.error("[Booking] Failed to create appointment:", err);
    return errorResponse("Unable to create appointment. Please try again.", 500);
  }
}
