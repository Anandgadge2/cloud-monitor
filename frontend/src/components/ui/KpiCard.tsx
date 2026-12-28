"use client";

import React from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/Skeleton";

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
  /** Managed automatically by KpiGrid when wrapped in a bordered surface */
  contained?: boolean;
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
  contained = false,
  className,
}: KpiCardProps) {
  const interactive = Boolean(href || onClick);

  const spacingCls = contained
    ? position === "first" || position === "only"
      ? "xl:border-l-0 xl:px-5"
      : "xl:border-l xl:border-slate-200/80 xl:px-5"
    : position === "first"
      ? "xl:border-l-0 xl:pr-6 xl:pl-1"
      : position === "last"
        ? "xl:border-l xl:border-slate-200/80 xl:pl-6 xl:pr-1"
        : position === "only"
          ? "xl:border-l-0 xl:px-1"
          : "xl:border-l xl:border-slate-200/80 xl:px-6";

  const sharedCls = cn(
    "group relative flex min-w-0 w-full flex-col justify-between gap-2 text-left transition-colors duration-200 ease-out",
    contained
      ? "border-slate-200/80 bg-white p-3.5 sm:p-4 xl:gap-2.5 xl:rounded-none xl:border-y-0 xl:border-r-0 xl:py-4"
      : "rounded-xl border border-slate-200/80 bg-white p-3 sm:p-4 xl:gap-3 xl:rounded-none xl:border-y-0 xl:border-r-0 xl:py-5",
    interactive
      ? cn(
          "cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b94700] focus-visible:ring-inset",
          "hover:bg-[#faf8f5]",
          !contained && "hover:border-[#b94700]/35 hover:shadow-xs xl:hover:border-slate-200/80 xl:hover:shadow-none",
        )
      : "cursor-default",
    active
      ? contained
        ? "bg-[#fdf7f2] shadow-[inset_0_-2px_0_0_#b94700]"
        : "bg-[#fdf7f2] border-[#b94700]/50 ring-1 ring-[#b94700]/30 xl:ring-0 xl:shadow-[inset_0_-2px_0_0_#b94700]"
      : contained
        ? "xl:bg-transparent"
        : "xl:bg-transparent",
    spacingCls,
    className,
  );

  const inner = (
    <>
      <div className="flex items-start justify-between gap-1.5 min-w-0">
        <span
          className={cn(
            "inline-flex items-start gap-1.5 sm:gap-2 text-[11px] sm:text-xs font-medium leading-snug min-w-0 transition-colors duration-200",
            active
              ? "text-[#190e09]"
              : interactive
                ? "text-slate-600 group-hover:text-[#190e09]"
                : "text-slate-600",
          )}
        >
          <span
            className={cn(
              "mt-[5px] w-1.5 h-1.5 rounded-none shrink-0 transition-transform duration-200",
              interactive && "group-hover:scale-125",
              active && "scale-125",
              dot,
            )}
            aria-hidden="true"
          />
          <span className="break-words min-w-0">{label}</span>
        </span>
        <span className="inline-flex items-center gap-1.5 shrink-0">
          {tag && (
            <span
              className={cn(
                "text-[10px] font-semibold uppercase tracking-wide transition-colors duration-200",
                active
                  ? "text-[#b94700]"
                  : interactive
                    ? "text-slate-500 group-hover:text-[#b94700]"
                    : "text-slate-500",
              )}
            >
              {tag}
            </span>
          )}
          {interactive && (
            <ArrowUpRight
              className={cn(
                "w-3.5 h-3.5 mt-0.5 transition-all duration-200 shrink-0",
                active
                  ? "text-[#b94700]"
                  : "text-slate-400 group-hover:text-[#b94700] group-hover:translate-x-0.5 group-hover:-translate-y-0.5",
              )}
              aria-hidden="true"
            />
          )}
        </span>
      </div>

      <div className="text-[clamp(1rem,4vw,1.5rem)] sm:text-2xl xl:text-[26px] font-semibold tracking-tight text-[#190e09] tabular-nums leading-tight xl:leading-none break-words min-w-0">
        {loading ? (
          <Skeleton className="w-3/5 h-6 sm:h-7" />
        ) : (
          value
        )}
      </div>

      <div
        className={cn(
          "flex items-start justify-between gap-2 text-[11px] sm:text-xs transition-colors duration-200 min-w-0 pt-0.5",
          active
            ? "text-slate-700"
            : interactive
              ? "text-slate-500 group-hover:text-slate-700"
              : "text-slate-500",
        )}
      >
        <span className="flex items-start gap-1.5 min-w-0">
          {Icon && (
            <span
              className={cn(
                "inline-flex items-center justify-center w-5 h-5 rounded-md transition-colors duration-200 shrink-0",
                active
                  ? "bg-orange-100/80 text-[#b94700]"
                  : interactive
                    ? "bg-slate-100 text-slate-500 group-hover:bg-orange-50 group-hover:text-[#b94700]"
                    : "bg-slate-100 text-slate-500",
              )}
              aria-hidden="true"
            >
              <Icon className="w-3.5 h-3.5" />
            </span>
          )}
          <span className="leading-snug break-words min-w-0 tabular-nums">
            {loading ? "\u00a0" : (sub ?? "\u00a0")}
          </span>
        </span>
        {!loading && meta && (
          <span
            className={cn(
              "shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-semibold tabular-nums transition-colors duration-200",
              active
                ? "bg-orange-100/80 text-[#8f3800]"
                : "bg-slate-100 text-slate-600",
            )}
          >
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
  label = "Key metrics",
  contained = false,
  className,
}: {
  children: React.ReactNode;
  label?: string;
  contained?: boolean;
  className?: string;
}) {
  const items = React.Children.toArray(children).filter(Boolean);

  return (
    <section
      aria-label={label}
      className={cn(
        contained
          ? "grid grid-cols-2 divide-x divide-y divide-slate-200 rounded-[2px] border border-slate-300 bg-white overflow-hidden xl:grid-cols-4 xl:divide-x-0 xl:divide-y-0"
          : "grid grid-cols-2 gap-2.5 sm:gap-3.5 xl:grid-cols-4 xl:gap-0 xl:border-y xl:border-slate-300",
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
        return React.cloneElement(child, { position, contained });
      })}
    </section>
  );
}
