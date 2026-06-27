/**
 * Tenant timezone helpers using Intl (no extra dependencies).
 * All wall-clock times for a business are interpreted in its IANA timezone.
 */

const PARTS = [
  "year",
  "month",
  "day",
  "hour",
  "minute",
  "second",
  "weekday",
] as const;

export interface ZonedParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  /** 0 = Sunday … 6 = Saturday */
  dayOfWeek: number;
}

function parseParts(date: Date, timeZone: string): ZonedParts {
  const formatted = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    weekday: "short",
    hour12: false,
  }).formatToParts(date);

  const get = (type: (typeof PARTS)[number]) =>
    Number(formatted.find((p) => p.type === type)?.value ?? 0);

  const weekday = formatted.find((p) => p.type === "weekday")?.value ?? "Sun";
  const dayMap: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };

  let hour = get("hour");
  if (hour === 24) hour = 0;

  return {
    year: get("year"),
    month: get("month"),
    day: get("day"),
    hour,
    minute: get("minute"),
    second: get("second"),
    dayOfWeek: dayMap[weekday] ?? 0,
  };
}

/** Extract calendar/time components of an instant in a tenant timezone. */
export function getZonedParts(date: Date, timeZone: string): ZonedParts {
  return parseParts(date, timeZone);
}

/** Validate IANA timezone string. */
export function isValidTimezone(timeZone: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, { timeZone });
    return true;
  } catch {
    return false;
  }
}

/**
 * Convert a wall-clock date + time in `timeZone` to a UTC instant.
 * `dateStr` is YYYY-MM-DD, `timeStr` is HH:mm.
 */
export function zonedDateTimeToUtc(
  dateStr: string,
  timeStr: string,
  timeZone: string
): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  const timeMatch = /^(\d{2}):(\d{2})$/.exec(timeStr);
  if (!match || !timeMatch) throw new Error("Invalid date or time");

  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  const h = Number(timeMatch[1]);
  const min = Number(timeMatch[2]);

  // Iteratively find UTC instant whose zoned parts match the target wall time.
  let ts = Date.UTC(y, m - 1, d, h, min, 0);
  for (let i = 0; i < 4; i++) {
    const parts = parseParts(new Date(ts), timeZone);
    const diff =
      Date.UTC(y, m - 1, d, h, min, 0) -
      Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, 0);
    if (diff === 0) break;
    ts -= diff;
  }
  return new Date(ts);
}

/** UTC bounds [start, end) for a calendar day in a tenant timezone. */
export function dayBoundsInTimezone(
  dateStr: string,
  timeZone: string
): { dayStart: Date; dayEnd: Date } | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  try {
    const dayStart = zonedDateTimeToUtc(dateStr, "00:00", timeZone);
    const [y, m, d] = dateStr.split("-").map(Number);
    const next = new Date(y, m - 1, d + 1);
    const nextStr = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}-${String(next.getDate()).padStart(2, "0")}`;
    const dayEnd = zonedDateTimeToUtc(nextStr, "00:00", timeZone);
    return { dayStart, dayEnd };
  } catch {
    return null;
  }
}

/** Day-of-week (0–6) for a YYYY-MM-DD date in a tenant timezone. */
export function zonedDayOfWeek(dateStr: string, timeZone: string): number {
  const bounds = dayBoundsInTimezone(dateStr, timeZone);
  if (!bounds) return 0;
  return getZonedParts(bounds.dayStart, timeZone).dayOfWeek;
}

/** Start/end of the current calendar month in a tenant timezone. */
export function monthBoundsInTimezone(
  now: Date,
  timeZone: string
): { monthStart: Date; monthEnd: Date } {
  const parts = getZonedParts(now, timeZone);
  const startStr = `${parts.year}-${String(parts.month).padStart(2, "0")}-01`;
  const monthStart = zonedDateTimeToUtc(startStr, "00:00", timeZone);

  const nextMonth = parts.month === 12 ? 1 : parts.month + 1;
  const nextYear = parts.month === 12 ? parts.year + 1 : parts.year;
  const endStr = `${nextYear}-${String(nextMonth).padStart(2, "0")}-01`;
  const monthEnd = zonedDateTimeToUtc(endStr, "00:00", timeZone);

  return { monthStart, monthEnd };
}

/** Format an instant for display in a tenant timezone. */
export function formatInTimezone(
  value: Date | string,
  timeZone: string,
  options: Intl.DateTimeFormatOptions = {
    dateStyle: "medium",
    timeStyle: "short",
  }
): string {
  const date = typeof value === "string" ? new Date(value) : value;
  return date.toLocaleString("en-US", { ...options, timeZone });
}

/** YYYY-MM-DD for an instant in a tenant timezone. */
export function zonedDateString(date: Date, timeZone: string): string {
  const p = getZonedParts(date, timeZone);
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

/** Common IANA timezones for settings UI. */
export const COMMON_TIMEZONES = [
  "UTC",
  "Europe/Istanbul",
  "Europe/London",
  "Europe/Berlin",
  "Europe/Paris",
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "Asia/Dubai",
  "Asia/Tokyo",
  "Australia/Sydney",
] as const;
