"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { z } from "zod";

const schema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters"),
  email: z.string().email("Enter a valid email address"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

type Values = z.infer<typeof schema>;

export default function InviteStaffForm({ tenantId }: { tenantId: string }) {
  const router = useRouter();
  const [values, setValues] = useState<Values>({ name: "", email: "", password: "" });
  const [errors, setErrors] = useState<Partial<Record<keyof Values, string>>>({});
  const [apiError, setApiError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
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
      const res = await fetch(`/api/tenants/${tenantId}/staff`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(result.data),
      });
      const json = await res.json();
      if (!res.ok) { setApiError(json.error ?? "Failed to invite staff."); return; }
      setSuccess(`${json.data.name ?? json.data.email} has been added as staff.`);
      setValues({ name: "", email: "", password: "" });
      router.refresh();
    } catch {
      setApiError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <Field label="Full Name" error={errors.name}>
        <input name="name" value={values.name} onChange={handleChange}
          placeholder="Jane Doe" className={input(!!errors.name)} />
      </Field>
      <Field label="Email Address" error={errors.email}>
        <input name="email" type="email" value={values.email} onChange={handleChange}
          placeholder="staff@yourbusiness.com" className={input(!!errors.email)} />
      </Field>
      <Field label="Temporary Password" error={errors.password}>
        <input name="password" type="password" value={values.password} onChange={handleChange}
          placeholder="Min. 8 characters" className={input(!!errors.password)} />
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
        {loading ? "Inviting…" : "Add Staff Member"}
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
