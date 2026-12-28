"use client";

import React from "react";
import { cn } from "@/lib/utils";
import { useAppLocale } from "@/i18n/LocaleProvider";

export interface SkeletonProps extends React.HTMLAttributes<HTMLSpanElement> {
  /** Use "circle" for avatars/dots, "pill" for status badges, "rect" (default) for sharp portal geometry */
  shape?: "rect" | "pill" | "circle";
}

export function Skeleton({
  className,
  shape = "rect",
  ...props
}: SkeletonProps) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "block skeleton-shimmer shrink-0",
        shape === "circle"
          ? "rounded-full"
          : shape === "pill"
            ? "rounded-full"
            : "rounded-[2px]",
        className,
      )}
      {...props}
    />
  );
}

function useLoadingLabel() {
  const { locale } = useAppLocale();
  return locale === "mr" ? "लोड होत आहे..." : "Loading...";
}

export function PageHeaderSkeleton({
  showActions = true,
  className,
}: {
  showActions?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-slate-200/80",
        className,
      )}
    >
      <div className="space-y-2.5 flex-1 min-w-0">
        <Skeleton className="h-3 w-28" />
        <Skeleton className="h-7 sm:h-8 w-64 max-w-[85%]" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      {showActions && (
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Skeleton className="h-9 w-36" />
          <Skeleton className="h-9 w-28" />
        </div>
      )}
    </div>
  );
}

export function KpiGridSkeleton({
  count = 4,
  contained = false,
  className,
}: {
  count?: number;
  contained?: boolean;
  className?: string;
}) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        contained
          ? "grid grid-cols-2 divide-x divide-y divide-slate-200 rounded-[2px] border border-slate-300 bg-white overflow-hidden xl:grid-cols-4 xl:divide-x-0 xl:divide-y-0"
          : "grid grid-cols-2 gap-2.5 sm:gap-3.5 xl:grid-cols-4 xl:gap-0 xl:border-y xl:border-slate-300",
        className,
      )}
    >
      {Array.from({ length: count }, (_, idx) => (
        <div
          key={idx}
          className={cn(
            "flex flex-col justify-between gap-3 p-3.5 sm:p-4",
            contained
              ? idx === 0
                ? "xl:border-l-0 xl:px-5 xl:py-4"
                : "xl:border-l xl:border-slate-200/80 xl:px-5 xl:py-4"
              : cn(
                  "rounded-xl border border-slate-200/80 bg-white xl:rounded-none xl:border-y-0 xl:border-r-0 xl:bg-transparent xl:py-5",
                  idx === 0
                    ? "xl:border-l-0 xl:pr-6 xl:pl-1"
                    : idx === count - 1
                      ? "xl:border-l xl:border-slate-200/80 xl:pl-6 xl:pr-1"
                      : "xl:border-l xl:border-slate-200/80 xl:px-6",
                ),
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <Skeleton className="w-1.5 h-1.5" />
              <Skeleton className="h-3 w-24 max-w-[80%]" />
            </div>
            <Skeleton className="w-3.5 h-3.5" />
          </div>
          <Skeleton className="h-7 w-2/3" />
          <div className="flex items-center gap-2 pt-0.5">
            <Skeleton className="w-5 h-5" />
            <Skeleton className="h-3 w-1/2" />
          </div>
        </div>
      ))}
    </div>
  );
}

const COL_WIDTHS = [
  "w-10",
  "w-28",
  "w-40",
  "w-24",
  "w-20",
  "w-24",
  "w-20",
  "w-16",
  "w-10",
];

/** Renders shimmering <tr> rows directly inside a <tbody> */
export function TableRowsSkeleton({
  rows = 5,
  cols = 6,
}: {
  rows?: number;
  cols?: number;
}) {
  return (
    <>
      {Array.from({ length: rows }, (_, rIdx) => (
        <tr key={rIdx} aria-hidden="true" className="border-b border-slate-100 last:border-b-0">
          {Array.from({ length: cols }, (_, cIdx) => {
            const isBadgeCol = cIdx === cols - 2 && cols >= 4;
            const isActionCol = cIdx === cols - 1 && cols >= 5;
            const w = COL_WIDTHS[cIdx % COL_WIDTHS.length];
            return (
              <td key={cIdx} className="py-3.5 pr-3 pl-2 first:pl-3 last:pr-3">
                {isBadgeCol ? (
                  <Skeleton shape="pill" className="h-5 w-20" />
                ) : isActionCol ? (
                  <Skeleton className="h-6 w-6 mx-auto" />
                ) : (
                  <Skeleton
                    className={cn(
                      "h-3.5 max-w-full",
                      cIdx === 2 && rIdx % 2 === 1 ? "w-32" : w,
                    )}
                  />
                )}
              </td>
            );
          })}
        </tr>
      ))}
    </>
  );
}

