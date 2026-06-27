import type { CSSProperties } from "react";

function Skeleton({
  className,
  style,
}: {
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <div className={`animate-pulse rounded-md bg-muted ${className ?? ""}`} style={style} />
  );
}

export default function CalendarLoading() {
  const hours = 11;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <Skeleton className="h-8 w-32" />
          <Skeleton className="h-4 w-72 max-w-full" />
        </div>
        <Skeleton className="h-10 w-40" />
      </div>

      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Skeleton className="h-8 w-8" />
            <Skeleton className="h-8 w-16" />
            <Skeleton className="h-8 w-8" />
            <Skeleton className="ml-2 h-5 w-40" />
          </div>
          <div className="flex items-center gap-4">
            <Skeleton className="h-8 w-28" />
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-4 w-36" />
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-4 w-20" />
          ))}
        </div>

        <div className="overflow-x-auto rounded-xl border border-border bg-card">
          <div className="min-w-[760px]">
            <div className="grid grid-cols-[56px_repeat(7,1fr)] border-b border-border">
              <div className="border-r border-border" />
              {Array.from({ length: 7 }).map((_, i) => (
                <div
                  key={i}
                  className="border-r border-border px-2 py-2 text-center last:border-r-0"
                >
                  <Skeleton className="mx-auto h-3 w-8" />
                  <Skeleton className="mx-auto mt-2 h-7 w-7 rounded-full" />
                </div>
              ))}
            </div>

            <div className="grid grid-cols-[56px_repeat(7,1fr)]">
              <div className="border-r border-border">
                {Array.from({ length: hours }).map((_, i) => (
                  <div
                    key={i}
                    style={{ height: 56 }}
                    className="relative border-b border-border last:border-b-0"
                  >
                    <Skeleton className="absolute right-1 top-2 h-3 w-8" />
                  </div>
                ))}
              </div>
              {Array.from({ length: 7 }).map((_, day) => (
                <div
                  key={day}
                  className="relative border-r border-border last:border-r-0"
                  style={{ height: hours * 56 }}
                >
                  {Array.from({ length: hours }).map((_, h) => (
                    <div
                      key={h}
                      style={{ height: 56 }}
                      className="border-b border-border last:border-b-0"
                    />
                  ))}
                  {day % 3 === 1 && (
                    <Skeleton
                      className="absolute left-1 right-1 rounded-md"
                      style={{ top: 112, height: 72 }}
                    />
                  )}
                  {day % 2 === 0 && (
                    <Skeleton
                      className="absolute left-1 right-1 rounded-md"
                      style={{ top: 280, height: 56 }}
                    />
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        <Skeleton className="h-4 w-full max-w-lg" />
      </div>
    </div>
  );
}
