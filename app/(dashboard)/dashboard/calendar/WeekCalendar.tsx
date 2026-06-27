"use client";

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createPortal } from "react-dom";
import { AppointmentStatus } from "@prisma/client";
import { cn } from "@/lib/utils";
import { getServiceColor } from "@/lib/service-colors";
import { ChevronLeft, ChevronRight } from "lucide-react";

interface CalendarEvent {
  id: string;
  startTime: string;
  customerName: string;
  serviceId: string;
  serviceTitle: string;
  durationMin: number;
  status: AppointmentStatus;
  staffName: string | null;
}

interface BlockedInterval {
  id: string;
  startTime: string;
  endTime: string;
  reason: string | null;
}

interface StaffOption {
  id: string;
  name: string;
}

interface ServiceLegendItem {
  id: string;
  title: string;
}

interface WeekCalendarProps {
  weekStart: string;
  events: CalendarEvent[];
  blocks: BlockedInterval[];
  counts: { total: number; confirmed: number; pending: number };
  staffOptions: StaffOption[];
  serviceLegend: ServiceLegendItem[];
  activeStaff?: string;
}

interface LaidOutEvent extends CalendarEvent {
  startMin: number;
  endMin: number;
  lane: number;
  lanes: number;
}

interface LaidOutBlock extends BlockedInterval {
  startMin: number;
  endMin: number;
}

interface TooltipState {
  event: LaidOutEvent;
  x: number;
  y: number;
}

function layoutDayEvents(dayEvents: CalendarEvent[]): LaidOutEvent[] {
  const sorted: LaidOutEvent[] = dayEvents
    .map((e) => {
      const d = new Date(e.startTime);
      const startMin = d.getHours() * 60 + d.getMinutes();
      return { ...e, startMin, endMin: startMin + e.durationMin, lane: 0, lanes: 1 };
    })
    .sort((a, b) => a.startMin - b.startMin || a.endMin - b.endMin);

  const result: LaidOutEvent[] = [];
  let cluster: LaidOutEvent[] = [];
  let clusterEnd = -Infinity;

  const flush = () => {
    const laneEnds: number[] = [];
    for (const ev of cluster) {
      let lane = laneEnds.findIndex((end) => end <= ev.startMin);
      if (lane === -1) {
        lane = laneEnds.length;
        laneEnds.push(ev.endMin);
      } else {
        laneEnds[lane] = ev.endMin;
      }
      ev.lane = lane;
    }
    for (const ev of cluster) ev.lanes = laneEnds.length;
    result.push(...cluster);
    cluster = [];
  };

  for (const ev of sorted) {
    if (cluster.length > 0 && ev.startMin >= clusterEnd) flush();
    cluster.push(ev);
    clusterEnd = Math.max(clusterEnd, ev.endMin);
  }
  if (cluster.length > 0) flush();

  return result;
}

