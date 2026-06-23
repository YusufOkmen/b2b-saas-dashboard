"use client";

import { useEffect, useMemo, useState } from "react";
import { z } from "zod";
import { ChevronLeft, ChevronRight, Clock, Check } from "lucide-react";

// ─── Types ────────────────────────────────────────────────────────────────────

interface ServiceOption {
  id: string;
  title: string;
  durationMin: number;
  price: number | null;
}

interface AvailabilityConfig {
  openTime: string;
  closeTime: string;
  slotMinutes: number;
  workingDays: number[];
}

interface BookingCalendarProps {
  tenantSlug: string;
  services: ServiceOption[];
  config: AvailabilityConfig;
}

const detailsSchema = z.object({
  customerName: z.string().min(2, "Name must be at least 2 characters"),
  customerEmail: z.string().email("Enter a valid email address"),
  customerPhone: z
    .string()
    .regex(/^\+?[0-9\s\-().]{7,30}$/, "Invalid phone number")
    .optional()
    .or(z.literal("")),
});

type DetailsValues = z.infer<typeof detailsSchema>;

// ─── Date helpers (local time, en-US for SSR/CSR consistency) ──────────────────

const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function startOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function toDateParam(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

function formatMonth(d: Date): string {
  return d.toLocaleDateString("en-US", { month: "long", year: "numeric" });
}

function formatSlot(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });
}

function formatLongDate(d: Date): string {
  return d.toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}

/** Build the 6-week grid of days covering the month containing `month`. */
function buildMonthGrid(month: Date): Date[] {
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const gridStart = new Date(first);
  gridStart.setDate(first.getDate() - first.getDay()); // back up to Sunday
  return Array.from({ length: 42 }, (_, i) => {
    const d = new Date(gridStart);
    d.setDate(gridStart.getDate() + i);
    return d;
  });
}

// ─── Component ─────────────────────────────────────────────────────────────────

