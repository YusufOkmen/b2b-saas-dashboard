import Link from "next/link";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { AppointmentStatus, UserRole } from "@prisma/client";
import { redirect } from "next/navigation";
import { formatDateTime, formatPrice } from "@/lib/utils";
import BlockTimeForm from "./BlockTimeForm";

export default async function DashboardOverviewPage() {
  const session = await getSession();
  if (!session?.tenantId) redirect("/login");

  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 1);

  const [
    total,
    pending,
    confirmed,
    serviceCount,
    upcoming,
    confirmedThisMonth,
    staffList,
  ] = await Promise.all([
    prisma.appointment.count({ where: { tenantId: session.tenantId } }),
    prisma.appointment.count({
      where: { tenantId: session.tenantId, status: AppointmentStatus.PENDING },
    }),
    prisma.appointment.count({
      where: { tenantId: session.tenantId, status: AppointmentStatus.CONFIRMED },
    }),
    prisma.service.count({ where: { tenantId: session.tenantId } }),
    prisma.appointment.findMany({
      where: {
        tenantId: session.tenantId,
        status: { not: AppointmentStatus.CANCELLED },
        startTime: { gte: now },
      },
      orderBy: { startTime: "asc" },
      take: 5,
      include: {
        service: { select: { title: true } },
        staff: { select: { name: true, email: true } },
      },
    }),
    prisma.appointment.findMany({
      where: {
        tenantId: session.tenantId,
        status: AppointmentStatus.CONFIRMED,
        startTime: { gte: monthStart, lt: monthEnd },
      },
      include: { service: { select: { price: true } } },
    }),
    prisma.user.findMany({
      where: {
        tenantId: session.tenantId,
        role: { in: [UserRole.OWNER, UserRole.STAFF] },
      },
      orderBy: { createdAt: "asc" },
      select: { id: true, name: true, email: true },
    }),
  ]);

  const revenueThisMonth = confirmedThisMonth.reduce(
    (sum, a) => sum + (a.service.price ?? 0),
    0
  );

  const monthLabel = now.toLocaleDateString("en-US", { month: "long", year: "numeric" });

  const stats = [
    { label: "Total Appointments", value: total },
    { label: "Pending", value: pending },
    { label: "Confirmed", value: confirmed },
    { label: "Services", value: serviceCount },
  ];

  const staffOptions = staffList.map((s) => ({
    id: s.id,
    name: s.name ?? s.email.split("@")[0],
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <h1 className="text-2xl font-bold tracking-tight">Overview</h1>
        <BlockTimeForm tenantId={session.tenantId} staffOptions={staffOptions} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((stat) => (
          <div
            key={stat.label}
            className="rounded-xl border border-border bg-card p-5 shadow-sm"
          >
            <p className="text-sm text-muted-foreground">{stat.label}</p>
            <p className="mt-1 text-3xl font-bold">{stat.value}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold">Upcoming appointments</h2>
            <Link
              href="/dashboard/appointments"
              className="text-xs text-primary hover:underline"
            >
              View all
            </Link>
          </div>
          {upcoming.length === 0 ? (
            <p className="text-sm text-muted-foreground py-4 text-center">
              No upcoming appointments.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {upcoming.map((appt) => (
                <li key={appt.id} className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <p className="font-medium truncate">{appt.customerName}</p>
                    <p className="text-sm text-muted-foreground truncate">
                      {appt.service.title}
                      {appt.staff && (
                        <span>
                          {" "}
                          · {appt.staff.name ?? appt.staff.email.split("@")[0]}
                        </span>
                      )}
                    </p>
                  </div>
                  <p className="text-sm text-muted-foreground whitespace-nowrap shrink-0">
                    {formatDateTime(appt.startTime, {
                      weekday: "short",
                      month: "short",
                      day: "numeric",
                      hour: "numeric",
                      minute: "2-digit",
                    })}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <h2 className="text-sm font-semibold mb-1">Revenue this month</h2>
          <p className="text-xs text-muted-foreground mb-4">{monthLabel}</p>
          <p className="text-3xl font-bold">{formatPrice(revenueThisMonth)}</p>
          <p className="mt-2 text-sm text-muted-foreground">
            Based on {confirmedThisMonth.length} confirmed appointment
            {confirmedThisMonth.length === 1 ? "" : "s"} with priced services.
          </p>
          <Link
            href="/dashboard/calendar"
            className="inline-block mt-4 text-sm text-primary hover:underline"
          >
            Open calendar →
          </Link>
        </div>
      </div>
    </div>
  );
}
