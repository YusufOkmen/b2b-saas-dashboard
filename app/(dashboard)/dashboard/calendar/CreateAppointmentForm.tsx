"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { z } from "zod";
import { Plus, X } from "lucide-react";
import { AppointmentStatus } from "@prisma/client";
import { cn } from "@/lib/utils";

interface ServiceOption {
  id: string;
  title: string;
  durationMin: number;
}

interface StaffOption {
  id: string;
  name: string;
}

interface CreateAppointmentFormProps {
  tenantId: string;
  services: ServiceOption[];
  staffOptions: StaffOption[];
}

const schema = z.object({
  customerName: z.string().min(2, "Name must be at least 2 characters").max(120),
  customerEmail: z.string().email("Enter a valid email").optional().or(z.literal("")),
  customerPhone: z
    .string()
    .regex(/^\+?[0-9\s\-().]{7,30}$/, "Invalid phone number")
    .optional()
    .or(z.literal("")),
  serviceId: z.string().uuid(),
  staffId: z.string().uuid().optional(),
  notes: z.string().max(1000).optional().or(z.literal("")),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: z.string().regex(/^\d{2}:\d{2}$/),
  status: z.nativeEnum(AppointmentStatus),
});

function defaultDate(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function toLocalIso(date: string, time: string): string {
  const [y, m, d] = date.split("-").map(Number);
  const [h, min] = time.split(":").map(Number);
  return new Date(y, m - 1, d, h, min, 0, 0).toISOString();
}

export default function CreateAppointmentForm({
  tenantId,
  services,
  staffOptions,
}: CreateAppointmentFormProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [serviceId, setServiceId] = useState(services[0]?.id ?? "");
  const [staffId, setStaffId] = useState("");
  const [notes, setNotes] = useState("");
  const [date, setDate] = useState(defaultDate);
  const [time, setTime] = useState("09:00");
  const [status, setStatus] = useState<AppointmentStatus>(AppointmentStatus.CONFIRMED);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [apiError, setApiError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const selectedService = useMemo(
    () => services.find((s) => s.id === serviceId),
    [services, serviceId]
  );

  function reset() {
    setCustomerName("");
    setCustomerEmail("");
    setCustomerPhone("");
    setServiceId(services[0]?.id ?? "");
    setStaffId("");
    setNotes("");
    setDate(defaultDate());
    setTime("09:00");
    setStatus(AppointmentStatus.CONFIRMED);
    setFieldErrors({});
    setApiError(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setApiError(null);
    setFieldErrors({});

    const parsed = schema.safeParse({
      customerName,
      customerEmail,
      customerPhone,
      serviceId,
      staffId: staffId || undefined,
      notes,
      date,
      time,
      status,
    });

    if (!parsed.success) {
      const errs: Record<string, string> = {};
      parsed.error.issues.forEach((i) => {
        errs[String(i.path[0])] = i.message;
      });
      setFieldErrors(errs);
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(`/api/tenants/${tenantId}/appointments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName: parsed.data.customerName,
          customerEmail: parsed.data.customerEmail,
          customerPhone: parsed.data.customerPhone,
          serviceId: parsed.data.serviceId,
          staffId: parsed.data.staffId,
          notes: parsed.data.notes,
          startTime: toLocalIso(parsed.data.date, parsed.data.time),
          status: parsed.data.status,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setApiError(json.error ?? "Failed to create appointment.");
        return;
      }
      setOpen(false);
      reset();
      router.refresh();
    } catch {
      setApiError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  if (services.length === 0) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground hover:opacity-90 transition-opacity"
      >
        <Plus className="h-4 w-4" />
        New
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/40"
            onClick={() => { setOpen(false); reset(); }}
            aria-hidden
          />
          <div className="relative w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-xl border border-border bg-card p-6 shadow-lg">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold">New appointment</h2>
              <button
                type="button"
                onClick={() => { setOpen(false); reset(); }}
                className="rounded-md p-1 text-muted-foreground hover:bg-accent"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-sm text-muted-foreground mb-4">
              Add a walk-in or phone booking directly — no public booking flow required.
            </p>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              <Field label="Customer name" error={fieldErrors.customerName}>
                <input
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Jane Doe"
                  className={inputCls(!!fieldErrors.customerName)}
                  required
                />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Email (optional)" error={fieldErrors.customerEmail}>
                  <input
                    type="email"
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    placeholder="jane@example.com"
                    className={inputCls(!!fieldErrors.customerEmail)}
                  />
                </Field>
                <Field label="Phone (optional)" error={fieldErrors.customerPhone}>
                  <input
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="+1 555 0100"
                    className={inputCls(!!fieldErrors.customerPhone)}
                  />
                </Field>
              </div>
              <Field label="Service" error={fieldErrors.serviceId}>
                <select
                  value={serviceId}
                  onChange={(e) => setServiceId(e.target.value)}
                  className={inputCls(!!fieldErrors.serviceId)}
                  required
                >
                  {services.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title} ({s.durationMin}m)
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Provider (optional)">
                <select
                  value={staffId}
                  onChange={(e) => setStaffId(e.target.value)}
                  className={inputCls(false)}
                >
                  <option value="">Unassigned</option>
                  {staffOptions.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Date" error={fieldErrors.date}>
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className={inputCls(!!fieldErrors.date)}
                    required
                  />
                </Field>
                <Field label="Time" error={fieldErrors.time}>
                  <input
                    type="time"
                    value={time}
                    onChange={(e) => setTime(e.target.value)}
                    className={inputCls(!!fieldErrors.time)}
                    required
                  />
                </Field>
              </div>
              {selectedService && (
                <p className="text-xs text-muted-foreground -mt-2">
                  Duration: {selectedService.durationMin} minutes
                </p>
              )}
              <Field label="Status">
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as AppointmentStatus)}
                  className={inputCls(false)}
                >
                  <option value={AppointmentStatus.CONFIRMED}>Confirmed</option>
                  <option value={AppointmentStatus.PENDING}>Pending</option>
                </select>
              </Field>
              <Field label="Notes (optional)">
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={2}
                  placeholder="Walk-in, prefers window seat…"
                  className={inputCls(false)}
                />
              </Field>
              {apiError && (
                <p className="text-sm text-destructive bg-destructive/5 border border-destructive/30 rounded-md px-3 py-2">
                  {apiError}
                </p>
              )}
              <div className="flex gap-2 justify-end pt-1">
                <button
                  type="button"
                  onClick={() => { setOpen(false); reset(); }}
                  className="rounded-md border border-border px-4 py-2 text-sm font-medium hover:bg-accent"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className={cn(
                    "rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground",
                    "hover:opacity-90 disabled:opacity-50"
                  )}
                >
                  {loading ? "Creating…" : "Create appointment"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}

function inputCls(err: boolean) {
  return cn(
    "w-full rounded-md border px-3 py-2 text-sm bg-background",
    "focus:outline-none focus:ring-2 focus:ring-ring",
    err ? "border-destructive" : "border-input"
  );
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