export function TableSkeleton({
  rows = 5,
  cols = 6,
  showToolbar = true,
  className,
}: {
  rows?: number;
  cols?: number;
  showToolbar?: boolean;
  className?: string;
}) {
  const label = useLoadingLabel();
  return (
    <div
      role="status"
      aria-label={label}
      className={cn(
        "rounded-[2px] border border-slate-200 bg-white overflow-hidden",
        className,
      )}
    >
      <span className="sr-only">{label}</span>
      {showToolbar && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-slate-200/80 bg-[#faf9f7]">
          <Skeleton className="h-8 w-64 max-w-full" />
          <div className="flex items-center gap-2">
            <Skeleton className="h-8 w-28" />
            <Skeleton className="h-8 w-24" />
          </div>
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/70">
              {Array.from({ length: cols }, (_, idx) => (
                <th key={idx} className="py-2.5 pr-3 pl-2 first:pl-3 last:pr-3">
                  <Skeleton
                    className={cn(
                      "h-3",
                      idx === 0 ? "w-8" : idx === cols - 1 ? "w-10 mx-auto" : "w-20",
                    )}
                  />
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            <TableRowsSkeleton rows={rows} cols={cols} />
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function ListRowsSkeleton({
  rows = 4,
  className,
}: {
  rows?: number;
  className?: string;
}) {
  const label = useLoadingLabel();
  return (
    <div
      role="status"
      aria-label={label}
      className={cn("space-y-2.5 py-2", className)}
    >
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, i) => (
        <div
          key={i}
          className="rounded-[2px] border border-slate-200/80 bg-white flex flex-wrap sm:flex-nowrap items-center gap-4 px-4 py-3.5"
        >
          <Skeleton className="h-4 w-20 shrink-0" />
          <div className="flex-1 min-w-[140px] space-y-2">
            <Skeleton className={cn("h-4", i % 2 === 0 ? "w-3/5" : "w-2/5")} />
            <Skeleton className="h-3 w-1/3" />
          </div>
          <Skeleton className="h-4 w-20 hidden md:block" />
          <Skeleton shape="pill" className="h-5 w-24 ml-auto shrink-0" />
        </div>
      ))}
    </div>
  );
}

export function TabsSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div
      aria-hidden="true"
      className="flex items-center gap-2 overflow-x-auto pb-2 border-b border-slate-200"
    >
      {Array.from({ length: count }, (_, i) => (
        <Skeleton
          key={i}
          className={cn("h-8", i === 0 ? "w-28" : i % 2 === 0 ? "w-24" : "w-32")}
        />
      ))}
    </div>
  );
}

export function AnalyticsContentSkeleton() {
  const label = useLoadingLabel();
  return (
    <div role="status" aria-label={label} className="space-y-6">
      <span className="sr-only">{label}</span>
      <KpiGridSkeleton count={4} />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {[0, 1].map((card) => (
          <div
            key={card}
            className="rounded-[2px] border border-slate-200 bg-white p-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="space-y-1.5">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-3 w-56" />
              </div>
              <Skeleton className="h-6 w-20" />
            </div>
            <div className="flex items-end gap-2.5 h-44 pt-4">
              {[48, 76, 35, 90, 62, 70, 42, 82].map((h, idx) => (
                <Skeleton
                  key={idx}
                  className="flex-1"
                  style={{ height: `${h}%` }}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
      <TableSkeleton rows={5} cols={7} showToolbar={true} />
    </div>
  );
}

export function AnalyticsSkeleton() {
  return (
    <div className="w-full space-y-6">
      <PageHeaderSkeleton showActions={true} />
      <div className="flex flex-wrap gap-2.5">
        <Skeleton className="h-9 w-56" />
        <Skeleton className="h-9 w-36" />
        <Skeleton className="h-9 w-36" />
        <Skeleton className="h-9 w-40" />
      </div>
      <AnalyticsContentSkeleton />
    </div>
  );
}

export function DashboardOverviewSkeleton() {
  const label = useLoadingLabel();
  return (
    <div role="status" aria-label={label} className="w-full space-y-6">
      <span className="sr-only">{label}</span>
      <PageHeaderSkeleton showActions={true} />

      {/* Quick start banner placeholder */}
      <div className="rounded-[2px] border border-slate-200 bg-[#faf9f7] p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-2 flex-1 min-w-[200px]">
          <Skeleton className="h-3 w-28" />
          <Skeleton className="h-4 w-72 max-w-full" />
        </div>
        <div className="flex gap-2">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-8 w-20" />
          ))}
        </div>
      </div>

      {/* KPI Strip */}
      <KpiGridSkeleton count={4} />

      {/* Action Queue Strip */}
      <div className="rounded-[2px] border border-slate-200/80 bg-[#faf9f7] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <Skeleton className="h-4 w-36" />
        <div className="flex flex-wrap gap-2">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-7 w-24" />
          ))}
        </div>
      </div>

      {/* Two-Column Analytics & Activity */}
      <div className="grid lg:grid-cols-12 gap-8 lg:gap-12 pt-1">
        <div className="lg:col-span-6 space-y-6">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200/80">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-3.5 w-24" />
          </div>
          <div className="space-y-3">
            <Skeleton className="h-2.5 w-full" />
            <div className="grid grid-cols-3 gap-4 pt-1">
              {[0, 1, 2].map((i) => (
                <div key={i} className="space-y-1.5">
                  <Skeleton className="h-3 w-20" />
                  <Skeleton className="h-4 w-24" />
                </div>
              ))}
            </div>
          </div>
          <div className="space-y-4 pt-2">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="space-y-2">
                <div className="flex justify-between gap-4">
                  <Skeleton className="h-3.5 w-1/2" />
                  <Skeleton className="h-3.5 w-24" />
                </div>
                <Skeleton className="h-1.5 w-full" />
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-6 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200/80">
            <Skeleton className="h-4 w-36" />
            <Skeleton className="h-3.5 w-24" />
          </div>
          <div className="divide-y divide-slate-100">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="py-3.5 flex items-center justify-between gap-4">
                <div className="space-y-2 flex-1 min-w-0">
                  <Skeleton className={cn("h-4", i % 2 === 0 ? "w-3/4" : "w-3/5")} />
                  <Skeleton className="h-3 w-1/3" />
                </div>
                <Skeleton shape="pill" className="h-5 w-24 shrink-0" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function RegistryHubSkeleton() {
  const label = useLoadingLabel();
  return (
    <div role="status" aria-label={label} className="w-full space-y-8">
      <span className="sr-only">{label}</span>
      <PageHeaderSkeleton showActions={false} />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="rounded-[2px] border border-slate-200 bg-white p-4 space-y-2.5"
          >
            <Skeleton className="h-3 w-10" />
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-3 w-full" />
          </div>
        ))}
      </div>
      <div className="divide-y divide-slate-200 border-y border-slate-200">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="py-5 flex items-center justify-between gap-4">
            <div className="flex items-start gap-4 flex-1 min-w-0">
              <Skeleton className="w-5 h-5 mt-0.5" />
              <div className="space-y-2 flex-1">
                <Skeleton className="h-5 w-48" />
                <Skeleton className="h-3.5 w-3/4 max-w-2xl" />
              </div>
            </div>
            <div className="hidden sm:flex items-center gap-6">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-4 w-16" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function TablePageSkeleton({
  rows = 6,
  cols = 6,
  showKpis = false,
  showTabs = false,
}: {
  rows?: number;
  cols?: number;
  showKpis?: boolean;
  showTabs?: boolean;
}) {
  const label = useLoadingLabel();
  return (
    <div role="status" aria-label={label} className="w-full space-y-5">
      <span className="sr-only">{label}</span>
      <PageHeaderSkeleton showActions={true} />
      {showKpis && <KpiGridSkeleton count={4} />}
      {showTabs && <TabsSkeleton count={4} />}
      <TableSkeleton rows={rows} cols={cols} showToolbar={true} />
    </div>
  );
}

export function OfficeSkeleton() {
  const label = useLoadingLabel();
  return (
    <div role="status" aria-label={label} className="w-full space-y-5">
      <span className="sr-only">{label}</span>
      <PageHeaderSkeleton showActions={true} />
      <KpiGridSkeleton count={4} contained={true} />
      <TabsSkeleton count={6} />
      <TableSkeleton rows={5} cols={6} showToolbar={true} />
    </div>
  );
}

export function RbacContentSkeleton() {
  const label = useLoadingLabel();
  return (
    <div role="status" aria-label={label} className="space-y-4">
      <span className="sr-only">{label}</span>
      <div className="flex flex-wrap gap-3">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-8 w-52" />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div
            key={i}
            className="rounded-[2px] border border-slate-200 bg-white p-4 space-y-3"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-1.5 flex-1">
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-3 w-1/3" />
              </div>
              <Skeleton shape="pill" className="h-5 w-16" />
            </div>
            <Skeleton className="h-3 w-full" />
            <div className="flex flex-wrap gap-1.5 pt-1">
              <Skeleton className="h-5 w-20" />
              <Skeleton className="h-5 w-24" />
              <Skeleton className="h-5 w-16" />
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-slate-100">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-7 w-16" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function RbacSkeleton() {
  return (
    <div className="w-full space-y-5">
      <PageHeaderSkeleton showActions={true} />
      <TabsSkeleton count={3} />
      <RbacContentSkeleton />
    </div>
  );
}

export function ProfileSkeleton() {
  const label = useLoadingLabel();
  return (
    <div role="status" aria-label={label} className="w-full max-w-5xl space-y-6">
      <span className="sr-only">{label}</span>
      <PageHeaderSkeleton showActions={false} />
      <div className="rounded-[2px] border border-slate-200 bg-white p-5 flex items-center gap-4">
        <Skeleton shape="circle" className="w-14 h-14" />
        <div className="space-y-2 flex-1">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-3.5 w-64 max-w-full" />
        </div>
        <Skeleton shape="pill" className="h-6 w-28" />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {[0, 1].map((card) => (
          <div
            key={card}
            className="rounded-[2px] border border-slate-200 bg-white p-5 space-y-4"
          >
            <Skeleton className="h-5 w-40" />
            {[0, 1, 2].map((field) => (
              <div key={field} className="space-y-1.5">
                <Skeleton className="h-3 w-28" />
                <Skeleton className="h-9 w-full" />
              </div>
            ))}
            <Skeleton className="h-9 w-36 mt-2" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function CardFormSkeleton() {
  const label = useLoadingLabel();
  return (
    <div
      role="status"
      aria-label={label}
      className="min-h-screen flex items-center justify-center bg-[#f4f4f2] p-4"
    >
      <span className="sr-only">{label}</span>
      <div className="w-full max-w-md rounded-[2px] border border-slate-200 border-t-[3px] border-t-[#fe6b02] bg-white p-6 space-y-5">
        <div className="flex items-center gap-3">
          <Skeleton className="w-9 h-9" />
          <div className="space-y-1.5 flex-1">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-3 w-44" />
          </div>
        </div>
        <div className="space-y-4 pt-2">
          {[0, 1, 2].map((i) => (
            <div key={i} className="space-y-1.5">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-10 w-full" />
            </div>
          ))}
        </div>
        <Skeleton className="h-10 w-full" />
      </div>
    </div>
  );
}

export function DashboardShellSkeleton() {
  const label = useLoadingLabel();
  return (
    <div
      role="status"
      aria-label={label}
      className="workspace h-dvh overflow-hidden flex flex-col bg-white"
    >
      <span className="sr-only">{label}</span>
      {/* Top header skeleton */}
      <header className="shrink-0 h-15 bg-white border-b border-slate-300 px-3 sm:px-5 lg:px-8 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Skeleton className="w-9 h-9" />
          <div className="hidden lg:block space-y-1.5">
            <Skeleton className="h-3.5 w-28" />
            <Skeleton className="h-2.5 w-36" />
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <Skeleton className="h-8 w-8 lg:w-20" />
          <Skeleton className="hidden lg:block h-8 w-16" />
          <Skeleton className="hidden lg:block h-8 w-20" />
          <div className="flex items-center gap-2 pl-2">
            <Skeleton shape="circle" className="w-6 h-6" />
            <div className="hidden sm:block space-y-1">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-2.5 w-32" />
            </div>
          </div>
        </div>
      </header>

      {/* Body skeleton: sidebar + main */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        <aside className="hidden lg:flex flex-col justify-between shrink-0 w-[296px] h-full bg-[#faf9f7] border-r border-slate-300 py-4 px-3">
          <div className="space-y-4">
            <div className="flex items-center justify-between px-2">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
                <div
                  key={i}
                  className={cn(
                    "flex items-center gap-3 px-3 py-2.5 rounded-[2px]",
                    i === 0 && "bg-slate-200/70",
                  )}
                >
                  <Skeleton className="w-4 h-4" />
                  <Skeleton className={cn("h-3.5", i % 2 === 0 ? "w-32" : "w-24")} />
                </div>
              ))}
            </div>
          </div>
          <div className="space-y-2 pt-3 border-t border-slate-200/80">
            <div className="rounded-[2px] border border-slate-200 bg-white p-3 space-y-2">
              <Skeleton className="h-2.5 w-16" />
              <Skeleton className="h-3.5 w-32" />
              <Skeleton className="h-3 w-40" />
            </div>
            <Skeleton className="h-10 w-full" />
          </div>
        </aside>

        <main className="flex-1 min-w-0 overflow-hidden px-4 sm:px-5 lg:px-6 py-4 sm:py-5">
          <DashboardOverviewSkeleton />
        </main>
      </div>
    </div>
  );
}
