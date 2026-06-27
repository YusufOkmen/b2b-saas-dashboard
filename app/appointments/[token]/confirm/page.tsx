import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Check } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { formatDateTime, formatDuration } from "@/lib/utils";
import { AppointmentStatus } from "@prisma/client";
import PrintButton from "./PrintButton";

export const metadata: Metadata = { title: "Booking Confirmation" };

interface PageProps {
  params: Promise<{ token: string }>;
}

export default async function BookingConfirmationPage({ params }: PageProps) {
  const { token } = await params;

  const appointment = await prisma.appointment.findUnique({
    where: { manageToken: token },
    select: {
      id: true,
      customerName: true,
      customerEmail: true,
      customerPhone: true,
      startTime: true,
      endTime: true,
      status: true,
      notes: true,
      service: { select: { title: true, durationMin: true, price: true } },
      staff: { select: { name: true, email: true } },
      tenant: { select: { name: true, slug: true } },
    },
  });

  if (!appointment) notFound();

  const staffName = appointment.staff
    ? appointment.staff.name ?? appointment.staff.email.split("@")[0]
    : null;

  const isPending = appointment.status === AppointmentStatus.PENDING;
  const manageUrl = `/appointments/${token}`;

  return (
    <main className="min-h-screen bg-background print:min-h-0">
      <header className="border-b border-border bg-card print:hidden">
        <div className="container mx-auto flex items-center justify-between gap-4 px-4 py-5">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">{appointment.tenant.name}</h1>
            <p className="mt-0.5 text-sm text-muted-foreground">Booking confirmation</p>
          </div>
          <PrintButton />
        </div>
      </header>

      <div className="container mx-auto max-w-lg px-4 py-10 print:max-w-none print:px-0 print:py-0">
        <article className="rounded-2xl border border-border bg-card p-8 print:rounded-none print:border-0 print:p-0 print:shadow-none">
          <div className="mb-6 flex items-start justify-between gap-4 print:mb-4">
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground print:text-black">
                {appointment.tenant.name}
              </p>
              <h2 className="mt-1 text-xl font-bold print:text-2xl">
                {isPending ? "Booking request" : "Appointment confirmation"}
              </h2>
            </div>
            <div
              className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full print:border print:bg-white ${
                isPending
                  ? "bg-amber-100 text-amber-700 print:border-amber-700"
                  : "bg-green-100 text-green-700 print:border-green-700"
              }`}
            >
              <Check className="h-6 w-6" />
            </div>
          </div>

          <p className="mb-6 text-sm text-muted-foreground print:mb-4 print:text-black">
            {isPending ? (
              <>
                Hi {appointment.customerName}, your appointment request has been received and
                is pending confirmation. The business will confirm your booking shortly. Save
                or print this page as your receipt — no email confirmation is sent.
              </>
            ) : (
              <>
                Hi {appointment.customerName}, your appointment is confirmed. Save or print
                this page as your receipt — no email confirmation is sent.
              </>
            )}
          </p>

          <dl className="space-y-4 rounded-lg border border-border bg-muted/30 p-4 text-sm print:border-black print:bg-white">
            <ConfirmRow label="Service" value={appointment.service.title} />
            <ConfirmRow label="Date & time" value={formatDateTime(appointment.startTime)} />
            <ConfirmRow
              label="Duration"
              value={formatDuration(appointment.service.durationMin)}
            />
            {staffName && <ConfirmRow label="Provider" value={staffName} />}
            <ConfirmRow label="Status" value={formatStatus(appointment.status)} />
            {appointment.customerEmail && (
              <ConfirmRow label="Email" value={appointment.customerEmail} />
            )}
            {appointment.customerPhone && (
              <ConfirmRow label="Phone" value={appointment.customerPhone} />
            )}
            {appointment.service.price != null && (
              <ConfirmRow
                label="Price"
                value={new Intl.NumberFormat("en-US", {
                  style: "currency",
                  currency: "USD",
                }).format(appointment.service.price)}
              />
            )}
            {appointment.notes && <ConfirmRow label="Notes" value={appointment.notes} />}
          </dl>

          <div className="mt-6 rounded-lg border border-dashed border-border p-4 text-xs text-muted-foreground print:mt-4 print:border-black print:text-black">
            <p className="font-medium text-foreground print:text-black">Reference</p>
            <p className="mt-1 font-mono break-all">{appointment.id}</p>
          </div>

          <div className="mt-8 flex flex-wrap gap-3 print:hidden">
            <Link
              href={manageUrl}
              className="rounded-md border border-border px-4 py-2 text-sm font-medium transition-colors hover:bg-accent"
            >
              Manage booking
            </Link>
            <PrintButton />
          </div>

          <p className="mt-6 hidden text-xs text-muted-foreground print:block">
            Need to change or cancel? Visit {manageUrl} (full URL on your device).
          </p>
        </article>
      </div>
    </main>
  );
}

function ConfirmRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex gap-3">
      <dt className="w-28 shrink-0 text-muted-foreground print:text-black">{label}</dt>
      <dd className="min-w-0 font-medium">{value}</dd>
    </div>
  );
}

function formatStatus(status: string): string {
  return status.charAt(0) + status.slice(1).toLowerCase();
}
