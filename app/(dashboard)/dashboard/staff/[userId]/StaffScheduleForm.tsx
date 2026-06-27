"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/utils";

interface Window {
  dayOfWeek: number;
  startTime: string;
  endTime: string;
}

interface StaffScheduleFormProps {
  tenantId: string;
  userId: string;
  initialWindows: Window[];
}

const DAYS = [
  { value: 0, label: "Sunday" },
  { value: 1, label: "Monday" },
  { value: 2, label: "Tuesday" },
  { value: 3, label: "Wednesday" },
  { value: 4, label: "Thursday" },
  { value: 5, label: "Friday" },
  { value: 6, label: "Saturday" },
];

interface DayState {
  enabled: boolean;
  startTime: string;
  endTime: string;
}

function buildInitialState(windows: Window[]): DayState[] {
  return DAYS.map((d) => {
    const w = windows.find((x) => x.dayOfWeek === d.value);
    return w
      ? { enabled: true, startTime: w.startTime, endTime: w.endTime }
      : { enabled: false, startTime: "09:00", endTime: "17:00" };
  });
}

export default function StaffScheduleForm({
  tenantId,
  userId,
  initialWindows,
}: StaffScheduleFormProps) {
  const router = useRouter();
  const [days, setDays] = useState<DayState[]>(() => buildInitialState(initialWindows));
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [error, setError] = useState<string | null>(null);

  function update(idx: number, patch: Partial<DayState>) {
    setStatus("idle");
    setDays((prev) => prev.map((d, i) => (i === idx ? { ...d, ...patch } : d)));
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    const windows: Window[] = [];
    for (let i = 0; i < days.length; i++) {
      const d = days[i];
      if (!d.enabled) continue;
      if (d.startTime >= d.endTime) {
        setError(`${DAYS[i].label}: start time must be before end time.`);
        return;
      }
      windows.push({ dayOfWeek: i, startTime: d.startTime, endTime: d.endTime });
    }

    setStatus("saving");
    try {
      const res = await fetch(
        `/api/tenants/${tenantId}/staff/availability`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId, windows }),
        }
      );
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setError(json?.error ?? "Failed to save schedule.");
        setStatus("error");
        return;
      }
      setStatus("saved");
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
      setStatus("error");
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-4 rounded-xl border border-border bg-card p-6"
    >
      <div className="space-y-2">
        {DAYS.map((day, idx) => {
          const state = days[idx];
          return (
            <div
              key={day.value}
              className={cn(
                "flex flex-wrap items-center gap-3 rounded-lg border p-3 transition-colors",
                state.enabled ? "border-border bg-background" : "border-border/60 bg-muted/30"
              )}
            >
              <label className="flex w-32 cursor-pointer items-center gap-2 text-sm font-medium">
                <input
                  type="checkbox"
                  checked={state.enabled}
                  onChange={(e) => update(idx, { enabled: e.target.checked })}
                  className="h-4 w-4 rounded border-input"
                />
                {day.label}
              </label>

              {state.enabled ? (
                <div className="flex items-center gap-2 text-sm">
                  <input
                    type="time"
                    value={state.startTime}
                    onChange={(e) => update(idx, { startTime: e.target.value })}
                    className="rounded-md border border-input bg-background px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-ring"
                  />
                  <span className="text-muted-foreground">to</span>
                  <input
                    type="time"
                    value={state.endTime}
                    onChange={(e) => update(idx, { endTime: e.target.value })}
                    className="rounded-md border border-input bg-background px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-ring"
                  />
                </div>
              ) : (
                <span className="text-sm text-muted-foreground">Day off</span>
              )}
            </div>
          );
        })}
      </div>

      {error && (
        <p className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      )}

      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={status === "saving"}
          className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          {status === "saving" ? "Saving…" : "Save schedule"}
        </button>
        {status === "saved" && <span className="text-sm text-green-600">Saved.</span>}
      </div>
    </form>
  );
}
