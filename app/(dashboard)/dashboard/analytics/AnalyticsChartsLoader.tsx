"use client";

import dynamic from "next/dynamic";
import type { TenantAnalytics } from "@/lib/analytics";

const AnalyticsCharts = dynamic(() => import("./AnalyticsCharts"), {
  ssr: false,
  loading: () => (
    <div className="grid gap-4 lg:grid-cols-2">
      {Array.from({ length: 4 }).map((_, i) => (
        <div
          key={i}
          className="h-[340px] animate-pulse rounded-xl border border-border bg-card"
        />
      ))}
    </div>
  ),
});

interface AnalyticsChartsLoaderProps {
  data: TenantAnalytics;
}

export default function AnalyticsChartsLoader({ data }: AnalyticsChartsLoaderProps) {
  return <AnalyticsCharts data={data} />;
}
