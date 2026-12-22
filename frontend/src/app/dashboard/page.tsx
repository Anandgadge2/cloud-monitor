"use client";

import React from "react";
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
import {
  summaryPath,
  useResource,
  RowsPlaceholder,
  Retry,
} from "@/components/dashboard/queries";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { formatDate, formatINR } from "@/lib/utils";

import type { ProjectRecord, RequisitionRecord } from "@/types/portal";
import { useAppLocale } from "@/i18n/LocaleProvider";

interface DashboardSummary {
  requestCounts?: Record<string, number>;
  invoiceCounts?: Record<string, number>;
  budgetAlerts?: number;
  expiryAlerts?: number;
  overdue?: number;
  disputes?: number;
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

  const overview = useResource<
    DashboardSummary & {
      projects: ProjectRecord[];
      requisitions: RequisitionRecord[];
    }
  >(summaryPath);
  const summary: DashboardSummary = overview.data ?? {};
  const projects = overview.data?.projects ?? [];
  const requisitions = overview.data?.requisitions ?? [];
  const loading = overview.isPending;
  const mr = locale === "mr";
  const queue = {
    DEPT_NODAL_OFFICER: ["DRAFT", "MAHAIT_SCRUTINY", "INVOICE_SUBMITTED"],
    DEPT_APPROVING_AUTH: [
      "SUBMITTED_TO_APPROVING_AUTH",
      "TECH_APPROVED",
      "MATCHED",
      "APPROVED_FOR_PAYMENT",
    ],
    MAHAIT_REVIEWER: [
      "DEPT_APPROVED",
      "FINANCE_SANCTIONED",
      "DELIVERY_CONFIRMED",
    ],
    MAHAIT_FINANCE: ["DEPT_PAID_TO_MAHAIT"],
    MAHAIT_ADMIN: [
      "DRAFT",
      "MAHAIT_SCRUTINY",
      "DEPT_APPROVED",
      "FINANCE_SANCTIONED",
    ],
    AUDITOR: ["DISPUTED", "APPROVED_FOR_PAYMENT", "DEPT_PAID_TO_MAHAIT"],
    CSP_PROVIDER: ["DISPUTED"],
  }[user.role];
  const alerts = [
    [
      summary.budgetAlerts,
      mr ? "प्रकल्प बजेटचा ८०% वापर" : "projects at ≥80% committed budget",
      "/dashboard/analytics",
    ],
    [
      summary.expiryAlerts,
      mr ? "कराराची मुदत संपत आहे" : "agreements expired or due within 30 days",
      "/dashboard/onboarding?tab=csps",
    ],
    [
      summary.overdue,
      mr ? "३० दिवसांपेक्षा अधिक प्रलंबित" : "invoices outstanding over 30 days",
      "/dashboard/payments",
    ],
    [
      summary.disputes,
      mr ? "विवादित चलने" : "disputed invoices",
      "/dashboard/payments?status=DISPUTED",
    ],
  ] as const;
  const kpiCards = [
    {
      href:
        user.role === "CSP_PROVIDER"
          ? "/dashboard/operations"
          : "/dashboard/onboarding?tab=departments",
      label:
        user.role === "CSP_PROVIDER"
          ? t("dashboard.totalDisbursed")
          : t("dashboard.totalSanctionedBudget"),
      value: formatINR(
        user.role === "CSP_PROVIDER"
          ? summary.totalDisbursed
          : summary.totalSanctionedBudget,
      ),
      sub:
        user.role === "CSP_PROVIDER"
          ? mr
            ? "वापर नोंदवा"
            : "Report usage"
          : `${t("dashboard.utilizedBudget")}: ${formatINR(summary.utilizedBudget)}`,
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
          <p className="text-xs uppercase tracking-wider text-[#ffb37b] font-bold">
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

      <section className="rounded-2xl border border-orange-100 bg-white p-4 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">
            {user.role === "AUDITOR"
              ? mr
                ? "लेखापरीक्षण"
                : "Audit watchlist"
              : mr
                ? "तुमच्या भूमिकेनुसार कामे"
                : "Work for your role"}
          </h2>
          <span className="text-xs text-slate-500">
            {mr
              ? "पुढील कार्यवाहीसाठी खालील टॅबवर क्लिक करा"
              : "Click any badge below to jump directly to items waiting for your action"}
          </span>
        </div>
        <div className="flex gap-2 flex-wrap">
          {queue.map((status) => {
            const invoice = [
              "INVOICE_SUBMITTED",
              "MATCHED",
              "APPROVED_FOR_PAYMENT",
              "DELIVERY_CONFIRMED",
              "DEPT_PAID_TO_MAHAIT",
              "DISPUTED",
            ].includes(status);
            const totals = invoice
              ? summary.invoiceCounts
              : summary.requestCounts;
            return (
              <Link
                key={status}
                href={
                  "/dashboard/" +
                  (invoice ? "payments" : "requisitions") +
                  "?status=" +
                  status
                }
                className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-orange-50 text-orange-950 text-sm hover:bg-orange-100"
              >
                {t("statuses." + status)}{" "}
                <strong className="rounded-full bg-white px-2">
                  {overview.data ? (totals?.[status] ?? 0) : "—"}
                </strong>
                <ArrowRight size={14} />
              </Link>
            );
          })}
          {user.role === "CSP_PROVIDER" && (
            <Link
              href="/dashboard/operations"
              className="p-2 text-sm underline"
            >
              {mr ? "वापर नोंदवा" : "Report usage"}
            </Link>
          )}
        </div>
      </section>
      {/* Clickable KPI Grid */}
      {overview.isError && <Retry retry={overview.refetch} />}
      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.label}
              href={card.href}
              prefetch={true}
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
                  {overview.data ? (
                    card.value
                  ) : loading ? (
                    <span className="block w-3/5 h-8 rounded bg-slate-100 motion-safe:animate-pulse" />
                  ) : (
                    "—"
                  )}
                </div>
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500 mt-1.5">
                  <span className="truncate">
                    {overview.data ? card.sub : " "}
                  </span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-blue-600 opacity-70 group-hover:opacity-100 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform shrink-0" />
                </div>
              </div>
            </Link>
          );
        })}
      </div>
      {alerts.some(([n]) => n) && (
        <div className="flex flex-wrap gap-2">
          {alerts.map(([count, label, href]) =>
            count ? (
              <Link
                className="text-sm rounded-xl bg-orange-100 text-orange-950 p-3"
                key={label}
                href={href}
              >
                <b>{count}</b> {label} →
              </Link>
            ) : null,
          )}
        </div>
      )}
      {/* Project Budget Utilization & Recent Requisitions */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 rounded-2xl bg-white border border-slate-200 p-5 shadow-xs">
          <div className="flex flex-wrap gap-2 items-center justify-between mb-4">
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
          {loading ? (
            <RowsPlaceholder rows={2} />
          ) : projects.length === 0 ? (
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
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between text-xs gap-2">
                      <span className="font-semibold text-slate-800 sm:truncate">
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
          <div className="flex flex-wrap gap-2 items-center justify-between mb-4">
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
          {loading ? (
            <RowsPlaceholder rows={2} />
          ) : requisitions.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">
              {t("common.noRecords")}
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {requisitions.slice(0, 4).map((r) => (
                <Link
                  key={r.id}
                  href={`/dashboard/requisitions?status=${r.status}`}
                  className="py-3 flex flex-col items-start sm:flex-row sm:items-center justify-between gap-2 text-xs hover:bg-slate-50 rounded-lg px-2 -mx-2 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 sm:truncate">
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
