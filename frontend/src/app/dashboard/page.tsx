"use client";

import React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import {
  ArrowRight,
  ArrowUpRight,
  Building2,
  Clock,
  Cloud,
  CreditCard,
  FileCheck2,
  FileSpreadsheet,
  IndianRupee,
  Landmark,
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

  const totalSanctionedNum = Number(summary.totalSanctionedBudget || 0);
  const totalUtilizedNum = Number(summary.utilizedBudget || 0);
  const pendingLeg1Num = Number(summary.pendingLeg1Amount || 0);
  const pendingLeg2Num = Number(summary.pendingLeg2Amount || 0);
  const totalDisbursedNum = Number(summary.totalDisbursed || 0);
  const totalRemainingNum = Math.max(0, totalSanctionedNum - totalUtilizedNum);

  const overallUtilPct =
    totalSanctionedNum > 0
      ? Math.min(100, Math.round((totalUtilizedNum / totalSanctionedNum) * 100))
      : 0;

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

  const pendingActionTotal = queue.reduce((acc, status) => {
    const invoice = [
      "INVOICE_SUBMITTED",
      "MATCHED",
      "APPROVED_FOR_PAYMENT",
      "DELIVERY_CONFIRMED",
      "DEPT_PAID_TO_MAHAIT",
      "DISPUTED",
    ].includes(status);
    const totals = invoice ? summary.invoiceCounts : summary.requestCounts;
    return acc + (totals?.[status] ?? 0);
  }, 0);

  const alerts = [
    [
      summary.budgetAlerts,
      mr ? "प्रकल्प बजेटचा ८०% वापर" : "projects at ≥80% committed budget",
      "/dashboard/analytics",
    ],
    [
      summary.expiryAlerts,
      mr ? "कराराची मुदत संपत आहे" : "agreements expired or due within 30 days",
      "/dashboard/onboarding/csps",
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

  const todayLabel = new Intl.DateTimeFormat(mr ? "mr-IN" : "en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date());

  const kpiItems = [
    {
      href:
        user.role === "CSP_PROVIDER"
          ? "/dashboard/operations"
          : "/dashboard/onboarding/departments",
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
          : `${overallUtilPct}% ${mr ? "वापर" : "utilized"} · ${formatINR(summary.utilizedBudget)}`,
      icon: IndianRupee,
      dot: "bg-[#190e09]",
      accentText: "text-[#190e09]",
    },
    {
      href: "/dashboard/requisitions?status=SUBMITTED_TO_APPROVING_AUTH",
      label: t("dashboard.activeRequisitions"),
      value: String(summary.activeRequisitions ?? requisitions.length),
      sub: `${t("dashboard.issuedWorkOrders")}: ${summary.issuedWorkOrders ?? 0}`,
      icon: FileSpreadsheet,
      dot: "bg-indigo-600",
      accentText: "text-indigo-700",
    },
    {
      href: "/dashboard/payments?status=APPROVED_FOR_PAYMENT",
      label: t("dashboard.pendingLeg1"),
      value: formatINR(summary.pendingLeg1Amount),
      sub: `${summary.pendingLeg1Count ?? 0} ${mr ? "प्रलंबित चलने" : "invoices in Leg 1"}`,
      icon: Clock,
      dot: "bg-amber-500",
      accentText: "text-amber-700",
    },
    {
      href: "/dashboard/payments?status=DEPT_PAID_TO_MAHAIT",
      label: t("dashboard.pendingLeg2"),
      value: formatINR(summary.pendingLeg2Amount),
      sub: `${t("dashboard.totalDisbursed")}: ${formatINR(summary.totalDisbursed)}`,
      icon: TrendingUp,
      dot: "bg-[#b94700]",
      accentText: "text-[#b94700]",
    },
  ];

  // Stacked budget bar percentages
  const pctUtilized =
    totalSanctionedNum > 0
      ? Math.max(0, Math.min(100, (totalUtilizedNum / totalSanctionedNum) * 100))
      : 0;
  const pctLeg1 =
    totalSanctionedNum > 0
      ? Math.max(0, Math.min(100 - pctUtilized, (pendingLeg1Num / totalSanctionedNum) * 100))
      : 0;
  const pctAvailable = Math.max(0, 100 - pctUtilized - pctLeg1);

  return (
    <div className="w-full space-y-6">
      {/* Greeting Header — crisp executive typography + subtle live status */}
      <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 pb-5 border-b border-slate-200/80">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="font-medium">{todayLabel}</span>
            <span className="text-slate-300" aria-hidden="true">
              •
            </span>
            <span className="truncate">
              {user.department
                ? `${user.department.code} — ${user.department.name}`
                : user.cloudProvider
                  ? `${user.cloudProvider.code} — ${user.cloudProvider.name}`
                  : t("common.mahaitFull")}
            </span>
          </div>

          <h1 className="text-2xl sm:text-[30px] font-semibold tracking-tight text-[#190e09] leading-tight">
            {t("dashboard.welcome")}, {user.name}
          </h1>

          {overview.data && (
            <p className="text-xs text-slate-500 flex items-center gap-2">
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  pendingActionTotal > 0 ? "bg-[#b94700]" : "bg-emerald-500"
                }`}
                aria-hidden="true"
              />
              {pendingActionTotal > 0
                ? mr
                  ? `${pendingActionTotal} कामे तुमच्या कार्यवाहीची वाट पाहत आहेत.`
                  : `${pendingActionTotal} ${pendingActionTotal === 1 ? "item is" : "items are"} waiting for your action.`
                : mr
                  ? "सध्या कोणतेही प्रलंबित काम नाही."
                  : "You're all caught up — no pending actions right now."}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Link
            href="/dashboard/requisitions"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#190e09] hover:bg-[#b94700] text-white text-sm font-medium transition-colors"
          >
            <FileCheck2 className="w-4 h-4" aria-hidden="true" />
            {t("dashboard.goToRequisitions")}
          </Link>
          <Link
            href="/dashboard/payments"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-[#190e09] bg-white border border-slate-300/80 hover:border-[#b94700]/50 hover:bg-orange-50/40 text-sm font-medium transition-colors"
          >
            <CreditCard className="w-4 h-4 text-slate-500" aria-hidden="true" />
            {t("dashboard.goToPayments")}
          </Link>
        </div>
      </header>

      {/* Aligned KPI Cards — 2×2 grid on mobile/tablet, 4-column ledger on xl */}
      <section aria-label="Key metrics">
        {overview.isError && <Retry retry={overview.refetch} />}
        <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5 xl:grid-cols-4 xl:gap-0 xl:border-b xl:border-slate-200/80">
          {kpiItems.map((card, idx) => {
            const Icon = card.icon;
            return (
              <Link
                key={card.label}
                href={card.href}
                prefetch={true}
                className={`group flex min-w-0 flex-col justify-between gap-2.5 rounded-xl border border-slate-200/80 bg-white p-3 sm:p-4 hover:bg-[#faf9f7] hover:border-slate-300 transition-colors xl:gap-3 xl:rounded-none xl:border-y-0 xl:border-r-0 xl:bg-transparent xl:hover:border-slate-200/80 xl:py-5 ${
                  idx === 0
                    ? "xl:border-l-0 xl:pr-6 xl:pl-1"
                    : idx === 3
                      ? "xl:border-l xl:border-slate-200/80 xl:pl-6 xl:pr-1"
                      : "xl:border-l xl:border-slate-200/80 xl:px-6"
                }`}
              >
                <div className="flex items-start justify-between gap-1.5 min-w-0">
                  <span className="inline-flex items-start gap-1.5 sm:gap-2 text-[11px] sm:text-xs font-medium text-slate-500 group-hover:text-[#190e09] transition-colors leading-snug min-w-0">
                    <span
                      className={`mt-[5px] w-1.5 h-1.5 rounded-full shrink-0 ${card.dot}`}
                      aria-hidden="true"
                    />
                    <span className="break-words min-w-0">{card.label}</span>
                  </span>
                  <ArrowUpRight
                    className="w-3.5 h-3.5 mt-0.5 text-slate-300 group-hover:text-[#b94700] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all shrink-0"
                    aria-hidden="true"
                  />
                </div>

                <div className="text-[clamp(0.95rem,4.4vw,1.5rem)] sm:text-2xl xl:text-[30px] font-semibold tracking-tight text-[#190e09] tabular-nums leading-tight xl:leading-none">
                  {overview.data ? (
                    card.value
                  ) : loading ? (
                    <span className="block w-3/5 h-6 sm:h-8 rounded bg-slate-100 motion-safe:animate-pulse" />
                  ) : (
                    "—"
                  )}
                </div>

                <div className="flex items-center gap-1.5 text-[11px] sm:text-xs text-slate-500 min-w-0 pt-0.5">
                  <Icon
                    className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-slate-400 shrink-0"
                    aria-hidden="true"
                  />
                  <span className="truncate tabular-nums">
                    {overview.data ? card.sub : "\u00a0"}
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Action Queue Strip — clean tonal emphasis */}
      <section className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 py-3 px-4 rounded-xl bg-[#faf9f7] border border-slate-200/70">
        <div className="flex items-center gap-2.5 min-w-0">
          <h2 className="text-sm font-semibold text-[#190e09]">
            {user.role === "AUDITOR"
              ? mr
                ? "लेखापरीक्षण"
                : "Audit watchlist"
              : mr
                ? "तुमच्या भूमिकेनुसार कामे"
                : "Quick Queue"}
          </h2>
          <span className="hidden sm:inline text-xs text-slate-400">|</span>
          <p className="hidden sm:block text-xs text-slate-500 truncate">
            {mr
              ? "पुढील कार्यवाहीसाठी टॅबवर क्लिक करा"
              : "Jump directly to items waiting at each workflow stage"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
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
            const count = overview.data ? (totals?.[status] ?? 0) : null;
            const hasItems = count !== null && count > 0;
            return (
              <Link
                key={status}
                href={
                  "/dashboard/" +
                  (invoice ? "payments" : "requisitions") +
                  "?status=" +
                  status
                }
                className={`group inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  hasItems
                    ? "bg-[#b94700] text-white hover:bg-[#963900] shadow-xs"
                    : "text-slate-600 hover:bg-slate-200/70 hover:text-[#190e09]"
                }`}
              >
                <span>{t("statuses." + status)}</span>
                <span
                  className={`tabular-nums font-semibold ${
                    hasItems ? "text-orange-100" : "text-slate-400"
                  }`}
                >
                  {count !== null ? count : "—"}
                </span>
                <ArrowRight
                  className="w-3 h-3 opacity-70 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all"
                  aria-hidden="true"
                />
              </Link>
            );
          })}
          {user.role === "CSP_PROVIDER" && (
            <Link
              href="/dashboard/operations"
              className="text-xs font-semibold text-[#b94700] underline underline-offset-4 px-2"
            >
              {mr ? "वापर नोंदवा" : "Report usage"}
            </Link>
          )}
        </div>
      </section>

      {/* Inline Alert Strip (only when alerts exist) */}
      {alerts.some(([n]) => n) && (
        <div className="flex flex-wrap gap-x-6 gap-y-2 border-l-2 border-[#b94700] pl-4 py-1">
          {alerts.map(([count, label, href]) =>
            count ? (
              <Link
                key={label}
                href={href}
                className="text-sm text-slate-700 hover:text-[#b94700] transition-colors"
              >
                <span className="font-semibold text-[#190e09] tabular-nums">
                  {count}
                </span>{" "}
                {label} <span aria-hidden="true">→</span>
              </Link>
            ) : null,
          )}
        </div>
      )}

      {/* Balanced Two-Column Analytics & Activity */}
      <div className="grid lg:grid-cols-12 gap-8 lg:gap-12 pt-1">
        {/* Left Column: Budget Allocation Visualizer + Project Breakdown + Two-Leg Payment Flow */}
        <div className="lg:col-span-6 space-y-8">
          <section className="space-y-4">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200/80">
              <h2 className="text-sm font-semibold text-[#190e09]">
                {t("dashboard.budgetUtilization")}
              </h2>
              <Link
                href="/dashboard/onboarding"
                className="text-xs font-medium text-[#b94700] hover:text-[#8f3800] inline-flex items-center gap-1 transition-colors"
              >
                {t("dashboard.goToOnboarding")}
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </div>

            {overview.data && totalSanctionedNum > 0 && (
              <div className="space-y-3">
                {/* Segmented Allocation Bar */}
                <div
                  className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden flex"
                  role="img"
                  aria-label={`${overallUtilPct}% budget utilized`}
                >
                  {pctUtilized > 0 && (
                    <div
                      className="h-full bg-[#b94700] transition-all duration-500"
                      style={{ width: `${pctUtilized}%` }}
                      title={`Utilized: ${formatINR(totalUtilizedNum)}`}
                    />
                  )}
                  {pctLeg1 > 0 && (
                    <div
                      className="h-full bg-amber-400 transition-all duration-500"
                      style={{ width: `${pctLeg1}%` }}
                      title={`Pending Leg 1: ${formatINR(pendingLeg1Num)}`}
                    />
                  )}
                  {pctAvailable > 0 && (
                    <div
                      className="h-full bg-slate-200/80 transition-all duration-500"
                      style={{ width: `${pctAvailable}%` }}
                      title={`Available: ${formatINR(totalRemainingNum)}`}
                    />
                  )}
                </div>

                {/* Compact Legend */}
                <div className="grid grid-cols-3 gap-4 pt-1">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                      <span className="w-2 h-2 rounded-full bg-[#b94700]" />
                      {mr ? "वापरलेला निधी" : "Utilized"}
                    </div>
                    <div className="text-sm font-semibold text-[#190e09] tabular-nums">
                      {formatINR(totalUtilizedNum)}
                    </div>
                  </div>
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                      <span className="w-2 h-2 rounded-full bg-amber-400" />
                      {mr ? "प्रलंबित Leg 1" : "Pending Leg 1"}
                    </div>
                    <div className="text-sm font-semibold text-[#190e09] tabular-nums">
                      {formatINR(pendingLeg1Num)}
                    </div>
                  </div>
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                      <span className="w-2 h-2 rounded-full bg-slate-300" />
                      {mr ? "शिल्लक" : "Available"}
                    </div>
                    <div className="text-sm font-semibold text-emerald-700 tabular-nums">
                      {formatINR(totalRemainingNum)}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Project Rows */}
            <div className="pt-2">
              {loading ? (
                <RowsPlaceholder rows={2} />
              ) : projects.length === 0 ? (
                <p className="text-sm text-slate-500 py-6 text-center">
                  {t("common.noRecords")}
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {projects.slice(0, 5).map((p) => {
                    const sanctioned = Number(p.sanctionedBudget || 0);
                    const utilized = Number(p.utilizedBudget || 0);
                    const pct =
                      sanctioned > 0
                        ? Math.min(
                            100,
                            Math.round((utilized / sanctioned) * 100),
                          )
                        : 0;
                    const barColor =
                      pct >= 85
                        ? "bg-rose-600"
                        : pct >= 60
                          ? "bg-amber-500"
                          : "bg-[#b94700]";
                    return (
                      <div key={p.id} className="py-3 space-y-2">
                        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1 text-sm">
                          <span className="font-medium text-[#190e09] sm:truncate">
                            <span className="font-semibold text-slate-400 mr-1.5 tabular-nums text-xs">
                              {p.code}
                            </span>
                            {p.name}
                          </span>
                          <span className="text-xs text-slate-500 tabular-nums shrink-0 flex items-center gap-2">
                            <span>
                              {formatINR(utilized)}{" "}
                              <span className="text-slate-300">/</span>{" "}
                              {formatINR(sanctioned)}
                            </span>
                            <span className="font-semibold text-[#190e09] w-8 text-right">
                              {pct}%
                            </span>
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${barColor} transition-all duration-500`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {/* Compact Two-Leg Payment Pipeline — core portal story without boxes */}
          {user.role !== "CSP_PROVIDER" && (
            <section className="space-y-4">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200/80">
                <h2 className="text-sm font-semibold text-[#190e09]">
                  {mr ? "दोन-टप्पे पेमेंट प्रवाह" : "Two-Leg Payment Flow"}
                </h2>
                <Link
                  href="/dashboard/payments"
                  className="text-xs font-medium text-[#b94700] hover:text-[#8f3800] inline-flex items-center gap-1 transition-colors"
                >
                  {mr ? "लेजर उघडा" : "View Ledger"}
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              </div>

              <div className="grid grid-cols-[1fr_auto_1fr_auto_1fr] items-center gap-2 sm:gap-3 py-1">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                    <Building2
                      className="w-3.5 h-3.5 text-slate-400 shrink-0"
                      aria-hidden="true"
                    />
                    <span className="truncate">Dept</span>
                  </div>
                  <div className="text-xs sm:text-sm font-semibold text-[#190e09] tabular-nums truncate">
                    {formatINR(pendingLeg1Num)}
                  </div>
                  <div className="text-[11px] text-slate-400 truncate">
                    {mr ? "Leg 1 प्रलंबित" : "Leg 1 due"}
                  </div>
                </div>

                <ArrowRight
                  className="w-4 h-4 text-slate-300 shrink-0"
                  aria-hidden="true"
                />

                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                    <Landmark
                      className="w-3.5 h-3.5 text-[#b94700] shrink-0"
                      aria-hidden="true"
                    />
                    <span className="truncate">MahaIT</span>
                  </div>
                  <div className="text-xs sm:text-sm font-semibold text-[#190e09] tabular-nums truncate">
                    {formatINR(pendingLeg2Num)}
                  </div>
                  <div className="text-[11px] text-slate-400 truncate">
                    {mr ? "Leg 2 प्रलंबित" : "Leg 2 due"}
                  </div>
                </div>

                <ArrowRight
                  className="w-4 h-4 text-slate-300 shrink-0"
                  aria-hidden="true"
                />

                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                    <Cloud
                      className="w-3.5 h-3.5 text-emerald-600 shrink-0"
                      aria-hidden="true"
                    />
                    <span className="truncate">CSP</span>
                  </div>
                  <div className="text-xs sm:text-sm font-semibold text-emerald-700 tabular-nums truncate">
                    {formatINR(totalDisbursedNum)}
                  </div>
                  <div className="text-[11px] text-slate-400 truncate">
                    {mr ? "वितरित" : "Disbursed"}
                  </div>
                </div>
              </div>
            </section>
          )}
        </div>

        {/* Right Column: Recent Governance Activity */}
        <section className="lg:col-span-6 space-y-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200/80">
            <h2 className="text-sm font-semibold text-[#190e09]">
              {t("dashboard.recentActivity")}
            </h2>
            <Link
              href="/dashboard/requisitions"
              className="text-xs font-medium text-[#b94700] hover:text-[#8f3800] inline-flex items-center gap-1 transition-colors"
            >
              {t("dashboard.goToRequisitions")}
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>
          {loading ? (
            <RowsPlaceholder rows={4} />
          ) : requisitions.length === 0 ? (
            <p className="text-sm text-slate-500 py-8 text-center">
              {t("common.noRecords")}
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {requisitions.slice(0, 6).map((r) => (
                <Link
                  key={r.id}
                  href={`/dashboard/requisitions?status=${r.status}`}
                  className="group py-3.5 flex flex-col items-start sm:flex-row sm:items-center justify-between gap-2 text-sm hover:bg-[#faf9f7] -mx-2 px-2 rounded-lg transition-colors"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="font-medium text-[#190e09] group-hover:text-[#b94700] transition-colors sm:truncate">
                      <span className="font-semibold text-slate-400 mr-2 text-xs tabular-nums">
                        {r.requisitionNo}
                      </span>
                      {r.title}
                    </div>
                    <div className="text-xs text-slate-500 tabular-nums">
                      <span className="font-medium text-slate-700">
                        {formatINR(r.grandTotal)}
                      </span>{" "}
                      <span className="text-slate-300 mx-1">·</span>
                      {formatDate(r.createdAt, locale)}
                    </div>
                  </div>
                  <div className="shrink-0">
                    <StatusBadge status={r.status} />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
