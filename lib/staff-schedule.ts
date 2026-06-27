import { Prisma, AppointmentStatus, UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { hmToMinutes, type BusySlot, type StaffSchedule } from "@/lib/availability";
import { zonedDayOfWeek } from "@/lib/timezone";
import { computeEndTime } from "@/lib/appointment-time";

/**
 * Load bookable staff schedules for a tenant on a single calendar day
 * (interpreted in the tenant timezone).
 */
export async function loadStaffSchedules(opts: {
  tenantId: string;
  dateStr: string;
  timeZone: string;
  dayStart: Date;
  dayEnd: Date;
  staffId?: string;
  excludeAppointmentId?: string;
}): Promise<StaffSchedule[]> {
  const dayOfWeek = zonedDayOfWeek(opts.dateStr, opts.timeZone);

  const [staff, blockedSlots] = await Promise.all([
    prisma.user.findMany({
      where: {
        tenantId: opts.tenantId,
        role: { in: [UserRole.OWNER, UserRole.STAFF] },
        ...(opts.staffId ? { id: opts.staffId } : {}),
        availability: { some: { dayOfWeek } },
      },
      select: {
        id: true,
        availability: {
          where: { dayOfWeek },
          select: { startTime: true, endTime: true },
        },
        appointments: {
          where: {
            status: { not: AppointmentStatus.CANCELLED },
            startTime: { lt: opts.dayEnd },
            OR: [{ endTime: { gt: opts.dayStart } }, { endTime: null }],
            ...(opts.excludeAppointmentId ? { id: { not: opts.excludeAppointmentId } } : {}),
          },
          select: {
            startTime: true,
            endTime: true,
            service: { select: { durationMin: true } },
          },
        },
      },
    }),
    prisma.blockedSlot.findMany({
      where: {
        tenantId: opts.tenantId,
        startTime: { lt: opts.dayEnd },
        endTime: { gt: opts.dayStart },
        ...(opts.staffId
          ? { OR: [{ staffId: null }, { staffId: opts.staffId }] }
          : {}),
      },
      select: { staffId: true, startTime: true, endTime: true },
    }),
  ]);

  return staff.map((s) => {
    const win = s.availability[0];
    const appointmentBusy: BusySlot[] = s.appointments.map((a) => ({
      start: a.startTime,
      end: a.endTime ?? new Date(a.startTime.getTime() + a.service.durationMin * 60_000),
    }));
    const blockBusy: BusySlot[] = blockedSlots
      .filter((b) => b.staffId === null || b.staffId === s.id)
      .map((b) => ({ start: b.startTime, end: b.endTime }));
    return {
      staffId: s.id,
      window: win
        ? { startMin: hmToMinutes(win.startTime), endMin: hmToMinutes(win.endTime) }
        : null,
      busy: [...appointmentBusy, ...blockBusy],
    };
  });
}

/**
 * DB-level overlap check for a staff member — use before insert to reduce
 * double-booking under concurrency.
 */
type DbClient = Prisma.TransactionClient | typeof prisma;

export async function hasStaffOverlap(
  opts: {
    staffId: string;
    startTime: Date;
    endTime: Date;
    excludeAppointmentId?: string;
  },
  db: DbClient = prisma
): Promise<boolean> {
  const conflicts = await db.appointment.findMany({
    where: {
      staffId: opts.staffId,
      status: { not: AppointmentStatus.CANCELLED },
      startTime: { lt: opts.endTime },
      OR: [{ endTime: { gt: opts.startTime } }, { endTime: null }],
      ...(opts.excludeAppointmentId ? { id: { not: opts.excludeAppointmentId } } : {}),
    },
    select: {
      startTime: true,
      endTime: true,
      service: { select: { durationMin: true } },
    },
  });

  return conflicts.some((a) => {
    const end = a.endTime ?? computeEndTime(a.startTime, a.service.durationMin);
    return a.startTime.getTime() < opts.endTime.getTime() && end.getTime() > opts.startTime.getTime();
  });
}
