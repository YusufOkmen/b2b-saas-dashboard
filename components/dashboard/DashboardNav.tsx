"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { CalendarDays, CalendarRange, Wrench, Users, Settings, LogOut, BarChart3 } from "lucide-react";

interface DashboardNavProps {
  tenantId: string;
}

const NAV_ITEMS = [
  { label: "Overview", href: "/dashboard", icon: CalendarDays },
  { label: "Calendar", href: "/dashboard/calendar", icon: CalendarRange },
  { label: "Appointments", href: "/dashboard/appointments", icon: CalendarDays },
  { label: "Services", href: "/dashboard/services", icon: Wrench },
  { label: "Staff", href: "/dashboard/staff", icon: Users },
  { label: "Analytics", href: "/dashboard/analytics", icon: BarChart3 },
  { label: "Settings", href: "/dashboard/settings", icon: Settings },
];

export default function DashboardNav({ tenantId: _tenantId }: DashboardNavProps) {
  const pathname = usePathname();

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.href = "/login";
  }

  return (
    <header className="border-b border-border bg-card">
      <nav className="container mx-auto flex items-center justify-between px-4 h-14">
        <div className="flex items-center gap-1">
          <span className="font-bold mr-4 text-primary">AppointFlow</span>
          {NAV_ITEMS.map(({ label, href, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className={cn(
                "flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                pathname === href
                  ? "bg-primary/10 text-primary"
                  : "text-muted-foreground hover:text-foreground hover:bg-accent"
              )}
            >
              <Icon className="h-4 w-4" />
              {label}
            </Link>
          ))}
        </div>

        <button
          onClick={handleLogout}
          className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-destructive transition-colors"
        >
          <LogOut className="h-4 w-4" />
          Sign out
        </button>
      </nav>
    </header>
  );
}
