import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { UserRole } from "@prisma/client";
import { ChevronLeft } from "lucide-react";
import StaffScheduleForm from "./StaffScheduleForm";

export const metadata: Metadata = { title: "Staff Schedule" };

interface PageProps {
  params: Promise<{ userId: string }>;
}

export default async function StaffSchedulePage({ params }: PageProps) {
  const session = await getSession();
  if (!session?.tenantId) redirect("/login");
  // Only the owner manages staff schedules.
  if (session.role !== UserRole.OWNER && session.role !== UserRole.SUPER_ADMIN) {
    redirect("/dashboard");
  }

  const { userId } = await params;

  const member = await prisma.user.findFirst({
    where: { id: userId, tenantId: session.tenantId },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      availability: {
        orderBy: { dayOfWeek: "asc" },
        select: { dayOfWeek: true, startTime: true, endTime: true },
      },
    },
  });

  if (!member) notFound();

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <Link
          href="/dashboard/staff"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          <ChevronLeft className="h-4 w-4" />
          Back to staff
        </Link>
        <h1 className="mt-2 text-2xl font-bold tracking-tight">
          {member.name ?? member.email}&rsquo;s Schedule
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Set the weekly working hours customers can book this provider for.
        </p>
      </div>

      <StaffScheduleForm
        tenantId={session.tenantId}
        userId={member.id}
        initialWindows={member.availability}
      />
    </div>
  );
}
