import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { UserRole } from "@prisma/client";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { AppointmentStatus } from "@prisma/client";
import { monthBoundsInTimezone } from "@/lib/timezone";
import { isStripeConfigured } from "@/lib/stripe";
import ChangePasswordForm from "./ChangePasswordForm";
import AvailabilityForm from "./AvailabilityForm";
import PlanUpgradeForm from "./PlanUpgradeForm";

export const metadata: Metadata = { title: "Settings" };

interface PageProps {
  searchParams: Promise<{ billing?: string }>;
}

export default async function SettingsPage({ searchParams }: PageProps) {
  const session = await getSession();
  if (!session?.tenantId) redirect("/login");

  const { billing } = await searchParams;

  const [tenant, user, plans] = await Promise.all([
    prisma.tenant.findUnique({
      where: { id: session.tenantId },
      include: {
        plan: {
          select: { id: true, name: true, price: true, max_appointments: true },
        },
      },
    }),
    prisma.user.findUnique({
      where: { id: session.sub },
      select: { id: true, email: true, role: true },
    }),
    prisma.plan.findMany({
      orderBy: { price: "asc" },
      select: {
        id: true,
        name: true,
        price: true,
        max_appointments: true,
        stripePriceId: true,
      },
    }),
  ]);

  if (!tenant || !user) redirect("/login");

  const { monthStart, monthEnd } = monthBoundsInTimezone(new Date(), tenant.timezone);
  const appointmentsThisMonth = await prisma.appointment.count({
    where: {
      tenantId: tenant.id,
      status: { not: AppointmentStatus.CANCELLED },
      startTime: { gte: monthStart, lt: monthEnd },
    },
  });

  const bookingUrl = `${process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"}/${tenant.slug}`;

  return (
    <div className="space-y-8 max-w-2xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Account and workspace information.
        </p>
      </div>

      {/* Business info */}
      <section className="rounded-xl border border-border bg-card p-6 space-y-4">
        <h2 className="text-base font-semibold">Business Details</h2>
        <InfoRow label="Business Name" value={tenant.name} />
        <InfoRow label="URL Slug" value={`/${tenant.slug}`} mono />
        <InfoRow
          label="Public Booking Page"
          value={bookingUrl}
          link={bookingUrl}
        />
      </section>

      {/* Booking availability */}
      <section className="rounded-xl border border-border bg-card p-6 space-y-4">
        <div>
          <h2 className="text-base font-semibold">Booking Availability</h2>
          <p className="text-sm text-muted-foreground mt-1">
            The <span className="font-medium">slot length</span> sets the booking grid
            (e.g. every 30 min). Each provider&rsquo;s actual working hours are set per
            person under{" "}
            <Link href="/dashboard/staff" className="text-primary underline">
              Staff
            </Link>
            .
          </p>
        </div>
        <AvailabilityForm
          tenantId={tenant.id}
          initial={{
            openTime: tenant.openTime,
            closeTime: tenant.closeTime,
            slotMinutes: tenant.slotMinutes,
            workingDays: tenant.workingDays,
            timezone: tenant.timezone,
          }}
        />
      </section>

      {/* Subscription */}
      <section className="rounded-xl border border-border bg-card p-6 space-y-4">
        <h2 className="text-base font-semibold">Subscription</h2>

        {billing === "success" && (
          <p className="rounded-md border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800">
            Payment received — your plan has been updated.
          </p>
        )}
        {billing === "cancelled" && (
          <p className="rounded-md border border-border bg-muted/50 px-3 py-2 text-sm text-muted-foreground">
            Checkout was cancelled. No changes were made.
          </p>
        )}

        <InfoRow label="Current Plan" value={tenant.plan.name} />
        <InfoRow label="Monthly Price" value={`$${tenant.plan.price.toFixed(2)}`} />
        <InfoRow
          label="Appointments This Month"
          value={`${appointmentsThisMonth.toLocaleString()} / ${tenant.plan.max_appointments.toLocaleString()}`}
        />
        <InfoRow label="Timezone" value={tenant.timezone} mono />
        <PlanUpgradeForm
          plans={plans}
          currentPlanId={tenant.plan.id}
          isOwner={user.role === UserRole.OWNER}
          stripeEnabled={isStripeConfigured()}
          subscriptionStatus={tenant.subscriptionStatus}
        />
      </section>

      {/* Account */}
      <section className="rounded-xl border border-border bg-card p-6 space-y-4">
        <h2 className="text-base font-semibold">Your Account</h2>
        <InfoRow label="Email" value={user.email} />
        <InfoRow label="Role" value={user.role.charAt(0) + user.role.slice(1).toLowerCase()} />
      </section>

      {/* Change password */}
      <section className="rounded-xl border border-border bg-card p-6 space-y-4">
        <div>
          <h2 className="text-base font-semibold">Change Password</h2>
          <p className="text-sm text-muted-foreground mt-1">
            Update your login password.
          </p>
        </div>
        <ChangePasswordForm userId={user.id} />
      </section>
    </div>
  );
}

function InfoRow({
  label,
  value,
  mono = false,
  link,
}: {
  label: string;
  value: string;
  mono?: boolean;
  link?: string;
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-1 border-b border-border last:border-0">
      <span className="text-sm text-muted-foreground shrink-0">{label}</span>
      {link ? (
        <a
          href={link}
          target="_blank"
          rel="noreferrer"
          className="text-sm text-primary underline underline-offset-2 truncate hover:opacity-70 transition-opacity"
        >
          {value}
        </a>
      ) : (
        <span className={`text-sm text-right ${mono ? "font-mono" : "font-medium"}`}>
          {value}
        </span>
      )}
    </div>
  );
}
