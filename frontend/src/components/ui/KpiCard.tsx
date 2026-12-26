"use client";

import React from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";

export interface KpiCardProps {
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  /** Tailwind background class for the leading status dot, e.g. "bg-[#b94700]" */
  dot?: string;
  /** Optional icon rendered alongside the secondary line */
  icon?: React.ComponentType<{ className?: string }>;
  /** Renders as a Next.js Link with prefetch when provided */
  href?: string;
  /** Renders as an interactive button when provided (and href is omitted) */
  onClick?: () => void;
  /** Highlights the card as selected/active (useful for filter KPIs) */
  active?: boolean;
  /** Optional subtle right-aligned label in the footer row (e.g. share %) */
  meta?: React.ReactNode;
  /** Optional status tag shown in top-right before arrow */
  tag?: string;
  /** Shows skeleton placeholder for value and hides sub text */
  loading?: boolean;
  /** Managed automatically by KpiGrid */
  position?: "first" | "middle" | "last" | "only";
  className?: string;
}

export function KpiCard({
  label,
  value,
  sub,
  dot = "bg-[#190e09]",
  icon: Icon,
  href,
  onClick,
  active = false,
  meta,
  tag,
  loading = false,
  position = "middle",
  className,
}: KpiCardProps) {
  const interactive = Boolean(href || onClick);

  const spacingCls =
    position === "first"
      ? "xl:border-l-0 xl:pr-6 xl:pl-1"
      : position === "last"
        ? "xl:border-l xl:border-slate-200/80 xl:pl-6 xl:pr-1"
        : position === "only"
          ? "xl:border-l-0 xl:px-1"
          : "xl:border-l xl:border-slate-200/80 xl:px-6";

  const sharedCls = cn(
    "group flex min-w-0 w-full flex-col justify-between gap-2.5 text-left rounded-xl border border-slate-200/80 bg-white p-3 sm:p-4 transition-colors xl:gap-3 xl:rounded-none xl:border-y-0 xl:border-r-0 xl:py-5",
    interactive
      ? "cursor-pointer hover:bg-[#faf9f7] hover:border-slate-300 xl:hover:border-slate-200/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b94700] focus-visible:ring-inset"
      : "",
    active
      ? "bg-[#faf9f7] border-[#b94700]/60 ring-1 ring-[#b94700]/40 xl:ring-0 xl:shadow-[inset_0_-2px_0_0_#b94700]"
      : "xl:bg-transparent",
    spacingCls,
    className,
  );

  const inner = (
    <>
      <div className="flex items-start justify-between gap-1.5 min-w-0">
        <span className="inline-flex items-start gap-1.5 sm:gap-2 text-[11px] sm:text-xs font-medium text-slate-500 group-hover:text-[#190e09] transition-colors leading-snug min-w-0">
          <span
            className={cn(
              "mt-[5px] w-1.5 h-1.5 rounded-full shrink-0",
              dot,
            )}
            aria-hidden="true"
          />
          <span className="break-words min-w-0">{label}</span>
        </span>
        <span className="inline-flex items-center gap-1.5 shrink-0">
          {tag && (
            <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
              {tag}
            </span>
          )}
          {interactive && (
            <ArrowUpRight
              className={cn(
                "w-3.5 h-3.5 mt-0.5 transition-all shrink-0",
                active
                  ? "text-[#b94700]"
                  : "text-slate-300 group-hover:text-[#b94700] group-hover:translate-x-0.5 group-hover:-translate-y-0.5",
              )}
              aria-hidden="true"
            />
          )}
        </span>
      </div>

      <div className="text-[clamp(0.95rem,4.4vw,1.5rem)] sm:text-2xl xl:text-[30px] font-semibold tracking-tight text-[#190e09] tabular-nums leading-tight xl:leading-none">
        {loading ? (
          <span className="block w-3/5 h-6 sm:h-8 rounded bg-slate-100 motion-safe:animate-pulse" />
        ) : (
          value
        )}
      </div>

      <div className="flex items-center justify-between gap-2 text-[11px] sm:text-xs text-slate-500 min-w-0 pt-0.5">
        <span className="flex items-center gap-1.5 min-w-0">
          {Icon && (
            <Icon
              className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-slate-400 shrink-0"
              aria-hidden="true"
            />
          )}
          <span className="truncate tabular-nums">
            {loading ? "\u00a0" : (sub ?? "\u00a0")}
          </span>
        </span>
        {!loading && meta && (
          <span className="shrink-0 font-semibold tabular-nums text-slate-600">
            {meta}
          </span>
        )}
      </div>
    </>
  );

  if (href) {
    return (
      <Link href={href} prefetch={true} className={sharedCls}>
        {inner}
      </Link>
    );
  }

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-pressed={active}
        className={sharedCls}
      >
        {inner}
      </button>
    );
  }

  return <div className={sharedCls}>{inner}</div>;
}

export function KpiGrid({
  children,
  columns = 4,
  label = "Key metrics",
  className,
}: {
  children: React.ReactNode;
  columns?: 3 | 4 | 5;
  label?: string;
  className?: string;
}) {
  const items = React.Children.toArray(children).filter(Boolean);
  const colCls =
    columns === 3
      ? "grid-cols-1 sm:grid-cols-3 xl:grid-cols-3"
      : columns === 5
        ? "grid-cols-2 lg:grid-cols-3 xl:grid-cols-5"
        : "grid-cols-2 xl:grid-cols-4";

  return (
    <section
      aria-label={label}
      className={cn(
        "grid gap-2.5 sm:gap-3.5 xl:gap-0 xl:border-b xl:border-slate-200/80",
        colCls,
        className,
      )}
    >
      {items.map((child, idx) => {
        if (!React.isValidElement<KpiCardProps>(child)) return child;
        const position: KpiCardProps["position"] =
          items.length === 1
            ? "only"
            : idx === 0
              ? "first"
              : idx === items.length - 1
                ? "last"
                : "middle";
        return React.cloneElement(child, { position });
      })}
    </section>
  );
}
