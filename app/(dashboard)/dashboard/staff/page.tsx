import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { UserRole } from "@prisma/client";
import { CalendarClock } from "lucide-react";
import InviteStaffForm from "./InviteStaffForm";
import RemoveStaffButton from "./RemoveStaffButton";

export const metadata: Metadata = { title: "Staff" };

const ROLE_LABELS: Record<UserRole, string> = {
  SUPER_ADMIN: "Super Admin",
  OWNER: "Owner",
  STAFF: "Staff",
};

const ROLE_STYLES: Record<UserRole, string> = {
  SUPER_ADMIN: "bg-purple-50 text-purple-700 border-purple-200",
  OWNER: "bg-blue-50 text-blue-700 border-blue-200",
  STAFF: "bg-gray-50 text-gray-700 border-gray-200",
};

export default async function StaffPage() {
  const session = await getSession();
  if (!session?.tenantId) redirect("/login");

  const members = await prisma.user.findMany({
    where: { tenantId: session.tenantId },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      createdAt: true,
      _count: { select: { availability: true } },
    },
  });

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Staff</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Manage team members who can access this dashboard.
        </p>
      </div>

      {/* Staff list */}
      <div className="rounded-xl border border-border bg-card overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/50">
              <th className="text-left px-4 py-3 font-medium">Name</th>
              <th className="text-left px-4 py-3 font-medium">Email</th>
              <th className="text-left px-4 py-3 font-medium">Role</th>
              <th className="text-left px-4 py-3 font-medium">Schedule</th>
              <th className="text-left px-4 py-3 font-medium">Actions</th>
            </tr>
          </thead>
          <tbody>
            {members.map((member) => (
              <tr key={member.id} className="border-b border-border last:border-0 hover:bg-muted/20 transition-colors">
                <td className="px-4 py-3 font-medium">{member.name ?? "—"}</td>
                <td className="px-4 py-3 text-muted-foreground">{member.email}</td>
                <td className="px-4 py-3">
                  <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium ${ROLE_STYLES[member.role]}`}>
                    {ROLE_LABELS[member.role]}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <Link
                    href={`/dashboard/staff/${member.id}`}
                    className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1 text-xs font-medium hover:bg-accent transition-colors"
                  >
                    <CalendarClock className="h-3.5 w-3.5" />
                    {member._count.availability > 0
                      ? `${member._count.availability} day${member._count.availability > 1 ? "s" : ""}`
                      : "Set schedule"}
                  </Link>
                </td>
                <td className="px-4 py-3">
                  {member.role !== UserRole.OWNER ? (
                    <RemoveStaffButton
                      userId={member.id}
                      tenantId={session.tenantId!}
                      currentUserId={session.sub}
                    />
                  ) : (
                    <span className="text-xs text-muted-foreground">—</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Invite staff */}
      <div className="rounded-xl border border-border bg-card p-6 max-w-md">
        <h2 className="text-base font-semibold mb-1">Invite Staff Member</h2>
        <p className="text-sm text-muted-foreground mb-4">
          Staff members can view and manage appointments but cannot change settings.
        </p>
        <InviteStaffForm tenantId={session.tenantId} />
      </div>
    </div>
  );
}
