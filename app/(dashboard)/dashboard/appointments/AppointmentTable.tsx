"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AppointmentStatus } from "@prisma/client";
import { cn } from "@/lib/utils";

interface Appointment {
  id: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string | null;
  notes: string | null;
  startTimeLabel: string;
  status: AppointmentStatus;
  service: { title: string; durationMin: number };
  staffName: string | null;
}

interface AppointmentTableProps {
  appointments: Appointment[];
  tenantId: string;
}

const STATUS_STYLES: Record<AppointmentStatus, string> = {
  PENDING:   "bg-yellow-50 text-yellow-700 border-yellow-200",
  CONFIRMED: "bg-green-50  text-green-700  border-green-200",
  CANCELLED: "bg-red-50    text-red-700    border-red-200",
};

export default function AppointmentTable({ appointments, tenantId }: AppointmentTableProps) {
  const router = useRouter();
  const [loadingId, setLoadingId] = useState<string | null>(null);

  async function updateStatus(id: string, status: AppointmentStatus) {
    setLoadingId(id);
    try {
      await fetch(`/api/tenants/${tenantId}/appointments`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status }),
      });
      router.refresh();
    } finally {
      setLoadingId(null);
    }
  }

  if (appointments.length === 0) {
    return (
      <div className="rounded-xl border border-border bg-card px-6 py-16 text-center">
        <p className="text-muted-foreground">No appointments found for this filter.</p>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-border bg-card overflow-hidden">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border bg-muted/50">
            <th className="text-left px-4 py-3 font-medium">Customer</th>
            <th className="text-left px-4 py-3 font-medium">Contact</th>
            <th className="text-left px-4 py-3 font-medium">Service</th>
            <th className="text-left px-4 py-3 font-medium">Provider</th>
            <th className="text-left px-4 py-3 font-medium">Date & Time</th>
            <th className="text-left px-4 py-3 font-medium">Status</th>
            <th className="text-left px-4 py-3 font-medium">Actions</th>
          </tr>
        </thead>
        <tbody>
          {appointments.map((appt) => (
            <tr key={appt.id} className="border-b border-border last:border-0 hover:bg-muted/20 transition-colors align-top">
              <td className="px-4 py-3">
                <p className="font-medium">{appt.customerName}</p>
                {appt.notes && (
                  <p className="mt-0.5 max-w-[16rem] text-xs text-muted-foreground italic">
                    “{appt.notes}”
                  </p>
                )}
              </td>
              <td className="px-4 py-3 text-muted-foreground">
                <p>{appt.customerEmail || "—"}</p>
                <p className="text-xs">{appt.customerPhone ?? ""}</p>
              </td>
              <td className="px-4 py-3">
                {appt.service.title}
                <span className="ml-1 text-xs text-muted-foreground">
                  ({appt.service.durationMin}m)
                </span>
              </td>
              <td className="px-4 py-3 text-muted-foreground">
                {appt.staffName ?? "—"}
              </td>
              <td className="px-4 py-3 text-muted-foreground">
                {appt.startTimeLabel}
              </td>
              <td className="px-4 py-3">
                <span className={cn(
                  "inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium",
                  STATUS_STYLES[appt.status]
                )}>
                  {appt.status.charAt(0) + appt.status.slice(1).toLowerCase()}
                </span>
              </td>
              <td className="px-4 py-3">
                <div className="flex gap-2">
                  {appt.status !== AppointmentStatus.CONFIRMED && (
                    <ActionButton
                      label="Confirm"
                      loading={loadingId === appt.id}
                      className="bg-green-600 hover:bg-green-700 text-white"
                      onClick={() => updateStatus(appt.id, AppointmentStatus.CONFIRMED)}
                    />
                  )}
                  {appt.status !== AppointmentStatus.CANCELLED && (
                    <ActionButton
                      label="Cancel"
                      loading={loadingId === appt.id}
                      className="bg-red-50 hover:bg-red-100 text-red-700 border border-red-200"
                      onClick={() => updateStatus(appt.id, AppointmentStatus.CANCELLED)}
                    />
                  )}
                  {appt.status === AppointmentStatus.CANCELLED && (
                    <ActionButton
                      label="Reopen"
                      loading={loadingId === appt.id}
                      className="bg-yellow-50 hover:bg-yellow-100 text-yellow-700 border border-yellow-200"
                      onClick={() => updateStatus(appt.id, AppointmentStatus.PENDING)}
                    />
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ActionButton({
  label, loading, className, onClick,
}: {
  label: string;
  loading: boolean;
  className: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      disabled={loading}
      className={cn(
        "rounded-md px-2.5 py-1 text-xs font-medium transition-colors disabled:opacity-50",
        className
      )}
    >
      {label}
    </button>
  );
}
