"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { usePagedList } from "@/components/dashboard/PagedList";
import {
  Clock,
  Download,
  Search,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { useDashboardUser } from "@/components/layout/DashboardShell";
import { PortalLoader } from "@/components/ui/PortalLoader";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { daysSince, formatDateTime, formatINR } from "@/lib/utils";
import { apiFetch } from "@/lib/api";
import { useAppLocale } from "@/i18n/LocaleProvider";
import type { AuditLogRecord, InvoiceRecord } from "@/types/portal";

type AuditTab = "aging" | "logs";
type AgingBucket = "ALL" | "0_15" | "16_30" | "31_60" | "60_PLUS";

function matchBucket(days: number, bucket: AgingBucket): boolean {
  if (bucket === "ALL") return true;
  if (bucket === "0_15") return days <= 15;
  if (bucket === "16_30") return days > 15 && days <= 30;
  if (bucket === "31_60") return days > 30 && days <= 60;
  return days > 60;
}

export default function AuditPage() {
  const t = useTranslations();
  const { locale } = useAppLocale();
  const { user } = useDashboardUser();

  const [activeTab, setActiveTab] = useState<AuditTab>("aging");
  const [loading, setLoading] = useState(true);
  const [pendingInvoices, setPendingInvoices] = useState<InvoiceRecord[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [agingPage, setAgingPage] = useState(1);
  const [bucketFilter, setBucketFilter] = useState<AgingBucket>("ALL");
  const [actionFilter, setActionFilter] = useState("");
  const [entityFilter, setEntityFilter] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const repRes = await apiFetch("/api/reports/pending-payments").catch(
          () => null,
        );
        if (!active) return;

        if (repRes && repRes.ok) {
          const j = await repRes.json();
          setPendingInvoices(j.data?.pendingInvoices ?? []);
        } else {
          const invRes = await apiFetch("/api/invoices").catch(() => null);
          if (invRes && invRes.ok) {
            const j = await invRes.json();
            const list: InvoiceRecord[] = j.data?.invoices ?? [];
            setPendingInvoices(
              list.filter((i) => i.status !== "MAHAIT_DISBURSED_TO_CSP"),
            );
          }
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  const agingBuckets = useMemo(() => {
    const b = { d0_15: 0, d16_30: 0, d31_60: 0, d60Plus: 0 };
    for (const inv of pendingInvoices) {
      const days = daysSince(inv.createdAt);
      if (days <= 15) b.d0_15 += 1;
      else if (days <= 30) b.d16_30 += 1;
      else if (days <= 60) b.d31_60 += 1;
      else b.d60Plus += 1;
    }
    return b;
  }, [pendingInvoices]);

  const filteredPending = useMemo(() => {
    return pendingInvoices.filter((inv) => {
      const days = daysSince(inv.createdAt);
      if (!matchBucket(days, bucketFilter)) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          inv.invoiceNo.toLowerCase().includes(q) ||
          (inv.workOrder?.workOrderNo || "").toLowerCase().includes(q) ||
          (inv.cloudProvider?.name || "").toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [pendingInvoices, bucketFilter, searchQuery]);

  const logs = usePagedList<AuditLogRecord>(
    activeTab === "logs" ? "/api/audit-logs" : null,
    "auditLogs",
    actionFilter,
    "ALL",
    entityFilter,
  );
  const filteredLogs = logs.items;
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState(false);
  const exportExcel = async () => {
    setExporting(true);
    setExportError(false);
    try {
      const XLSX = await import("xlsx");
      if (activeTab === "aging") {
        const rows = filteredPending.map((inv) => ({
          InvoiceNo: inv.invoiceNo,
          WorkOrderNo: inv.workOrder?.workOrderNo || "",
          CSP: inv.cloudProvider?.name || "",
          GrossAmountINR: inv.grossAmount,
          NetPayableINR: inv.netPayableToCsp,
          Status: inv.status,
          AgingDays: daysSince(inv.createdAt),
          Leg1Ref: inv.deptPaymentRef || "",
          Leg2Ref: inv.mahaitDisbursementRef || "",
        }));
        const ws = XLSX.utils.json_to_sheet(rows);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "Pending_Payment_Aging");
        XLSX.writeFile(wb, "mahait-pending-payment-aging.xlsx");
      } else {
        const all: AuditLogRecord[] = [];
        const params = new URLSearchParams({
          view: "list",
          limit: "100",
          action: actionFilter.trim(),
          entitySearch: entityFilter.trim(),
        });
        let pages = 1;
        for (let page = 1; page <= pages; page++) {
          params.set("page", String(page));
          const res = await apiFetch("/api/audit-logs?" + params);
          if (!res.ok) throw Error();
          const { data } = await res.json();
          if (page === 1) pages = data.pagination.totalPages;
          all.push(...data.auditLogs);
        }
        const rows = all.map((l) => ({
          Timestamp: l.createdAt,
          ActorEmail: l.actorEmail || "",
          ActorRole: l.actorRole || "",
          Action: l.action,
          EntityType: l.entityType,
          EntityId: l.entityId,
          IPAddress: l.ipAddress || "",
        }));
        const ws = XLSX.utils.json_to_sheet(rows);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "AuditLogs");
        XLSX.writeFile(wb, "mahait-immutable-audit-logs.xlsx");
      }
    } catch {
      setExportError(true);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
            {t("audit.title")}
          </h1>
          <p className="text-sm text-slate-500 mt-1">{t("audit.subtitle")}</p>
        </div>

        <button
          type="button"
          disabled={
            exporting ||
            (activeTab === "aging" ? loading : logs.loading || logs.failed)
          }
          onClick={exportExcel}
          className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-[#b94700] hover:bg-[#8f3800] text-white text-xs font-semibold cursor-pointer shadow-xs"
        >
          <Download className="w-4 h-4" />
          {exporting ? t("common.loading") : t("common.exportExcel")}
        </button>
      </div>

      {exportError && (
        <p role="alert">
          {locale === "mr" ? "निर्यात अयशस्वी" : "Export failed. Please retry."}
        </p>
      )}
      {user.role === "AUDITOR" && (
        <div className="rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-xs font-semibold text-indigo-800 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          {t("audit.readOnlyBanner")}
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab("aging")}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
            activeTab === "aging"
              ? "bg-[#190e09] text-white shadow-sm"
              : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-100"
          }`}
        >
          <Clock className="w-4 h-4" />
          {t("audit.tabAging")}
        </button>
        {user.role !== "DEPT_APPROVING_AUTH" && (
          <button
            type="button"
            onClick={() => setActiveTab("logs")}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
              activeTab === "logs"
                ? "bg-[#190e09] text-white shadow-sm"
                : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-100"
            }`}
          >
            <ShieldAlert className="w-4 h-4" />
            {t("audit.tabAuditLogs")}
          </button>
        )}
      </div>

      {loading && activeTab === "aging" ? (
        <PortalLoader />
      ) : (
        <>
          {activeTab === "aging" && (
            <div className="space-y-6">
              {/* Clickable Aging Buckets */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  {
                    key: "0_15" as AgingBucket,
                    label: t("audit.aging0to15"),
                    count: agingBuckets.d0_15,
                    cls: "border-emerald-200 bg-emerald-50 text-emerald-900",
                  },
                  {
                    key: "16_30" as AgingBucket,
                    label: t("audit.aging16to30"),
                    count: agingBuckets.d16_30,
                    cls: "border-sky-200 bg-sky-50 text-sky-900",
                  },
                  {
                    key: "31_60" as AgingBucket,
                    label: t("audit.aging31to60"),
                    count: agingBuckets.d31_60,
                    cls: "border-amber-200 bg-amber-50 text-amber-900",
                  },
                  {
                    key: "60_PLUS" as AgingBucket,
                    label: t("audit.aging60Plus"),
                    count: agingBuckets.d60Plus,
                    cls: "border-rose-200 bg-rose-50 text-rose-900",
                  },
                ].map((b) => {
                  const selected = bucketFilter === b.key;
                  return (
                    <button
                      key={b.key}
                      type="button"
                      onClick={() => {
                        setAgingPage(1);
                        setBucketFilter(selected ? "ALL" : b.key);
                      }}
                      className={`text-left rounded-2xl border p-4 transition-all cursor-pointer ${b.cls} ${
                        selected
                          ? "ring-2 ring-blue-600 shadow-sm"
                          : "hover:shadow-xs"
                      }`}
                    >
                      <div className="text-xs font-semibold opacity-80">
                        {b.label}
                      </div>
                      <div className="text-2xl font-bold mt-1">{b.count}</div>
                    </button>
                  );
                })}
              </div>

              {/* Search Bar */}
              <div className="flex flex-wrap items-center gap-3">
                <div className="relative flex-1 min-w-[220px]">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => {
                      setAgingPage(1);
                      setSearchQuery(e.target.value);
                    }}
                    placeholder={t("common.searchPlaceholder")}
                    className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#b94700]"
                  />
                </div>
                {bucketFilter !== "ALL" && (
                  <button
                    type="button"
                    onClick={() => {
                      setAgingPage(1);
                      setBucketFilter("ALL");
                    }}
                    className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    {t("common.all")}
                  </button>
                )}
              </div>

              {/* Pending Invoices Table */}
              <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="text-slate-500 border-b border-slate-200 whitespace-nowrap">
                    <tr>
                      <th className="py-2 pr-3">{t("payments.invoiceNo")}</th>
                      <th className="py-2 pr-3">
                        {t("requisitions.workOrderNo")}
                      </th>
                      <th className="py-2 pr-3">{t("onboarding.cspName")}</th>
                      <th className="py-2 pr-3">{t("payments.grossAmount")}</th>
                      <th className="py-2 pr-3">{t("payments.netPayable")}</th>
                      <th className="py-2 pr-3">
                        {t("dashboard.avgAgingDays")}
                      </th>
                      <th className="py-2">{t("common.status")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredPending.length === 0 ? (
                      <tr>
                        <td
                          colSpan={7}
                          className="py-8 text-center text-slate-500"
                        >
                          {t("common.noRecords")}
                        </td>
                      </tr>
                    ) : (
                      filteredPending
                        .slice((agingPage - 1) * 25, agingPage * 25)
                        .map((inv) => (
                          <tr key={inv.id}>
                            <td className="py-3 pr-3 font-mono font-bold">
                              {inv.invoiceNo}
                            </td>
                            <td className="py-3 pr-3 font-mono">
                              {inv.workOrder?.workOrderNo || "—"}
                            </td>
                            <td className="py-3 pr-3">
                              {inv.cloudProvider?.name || "—"}
                            </td>
                            <td className="py-3 pr-3 font-mono">
                              {formatINR(inv.grossAmount)}
                            </td>
                            <td className="py-3 pr-3 font-mono font-semibold">
                              {formatINR(inv.netPayableToCsp)}
                            </td>
                            <td className="py-3 pr-3 font-mono">
                              {daysSince(inv.createdAt)} {t("common.days")}
                            </td>
                            <td className="py-3">
                              <StatusBadge status={inv.status} />
                            </td>
                          </tr>
                        ))
                    )}
                  </tbody>
                </table>
              </div>
              {filteredPending.length > 25 && (
                <div className="flex gap-3 justify-end items-center">
                  <button
                    className="pill"
                    disabled={agingPage === 1}
                    onClick={() => setAgingPage(agingPage - 1)}
                  >
                    {t("common.back")}
                  </button>
                  {agingPage}
                  <button
                    className="pill"
                    disabled={agingPage * 25 >= filteredPending.length}
                    onClick={() => setAgingPage(agingPage + 1)}
                  >
                    {t("common.next")}
                  </button>
                </div>
              )}
            </div>
          )}

          {activeTab === "logs" && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-3">
                <input
                  placeholder={t("audit.filterAction")}
                  value={actionFilter}
                  onChange={(e) => setActionFilter(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs min-w-[220px]"
                />
                <input
                  placeholder={t("audit.filterEntity")}
                  value={entityFilter}
                  onChange={(e) => setEntityFilter(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs min-w-[220px]"
                />
              </div>

              <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="text-slate-500 border-b border-slate-200 whitespace-nowrap">
                    <tr>
                      <th className="py-2 pr-3">{t("audit.timestamp")}</th>
                      <th className="py-2 pr-3">{t("audit.actor")}</th>
                      <th className="py-2 pr-3">{t("audit.role")}</th>
                      <th className="py-2 pr-3">{t("audit.action")}</th>
                      <th className="py-2 pr-3">{t("audit.entity")}</th>
                      <th className="py-2">{t("audit.ipAddress")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {logs.loading ? (
                      <tr>
                        <td colSpan={6}>{t("common.loading")}</td>
                      </tr>
                    ) : filteredLogs.length === 0 ? (
                      <tr>
                        <td
                          colSpan={6}
                          className="py-8 text-center text-slate-500"
                        >
                          {t("common.noRecords")}
                        </td>
                      </tr>
                    ) : (
                      filteredLogs.map((log) => (
                        <tr key={log.id}>
                          <td className="py-2.5 pr-3 whitespace-nowrap text-slate-500">
                            {formatDateTime(log.createdAt, locale)}
                          </td>
                          <td className="py-2.5 pr-3 font-medium">
                            {log.actorEmail || "—"}
                          </td>
                          <td className="py-2.5 pr-3 font-mono text-[11px]">
                            {log.actorRole || "—"}
                          </td>
                          <td className="py-2.5 pr-3 font-mono font-semibold text-blue-700">
                            {log.action}
                          </td>
                          <td className="py-2.5 pr-3 font-mono">
                            {log.entityType} ({log.entityId.slice(0, 8)}…)
                          </td>
                          <td className="py-2.5 font-mono text-slate-500">
                            {log.ipAddress || "—"}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              {logs.controls}
            </div>
          )}
        </>
      )}
    </div>
  );
}
