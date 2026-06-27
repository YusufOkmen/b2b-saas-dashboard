import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getTenantAnalytics } from "@/lib/analytics";
import { formatPrice } from "@/lib/utils";
import AnalyticsChartsLoader from "./AnalyticsChartsLoader";

export const metadata: Metadata = { title: "Analytics" };

export default async function AnalyticsPage() {
  const session = await getSession();
  if (!session?.tenantId) redirect("/login");

  const tenant = await prisma.tenant.findUnique({
    where: { id: session.tenantId },
    select: { timezone: true },
  });
  if (!tenant) redirect("/login");

  const analytics = await getTenantAnalytics(session.tenantId, tenant.timezone);

  const totalAppointments = analytics.appointmentsPerWeek.reduce(
    (sum, w) => sum + w.appointments,
    0
  );
  const totalRevenue = analytics.revenueTrend.reduce((sum, w) => sum + w.revenue, 0);
  const busiest = [...analytics.busiestDay].sort((a, b) => b.count - a.count)[0];

  const stats = [
    { label: "Appointments (8 wks)", value: totalAppointments },
    { label: "Revenue (8 wks)", value: formatPrice(totalRevenue) },
    {
      label: "Top service",
      value: analytics.topService?.title ?? "—",
    },
    {
      label: "Busiest day",
      value: busiest && busiest.count > 0 ? busiest.day : "—",
    },
  ];

  const hasData = totalAppointments > 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Analytics</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Insights from your booking data over the last 8 weeks.
        </p>
      </div>

      {!hasData && (
        <div className="rounded-xl border border-dashed border-border bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
          No appointments in the last 8 weeks yet. Bookings will appear here once
          customers schedule services.
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((stat) => (
          <div
            key={stat.label}
            className="rounded-xl border border-border bg-card p-5 shadow-sm"
          >
            <p className="text-sm text-muted-foreground">{stat.label}</p>
            <p className="mt-1 text-2xl font-bold truncate">{stat.value}</p>
          </div>
        ))}
      </div>

      <AnalyticsChartsLoader data={analytics} />
    </div>
  );
}
