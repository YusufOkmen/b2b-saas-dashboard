"use client";

import { useState } from "react";
import { formatPrice } from "@/lib/utils";

interface PlanOption {
  id: string;
  name: string;
  price: number;
  max_appointments: number;
  stripePriceId: string | null;
}

interface PlanUpgradeFormProps {
  plans: PlanOption[];
  currentPlanId: string;
  isOwner: boolean;
  stripeEnabled: boolean;
  subscriptionStatus: string | null;
}

export default function PlanUpgradeForm({
  plans,
  currentPlanId,
  isOwner,
  stripeEnabled,
  subscriptionStatus,
}: PlanUpgradeFormProps) {
  const [loadingPlanId, setLoadingPlanId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleUpgrade(planId: string) {
    setError(null);
    setLoadingPlanId(planId);
    try {
      const res = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planId }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setError(json?.error ?? "Unable to start checkout.");
        return;
      }
      window.location.href = json.data.url;
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoadingPlanId(null);
    }
  }

  if (!stripeEnabled) {
    return (
      <p className="text-xs text-muted-foreground pt-1">
        Online billing is not configured. Set{" "}
        <code className="text-[11px]">STRIPE_SECRET_KEY</code> and link Stripe
        Price IDs to plans to enable self-service upgrades.
      </p>
    );
  }

  if (!isOwner) {
    return (
      <p className="text-xs text-muted-foreground pt-1">
        Only the account owner can change the subscription plan.
      </p>
    );
  }

  const upgradeable = plans.filter(
    (p) => p.stripePriceId && p.id !== currentPlanId
  );

  return (
    <div className="space-y-3 pt-2">
      {subscriptionStatus && (
        <p className="text-xs text-muted-foreground">
          Subscription status:{" "}
          <span className="font-medium text-foreground capitalize">
            {subscriptionStatus.replace("_", " ")}
          </span>
        </p>
      )}

      {upgradeable.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          No other plans are available for checkout right now.
        </p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {upgradeable.map((plan) => (
            <div
              key={plan.id}
              className="rounded-lg border border-border bg-muted/30 p-4 space-y-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-medium text-sm">{plan.name}</p>
                  <p className="text-xs text-muted-foreground">
                    Up to {plan.max_appointments.toLocaleString()} appointments/mo
                  </p>
                </div>
                <p className="text-sm font-semibold">{formatPrice(plan.price)}/mo</p>
              </div>
              <button
                type="button"
                disabled={loadingPlanId !== null}
                onClick={() => handleUpgrade(plan.id)}
                className="w-full rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                {loadingPlanId === plan.id ? "Redirecting…" : `Upgrade to ${plan.name}`}
              </button>
            </div>
          ))}
        </div>
      )}

      {error && (
        <p className="text-xs text-destructive">{error}</p>
      )}
    </div>
  );
}
