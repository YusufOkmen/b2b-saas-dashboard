import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { hasStaffOverlap } from "@/lib/staff-schedule";

type Db = Prisma.TransactionClient | typeof prisma;

async function acquireStaffLock(tx: Db, staffId: string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${staffId}))`;
}

/**
 * Run overlap check + insert inside a transaction with a per-staff advisory lock
 * so concurrent bookings for the same provider cannot double-book.
 */
export async function createStaffAppointment<T>(opts: {
  staffId: string;
  startTime: Date;
  endTime: Date;
  create: (tx: Prisma.TransactionClient) => Promise<T>;
}): Promise<{ ok: true; data: T } | { ok: false }> {
  return prisma.$transaction(async (tx) => {
    await acquireStaffLock(tx, opts.staffId);

    if (
      await hasStaffOverlap(
        {
          staffId: opts.staffId,
          startTime: opts.startTime,
          endTime: opts.endTime,
        },
        tx
      )
    ) {
      return { ok: false as const };
    }

    const data = await opts.create(tx);
    return { ok: true as const, data };
  });
}

/**
 * Reschedule an existing appointment with the same concurrency guard.
 */
export async function rescheduleStaffAppointment<T>(opts: {
  staffId: string;
  appointmentId: string;
  startTime: Date;
  endTime: Date;
  update: (tx: Prisma.TransactionClient) => Promise<T>;
}): Promise<{ ok: true; data: T } | { ok: false }> {
  return prisma.$transaction(async (tx) => {
    await acquireStaffLock(tx, opts.staffId);

    if (
      await hasStaffOverlap(
        {
          staffId: opts.staffId,
          startTime: opts.startTime,
          endTime: opts.endTime,
          excludeAppointmentId: opts.appointmentId,
        },
        tx
      )
    ) {
      return { ok: false as const };
    }

    const data = await opts.update(tx);
    return { ok: true as const, data };
  });
}
