import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { formatDateTime } from "@/lib/utils";
import ManageBooking from "./ManageBooking";

export const metadata: Metadata = { title: "Manage Your Booking" };

interface PageProps {
  params: Promise<{ token: string }>;
}

export default async function ManageBookingPage({ params }: PageProps) {
  const { token } = await params;

  const appointment = await prisma.appointment.findUnique({
    where: { manageToken: token },
    select: {
      customerName: true,
      startTime: true,
      status: true,
      notes: true,
      staffId: true,
      service: { select: { id: true, title: true, durationMin: true } },
      staff: { select: { name: true, email: true } },
      tenant: { select: { name: true, slug: true } },
    },
  });

  if (!appointment) notFound();

  const staffName = appointment.staff
    ? appointment.staff.name ?? appointment.staff.email.split("@")[0]
    : null;

  return (
    <main className="min-h-screen bg-background">
      <header className="border-b border-border bg-card">
        <div className="container mx-auto px-4 py-5">
          <h1 className="text-2xl font-bold tracking-tight">{appointment.tenant.name}</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Manage your appointment</p>
        </div>
      </header>

      <div className="container mx-auto max-w-xl px-4 py-10">
        <ManageBooking
          token={token}
          tenantSlug={appointment.tenant.slug}
          serviceId={appointment.service.id}
          serviceTitle={appointment.service.title}
          staffId={appointment.staffId}
          staffName={staffName}
          notes={appointment.notes}
          customerName={appointment.customerName}
          initialStatus={appointment.status}
          initialStartLabel={formatDateTime(appointment.startTime)}
        />
      </div>
    </main>
  );
}
