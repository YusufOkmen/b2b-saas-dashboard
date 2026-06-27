"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

interface DeleteServiceButtonProps {
  serviceId: string;
  tenantId: string;
  hasBookings: boolean;
}

export default function DeleteServiceButton({ serviceId, tenantId, hasBookings }: DeleteServiceButtonProps) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleDelete() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/tenants/${tenantId}/services`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ serviceId }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setError(json?.error ?? "Failed to delete service.");
        return;
      }
      router.refresh();
      setConfirming(false);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  if (confirming) {
    return (
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">Sure?</span>
          <button onClick={handleDelete} disabled={loading}
            className="rounded px-2 py-1 text-xs font-medium bg-destructive text-destructive-foreground hover:opacity-90 disabled:opacity-50">
            {loading ? "…" : "Yes, delete"}
          </button>
          <button onClick={() => { setConfirming(false); setError(null); }} disabled={loading}
            className="rounded px-2 py-1 text-xs font-medium border border-border hover:bg-muted">
            Cancel
          </button>
        </div>
        {error && <p className="text-xs text-destructive">{error}</p>}
      </div>
    );
  }

  return (
    <button
      onClick={() => setConfirming(true)}
      title={hasBookings ? "This service has bookings — it will be soft-deleted" : "Delete service"}
      className="rounded px-2.5 py-1 text-xs font-medium border border-destructive/40 text-destructive hover:bg-destructive/5 transition-colors"
    >
      Delete
    </button>
  );
}
