"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import {
  ArrowRight,
  ArrowUpRight,
  Clock,
  CreditCard,
  FileCheck2,
  FileSpreadsheet,
  IndianRupee,
  TrendingUp,
} from "lucide-react";
import { useDashboardUser } from "@/components/layout/DashboardShell";
import { StaggerCard } from "@/components/motion/MotionPrimitives";
import { PortalLoader } from "@/components/ui/PortalLoader";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { formatDate, formatINR } from "@/lib/utils";
import { apiFetch } from "@/lib/api";
import type { ProjectRecord, RequisitionRecord } from "@/types/portal";
import { useAppLocale } from "@/i18n/LocaleProvider";

interface DashboardSummary {
  totalSanctionedBudget?: string;
  utilizedBudget?: string;
  activeRequisitions?: number;
  issuedWorkOrders?: number;
  pendingLeg1Amount?: string;
  pendingLeg1Count?: number;
  pendingLeg2Amount?: string;
  pendingLeg2Count?: number;
  totalDisbursed?: string;
  avgAgingDays?: number;
}

export default function DashboardOverviewPage() {
  const t = useTranslations();
  const { locale } = useAppLocale();
  const { user } = useDashboardUser();

  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState<DashboardSummary>({});
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [requisitions, setRequisitions] = useState<RequisitionRecord[]>([]);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(false);
    apiFetch("/api/dashboard/summary")
      .then(async (res) => {
        if (!res.ok) throw Error();
        const { data } = await res.json();
        if (!active) return;
        setSummary(data);
        setProjects(data.projects);
        setRequisitions(data.requisitions);
      })
      .catch(() => {
        if (active) setError(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [retry]);
  if (error)
    return (
      <button className="pill orange" onClick={() => setRetry((v) => v + 1)}>
        {locale === "mr" ? "पुन्हा प्रयत्न करा" : "Dashboard unavailable. Retry"}
      </button>
    );
  const kpiCards = [
    {
      href: "/dashboard/onboarding?tab=departments",
      label: t("dashboard.totalSanctionedBudget"),
      value: formatINR(summary.totalSanctionedBudget),
      sub: `${t("dashboard.utilizedBudget")}: ${formatINR(summary.utilizedBudget)}`,
      icon: IndianRupee,
      accent: "bg-sky-50 text-[#190e09] border-sky-200",
      topBorder: "border-t-4 border-t-[#190e09]",
    },
    {
      href: "/dashboard/requisitions?status=SUBMITTED_TO_APPROVING_AUTH",
      label: t("dashboard.activeRequisitions"),
      value: String(summary.activeRequisitions ?? requisitions.length),
      sub: `${t("dashboard.issuedWorkOrders")}: ${summary.issuedWorkOrders ?? 0}`,
      icon: FileSpreadsheet,
      accent: "bg-indigo-50 text-indigo-700 border-indigo-200",
      topBorder: "border-t-4 border-t-indigo-600",
    },
    {
      href: "/dashboard/payments?status=APPROVED_FOR_PAYMENT",
      label: t("dashboard.pendingLeg1"),
      value: formatINR(summary.pendingLeg1Amount),
      sub: `${summary.pendingLeg1Count ?? 0} ${t("nav.payments")}`,
      icon: Clock,
      accent: "bg-amber-50 text-amber-700 border-amber-200",
      topBorder: "border-t-4 border-t-amber-500",
    },
    {
      href: "/dashboard/payments?status=DEPT_PAID_TO_MAHAIT",
      label: t("dashboard.pendingLeg2"),
      value: formatINR(summary.pendingLeg2Amount),
      sub: `${t("dashboard.totalDisbursed")}: ${formatINR(summary.totalDisbursed)}`,
      icon: TrendingUp,
      accent: "bg-emerald-50 text-[#b94700] border-emerald-200",
      topBorder: "border-t-4 border-t-[#b94700]",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header Banner (#190e09 -> #492718) */}
      <div className="rounded-2xl bg-gradient-to-r from-[#190e09] via-[#492718] to-[#492718] text-white p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 shadow-md">
        <div>
          <p className="text-xs uppercase tracking-wider text-[#b94700] font-bold">
            {t(`roles.${user.role}`)}
          </p>
          <h1 className="text-xl sm:text-2xl font-bold text-white mt-1">
            {t("dashboard.welcome")}, {user.name}
          </h1>
          <p className="text-xs text-slate-200 mt-1">
            {user.department
              ? `${user.department.code} — ${user.department.name}`
              : user.cloudProvider
                ? `${user.cloudProvider.code} — ${user.cloudProvider.name}`
                : t("common.mahaitFull")}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            href="/dashboard/requisitions"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#b94700] hover:bg-[#8f3800] text-white text-xs font-semibold transition-colors shadow-sm"
          >
            <FileCheck2 className="w-4 h-4" />
            {t("dashboard.goToRequisitions")}
          </Link>
          <Link
            href="/dashboard/payments"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white/15 border border-white/25 hover:bg-white/25 text-white text-xs font-semibold transition-colors"
          >
            <CreditCard className="w-4 h-4" />
            {t("dashboard.goToPayments")}
          </Link>
        </div>
      </div>

      {/* Clickable KPI Grid */}
      {loading ? (
        <PortalLoader />
      ) : (
        <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {kpiCards.map((card, idx) => {
            const Icon = card.icon;
            return (
              <StaggerCard key={card.label} index={idx}>
                <Link
                  href={card.href}
                  className={`group rounded-2xl bg-white border border-slate-200 hover:border-[#b94700] hover:shadow-md p-5 shadow-xs h-full flex flex-col justify-between transition-all ${card.topBorder}`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <span className="text-xs font-semibold text-slate-500 group-hover:text-slate-700">
                      {card.label}
                    </span>
                    <div
                      className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${card.accent}`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                  </div>
                  <div className="mt-3">
                    <div className="text-2xl font-bold text-slate-900">
                      {card.value}
                    </div>
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500 mt-1.5">
                      <span className="truncate">{card.sub}</span>
                      <ArrowUpRight className="w-3.5 h-3.5 text-blue-600 opacity-70 group-hover:opacity-100 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform shrink-0" />
                    </div>
                  </div>
                </Link>
              </StaggerCard>
            );
          })}
        </div>
      )}

      {/* Project Budget Utilization & Recent Requisitions */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 rounded-2xl bg-white border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-bold text-slate-900">
              {t("dashboard.budgetUtilization")}
            </h2>
            <Link
              href="/dashboard/onboarding"
              className="text-xs text-blue-700 hover:text-blue-800 font-semibold inline-flex items-center gap-1"
            >
              {t("dashboard.goToOnboarding")}
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          {loading ? null : projects.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">
              {t("common.noRecords")}
            </p>
          ) : (
            <div className="space-y-4">
              {projects.slice(0, 5).map((p) => {
                const sanctioned = Number(p.sanctionedBudget || 0);
                const utilized = Number(p.utilizedBudget || 0);
                const pct =
                  sanctioned > 0
                    ? Math.min(100, Math.round((utilized / sanctioned) * 100))
                    : 0;
                return (
                  <div key={p.id} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs gap-2">
                      <span className="font-semibold text-slate-800 truncate">
                        {p.code} · {p.name}
                      </span>
                      <span className="text-slate-500 font-mono shrink-0">
                        {formatINR(utilized)} / {formatINR(sanctioned)}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-blue-600 to-indigo-600 transition-all duration-500"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-6 rounded-2xl bg-white border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-bold text-slate-900">
              {t("dashboard.recentActivity")}
            </h2>
            <Link
              href="/dashboard/requisitions"
              className="text-xs text-blue-700 hover:text-blue-800 font-semibold inline-flex items-center gap-1"
            >
              {t("dashboard.goToRequisitions")}
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          {loading ? null : requisitions.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">
              {t("common.noRecords")}
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {requisitions.slice(0, 4).map((r) => (
                <Link
                  key={r.id}
                  href={`/dashboard/requisitions?status=${r.status}`}
                  className="py-3 flex items-center justify-between gap-3 text-xs hover:bg-slate-50 rounded-lg px-2 -mx-2 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 truncate">
                      {r.requisitionNo} — {r.title}
                    </div>
                    <div className="text-slate-500 mt-0.5">
                      {formatINR(r.grandTotal)} ·{" "}
                      {formatDate(r.createdAt, locale)}
                    </div>
                  </div>
                  <StatusBadge status={r.status} />
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
