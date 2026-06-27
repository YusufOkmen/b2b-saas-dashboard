/**
 * Availability engine.
 *
 * Slot and overlap logic uses absolute UTC instants. Calendar days and
 * staff HH:mm windows are interpreted in the tenant's IANA timezone.
 */

import { dayBoundsInTimezone, getZonedParts, zonedDateTimeToUtc } from "@/lib/timezone";

export interface AvailabilityConfig {
  openTime: string;
  closeTime: string;
  slotMinutes: number;
  workingDays: number[];
}

export interface BusySlot {
  start: Date;
  end: Date;
}

export interface DayWindow {
  startMin: number;
  endMin: number;
}

export interface StaffSchedule {
  staffId: string;
  window: DayWindow | null;
  busy: BusySlot[];
}

export interface StaffSlot {
  start: Date;
  staffIds: string[];
}

const MINUTE = 60_000;

function parseHM(value: string): { h: number; m: number } {
  const [h, m] = value.split(":").map((n) => Number.parseInt(n, 10));
  return { h: Number.isFinite(h) ? h : 0, m: Number.isFinite(m) ? m : 0 };
}

/** Convert "HH:mm" to minutes from midnight. */
export function hmToMinutes(value: string): number {
  const { h, m } = parseHM(value);
  return h * 60 + m;
}

function overlapsBusy(start: Date, end: Date, busy: BusySlot[]): boolean {
  const s = start.getTime();
  const e = end.getTime();
  return busy.some((b) => {
    const bStart = b.start.getTime();
    const bEnd = b.end.getTime();
    return s < bEnd && e > bStart;
  });
}

export function isWorkingDay(dayOfWeek: number, config: AvailabilityConfig): boolean {
  return config.workingDays.includes(dayOfWeek);
}

/**
 * Compute every bookable slot for a day across staff schedules.
 * `dayStart` is UTC midnight of the calendar day in the tenant timezone.
 */
export function computeStaffDaySlots(opts: {
  dateStr: string;
  timeZone: string;
  dayStart: Date;
  serviceDuration: number;
  slotMinutes: number;
  staff: StaffSchedule[];
  now?: Date;
}): StaffSlot[] {
  const { dateStr, timeZone, dayStart, serviceDuration, slotMinutes, staff, now = new Date() } =
    opts;
  if (serviceDuration <= 0) return [];

  let minStart = Infinity;
  let maxEnd = -Infinity;
  for (const s of staff) {
    if (s.window) {
      minStart = Math.min(minStart, s.window.startMin);
      maxEnd = Math.max(maxEnd, s.window.endMin);
    }
  }
  if (!Number.isFinite(minStart)) return [];

  const step = Math.max(slotMinutes, 1);
  const slots: StaffSlot[] = [];

  for (let m = minStart; m + serviceDuration <= maxEnd; m += step) {
    const h = Math.floor(m / 60);
    const min = m % 60;
    const timeStr = `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
    const slotStart = zonedDateTimeToUtc(dateStr, timeStr, timeZone);
    const slotEnd = new Date(slotStart.getTime() + serviceDuration * MINUTE);
    if (slotStart.getTime() < now.getTime()) continue;

    const staffIds: string[] = [];
    for (const s of staff) {
      if (!s.window) continue;
      if (m < s.window.startMin || m + serviceDuration > s.window.endMin) continue;
      if (overlapsBusy(slotStart, slotEnd, s.busy)) continue;
      staffIds.push(s.staffId);
    }

    if (staffIds.length > 0) slots.push({ start: slotStart, staffIds });
  }

  return slots;
}

/**
 * Authoritative server-side check that a staff member is free for a slot.
 */
export function isStaffSlotAvailable(opts: {
  start: Date;
  end: Date;
  slotMinutes: number;
  schedule: StaffSchedule;
  timeZone: string;
  now?: Date;
}): boolean {
  const { start, end, slotMinutes, schedule, timeZone, now = new Date() } = opts;
  if (end.getTime() <= start.getTime()) return false;
  if (!schedule.window) return false;
  if (start.getTime() < now.getTime()) return false;

  const parts = getZonedParts(start, timeZone);
  const startMin = parts.hour * 60 + parts.minute;
  const durationMin = Math.round((end.getTime() - start.getTime()) / MINUTE);
  const endMin = startMin + durationMin;

  if (startMin < schedule.window.startMin) return false;
  if (endMin > schedule.window.endMin) return false;

  const step = Math.max(slotMinutes, 1);
  if ((startMin - schedule.window.startMin) % step !== 0) return false;

  return !overlapsBusy(start, end, schedule.busy);
}

/** UTC bounds [start, end) for YYYY-MM-DD in a tenant timezone. */
export function dayBounds(dateStr: string, timeZone: string = "UTC") {
  return dayBoundsInTimezone(dateStr, timeZone);
}
