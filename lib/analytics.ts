import { AppointmentStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getZonedParts } from "@/lib/timezone";

const WEEK_MS = 7 * 86_400_000;
const WEEKS = 8;
const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export type WeekBucket = {
  label: string;
  appointments: number;
  revenue: number;
};

export type TenantAnalytics = {
  appointmentsPerWeek: WeekBucket[];
  revenueTrend: WeekBucket[];
  busiestDay: { day: string; count: number }[];
  topService: { title: string; count: number } | null;
  serviceBreakdown: { title: string; count: number }[];
};

function weekIndex(startTime: Date, rangeStart: Date): number {
  const raw = Math.floor((startTime.getTime() - rangeStart.getTime()) / WEEK_MS);
  return Math.max(0, Math.min(WEEKS - 1, raw));
}

function buildWeekLabels(rangeStart: Date, timeZone: string): string[] {
  return Array.from({ length: WEEKS }, (_, i) => {
    const d = new Date(rangeStart.getTime() + i * WEEK_MS);
    return d.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      timeZone,
    });
  });
}

export async function getTenantAnalytics(
  tenantId: string,
  timeZone: string
): Promise<TenantAnalytics> {
  const rangeEnd = new Date();
  const rangeStart = new Date(rangeEnd.getTime() - WEEKS * WEEK_MS);

  const appointments = await prisma.appointment.findMany({
    where: {
      tenantId,
      status: { not: AppointmentStatus.CANCELLED },
      startTime: { gte: rangeStart, lte: rangeEnd },
    },
    select: {
      startTime: true,
      status: true,
      service: { select: { title: true, price: true } },
    },
  });

  const weekLabels = buildWeekLabels(rangeStart, timeZone);
  const appointmentsPerWeek: WeekBucket[] = weekLabels.map((label) => ({
    label,
    appointments: 0,
    revenue: 0,
  }));
  const revenueTrend: WeekBucket[] = weekLabels.map((label) => ({
    label,
    appointments: 0,
    revenue: 0,
  }));

  const dayCounts = [0, 0, 0, 0, 0, 0, 0];
  const serviceCounts = new Map<string, number>();

  for (const appt of appointments) {
    const idx = weekIndex(appt.startTime, rangeStart);
    appointmentsPerWeek[idx].appointments += 1;

    const dow = getZonedParts(appt.startTime, timeZone).dayOfWeek;
    dayCounts[dow] += 1;

    const title = appt.service.title;
    serviceCounts.set(title, (serviceCounts.get(title) ?? 0) + 1);

    if (appt.status === AppointmentStatus.CONFIRMED) {
      revenueTrend[idx].revenue += appt.service.price ?? 0;
    }
  }

  const serviceBreakdown = [...serviceCounts.entries()]
    .map(([title, count]) => ({ title, count }))
    .sort((a, b) => b.count - a.count);

  const busiestDay = WEEKDAY_LABELS.map((day, i) => ({
    day,
    count: dayCounts[i],
  }));

  return {
    appointmentsPerWeek,
    revenueTrend,
    busiestDay,
    topService: serviceBreakdown[0] ?? null,
    serviceBreakdown: serviceBreakdown.slice(0, 5),
  };
}
