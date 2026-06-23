"use client";

import { useState } from "react";
import { z } from "zod";

const schema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password"),
    newPassword: z.string().min(8, "New password must be at least 8 characters"),
    confirmPassword: z.string().min(1, "Confirm your new password"),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

type Values = z.infer<typeof schema>;

export default function ChangePasswordForm({ userId }: { userId: string }) {
  const [values, setValues] = useState<Values>({
    currentPassword: "", newPassword: "", confirmPassword: "",
  });
  const [errors, setErrors] = useState<Partial<Record<keyof Values, string>>>({});
  const [apiError, setApiError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const { name, value } = e.target;
    setValues((p) => ({ ...p, [name]: value }));
    setErrors((p) => ({ ...p, [name]: undefined }));
    setSuccess(false);
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setApiError(null);
    setSuccess(false);

    const result = schema.safeParse(values);
    if (!result.success) {
      const fe: Partial<Record<keyof Values, string>> = {};
      result.error.issues.forEach((i) => { fe[i.path[0] as keyof Values] = i.message; });
      setErrors(fe);
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(`/api/users/${userId}/password`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword: result.data.currentPassword,
          newPassword: result.data.newPassword,
        }),
      });
      const json = await res.json();
      if (!res.ok) { setApiError(json.error ?? "Failed to change password."); return; }
      setSuccess(true);
      setValues({ currentPassword: "", newPassword: "", confirmPassword: "" });
    } catch {
      setApiError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <Field label="Current Password" error={errors.currentPassword}>
        <input name="currentPassword" type="password" value={values.currentPassword}
          onChange={handleChange} className={input(!!errors.currentPassword)} />
      </Field>
      <Field label="New Password" error={errors.newPassword}>
        <input name="newPassword" type="password" value={values.newPassword}
          onChange={handleChange} className={input(!!errors.newPassword)} />
      </Field>
      <Field label="Confirm New Password" error={errors.confirmPassword}>
        <input name="confirmPassword" type="password" value={values.confirmPassword}
          onChange={handleChange} className={input(!!errors.confirmPassword)} />
      </Field>
      {apiError && (
        <p className="text-sm text-destructive bg-destructive/5 border border-destructive/30 rounded-md px-3 py-2">
          {apiError}
        </p>
      )}
      {success && (
        <p className="text-sm text-green-700 bg-green-50 border border-green-200 rounded-md px-3 py-2">
          ✓ Password updated successfully.
        </p>
      )}
      <button type="submit" disabled={loading}
        className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50 transition-opacity w-fit">
        {loading ? "Updating…" : "Update Password"}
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
