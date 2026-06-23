import { PrismaClient, UserRole } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  // Seed a default Plan
  const plan = await prisma.plan.upsert({
    where: { id: "plan-starter" },
    update: {},
    create: {
      id: "plan-starter",
      name: "Starter",
      price: 29.0,
      max_appointments: 100,
    },
  });

  // Seed a demo Tenant
  const tenant = await prisma.tenant.upsert({
    where: { slug: "demo-salon" },
    update: {},
    create: {
      name: "Demo Salon",
      slug: "demo-salon",
      planId: plan.id,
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
    update: {},
    create: {
      email: "owner@demo-salon.com",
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
