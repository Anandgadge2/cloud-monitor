"use client";

import React, { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { motion } from "framer-motion";
import {
  BarChart3,
  CheckCircle2,
  Clock,
  IndianRupee,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { useDashboardUser } from "@/components/layout/DashboardShell";
import type { Role } from "@/types/portal";

const QUARTERS = ["ALL", "Q1 FY26", "Q2 FY26", "Q3 FY26", "Q4 FY26"] as const;

const DEPT_DATA = [
  { name: "Directorate of IT (DIT)", spendCr: 18.6, budgetCr: 22.0, csp: "ESDS eNlight" },
  { name: "MahaDBT Portal", spendCr: 24.4, budgetCr: 28.0, csp: "AWS Mumbai" },
  { name: "Public Health (Arogya)", spendCr: 14.2, budgetCr: 17.5, csp: "Maharashtra SDC" },
  { name: "Mahabhulekh (Land Records)", spendCr: 11.8, budgetCr: 14.0, csp: "GCP Mumbai" },
  { name: "Home Dept (CCTNS)", spendCr: 16.5, budgetCr: 19.0, csp: "ESDS eNlight" },
  { name: "School Education (SARAL)", spendCr: 9.4, budgetCr: 12.0, csp: "AWS Mumbai" },
];

const CSP_SLA = [
  {
    csp: "ESDS eNlight",
    sla: "99.97%",
    turnaroundDays: "3.2 days",
    leg1Cr: 35.1,
    leg2Cr: 33.7,
    tdsCr: 1.4,
  },
  {
    csp: "AWS Mumbai",
    sla: "99.99%",
    turnaroundDays: "2.8 days",
    leg1Cr: 33.8,
    leg2Cr: 32.45,
    tdsCr: 1.35,
  },
  {
    csp: "GCP Mumbai",
    sla: "99.95%",
    turnaroundDays: "3.5 days",
    leg1Cr: 11.8,
    leg2Cr: 11.33,
    tdsCr: 0.47,
  },
  {
    csp: "Maharashtra SDC",
    sla: "99.92%",
    turnaroundDays: "4.1 days",
    leg1Cr: 14.2,
    leg2Cr: 13.63,
    tdsCr: 0.57,
  },
];

const QUARTERLY_SERIES = [
  { q: "Q1 FY26", budget: 24.0, leg1: 19.5, leg2: 18.72 },
  { q: "Q2 FY26", budget: 28.0, leg1: 23.4, leg2: 22.46 },
  { q: "Q3 FY26", budget: 30.5, leg1: 25.8, leg2: 24.77 },
  { q: "Q4 FY26", budget: 30.0, leg1: 26.2, leg2: 25.16 },
];

const CATEGORY_DONUT = [
  { label: "Compute & Kubernetes", pct: 44, color: "#190e09" },
  { label: "Managed PostgreSQL", pct: 28, color: "#b94700" },
  { label: "Object & Block Storage", pct: 16, color: "#F59E0B" },
  { label: "Security & WAF", pct: 12, color: "#4F46E5" },
];

const ROLE_INSIGHTS: Record<Role, string> = {
  DEPT_NODAL_OFFICER:
    "Your department's Q4 cloud utilization stands at 84.5%. Two MahaDBT requisitions are within remaining budget and ready for Approving Authority submission.",
  DEPT_APPROVING_AUTH:
    "1 departmental requisition awaits administrative approval, and 2 matched invoices are ready for Leg 1 treasury challan remittance.",
  CSP_PROVIDER:
    "SLA compliance is 99.97% across active Work Orders. Ensure signed GST invoices are uploaded before the 5th of each month for 3.2-day Leg 2 UTR turnaround.",
  MAHAIT_REVIEWER:
    "All submitted BoQs match approved MeitY SKU rate cards. Prioritize CCTNS and SARAL cluster sizing reviews to maintain the 2-day scrutiny SLA.",
  MAHAIT_FINANCE:
    "₹3.79 Cr in statutory TDS (2% IT + 2% GST) has been reconciled across Leg 2 disbursements. 3 invoices have completed Leg 1 and are ready for UTR release.",
  MAHAIT_ADMIN:
    "All 6 state departments and 4 empaneled CSPs are active. Zero unapproved SKU rate cards are blocking Work Order issuance.",
  AUDITOR:
    "100% of Leg 1 -> Leg 2 transitions carry immutable AuditLog trails and TDS verification. Zero out-of-band disbursements detected.",
};

export default function AnalyticsPage() {
  const t = useTranslations();
  const { user } = useDashboardUser();

  const [quarterFilter, setQuarterFilter] = useState<string>("ALL");
  const [deptFilter, setDeptFilter] = useState<string>("ALL");
  const [cspFilter, setCspFilter] = useState<string>("ALL");

  const filteredDepts = useMemo(() => {
    return DEPT_DATA.filter((d) => {
      if (deptFilter !== "ALL" && d.name !== deptFilter) return false;
      if (cspFilter !== "ALL" && d.csp !== cspFilter) return false;
      return true;
    });
  }, [deptFilter, cspFilter]);

  const filteredSla = useMemo(() => {
    return CSP_SLA.filter((c) => {
      if (cspFilter !== "ALL" && c.csp !== cspFilter) return false;
      return true;
    });
  }, [cspFilter]);

  const filteredQuarters = useMemo(() => {
    if (quarterFilter === "ALL") return QUARTERLY_SERIES;
    return QUARTERLY_SERIES.filter((q) => q.q === quarterFilter);
  }, [quarterFilter]);

  const totals = useMemo(() => {
    const budget = filteredDepts.reduce((s, d) => s + d.budgetCr, 0);
    const spend = filteredDepts.reduce((s, d) => s + d.spendCr, 0);
    const tds = filteredSla.reduce((s, c) => s + c.tdsCr, 0);
    return {
      budget: budget.toFixed(1),
      spend: spend.toFixed(1),
      tds: tds.toFixed(2),
      utilPct: budget > 0 ? Math.round((spend / budget) * 100) : 0,
    };
  }, [filteredDepts, filteredSla]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-2xl bg-gradient-to-r from-[#190e09] via-[#492718] to-[#b94700] text-white p-6 shadow-md">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-wider text-emerald-200 font-bold flex items-center gap-1.5">
              <BarChart3 className="w-3.5 h-3.5" />
              {t(`roles.${user.role}`)}
            </p>
            <h1 className="text-xl sm:text-2xl font-extrabold mt-1">
              {t("analytics.title")}
            </h1>
            <p className="text-xs sm:text-sm text-slate-200 mt-1 max-w-2xl">
              {t("analytics.subtitle")}
            </p>
          </div>
        </div>
      </div>

      {/* Role-Specific Actionable Insight Banner */}
      <div className="rounded-2xl bg-white border border-[#E2E8F0] border-l-4 border-l-[#b94700] p-4 sm:p-5 shadow-xs flex items-start gap-3">
        <div className="w-9 h-9 rounded-xl bg-[#b94700]/15 text-[#b94700] flex items-center justify-center shrink-0">
          <Sparkles className="w-4 h-4" />
        </div>
        <div>
          <div className="text-xs font-bold uppercase tracking-wider text-[#190e09]">
            {t("analytics.roleInsightTitle")}
          </div>
          <p className="text-xs sm:text-sm text-[#475569] mt-1 leading-relaxed">
            {ROLE_INSIGHTS[user.role]}
          </p>
        </div>
      </div>

      {/* Interactive Filter Bar */}
      <div className="grid sm:grid-cols-3 gap-3">
        <div>
          <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
            {t("analytics.filterQuarter")}
          </label>
          <select
            value={quarterFilter}
            onChange={(e) => setQuarterFilter(e.target.value)}
            className="w-full h-10 px-3 rounded-xl border border-[#E2E8F0] bg-white text-xs font-semibold text-[#190e09]"
          >
            {QUARTERS.map((q) => (
              <option key={q} value={q}>
                {q === "ALL" ? t("common.all") : q}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
            {t("analytics.filterDept")}
          </label>
          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="w-full h-10 px-3 rounded-xl border border-[#E2E8F0] bg-white text-xs font-semibold text-[#190e09]"
          >
            <option value="ALL">{t("analytics.allDepts")}</option>
            {DEPT_DATA.map((d) => (
              <option key={d.name} value={d.name}>
                {d.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
            {t("analytics.filterCsp")}
          </label>
          <select
            value={cspFilter}
            onChange={(e) => setCspFilter(e.target.value)}
            className="w-full h-10 px-3 rounded-xl border border-[#E2E8F0] bg-white text-xs font-semibold text-[#190e09]"
          >
            <option value="ALL">{t("analytics.allCsps")}</option>
            {CSP_SLA.map((c) => (
              <option key={c.csp} value={c.csp}>
                {c.csp}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* KPI Summary Row */}
      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {[
          {
            label: t("dashboard.totalSanctionedBudget"),
            value: `₹${totals.budget} Cr`,
            sub: `${totals.utilPct}% ${t("dashboard.budgetUtilization")}`,
            icon: IndianRupee,
            border: "border-t-4 border-t-[#190e09]",
          },
          {
            label: t("dashboard.utilizedBudget"),
            value: `₹${totals.spend} Cr`,
            sub: `${filteredDepts.length} Departments`,
            icon: TrendingUp,
            border: "border-t-4 border-t-[#b94700]",
          },
          {
            label: t("analytics.tdsDeducted"),
            value: `₹${totals.tds} Cr`,
            sub: "Rounded to the nearest paise",
            icon: ShieldCheck,
            border: "border-t-4 border-t-amber-500",
          },
          {
            label: t("analytics.avgTurnaround"),
            value: "3.4 days",
            sub: "Leg 1 Challan → Leg 2 UTR",
            icon: Clock,
            border: "border-t-4 border-t-indigo-600",
          },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div key={kpi.label}>
              <div
                className={`rounded-2xl bg-white border border-[#E2E8F0] p-5 shadow-xs ${kpi.border}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs font-semibold text-[#475569]">
                    {kpi.label}
                  </span>
                  <Icon className="w-4 h-4 text-[#190e09] shrink-0" />
                </div>
                <div className="mt-3 text-2xl font-extrabold text-[#190e09]">
                  {kpi.value}
                </div>
                <div className="text-xs text-[#475569] mt-1">{kpi.sub}</div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Quarterly Budget vs Leg 1 vs Leg 2 + Category Donut */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-2xl bg-white border border-[#E2E8F0] p-6 shadow-xs space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[#190e09]">
              {t("landing.analyticsVelocityTitle")}
            </h2>
            <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold">
              <span className="inline-flex items-center gap-1 text-slate-500">
                <span className="w-2.5 h-2.5 rounded-sm bg-slate-300" />
                Budget
              </span>
              <span className="inline-flex items-center gap-1 text-[#190e09]">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#190e09]" />
                Leg 1
              </span>
              <span className="inline-flex items-center gap-1 text-[#b94700]">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#b94700]" />
                Leg 2
              </span>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-4 items-end h-52 pt-4 border-b border-[#E2E8F0] pb-2">
            {filteredQuarters.map((qd, idx) => (
              <div
                key={qd.q}
                className="flex flex-col items-center gap-2 h-full justify-end"
              >
                <div className="flex items-end gap-1.5 w-full justify-center h-40">
                  <motion.div
                    initial={false}
                    animate={{ height: `${Math.round((qd.budget / 34) * 100)}%` }}
                    transition={{ duration: 0.45, delay: idx * 0.06 }}
                    className="w-3 sm:w-4 rounded-t bg-slate-300"
                    title={`Budget: ₹${qd.budget} Cr`}
                  />
                  <motion.div
                    initial={false}
                    animate={{ height: `${Math.round((qd.leg1 / 34) * 100)}%` }}
                    transition={{ duration: 0.45, delay: idx * 0.06 + 0.05 }}
                    className="w-3 sm:w-4 rounded-t bg-[#190e09]"
                    title={`Leg 1: ₹${qd.leg1} Cr`}
                  />
                  <motion.div
                    initial={false}
                    animate={{ height: `${Math.round((qd.leg2 / 34) * 100)}%` }}
                    transition={{ duration: 0.45, delay: idx * 0.06 + 0.1 }}
                    className="w-3 sm:w-4 rounded-t bg-[#b94700]"
                    title={`Leg 2: ₹${qd.leg2} Cr`}
                  />
                </div>
                <span className="text-[11px] font-bold text-[#190e09]">
                  {qd.q}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 rounded-2xl bg-white border border-[#E2E8F0] p-6 shadow-xs flex flex-col justify-between">
          <h2 className="text-sm font-bold text-[#190e09]">
            {t("landing.analyticsDonutTitle")}
          </h2>
          <div className="flex flex-col sm:flex-row items-center gap-6 my-4">
            <div className="relative w-32 h-32 shrink-0 flex items-center justify-center">
              <svg className="w-32 h-32 -rotate-90" viewBox="0 0 120 120">
                {(() => {
                  const r = 46;
                  const circ = 2 * Math.PI * r;
                  let acc = 0;
                  return CATEGORY_DONUT.map((seg) => {
                    const dash = (seg.pct / 100) * circ;
                    const offset = -acc;
                    acc += dash;
                    return (
                      <circle
                        key={seg.label}
                        cx="60"
                        cy="60"
                        r={r}
                        fill="none"
                        stroke={seg.color}
                        strokeWidth="14"
                        strokeDasharray={`${dash} ${circ - dash}`}
                        strokeDashoffset={offset}
                      />
                    );
                  });
                })()}
              </svg>
              <div className="absolute text-center">
                <div className="text-sm font-extrabold text-[#190e09]">100%</div>
                <div className="text-[10px] text-[#475569]">SKUs</div>
              </div>
            </div>
            <div className="space-y-2 w-full">
              {CATEGORY_DONUT.map((seg) => (
                <div
                  key={seg.label}
                  className="flex items-center justify-between gap-2 text-xs bg-[#f3f3f3] rounded-lg px-3 py-1.5 border border-[#E2E8F0]"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: seg.color }}
                    />
                    <span className="font-medium text-[#190e09] truncate">
                      {seg.label}
                    </span>
                  </div>
                  <span className="font-mono font-bold text-[#190e09]">
                    {seg.pct}%
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Department-wise Cloud Spend Horizontal Bars + CSP SLA Table */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 rounded-2xl bg-white border border-[#E2E8F0] p-6 shadow-xs space-y-4">
          <h2 className="text-sm font-bold text-[#190e09]">
            {t("analytics.deptSpendTitle")}
          </h2>
          <div className="space-y-3.5">
            {filteredDepts.map((d) => {
              const pct = Math.min(100, Math.round((d.spendCr / d.budgetCr) * 100));
              return (
                <div key={d.name} className="space-y-1">
                  <div className="flex items-center justify-between text-xs gap-2">
                    <span className="font-semibold text-[#190e09] truncate">
                      {d.name}
                    </span>
                    <span className="font-mono text-[#475569] shrink-0">
                      ₹{d.spendCr} / ₹{d.budgetCr} Cr ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <motion.div
                      initial={false}
                      animate={{ width: `${pct}%` }}
                      transition={{ duration: 0.5 }}
                      className="h-full rounded-full bg-gradient-to-r from-[#190e09] to-[#b94700]"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-6 rounded-2xl bg-white border border-[#E2E8F0] p-6 shadow-xs overflow-x-auto">
          <h2 className="text-sm font-bold text-[#190e09] mb-4">
            {t("analytics.slaTableTitle")}
          </h2>
          <table className="mobile-records w-full text-left text-xs">
            <thead className="text-slate-500 border-b border-[#E2E8F0] whitespace-nowrap">
              <tr>
                <th className="py-2 pr-3">{t("onboarding.cspName")}</th>
                <th className="py-2 pr-3">{t("analytics.slaCompliance")}</th>
                <th className="py-2 pr-3">{t("analytics.avgTurnaround")}</th>
                <th className="py-2">{t("analytics.tdsDeducted")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredSla.map((row) => (
                <tr key={row.csp}>
                  <td data-label={t("onboarding.cspName")} className="py-3 pr-3 font-bold text-[#190e09]">{row.csp}</td>
                  <td data-label={t("analytics.slaCompliance")} className="py-3 pr-3">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-semibold">
                      <CheckCircle2 className="w-3 h-3" />
                      {row.sla}
                    </span>
                  </td>
                  <td data-label={t("analytics.avgTurnaround")} className="py-3 pr-3 font-mono">{row.turnaroundDays}</td>
                  <td data-label={t("analytics.tdsDeducted")} className="py-3 font-mono font-semibold text-amber-700">
                    ₹{row.tdsCr} Cr
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
