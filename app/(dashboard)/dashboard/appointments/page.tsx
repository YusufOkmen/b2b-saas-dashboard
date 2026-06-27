import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { AppointmentStatus } from "@prisma/client";
import AppointmentTable from "./AppointmentTable";
import StatusTabs from "./StatusTabs";
import { formatDateTime } from "@/lib/utils";

export const metadata: Metadata = { title: "Appointments" };

interface PageProps {
  searchParams: Promise<{ status?: string }>;
}

const VALID_STATUSES = Object.values(AppointmentStatus);

export default async function AppointmentsPage({ searchParams }: PageProps) {
  const session = await getSession();
  if (!session?.tenantId) redirect("/login");

  const { status: rawStatus } = await searchParams;
  const statusFilter = VALID_STATUSES.includes(rawStatus as AppointmentStatus)
    ? (rawStatus as AppointmentStatus)
    : undefined;

  const appointments = await prisma.appointment.findMany({
    where: {
      tenantId: session.tenantId,
      ...(statusFilter ? { status: statusFilter } : {}),
    },
    orderBy: { startTime: "asc" },
    include: {
      service: { select: { title: true, durationMin: true } },
      staff: { select: { name: true, email: true } },
    },
  });

  const counts = await prisma.appointment.groupBy({
    by: ["status"],
    where: { tenantId: session.tenantId },
    _count: true,
  });

  const countMap = Object.fromEntries(
    counts.map((c) => [c.status, c._count])
  ) as Partial<Record<AppointmentStatus, number>>;

  const rows = appointments.map((appt) => ({
    id: appt.id,
    customerName: appt.customerName,
    customerEmail: appt.customerEmail,
    customerPhone: appt.customerPhone,
    notes: appt.notes,
    startTimeLabel: formatDateTime(appt.startTime),
    status: appt.status,
    service: appt.service,
    staffName: appt.staff ? appt.staff.name ?? appt.staff.email.split("@")[0] : null,
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Appointments</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Manage and respond to incoming booking requests.
        </p>
      </div>

      <StatusTabs active={statusFilter} counts={countMap} />
      <AppointmentTable appointments={rows} tenantId={session.tenantId} />
    </div>
  );
}
