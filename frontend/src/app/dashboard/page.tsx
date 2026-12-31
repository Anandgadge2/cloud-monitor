"use client";

import { can, canVisit } from "@/lib/access";
import React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import {
  ArrowRight,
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
import { KpiCard, KpiGrid } from "@/components/ui/KpiCard";
import { useDashboardUser } from "@/components/layout/DashboardShell";
import {
  summaryPath,
  useResource,
  Retry,
} from "@/components/dashboard/queries";
import { Skeleton } from "@/components/ui/Skeleton";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { GettingStartedCard } from "@/components/ui/GettingStartedCard";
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

  const queue = [
    ...(can(user, "requisitions:create") ? ["DRAFT"] : []),
    ...(can(user, "requisitions:dept_review", "requisitions:dept_approve") ? ["SUBMITTED_TO_APPROVING_AUTH"] : []),
    ...(can(user, "requisitions:tech_review") ? ["DEPT_APPROVED"] : []),
    ...(can(user, "quotations:submit") ? ["RECOMMENDED_TO_CSP"] : []),
    ...(can(user, "quotations:approve") ? ["QUOTATION_SUBMITTED"] : []),
    ...(can(user, "workorders:issue") ? ["QUOTATION_ACCEPTED"] : []),
    ...(can(user, "invoices:verify") && (user.departmentId || user.role === "MAHAIT_ADMIN") ? ["INVOICE_SUBMITTED", "MATCHED"] : []),
    ...(can(user, "invoices:verify") && !user.departmentId ? ["DELIVERY_CONFIRMED"] : []),
    ...(can(user, "invoices:leg1_remit") ? ["APPROVED_FOR_PAYMENT"] : []),
    ...(can(user, "invoices:leg2_disburse") ? ["DEPT_PAID_TO_MAHAIT"] : []),
  ];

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

  const alerts = ([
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
  ] as const).filter(([, , href]) => canVisit(user, href));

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
          ? "/dashboard/payments"
          : "/dashboard/onboarding/projects",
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
            ? "देयक इतिहास"
            : "Payment history"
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
  ].filter(card => can(user, card.href.includes("projects") ? "projects:read" : card.href.includes("payments") ? "invoices:read" : "requisitions:read"));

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
          {canVisit(user, "/dashboard/requisitions") && (
          <Link
            href="/dashboard/requisitions"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#190e09] hover:bg-[#b94700] text-white text-sm font-medium transition-colors"
          >
            <FileCheck2 className="w-4 h-4" aria-hidden="true" />
            {t("dashboard.goToRequisitions")}
          </Link>)}
          {canVisit(user, "/dashboard/payments") && (
          <Link
            href="/dashboard/payments"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-[#190e09] bg-white border border-slate-300/80 hover:border-[#b94700]/50 hover:bg-orange-50/40 text-sm font-medium transition-colors"
          >
            <CreditCard className="w-4 h-4 text-slate-500" aria-hidden="true" />
            {t("dashboard.goToPayments")}
          </Link>)}
        </div>
      </header>

      {/* Role-Specific Step-by-Step Quick Start (dismissible) */}
      <GettingStartedCard
        user={user}
        progress={{
          hasDepartments: projects.length > 0,
          hasProjects: projects.length > 0,
          hasProviders: totalDisbursedNum > 0 || requisitions.length > 0,
          hasRequisitions: (summary.activeRequisitions ?? requisitions.length) > 0,
          hasWorkOrders: (summary.issuedWorkOrders ?? 0) > 0,
          hasInvoices:
            (summary.pendingLeg1Count ?? 0) + (summary.pendingLeg2Count ?? 0) > 0 ||
            totalDisbursedNum > 0,
          hasDisbursed: totalDisbursedNum > 0,
        }}
      />

      {/* Aligned KPI Cards — shared ledger component across the portal */}
      <div>
        {overview.isError && <Retry retry={overview.refetch} />}
        <KpiGrid label="Key metrics">
          {kpiItems.map((card) => (
            <KpiCard
              key={card.label}
              href={card.href}
              label={card.label}
              value={overview.data ? card.value : loading ? "" : "—"}
              sub={overview.data ? card.sub : undefined}
              dot={card.dot}
              icon={card.icon}
              loading={!overview.data && loading}
            />
          ))}
        </KpiGrid>
      </div>

      {/* Action Queue Strip — clean tonal emphasis */}
      {(queue.length > 0 || can(user, "usage:submit")) && (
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
          {can(user, "usage:submit") && (
            <Link
              href="/dashboard/operations"
              className="text-xs font-semibold text-[#b94700] underline underline-offset-4 px-2"
            >
              {mr ? "वापर नोंदवा" : "Payment history"}
            </Link>
          )}
        </div>
      </section>)}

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
          {can(user, "projects:read") && (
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
                  className="h-2.5 w-full rounded-none bg-slate-200/80 overflow-hidden flex"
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
                      <span className="w-2 h-2 rounded-none bg-[#b94700]" />
                      {mr ? "वापरलेला निधी" : "Utilized"}
                    </div>
                    <div className="text-sm font-semibold text-[#190e09] tabular-nums">
                      {formatINR(totalUtilizedNum)}
                    </div>
                  </div>
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                      <span className="w-2 h-2 rounded-none bg-amber-400" />
                      {mr ? "प्रलंबित Leg 1" : "Pending Leg 1"}
                    </div>
                    <div className="text-sm font-semibold text-[#190e09] tabular-nums">
                      {formatINR(pendingLeg1Num)}
                    </div>
                  </div>
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                      <span className="w-2 h-2 rounded-none bg-slate-300" />
                      {mr ? "शिल्लक" : "Available"}
                    </div>
                    <div className="text-sm font-semibold text-emerald-700 tabular-nums">
                      {formatINR(totalRemainingNum)}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {loading && !overview.data && (
              <div className="space-y-3" aria-hidden="true">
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
            )}

            {/* Project Rows */}
            <div className="pt-2">
              {loading ? (
                <div className="space-y-4 py-1" aria-hidden="true">
                  {[0, 1, 2].map((i) => (
                    <div key={i} className="space-y-2">
                      <div className="flex items-center justify-between gap-4">
                        <Skeleton className="h-3.5 w-1/2" />
                        <Skeleton className="h-3.5 w-24" />
                      </div>
                      <Skeleton className="h-1.5 w-full" />
                    </div>
                  ))}
                </div>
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
                        <div className="h-1.5 rounded-none bg-slate-200/80 overflow-hidden">
                          <div
                            className={`h-full rounded-none ${barColor} transition-all duration-500`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>)}

          {/* Compact Two-Leg Payment Pipeline — core portal story without boxes */}
          {can(user, "invoices:read") && (
            <section className="space-y-4">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200/80">
                <div>
                  <h2 className="text-sm font-semibold text-[#190e09]">
                    {mr ? "दोन-टप्पे पेमेंट प्रवाह" : "Two-Leg Payment Flow"}
                  </h2>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {mr
                      ? "टप्पा १: विभाग महाआयटीला एकूण रक्कम देतो · टप्पा २: महाआयटी ४% TDS वजा करून CSP ला देते"
                      : "Leg 1: Dept pays MahaIT full amount · Leg 2: MahaIT deducts 4% TDS & pays CSP"}
                  </p>
                </div>
                <Link
                  href="/dashboard/payments"
                  className="text-xs font-medium text-[#b94700] hover:text-[#8f3800] inline-flex items-center gap-1 transition-colors shrink-0"
                >
                  {mr ? "लेजर उघडा" : "View Ledger"}
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr_auto_1fr] items-start sm:items-center gap-3 py-1">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                    <Building2
                      className="w-3.5 h-3.5 text-slate-400 shrink-0"
                      aria-hidden="true"
                    />
                    <span className="leading-snug break-words">Dept</span>
                  </div>
                  <div className="text-xs sm:text-sm font-semibold text-[#190e09] tabular-nums leading-snug break-words">
                    {formatINR(pendingLeg1Num)}
                  </div>
                  <div className="text-[11px] text-slate-400 leading-snug break-words">
                    {mr ? "Leg 1 प्रलंबित" : "Leg 1 due"}
                  </div>
                </div>

                <ArrowRight
                  className="hidden sm:block w-4 h-4 text-slate-300 shrink-0"
                  aria-hidden="true"
                />

                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                    <Landmark
                      className="w-3.5 h-3.5 text-[#b94700] shrink-0"
                      aria-hidden="true"
                    />
                    <span className="leading-snug break-words">MahaIT</span>
                  </div>
                  <div className="text-xs sm:text-sm font-semibold text-[#190e09] tabular-nums leading-snug break-words">
                    {formatINR(pendingLeg2Num)}
                  </div>
                  <div className="text-[11px] text-slate-400 leading-snug break-words">
                    {mr ? "Leg 2 प्रलंबित" : "Leg 2 due"}
                  </div>
                </div>

                <ArrowRight
                  className="hidden sm:block w-4 h-4 text-slate-300 shrink-0"
                  aria-hidden="true"
                />

                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                    <Cloud
                      className="w-3.5 h-3.5 text-emerald-600 shrink-0"
                      aria-hidden="true"
                    />
                    <span className="leading-snug break-words">CSP</span>
                  </div>
                  <div className="text-xs sm:text-sm font-semibold text-emerald-700 tabular-nums leading-snug break-words">
                    {formatINR(totalDisbursedNum)}
                  </div>
                  <div className="text-[11px] text-slate-400 leading-snug break-words">
                    {mr ? "वितरित" : "Disbursed"}
                  </div>
                </div>
              </div>
            </section>
          )}
        </div>

        {/* Right Column: Recent Governance Activity */}
        {can(user, "requisitions:read") && (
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
            <div className="divide-y divide-slate-100" aria-hidden="true">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="py-3.5 flex items-center justify-between gap-4">
                  <div className="space-y-2 flex-1 min-w-0">
                    <Skeleton className={i % 2 === 0 ? "h-4 w-3/4" : "h-4 w-3/5"} />
                    <Skeleton className="h-3 w-1/3" />
                  </div>
                  <Skeleton shape="pill" className="h-5 w-24 shrink-0" />
                </div>
              ))}
            </div>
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
        </section>)}
      </div>
    </div>
  );
}
