import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { formatPrice } from "@/lib/utils";
import CreatePlanForm from "./CreatePlanForm";

export const metadata: Metadata = { title: "Plans" };

export default async function PlansPage() {
  const plans = await prisma.plan.findMany({
    orderBy: { price: "asc" },
    include: { _count: { select: { tenants: true } } },
  });

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Subscription Plans</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Manage the plans available to tenants.
          </p>
        </div>
      </div>

      {/* Plan list */}
      <div className="rounded-xl border border-border bg-card overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/50">
              <th className="text-left px-4 py-3 font-medium">Name</th>
              <th className="text-left px-4 py-3 font-medium">Price / mo</th>
              <th className="text-left px-4 py-3 font-medium">Max Appointments</th>
              <th className="text-left px-4 py-3 font-medium">Tenants</th>
              <th className="text-left px-4 py-3 font-medium">Created</th>
            </tr>
          </thead>
          <tbody>
            {plans.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">
                  No plans yet. Create the first one below.
                </td>
              </tr>
            ) : (
              plans.map((plan) => (
                <tr key={plan.id} className="border-b border-border last:border-0 hover:bg-muted/30 transition-colors">
                  <td className="px-4 py-3 font-medium">{plan.name}</td>
                  <td className="px-4 py-3">{formatPrice(plan.price)}</td>
                  <td className="px-4 py-3">{plan.max_appointments.toLocaleString()}</td>
                  <td className="px-4 py-3">{plan._count.tenants}</td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {new Date(plan.createdAt).toLocaleDateString()}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Create plan form */}
      <div className="rounded-xl border border-border bg-card p-6 max-w-md">
        <h2 className="text-base font-semibold mb-4">Create New Plan</h2>
        <CreatePlanForm />
      </div>
    </div>
  );
}
