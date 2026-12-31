"use client";

import { can } from "@/lib/access";
import React, { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  Printer,
  Search,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { usePagedList } from "@/components/dashboard/PagedList";
import { useDashboardUser } from "@/components/layout/DashboardShell";
import {
  pageSize,
  Retry,
  useResource,
} from "@/components/dashboard/queries";
import { TableRowsSkeleton } from "@/components/ui/Skeleton";
import {
  formatCompactINR,
  VerticalColumnChart,
} from "@/components/analytics/EnterpriseCharts";
import { KpiCard, KpiGrid } from "@/components/ui/KpiCard";
import {
  formatRecordId,
  RecordDetailsModal,
  RecordIdButton,
  ViewEyeButton,
} from "@/components/ui/RecordDetailsModal";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { SmoothTabs, SmoothTabPanel } from "@/components/ui/SmoothTabs";
import { daysSince, formatDateTime, formatINR } from "@/lib/utils";
import { apiFetch } from "@/lib/api";
import { useAppLocale } from "@/i18n/LocaleProvider";
import type { AuditLogRecord, InvoiceRecord } from "@/types/portal";

type AuditTab = "aging" | "logs" | "reports";
type AgingBucket = "ALL" | "0_15" | "16_30" | "31_60" | "60_PLUS";

type AnalyticsRow = {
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
  monthlyEstimate?: string | null;
};

const BUCKET_META: Array<{
  key: Exclude<AgingBucket, "ALL">;
  labelKey: string;
  sla: string;
  slaMr: string;
  color: string;
  dot: string;
}> = [
  {
    key: "0_15",
    labelKey: "audit.aging0to15",
    sla: "Healthy",
    slaMr: "नियंत्रणात",
    color: "#059669",
    dot: "bg-emerald-600",
  },
  {
    key: "16_30",
    labelKey: "audit.aging16to30",
    sla: "Monitor",
    slaMr: "निरीक्षण",
    color: "#0284c7",
    dot: "bg-sky-600",
  },
  {
    key: "31_60",
    labelKey: "audit.aging31to60",
    sla: "Escalate",
    slaMr: "तातडीचे",
    color: "#d97706",
    dot: "bg-amber-500",
  },
  {
    key: "60_PLUS",
    labelKey: "audit.aging60Plus",
    sla: "Critical",
    slaMr: "गंभीर",
    color: "#e11d48",
    dot: "bg-rose-600",
  },
];

export default function AuditPage() {
  const t = useTranslations();
  const { locale } = useAppLocale();
  const mr = locale === "mr";
  const { user } = useDashboardUser();

  const canViewLogs = can(user, "audit:read");
  const canViewReports = can(user, "reports:read");
  const [selectedTab, setActiveTab] = useState<AuditTab>("aging");
  const activeTab = !canViewReports ? "logs" : selectedTab === "logs" && !canViewLogs ? "aging" : selectedTab;
  const [searchQuery, setSearchQuery] = useState("");
  const [bucketFilter, setBucketFilter] = useState<AgingBucket>("ALL");
  const [actionFilter, setActionFilter] = useState("");
  const [entityFilter, setEntityFilter] = useState("");
  const [exporting, setExporting] = useState<string | null>(null);
  const [exportError, setExportError] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState<InvoiceRecord | null>(
    null,
  );
  const [selectedLog, setSelectedLog] = useState<AuditLogRecord | null>(null);

  const report = useResource<Record<string, number>>(
    canViewReports ? "/api/reports/pending-payments?view=buckets" : null,
  );
  const analyticsQuery = useResource<{ rows: AnalyticsRow[] }>(canViewReports && activeTab === "reports" ? "/api/analytics" : null);

  const aging = usePagedList<InvoiceRecord>(
    activeTab === "aging" ? "/api/reports/pending-payments" : null,
    "pendingInvoices",
    searchQuery,
    bucketFilter,
  );
  const filteredPending = aging.items;

  const logs = usePagedList<AuditLogRecord>(
    canViewLogs && activeTab === "logs" ? "/api/audit-logs" : null,
    "auditLogs",
    actionFilter,
    "ALL",
    entityFilter,
  );
  const filteredLogs = logs.items;

  const totalPendingCount = useMemo(() => {
    const d = report.data;
    if (!d) return 0;
    return (
      (d["0_15"] ?? 0) +
      (d["16_30"] ?? 0) +
      (d["31_60"] ?? 0) +
      (d["60_PLUS"] ?? 0)
    );
  }, [report.data]);

  const overdueCount = (report.data?.["31_60"] ?? 0) + (report.data?.["60_PLUS"] ?? 0);

  const pageExposure = useMemo(() => {
    let gross = 0;
    let net = 0;
    for (const inv of filteredPending) {
      gross += Number(inv.grossAmount || 0);
      net += Number(inv.netPayableToCsp || 0);
    }
    return { gross, net };
  }, [filteredPending]);

  const chartData = useMemo(
    () =>
      BUCKET_META.map((b) => ({
        key: b.key,
        label: b.key === "60_PLUS" ? "60+ d" : b.key.replace("_", "–") + " d",
        subtitle: mr ? b.slaMr : b.sla,
        value: report.data?.[b.key] ?? 0,
        color: b.color,
      })),
    [report.data, mr],
  );

  const exportAgingWorkbook = async () => {
    setExporting("aging");
    setExportError(false);
    try {
      const XLSX = await import("xlsx");
      const MAX_CLIENT_ROWS = 2000;
      const safeCell = (v: unknown) => {
        const s = String(v ?? "");
        return /^\s*[=+\-@\t\r]/.test(s) ? `'${s}` : s;
      };
      const records: InvoiceRecord[] = [];
      const params = new URLSearchParams({
        limit: "100",
        q: searchQuery.trim(),
      });
      if (bucketFilter !== "ALL") params.set("bucket", bucketFilter);
      for (let page = 1; page <= 20; page++) {
        params.set("page", String(page));
        const res = await apiFetch("/api/reports/pending-payments?" + params);
        if (!res.ok) throw Error();
        const { data } = await res.json();
        records.push(...data.pendingInvoices);
        if (!data.pagination?.hasMore || records.length >= MAX_CLIENT_ROWS)
          break;
      }

      const summaryRows = BUCKET_META.map((b) => ({
        AgingBucket: b.key === "60_PLUS" ? "60+ days" : `${b.key.replace("_", "-")} days`,
        SLACategory: b.sla,
        PendingInvoices: report.data?.[b.key] ?? 0,
        SharePercent:
          totalPendingCount > 0
            ? `${(((report.data?.[b.key] ?? 0) / totalPendingCount) * 100).toFixed(1)}%`
            : "0.0%",
      }));

      const detailRows = records.slice(0, MAX_CLIENT_ROWS).map((inv) => ({
        InvoiceNo: safeCell(inv.invoiceNo),
        WorkOrderNo: safeCell(inv.workOrder?.workOrderNo || ""),
        CSP: safeCell(inv.cloudProvider?.name || ""),
        GrossAmountINR: inv.grossAmount,
        NetPayableINR: inv.netPayableToCsp,
        Status: safeCell(inv.status),
        AgingDays: daysSince(inv.createdAt),
        Leg1Ref: safeCell(inv.deptPaymentRef || ""),
        Leg2Ref: safeCell(inv.mahaitDisbursementRef || ""),
      }));

      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(summaryRows),
        "SLA_Summary",
      );
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(detailRows),
        "Pending_Payment_Aging",
      );
      XLSX.writeFile(wb, "mahait-pending-payment-aging.xlsx");
    } catch {
      setExportError(true);
    } finally {
      setExporting(null);
    }
  };

  const exportLogsWorkbook = async () => {
    setExporting("logs");
    setExportError(false);
    try {
      const XLSX = await import("xlsx");
      const MAX_CLIENT_ROWS = 2000;
      const safeCell = (v: unknown) => {
        const s = String(v ?? "");
        return /^\s*[=+\-@\t\r]/.test(s) ? `'${s}` : s;
      };
      const all: AuditLogRecord[] = [];
      const params = new URLSearchParams({
        view: "list",
        limit: "100",
        action: actionFilter.trim(),
        entitySearch: entityFilter.trim(),
      });
      let pages = 1;
      for (let page = 1; page <= Math.min(pages, 20); page++) {
        params.set("page", String(page));
        const res = await apiFetch("/api/audit-logs?" + params);
        if (!res.ok) throw Error();
        const { data } = await res.json();
        if (page === 1) pages = data.pagination.totalPages;
        all.push(...data.auditLogs);
        if (all.length >= MAX_CLIENT_ROWS) break;
      }
      const rows = all.slice(0, MAX_CLIENT_ROWS).map((l) => ({
        Timestamp: l.createdAt,
        ActorEmail: safeCell(l.actorEmail || ""),
        ActorRole: safeCell(l.actorRole || ""),
        Action: safeCell(l.action),
        EntityType: safeCell(l.entityType),
        EntityId: safeCell(l.entityId),
        IPAddress: safeCell(l.ipAddress || ""),
      }));
      const ws = XLSX.utils.json_to_sheet(rows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "AuditLogs");
      XLSX.writeFile(wb, "mahait-immutable-audit-logs.xlsx");
    } catch {
      setExportError(true);
    } finally {
      setExporting(null);
    }
  };

  const exportAnalyticsWorkbook = async () => {
    setExporting("analytics");
    setExportError(false);
    try {
      const XLSX = await import("xlsx");
      let rows = analyticsQuery.data?.rows;
      if (!rows) {
        const res = await apiFetch("/api/analytics");
        if (!res.ok) throw Error();
        const json = await res.json();
        rows = json.data?.rows ?? [];
      }
      const safeCell = (v: unknown) => {
        const s = String(v ?? "");
        return /^\s*[=+\-@\t\r]/.test(s) ? `'${s}` : s;
      };
      const formatted = (rows ?? []).map((r) => ({
        Department: safeCell(r.department),
        Project: safeCell(r.project),
        Code: safeCell(r.code),
        Provider: safeCell(r.provider),
        CommittedINR: r.committed,
        UsageBeforeTaxINR: r.used,
        BilledINR: r.billed,
        DisbursedINR: r.paid,
        UnsettledInvoices: r.pending,
        ZeroUseReports: r.idle,
        MonthlyEstimateINR: r.monthlyEstimate ?? "",
      }));
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(formatted),
        "Project_Spending",
      );
      XLSX.writeFile(wb, "mahait-project-spending-report.xlsx");
    } catch {
      setExportError(true);
    } finally {
      setExporting(null);
    }
  };

  const handlePrimaryExport = () => {
    if (activeTab === "logs") void exportLogsWorkbook();
    else if (activeTab === "reports") void exportAnalyticsWorkbook();
    else void exportAgingWorkbook();
  };

  const handleServerCsvExport = async () => {
    if (user.id.startsWith("demo-") || activeTab === "reports") return;
    setExporting(activeTab === "logs" ? "logs" : "aging");
    setExportError(false);
    try {
      const endpoint =
        activeTab === "logs"
          ? "/api/audit-logs/export?" +
            new URLSearchParams({
              action: actionFilter.trim(),
              entitySearch: entityFilter.trim(),
            }).toString()
          : "/api/reports/pending-payments/export?" +
            new URLSearchParams({
              q: searchQuery.trim(),
              ...(bucketFilter !== "ALL" ? { bucket: bucketFilter } : {}),
            }).toString();
      const res = await apiFetch(endpoint);
      if (!res.ok) throw Error();
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download =
        activeTab === "logs"
          ? "mahait-audit-logs.csv"
          : "mahait-pending-payment-aging.csv";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setExportError(true);
    } finally {
      setExporting(null);
    }
  };

  const ageBadge = (days: number) => {
    if (days <= 15)
      return "bg-emerald-50 text-emerald-700 border-emerald-200";
    if (days <= 30) return "bg-sky-50 text-sky-700 border-sky-200";
    if (days <= 60) return "bg-amber-50 text-amber-800 border-amber-200";
    return "bg-rose-50 text-rose-700 border-rose-200";
  };

  if (!canViewLogs && !canViewReports) return null;

  return (
    <div className="space-y-6">
      {/* Enterprise Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#b94700] mb-1">
            <FileSpreadsheet className="w-3.5 h-3.5" />
            {mr ? "एंटरप्राइझ अहवाल आणि लेखापरीक्षण" : "Enterprise Reports & Audit Center"}
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#190e09]">
            {t("audit.title")}
          </h1>
          <p className="text-sm text-slate-500 mt-1">{t("audit.subtitle")}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-slate-200 bg-white hover:border-slate-300 text-slate-700 text-xs font-semibold cursor-pointer transition-colors"
          >
            <Printer className="w-3.5 h-3.5" />
            {mr ? "प्रिंट / PDF" : "Print / PDF"}
          </button>
          {!user.id.startsWith("demo-") && activeTab !== "reports" && (
            <button
              type="button"
              disabled={!!exporting}
              onClick={handleServerCsvExport}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-slate-200 bg-white hover:border-slate-300 disabled:opacity-50 text-slate-700 text-xs font-semibold cursor-pointer transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              {mr ? "CSV निर्यात (10k)" : "Export CSV (max 10k)"}
            </button>
          )}
          <button
            type="button"
            disabled={
              !!exporting ||
              (activeTab === "aging"
                ? aging.loading || aging.failed
                : activeTab === "logs"
                  ? logs.loading || logs.failed
                  : false)
            }
            onClick={handlePrimaryExport}
            className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-[#b94700] hover:bg-[#8f3800] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer shadow-xs transition-colors"
          >
            <Download className="w-4 h-4" />
            {exporting ? t("common.loading") : t("common.exportExcel")}
          </button>
        </div>
      </div>

      {exportError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-800"
        >
          {locale === "mr" ? "निर्यात अयशस्वी. पुन्हा प्रयत्न करा." : "Export failed. Please retry."}
        </div>
      )}

      {user.role === "AUDITOR" && (
        <div className="rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-xs font-semibold text-indigo-800 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          {t("audit.readOnlyBanner")}
        </div>
      )}

      {/* Tabs */}
      <SmoothTabs
        layoutId="auditActiveTab"
        activeKey={activeTab}
        onChange={setActiveTab}
        tabs={[
          {
            key: "aging" as AuditTab,
            label: t("audit.tabAging"),
            icon: Clock,
          },
          ...(canViewLogs
            ? [
                {
                  key: "logs" as AuditTab,
                  label: t("audit.tabAuditLogs"),
                  icon: ShieldAlert,
                },
              ]
            : []),
          {
            key: "reports" as AuditTab,
            label: mr ? "अहवाल डाउनलोड" : "Report Builder",
            icon: BarChart3,
          },
        ].filter(tab => canViewReports || tab.key === "logs")}
      />

      {canViewReports && report.isError && <Retry retry={() => void report.refetch()} />}

      <SmoothTabPanel panelKey={activeTab}>
        {activeTab === "aging" && (
          <div className="space-y-6">
            {/* Clickable SLA Aging Buckets */}
            <KpiGrid label="Aging buckets">
              {BUCKET_META.map((b) => {
                const count = report.data?.[b.key];
                const share =
                  totalPendingCount > 0 && count != null
                    ? `${((count / totalPendingCount) * 100).toFixed(0)}% of pending`
                    : undefined;
                const selected = bucketFilter === b.key;
                return (
                  <KpiCard
                    key={b.key}
                    label={t(b.labelKey)}
                    value={count ?? "—"}
                    sub={share ?? (mr ? b.slaMr : b.sla)}
                    tag={mr ? b.slaMr : b.sla}
                    dot={b.dot}
                    icon={Clock}
                    active={selected}
                    loading={report.isPending}
                    onClick={() => setBucketFilter(selected ? "ALL" : b.key)}
                  />
                );
              })}
            </KpiGrid>

            {/* Visual Aging Distribution Chart + SLA Exposure Summary */}
            <div className="grid lg:grid-cols-12 gap-5">
              <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-[#190e09]">
                      {mr ? "प्रलंबित चलने कालावधी वितरण" : "Pending Payment Aging Distribution"}
                    </h2>
                    <p className="text-xs text-slate-500">
                      {mr
                        ? "फिल्टर करण्यासाठी कोणत्याही स्तंभावर क्लिक करा."
                        : "Click any aging bar to filter the invoice ledger below."}
                    </p>
                  </div>
                  {bucketFilter !== "ALL" && (
                    <button
                      type="button"
                      onClick={() => setBucketFilter("ALL")}
                      className="text-[11px] font-semibold text-[#b94700] hover:underline cursor-pointer"
                    >
                      {mr ? "सर्व पहा" : "Clear filter"}
                    </button>
                  )}
                </div>
                <VerticalColumnChart
                  data={chartData}
                  selectedKey={bucketFilter}
                  onSelect={(key) => {
                    const next = key as AgingBucket;
                    setBucketFilter(bucketFilter === next ? "ALL" : next);
                  }}
                  height={175}
                />
              </div>

              <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <h2 className="text-sm font-bold text-[#190e09]">
                    {mr ? "SLA जोखीम आणि प्रलंबित रक्कम" : "SLA Risk & Exposure Snapshot"}
                  </h2>

                  {/* Proportional Stacked SLA Bar */}
                  <div className="h-3.5 rounded-full bg-slate-100 overflow-hidden flex">
                    {totalPendingCount > 0 &&
                      BUCKET_META.map((b) => {
                        const c = report.data?.[b.key] ?? 0;
                        const w = (c / totalPendingCount) * 100;
                        if (w <= 0) return null;
                        return (
                          <div
                            key={b.key}
                            style={{ width: `${w}%`, backgroundColor: b.color }}
                            title={`${t(b.labelKey)}: ${c}`}
                          />
                        );
                      })}
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div className="rounded-xl bg-slate-50 border border-slate-100 p-3">
                      <div className="text-[11px] text-slate-500 font-medium">
                        {mr ? "एकूण प्रलंबित" : "Total Pending"}
                      </div>
                      <div className="text-xl font-bold font-mono text-[#190e09] mt-0.5">
                        {totalPendingCount}
                      </div>
                    </div>
                    <div
                      className={`rounded-xl border p-3 ${
                        overdueCount > 0
                          ? "bg-rose-50/70 border-rose-200"
                          : "bg-emerald-50/70 border-emerald-200"
                      }`}
                    >
                      <div className="text-[11px] text-slate-600 font-medium flex items-center gap-1">
                        {overdueCount > 0 ? (
                          <AlertTriangle className="w-3 h-3 text-rose-600" />
                        ) : (
                          <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                        )}
                        {mr ? "31+ दिवस विलंब" : "Overdue (31+ d)"}
                      </div>
                      <div className="text-xl font-bold font-mono text-[#190e09] mt-0.5">
                        {overdueCount}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl bg-[#faf9f7] border border-slate-200 p-3.5 space-y-1.5 text-xs">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {mr ? "सध्याच्या पृष्ठावरील रक्कम" : "Current Page Exposure"}
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600">{t("payments.grossAmount")}</span>
                    <span className="font-mono font-bold text-slate-900">
                      {formatCompactINR(pageExposure.gross)} ({formatINR(pageExposure.gross)})
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600">{t("payments.netPayable")}</span>
                    <span className="font-mono font-bold text-[#b94700]">
                      {formatCompactINR(pageExposure.net)} ({formatINR(pageExposure.net)})
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Search Bar */}
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t("common.searchPlaceholder")}
                  className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#b94700]"
                />
              </div>
              {bucketFilter !== "ALL" && (
                <button
                  type="button"
                  onClick={() => setBucketFilter("ALL")}
                  className="px-3 py-2 rounded-xl border border-orange-200 bg-orange-50 text-xs font-semibold text-[#b94700] hover:bg-orange-100 cursor-pointer"
                >
                  {t("common.all")}
                </button>
              )}
            </div>

            {/* Pending Invoices Table */}
            <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs overflow-x-auto">
              <table className="mobile-records w-full text-left text-xs">
                <thead className="text-slate-500 border-b border-slate-200 whitespace-nowrap">
                  <tr>
                    <th className="py-2 pr-3 w-14 text-center">{mr ? "अ.क्र." : "Sr. No."}</th>
                    <th className="py-2 pr-3">{t("payments.invoiceNo")}</th>
                    <th className="py-2 pr-3">{t("requisitions.workOrderNo")}</th>
                    <th className="py-2 pr-3">{t("onboarding.cspName")}</th>
                    <th className="py-2 pr-3 text-right">{t("payments.grossAmount")}</th>
                    <th className="py-2 pr-3 text-right">{t("payments.netPayable")}</th>
                    <th className="py-2 pr-3">{t("dashboard.avgAgingDays")}</th>
                    <th className="py-2 pr-3">{t("common.status")}</th>
                    <th className="py-2 text-center w-14">{mr ? "पहा" : "View"}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {aging.loading ? (
                    <TableRowsSkeleton rows={5} cols={9} />
                  ) : aging.failed ? null : filteredPending.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-8 text-center text-slate-500">
                        {t("common.noRecords")}
                      </td>
                    </tr>
                  ) : (
                    filteredPending.map((inv, idx) => {
                      const days = daysSince(inv.createdAt);
                      const serialNo = (aging.page - 1) * pageSize + idx + 1;
                      return (
                        <tr key={inv.id} className="hover:bg-slate-50/70">
                          <td data-label={mr ? "अ.क्र." : "Sr. No."} className="py-3 pr-3 text-center font-mono font-semibold text-slate-500 tabular-nums">
                            {serialNo}
                          </td>
                          <td data-label={t("payments.invoiceNo")} className="py-3 pr-3">
                            <RecordIdButton
                              idLabel={inv.invoiceNo}
                              onClick={() => setSelectedInvoice(inv)}
                            />
                          </td>
                          <td data-label={t("requisitions.workOrderNo")} className="py-3 pr-3 font-mono text-slate-700">
                            {inv.workOrder?.workOrderNo || "—"}
                          </td>
                          <td data-label={t("onboarding.cspName")} className="py-3 pr-3 text-slate-700">
                            {inv.cloudProvider?.name || "—"}
                          </td>
                          <td data-label={t("payments.grossAmount")} className="py-3 pr-3 text-right font-mono tabular-nums">
                            {formatINR(inv.grossAmount)}
                          </td>
                          <td data-label={t("payments.netPayable")} className="py-3 pr-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                            {formatINR(inv.netPayableToCsp)}
                          </td>
                          <td data-label={t("dashboard.avgAgingDays")} className="py-3 pr-3 font-mono">
                            <span
                              className={`inline-flex px-2 py-0.5 rounded-full border text-[11px] font-bold ${ageBadge(days)}`}
                            >
                              {days} {t("common.days")}
                            </span>
                          </td>
                          <td data-label={t("common.status")} className="py-3 pr-3">
                            <StatusBadge status={inv.status} />
                          </td>
                          <td data-label={mr ? "पहा" : "View"} className="py-3 text-center">
                            <ViewEyeButton
                              onClick={() => setSelectedInvoice(inv)}
                              label={`View details for ${inv.invoiceNo}`}
                            />
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
            {aging.controls}

            <RecordDetailsModal
              open={!!selectedInvoice}
              onClose={() => setSelectedInvoice(null)}
              icon={Clock}
              title={selectedInvoice?.invoiceNo ?? "Invoice Details"}
              subtitle={
                selectedInvoice?.workOrder?.workOrderNo
                  ? `Work Order: ${selectedInvoice.workOrder.workOrderNo}`
                  : undefined
              }
              sections={
                selectedInvoice
                  ? [
                      {
                        title: "Pending Invoice Summary",
                        icon: Clock,
                        fields: [
                          { label: "Invoice No", value: selectedInvoice.invoiceNo, mono: true },
                          { label: "Status", value: <StatusBadge status={selectedInvoice.status} /> },
                          { label: "Work Order No", value: selectedInvoice.workOrder?.workOrderNo || "—", mono: true },
                          { label: "Cloud Provider", value: selectedInvoice.cloudProvider?.name || "—" },
                          { label: "Gross Amount (Incl. GST)", value: formatINR(selectedInvoice.grossAmount), mono: true },
                          { label: "Net Payable to CSP", value: formatINR(selectedInvoice.netPayableToCsp), mono: true },
                          { label: "Leg 1 Ref (Dept → MahaIT)", value: selectedInvoice.deptPaymentRef || "Pending", mono: true },
                          { label: "Leg 2 Ref (MahaIT → CSP)", value: selectedInvoice.mahaitDisbursementRef || "Pending", mono: true },
                          { label: "Aging Days", value: `${daysSince(selectedInvoice.createdAt)} ${t("common.days")}` },
                          { label: "Submitted At", value: formatDateTime(selectedInvoice.createdAt, locale) },
                        ],
                      },
                    ]
                  : []
              }
            />
          </div>
        )}

        {activeTab === "logs" && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs flex flex-wrap items-center gap-2.5">
              <input
                placeholder={t("audit.filterAction")}
                value={actionFilter}
                onChange={(e) => setActionFilter(e.target.value)}
                className="flex-1 min-w-[200px] h-9 px-3 rounded-xl border border-slate-200 bg-slate-50/60 text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#b94700]"
              />
              <input
                placeholder={t("audit.filterEntity")}
                value={entityFilter}
                onChange={(e) => setEntityFilter(e.target.value)}
                className="flex-1 min-w-[200px] h-9 px-3 rounded-xl border border-slate-200 bg-slate-50/60 text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#b94700]"
              />
              {(actionFilter || entityFilter) && (
                <button
                  type="button"
                  onClick={() => {
                    setActionFilter("");
                    setEntityFilter("");
                  }}
                  className="h-9 px-3 rounded-xl border border-orange-200 bg-orange-50 text-xs font-semibold text-[#b94700] cursor-pointer"
                >
                  {mr ? "काढा" : "Clear"}
                </button>
              )}
            </div>

            <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs overflow-x-auto">
              <table className="mobile-records w-full text-left text-xs">
                <thead className="text-slate-500 border-b border-slate-200 whitespace-nowrap">
                  <tr>
                    <th className="py-2 pr-3 w-14 text-center">{mr ? "अ.क्र." : "Sr. No."}</th>
                    <th className="py-2 pr-3">{mr ? "नोंद आयडी" : "Log ID"}</th>
                    <th className="py-2 pr-3">{t("audit.timestamp")}</th>
                    <th className="py-2 pr-3">{t("audit.actor")}</th>
                    <th className="py-2 pr-3">{t("audit.role")}</th>
                    <th className="py-2 pr-3">{t("audit.action")}</th>
                    <th className="py-2 pr-3">{t("audit.entity")}</th>
                    <th className="py-2 pr-3">{t("audit.ipAddress")}</th>
                    <th className="py-2 text-center w-14">{mr ? "पहा" : "View"}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {logs.loading ? (
                    <TableRowsSkeleton rows={6} cols={9} />
                  ) : filteredLogs.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-8 text-center text-slate-500">
                        {t("common.noRecords")}
                      </td>
                    </tr>
                  ) : (
                    filteredLogs.map((log, idx) => {
                      const serialNo = (logs.page - 1) * pageSize + idx + 1;
                      const logCode = formatRecordId("LOG", log.id, serialNo - 1);
                      return (
                        <tr key={log.id} className="hover:bg-slate-50/70">
                          <td data-label={mr ? "अ.क्र." : "Sr. No."} className="py-2.5 pr-3 text-center font-mono font-semibold text-slate-500 tabular-nums">
                            {serialNo}
                          </td>
                          <td data-label={mr ? "नोंद आयडी" : "Log ID"} className="py-2.5 pr-3">
                            <RecordIdButton
                              idLabel={logCode}
                              onClick={() => setSelectedLog(log)}
                            />
                          </td>
                          <td data-label={t("audit.timestamp")} className="py-2.5 pr-3 whitespace-nowrap text-slate-500">
                            {formatDateTime(log.createdAt, locale)}
                          </td>
                          <td data-label={t("audit.actor")} className="py-2.5 pr-3 font-medium text-slate-900">
                            {log.actorEmail || "—"}
                          </td>
                          <td data-label={t("audit.role")} className="py-2.5 pr-3">
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-mono text-[10px] font-semibold">
                              {log.actorRole || "—"}
                            </span>
                          </td>
                          <td data-label={t("audit.action")} className="py-2.5 pr-3 font-mono font-semibold text-[#0f295c]">
                            {log.action}
                          </td>
                          <td data-label={t("audit.entity")} className="py-2.5 pr-3 font-mono text-slate-700">
                            {log.entityType} ({log.entityId.slice(0, 8)}…)
                          </td>
                          <td data-label={t("audit.ipAddress")} className="py-2.5 pr-3 font-mono text-slate-500">
                            {log.ipAddress || "—"}
                          </td>
                          <td data-label={mr ? "पहा" : "View"} className="py-2.5 text-center">
                            <ViewEyeButton
                              onClick={() => setSelectedLog(log)}
                              label={`View audit log ${logCode}`}
                            />
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
            {logs.controls}

            <RecordDetailsModal
              open={!!selectedLog}
              onClose={() => setSelectedLog(null)}
              icon={ShieldAlert}
              title={selectedLog ? formatRecordId("LOG", selectedLog.id) : "Audit Log"}
              subtitle={selectedLog?.action}
              sections={
                selectedLog
                  ? [
                      {
                        title: "Immutable Audit Event",
                        icon: ShieldAlert,
                        fields: [
                          { label: "Event ID", value: selectedLog.id, mono: true, fullWidth: true },
                          { label: "Action", value: selectedLog.action, mono: true },
                          { label: "Timestamp", value: formatDateTime(selectedLog.createdAt, locale) },
                          { label: "Actor Email", value: selectedLog.actorEmail || "—" },
                          { label: "Actor Role", value: selectedLog.actorRole || "—", mono: true },
                          { label: "Entity Type", value: selectedLog.entityType, mono: true },
                          { label: "Entity ID", value: selectedLog.entityId, mono: true },
                          { label: "IP Address", value: selectedLog.ipAddress || "—", mono: true },
                        ],
                      },
                    ]
                  : []
              }
            />
          </div>
        )}

        {activeTab === "reports" && (
          <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-5">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="w-10 h-10 rounded-xl bg-orange-50 text-[#b94700] flex items-center justify-center">
                  <Clock className="w-5 h-5" />
                </div>
                <h3 className="text-sm font-bold text-[#190e09]">
                  {mr ? "प्रलंबित देयके कालावधी अहवाल" : "Pending Payment Aging Workbook"}
                </h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  {mr
                    ? "दोन शीट्स: SLA सारांश आणि सर्व प्रलंबित चलनांचा तपशील."
                    : "Multi-sheet Excel workbook with SLA bucket summary (0–15d, 16–30d, 31–60d, 60+d) and full invoice aging ledger with Leg 1/Leg 2 references."}
                </p>
                <div className="text-[11px] font-mono text-slate-600 pt-1">
                  {totalPendingCount} pending invoices · .xlsx
                </div>
              </div>
              <button
                type="button"
                disabled={!!exporting}
                onClick={() => void exportAgingWorkbook()}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#b94700] hover:bg-[#8f3800] disabled:opacity-50 px-4 py-2.5 text-xs font-semibold text-white cursor-pointer"
              >
                <Download className="w-4 h-4" />
                {exporting === "aging" ? t("common.loading") : "Download Aging .xlsx"}
              </button>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="w-10 h-10 rounded-xl bg-slate-100 text-[#0f295c] flex items-center justify-center">
                  <BarChart3 className="w-5 h-5" />
                </div>
                <h3 className="text-sm font-bold text-[#190e09]">
                  {mr ? "प्रकल्प खर्च आणि वापर अहवाल" : "Project Spending & Analytics Report"}
                </h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  {mr
                    ? "विभाग, प्रकल्प आणि CSP नुसार करार मूल्य, वापर, चलन आणि मासिक अंदाज."
                    : "Consolidated portfolio spend report by department, project, and CSP including committed value, usage before tax, billed amount, net payouts, and 3-month run-rate."}
                </p>
                <div className="text-[11px] font-mono text-slate-600 pt-1">
                  {analyticsQuery.data?.rows?.length ?? "—"} project-CSP rows · .xlsx
                </div>
              </div>
              <button
                type="button"
                disabled={!!exporting}
                onClick={() => void exportAnalyticsWorkbook()}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#0f295c] hover:bg-[#17397d] disabled:opacity-50 px-4 py-2.5 text-xs font-semibold text-white cursor-pointer"
              >
                <Download className="w-4 h-4" />
                {exporting === "analytics" ? t("common.loading") : "Download Spend .xlsx"}
              </button>
            </div>

            {canViewLogs && (
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center">
                    <ShieldAlert className="w-5 h-5" />
                  </div>
                  <h3 className="text-sm font-bold text-[#190e09]">
                    {mr ? "अपरिवर्तनीय ऑडिट लॉग निर्यात" : "Immutable Audit Trail Export"}
                  </h3>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    {mr
                      ? "सर्व सुरक्षा आणि मंजुरी नोंदींची पूर्ण Excel निर्यात."
                      : "Complete chronological record of every action, actor role, entity ID, timestamp, and IP address for statutory compliance and CAG review."}
                  </p>
                  <div className="text-[11px] font-mono text-slate-600 pt-1">
                    Filtered by active log criteria · .xlsx
                  </div>
                </div>
                <button
                  type="button"
                  disabled={!!exporting}
                  onClick={() => void exportLogsWorkbook()}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 px-4 py-2.5 text-xs font-semibold text-white cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  {exporting === "logs" ? t("common.loading") : "Download Audit .xlsx"}
                </button>
              </div>
            )}
          </div>
        )}
      </SmoothTabPanel>
    </div>
  );
}
