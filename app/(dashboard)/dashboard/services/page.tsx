import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatPrice, formatDuration } from "@/lib/utils";
import CreateServiceForm from "./CreateServiceForm";
import DeleteServiceButton from "./DeleteServiceButton";

export const metadata: Metadata = { title: "Services" };

export default async function ServicesPage() {
  const session = await getSession();
  if (!session?.tenantId) redirect("/login");

  const services = await prisma.service.findMany({
    where: { tenantId: session.tenantId },
    orderBy: { createdAt: "asc" },
    include: { _count: { select: { appointments: true } } },
  });

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Services</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Define the services your business offers for booking.
        </p>
      </div>

      {/* Service list */}
      <div className="rounded-xl border border-border bg-card overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/50">
              <th className="text-left px-4 py-3 font-medium">Service</th>
              <th className="text-left px-4 py-3 font-medium">Duration</th>
              <th className="text-left px-4 py-3 font-medium">Price</th>
              <th className="text-left px-4 py-3 font-medium">Bookings</th>
              <th className="text-left px-4 py-3 font-medium">Actions</th>
            </tr>
          </thead>
          <tbody>
            {services.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-12 text-center text-muted-foreground">
                  No services yet. Add your first one below.
                </td>
              </tr>
            ) : (
              services.map((svc) => (
                <tr key={svc.id} className="border-b border-border last:border-0 hover:bg-muted/20 transition-colors">
                  <td className="px-4 py-3 font-medium">{svc.title}</td>
                  <td className="px-4 py-3 text-muted-foreground">{formatDuration(svc.durationMin)}</td>
                  <td className="px-4 py-3">
                    {svc.price != null ? formatPrice(svc.price) : <span className="text-muted-foreground">Free</span>}
                  </td>
                  <td className="px-4 py-3">{svc._count.appointments}</td>
                  <td className="px-4 py-3">
                    <DeleteServiceButton
                      serviceId={svc.id}
                      tenantId={session.tenantId!}
                      hasBookings={svc._count.appointments > 0}
                    />
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Create service form */}
      <div className="rounded-xl border border-border bg-card p-6 max-w-md">
        <h2 className="text-base font-semibold mb-4">Add New Service</h2>
        <CreateServiceForm tenantId={session.tenantId} />
      </div>
    </div>
  );
}
