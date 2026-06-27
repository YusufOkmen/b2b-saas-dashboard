import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { AppointmentStatus, UserRole } from "@prisma/client";
import WeekCalendar from "./WeekCalendar";
import CreateAppointmentForm from "./CreateAppointmentForm";

export const metadata: Metadata = { title: "Calendar" };

interface PageProps {
  searchParams: Promise<{ week?: string; staff?: string }>;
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

  const { week, staff: staffParam } = await searchParams;
  const weekStart = parseWeekParam(week);
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekStart.getDate() + 7);

  const staffList = await prisma.user.findMany({
    where: {
      tenantId: session.tenantId,
      role: { in: [UserRole.OWNER, UserRole.STAFF] },
    },
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true, email: true },
  });

  const staffFilter =
    staffParam && staffList.some((s) => s.id === staffParam) ? staffParam : undefined;

  const [services, appointments, blockedSlots] = await Promise.all([
    prisma.service.findMany({
      where: { tenantId: session.tenantId },
      orderBy: { createdAt: "asc" },
      select: { id: true, title: true, durationMin: true },
    }),
    prisma.appointment.findMany({
      where: {
        tenantId: session.tenantId,
        startTime: { gte: weekStart, lt: weekEnd },
        ...(staffFilter ? { staffId: staffFilter } : {}),
      },
      orderBy: { startTime: "asc" },
      include: {
        service: { select: { id: true, title: true, durationMin: true } },
        staff: { select: { name: true, email: true } },
      },
    }),
    prisma.blockedSlot.findMany({
      where: {
        tenantId: session.tenantId,
        startTime: { lt: weekEnd },
        endTime: { gt: weekStart },
        ...(staffFilter ? { OR: [{ staffId: null }, { staffId: staffFilter }] } : {}),
      },
      orderBy: { startTime: "asc" },
    }),
  ]);

  const events = appointments.map((a) => ({
    id: a.id,
    startTime: a.startTime.toISOString(),
    customerName: a.customerName,
    serviceId: a.service.id,
    serviceTitle: a.service.title,
    durationMin: a.service.durationMin,
    status: a.status,
    staffName: a.staff ? a.staff.name ?? a.staff.email.split("@")[0] : null,
  }));

  const blocks = blockedSlots.map((b) => ({
    id: b.id,
    startTime: b.startTime.toISOString(),
    endTime: b.endTime.toISOString(),
    reason: b.reason,
  }));

  const counts = {
    total: appointments.length,
    confirmed: appointments.filter((a) => a.status === AppointmentStatus.CONFIRMED).length,
    pending: appointments.filter((a) => a.status === AppointmentStatus.PENDING).length,
  };

  const staffOptions = staffList.map((s) => ({
    id: s.id,
    name: s.name ?? s.email.split("@")[0],
  }));

  const serviceLegend = services.map((s) => ({ id: s.id, title: s.title }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Calendar</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Your weekly schedule — the same availability customers book against.
          </p>
        </div>
        <CreateAppointmentForm
          tenantId={session.tenantId}
          services={services}
          staffOptions={staffOptions}
        />
      </div>

      <WeekCalendar
        weekStart={weekStart.toISOString()}
        events={events}
        blocks={blocks}
        counts={counts}
        staffOptions={staffOptions}
        serviceLegend={serviceLegend}
        activeStaff={staffFilter}
      />
    </div>
  );
}
