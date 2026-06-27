/** Compute appointment end from start + service duration. */
export function computeEndTime(startTime: Date, durationMin: number): Date {
  return new Date(startTime.getTime() + durationMin * 60_000);
}
