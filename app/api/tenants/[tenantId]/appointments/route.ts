import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { successResponse, errorResponse } from "@/lib/api-response";
import { AppointmentStatus, UserRole } from "@prisma/client";
import { buildAppointmentConfirmedEmail, sendEmail } from "@/lib/email";
import { computeEndTime } from "@/lib/appointment-time";
import { checkAppointmentLimit } from "@/lib/plan-limits";

async function authoriseTenant(tenantId: string) {
  const session = await getSession();
  if (!session) return { error: errorResponse("Unauthorized.", 401) };
  if (session.role !== UserRole.SUPER_ADMIN && session.tenantId !== tenantId) {
    return { error: errorResponse("Forbidden.", 403) };
  }
  return { error: null };
}

const statusFilterSchema = z.enum([
  AppointmentStatus.PENDING,
  AppointmentStatus.CONFIRMED,
  AppointmentStatus.CANCELLED,
]);

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ tenantId: string }> }
) {
  const { tenantId } = await params;
  const { error } = await authoriseTenant(tenantId);
  if (error) return error;

  const { searchParams } = request.nextUrl;
  const rawStatus = searchParams.get("status");
  const statusFilter = rawStatus ? statusFilterSchema.safeParse(rawStatus) : null;

  const appointments = await prisma.appointment.findMany({
    where: {
      tenantId,
      ...(statusFilter?.success ? { status: statusFilter.data } : {}),
    },
    orderBy: { startTime: "asc" },
    include: {
      service: { select: { id: true, title: true, durationMin: true } },
    },
  });

  return successResponse(appointments);
}

const updateStatusSchema = z.object({
  status: z.nativeEnum(AppointmentStatus),
});

const createAppointmentSchema = z.object({
  customerName: z.string().min(2).max(120),
  customerEmail: z
    .string()
    .email("Enter a valid email address")
    .optional()
    .or(z.literal("")),
  customerPhone: z
    .string()
    .regex(/^\+?[0-9\s\-().]{7,30}$/, "Invalid phone number")
    .optional()
    .or(z.literal("")),
  serviceId: z.string().uuid(),
  staffId: z.string().uuid().optional(),
  notes: z.string().max(1000).optional().or(z.literal("")),
  startTime: z.string().datetime({ message: "startTime must be an ISO-8601 datetime" }),
  status: z.nativeEnum(AppointmentStatus).optional(),
});

/**
 * POST /api/tenants/[tenantId]/appointments
 * Manually create an appointment from the dashboard (walk-in / phone booking).
 * Skips public availability checks — staff can book any valid time.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ tenantId: string }> }
) {
  const { tenantId } = await params;
  const { error } = await authoriseTenant(tenantId);
  if (error) return error;

  const body: unknown = await request.json().catch(() => null);
  const parsed = createAppointmentSchema.safeParse(body);

  if (!parsed.success) {
    return errorResponse(parsed.error.issues[0]?.message ?? "Invalid input.", 422);
  }

  const {
    customerName,
    customerEmail,
    customerPhone,
    serviceId,
    staffId,
    notes,
    startTime,
    status,
  } = parsed.data;

  const limitCheck = await checkAppointmentLimit(tenantId);
  if (!limitCheck.allowed) {
    return errorResponse(limitCheck.message ?? "Appointment limit reached.", 403);
  }

  const service = await prisma.service.findFirst({
    where: { id: serviceId, tenantId },
    select: { id: true, durationMin: true },
  });
  if (!service) return errorResponse("Service not found.", 404);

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

  const start = new Date(startTime);
  const end = computeEndTime(start, service.durationMin);

  const appointment = await prisma.appointment.create({
    data: {
      customerName,
      customerEmail: customerEmail || "",
      customerPhone: customerPhone || null,
      notes: notes || null,
      startTime: start,
      endTime: end,
      tenantId,
      serviceId: service.id,
      staffId: staffId ?? null,
      status: status ?? AppointmentStatus.CONFIRMED,
    },
    select: {
      id: true,
      customerName: true,
      startTime: true,
      endTime: true,
      status: true,
      service: { select: { title: true } },
      staff: { select: { name: true, email: true } },
    },
  });

  return successResponse(appointment, 201);
}

/**
 * PATCH /api/tenants/[tenantId]/appointments
 * Update the status of a single appointment (id provided in body).
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ tenantId: string }> }
) {
  const { tenantId } = await params;
  const { error } = await authoriseTenant(tenantId);
  if (error) return error;

  const body: unknown = await request.json().catch(() => null);
  const parsed = updateStatusSchema
    .extend({ id: z.string().uuid() })
    .safeParse(body);

  if (!parsed.success) {
    return errorResponse(parsed.error.issues[0]?.message ?? "Invalid input.", 422);
  }

  const { id, status } = parsed.data;

  const existing = await prisma.appointment.findFirst({
    where: { id, tenantId },
    include: {
      service: { select: { title: true } },
      tenant: { select: { name: true } },
    },
  });

  if (!existing) {
    return errorResponse("Appointment not found.", 404);
  }

  const updated = await prisma.appointment.update({
    where: { id },
    data: { status },
  });

  const becameConfirmed =
    status === AppointmentStatus.CONFIRMED &&
    existing.status !== AppointmentStatus.CONFIRMED;

  if (becameConfirmed) {
    if (!existing.customerEmail) {
      console.warn("[Email] Appointment confirmed but customer has no email:", id);
    } else {
      try {
        const { subject, html } = buildAppointmentConfirmedEmail({
          customerName: existing.customerName,
          tenantName: existing.tenant.name,
          serviceTitle: existing.service.title,
          startTime: existing.startTime,
        });
        await sendEmail({
          to: existing.customerEmail,
          subject,
          html,
        });
      } catch (err) {
        console.error("[Email] Failed to send confirmation email:", err);
        // Appointment is still confirmed — email failure must not roll back the update
      }
    }
  }

  return successResponse(updated);
}
