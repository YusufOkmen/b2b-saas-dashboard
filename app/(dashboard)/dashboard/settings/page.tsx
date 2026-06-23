import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import ChangePasswordForm from "./ChangePasswordForm";
import AvailabilityForm from "./AvailabilityForm";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const session = await getSession();
  if (!session?.tenantId) redirect("/login");

  const [tenant, user] = await Promise.all([
    prisma.tenant.findUnique({
      where: { id: session.tenantId },
      include: { plan: { select: { name: true, price: true, max_appointments: true } } },
    }),
    prisma.user.findUnique({
      where: { id: session.sub },
      select: { id: true, email: true, role: true },
    }),
  ]);

  if (!tenant || !user) redirect("/login");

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
            Set the hours and days customers can self-book on your public calendar.
          </p>
        </div>
        <AvailabilityForm
          tenantId={tenant.id}
          initial={{
            openTime: tenant.openTime,
            closeTime: tenant.closeTime,
            slotMinutes: tenant.slotMinutes,
            workingDays: tenant.workingDays,
          }}
        />
      </section>

      {/* Subscription */}
      <section className="rounded-xl border border-border bg-card p-6 space-y-4">
        <h2 className="text-base font-semibold">Subscription</h2>
        <InfoRow label="Current Plan" value={tenant.plan.name} />
        <InfoRow label="Monthly Price" value={`$${tenant.plan.price.toFixed(2)}`} />
        <InfoRow label="Appointment Limit" value={tenant.plan.max_appointments.toLocaleString()} />
        <p className="text-xs text-muted-foreground pt-1">
          To change your plan, contact your administrator.
        </p>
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
