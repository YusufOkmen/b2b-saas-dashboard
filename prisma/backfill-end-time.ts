import { prisma } from "@/lib/prisma";
import { computeEndTime } from "@/lib/appointment-time";

/**
 * One-off backfill: set endTime from service.durationMin for rows missing it.
 * Run after `prisma db push` when adding the endTime column.
 */
async function main() {
  const rows = await prisma.appointment.findMany({
    select: {
      id: true,
      startTime: true,
      service: { select: { durationMin: true } },
    },
  });

  let updated = 0;
  for (const row of rows) {
    const endTime = computeEndTime(row.startTime, row.service.durationMin);
    await prisma.appointment.update({
      where: { id: row.id },
      data: { endTime },
    });
    updated++;
  }

  console.log(`Backfilled endTime on ${updated} appointment(s).`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
