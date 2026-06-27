import { prisma } from "@/lib/prisma";
import { AppointmentStatus } from "@prisma/client";
import { monthBoundsInTimezone } from "@/lib/timezone";

export interface AppointmentLimitResult {
  allowed: boolean;
  limit: number;
  used: number;
  message?: string;
}

/**
 * Check whether the tenant can create another appointment this calendar month
 * (in the tenant's timezone). Cancelled appointments do not count.
 */
export async function checkAppointmentLimit(
  tenantId: string
): Promise<AppointmentLimitResult> {
  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: {
      timezone: true,
      plan: { select: { max_appointments: true } },
    },
  });

  if (!tenant) {
    return { allowed: false, limit: 0, used: 0, message: "Tenant not found." };
  }

  const limit = tenant.plan.max_appointments;
  const { monthStart, monthEnd } = monthBoundsInTimezone(new Date(), tenant.timezone);

  const used = await prisma.appointment.count({
    where: {
      tenantId,
      status: { not: AppointmentStatus.CANCELLED },
      startTime: { gte: monthStart, lt: monthEnd },
    },
  });

  if (used >= limit) {
    return {
      allowed: false,
      limit,
      used,
      message: `Monthly appointment limit reached (${used}/${limit}). Upgrade your plan to book more.`,
    };
  }

  return { allowed: true, limit, used };
}
