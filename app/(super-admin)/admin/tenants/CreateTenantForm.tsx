"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { z } from "zod";

interface Plan {
  id: string;
  name: string;
}

const schema = z.object({
  name: z.string().min(2, "Business name must be at least 2 characters"),
  slug: z
    .string()
    .min(2, "Slug must be at least 2 characters")
    .max(60)
    .regex(/^[a-z0-9-]+$/, "Slug may only contain lowercase letters, numbers, and hyphens")
    .optional()
    .or(z.literal("")),
  planId: z.string().uuid("Please select a plan"),
  ownerEmail: z.string().email("Enter a valid email address"),
  ownerPassword: z.string().min(8, "Password must be at least 8 characters"),
});

type Values = z.infer<typeof schema>;

export default function CreateTenantForm({ plans }: { plans: Plan[] }) {
  const router = useRouter();
  const [values, setValues] = useState<Values>({
    name: "", slug: "", planId: "", ownerEmail: "", ownerPassword: "",
  });
  const [errors, setErrors] = useState<Partial<Record<keyof Values, string>>>({});
  const [apiError, setApiError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  function handleChange(e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) {
    const { name, value } = e.target;
    setValues((p) => ({ ...p, [name]: value }));
    setErrors((p) => ({ ...p, [name]: undefined }));
    setSuccess(null);
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setApiError(null);
    setSuccess(null);

    const result = schema.safeParse(values);
    if (!result.success) {
      const fe: Partial<Record<keyof Values, string>> = {};
      result.error.issues.forEach((i) => { fe[i.path[0] as keyof Values] = i.message; });
      setErrors(fe);
      return;
    }

    setLoading(true);
    try {
      const payload = { ...result.data };
      if (!payload.slug) delete payload.slug; // let server auto-generate from name

      const res = await fetch("/api/tenants", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) { setApiError(json.error ?? "Failed to create tenant."); return; }

      setSuccess(`Tenant "${json.data.name}" created at /${json.data.slug}`);
      setValues({ name: "", slug: "", planId: "", ownerEmail: "", ownerPassword: "" });
      router.refresh();
    } catch {
      setApiError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <Field label="Business Name" error={errors.name}>
        <input name="name" value={values.name} onChange={handleChange}
          placeholder="Acme Salon" className={input(!!errors.name)} />
      </Field>

      <Field label="URL Slug (optional — auto-generated from name)" error={errors.slug}>
        <input name="slug" value={values.slug} onChange={handleChange}
          placeholder="acme-salon" className={input(!!errors.slug)} />
      </Field>

      <Field label="Subscription Plan" error={errors.planId}>
        <select name="planId" value={values.planId} onChange={handleChange}
          className={input(!!errors.planId)}>
          <option value="">Select a plan…</option>
          {plans.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>
      </Field>

      <hr className="border-border" />
      <p className="text-xs text-muted-foreground -mt-2">
        An owner account will be created with these credentials.
      </p>

      <Field label="Owner Email" error={errors.ownerEmail}>
        <input name="ownerEmail" type="email" value={values.ownerEmail} onChange={handleChange}
          placeholder="owner@business.com" className={input(!!errors.ownerEmail)} />
      </Field>

      <Field label="Owner Password" error={errors.ownerPassword}>
        <input name="ownerPassword" type="password" value={values.ownerPassword}
          onChange={handleChange} placeholder="Min. 8 characters" className={input(!!errors.ownerPassword)} />
      </Field>

      {apiError && (
        <p className="text-sm text-destructive bg-destructive/5 border border-destructive/30 rounded-md px-3 py-2">
          {apiError}
        </p>
      )}
      {success && (
        <p className="text-sm text-green-700 bg-green-50 border border-green-200 rounded-md px-3 py-2">
          ✓ {success}
        </p>
      )}

      <button type="submit" disabled={loading}
        className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50 transition-opacity">
        {loading ? "Creating…" : "Create Tenant"}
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
