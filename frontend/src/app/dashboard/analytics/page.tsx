"use client";

import { useDashboardUser } from "@/components/layout/DashboardShell";
import { can } from "@/lib/access";
import React, { useMemo, useState } from "react";
import Link from "next/link";
import Decimal from "decimal.js";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  IndianRupee,
  Layers,
  LayoutGrid,
  List,
  Receipt,
  Search,
  TrendingUp,
} from "lucide-react";
import {
  useResource,
  Retry,
} from "@/components/dashboard/queries";
import { AnalyticsContentSkeleton } from "@/components/ui/Skeleton";
import { useClientPagination } from "@/components/dashboard/PagedList";
import {
  DonutChart,
  formatCompactINR,
  GroupedBarChart,
  SpendFunnelChart,
  UtilizationBarList,
  VerticalColumnChart,
} from "@/components/analytics/EnterpriseCharts";
import { KpiCard, KpiGrid } from "@/components/ui/KpiCard";
import {
  RecordDetailsModal,
  RecordIdButton,
  ViewEyeButton,
} from "@/components/ui/RecordDetailsModal";
import { formatINR } from "@/lib/utils";
import { apiFetch } from "@/lib/api";

async function downloadServerCsv(path: string, filename: string) {
  const res = await apiFetch(path, { cache: "no-store" });
  if (!res.ok) return;
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
import { useAppLocale } from "@/i18n/LocaleProvider";

type Row = {
  projectId?: string;
  providerId?: string;
  monthlyEstimate?: string | null;
  code: string;
  project: string;
  department: string;
  provider: string;
  committed: string;
  used: string;
  billed: string;
  paid: string;
  pending: number;
  idle: number;
};

type RiskFilter = "ALL" | "HIGH_UTIL" | "PENDING" | "IDLE";
type SortKey = "committed" | "pct" | "billed" | "pending" | "idle" | "monthly";

const PROVIDER_PALETTE = [
  "#0f295c",
  "#b94700",
  "#059669",
  "#d97706",
  "#4f46e5",
  "#0891b2",
  "#be123c",
  "#64748b",
];

function exportCsv(rows: Row[]) {
  const columns = [
    "department",
    "project",
    "code",
    "provider",
    "committed",
    "used",
    "billed",
    "paid",
    "pending",
    "idle",
    "monthlyEstimate",
  ] as const;
  const escapeCell = (value: unknown) => {
    const raw = String(value ?? "").replace(/[\r\n\t]/g, " ");
    const text = /^\s*[=+@-]/.test(raw) ? "'" + raw : raw;
    return '"' + text.replaceAll('"', '""') + '"';
  };
  const csv = [
    columns.join(","),
    ...rows.map((row) => columns.map((col) => escapeCell(row[col])).join(",")),
  ].join("\r\n");
  const url = URL.createObjectURL(
    new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "mahait-cloud-analytics.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function Analytics() {
  const { user } = useDashboardUser();
  const query = useResource<{ rows: Row[] }>(can(user, "reports:read") ? "/api/analytics" : null);
  const mr = useAppLocale().locale === "mr";

  const [search, setSearch] = useState("");
  const [deptFilter, setDeptFilter] = useState("ALL");
  const [providerFilter, setProviderFilter] = useState("ALL");
  const [riskFilter, setRiskFilter] = useState<RiskFilter>("ALL");
  const [sortBy, setSortBy] = useState<SortKey>("committed");
  const [viewMode, setViewMode] = useState<"table" | "cards">("table");
  const [selectedRow, setSelectedRow] = useState<Row | null>(null);

  const allRows = useMemo(() => query.data?.rows ?? [], [query.data]);

  const departments = useMemo(
    () => Array.from(new Set(allRows.map((r) => r.department))).sort(),
    [allRows],
  );
  const providers = useMemo(
    () => Array.from(new Set(allRows.map((r) => r.provider))).sort(),
    [allRows],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = allRows.filter((r) => {
      if (deptFilter !== "ALL" && r.department !== deptFilter) return false;
      if (providerFilter !== "ALL" && r.provider !== providerFilter) return false;
      const pct =
        Number(r.committed) > 0
          ? (Number(r.billed) / Number(r.committed)) * 100
          : 0;
      if (riskFilter === "HIGH_UTIL" && pct < 80) return false;
      if (riskFilter === "PENDING" && r.pending <= 0) return false;
      if (riskFilter === "IDLE" && r.idle <= 0) return false;
      if (!q) return true;
      return [r.department, r.provider, r.project, r.code]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });

    return [...list].sort((a, b) => {
      if (sortBy === "committed") return Number(b.committed) - Number(a.committed);
      if (sortBy === "billed") return Number(b.billed) - Number(a.billed);
      if (sortBy === "pending") return b.pending - a.pending;
      if (sortBy === "idle") return b.idle - a.idle;
      if (sortBy === "monthly")
        return Number(b.monthlyEstimate || 0) - Number(a.monthlyEstimate || 0);
      const pctA =
        Number(a.committed) > 0 ? Number(a.billed) / Number(a.committed) : 0;
      const pctB =
        Number(b.committed) > 0 ? Number(b.billed) / Number(b.committed) : 0;
      return pctB - pctA;
    });
  }, [allRows, search, deptFilter, providerFilter, riskFilter, sortBy]);

  const totals = useMemo(() => {
    let committed = new Decimal(0);
    let used = new Decimal(0);
    let billed = new Decimal(0);
    let paid = new Decimal(0);
    let monthlyTotal = new Decimal(0);
    let monthlyCount = 0;
    let pending = 0;
    let idle = 0;
    let highUtilCount = 0;

    for (const r of filtered) {
      committed = committed.plus(r.committed || 0);
      used = used.plus(r.used || 0);
      billed = billed.plus(r.billed || 0);
      paid = paid.plus(r.paid || 0);
      pending += r.pending || 0;
      idle += r.idle || 0;
      if (r.monthlyEstimate != null) {
        monthlyTotal = monthlyTotal.plus(r.monthlyEstimate);
        monthlyCount += 1;
      }
      const c = Number(r.committed);
      if (c > 0 && (Number(r.billed) / c) * 100 >= 80) highUtilCount += 1;
    }

    const cNum = committed.toNumber();
    const bNum = billed.toNumber();
    const uNum = used.toNumber();
    const pNum = paid.toNumber();
    return {
      committed: cNum,
      used: uNum,
      billed: bNum,
      paid: pNum,
      monthlyTotal: monthlyTotal.toNumber(),
      monthlyCount,
      pending,
      idle,
      highUtilCount,
      remainingCommitted: Math.max(0, cNum - bNum),
      usageRatio: cNum > 0 ? (uNum / cNum) * 100 : 0,
      billedRatio: cNum > 0 ? (bNum / cNum) * 100 : 0,
      disbursedRatio: bNum > 0 ? (pNum / bNum) * 100 : 0,
    };
  }, [filtered]);

  // Department grouped bar data
  const deptData = useMemo(() => {
    const map = new Map<
      string,
      { committed: number; billed: number; paid: number; count: number }
    >();
    for (const r of filtered) {
      const cur = map.get(r.department) ?? {
        committed: 0,
        billed: 0,
        paid: 0,
        count: 0,
      };
      cur.committed += Number(r.committed || 0);
      cur.billed += Number(r.billed || 0);
      cur.paid += Number(r.paid || 0);
      cur.count += 1;
      map.set(r.department, cur);
    }
    return [...map.entries()]
      .sort((a, b) => b[1].committed - a[1].committed)
      .slice(0, 10)
      .map(([name, v]) => ({
        key: name,
        label: name,
        sublabel: `${v.count} ${v.count === 1 ? "project" : "projects"}`,
        committed: v.committed,
        billed: v.billed,
        paid: v.paid,
      }));
  }, [filtered]);

  // Provider donut data
  const providerData = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of filtered) {
      map.set(r.provider, (map.get(r.provider) ?? 0) + Number(r.committed || 0));
    }
    return [...map.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([name, value], idx) => ({
        key: name,
        label: name,
        value,
        color: PROVIDER_PALETTE[idx % PROVIDER_PALETTE.length],
      }));
  }, [filtered]);

  // Top projects by utilization %
  const utilizationRows = useMemo(() => {
    return [...filtered]
      .map((r) => {
        const committed = Number(r.committed || 0);
        const billed = Number(r.billed || 0);
        const pct = committed > 0 ? Math.round((billed / committed) * 100) : 0;
        return {
          key: `${r.projectId ?? r.code}-${r.providerId ?? r.provider}`,
          label: `${r.project} (${r.code})`,
          sublabel: `${r.department} · ${r.provider}`,
          billed,
          committed,
          pct,
        };
      })
      .sort((a, b) => b.pct - a.pct)
      .slice(0, 8);
  }, [filtered]);

  // Monthly run-rate estimate columns
  const runRateColumns = useMemo(() => {
    return [...filtered]
      .filter((r) => r.monthlyEstimate != null && Number(r.monthlyEstimate) > 0)
      .sort((a, b) => Number(b.monthlyEstimate) - Number(a.monthlyEstimate))
      .slice(0, 7)
      .map((r, i) => ({
        key: `${r.code}-${i}`,
        label: r.code,
        subtitle: r.provider,
        value: Number(r.monthlyEstimate),
        color: i === 0 ? "#b94700" : i < 3 ? "#0f295c" : "#334155",
      }));
  }, [filtered]);

  const pager = useClientPagination(
    filtered,
    `${search}|${deptFilter}|${providerFilter}|${riskFilter}|${sortBy}|${viewMode}`,
    viewMode === "cards" ? 12 : 20,
  );

  const hasActiveFilters =
    search.trim() !== "" ||
    deptFilter !== "ALL" ||
    providerFilter !== "ALL" ||
    riskFilter !== "ALL";

  const clearFilters = () => {
    setSearch("");
    setDeptFilter("ALL");
    setProviderFilter("ALL");
    setRiskFilter("ALL");
  };

  return (
    <div className="space-y-6">
      {/* Executive Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#b94700] mb-1">
            <BarChart3 className="w-3.5 h-3.5" />
            {mr ? "क्लाउड खर्च विश्लेषण" : "Cloud Spend & Governance Analytics"}
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#190e09]">
            {mr ? "प्रकल्प खर्च आणि अंतर्दृष्टी" : "Project Spending & Insights"}
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            {mr
              ? "विभाग, प्रकल्प आणि CSP नुसार करार मूल्य, वापर, चलन आणि वितरणाचे विश्लेषण."
              : "Track committed budgets, usage burn, invoicing velocity, CSP share, and risk alerts across work orders."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/dashboard/audit"
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:border-[#b94700] hover:text-[#b94700] transition-colors"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            {mr ? "अहवाल पहा" : "Open Reports"}
            <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
          <button
            type="button"
            disabled={!filtered.length}
            onClick={() => exportCsv(filtered)}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#b94700] hover:bg-[#8f3800] px-4 py-2 text-xs font-semibold text-white disabled:opacity-40 cursor-pointer shadow-xs transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            {mr ? "CSV डाउनलोड" : "Export Filtered CSV"}
          </button>
          <button
            type="button"
            onClick={() => void downloadServerCsv("/api/reports/tds-register/export", "mahait-tds-register.csv")}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            {mr ? "TDS नोंदवही" : "TDS Register"}
          </button>
          <button
            type="button"
            onClick={() => void downloadServerCsv("/api/reports/spend-summary/export", "mahait-cloud-spend-summary.csv")}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            {mr ? "खर्च अहवाल" : "Spend Summary"}
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            aria-label={mr ? "खर्च शोधा" : "Filter spending"}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              mr
                ? "विभाग, प्रकल्प किंवा पुरवठादार शोधा..."
                : "Search department, project, code or CSP..."
            }
            className="w-full h-9 pl-9 pr-3 rounded-xl border border-slate-200 bg-slate-50/60 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#b94700] focus:bg-white"
          />
        </div>
        <select
          value={deptFilter}
          onChange={(e) => setDeptFilter(e.target.value)}
          className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700"
        >
          <option value="ALL">{mr ? "सर्व विभाग" : "All Departments"}</option>
          {departments.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
        <select
          value={providerFilter}
          onChange={(e) => setProviderFilter(e.target.value)}
          className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700"
        >
          <option value="ALL">{mr ? "सर्व पुरवठादार" : "All CSPs"}</option>
          {providers.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
        <select
          value={riskFilter}
          onChange={(e) => setRiskFilter(e.target.value as RiskFilter)}
          className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700"
        >
          <option value="ALL">{mr ? "सर्व प्रकल्प" : "All Health States"}</option>
          <option value="HIGH_UTIL">{mr ? "≥80% वापर" : "≥80% Billed (Watch)"}</option>
          <option value="PENDING">{mr ? "प्रलंबित चलने" : "Has Unsettled Invoices"}</option>
          <option value="IDLE">{mr ? "शून्य वापर अहवाल" : "Has Zero-Use Reports"}</option>
        </select>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={clearFilters}
            className="h-9 px-3 rounded-xl border border-orange-200 bg-orange-50 text-xs font-semibold text-[#b94700] hover:bg-orange-100 cursor-pointer"
          >
            {mr ? "फिल्टर काढा" : "Reset"}
          </button>
        )}
      </div>

      {/* Error / Loading */}
      {query.isError ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center">
          <Retry retry={() => void query.refetch()} />
        </div>
      ) : query.isPending ? (
        <AnalyticsContentSkeleton />
      ) : (
        <>
          {/* KPI Summary Strip */}
          <KpiGrid label={mr ? "मुख्य निर्देशांक" : "Analytics metrics"}>
            <KpiCard
              label={mr ? "करार मूल्य (GST सह)" : "Committed incl. GST"}
              value={formatCompactINR(totals.committed)}
              sub={formatINR(totals.committed)}
              meta={`${filtered.length} ${filtered.length === 1 ? "order" : "orders"}`}
              dot="bg-[#190e09]"
              icon={Layers}
            />
            <KpiCard
              label={mr ? "वापर (करापूर्वी)" : "Usage Before Tax"}
              value={formatCompactINR(totals.used)}
              sub={formatINR(totals.used)}
              meta={`${totals.usageRatio.toFixed(1)}%`}
              dot="bg-indigo-600"
              icon={Activity}
            />
            <KpiCard
              label={mr ? "एकूण चलन (GST सह)" : "Billed incl. GST"}
              value={formatCompactINR(totals.billed)}
              sub={formatINR(totals.billed)}
              meta={`${totals.billedRatio.toFixed(1)}%`}
              dot="bg-amber-500"
              icon={Receipt}
            />
            <KpiCard
              label={mr ? "निव्वळ वितरण" : "Net Disbursed"}
              value={formatCompactINR(totals.paid)}
              sub={formatINR(totals.paid)}
              meta={`${totals.disbursedRatio.toFixed(1)}%`}
              dot="bg-[#b94700]"
              icon={IndianRupee}
            />
          </KpiGrid>

          {/* Governance Risk & Quick Insights Strip */}
          <div className="grid sm:grid-cols-3 gap-3">
            <button
              type="button"
              onClick={() =>
                setRiskFilter(riskFilter === "HIGH_UTIL" ? "ALL" : "HIGH_UTIL")
              }
              className={`rounded-xl border p-3.5 text-left transition-all cursor-pointer flex items-center gap-3 ${
                riskFilter === "HIGH_UTIL"
                  ? "border-[#b94700] bg-orange-50 ring-1 ring-[#b94700]"
                  : "border-amber-200 bg-amber-50/60 hover:bg-amber-50"
              }`}
            >
              <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-900">
                  {totals.highUtilCount}{" "}
                  {mr ? "प्रकल्प ≥80% वापर" : "Orders ≥80% Invoiced"}
                </div>
                <div className="text-[11px] text-slate-600">
                  {mr ? "बजेट वाढीची तपासणी करा" : "Monitor for budget exhaustion"}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() =>
                setRiskFilter(riskFilter === "PENDING" ? "ALL" : "PENDING")
              }
              className={`rounded-xl border p-3.5 text-left transition-all cursor-pointer flex items-center gap-3 ${
                riskFilter === "PENDING"
                  ? "border-[#b94700] bg-orange-50 ring-1 ring-[#b94700]"
                  : "border-sky-200 bg-sky-50/60 hover:bg-sky-50"
              }`}
            >
              <Receipt className="w-5 h-5 text-sky-700 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-900">
                  {totals.pending}{" "}
                  {mr ? "प्रलंबित चलने" : "Unsettled Invoices"}
                </div>
                <div className="text-[11px] text-slate-600">
                  {mr ? "Leg 1 / Leg 2 प्रलंबित" : "Awaiting remittance or UTR"}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() =>
                setRiskFilter(riskFilter === "IDLE" ? "ALL" : "IDLE")
              }
              className={`rounded-xl border p-3.5 text-left transition-all cursor-pointer flex items-center gap-3 ${
                riskFilter === "IDLE"
                  ? "border-[#b94700] bg-orange-50 ring-1 ring-[#b94700]"
                  : totals.idle > 0
                    ? "border-rose-200 bg-rose-50/60 hover:bg-rose-50"
                    : "border-emerald-200 bg-emerald-50/60 hover:bg-emerald-50"
              }`}
            >
              {totals.idle > 0 ? (
                <TrendingUp className="w-5 h-5 text-rose-700 shrink-0" />
              ) : (
                <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
              )}
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-900">
                  {totals.idle}{" "}
                  {mr ? "शून्य वापर अहवाल" : "Zero-Use Reports"}
                </div>
                <div className="text-[11px] text-slate-600">
                  {totals.idle > 0
                    ? mr
                      ? "संभाव्य निष्क्रिय संसाधने"
                      : "Potential idle cloud capacity"
                    : mr
                      ? "सर्व अहवाल सक्रिय आहेत"
                      : "No idle usage anomalies"}
                </div>
              </div>
            </button>
          </div>

          {/* Primary Charts Grid: Spend Funnel + CSP Share Donut */}
          <div className="grid lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
              <div>
                <h2 className="text-sm font-bold text-[#190e09]">
                  {mr ? "खर्च जीवनचक्र फनेल" : "Portfolio Spend Lifecycle Funnel"}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {mr
                    ? "एकूण करार मूल्यापासून ते प्रत्यक्ष वितरणापर्यंतचा प्रवास."
                    : "How committed work order value converts into usage, invoices, and net payouts."}
                </p>
              </div>
              <SpendFunnelChart
                stages={[
                  {
                    label: mr ? "करार मूल्य" : "Committed incl. GST",
                    value: totals.committed,
                    color: "#0f295c",
                    hint: "Sanctioned work orders",
                  },
                  {
                    label: mr ? "वापर (करापूर्वी)" : "Reported Usage",
                    value: totals.used,
                    color: "#2563eb",
                    hint: "Before tax meter total",
                  },
                  {
                    label: mr ? "एकूण चलन" : "Billed incl. GST",
                    value: totals.billed,
                    color: "#b94700",
                    hint: "Submitted CSP invoices",
                  },
                  {
                    label: mr ? "निव्वळ वितरण" : "Net Disbursed",
                    value: totals.paid,
                    color: "#059669",
                    hint: "Leg 2 settled to CSP",
                  },
                ]}
              />
              <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                <span>
                  {mr ? "शिल्लक करार क्षमता:" : "Remaining unbilled headroom:"}
                </span>
                <span className="font-mono font-bold text-[#0f295c]">
                  {formatINR(totals.remainingCommitted)}
                </span>
              </div>
            </div>

            <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
              <div>
                <h2 className="text-sm font-bold text-[#190e09]">
                  {mr ? "CSP नुसार वाटणी" : "Committed Spend by Cloud Provider"}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {mr
                    ? "फिल्टर करण्यासाठी CSP वर क्लिक करा."
                    : "Click any slice or legend item to cross-filter the dashboard."}
                </p>
              </div>
              <DonutChart
                data={providerData}
                centerLabel={mr ? "एकूण करार" : "Total Committed"}
                centerValue={formatCompactINR(totals.committed)}
                selectedKey={providerFilter}
                onSelect={(key) =>
                  setProviderFilter(providerFilter === key ? "ALL" : key)
                }
                emptyText={mr ? "डेटा उपलब्ध नाही" : "No provider spend data"}
              />
            </div>
          </div>

          {/* Secondary Charts Grid: Department Comparison + Utilization Threshold */}
          <div className="grid lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
              <div>
                <h2 className="text-sm font-bold text-[#190e09]">
                  {mr ? "विभागानुसार खर्च तुलना" : "Department Spend Comparison"}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {mr
                    ? "फिल्टर करण्यासाठी विभागावर क्लिक करा."
                    : "Committed vs. billed vs. disbursed across top departments. Click to filter."}
                </p>
              </div>
              <GroupedBarChart
                rows={deptData}
                selectedKey={deptFilter}
                onSelect={(key) =>
                  setDeptFilter(deptFilter === key ? "ALL" : key)
                }
                labels={{
                  committed: mr ? "करार" : "Committed",
                  billed: mr ? "चलन" : "Billed",
                  paid: mr ? "वितरण" : "Disbursed",
                }}
                emptyText={mr ? "विभाग डेटा नाही" : "No matching departments"}
              />
            </div>

            <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
              <div>
                <h2 className="text-sm font-bold text-[#190e09]">
                  {mr ? "शीर्ष प्रकल्प वापर %" : "Top Projects by Invoiced %"}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {mr
                    ? "उभी रेषा 80% बजेट मर्यादा दर्शवते."
                    : "Dashed marker indicates the 80% governance alert threshold."}
                </p>
              </div>
              <UtilizationBarList
                rows={utilizationRows}
                emptyText={mr ? "प्रकल्प उपलब्ध नाहीत" : "No matching projects"}
              />
            </div>
          </div>

          {/* Monthly Run-Rate Estimate Chart */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-[#190e09]">
                  {mr
                    ? "अंदाजित मासिक खर्च (३ महिन्यांची सरासरी)"
                    : "Estimated Monthly Run-Rate (3-Month Average, Before Tax)"}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {mr
                    ? "मागील ३ पूर्ण कॅलेंडर महिन्यांच्या वापर अहवालावरून."
                    : "Derived from the previous three complete calendar months of usage reports."}
                </p>
              </div>
              {totals.monthlyCount > 0 && (
                <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2 text-right">
                  <div className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                    {mr ? "एकूण मासिक अंदाज" : "Combined Monthly Run-Rate"}
                  </div>
                  <div className="text-base font-bold font-mono text-[#b94700]">
                    {formatINR(totals.monthlyTotal)}
                  </div>
                </div>
              )}
            </div>
            <VerticalColumnChart
              data={runRateColumns}
              formatValue={(v) => formatCompactINR(v)}
              emptyText={
                mr
                  ? "मासिक अंदाजासाठी किमान ३ पूर्ण महिन्यांचे वापर अहवाल आवश्यक आहेत."
                  : "Needs 3 complete calendar months of usage reports per work order to display run-rate bars."
              }
            />
          </div>

          {/* Detailed Portfolio Breakdown */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-[#190e09]">
                  {mr ? "प्रकल्प तपशील" : "Work Order & Project Breakdown"}
                </h2>
                <p className="text-xs text-slate-500">
                  {filtered.length}{" "}
                  {mr ? "नोंदी आढळल्या" : "matching project-provider rows"}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortKey)}
                  className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700"
                >
                  <option value="committed">Sort: Committed</option>
                  <option value="billed">Sort: Billed</option>
                  <option value="pct">Sort: Invoiced %</option>
                  <option value="monthly">Sort: Monthly Estimate</option>
                  <option value="pending">Sort: Unsettled</option>
                  <option value="idle">Sort: Zero-Use</option>
                </select>
                <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5">
                  <button
                    type="button"
                    onClick={() => setViewMode("table")}
                    className={`p-1.5 rounded-lg cursor-pointer ${
                      viewMode === "table"
                        ? "bg-white text-[#b94700] shadow-xs"
                        : "text-slate-500"
                    }`}
                    title="Table View"
                    aria-label="Table View"
                  >
                    <List className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("cards")}
                    className={`p-1.5 rounded-lg cursor-pointer ${
                      viewMode === "cards"
                        ? "bg-white text-[#b94700] shadow-xs"
                        : "text-slate-500"
                    }`}
                    title="Card View"
                    aria-label="Card View"
                  >
                    <LayoutGrid className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {!filtered.length ? (
              <div className="py-10 text-center text-sm text-slate-500">
                {mr ? "कार्यादेश उपलब्ध नाहीत" : "No matching work orders"}
              </div>
            ) : viewMode === "table" ? (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-xs">
                  <thead className="bg-slate-50 text-[11px] font-semibold uppercase text-slate-600 whitespace-nowrap">
                    <tr>
                      <th className="px-3 py-2.5 text-center w-14">Sr. No.</th>
                      <th className="px-3 py-2.5 text-left">Project ID</th>
                      <th className="px-3 py-2.5 text-left">Project</th>
                      <th className="px-3 py-2.5 text-left">Dept / CSP</th>
                      <th className="px-3 py-2.5 text-right">Committed</th>
                      <th className="px-3 py-2.5 text-right">Billed</th>
                      <th className="px-3 py-2.5 text-right">Disbursed</th>
                      <th className="px-3 py-2.5 text-right">Est. / mo</th>
                      <th className="px-3 py-2.5 text-left min-w-[140px]">Invoiced</th>
                      <th className="px-3 py-2.5 text-center">Risk</th>
                      <th className="px-3 py-2.5 text-center w-14">View</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {pager.items.map((r, idx) => {
                      const pct =
                        Number(r.committed) > 0
                          ? Math.round(
                              (100 * Number(r.billed)) / Number(r.committed),
                            )
                          : 0;
                      const serialNo = (pager.page - 1) * 20 + idx + 1;
                      return (
                        <tr
                          key={JSON.stringify([
                            r.projectId ?? r.code,
                            r.providerId ?? r.provider,
                            r.department,
                          ])}
                          className="hover:bg-slate-50/80"
                        >
                          <td className="px-3 py-3 text-center font-mono font-semibold text-slate-500 tabular-nums">
                            {serialNo}
                          </td>
                          <td className="px-3 py-3">
                            <RecordIdButton
                              idLabel={r.code}
                              onClick={() => setSelectedRow(r)}
                            />
                          </td>
                          <td className="px-3 py-3">
                            <div className="font-semibold text-slate-900">
                              {r.project}
                            </div>
                          </td>
                          <td className="px-3 py-3">
                            <div className="text-slate-700 font-medium">
                              {r.department}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {r.provider}
                            </div>
                          </td>
                          <td className="px-3 py-3 text-right font-mono font-semibold text-slate-900 whitespace-nowrap tabular-nums">
                            {formatINR(r.committed)}
                          </td>
                          <td className="px-3 py-3 text-right font-mono text-[#b94700] font-semibold whitespace-nowrap tabular-nums">
                            {formatINR(r.billed)}
                          </td>
                          <td className="px-3 py-3 text-right font-mono text-emerald-700 font-semibold whitespace-nowrap tabular-nums">
                            {formatINR(r.paid)}
                          </td>
                          <td className="px-3 py-3 text-right font-mono text-slate-700 whitespace-nowrap tabular-nums">
                            {r.monthlyEstimate != null
                              ? formatINR(r.monthlyEstimate)
                              : "—"}
                          </td>
                          <td className="px-3 py-3">
                            <div className="flex items-center gap-2">
                              <div className="flex-1 h-2 rounded-full bg-slate-100 overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${
                                    pct >= 80
                                      ? "bg-[#b94700]"
                                      : pct >= 55
                                        ? "bg-amber-500"
                                        : "bg-emerald-600"
                                  }`}
                                  style={{ width: `${Math.min(100, pct)}%` }}
                                />
                              </div>
                              <span className="font-mono font-bold text-[11px] text-slate-700 w-9 text-right">
                                {pct}%
                              </span>
                            </div>
                          </td>
                          <td className="px-3 py-3 text-center whitespace-nowrap">
                            <div className="flex items-center justify-center gap-1">
                              {r.pending > 0 && (
                                <span className="px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-200 text-[10px] font-bold">
                                  {r.pending} open
                                </span>
                              )}
                              {r.idle > 0 && (
                                <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-bold">
                                  {r.idle} idle
                                </span>
                              )}
                              {r.pending === 0 && r.idle === 0 && (
                                <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                                  OK
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-3 py-3 text-center">
                            <ViewEyeButton
                              onClick={() => setSelectedRow(r)}
                              label={`View analytics for ${r.project}`}
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
                {pager.items.map((r) => {
                  const pct =
                    Number(r.committed) > 0
                      ? Math.round(
                          (100 * Number(r.billed)) / Number(r.committed),
                        )
                      : 0;
                  return (
                    <article
                      key={JSON.stringify([
                        r.projectId ?? r.code,
                        r.providerId ?? r.provider,
                        r.department,
                      ])}
                      className="rounded-xl border border-slate-200 p-4 space-y-3 hover:border-[#b94700]/50 transition-colors"
                    >
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">
                          {r.project} · {r.code}
                        </h3>
                        <p className="text-xs text-slate-500">
                          {r.department} / {r.provider}
                        </p>
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div>
                          <span className="text-slate-400">Committed</span>
                          <strong className="block font-mono">
                            {formatINR(r.committed)}
                          </strong>
                        </div>
                        <div>
                          <span className="text-slate-400">Billed</span>
                          <strong className="block font-mono text-[#b94700]">
                            {formatINR(r.billed)}
                          </strong>
                        </div>
                        <div>
                          <span className="text-slate-400">Disbursed</span>
                          <strong className="block font-mono text-emerald-700">
                            {formatINR(r.paid)}
                          </strong>
                        </div>
                        <div>
                          <span className="text-slate-400">Est. / mo</span>
                          <strong className="block font-mono">
                            {r.monthlyEstimate != null
                              ? formatINR(r.monthlyEstimate)
                              : "—"}
                          </strong>
                        </div>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            pct >= 80
                              ? "bg-[#b94700]"
                              : pct >= 55
                                ? "bg-amber-500"
                                : "bg-emerald-600"
                          }`}
                          style={{ width: `${Math.min(100, pct)}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-slate-600">
                        <span className={pct >= 80 ? "text-[#b94700] font-semibold" : ""}>
                          {pct}% invoiced
                        </span>
                        <span>
                          {r.pending} open · {r.idle} idle
                        </span>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
            {pager.controls}
          </div>
        </>
      )}

      <RecordDetailsModal
        open={!!selectedRow}
        onClose={() => setSelectedRow(null)}
        icon={BarChart3}
        title={selectedRow?.project ?? "Project Analytics"}
        subtitle={
          selectedRow
            ? `Project ID: ${selectedRow.code} · ${selectedRow.department}`
            : undefined
        }
        sections={
          selectedRow
            ? [
                {
                  title: "Financial & Utilization Summary",
                  icon: IndianRupee,
                  fields: [
                    { label: "Project ID / Code", value: selectedRow.code, mono: true },
                    { label: "Project Name", value: selectedRow.project },
                    { label: "Department", value: selectedRow.department },
                    { label: "Cloud Service Provider", value: selectedRow.provider },
                    { label: "Committed Value", value: formatINR(selectedRow.committed), mono: true },
                    { label: "Usage Reported", value: formatINR(selectedRow.used), mono: true },
                    { label: "Billed Amount", value: formatINR(selectedRow.billed), mono: true },
                    { label: "Disbursed Amount", value: formatINR(selectedRow.paid), mono: true },
                    {
                      label: "Monthly Estimate",
                      value:
                        selectedRow.monthlyEstimate != null
                          ? formatINR(selectedRow.monthlyEstimate)
                          : "—",
                      mono: true,
                    },
                    {
                      label: "Invoice Utilization",
                      value: `${
                        Number(selectedRow.committed) > 0
                          ? Math.round(
                              (100 * Number(selectedRow.billed)) /
                                Number(selectedRow.committed),
                            )
                          : 0
                      }%`,
                      mono: true,
                    },
                    { label: "Open / Unsettled Invoices", value: String(selectedRow.pending), mono: true },
                    { label: "Zero-Use Reports", value: String(selectedRow.idle), mono: true },
                  ],
                },
              ]
            : []
        }
      />
    </div>
  );
}
