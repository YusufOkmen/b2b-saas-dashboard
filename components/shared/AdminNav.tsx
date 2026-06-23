"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { Building2, CreditCard, LogOut } from "lucide-react";

const NAV_ITEMS = [
  { label: "Tenants", href: "/admin/tenants", icon: Building2 },
  { label: "Plans", href: "/admin/plans", icon: CreditCard },
];

export default function AdminNav() {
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
          <span className="text-xs font-medium bg-destructive/10 text-destructive px-2 py-0.5 rounded-full mr-4">
            Super Admin
          </span>
          {NAV_ITEMS.map(({ label, href, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className={cn(
                "flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                pathname.startsWith(href)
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
