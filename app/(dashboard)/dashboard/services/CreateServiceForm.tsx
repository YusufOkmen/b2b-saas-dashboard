"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { z } from "zod";

const schema = z.object({
  title: z.string().min(2, "Title must be at least 2 characters").max(100),
  durationMin: z.coerce.number().int().min(5, "Minimum 5 minutes").max(480, "Maximum 8 hours"),
  price: z.coerce.number().nonnegative("Price must be 0 or more").optional(),
});

type Values = z.infer<typeof schema>;

export default function CreateServiceForm({ tenantId }: { tenantId: string }) {
  const router = useRouter();
  const [values, setValues] = useState<Values>({ title: "", durationMin: 30, price: undefined });
  const [errors, setErrors] = useState<Partial<Record<keyof Values, string>>>({});
  const [apiError, setApiError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const { name, value } = e.target;
    setValues((p) => ({ ...p, [name]: value === "" ? undefined : value }));
    setErrors((p) => ({ ...p, [name]: undefined }));
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setApiError(null);

    const result = schema.safeParse(values);
    if (!result.success) {
      const fe: Partial<Record<keyof Values, string>> = {};
      result.error.issues.forEach((i) => { fe[i.path[0] as keyof Values] = i.message; });
      setErrors(fe);
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(`/api/tenants/${tenantId}/services`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(result.data),
      });
      const json = await res.json();
      if (!res.ok) { setApiError(json.error ?? "Failed to create service."); return; }
      router.refresh();
      setValues({ title: "", durationMin: 30, price: undefined });
    } catch {
      setApiError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <Field label="Service Title" error={errors.title}>
        <input name="title" value={values.title ?? ""} onChange={handleChange}
          placeholder="e.g. Deep Tissue Massage" className={input(!!errors.title)} />
      </Field>
      <Field label="Duration (minutes)" error={errors.durationMin}>
        <input name="durationMin" type="number" min={5} max={480}
          value={values.durationMin ?? ""} onChange={handleChange}
          className={input(!!errors.durationMin)} />
      </Field>
      <Field label="Price ($) — leave blank for free" error={errors.price}>
        <input name="price" type="number" min={0} step={0.01}
          value={values.price ?? ""} onChange={handleChange}
          placeholder="0.00" className={input(!!errors.price)} />
      </Field>
      {apiError && (
        <p className="text-sm text-destructive bg-destructive/5 border border-destructive/30 rounded-md px-3 py-2">
          {apiError}
        </p>
      )}
      <button type="submit" disabled={loading}
        className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50 transition-opacity">
        {loading ? "Adding…" : "Add Service"}
      </button>
    </form>
  );
}

function input(err: boolean) {
  return [
    "w-full rounded-md border px-3 py-2 text-sm bg-background",
    "focus:outline-none focus:ring-2 focus:ring-ring",
    err ? "border-destructive" : "border-input",
  ].join(" ");
}

function Field({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-sm font-medium">{label}</label>
      {children}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
