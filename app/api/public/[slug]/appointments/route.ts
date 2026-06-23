import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { successResponse, errorResponse } from "@/lib/api-response";
import { AppointmentStatus } from "@prisma/client";
import { isSlotAvailable, dayBounds, type BusySlot } from "@/lib/availability";

/**
 * POST /api/public/[slug]/appointments
 *
 * Public endpoint — no authentication required.
 * Allows a walk-in customer to book an appointment for a given tenant.
 *
 * Multi-tenant safety: the `tenantId` is derived exclusively from the
 * URL `slug`, never from the request body, preventing a caller from
 * injecting an arbitrary tenantId.
 */

const createAppointmentSchema = z.object({
  customerName: z.string().min(2).max(120),
  customerEmail: z.string().email("Enter a valid email address"),
  customerPhone: z
    .string()
    .regex(/^\+?[0-9\s\-().]{7,30}$/, "Invalid phone number")
    .optional()
    .or(z.literal("")),
  serviceId: z.string().uuid(),
  startTime: z.string().datetime({ message: "startTime must be an ISO-8601 datetime" }),
});

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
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

  const body: unknown = await request.json().catch(() => null);
  const parsed = createAppointmentSchema.safeParse(body);

  if (!parsed.success) {
    return errorResponse(parsed.error.issues[0]?.message ?? "Invalid input.", 422);
  }

  const { customerName, customerEmail, customerPhone, serviceId, startTime } = parsed.data;

  const service = await prisma.service.findFirst({
    where: { id: serviceId, tenantId: tenant.id },
    select: { id: true, durationMin: true },
  });

  if (!service) {
    return errorResponse("Service not found.", 404);
  }

  // ── Authoritative availability check ──
  // The client only offers free slots, but a slot can be taken between
  // page load and submission. Re-validate against working hours and the
  // current bookings to prevent double-booking and out-of-hours requests.
  const start = new Date(startTime);
  const bounds = dayBounds(
    `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, "0")}-${String(
      start.getDate()
    ).padStart(2, "0")}`
  );

  const sameDay = bounds
    ? await prisma.appointment.findMany({
        where: {
          tenantId: tenant.id,
          status: { not: AppointmentStatus.CANCELLED },
          startTime: { gte: bounds.dayStart, lt: bounds.dayEnd },
        },
        select: { startTime: true, service: { select: { durationMin: true } } },
      })
    : [];

  const busy: BusySlot[] = sameDay.map((a) => ({
    start: a.startTime,
    durationMin: a.service.durationMin,
  }));

  const available = isSlotAvailable({
    start,
    serviceDuration: service.durationMin,
    config: {
      openTime: tenant.openTime,
      closeTime: tenant.closeTime,
      slotMinutes: tenant.slotMinutes,
      workingDays: tenant.workingDays,
    },
    busy,
  });

  if (!available) {
    return errorResponse(
      "That time slot is no longer available. Please pick another.",
      409
    );
  }

  try {
    const appointment = await prisma.appointment.create({
      data: {
        customerName,
        customerEmail,
        customerPhone: customerPhone || null,
        startTime: new Date(startTime),
        tenantId: tenant.id,
        serviceId: service.id,
      },
      select: {
        id: true,
        customerName: true,
        customerEmail: true,
        startTime: true,
        status: true,
        service: { select: { title: true } },
      },
    });

    return successResponse(appointment, 201);
  } catch (err) {
    console.error("[Booking] Failed to create appointment:", err);
    return errorResponse("Unable to create appointment. Please try again.", 500);
  }
}
