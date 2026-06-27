"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import { COMMON_TIMEZONES } from "@/lib/timezone";

interface AvailabilityFormProps {
  tenantId: string;
  initial: {
    openTime: string;
    closeTime: string;
    slotMinutes: number;
    workingDays: number[];
    timezone: string;
  };
}

const DAYS = [
  { value: 0, label: "Sun" },
  { value: 1, label: "Mon" },
  { value: 2, label: "Tue" },
  { value: 3, label: "Wed" },
  { value: 4, label: "Thu" },
  { value: 5, label: "Fri" },
  { value: 6, label: "Sat" },
];

const SLOT_OPTIONS = [15, 20, 30, 45, 60, 90];

export default function AvailabilityForm({ tenantId, initial }: AvailabilityFormProps) {
  const router = useRouter();
  const [openTime, setOpenTime] = useState(initial.openTime);
  const [closeTime, setCloseTime] = useState(initial.closeTime);
  const [slotMinutes, setSlotMinutes] = useState(initial.slotMinutes);
  const [workingDays, setWorkingDays] = useState<number[]>(initial.workingDays);
  const [timezone, setTimezone] = useState(initial.timezone);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [error, setError] = useState<string | null>(null);

  function toggleDay(value: number) {
    setStatus("idle");
    setWorkingDays((prev) =>
      prev.includes(value) ? prev.filter((d) => d !== value) : [...prev, value]
    );
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    if (openTime >= closeTime) {
      setError("Opening time must be before closing time.");
      return;
    }
    if (workingDays.length === 0) {
      setError("Select at least one working day.");
      return;
    }

    setStatus("saving");
    try {
      const res = await fetch(`/api/tenants/${tenantId}/availability`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ openTime, closeTime, slotMinutes, workingDays, timezone }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setError(json?.error ?? "Failed to save. Please try again.");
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
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium">Opens at</label>
          <input
            type="time"
            value={openTime}
            onChange={(e) => {
              setOpenTime(e.target.value);
              setStatus("idle");
            }}
            className="rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium">Closes at</label>
          <input
            type="time"
            value={closeTime}
            onChange={(e) => {
              setCloseTime(e.target.value);
              setStatus("idle");
            }}
            className="rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium">Slot length</label>
          <select
            value={slotMinutes}
            onChange={(e) => {
              setSlotMinutes(Number(e.target.value));
              setStatus("idle");
            }}
            className="rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
          >
            {SLOT_OPTIONS.map((m) => (
              <option key={m} value={m}>
                {m} minutes
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <label className="text-sm font-medium">Business timezone</label>
        <p className="text-xs text-muted-foreground">
          Slot times and booking hours are calculated in this timezone.
        </p>
        <select
          value={timezone}
          onChange={(e) => {
            setTimezone(e.target.value);
            setStatus("idle");
          }}
          className="rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
        >
          {COMMON_TIMEZONES.map((tz) => (
            <option key={tz} value={tz}>
              {tz}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-col gap-2">
        <label className="text-sm font-medium">Working days</label>
        <div className="flex flex-wrap gap-2">
          {DAYS.map((day) => {
            const active = workingDays.includes(day.value);
            return (
              <button
                key={day.value}
                type="button"
                onClick={() => toggleDay(day.value)}
                className={cn(
                  "rounded-md border px-3 py-1.5 text-sm font-medium transition-colors",
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border text-muted-foreground hover:bg-accent"
                )}
              >
                {day.label}
              </button>
            );
          })}
        </div>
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
          {status === "saving" ? "Saving…" : "Save availability"}
        </button>
        {status === "saved" && (
          <span className="text-sm text-green-600">Saved.</span>
        )}
      </div>
    </form>
  );
}
