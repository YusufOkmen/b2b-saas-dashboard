"use client";

import { useState } from "react";
import { AppointmentStatus } from "@prisma/client";
import { cn } from "@/lib/utils";
import { Calendar, Check, X } from "lucide-react";

interface ManageBookingProps {
  token: string;
  tenantSlug: string;
  serviceId: string;
  serviceTitle: string;
  staffId: string | null;
  staffName: string | null;
  notes: string | null;
  customerName: string;
  initialStatus: AppointmentStatus;
  initialStartLabel: string;
}

interface Slot {
  start: string;
  staffIds: string[];
}

const STATUS_STYLES: Record<AppointmentStatus, string> = {
  PENDING: "bg-yellow-50 text-yellow-700 border-yellow-200",
  CONFIRMED: "bg-green-50 text-green-700 border-green-200",
  CANCELLED: "bg-red-50 text-red-700 border-red-200",
};

function todayParam(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

function formatSlot(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });
}

function formatLong(iso: string): string {
  return new Date(iso).toLocaleString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export default function ManageBooking(props: ManageBookingProps) {
  const {
    token,
    tenantSlug,
    serviceId,
    serviceTitle,
    staffId,
    staffName,
    notes,
    customerName,
    initialStatus,
    initialStartLabel,
  } = props;

  const [status, setStatus] = useState<AppointmentStatus>(initialStatus);
  const [startLabel, setStartLabel] = useState(initialStartLabel);

  const [mode, setMode] = useState<"view" | "reschedule">("view");
  const [date, setDate] = useState("");
  const [slots, setSlots] = useState<Slot[]>([]);
  const [slotsState, setSlotsState] = useState<"idle" | "loading" | "loaded" | "error">(
    "idle"
  );
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function loadSlots(forDate: string) {
    if (!forDate) return;
    setSlotsState("loading");
    setSelectedSlot(null);
    const params = new URLSearchParams({
      date: forDate,
      serviceId,
      excludeToken: token,
    });
    if (staffId) params.set("staffId", staffId);

    fetch(`/api/public/${tenantSlug}/availability?${params.toString()}`)
      .then((r) => r.json())
      .then((j) => {
        if (j?.success) {
          setSlots(j.data.slots ?? []);
          setSlotsState("loaded");
        } else {
          setSlots([]);
          setSlotsState("error");
        }
      })
      .catch(() => {
        setSlots([]);
        setSlotsState("error");
      });
  }

  async function handleCancel() {
    if (!confirm("Cancel this appointment? This cannot be undone.")) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/public/appointments/${token}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "cancel" }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setError(json?.error ?? "Could not cancel. Please try again.");
        return;
      }
      setStatus(AppointmentStatus.CANCELLED);
      setMessage("Your appointment has been cancelled.");
      setMode("view");
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function handleReschedule() {
    if (!selectedSlot) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/public/appointments/${token}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reschedule", startTime: selectedSlot }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setError(json?.error ?? "Could not reschedule. Please pick another time.");
        if (res.status === 409) loadSlots(date);
        return;
      }
      setStartLabel(formatLong(json.data.startTime));
      setStatus(json.data.status);
      setMessage("Your appointment has been rescheduled.");
      setMode("view");
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const isCancelled = status === AppointmentStatus.CANCELLED;

  return (
    <div className="space-y-6">
      {/* Summary card */}
      <div className="rounded-2xl border border-border bg-card p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold">{serviceTitle}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{startLabel}</p>
            {staffName && (
              <p className="mt-0.5 text-sm text-muted-foreground">with {staffName}</p>
            )}
          </div>
          <span
            className={cn(
              "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium",
              STATUS_STYLES[status]
            )}
          >
            {status.charAt(0) + status.slice(1).toLowerCase()}
          </span>
        </div>

        <dl className="mt-4 space-y-1 border-t border-border pt-4 text-sm">
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Booked under</dt>
            <dd className="font-medium">{customerName}</dd>
          </div>
          {notes && (
            <div className="flex justify-between gap-6">
              <dt className="text-muted-foreground">Notes</dt>
              <dd className="text-right italic">“{notes}”</dd>
            </div>
          )}
        </dl>
      </div>

      {message && (
        <p className="rounded-md border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-700">
          {message}
        </p>
      )}
      {error && (
        <p className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      )}

      {isCancelled ? (
        <p className="text-sm text-muted-foreground">
          This appointment is cancelled. To book again, visit the booking page.
        </p>
      ) : mode === "view" ? (
        <div className="flex flex-wrap gap-3">
          <button
            onClick={() => {
              setMode("reschedule");
              setMessage(null);
            }}
            className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90"
          >
            <Calendar className="h-4 w-4" />
            Reschedule
          </button>
          <button
            onClick={handleCancel}
            disabled={busy}
            className="inline-flex items-center gap-2 rounded-md border border-red-200 bg-red-50 px-4 py-2 text-sm font-medium text-red-700 transition-colors hover:bg-red-100 disabled:opacity-50"
          >
            <X className="h-4 w-4" />
            Cancel appointment
          </button>
        </div>
      ) : (
        <div className="space-y-4 rounded-2xl border border-border bg-card p-6">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold">Pick a new time</h3>
            <button
              onClick={() => setMode("view")}
              className="text-sm text-muted-foreground underline hover:text-foreground"
            >
              Back
            </button>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium">New date</label>
            <input
              type="date"
              min={todayParam()}
              value={date}
              onChange={(e) => {
                setDate(e.target.value);
                loadSlots(e.target.value);
              }}
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          {date && (
            <div>
              <p className="mb-2 text-sm font-medium">Available times</p>
              {slotsState === "loading" ? (
                <p className="text-sm text-muted-foreground">Loading…</p>
              ) : slotsState === "error" ? (
                <p className="text-sm text-destructive">Couldn&rsquo;t load times.</p>
              ) : slots.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No open times that day. Try another date.
                </p>
              ) : (
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {slots.map((slot) => {
                    const active = selectedSlot === slot.start;
                    return (
                      <button
                        key={slot.start}
                        onClick={() => setSelectedSlot(slot.start)}
                        className={cn(
                          "rounded-md border px-2 py-2 text-sm transition-colors",
                          active
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border hover:border-primary/40 hover:bg-accent"
                        )}
                      >
                        {formatSlot(slot.start)}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          <button
            onClick={handleReschedule}
            disabled={!selectedSlot || busy}
            className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            <Check className="h-4 w-4" />
            {busy ? "Saving…" : "Confirm new time"}
          </button>
        </div>
      )}
    </div>
  );
}
