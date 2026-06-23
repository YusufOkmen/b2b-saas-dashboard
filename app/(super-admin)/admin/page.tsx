import { prisma } from "@/lib/prisma";

export default async function AdminOverviewPage() {
  const [tenantCount, planCount, appointmentCount] = await Promise.all([
    prisma.tenant.count(),
    prisma.plan.count(),
    prisma.appointment.count(),
  ]);

  const stats = [
    { label: "Active Tenants", value: tenantCount },
    { label: "Subscription Plans", value: planCount },
    { label: "Total Appointments", value: appointmentCount },
  ];

  return (
    <div>
      <h1 className="text-2xl font-bold tracking-tight mb-6">Super Admin</h1>
      <div className="grid gap-4 sm:grid-cols-3">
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
