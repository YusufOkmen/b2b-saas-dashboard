import { AppointmentStatus, PrismaClient, UserRole } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  // Seed plans
  const starter = await prisma.plan.upsert({
    where: { id: "plan-starter" },
    update: {
      stripePriceId: process.env.STRIPE_PRICE_STARTER ?? undefined,
    },
    create: {
      id: "plan-starter",
      name: "Starter",
      price: 29.0,
      max_appointments: 100,
      stripePriceId: process.env.STRIPE_PRICE_STARTER ?? null,
    },
  });

  await prisma.plan.upsert({
    where: { id: "plan-pro" },
    update: {
      stripePriceId: process.env.STRIPE_PRICE_PRO ?? undefined,
    },
    create: {
      id: "plan-pro",
      name: "Pro",
      price: 79.0,
      max_appointments: 500,
      stripePriceId: process.env.STRIPE_PRICE_PRO ?? null,
    },
  });

  // Seed a demo Tenant
  const tenant = await prisma.tenant.upsert({
    where: { slug: "demo-salon" },
    update: {},
    create: {
      name: "Demo Salon",
      slug: "demo-salon",
      planId: starter.id,
      timezone: "Europe/Istanbul",
    },
  });

  // Seed a Super Admin
  await prisma.user.upsert({
    where: { email: "admin@admin.com" },
    update: {},
    create: {
      email: "admin@admin.com",
      password: await bcrypt.hash("Admin1234!", 12),
      role: UserRole.SUPER_ADMIN,
    },
  });

  // Seed a Tenant Owner
  await prisma.user.upsert({
    where: { email: "owner@demo-salon.com" },
    update: { name: "Salon Owner" },
    create: {
      email: "owner@demo-salon.com",
      name: "Salon Owner",
      password: await bcrypt.hash("Owner1234!", 12),
      role: UserRole.OWNER,
      tenantId: tenant.id,
    },
  });

  // Seed Services
  await prisma.service.createMany({
    skipDuplicates: true,
    data: [
      { title: "Haircut", durationMin: 30, price: 25.0, tenantId: tenant.id },
      { title: "Hair Coloring", durationMin: 90, price: 80.0, tenantId: tenant.id },
      { title: "Beard Trim", durationMin: 20, price: 15.0, tenantId: tenant.id },
    ],
  });

  // ── Seed 3 staff members, each with their own weekly schedule ──
  // dayOfWeek: 0 = Sunday … 6 = Saturday
  const staffPassword = await bcrypt.hash("Staff1234!", 12);

  const staffSeed: {
    email: string;
    name: string;
    schedule: { dayOfWeek: number; startTime: string; endTime: string }[];
  }[] = [
    {
      email: "ava@demo-salon.com",
      name: "Ava Martinez",
      // Mon–Fri, full day
      schedule: [1, 2, 3, 4, 5].map((d) => ({
        dayOfWeek: d,
        startTime: "09:00",
        endTime: "17:00",
      })),
    },
    {
      email: "ben@demo-salon.com",
      name: "Ben Carter",
      // Tue–Sat, mid-morning to evening
      schedule: [2, 3, 4, 5, 6].map((d) => ({
        dayOfWeek: d,
        startTime: "10:00",
        endTime: "18:00",
      })),
    },
    {
      email: "cara@demo-salon.com",
      name: "Cara Lopez",
      // Mon/Wed/Fri afternoons + evenings
      schedule: [1, 3, 5].map((d) => ({
        dayOfWeek: d,
        startTime: "12:00",
        endTime: "20:00",
      })),
    },
  ];

  for (const member of staffSeed) {
    const user = await prisma.user.upsert({
      where: { email: member.email },
      update: { name: member.name, tenantId: tenant.id, role: UserRole.STAFF },
      create: {
        email: member.email,
        name: member.name,
        password: staffPassword,
        role: UserRole.STAFF,
        tenantId: tenant.id,
      },
    });

    // Replace the staff member's schedule idempotently.
    await prisma.staffAvailability.deleteMany({ where: { userId: user.id } });
    await prisma.staffAvailability.createMany({
      data: member.schedule.map((s) => ({ ...s, userId: user.id })),
    });
  }

  // Seed sample appointments across the last 8 weeks for analytics demo data.
  const [services, staffUsers] = await Promise.all([
    prisma.service.findMany({ where: { tenantId: tenant.id } }),
    prisma.user.findMany({
      where: { tenantId: tenant.id, role: UserRole.STAFF },
      select: { id: true },
    }),
  ]);

  if (services.length > 0 && staffUsers.length > 0) {
    await prisma.appointment.deleteMany({ where: { tenantId: tenant.id } });

    const now = Date.now();
    const weekMs = 7 * 86_400_000;
    const sampleCustomers = [
      "Alex Johnson",
      "Jordan Lee",
      "Sam Rivera",
      "Taylor Kim",
      "Casey Morgan",
      "Riley Chen",
      "Jamie Patel",
      "Morgan Davis",
    ];

    const appointments = Array.from({ length: 32 }, (_, i) => {
      const service = services[i % services.length];
      const staff = staffUsers[i % staffUsers.length];
      const weeksAgo = i % 8;
      const dayOffset = (i % 5) + 1;
      const startTime = new Date(
        now - weeksAgo * weekMs + dayOffset * 86_400_000 + (10 + (i % 6)) * 3_600_000
      );
      const endTime = new Date(startTime.getTime() + service.durationMin * 60_000);
      const status =
        i % 5 === 0
          ? AppointmentStatus.PENDING
          : i % 7 === 0
            ? AppointmentStatus.CANCELLED
            : AppointmentStatus.CONFIRMED;

      return {
        customerName: sampleCustomers[i % sampleCustomers.length],
        customerEmail: `customer${i + 1}@example.com`,
        startTime,
        endTime,
        status,
        tenantId: tenant.id,
        serviceId: service.id,
        staffId: staff.id,
      };
    });

    await prisma.appointment.createMany({ data: appointments });
  }

  console.log("✅ Seed complete.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
