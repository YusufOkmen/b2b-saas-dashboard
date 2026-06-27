"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

interface Props {
  userId: string;
  tenantId: string;
  currentUserId: string;
}

export default function RemoveStaffButton({ userId, tenantId, currentUserId }: Props) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isSelf = userId === currentUserId;

  async function handleRemove() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/tenants/${tenantId}/staff`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setError(json?.error ?? "Failed to remove staff member.");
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

  if (isSelf) {
    return <span className="text-xs text-muted-foreground">You</span>;
  }

  if (confirming) {
    return (
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">Remove?</span>
          <button onClick={handleRemove} disabled={loading}
            className="rounded px-2 py-1 text-xs font-medium bg-destructive text-destructive-foreground hover:opacity-90 disabled:opacity-50">
            {loading ? "…" : "Remove"}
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
    <button onClick={() => setConfirming(true)}
      className="rounded px-2.5 py-1 text-xs font-medium border border-destructive/40 text-destructive hover:bg-destructive/5 transition-colors">
      Remove
    </button>
  );
}
