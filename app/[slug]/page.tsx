import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { formatPrice, formatDuration } from "@/lib/utils";
import BookingCalendar from "@/components/booking/BookingCalendar";
import { UserRole } from "@prisma/client";
import type { TenantWithPlan } from "@/types";

// ─── Types ──────────────────────────────────────────────────────────────────

interface PageProps {
  params: Promise<{ slug: string }>;
}

// ─── Dynamic metadata ────────────────────────────────────────────────────────

export async function generateMetadata(
  { params }: PageProps
): Promise<Metadata> {
  const { slug } = await params;
  const tenant = await getTenantBySlug(slug);

  if (!tenant) {
    return { title: "Business Not Found" };
  }

  return {
    title: tenant.name,
    description: `Book an appointment with ${tenant.name}.`,
  };
}

// ─── Data fetching ───────────────────────────────────────────────────────────

/**
 * Fetch the tenant and its active services in a single round-trip.
 * Returns `null` when no tenant matches the given slug, which causes
 * the page to render a 404 via Next.js `notFound()`.
 *
 * Security note: Only data belonging to the matched `tenantId` is
 * selected — no cross-tenant leakage is possible at the query level.
 */
async function getTenantBySlug(slug: string): Promise<TenantWithPlan | null> {
  return prisma.tenant.findUnique({
    where: { slug },
    include: {
      plan: true,
    },
  });
}

async function getServicesByTenantId(tenantId: string) {
  return prisma.service.findMany({
    where: { tenantId },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      title: true,
      durationMin: true,
      price: true,
    },
  });
}

/**
 * Bookable providers: staff/owners that have at least one weekly working
 * window. Each carries the weekdays they work so the calendar can disable
 * days nobody is available.
 */
async function getBookableStaff(tenantId: string) {
  const staff = await prisma.user.findMany({
    where: {
      tenantId,
      role: { in: [UserRole.OWNER, UserRole.STAFF] },
      availability: { some: {} },
    },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      name: true,
      email: true,
      availability: { select: { dayOfWeek: true } },
    },
  });

  return staff.map((s) => ({
    id: s.id,
    name: s.name ?? s.email.split("@")[0],
    workingDays: s.availability.map((a) => a.dayOfWeek),
  }));
}

// ─── Page ────────────────────────────────────────────────────────────────────

export default async function TenantBookingPage({ params }: PageProps) {
  const { slug } = await params;
  const tenant = await getTenantBySlug(slug);

  // Triggers Next.js built-in 404 page
  if (!tenant) {
    notFound();
  }

  const [services, staff] = await Promise.all([
    getServicesByTenantId(tenant.id),
    getBookableStaff(tenant.id),
  ]);

  return (
    <main className="min-h-screen bg-background">
      {/* ── Header ── */}
      <header className="border-b border-border bg-card">
        <div className="container mx-auto flex items-center justify-between px-4 py-5">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">{tenant.name}</h1>
            <p className="text-sm text-muted-foreground mt-0.5">
              Book your appointment online — no registration required.
            </p>
          </div>
        </div>
      </header>

      <div className="container mx-auto px-4 py-10 space-y-10">
        {/* ── Service catalogue ── */}
        <section>
          <h2 className="text-lg font-semibold mb-5">Our Services</h2>

          {services.length === 0 ? (
            <p className="text-muted-foreground">
              No services available at the moment. Please check back soon.
            </p>
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {services.map((service) => (
                <li
                  key={service.id}
                  className="rounded-xl border border-border bg-card p-5 shadow-sm"
                >
                  <p className="font-semibold">{service.title}</p>
                  <p className="text-sm text-muted-foreground mt-1">
                    {formatDuration(service.durationMin)}
                    {service.price != null && (
                      <> &middot; {formatPrice(service.price)}</>
                    )}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* ── Self-service booking calendar ── */}
        <section>
          <h2 className="text-lg font-semibold mb-5">Book an Appointment</h2>
          <BookingCalendar
            tenantSlug={tenant.slug}
            services={services}
            staff={staff}
          />
        </section>
      </div>
    </main>
  );
}
