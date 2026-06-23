import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { UserRole } from "@prisma/client";
import DashboardNav from "@/components/dashboard/DashboardNav";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();

  if (!session) redirect("/login");
  if (session.role === UserRole.SUPER_ADMIN) redirect("/admin");

  return (
    <div className="min-h-screen flex flex-col">
      <DashboardNav tenantId={session.tenantId ?? ""} />
      <main className="flex-1 container mx-auto px-4 py-8">{children}</main>
    </div>
  );
}
