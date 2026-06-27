"use client";

import { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatPrice } from "@/lib/utils";
import type { TenantAnalytics } from "@/lib/analytics";

interface AnalyticsChartsProps {
  data: TenantAnalytics;
}

const CHART_HEIGHT = 260;

export default function AnalyticsCharts({ data }: AnalyticsChartsProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return (
      <div className="grid gap-4 lg:grid-cols-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="h-[340px] animate-pulse rounded-xl border border-border bg-card"
          />
        ))}
      </div>
    );
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <ChartCard title="Appointments per week" subtitle="Last 8 weeks (non-cancelled)">
        <ChartContainer>
          <ResponsiveContainer width="100%" height={CHART_HEIGHT}>
          <BarChart data={data.appointmentsPerWeek}>
            <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
            <XAxis dataKey="label" tick={{ fontSize: 11 }} />
            <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
            <Tooltip />
            <Bar dataKey="appointments" fill="#3b82f6" radius={[4, 4, 0, 0]} />
          </BarChart>
          </ResponsiveContainer>
        </ChartContainer>
      </ChartCard>

      <ChartCard title="Revenue trend" subtitle="Confirmed appointments, last 8 weeks">
        <ChartContainer>
          <ResponsiveContainer width="100%" height={CHART_HEIGHT}>
          <LineChart data={data.revenueTrend}>
            <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
            <XAxis dataKey="label" tick={{ fontSize: 11 }} />
            <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `$${v}`} />
            <Tooltip
              formatter={(value) =>
                formatPrice(typeof value === "number" ? value : Number(value ?? 0))
              }
            />
            <Line
              type="monotone"
              dataKey="revenue"
              stroke="#3b82f6"
              strokeWidth={2}
              dot={{ r: 3 }}
            />
          </LineChart>
          </ResponsiveContainer>
        </ChartContainer>
      </ChartCard>

      <ChartCard title="Busiest day of week" subtitle="Appointment volume by weekday">
        <ChartContainer>
          <ResponsiveContainer width="100%" height={CHART_HEIGHT}>
          <BarChart data={data.busiestDay}>
            <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
            <XAxis dataKey="day" tick={{ fontSize: 11 }} />
            <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
            <Tooltip />
            <Bar dataKey="count" fill="#6366f1" radius={[4, 4, 0, 0]} />
          </BarChart>
          </ResponsiveContainer>
        </ChartContainer>
      </ChartCard>

      <ChartCard
        title="Most popular services"
        subtitle={
          data.topService
            ? `Top: ${data.topService.title} (${data.topService.count})`
            : "No appointment data yet"
        }
      >
        <ChartContainer>
          <ResponsiveContainer width="100%" height={CHART_HEIGHT}>
          <BarChart data={data.serviceBreakdown} layout="vertical">
            <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
            <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
            <YAxis
              type="category"
              dataKey="title"
              width={100}
              tick={{ fontSize: 11 }}
            />
            <Tooltip />
            <Bar dataKey="count" fill="#3b82f6" radius={[0, 4, 4, 0]} />
          </BarChart>
          </ResponsiveContainer>
        </ChartContainer>
      </ChartCard>
    </div>
  );
}

function ChartContainer({ children }: { children: React.ReactNode }) {
  return (
    <div className="w-full" style={{ height: CHART_HEIGHT, minHeight: CHART_HEIGHT }}>
      {children}
    </div>
  );
}

function ChartCard({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
      <h2 className="text-sm font-semibold">{title}</h2>
      <p className="text-xs text-muted-foreground mt-0.5 mb-4">{subtitle}</p>
      {children}
    </div>
  );
}
