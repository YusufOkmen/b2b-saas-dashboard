"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AppointmentStatus } from "@prisma/client";
import { cn } from "@/lib/utils";

interface StatusTabsProps {
  active?: AppointmentStatus;
  counts: Partial<Record<AppointmentStatus, number>>;
}

const TABS: { label: string; value?: AppointmentStatus }[] = [
  { label: "All" },
  { label: "Pending",   value: AppointmentStatus.PENDING },
  { label: "Confirmed", value: AppointmentStatus.CONFIRMED },
  { label: "Cancelled", value: AppointmentStatus.CANCELLED },
];

export default function StatusTabs({ active, counts }: StatusTabsProps) {
  const pathname = usePathname();

  return (
    <div className="flex gap-1 border-b border-border">
      {TABS.map(({ label, value }) => {
        const href = value
          ? `${pathname}?status=${value}`
          : pathname;
        const isActive = active === value;
        const count = value
          ? (counts[value] ?? 0)
          : Object.values(counts).reduce((a, b) => a + (b ?? 0), 0);

        return (
          <Link
            key={label}
            href={href}
            className={cn(
              "px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors",
              isActive
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground"
            )}
          >
            {label}
            <span className={cn(
              "ml-2 rounded-full px-1.5 py-0.5 text-xs font-medium",
              isActive ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"
            )}>
              {count}
            </span>
          </Link>
        );
      })}
    </div>
  );
}
