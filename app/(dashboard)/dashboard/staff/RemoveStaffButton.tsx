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

  const isSelf = userId === currentUserId;

  async function handleRemove() {
    setLoading(true);
    try {
      await fetch(`/api/tenants/${tenantId}/staff/${userId}`, { method: "DELETE" });
      router.refresh();
    } finally {
      setLoading(false);
      setConfirming(false);
    }
  }

  if (isSelf) {
    return <span className="text-xs text-muted-foreground">You</span>;
  }

  if (confirming) {
    return (
      <div className="flex items-center gap-2">
        <span className="text-xs text-muted-foreground">Remove?</span>
        <button onClick={handleRemove} disabled={loading}
          className="rounded px-2 py-1 text-xs font-medium bg-destructive text-destructive-foreground hover:opacity-90 disabled:opacity-50">
          {loading ? "…" : "Remove"}
        </button>
        <button onClick={() => setConfirming(false)}
          className="rounded px-2 py-1 text-xs font-medium border border-border hover:bg-muted">
          Cancel
        </button>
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
