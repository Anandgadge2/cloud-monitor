"use client";

import React, { useState } from "react";
import { formatINR } from "@/lib/utils";

export function formatCompactINR(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? "-" : "";
  if (abs >= 1e7) return `${sign}₹${(abs / 1e7).toFixed(abs >= 1e8 ? 1 : 2)}Cr`;
  if (abs >= 1e5) return `${sign}₹${(abs / 1e5).toFixed(abs >= 1e6 ? 1 : 2)}L`;
  if (abs >= 1e3) return `${sign}₹${(abs / 1e3).toFixed(1)}K`;
  return `${sign}₹${abs.toFixed(0)}`;
}

export interface DonutDatum {
  key: string;
  label: string;
  value: number;
  color: string;
}

export function DonutChart({
  data,
  centerLabel,
  centerValue,
  onSelect,
  selectedKey,
  emptyText = "No data available",
}: {
  data: DonutDatum[];
  centerLabel: string;
  centerValue: string;
  onSelect?: (key: string) => void;
  selectedKey?: string;
  emptyText?: string;
}) {
  const [hovered, setHovered] = useState<string | null>(null);
  const total = data.reduce((sum, d) => sum + Math.max(0, d.value), 0);

  if (!data.length || total <= 0) {
    return (
      <div className="flex items-center justify-center h-48 text-xs text-slate-400">
        {emptyText}
      </div>
    );
  }

  const size = 180;
  const stroke = 26;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  const activeKey = hovered ?? (selectedKey && selectedKey !== "ALL" ? selectedKey : null);
  const activeItem = activeKey ? data.find((d) => d.key === activeKey) : null;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg viewBox={`0 0 ${size} ${size}`} className="w-full h-full -rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="#f1f5f9"
            strokeWidth={stroke}
          />
          {data.map((d) => {
            const val = Math.max(0, d.value);
            const pct = val / total;
            const dash = pct * circumference;
            const currentOffset = offset;
            offset += dash;
            const isHighlighted = activeKey === d.key;
            const isDimmed = activeKey !== null && !isHighlighted;
            return (
              <circle
                key={d.key}
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                stroke={d.color}
                strokeWidth={isHighlighted ? stroke + 4 : stroke}
                strokeDasharray={`${Math.max(dash - 1.5, 0)} ${circumference}`}
                strokeDashoffset={-currentOffset}
                strokeLinecap="butt"
                opacity={isDimmed ? 0.35 : 1}
                className={onSelect ? "cursor-pointer transition-all duration-200" : "transition-all duration-200"}
                onMouseEnter={() => setHovered(d.key)}
                onMouseLeave={() => setHovered(null)}
                onClick={() => onSelect?.(d.key)}
              />
            );
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-5 pointer-events-none">
          <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 truncate max-w-full">
            {activeItem ? activeItem.label : centerLabel}
          </span>
          <span className="text-base font-bold text-[#190e09] leading-tight mt-0.5">
            {activeItem ? formatCompactINR(activeItem.value) : centerValue}
          </span>
          {activeItem && (
            <span className="text-[10px] font-semibold text-[#b94700] mt-0.5">
              {((activeItem.value / total) * 100).toFixed(1)}%
            </span>
          )}
        </div>
      </div>

      <div className="flex-1 min-w-0 w-full space-y-1.5 max-h-56 overflow-y-auto pr-1">
        {data.map((d) => {
          const pct = total > 0 ? (d.value / total) * 100 : 0;
          const isSelected = selectedKey === d.key;
          return (
            <button
              key={d.key}
              type="button"
              onMouseEnter={() => setHovered(d.key)}
              onMouseLeave={() => setHovered(null)}
              onClick={() => onSelect?.(d.key)}
              className={`w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors ${
                onSelect ? "cursor-pointer" : "cursor-default"
              } ${isSelected ? "bg-orange-50 ring-1 ring-[#b94700]/40" : "hover:bg-slate-50"}`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: d.color }}
                />
                <span className="truncate font-medium text-slate-700">{d.label}</span>
              </span>
              <span className="flex items-center gap-2 shrink-0 font-mono">
                <span className="font-semibold text-slate-900">
                  {formatCompactINR(d.value)}
                </span>
                <span className="text-[11px] text-slate-500 w-10 text-right">
                  {pct.toFixed(0)}%
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export interface GroupedBarRow {
  key: string;
  label: string;
  sublabel?: string;
  committed: number;
  billed: number;
  paid: number;
}

export function GroupedBarChart({
  rows,
  onSelect,
  selectedKey,
  labels,
  emptyText = "No data available",
}: {
  rows: GroupedBarRow[];
  onSelect?: (key: string) => void;
  selectedKey?: string;
  labels: { committed: string; billed: string; paid: string };
  emptyText?: string;
}) {
  const [hovered, setHovered] = useState<string | null>(null);
  if (!rows.length) {
    return (
      <div className="flex items-center justify-center h-48 text-xs text-slate-400">
        {emptyText}
      </div>
    );
  }
  const maxVal = Math.max(
    1,
    ...rows.flatMap((r) => [r.committed, r.billed, r.paid]),
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-4 text-[11px] font-medium text-slate-600">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-[#0f295c]" />
          {labels.committed}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-[#b94700]" />
          {labels.billed}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-emerald-600" />
          {labels.paid}
        </span>
      </div>

      <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
        {rows.map((r) => {
          const isSelected = selectedKey === r.key;
          const isHovered = hovered === r.key;
          const cW = Math.max(r.committed > 0 ? 2 : 0, (r.committed / maxVal) * 100);
          const bW = Math.max(r.billed > 0 ? 2 : 0, (r.billed / maxVal) * 100);
          const pW = Math.max(r.paid > 0 ? 2 : 0, (r.paid / maxVal) * 100);
          return (
            <button
              key={r.key}
              type="button"
              onMouseEnter={() => setHovered(r.key)}
              onMouseLeave={() => setHovered(null)}
              onClick={() => onSelect?.(r.key)}
              className={`w-full text-left rounded-xl border p-2.5 transition-all ${
                onSelect ? "cursor-pointer" : "cursor-default"
              } ${
                isSelected
                  ? "border-[#b94700] bg-orange-50/50"
                  : "border-transparent hover:border-slate-200 hover:bg-slate-50/70"
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <span className="text-xs font-semibold text-slate-800 truncate">
                  {r.label}
                  {r.sublabel && (
                    <span className="text-slate-400 font-normal ml-1.5">
                      {r.sublabel}
                    </span>
                  )}
                </span>
                <span className="text-[11px] font-mono text-slate-600 shrink-0">
                  {isHovered
                    ? `${formatCompactINR(r.billed)} / ${formatCompactINR(r.committed)}`
                    : formatCompactINR(r.committed)}
                </span>
              </div>
              <div className="space-y-1">
                <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#0f295c] transition-all duration-300"
                    style={{ width: `${cW}%` }}
                    title={`${labels.committed}: ${formatINR(r.committed)}`}
                  />
                </div>
                <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#b94700] transition-all duration-300"
                    style={{ width: `${bW}%` }}
                    title={`${labels.billed}: ${formatINR(r.billed)}`}
                  />
                </div>
                <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-emerald-600 transition-all duration-300"
                    style={{ width: `${pW}%` }}
                    title={`${labels.paid}: ${formatINR(r.paid)}`}
                  />
                </div>
              </div>
              {isHovered && (
                <div className="mt-1.5 flex flex-wrap gap-3 text-[10px] font-mono text-slate-600">
                  <span>C: {formatINR(r.committed)}</span>
                  <span>B: {formatINR(r.billed)}</span>
                  <span>D: {formatINR(r.paid)}</span>
                </div>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export interface ColumnDatum {
  key: string;
  label: string;
  value: number;
  color: string;
  subtitle?: string;
}

export function VerticalColumnChart({
  data,
  formatValue = (v) => String(v),
  selectedKey,
  onSelect,
  emptyText = "No data available",
  height = 190,
}: {
  data: ColumnDatum[];
  formatValue?: (v: number) => string;
  selectedKey?: string;
  onSelect?: (key: string) => void;
  emptyText?: string;
  height?: number;
}) {
  const [hovered, setHovered] = useState<string | null>(null);
  if (!data.length) {
    return (
      <div className="flex items-center justify-center h-44 text-xs text-slate-400">
        {emptyText}
      </div>
    );
  }
  const maxVal = Math.max(1, ...data.map((d) => d.value));

  return (
    <div className="w-full">
      <div
        className="relative flex items-end justify-around gap-3 pt-6 pb-2 border-b border-slate-200"
        style={{ height }}
      >
        {/* Horizontal guide lines */}
        {[0.25, 0.5, 0.75, 1].map((g) => (
          <div
            key={g}
            className="absolute left-0 right-0 border-t border-dashed border-slate-100 pointer-events-none"
            style={{ bottom: `${g * 100}%` }}
          />
        ))}
        {data.map((d) => {
          const pct = Math.max(d.value > 0 ? 6 : 2, (d.value / maxVal) * 86);
          const isSelected = selectedKey === d.key;
          const isHovered = hovered === d.key;
          const isDimmed = selectedKey && selectedKey !== "ALL" && !isSelected;
          return (
            <button
              key={d.key}
              type="button"
              onMouseEnter={() => setHovered(d.key)}
              onMouseLeave={() => setHovered(null)}
              onClick={() => onSelect?.(d.key)}
              className={`relative z-10 flex-1 max-w-[84px] h-full flex flex-col items-center justify-end group ${
                onSelect ? "cursor-pointer" : "cursor-default"
              }`}
              title={`${d.label}: ${formatValue(d.value)}${d.subtitle ? ` (${d.subtitle})` : ""}`}
            >
              <span
                className={`text-[11px] font-bold font-mono mb-1 transition-colors ${
                  isHovered || isSelected ? "text-[#190e09]" : "text-slate-600"
                }`}
              >
                {formatValue(d.value)}
              </span>
              <div
                className={`w-full rounded-t-lg transition-all duration-300 ${
                  isSelected ? "ring-2 ring-offset-1 ring-[#b94700]" : ""
                }`}
                style={{
                  height: `${pct}%`,
                  backgroundColor: d.color,
                  opacity: isDimmed ? 0.35 : isHovered ? 0.92 : 0.85,
                }}
              />
            </button>
          );
        })}
      </div>
      <div className="flex items-start justify-around gap-3 mt-2">
        {data.map((d) => (
          <div
            key={d.key}
            className="flex-1 max-w-[84px] text-center leading-tight"
          >
            <div className="text-[11px] font-semibold text-slate-700 truncate">
              {d.label}
            </div>
            {d.subtitle && (
              <div className="text-[10px] text-slate-400 truncate mt-0.5">
                {d.subtitle}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export function SpendFunnelChart({
  stages,
}: {
  stages: Array<{ label: string; value: number; color: string; hint: string }>;
}) {
  const maxVal = Math.max(1, stages[0]?.value ?? 1);
  return (
    <div className="space-y-3">
      {stages.map((s) => {
        const pct = maxVal > 0 ? Math.min(100, (s.value / maxVal) * 100) : 0;
        const displayPct = maxVal > 0 ? ((s.value / maxVal) * 100).toFixed(1) : "0.0";
        return (
          <div key={s.label} className="space-y-1">
            <div className="flex items-center justify-between gap-2 text-xs">
              <div className="min-w-0">
                <span className="font-semibold text-slate-800">{s.label}</span>
                <span className="text-[11px] text-slate-400 ml-2 hidden sm:inline">
                  {s.hint}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0 font-mono">
                <span className="font-bold text-slate-900">
                  {formatINR(s.value)}
                </span>
                <span className="text-[11px] font-semibold text-slate-500 w-12 text-right">
                  {displayPct}%
                </span>
              </div>
            </div>
            <div className="h-3.5 rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${Math.max(s.value > 0 ? 2 : 0, pct)}%`,
                  backgroundColor: s.color,
                }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function UtilizationBarList({
  rows,
  emptyText = "No projects available",
}: {
  rows: Array<{
    key: string;
    label: string;
    sublabel: string;
    billed: number;
    committed: number;
    pct: number;
  }>;
  emptyText?: string;
}) {
  if (!rows.length) {
    return (
      <div className="flex items-center justify-center h-44 text-xs text-slate-400">
        {emptyText}
      </div>
    );
  }
  return (
    <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
      {rows.map((r) => {
        const clamped = Math.min(100, Math.max(0, r.pct));
        const barColor =
          r.pct >= 80
            ? "bg-[#b94700]"
            : r.pct >= 55
              ? "bg-amber-500"
              : "bg-emerald-600";
        const badgeColor =
          r.pct >= 80
            ? "bg-orange-50 text-[#b94700] border-orange-200"
            : r.pct >= 55
              ? "bg-amber-50 text-amber-800 border-amber-200"
              : "bg-emerald-50 text-emerald-700 border-emerald-200";
        return (
          <div key={r.key} className="space-y-1">
            <div className="flex items-center justify-between gap-2 text-xs">
              <div className="min-w-0">
                <span className="font-semibold text-slate-800 truncate block">
                  {r.label}
                </span>
                <span className="text-[11px] text-slate-400 truncate block">
                  {r.sublabel}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-[11px] font-mono text-slate-500 hidden sm:inline">
                  {formatCompactINR(r.billed)} / {formatCompactINR(r.committed)}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full border text-[10px] font-bold font-mono ${badgeColor}`}
                >
                  {r.pct}%
                </span>
              </div>
            </div>
            <div className="relative h-2.5 rounded-full bg-slate-100 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                style={{ width: `${clamped}%` }}
              />
              {/* 80% warning threshold */}
              <div
                className="absolute top-0 bottom-0 w-0.5 bg-slate-400/70"
                style={{ left: "80%" }}
                title="80% utilization threshold"
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