export default function BookingCalendar({
  tenantSlug,
  services,
  config,
}: BookingCalendarProps) {
  const today = useMemo(() => startOfDay(new Date()), []);

  const [serviceId, setServiceId] = useState<string>(services[0]?.id ?? "");
  const [viewMonth, setViewMonth] = useState<Date>(
    new Date(today.getFullYear(), today.getMonth(), 1)
  );
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null);

  const [slots, setSlots] = useState<string[]>([]);
  const [slotsState, setSlotsState] = useState<"idle" | "loading" | "loaded" | "error">(
    "idle"
  );

  const [details, setDetails] = useState<DetailsValues>({
    customerName: "",
    customerEmail: "",
    customerPhone: "",
  });
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<keyof DetailsValues, string>>
  >({});
  const [submitState, setSubmitState] = useState<
    "idle" | "loading" | "success" | "error"
  >("idle");
  const [apiError, setApiError] = useState<string | null>(null);

  const selectedService = services.find((s) => s.id === serviceId) ?? null;
  const monthGrid = useMemo(() => buildMonthGrid(viewMonth), [viewMonth]);
  const canGoPrevMonth =
    viewMonth.getFullYear() > today.getFullYear() ||
    (viewMonth.getFullYear() === today.getFullYear() &&
      viewMonth.getMonth() > today.getMonth());

  // Fetch slots whenever the chosen service or date changes.
  useEffect(() => {
    if (!selectedDate || !serviceId) {
      setSlots([]);
      setSlotsState("idle");
      return;
    }

    let cancelled = false;
    setSlotsState("loading");
    setSelectedSlot(null);

    const url = `/api/public/${tenantSlug}/availability?date=${toDateParam(
      selectedDate
    )}&serviceId=${serviceId}`;

    fetch(url)
      .then((res) => res.json())
      .then((json) => {
        if (cancelled) return;
        if (json?.success) {
          setSlots(json.data.slots ?? []);
          setSlotsState("loaded");
        } else {
          setSlots([]);
          setSlotsState("error");
        }
      })
      .catch(() => {
        if (!cancelled) {
          setSlots([]);
          setSlotsState("error");
        }
      });

    return () => {
      cancelled = true;
    };
  }, [selectedDate, serviceId, tenantSlug]);

  function isSelectableDay(day: Date): boolean {
    if (day < today) return false;
    if (!config.workingDays.includes(day.getDay())) return false;
    return true;
  }

  function handleField(e: React.ChangeEvent<HTMLInputElement>) {
    const { name, value } = e.target;
    setDetails((prev) => ({ ...prev, [name]: value }));
    setFieldErrors((prev) => ({ ...prev, [name]: undefined }));
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setApiError(null);

    if (!selectedSlot) {
      setApiError("Please choose a time slot.");
      return;
    }

    const result = detailsSchema.safeParse(details);
    if (!result.success) {
      const errs: typeof fieldErrors = {};
      for (const issue of result.error.issues) {
        errs[issue.path[0] as keyof DetailsValues] = issue.message;
      }
      setFieldErrors(errs);
      return;
    }

    setSubmitState("loading");
    try {
      const res = await fetch(`/api/public/${tenantSlug}/appointments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...result.data,
          customerPhone: result.data.customerPhone || undefined,
          serviceId,
          startTime: selectedSlot,
        }),
      });

      const json = await res.json().catch(() => null);

      if (!res.ok) {
        setApiError(json?.error ?? "Something went wrong. Please try again.");
        setSubmitState("error");
        // A 409 means the slot was taken — refresh the slot list.
        if (res.status === 409 && selectedDate) {
          setSelectedSlot(null);
          setSlotsState("loading");
          fetch(
            `/api/public/${tenantSlug}/availability?date=${toDateParam(
              selectedDate
            )}&serviceId=${serviceId}`
          )
            .then((r) => r.json())
            .then((j) => {
              setSlots(j?.data?.slots ?? []);
              setSlotsState("loaded");
            })
            .catch(() => setSlotsState("error"));
        }
        return;
      }

      setSubmitState("success");
    } catch {
      setApiError("Network error. Please check your connection.");
      setSubmitState("error");
    }
  }

  function reset() {
    setSelectedDate(null);
    setSelectedSlot(null);
    setSlots([]);
    setSlotsState("idle");
    setDetails({ customerName: "", customerEmail: "", customerPhone: "" });
    setFieldErrors({});
    setSubmitState("idle");
    setApiError(null);
  }

  // ── Success screen ──
  if (submitState === "success" && selectedSlot && selectedService) {
    return (
      <div className="rounded-2xl border border-border bg-card p-8 text-center">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-green-100 text-green-700">
          <Check className="h-7 w-7" />
        </div>
        <h3 className="text-xl font-semibold">Appointment Booked!</h3>
        <p className="mt-2 text-sm text-muted-foreground">
          You&rsquo;re booked for{" "}
          <span className="font-medium text-foreground">{selectedService.title}</span> on{" "}
          <span className="font-medium text-foreground">
            {formatLongDate(new Date(selectedSlot))} at {formatSlot(selectedSlot)}
          </span>
          .
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          Your slot is reserved — just show up on time. You can view it on the
          business&rsquo;s calendar.
        </p>
        <button
          onClick={reset}
          className="mt-6 rounded-md border border-border px-4 py-2 text-sm font-medium hover:bg-accent transition-colors"
        >
          Book another appointment
        </button>
      </div>
    );
  }

  if (services.length === 0) {
    return (
      <div className="rounded-2xl border border-border bg-card p-8 text-center text-muted-foreground">
        No services are available for booking right now. Please check back soon.
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="grid gap-6 lg:grid-cols-[1fr_320px]">
      {/* ── Left: service + calendar + slots ── */}
      <div className="space-y-6">
        {/* Step 1 — Service */}
        <section>
          <StepLabel n={1} title="Choose a service" />
          <div className="grid gap-2 sm:grid-cols-2">
            {services.map((s) => {
              const active = s.id === serviceId;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setServiceId(s.id)}
                  className={[
                    "rounded-xl border p-3 text-left transition-colors",
                    active
                      ? "border-primary bg-primary/5 ring-1 ring-primary"
                      : "border-border hover:border-primary/40 hover:bg-accent",
                  ].join(" ")}
                >
                  <p className="text-sm font-medium">{s.title}</p>
                  <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                    <Clock className="h-3 w-3" />
                    {s.durationMin} min
                    {s.price != null && <> &middot; ${s.price.toFixed(2)}</>}
                  </p>
                </button>
              );
            })}
          </div>
        </section>

        {/* Step 2 — Date */}
        <section>
          <StepLabel n={2} title="Pick a date" />
          <div className="rounded-xl border border-border bg-card p-4">
            <div className="mb-3 flex items-center justify-between">
              <button
                type="button"
                disabled={!canGoPrevMonth}
                onClick={() =>
                  setViewMonth(
                    new Date(viewMonth.getFullYear(), viewMonth.getMonth() - 1, 1)
                  )
                }
                className="rounded-md p-1.5 text-muted-foreground hover:bg-accent disabled:opacity-30 disabled:hover:bg-transparent transition-colors"
                aria-label="Previous month"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="text-sm font-semibold">{formatMonth(viewMonth)}</span>
              <button
                type="button"
                onClick={() =>
                  setViewMonth(
                    new Date(viewMonth.getFullYear(), viewMonth.getMonth() + 1, 1)
                  )
                }
                className="rounded-md p-1.5 text-muted-foreground hover:bg-accent transition-colors"
                aria-label="Next month"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center">
              {WEEKDAY_LABELS.map((w) => (
                <div
                  key={w}
                  className="pb-1 text-xs font-medium text-muted-foreground"
                >
                  {w}
                </div>
              ))}
              {monthGrid.map((day) => {
                const inMonth = day.getMonth() === viewMonth.getMonth();
                const selectable = isSelectableDay(day);
                const selected = selectedDate && isSameDay(day, selectedDate);
                const isToday = isSameDay(day, today);
                return (
                  <button
                    key={day.toISOString()}
                    type="button"
                    disabled={!selectable}
                    onClick={() => setSelectedDate(startOfDay(day))}
                    className={[
                      "aspect-square rounded-md text-sm transition-colors",
                      !inMonth && "text-muted-foreground/40",
                      selected
                        ? "bg-primary text-primary-foreground font-semibold"
                        : selectable
                        ? "hover:bg-accent"
                        : "cursor-not-allowed text-muted-foreground/30 line-through",
                      !selected && isToday && "ring-1 ring-primary/40",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                  >
                    {day.getDate()}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Step 3 — Time slot */}
        <section>
          <StepLabel n={3} title="Pick a time" />
          {!selectedDate ? (
            <p className="text-sm text-muted-foreground">
              Select a date to see available times.
            </p>
          ) : slotsState === "loading" ? (
            <p className="text-sm text-muted-foreground">Loading available times…</p>
          ) : slotsState === "error" ? (
            <p className="text-sm text-destructive">
              Couldn&rsquo;t load times. Please try another date.
            </p>
          ) : slots.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No open slots on {formatLongDate(selectedDate)}. Try another day.
            </p>
          ) : (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {slots.map((iso) => {
                const active = selectedSlot === iso;
                return (
                  <button
                    key={iso}
                    type="button"
                    onClick={() => setSelectedSlot(iso)}
                    className={[
                      "rounded-md border px-2 py-2 text-sm transition-colors",
                      active
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border hover:border-primary/40 hover:bg-accent",
                    ].join(" ")}
                  >
                    {formatSlot(iso)}
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* ── Right: summary + details ── */}
      <aside className="lg:sticky lg:top-6 h-fit space-y-4 rounded-2xl border border-border bg-card p-5">
        <h3 className="text-base font-semibold">Your details</h3>

        <div className="rounded-lg bg-muted/50 p-3 text-sm">
          {selectedService ? (
            <p className="font-medium">{selectedService.title}</p>
          ) : (
            <p className="text-muted-foreground">No service selected</p>
          )}
          <p className="mt-1 text-muted-foreground">
            {selectedSlot
              ? `${formatLongDate(new Date(selectedSlot))} · ${formatSlot(selectedSlot)}`
              : "No time selected"}
          </p>
        </div>

        <Field label="Full Name" error={fieldErrors.customerName}>
          <input
            name="customerName"
            value={details.customerName}
            onChange={handleField}
            placeholder="Jane Doe"
            className={inputClass(!!fieldErrors.customerName)}
          />
        </Field>

        <Field label="Email Address" error={fieldErrors.customerEmail}>
          <input
            name="customerEmail"
            type="email"
            value={details.customerEmail}
            onChange={handleField}
            placeholder="jane@example.com"
            className={inputClass(!!fieldErrors.customerEmail)}
          />
        </Field>

        <Field label="Phone (optional)" error={fieldErrors.customerPhone}>
          <input
            name="customerPhone"
            type="tel"
            value={details.customerPhone}
            onChange={handleField}
            placeholder="+90 555 000 1234"
            className={inputClass(!!fieldErrors.customerPhone)}
          />
        </Field>

        {apiError && (
          <p className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
            {apiError}
          </p>
        )}

        <button
          type="submit"
          disabled={!selectedSlot || submitState === "loading"}
          className="w-full rounded-md bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          {submitState === "loading" ? "Booking…" : "Confirm Booking"}
        </button>
      </aside>
    </form>
  );
}

// ─── Small presentational helpers ──────────────────────────────────────────────

function StepLabel({ n, title }: { n: number; title: string }) {
  return (
    <div className="mb-3 flex items-center gap-2">
      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
        {n}
      </span>
      <h2 className="text-sm font-semibold">{title}</h2>
    </div>
  );
}

function inputClass(hasError: boolean): string {
  return [
    "w-full rounded-md border px-3 py-2 text-sm bg-background",
    "focus:outline-none focus:ring-2 focus:ring-ring",
    hasError ? "border-destructive" : "border-input",
  ].join(" ");
}

function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-sm font-medium">{label}</label>
      {children}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
