import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { AppointmentStatus } from "@prisma/client";
import { redirect } from "next/navigation";

export default async function DashboardOverviewPage() {
  const session = await getSession();
  if (!session?.tenantId) redirect("/login");

  const [total, pending, confirmed, serviceCount] = await Promise.all([
    prisma.appointment.count({ where: { tenantId: session.tenantId } }),
    prisma.appointment.count({
      where: { tenantId: session.tenantId, status: AppointmentStatus.PENDING },
    }),
    prisma.appointment.count({
      where: { tenantId: session.tenantId, status: AppointmentStatus.CONFIRMED },
    }),
    prisma.service.count({ where: { tenantId: session.tenantId } }),
  ]);

  const stats = [
    { label: "Total Appointments", value: total },
    { label: "Pending", value: pending },
    { label: "Confirmed", value: confirmed },
    { label: "Services", value: serviceCount },
  ];

  return (
    <div>
      <h1 className="text-2xl font-bold tracking-tight mb-6">Overview</h1>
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
    </div>
  );
}
