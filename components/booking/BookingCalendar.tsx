"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { z } from "zod";
import { ChevronLeft, ChevronRight, Clock, Check, User as UserIcon } from "lucide-react";

// ─── Types ────────────────────────────────────────────────────────────────────

interface ServiceOption {
  id: string;
  title: string;
  durationMin: number;
  price: number | null;
}

interface StaffOption {
  id: string;
  name: string;
  workingDays: number[];
}

interface BookingCalendarProps {
  tenantSlug: string;
  services: ServiceOption[];
  staff: StaffOption[];
}

interface Slot {
  start: string;
  staffIds: string[];
}

interface Confirmation {
  serviceTitle: string;
  startTime: string;
  staffName: string | null;
  manageToken: string;
}

const ANY_STAFF = "any";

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

function slotsCacheKey(serviceId: string, staffId: string, date: Date): string {
  return `${serviceId}:${staffId}:${toDateParam(date)}`;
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
  gridStart.setDate(first.getDate() - first.getDay());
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
  staff,
}: BookingCalendarProps) {
  const today = useMemo(() => startOfDay(new Date()), []);

  const [serviceId, setServiceId] = useState<string>(services[0]?.id ?? "");
  const [staffId, setStaffId] = useState<string>(ANY_STAFF);
  const [viewMonth, setViewMonth] = useState<Date>(
    new Date(today.getFullYear(), today.getMonth(), 1)
  );
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null);

  const [slots, setSlots] = useState<Slot[]>([]);
  const slotsCacheRef = useRef<Record<string, Slot[]>>({});
  const [slotsState, setSlotsState] = useState<"idle" | "loading" | "loaded" | "error">(
    "idle"
  );

  const [details, setDetails] = useState<DetailsValues>({
    customerName: "",
    customerEmail: "",
    customerPhone: "",
  });
  const [notes, setNotes] = useState("");
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<keyof DetailsValues, string>>
  >({});
  const [submitState, setSubmitState] = useState<
    "idle" | "loading" | "success" | "error"
  >("idle");
  const [apiError, setApiError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);

  const selectedService = services.find((s) => s.id === serviceId) ?? null;
  const monthGrid = useMemo(() => buildMonthGrid(viewMonth), [viewMonth]);
  const canGoPrevMonth =
    viewMonth.getFullYear() > today.getFullYear() ||
    (viewMonth.getFullYear() === today.getFullYear() &&
      viewMonth.getMonth() > today.getMonth());

  // Which weekdays are bookable given the staff selection.
  const workingDays = useMemo(() => {
    if (staffId !== ANY_STAFF) {
      return new Set(staff.find((s) => s.id === staffId)?.workingDays ?? []);
    }
    const set = new Set<number>();
    staff.forEach((s) => s.workingDays.forEach((d) => set.add(d)));
    return set;
  }, [staff, staffId]);

  // Clear a chosen date if the staff change makes it unbookable.
  useEffect(() => {
    if (selectedDate && !workingDays.has(selectedDate.getDay())) {
      setSelectedDate(null);
      setSelectedSlot(null);
    }
  }, [workingDays, selectedDate]);

  // Fetch slots whenever service, staff or date changes (cached by date).
  useEffect(() => {
    if (!selectedDate || !serviceId) {
      setSlots([]);
      setSlotsState("idle");
      return;
    }

    const cacheKey = slotsCacheKey(serviceId, staffId, selectedDate);
    const cached = slotsCacheRef.current[cacheKey];

    setSelectedSlot(null);

    if (cached) {
      setSlots(cached);
      setSlotsState("loaded");
      return;
    }

    let cancelled = false;
    setSlotsState("loading");

    const params = new URLSearchParams({
      date: toDateParam(selectedDate),
      serviceId,
    });
    if (staffId !== ANY_STAFF) params.set("staffId", staffId);

    fetch(`/api/public/${tenantSlug}/availability?${params.toString()}`)
      .then(async (res) => {
        const json = await res.json().catch(() => null);
        if (cancelled) return;
        if (res.ok && json?.success) {
          const nextSlots: Slot[] = json.data.slots ?? [];
          slotsCacheRef.current[cacheKey] = nextSlots;
          setSlots(nextSlots);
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
  }, [selectedDate, serviceId, staffId, tenantSlug]);

  function isSelectableDay(day: Date): boolean {
    if (day < today) return false;
    return workingDays.has(day.getDay());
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
          staffId: staffId !== ANY_STAFF ? staffId : undefined,
          notes: notes.trim() || undefined,
          startTime: selectedSlot,
        }),
      });

      const json = await res.json().catch(() => null);

      if (!res.ok) {
        setApiError(json?.error ?? "Something went wrong. Please try again.");
        setSubmitState("error");
        // A 409 means the slot was taken — refresh the slot list.
        if (res.status === 409 && selectedDate) {
          refreshSlots();
        }
        return;
      }

      setConfirmation({
        serviceTitle: json.data.service?.title ?? selectedService?.title ?? "your service",
        startTime: json.data.startTime ?? selectedSlot,
        staffName: json.data.staff?.name ?? null,
        manageToken: json.data.manageToken,
      });
      setSubmitState("success");
    } catch {
      setApiError("Network error. Please check your connection.");
      setSubmitState("error");
    }
  }

  function refreshSlots() {
    if (!selectedDate) return;
    const cacheKey = slotsCacheKey(serviceId, staffId, selectedDate);
    delete slotsCacheRef.current[cacheKey];
    setSelectedSlot(null);
    setSlotsState("loading");
    const params = new URLSearchParams({
      date: toDateParam(selectedDate),
      serviceId,
    });
    if (staffId !== ANY_STAFF) params.set("staffId", staffId);
    fetch(`/api/public/${tenantSlug}/availability?${params.toString()}`)
      .then((r) => r.json())
      .then((j) => {
        const nextSlots: Slot[] = j?.data?.slots ?? [];
        slotsCacheRef.current[cacheKey] = nextSlots;
        setSlots(nextSlots);
        setSlotsState("loaded");
      })
      .catch(() => setSlotsState("error"));
  }

  function reset() {
    slotsCacheRef.current = {};
    setStaffId(ANY_STAFF);
    setSelectedDate(null);
    setSelectedSlot(null);
    setSlots([]);
    setSlotsState("idle");
    setDetails({ customerName: "", customerEmail: "", customerPhone: "" });
    setNotes("");
    setFieldErrors({});
    setSubmitState("idle");
    setApiError(null);
    setConfirmation(null);
  }

  // ── Success screen ──
  if (submitState === "success" && confirmation) {
    const manageUrl = `/appointments/${confirmation.manageToken}`;
    const confirmUrl = `/appointments/${confirmation.manageToken}/confirm`;
    return (
      <div className="rounded-2xl border border-border bg-card p-8 text-center">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-amber-100 text-amber-700">
          <Check className="h-7 w-7" />
        </div>
        <h3 className="text-xl font-semibold">Booking request received</h3>
        <p className="mt-2 text-sm text-muted-foreground">
          Your appointment is{" "}
          <span className="font-medium text-foreground">pending confirmation</span>. The
          business will review and confirm your request. You requested{" "}
          <span className="font-medium text-foreground">{confirmation.serviceTitle}</span>{" "}
          {confirmation.staffName && (
            <>
              with{" "}
              <span className="font-medium text-foreground">{confirmation.staffName}</span>{" "}
            </>
          )}
          on{" "}
          <span className="font-medium text-foreground">
            {formatLongDate(new Date(confirmation.startTime))} at{" "}
            {formatSlot(confirmation.startTime)}
          </span>
          .
        </p>
        <div className="mt-5 rounded-lg border border-border bg-muted/40 p-4 text-sm">
          <p className="font-medium">Save your confirmation</p>
          <p className="mt-1 text-muted-foreground">
            No email receipt is sent — view, bookmark, or print your confirmation page
            so you have the details handy.
          </p>
          <a
            href={confirmUrl}
            className="mt-3 inline-block rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90"
          >
            View &amp; print confirmation
          </a>
        </div>
        <div className="mt-4 rounded-lg border border-border bg-muted/40 p-4 text-sm">
          <p className="font-medium">Need to make a change?</p>
          <p className="mt-1 text-muted-foreground">
            Use your personal link to reschedule or cancel anytime — no account needed.
          </p>
          <a
            href={manageUrl}
            className="mt-3 inline-block rounded-md border border-border bg-background px-4 py-2 text-sm font-medium transition-colors hover:bg-accent"
          >
            Manage my booking
          </a>
        </div>
        <button
          onClick={reset}
          className="mt-6 text-sm text-muted-foreground underline hover:text-foreground transition-colors"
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

  if (staff.length === 0) {
    return (
      <div className="rounded-2xl border border-border bg-card p-8 text-center text-muted-foreground">
        No staff are currently accepting bookings. Please check back soon.
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="grid gap-6 lg:grid-cols-[1fr_320px]">
      {/* ── Left: service + staff + calendar + slots ── */}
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

        {/* Step 2 — Staff */}
        <section>
          <StepLabel n={2} title="Choose a provider" />
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            <StaffCard
              active={staffId === ANY_STAFF}
              label="Any available"
              sublabel="First open slot"
              onClick={() => setStaffId(ANY_STAFF)}
            />
            {staff.map((s) => (
              <StaffCard
                key={s.id}
                active={staffId === s.id}
                label={s.name}
                sublabel={`${s.workingDays.length} day${s.workingDays.length > 1 ? "s" : ""}/week`}
                onClick={() => setStaffId(s.id)}
              />
            ))}
          </div>
        </section>

        {/* Step 3 — Date */}
        <section>
          <StepLabel n={3} title="Pick a date" />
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

        {/* Step 4 — Time slot */}
        <section>
          <StepLabel n={4} title="Pick a time" />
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
              No open slots on {formatLongDate(selectedDate)}. Try another day
              {staffId !== ANY_STAFF ? " or provider" : ""}.
            </p>
          ) : (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {slots.map((slot) => {
                const active = selectedSlot === slot.start;
                return (
                  <button
                    key={slot.start}
                    type="button"
                    onClick={() => setSelectedSlot(slot.start)}
                    className={[
                      "rounded-md border px-2 py-2 text-sm transition-colors",
                      active
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border hover:border-primary/40 hover:bg-accent",
                    ].join(" ")}
                  >
                    {formatSlot(slot.start)}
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
            {staffId === ANY_STAFF
              ? "Any available provider"
              : staff.find((s) => s.id === staffId)?.name}
          </p>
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

        <Field label="Notes (optional)">
          <textarea
            name="notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={3}
            placeholder="Anything the provider should know?"
            className={inputClass(false)}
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

function StaffCard({
  active,
  label,
  sublabel,
  onClick,
}: {
  active: boolean;
  label: string;
  sublabel: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={[
        "flex items-center gap-2 rounded-xl border p-3 text-left transition-colors",
        active
          ? "border-primary bg-primary/5 ring-1 ring-primary"
          : "border-border hover:border-primary/40 hover:bg-accent",
      ].join(" ")}
    >
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
        <UserIcon className="h-4 w-4" />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium">{label}</span>
        <span className="block truncate text-xs text-muted-foreground">{sublabel}</span>
      </span>
    </button>
  );
}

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
