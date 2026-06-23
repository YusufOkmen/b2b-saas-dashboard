/**
 * Availability engine.
 *
 * Pure, dependency-free helpers that turn a tenant's working-hours
 * configuration plus its existing appointments into a list of bookable
 * time slots. Shared by the public availability API, the booking POST
 * handler (server-side conflict check) and the calendar UIs.
 *
 * Timezone note: all times are treated as the server's local time, which
 * matches how the booking form converts a `datetime-local` value to an
 * absolute instant. Slots are returned as `Date` objects (absolute
 * instants) so comparisons against stored appointment times are exact.
 */

export interface AvailabilityConfig {
  /** "HH:mm" opening time. */
  openTime: string;
  /** "HH:mm" closing time. */
  closeTime: string;
  /** Granularity of the slot grid, in minutes. */
  slotMinutes: number;
  /** Accepted weekdays. 0 = Sunday … 6 = Saturday. */
  workingDays: number[];
}

export interface BusySlot {
  start: Date;
  durationMin: number;
}

const MINUTE = 60_000;

function parseHM(value: string): { h: number; m: number } {
  const [h, m] = value.split(":").map((n) => Number.parseInt(n, 10));
  return { h: Number.isFinite(h) ? h : 0, m: Number.isFinite(m) ? m : 0 };
}

/** Return a new Date on the same calendar day as `base` but at `h:m` local. */
function atTime(base: Date, h: number, m: number): Date {
  const d = new Date(base);
  d.setHours(h, m, 0, 0);
  return d;
}

export function isWorkingDay(date: Date, config: AvailabilityConfig): boolean {
  return config.workingDays.includes(date.getDay());
}

function overlapsBusy(start: Date, end: Date, busy: BusySlot[]): boolean {
  const s = start.getTime();
  const e = end.getTime();
  return busy.some((b) => {
    const bStart = b.start.getTime();
    const bEnd = bStart + b.durationMin * MINUTE;
    // Half-open intervals: [start, end) overlaps [bStart, bEnd)
    return s < bEnd && e > bStart;
  });
}

/**
 * Compute every bookable slot start-time for the calendar day of `day`.
 *
 * Excludes slots that fall on a non-working day, would run past closing
 * time, overlap an existing appointment, or start in the past.
 */
export function computeSlots(opts: {
  day: Date;
  serviceDuration: number;
  config: AvailabilityConfig;
  busy: BusySlot[];
  now?: Date;
}): Date[] {
  const { day, serviceDuration, config, busy, now = new Date() } = opts;

  if (serviceDuration <= 0) return [];
  if (!isWorkingDay(day, config)) return [];

  const open = parseHM(config.openTime);
  const close = parseHM(config.closeTime);
  const openDate = atTime(day, open.h, open.m);
  const closeDate = atTime(day, close.h, close.m);

  if (closeDate.getTime() <= openDate.getTime()) return [];

  const step = Math.max(config.slotMinutes, 1);
  const slots: Date[] = [];

  for (
    let t = openDate.getTime();
    t + serviceDuration * MINUTE <= closeDate.getTime();
    t += step * MINUTE
  ) {
    const slotStart = new Date(t);
    const slotEnd = new Date(t + serviceDuration * MINUTE);

    if (slotStart.getTime() < now.getTime()) continue;
    if (overlapsBusy(slotStart, slotEnd, busy)) continue;

    slots.push(slotStart);
  }

  return slots;
}

/**
 * Authoritative check used on the server before persisting a booking.
 * Confirms `start` is a valid, currently-free slot for the given service.
 */
export function isSlotAvailable(opts: {
  start: Date;
  serviceDuration: number;
  config: AvailabilityConfig;
  busy: BusySlot[];
  now?: Date;
}): boolean {
  const { start, serviceDuration, config, busy, now = new Date() } = opts;

  if (serviceDuration <= 0) return false;
  if (!isWorkingDay(start, config)) return false;
  if (start.getTime() < now.getTime()) return false;

  const open = parseHM(config.openTime);
  const close = parseHM(config.closeTime);
  const openDate = atTime(start, open.h, open.m);
  const closeDate = atTime(start, close.h, close.m);
  const end = new Date(start.getTime() + serviceDuration * MINUTE);

  if (start.getTime() < openDate.getTime()) return false;
  if (end.getTime() > closeDate.getTime()) return false;

  // Must align to the slot grid.
  const step = Math.max(config.slotMinutes, 1);
  const minutesFromOpen = (start.getTime() - openDate.getTime()) / MINUTE;
  if (Math.abs(minutesFromOpen % step) > 1e-6) return false;

  return !overlapsBusy(start, end, busy);
}

/** Local calendar-day boundaries [start, end) for a "YYYY-MM-DD" string. */
export function dayBounds(dateStr: string): { dayStart: Date; dayEnd: Date } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) return null;
  const [, y, m, d] = match.map(Number);
  const dayStart = new Date(y, m - 1, d, 0, 0, 0, 0);
  if (Number.isNaN(dayStart.getTime())) return null;
  const dayEnd = new Date(y, m - 1, d + 1, 0, 0, 0, 0);
  return { dayStart, dayEnd };
}
