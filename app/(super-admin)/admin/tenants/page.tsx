import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import CreateTenantForm from "./CreateTenantForm";

export const metadata: Metadata = { title: "Tenants" };

export default async function TenantsPage() {
  const [tenants, plans] = await Promise.all([
    prisma.tenant.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        plan: { select: { name: true } },
        _count: { select: { users: true, appointments: true } },
      },
    }),
    prisma.plan.findMany({ orderBy: { price: "asc" }, select: { id: true, name: true } }),
  ]);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Tenants</h1>
        <p className="text-sm text-muted-foreground mt-1">
          All registered business accounts.
        </p>
      </div>

      {/* Tenant list */}
      <div className="rounded-xl border border-border bg-card overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/50">
              <th className="text-left px-4 py-3 font-medium">Business</th>
              <th className="text-left px-4 py-3 font-medium">Slug</th>
              <th className="text-left px-4 py-3 font-medium">Plan</th>
              <th className="text-left px-4 py-3 font-medium">Users</th>
              <th className="text-left px-4 py-3 font-medium">Appointments</th>
              <th className="text-left px-4 py-3 font-medium">Created</th>
              <th className="text-left px-4 py-3 font-medium">Booking Page</th>
            </tr>
          </thead>
          <tbody>
            {tenants.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">
                  No tenants yet. Create the first one below.
                </td>
              </tr>
            ) : (
              tenants.map((t) => (
                <tr key={t.id} className="border-b border-border last:border-0 hover:bg-muted/30 transition-colors">
                  <td className="px-4 py-3 font-medium">{t.name}</td>
                  <td className="px-4 py-3 font-mono text-xs text-muted-foreground">{t.slug}</td>
                  <td className="px-4 py-3">{t.plan.name}</td>
                  <td className="px-4 py-3">{t._count.users}</td>
                  <td className="px-4 py-3">{t._count.appointments}</td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {new Date(t.createdAt).toLocaleDateString()}
                  </td>
                  <td className="px-4 py-3">
                    <Link
                      href={`/${t.slug}`}
                      target="_blank"
                      className="text-primary underline underline-offset-2 hover:opacity-70 transition-opacity"
                    >
                      /{t.slug}
                    </Link>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Create tenant form */}
      <div className="rounded-xl border border-border bg-card p-6 max-w-lg">
        <h2 className="text-base font-semibold mb-4">Create New Tenant</h2>
        {plans.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            You must{" "}
            <Link href="/admin/plans" className="text-primary underline">
              create a plan
            </Link>{" "}
            before adding tenants.
          </p>
        ) : (
          <CreateTenantForm plans={plans} />
        )}
      </div>
    </div>
  );
}
