"use client";

import Link from "next/link";
import { useMemo } from "react";
import { AppointmentStatus } from "@prisma/client";
import { cn } from "@/lib/utils";
import { ChevronLeft, ChevronRight } from "lucide-react";

interface CalendarEvent {
  id: string;
  startTime: string;
  customerName: string;
  serviceTitle: string;
  durationMin: number;
  status: AppointmentStatus;
}

interface WeekCalendarProps {
  weekStart: string; // ISO, Sunday 00:00 local
  events: CalendarEvent[];
  counts: { total: number; confirmed: number; pending: number };
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const HOUR_PX = 56;

const STATUS_STYLES: Record<AppointmentStatus, string> = {
  PENDING: "bg-yellow-50 border-yellow-300 text-yellow-800",
  CONFIRMED: "bg-green-50 border-green-300 text-green-800",
  CANCELLED: "bg-red-50 border-red-300 text-red-800 line-through opacity-70",
};

function toWeekParam(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

function formatTime(d: Date): string {
  return d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

export default function WeekCalendar({ weekStart, events, counts }: WeekCalendarProps) {
  const start = useMemo(() => new Date(weekStart), [weekStart]);

  const days = useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) => {
        const d = new Date(start);
        d.setDate(start.getDate() + i);
        return d;
      }),
    [start]
  );

  // Determine the visible hour window, expanding to fit any events.
  const { startHour, endHour } = useMemo(() => {
    let min = 8;
    let max = 19;
    for (const e of events) {
      const d = new Date(e.startTime);
      const startH = d.getHours();
      const endH = Math.ceil((d.getHours() * 60 + d.getMinutes() + e.durationMin) / 60);
      if (startH < min) min = startH;
      if (endH > max) max = endH;
    }
    return { startHour: Math.max(0, min), endHour: Math.min(24, Math.max(max, min + 1)) };
  }, [events]);

  const hours = useMemo(
    () => Array.from({ length: endHour - startHour }, (_, i) => startHour + i),
    [startHour, endHour]
  );

  const eventsByDay = useMemo(() => {
    const map: CalendarEvent[][] = [[], [], [], [], [], [], []];
    for (const e of events) {
      const idx = Math.floor(
        (new Date(e.startTime).getTime() - start.getTime()) / 86_400_000
      );
      if (idx >= 0 && idx < 7) map[idx].push(e);
    }
    return map;
  }, [events, start]);

  const prevWeek = new Date(start);
  prevWeek.setDate(start.getDate() - 7);
  const nextWeek = new Date(start);
  nextWeek.setDate(start.getDate() + 7);

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const rangeLabel = `${days[0].toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  })} – ${days[6].toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  })}`;

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Link
            href={`/dashboard/calendar?week=${toWeekParam(prevWeek)}`}
            className="rounded-md border border-border p-1.5 text-muted-foreground hover:bg-accent transition-colors"
            aria-label="Previous week"
          >
            <ChevronLeft className="h-4 w-4" />
          </Link>
          <Link
            href="/dashboard/calendar"
            className="rounded-md border border-border px-3 py-1.5 text-sm font-medium hover:bg-accent transition-colors"
          >
            Today
          </Link>
          <Link
            href={`/dashboard/calendar?week=${toWeekParam(nextWeek)}`}
            className="rounded-md border border-border p-1.5 text-muted-foreground hover:bg-accent transition-colors"
            aria-label="Next week"
          >
            <ChevronRight className="h-4 w-4" />
          </Link>
          <span className="ml-2 text-sm font-semibold">{rangeLabel}</span>
        </div>

        <div className="flex items-center gap-4 text-xs text-muted-foreground">
          <span>
            <span className="font-semibold text-foreground">{counts.total}</span> this week
          </span>
          <LegendDot className="bg-green-400" label={`${counts.confirmed} confirmed`} />
          <LegendDot className="bg-yellow-400" label={`${counts.pending} pending`} />
        </div>
      </div>

      {/* Grid */}
      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <div className="min-w-[760px]">
          {/* Day headers */}
          <div className="grid grid-cols-[56px_repeat(7,1fr)] border-b border-border">
            <div className="border-r border-border" />
            {days.map((d) => {
              const isToday = d.getTime() === today.getTime();
              return (
                <div
                  key={d.toISOString()}
                  className={cn(
                    "border-r border-border px-2 py-2 text-center last:border-r-0",
                    isToday && "bg-primary/5"
                  )}
                >
                  <p className="text-xs text-muted-foreground">
                    {WEEKDAYS[d.getDay()]}
                  </p>
                  <p
                    className={cn(
                      "mx-auto mt-0.5 flex h-7 w-7 items-center justify-center rounded-full text-sm font-semibold",
                      isToday && "bg-primary text-primary-foreground"
                    )}
                  >
                    {d.getDate()}
                  </p>
                </div>
              );
            })}
          </div>

          {/* Time grid */}
          <div className="grid grid-cols-[56px_repeat(7,1fr)]">
            {/* Hour axis */}
            <div className="border-r border-border">
              {hours.map((h) => (
                <div
                  key={h}
                  style={{ height: HOUR_PX }}
                  className="relative border-b border-border last:border-b-0"
                >
                  <span className="absolute -top-2 right-1 text-[10px] text-muted-foreground">
                    {formatHour(h)}
                  </span>
                </div>
              ))}
            </div>

            {/* Day columns */}
            {days.map((d, dayIdx) => {
              const isToday = d.getTime() === today.getTime();
              return (
                <div
                  key={d.toISOString()}
                  className={cn(
                    "relative border-r border-border last:border-r-0",
                    isToday && "bg-primary/[0.03]"
                  )}
                  style={{ height: hours.length * HOUR_PX }}
                >
                  {hours.map((h) => (
                    <div
                      key={h}
                      style={{ height: HOUR_PX }}
                      className="border-b border-border last:border-b-0"
                    />
                  ))}

                  {eventsByDay[dayIdx].map((e) => {
                    const d0 = new Date(e.startTime);
                    const minutesFromTop =
                      d0.getHours() * 60 + d0.getMinutes() - startHour * 60;
                    const top = (minutesFromTop / 60) * HOUR_PX;
                    const height = Math.max((e.durationMin / 60) * HOUR_PX, 22);
                    return (
                      <div
                        key={e.id}
                        style={{ top, height }}
                        className={cn(
                          "absolute left-1 right-1 overflow-hidden rounded-md border px-1.5 py-1 text-[11px] leading-tight",
                          STATUS_STYLES[e.status]
                        )}
                        title={`${e.customerName} · ${e.serviceTitle} · ${formatTime(d0)}`}
                      >
                        <p className="font-semibold truncate">{formatTime(d0)}</p>
                        <p className="truncate">{e.customerName}</p>
                        <p className="truncate opacity-80">{e.serviceTitle}</p>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <p className="text-xs text-muted-foreground">
        Manage statuses on the{" "}
        <Link href="/dashboard/appointments" className="text-primary underline">
          Appointments
        </Link>{" "}
        page.
      </p>
    </div>
  );
}

function formatHour(h: number): string {
  const period = h < 12 ? "AM" : "PM";
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour} ${period}`;
}

function LegendDot({ className, label }: { className: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={cn("h-2 w-2 rounded-full", className)} />
      {label}
    </span>
  );
}
