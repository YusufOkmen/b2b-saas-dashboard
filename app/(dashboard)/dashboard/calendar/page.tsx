import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { AppointmentStatus } from "@prisma/client";
import WeekCalendar from "./WeekCalendar";

export const metadata: Metadata = { title: "Calendar" };

interface PageProps {
  searchParams: Promise<{ week?: string }>;
}

/** Sunday 00:00 of the week containing `d` (local time). */
function startOfWeek(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  x.setDate(x.getDate() - x.getDay());
  return x;
}

function parseWeekParam(raw?: string): Date {
  if (raw && /^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const [y, m, d] = raw.split("-").map(Number);
    const parsed = new Date(y, m - 1, d);
    if (!Number.isNaN(parsed.getTime())) return startOfWeek(parsed);
  }
  return startOfWeek(new Date());
}

export default async function CalendarPage({ searchParams }: PageProps) {
  const session = await getSession();
  if (!session?.tenantId) redirect("/login");

  const { week } = await searchParams;
  const weekStart = parseWeekParam(week);
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekStart.getDate() + 7);

  const appointments = await prisma.appointment.findMany({
    where: {
      tenantId: session.tenantId,
      startTime: { gte: weekStart, lt: weekEnd },
    },
    orderBy: { startTime: "asc" },
    include: { service: { select: { title: true, durationMin: true } } },
  });

  const events = appointments.map((a) => ({
    id: a.id,
    startTime: a.startTime.toISOString(),
    customerName: a.customerName,
    serviceTitle: a.service.title,
    durationMin: a.service.durationMin,
    status: a.status,
  }));

  const counts = {
    total: appointments.length,
    confirmed: appointments.filter((a) => a.status === AppointmentStatus.CONFIRMED)
      .length,
    pending: appointments.filter((a) => a.status === AppointmentStatus.PENDING).length,
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Calendar</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Your weekly schedule — the same availability customers book against.
        </p>
      </div>

      <WeekCalendar
        weekStart={weekStart.toISOString()}
        events={events}
        counts={counts}
      />
    </div>
  );
}