function layoutDayBlocks(dayBlocks: BlockedInterval[]): LaidOutBlock[] {
  return dayBlocks
    .map((b) => {
      const start = new Date(b.startTime);
      const end = new Date(b.endTime);
      return {
        ...b,
        startMin: start.getHours() * 60 + start.getMinutes(),
        endMin:
          end.getHours() * 60 +
          end.getMinutes() +
          (end.getDate() !== start.getDate() ? 24 * 60 : 0),
      };
    })
    .filter((b) => b.endMin > b.startMin);
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const HOUR_PX = 56;
const COMPACT_HEIGHT_PX = 36;

const STATUS_BORDER: Record<AppointmentStatus, string> = {
  PENDING: "border-dashed",
  CONFIRMED: "border-solid",
  CANCELLED: "border-solid opacity-60 line-through",
};

const STATUS_BADGE: Record<AppointmentStatus, string> = {
  PENDING: "bg-yellow-100 text-yellow-800 border-yellow-200",
  CONFIRMED: "bg-green-100 text-green-800 border-green-200",
  CANCELLED: "bg-red-100 text-red-800 border-red-200",
};

function toWeekParam(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

function formatTime(d: Date): string {
  return d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

function formatTimeRange(start: Date, durationMin: number): string {
  const end = new Date(start.getTime() + durationMin * 60_000);
  return `${formatTime(start)} – ${formatTime(end)}`;
}

function formatStatus(status: AppointmentStatus): string {
  return status.charAt(0) + status.slice(1).toLowerCase();
}

export default function WeekCalendar({
  weekStart,
  events,
  blocks,
  counts,
  staffOptions,
  serviceLegend,
  activeStaff,
}: WeekCalendarProps) {
  const router = useRouter();
  const start = useMemo(() => new Date(weekStart), [weekStart]);
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);

  const staffQuery = activeStaff ? `&staff=${activeStaff}` : "";

  const showTooltip = useCallback((event: LaidOutEvent, el: HTMLElement) => {
    const rect = el.getBoundingClientRect();
    setTooltip({
      event,
      x: rect.left + rect.width / 2,
      y: rect.top,
    });
  }, []);

  const hideTooltip = useCallback(() => setTooltip(null), []);

  function weekHref(d: Date): string {
    return `/dashboard/calendar?week=${toWeekParam(d)}${staffQuery}`;
  }

  function onStaffChange(value: string) {
    const params = new URLSearchParams();
    params.set("week", toWeekParam(start));
    if (value) params.set("staff", value);
    router.push(`/dashboard/calendar?${params.toString()}`);
  }

  const days = useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) => {
        const d = new Date(start);
        d.setDate(start.getDate() + i);
        return d;
      }),
    [start]
  );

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
    for (const b of blocks) {
      const s = new Date(b.startTime);
      const e = new Date(b.endTime);
      if (s.getHours() < min) min = s.getHours();
      const endH = Math.ceil((e.getHours() * 60 + e.getMinutes()) / 60);
      if (endH > max) max = endH;
    }
    return { startHour: Math.max(0, min), endHour: Math.min(24, Math.max(max, min + 1)) };
  }, [events, blocks]);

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
    return map.map(layoutDayEvents);
  }, [events, start]);

  const blocksByDay = useMemo(() => {
    const map: BlockedInterval[][] = [[], [], [], [], [], [], []];
    for (const b of blocks) {
      const idx = Math.floor(
        (new Date(b.startTime).getTime() - start.getTime()) / 86_400_000
      );
      if (idx >= 0 && idx < 7) map[idx].push(b);
    }
    return map.map(layoutDayBlocks);
  }, [blocks, start]);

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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Link
            href={weekHref(prevWeek)}
            className="rounded-md border border-border p-1.5 text-muted-foreground hover:bg-accent transition-colors"
            aria-label="Previous week"
          >
            <ChevronLeft className="h-4 w-4" />
          </Link>
          <Link
            href={weekHref(new Date())}
            className="rounded-md border border-border px-3 py-1.5 text-sm font-medium hover:bg-accent transition-colors"
          >
            Today
          </Link>
          <Link
            href={weekHref(nextWeek)}
            className="rounded-md border border-border p-1.5 text-muted-foreground hover:bg-accent transition-colors"
            aria-label="Next week"
          >
            <ChevronRight className="h-4 w-4" />
          </Link>
          <span className="ml-2 text-sm font-semibold">{rangeLabel}</span>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
          <select
            value={activeStaff ?? ""}
            onChange={(e) => onStaffChange(e.target.value)}
            className="rounded-md border border-border bg-background px-2 py-1.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            aria-label="Filter by staff"
          >
            <option value="">All staff</option>
            {staffOptions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <span>
            <span className="font-semibold text-foreground">{counts.total}</span> this week
          </span>
          <span className="text-muted-foreground">
            {counts.confirmed} confirmed · {counts.pending} pending
          </span>
        </div>
      </div>

      {serviceLegend.length > 0 && (
        <div className="flex flex-wrap gap-3 text-xs">
          {serviceLegend.map((s) => {
            const color = getServiceColor(s.id);
            return (
              <span key={s.id} className="flex items-center gap-1.5 text-muted-foreground">
                <span className={cn("h-2.5 w-2.5 rounded-sm border", color.bg, color.border)} />
                {s.title}
              </span>
            );
          })}
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <span className="h-2.5 w-2.5 rounded-sm bg-muted border border-border" />
            Blocked
          </span>
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <div className="min-w-[760px]">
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
                  <p className="text-xs text-muted-foreground">{WEEKDAYS[d.getDay()]}</p>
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

          <div className="grid grid-cols-[56px_repeat(7,1fr)]">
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

                  {blocksByDay[dayIdx].map((b) => {
                    const top = ((b.startMin - startHour * 60) / 60) * HOUR_PX;
                    const height = Math.max(((b.endMin - b.startMin) / 60) * HOUR_PX, 18);
                    return (
                      <div
                        key={b.id}
                        style={{ top, height, left: 2, right: 2 }}
                        className="absolute overflow-hidden rounded-md border border-border bg-muted/80 px-1.5 py-1 text-[10px] leading-tight text-muted-foreground"
                        title={b.reason ?? "Blocked"}
                      >
                        <p className="font-medium truncate">{b.reason ?? "Blocked"}</p>
                      </div>
                    );
                  })}

                  {eventsByDay[dayIdx].map((e) => {
                    const d0 = new Date(e.startTime);
                    const top = ((e.startMin - startHour * 60) / 60) * HOUR_PX;
                    const height = Math.max((e.durationMin / 60) * HOUR_PX, 22);
                    const widthPct = 100 / e.lanes;
                    const leftPct = e.lane * widthPct;
                    const color = getServiceColor(e.serviceId);
                    const compact = height < COMPACT_HEIGHT_PX;

                    return (
                      <div
                        key={e.id}
                        style={{
                          top,
                          height,
                          left: `calc(${leftPct}% + 2px)`,
                          width: `calc(${widthPct}% - 4px)`,
                        }}
                        className={cn(
                          "absolute overflow-hidden rounded-md border-2 px-1.5 py-0.5 text-[11px] leading-tight cursor-default",
                          "hover:ring-2 hover:ring-primary/40 hover:z-20 transition-shadow",
                          color.bg,
                          color.border,
                          color.text,
                          STATUS_BORDER[e.status]
                        )}
                        onMouseEnter={(ev) => showTooltip(e, ev.currentTarget)}
                        onMouseLeave={hideTooltip}
                      >
                        <p className="font-semibold truncate">{formatTime(d0)}</p>
                        {!compact && (
                          <>
                            <p className="truncate">{e.customerName}</p>
                            <p className="truncate opacity-80">{e.serviceTitle}</p>
                            {e.staffName && (
                              <p className="truncate opacity-70">w/ {e.staffName}</p>
                            )}
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {tooltip &&
        createPortal(
          <AppointmentTooltip
            event={tooltip.event}
            x={tooltip.x}
            y={tooltip.y}
          />,
          document.body
        )}

      <p className="text-xs text-muted-foreground">
        Colors indicate service type. Hover an appointment for full details. Dashed border =
        pending. Manage statuses on the{" "}
        <Link href="/dashboard/appointments" className="text-primary underline">
          Appointments
        </Link>{" "}
        page.
      </p>
    </div>
  );
}

function AppointmentTooltip({
  event,
  x,
  y,
}: {
  event: LaidOutEvent;
  x: number;
  y: number;
}) {
  const start = new Date(event.startTime);
  const color = getServiceColor(event.serviceId);

  return (
    <div
      className="pointer-events-none fixed z-[100] w-64 rounded-lg border border-border bg-popover p-3 text-popover-foreground shadow-lg"
      style={{
        left: x,
        top: y - 8,
        transform: "translate(-50%, -100%)",
      }}
      role="tooltip"
    >
      <div
        className={cn(
          "absolute left-1/2 bottom-0 h-2 w-2 -translate-x-1/2 translate-y-1/2 rotate-45 border-b border-r border-border bg-popover"
        )}
      />
      <div className="flex items-start justify-between gap-2 mb-2">
        <p className="font-semibold text-sm leading-tight">{event.customerName}</p>
        <span
          className={cn(
            "shrink-0 inline-flex rounded-full border px-2 py-0.5 text-[10px] font-medium",
            STATUS_BADGE[event.status]
          )}
        >
          {formatStatus(event.status)}
        </span>
      </div>
      <dl className="space-y-1.5 text-xs">
        <TooltipRow label="Time" value={formatTimeRange(start, event.durationMin)} />
        <TooltipRow label="Service">
          <span className="inline-flex items-center gap-1.5">
            <span className={cn("h-2 w-2 rounded-sm border shrink-0", color.bg, color.border)} />
            {event.serviceTitle}
          </span>
        </TooltipRow>
        <TooltipRow label="Duration" value={`${event.durationMin} min`} />
        {event.staffName && <TooltipRow label="Provider" value={event.staffName} />}
      </dl>
    </div>
  );
}

function TooltipRow({
  label,
  value,
  children,
}: {
  label: string;
  value?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex gap-2">
      <dt className="w-16 shrink-0 text-muted-foreground">{label}</dt>
      <dd className="min-w-0 font-medium">{children ?? value}</dd>
    </div>
  );
}

function formatHour(h: number): string {
  const period = h < 12 ? "AM" : "PM";
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour} ${period}`;
}
