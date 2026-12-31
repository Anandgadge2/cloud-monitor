"use client";

import { can } from "@/lib/access";
import React, { useMemo, useState } from "react";
import Decimal from "decimal.js";
import {
  AlertCircle,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Clock,
  Copy,
  Database,
  Download,
  FileSpreadsheet,
  Info,
  LifeBuoy,
  Loader2,
  Plus,
  Receipt,
  Search,
  Send,
  Upload,
  X,
} from "lucide-react";
import { useToastFeedback } from "@/components/ui/ToastProvider";
import { useDashboardUser } from "@/components/layout/DashboardShell";
import { usePagedList } from "@/components/dashboard/PagedList";
import {
  useOptions,
  RowsPlaceholder,
  Retry,
} from "@/components/dashboard/queries";
import { KpiCard, KpiGrid } from "@/components/ui/KpiCard";
import { PageHelpBanner } from "@/components/ui/PageHelpBanner";
import { SmoothTabs, SmoothTabPanel } from "@/components/ui/SmoothTabs";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { apiFetch } from "@/lib/api";
import { serviceRows } from "@/lib/serviceSheet";
import { useAppLocale } from "@/i18n/LocaleProvider";
import { cn, formatDate, formatINR } from "@/lib/utils";
import type { PaymentLedgerStatus } from "@/types/portal";

type LineItem = {
  skuCode: string;
  serviceName: string;
  quantity: number;
  unitRate: string;
};

type Order = {
  id: string;
  workOrderNo: string;
  requisition?: {
    lineItems?: LineItem[];
  };
};

type Usage = {
  id: string;
  workOrder: Order;
  start: string;
  end: string;
  amount: string;
  items: { skuCode: string; quantity: string; amount: string }[];
  invoice?: { invoiceNo: string; status: PaymentLedgerStatus };
};

type Ticket = {
  id: string;
  workOrder: Order;
  subject: string;
  description: string;
  resolution?: string;
};

type TabKey = "usage" | "issues";
type UsageFilter = "ALL" | "UNBILLED" | "BILLED";
type TicketFilter = "ALL" | "OPEN" | "RESOLVED";

function toLocalDateStr(date: Date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getMonthRange(offsetMonths = 0) {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth() + offsetMonths, 1);
  const end = new Date(now.getFullYear(), now.getMonth() + offsetMonths + 1, 0);
  return { start: toLocalDateStr(start), end: toLocalDateStr(end) };
}

function MoneyValue({ amount }: { amount: string | number }) {
  const formatted = formatINR(amount);
  const dotIdx = formatted.lastIndexOf(".");
  if (dotIdx === -1) return <>{formatted}</>;
  return (
    <>
      <span>{formatted.slice(0, dotIdx)}</span>
      <span className="text-[0.68em] font-medium text-slate-500">
        {formatted.slice(dotIdx)}
      </span>
    </>
  );
}

function calcEstimate(
  items: { skuCode: string; quantity: string }[],
  lineItems: LineItem[] = [],
) {
  let total = new Decimal(0);
  const rows = items.map((row) => {
    const match = lineItems.find((li) => li.skuCode === row.skuCode);
    const rate = match ? new Decimal(match.unitRate || 0) : null;
    const qty = new Decimal(row.quantity || 0);
    const subtotal = rate
      ? qty.mul(rate).toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
      : null;
    if (subtotal) total = total.plus(subtotal);
    const overLimit = match ? qty.gt(match.quantity) : false;
    return {
      ...row,
      serviceName: match?.serviceName ?? null,
      maxQty: match?.quantity ?? null,
      unitRate: match?.unitRate ?? null,
      subtotal: subtotal ? subtotal.toFixed(2) : null,
      unknownSku: lineItems.length > 0 && !match,
      overLimit,
    };
  });
  return { rows, total: total.toFixed(2) };
}

function sharePct(part: number, total: number) {
  if (!total) return undefined;
  return `${Math.round((part / total) * 100)}%`;
}

export default function Operations() {
  const { user } = useDashboardUser();
  const { locale } = useAppLocale();
  const mr = locale === "mr";
  const tr = (en: string, mrText: string) => (mr ? mrText : en);

  const canUsage = can(user, "usage:read", "usage:submit");
  const canSupport = can(user, "support:read", "support:create", "support:manage");
  const [chosenTab, setTab] = useState<TabKey>("usage");
  const tab = canUsage && canSupport ? chosenTab : canUsage ? "usage" : "issues";
  const support = tab === "issues";

  const [formOpen, setFormOpen] = useState(true);
  const [usageFilter, setUsageFilter] = useState<UsageFilter>("ALL");
  const [ticketFilter, setTicketFilter] = useState<TicketFilter>("ALL");
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [copiedSku, setCopiedSku] = useState<string | null>(null);

  const [workOrderId, setWorkOrderId] = useState("");
  const [periodStart, setPeriodStart] = useState("");
  const [periodEnd, setPeriodEnd] = useState("");
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [issueSearch, setIssueSearch] = useState("");

  const [items, setItems] = useState<{ skuCode: string; quantity: string }[]>(
    [],
  );
  const [fileName, setFileName] = useState("");
  const [fileError, setFileError] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [resolutionMap, setResolutionMap] = useState<Record<string, string>>(
    {},
  );
  const [feedback, setFeedback] = useToastFeedback();

  const canCreate = can(user, support ? "support:create" : "usage:submit");

  const orders = useOptions<Order>(
    canCreate ? "/api/work-orders?view=options" : null,
    "workOrders",
  );
  const currentOrder = useMemo(
    () => orders.items.find((o) => o.id === workOrderId),
    [orders.items, workOrderId],
  );
  const currentLineItems = useMemo(
    () => currentOrder?.requisition?.lineItems ?? [],
    [currentOrder],
  );

  const usageList = usePagedList<Usage>(
    support ? null : "/api/usage",
    "usage",
    searchQuery,
  );
  const ticketList = usePagedList<Ticket>(
    support && canSupport ? "/api/tickets" : null,
    "tickets",
  );
  const activeView = support ? ticketList : usageList;

  const thisMonth = useMemo(() => getMonthRange(0), []);
  const lastMonth = useMemo(() => getMonthRange(-1), []);

  const periodError = useMemo(() => {
    if (!periodStart || !periodEnd) return null;
    if (periodEnd < periodStart) {
      return tr(
        "Period end date must be on or after the start date.",
        "अखेरीची तारीख सुरुवातीच्या तारखेनंतर किंवा समान असावी.",
      );
    }
    if (periodStart.slice(0, 7) !== periodEnd.slice(0, 7)) {
      return tr(
        "Start and end dates must be within the same calendar month.",
        "सुरुवात आणि अखेरच्या तारखा एकाच महिन्यात असाव्यात.",
      );
    }
    return null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [periodStart, periodEnd, mr]);

  const parsedPreview = useMemo(
    () => calcEstimate(items, currentLineItems),
    [items, currentLineItems],
  );

  const previewIssueCount = useMemo(
    () =>
      parsedPreview.rows.filter((r) => r.unknownSku || r.overLimit).length,
    [parsedPreview.rows],
  );
  const hasPreviewIssue = previewIssueCount > 0;

  const usageStats = useMemo(() => {
    const rows = usageList.items;
    const unbilled = rows.filter((r) => !r.invoice).length;
    const billed = rows.length - unbilled;
    const total = rows.reduce((sum, r) => sum + Number(r.amount || 0), 0);
    return { count: rows.length, unbilled, billed, total };
  }, [usageList.items]);

  const ticketStats = useMemo(() => {
    const rows = ticketList.items;
    const open = rows.filter((t) => !t.resolution).length;
    const resolved = rows.length - open;
    return { count: rows.length, open, resolved };
  }, [ticketList.items]);

  const filteredUsage = useMemo(() => {
    if (usageFilter === "UNBILLED") {
      return usageList.items.filter((u) => !u.invoice);
    }
    if (usageFilter === "BILLED") {
      return usageList.items.filter((u) => Boolean(u.invoice));
    }
    return usageList.items;
  }, [usageList.items, usageFilter]);

  const filteredTickets = useMemo(() => {
    const q = issueSearch.trim().toLowerCase();
    return ticketList.items.filter((t) => {
      if (ticketFilter === "OPEN" && t.resolution) return false;
      if (ticketFilter === "RESOLVED" && !t.resolution) return false;
      if (!q) return true;
      return (
        t.workOrder.workOrderNo.toLowerCase().includes(q) ||
        t.subject.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q)
      );
    });
  }, [ticketList.items, ticketFilter, issueSearch]);

  const isUsageExpanded = (id: string, idx: number) => {
    if (id in expandedIds) return expandedIds[id];
    return idx === 0;
  };

  const allUsageExpanded =
    filteredUsage.length > 0 &&
    filteredUsage.every((u, idx) => isUsageExpanded(u.id, idx));

  const toggleAllUsage = () => {
    const nextState = !allUsageExpanded;
    const map: Record<string, boolean> = {};
    filteredUsage.forEach((u) => {
      map[u.id] = nextState;
    });
    setExpandedIds(map);
  };

  const resetFile = () => {
    setItems([]);
    setFileName("");
    setFileError(null);
  };

  async function copySkuCode(skuCode: string) {
    try {
      await navigator.clipboard.writeText(skuCode);
      setCopiedSku(skuCode);
      window.setTimeout(() => {
        setCopiedSku((prev) => (prev === skuCode ? null : prev));
      }, 1500);
    } catch {
      // Clipboard API may be unavailable in restricted contexts
    }
  }

  async function handleFile(file?: File) {
    resetFile();
    setFeedback(null);
    if (!file) return;
    try {
      const rows = await serviceRows(file);
      const parsed = rows.map(([skuCode, quantity]) => ({
        skuCode: skuCode?.trim(),
        quantity: quantity?.trim(),
      }));
      if (
        parsed.some((x) => !x.skuCode || !/^\d+(\.\d{1,6})?$/.test(x.quantity))
      ) {
        throw Error(
          tr(
            "Invalid SKU code or quantity format. Use non-negative numbers.",
            "अवैध SKU कोड किंवा प्रमाण. शून्य किंवा धन संख्या वापरा.",
          ),
        );
      }
      setItems(parsed);
      setFileName(file.name);
    } catch (e) {
      setFileError(
        e instanceof Error
          ? e.message
          : tr("Invalid CSV or XLSX file.", "अवैध CSV किंवा XLSX फाइल."),
      );
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!workOrderId) return;
    if (!support && (periodError || !items.length)) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const endpoint = support ? "/api/tickets" : "/api/usage";
      const payload = support
        ? {
            workOrderId,
            subject: subject.trim(),
            description: description.trim(),
          }
        : {
            workOrderId,
            start: periodStart,
            end: periodEnd,
            items,
          };
      const res = await apiFetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || `Request failed (${res.status})`);
      }
      setFeedback({
        type: "success",
        text: support
          ? tr(
              "Service issue logged successfully.",
              "सेवा तक्रार यशस्वीरित्या नोंदवली गेली.",
            )
          : tr(
              "Monthly usage report saved successfully.",
              "मासिक वापर अहवाल यशस्वीरित्या जतन केला गेला.",
            ),
      });
      setWorkOrderId("");
      setPeriodStart("");
      setPeriodEnd("");
      setSubject("");
      setDescription("");
      resetFile();
      if (support) {
        void ticketList.refresh();
      } else {
        void usageList.refresh();
      }
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Request failed",
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResolve(ticketId: string) {
    const resolution = resolutionMap[ticketId]?.trim();
    if (!resolution || resolution.length < 5) {
      setFeedback({
        type: "error",
        text: tr(
          "Enter at least 5 characters describing the resolution.",
          "निराकरणाचा किमान ५ अक्षरांचा तपशील लिहा.",
        ),
      });
      return;
    }
    setResolvingId(ticketId);
    setFeedback(null);
    try {
      const res = await apiFetch(`/api/tickets/${ticketId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resolution }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || `Request failed (${res.status})`);
      }
      setResolutionMap((prev) => {
        const next = { ...prev };
        delete next[ticketId];
        return next;
      });
      setFeedback({
        type: "success",
        text: tr("Issue marked as resolved.", "तक्रारीचे निराकरण नोंदवले गेले."),
      });
      void ticketList.refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to resolve issue",
      });
    } finally {
      setResolvingId(null);
    }
  }

  const templateHref = currentOrder
    ? "data:text/csv;charset=utf-8," +
      encodeURIComponent(
        "skuCode,quantity\n" +
          currentLineItems
            .map((i) => '"' + i.skuCode.replaceAll('"', '""') + '",0')
            .join("\n"),
      )
    : null;

  const isThisMonthSelected =
    periodStart === thisMonth.start && periodEnd === thisMonth.end;
  const isLastMonthSelected =
    periodStart === lastMonth.start && periodEnd === lastMonth.end;

  return (
    <div className="w-full space-y-5">
      {/* Compact Header with Inline Segmented Tabs */}
      <header className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#b94700] mb-1">
            <Database className="w-3.5 h-3.5" aria-hidden="true" />
            {tr("Operations & SLA", "कामकाज आणि SLA")}
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#190e09] tracking-tight">
            {tr("Monthly usage & service issues", "मासिक वापर आणि सेवा तक्रारी")}
          </h1>
          <p className="text-sm text-slate-600 mt-0.5 max-w-2xl">
            {tr(
              "Upload SKU-level monthly consumption sheets before invoicing, and track SLA or uptime issues against active work orders.",
              "चलन सादर करण्यापूर्वी मासिक वापर पत्रके अपलोड करा आणि सक्रिय कार्यादेशांवरील सेवा तक्रारींचा मागोवा घ्या.",
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <SmoothTabs<TabKey>
            layoutId="operations-tabs"
            variant="tray"
            activeKey={tab}
            onChange={(next) => {
              setTab(next);
              setFeedback(null);
              resetFile();
            }}
            tabs={[
              {
                key: "usage" as const,
                label: (
                  <span className="inline-flex items-center gap-2">
                    <span>{tr("Usage Reports", "वापर अहवाल")}</span>
                    {usageList.items.length > 0 && (
                      <span
                        className={cn(
                          "rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums leading-none",
                          tab === "usage"
                            ? "bg-white/20 text-white"
                            : "bg-white text-slate-700 border border-slate-200/80",
                        )}
                      >
                        {usageList.items.length}
                      </span>
                    )}
                  </span>
                ),
                icon: FileSpreadsheet,
              },
              {
                key: "issues" as const,
                label: (
                  <span className="inline-flex items-center gap-2">
                    <span>{tr("Service Issues", "सेवा तक्रारी")}</span>
                    {ticketStats.open > 0 && (
                      <span
                        className={cn(
                          "rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums leading-none",
                          tab === "issues"
                            ? "bg-rose-400/35 text-white"
                            : "bg-rose-600 text-white",
                        )}
                      >
                        {ticketStats.open}
                      </span>
                    )}
                  </span>
                ),
                icon: LifeBuoy,
              },
            ].filter(({ key }) => key === "usage" ? canUsage : canSupport)}
          />
        </div>
      </header>

      <PageHelpBanner pageKey="operations" />

      {/* Feedback Banner */}
      {feedback && (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          className={cn(
            "flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm",
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-rose-200 bg-rose-50 text-rose-900",
          )}
        >
          <span className="inline-flex items-start gap-2">
            {feedback.type === "success" ? (
              <CheckCircle2
                className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600"
                aria-hidden="true"
              />
            ) : (
              <AlertCircle
                className="w-4 h-4 shrink-0 mt-0.5 text-rose-600"
                aria-hidden="true"
              />
            )}
            <span>{feedback.text}</span>
          </span>
          <button
            type="button"
            aria-label={tr("Dismiss message", "संदेश बंद करा")}
            onClick={() => setFeedback(null)}
            className="rounded-md p-1 hover:bg-black/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b94700] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Unified Interactive KPI Filter Strip */}
      {!support ? (
        <KpiGrid
          contained
          label={tr("Usage report metrics", "वापर अहवाल आकडेवारी")}
        >
          <KpiCard
            label={tr("Reports Shown", "दाखवलेले अहवाल")}
            value={usageStats.count}
            sub={tr("Monthly submissions", "मासिक नोंदी")}
            dot="bg-[#190e09]"
            icon={FileSpreadsheet}
            loading={usageList.loading}
            active={usageFilter === "ALL"}
            tag={usageFilter === "ALL" ? tr("All", "सर्व") : undefined}
            onClick={() => setUsageFilter("ALL")}
          />
          <KpiCard
            label={tr("Unbilled Months", "चलन बाकी")}
            value={usageStats.unbilled}
            sub={tr("Ready for invoicing", "चलनासाठी तयार")}
            meta={sharePct(usageStats.unbilled, usageStats.count)}
            dot="bg-amber-500"
            icon={Clock}
            loading={usageList.loading}
            active={usageFilter === "UNBILLED"}
            tag={
              usageFilter === "UNBILLED" ? tr("Filtered", "गाळलेले") : undefined
            }
            onClick={() =>
              setUsageFilter((prev) =>
                prev === "UNBILLED" ? "ALL" : "UNBILLED",
              )
            }
          />
          <KpiCard
            label={tr("Linked to Invoice", "चलनाशी जोडलेले")}
            value={usageStats.billed}
            sub={tr("Billed periods", "बिल केलेले महिने")}
            meta={sharePct(usageStats.billed, usageStats.count)}
            dot="bg-emerald-600"
            icon={Receipt}
            loading={usageList.loading}
            active={usageFilter === "BILLED"}
            tag={
              usageFilter === "BILLED" ? tr("Filtered", "गाळलेले") : undefined
            }
            onClick={() =>
              setUsageFilter((prev) => (prev === "BILLED" ? "ALL" : "BILLED"))
            }
          />
          <KpiCard
            label={tr("Reported Value", "नोंदवलेली रक्कम")}
            value={<MoneyValue amount={usageStats.total} />}
            sub={tr("Pre-GST subtotal", "GST पूर्वीची रक्कम")}
            dot="bg-[#b94700]"
            icon={Database}
            loading={usageList.loading}
          />
        </KpiGrid>
      ) : (
        <KpiGrid
          contained
          label={tr("Service issue metrics", "सेवा तक्रार आकडेवारी")}
        >
          <KpiCard
            label={tr("Issues Shown", "एकूण तक्रारी")}
            value={ticketStats.count}
            sub={tr("Logged on page", "नोंदवलेल्या तक्रारी")}
            dot="bg-[#190e09]"
            icon={LifeBuoy}
            loading={ticketList.loading}
            active={ticketFilter === "ALL"}
            tag={ticketFilter === "ALL" ? tr("All", "सर्व") : undefined}
            onClick={() => setTicketFilter("ALL")}
          />
          <KpiCard
            label={tr("Open Issues", "प्रलंबित तक्रारी")}
            value={ticketStats.open}
            sub={tr("Awaiting resolution", "निराकरणाची प्रतीक्षा")}
            meta={sharePct(ticketStats.open, ticketStats.count)}
            dot={ticketStats.open > 0 ? "bg-rose-600" : "bg-slate-400"}
            icon={AlertCircle}
            loading={ticketList.loading}
            active={ticketFilter === "OPEN"}
            tag={
              ticketFilter === "OPEN" ? tr("Filtered", "गाळलेले") : undefined
            }
            onClick={() =>
              setTicketFilter((prev) => (prev === "OPEN" ? "ALL" : "OPEN"))
            }
          />
          <KpiCard
            label={tr("Resolved", "निराकरण झालेले")}
            value={ticketStats.resolved}
            sub={tr("Closed with note", "बंद केलेल्या")}
            meta={sharePct(ticketStats.resolved, ticketStats.count)}
            dot="bg-emerald-600"
            icon={CheckCircle2}
            loading={ticketList.loading}
            active={ticketFilter === "RESOLVED"}
            tag={
              ticketFilter === "RESOLVED"
                ? tr("Filtered", "गाळलेले")
                : undefined
            }
            onClick={() =>
              setTicketFilter((prev) =>
                prev === "RESOLVED" ? "ALL" : "RESOLVED",
              )
            }
          />
          <KpiCard
            label={tr("Active Work Orders", "सक्रिय कार्यादेश")}
            value={orders.items.length}
            sub={tr("Available to select", "निवडीसाठी उपलब्ध")}
            dot="bg-indigo-600"
            icon={ClipboardList}
            loading={canCreate && !orders.items.length && !orders.isError}
          />
        </KpiGrid>
      )}

      {orders.isError && <Retry retry={orders.refetch} />}

      <SmoothTabPanel panelKey={tab}>
        <div className="space-y-6">
          {/* Submission Form + Balanced Contextual Reference Panel */}
          {canCreate &&
            (formOpen ? (
              <div className="grid gap-5 lg:grid-cols-12 items-stretch">
                {/* Primary Form */}
                <form
                  onSubmit={handleSubmit}
                  className="lg:col-span-7 flex flex-col rounded-2xl border border-slate-200/90 bg-white shadow-2xs overflow-hidden"
                >
                  <div className="flex items-center justify-between gap-3 border-b border-slate-200/80 bg-slate-50/70 px-5 py-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#b94700]/10 text-[#b94700]">
                        {support ? (
                          <LifeBuoy className="w-4 h-4" aria-hidden="true" />
                        ) : (
                          <Upload className="w-4 h-4" aria-hidden="true" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <h2 className="text-sm font-bold text-[#190e09] truncate">
                          {support
                            ? tr("Log a Service Issue", "सेवा तक्रार नोंदवा")
                            : tr(
                                "Submit Monthly Usage Report",
                                "मासिक वापर अहवाल सादर करा",
                              )}
                        </h2>
                        <p className="text-xs text-slate-500 truncate">
                          {support
                            ? tr(
                                "Report downtime, latency, billing, or provisioning issues tied to a work order.",
                                "कार्यादेशाशी संबंधित सेवा खंड, वेग किंवा तांत्रिक अडचणींची नोंद करा.",
                              )
                            : tr(
                                "Single-sheet CSV or XLSX with skuCode & quantity columns (max 1 MB).",
                                "skuCode आणि quantity स्तंभ असलेली CSV/XLSX फाइल (कमाल 1 MB).",
                              )}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setFormOpen(false)}
                      className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-200/60 hover:text-[#190e09] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b94700] cursor-pointer shrink-0 transition-colors"
                    >
                      <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                      <span className="hidden sm:inline">
                        {tr("Hide", "लपवा")}
                      </span>
                    </button>
                  </div>

                  <div className="flex-1 p-4 sm:p-5 space-y-3.5">
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <label
                          htmlFor="ops-work-order"
                          className="text-xs font-semibold text-slate-700"
                        >
                          {tr("Work Order", "कार्यादेश")}{" "}
                          <span className="text-rose-600">*</span>
                        </label>
                        {currentOrder && (
                          <span className="text-[11px] font-medium text-slate-500 tabular-nums">
                            {currentLineItems.length}{" "}
                            {tr("contracted SKU(s)", "करारबद्ध SKU")}
                          </span>
                        )}
                      </div>
                      <select
                        id="ops-work-order"
                        required
                        name="workOrderId"
                        value={workOrderId}
                        onChange={(e) => {
                          setWorkOrderId(e.target.value);
                          resetFile();
                        }}
                        className="w-full h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#b94700] focus:outline-none focus:ring-2 focus:ring-[#b94700]/20"
                      >
                        <option value="">
                          {orders.items.length === 0
                            ? tr(
                                "No active work orders available",
                                "सक्रिय कार्यादेश उपलब्ध नाहीत",
                              )
                            : tr(
                                "Select an active work order...",
                                "सक्रिय कार्यादेश निवडा...",
                              )}
                        </option>
                        {orders.items.map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.workOrderNo}
                          </option>
                        ))}
                      </select>
                    </div>

                    {support ? (
                      <>
                        <div>
                          <label
                            htmlFor="ops-subject"
                            className="block text-xs font-semibold text-slate-700 mb-1"
                          >
                            {tr("Subject", "विषय")}{" "}
                            <span className="text-rose-600">*</span>
                          </label>
                          <input
                            id="ops-subject"
                            required
                            minLength={3}
                            maxLength={160}
                            value={subject}
                            onChange={(e) => setSubject(e.target.value)}
                            placeholder={tr(
                              "e.g. VM latency spike in Mumbai region",
                              "उदा. सर्व्हर वेग कमी झाल्याची तक्रार",
                            )}
                            className="w-full h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#b94700] focus:outline-none focus:ring-2 focus:ring-[#b94700]/20"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="ops-description"
                            className="block text-xs font-semibold text-slate-700 mb-1"
                          >
                            {tr("Issue Details", "तक्रारीचा तपशील")}{" "}
                            <span className="text-rose-600">*</span>
                          </label>
                          <textarea
                            id="ops-description"
                            required
                            minLength={5}
                            rows={3}
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            placeholder={tr(
                              "Describe affected services, timestamps, error messages, and operational impact...",
                              "प्रभावित सेवा, वेळ, त्रुटी संदेश आणि कामकाजावरील परिणाम नमूद करा...",
                            )}
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#b94700] focus:outline-none focus:ring-2 focus:ring-[#b94700]/20"
                          />
                        </div>
                      </>
                    ) : (
                      <>
                        {/* Dates + Quick Month Presets */}
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-slate-700">
                              {tr("Billing Period", "वापर कालावधी")}{" "}
                              <span className="text-rose-600">*</span>
                            </span>
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setPeriodStart(thisMonth.start);
                                  setPeriodEnd(thisMonth.end);
                                }}
                                className={cn(
                                  "rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b94700]",
                                  isThisMonthSelected
                                    ? "border-[#b94700] bg-orange-50 text-[#8f3800]"
                                    : "border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 hover:text-[#190e09]",
                                )}
                              >
                                {tr("This month", "चालू महिना")}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setPeriodStart(lastMonth.start);
                                  setPeriodEnd(lastMonth.end);
                                }}
                                className={cn(
                                  "rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b94700]",
                                  isLastMonthSelected
                                    ? "border-[#b94700] bg-orange-50 text-[#8f3800]"
                                    : "border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 hover:text-[#190e09]",
                                )}
                              >
                                {tr("Last month", "मागील महिना")}
                              </button>
                            </div>
                          </div>

                          <div className="grid gap-3 sm:grid-cols-2">
                            <div>
                              <label htmlFor="ops-start" className="sr-only">
                                {tr("Period Start", "सुरुवात")}
                              </label>
                              <input
                                id="ops-start"
                                required
                                type="date"
                                value={periodStart}
                                onChange={(e) => setPeriodStart(e.target.value)}
                                aria-invalid={Boolean(periodError)}
                                className={cn(
                                  "w-full h-10 rounded-lg border bg-white px-3 text-sm text-slate-900 tabular-nums focus:outline-none focus:ring-2",
                                  periodError
                                    ? "border-rose-400 focus:border-rose-500 focus:ring-rose-200"
                                    : "border-slate-300 focus:border-[#b94700] focus:ring-[#b94700]/20",
                                )}
                              />
                            </div>
                            <div>
                              <label htmlFor="ops-end" className="sr-only">
                                {tr("Period End", "अखेर")}
                              </label>
                              <input
                                id="ops-end"
                                required
                                type="date"
                                value={periodEnd}
                                onChange={(e) => setPeriodEnd(e.target.value)}
                                aria-invalid={Boolean(periodError)}
                                className={cn(
                                  "w-full h-10 rounded-lg border bg-white px-3 text-sm text-slate-900 tabular-nums focus:outline-none focus:ring-2",
                                  periodError
                                    ? "border-rose-400 focus:border-rose-500 focus:ring-rose-200"
                                    : "border-slate-300 focus:border-[#b94700] focus:ring-[#b94700]/20",
                                )}
                              />
                            </div>
                          </div>
                          {periodError && (
                            <p
                              role="alert"
                              className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-700"
                            >
                              <AlertCircle
                                className="w-3.5 h-3.5 shrink-0"
                                aria-hidden="true"
                              />
                              {periodError}
                            </p>
                          )}
                        </div>

                        {/* Compact Horizontal Drag-and-Drop Usage Sheet Upload */}
                        <div className="space-y-1.5">
                          <span className="block text-xs font-semibold text-slate-700">
                            {tr(
                              "Usage Sheet (CSV / XLSX)",
                              "वापर पत्रक (CSV / XLSX)",
                            )}{" "}
                            <span className="text-rose-600">*</span>
                          </span>
                          <div
                            onDragOver={(e) => {
                              e.preventDefault();
                              setDragActive(true);
                            }}
                            onDragLeave={() => setDragActive(false)}
                            onDrop={(e) => {
                              e.preventDefault();
                              setDragActive(false);
                              const f = e.dataTransfer.files?.[0];
                              if (f) void handleFile(f);
                            }}
                            className={cn(
                              "flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-xl border-2 border-dashed px-4 py-3 transition-colors",
                              fileError
                                ? "border-rose-300 bg-rose-50/70"
                                : items.length > 0
                                  ? "border-emerald-300 bg-emerald-50/50"
                                  : dragActive
                                    ? "border-[#b94700] bg-orange-50/70"
                                    : "border-slate-300 bg-slate-50/60 hover:border-slate-400",
                            )}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white border border-slate-200/90 shadow-2xs">
                                {items.length > 0 ? (
                                  <CheckCircle2
                                    className="w-4.5 h-4.5 text-emerald-600"
                                    aria-hidden="true"
                                  />
                                ) : (
                                  <FileSpreadsheet
                                    className={cn(
                                      "w-4.5 h-4.5",
                                      fileError
                                        ? "text-rose-600"
                                        : "text-[#b94700]",
                                    )}
                                    aria-hidden="true"
                                  />
                                )}
                              </div>
                              <div className="min-w-0">
                                {items.length > 0 ? (
                                  <>
                                    <div className="text-xs font-semibold text-emerald-900 truncate">
                                      {fileName}
                                    </div>
                                    <div className="text-[11px] text-emerald-700 tabular-nums">
                                      {items.length}{" "}
                                      {tr(
                                        "SKU row(s) parsed & ready",
                                        "SKU ओळी तपासल्या",
                                      )}
                                    </div>
                                  </>
                                ) : (
                                  <>
                                    <div className="text-xs font-medium text-slate-800">
                                      {tr(
                                        "Drop your usage sheet here, or browse",
                                        "वापर पत्रक येथे ड्रॅग करा किंवा निवडा",
                                      )}
                                    </div>
                                    <div className="text-[11px] text-slate-500">
                                      {tr(
                                        "1 worksheet · skuCode,quantity · max 1 MB",
                                        "१ शीट · skuCode,quantity · कमाल 1 MB",
                                      )}
                                    </div>
                                  </>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <label className="inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-[#190e09] hover:bg-slate-50 focus-within:ring-2 focus-within:ring-[#b94700] cursor-pointer transition-colors">
                                <Upload
                                  className="w-3.5 h-3.5 text-[#b94700]"
                                  aria-hidden="true"
                                />
                                {items.length > 0
                                  ? tr("Replace", "बदला")
                                  : tr("Browse file", "फाइल निवडा")}
                                <input
                                  key={workOrderId}
                                  type="file"
                                  accept=".csv,.xlsx"
                                  className="sr-only"
                                  onChange={(e) => {
                                    void handleFile(e.target.files?.[0]);
                                    e.target.value = "";
                                  }}
                                />
                              </label>
                              {items.length > 0 && (
                                <button
                                  type="button"
                                  onClick={resetFile}
                                  className="h-8 px-2.5 rounded-lg text-xs font-medium text-slate-600 hover:bg-white hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b94700] cursor-pointer transition-colors"
                                >
                                  {tr("Clear", "काढा")}
                                </button>
                              )}
                            </div>
                          </div>
                          {fileError && (
                            <p
                              role="alert"
                              className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-700"
                            >
                              <AlertCircle
                                className="w-3.5 h-3.5 shrink-0"
                                aria-hidden="true"
                              />
                              {fileError}
                            </p>
                          )}
                        </div>

                        {/* Parsed SKU Preview */}
                        {items.length > 0 && (
                          <div className="rounded-xl border border-slate-200 overflow-hidden">
                            <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 px-3.5 py-2 border-b border-slate-200 text-xs">
                              <span className="inline-flex items-center gap-2 font-semibold text-slate-700">
                                {tr(
                                  "Preview before submit",
                                  "सादर करण्यापूर्वी पूर्वदृश्य",
                                )}
                                {currentOrder && (
                                  <span
                                    className={cn(
                                      "rounded-full px-2 py-0.5 text-[10px] font-bold",
                                      hasPreviewIssue
                                        ? "bg-rose-100 text-rose-800"
                                        : "bg-emerald-100 text-emerald-800",
                                    )}
                                  >
                                    {hasPreviewIssue
                                      ? tr(
                                          `${previewIssueCount} issue(s)`,
                                          `${previewIssueCount} त्रुटी`,
                                        )
                                      : tr("All valid", "सर्व वैध")}
                                  </span>
                                )}
                              </span>
                              {currentOrder && (
                                <span className="font-bold text-[#190e09] tabular-nums">
                                  {tr("Est.", "अंदाजे")}:{" "}
                                  <MoneyValue amount={parsedPreview.total} />
                                </span>
                              )}
                            </div>
                            <div className="overflow-x-auto max-h-44">
                              <table className="min-w-full divide-y divide-slate-100 text-xs">
                                <thead className="bg-white text-[11px] font-semibold uppercase text-slate-600 sticky top-0">
                                  <tr>
                                    <th className="px-3.5 py-2 text-center w-10">
                                      #
                                    </th>
                                    <th className="px-3.5 py-2 text-left">
                                      SKU
                                    </th>
                                    <th className="px-3.5 py-2 text-right">
                                      {tr("Qty", "प्रमाण")}
                                    </th>
                                    {currentOrder && (
                                      <>
                                        <th className="px-3.5 py-2 text-right">
                                          {tr("Cap", "मर्यादा")}
                                        </th>
                                        <th className="px-3.5 py-2 text-right">
                                          {tr("Subtotal", "रक्कम")}
                                        </th>
                                      </>
                                    )}
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                  {parsedPreview.rows.map((r, idx) => (
                                    <tr
                                      key={r.skuCode}
                                      className={
                                        r.unknownSku || r.overLimit
                                          ? "bg-rose-50/70"
                                          : "bg-white hover:bg-slate-50/60"
                                      }
                                    >
                                      <td className="px-3.5 py-2 text-center font-mono text-slate-500 tabular-nums">
                                        {idx + 1}
                                      </td>
                                      <td className="px-3.5 py-2 font-mono font-semibold text-slate-900">
                                        {r.skuCode}
                                        {r.unknownSku && (
                                          <span className="ml-1.5 rounded bg-rose-100 px-1.5 py-0.5 font-sans text-[10px] font-semibold text-rose-800">
                                            {tr("Unknown", "अज्ञात")}
                                          </span>
                                        )}
                                        {r.overLimit && (
                                          <span className="ml-1.5 rounded bg-rose-100 px-1.5 py-0.5 font-sans text-[10px] font-semibold text-rose-800">
                                            {tr("Exceeds cap", "मर्यादेपेक्षा जास्त")}
                                          </span>
                                        )}
                                      </td>
                                      <td className="px-3.5 py-2 text-right tabular-nums text-slate-700">
                                        {r.quantity}
                                      </td>
                                      {currentOrder && (
                                        <>
                                          <td className="px-3.5 py-2 text-right tabular-nums text-slate-500">
                                            {r.maxQty ?? "—"}
                                          </td>
                                          <td className="px-3.5 py-2 text-right tabular-nums font-semibold text-slate-900">
                                            {r.subtotal
                                              ? formatINR(r.subtotal)
                                              : "—"}
                                          </td>
                                        </>
                                      )}
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        )}
                      </>
                    )}
                  </div>

                  {/* Form Footer */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/80 bg-slate-50/70 px-5 py-3">
                    <span className="text-[11px] text-slate-600">
                      {support
                        ? tr(
                            "All updates are recorded in the audit log.",
                            "सर्व बदल लेखापरीक्षण नोंदीत जतन होतात.",
                          )
                        : hasPreviewIssue
                          ? tr(
                              "Fix highlighted SKU errors before submitting.",
                              "सादर करण्यापूर्वी चिन्हांकित SKU त्रुटी सुधारा.",
                            )
                          : tr(
                              "Verified on server against contracted rates.",
                              "करारबद्ध दरांनुसार सर्व्हरवर पडताळणी होते.",
                            )}
                    </span>
                    <button
                      type="submit"
                      disabled={
                        submitting ||
                        !workOrderId ||
                        (!support &&
                          (!items.length || !!periodError || hasPreviewIssue))
                      }
                      className="inline-flex items-center gap-2 h-9 px-5 rounded-lg bg-[#b94700] hover:bg-[#8f3800] disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b94700] focus-visible:ring-offset-2 cursor-pointer shrink-0"
                    >
                      {submitting ? (
                        <Loader2
                          className="w-3.5 h-3.5 animate-spin"
                          aria-hidden="true"
                        />
                      ) : (
                        <Send className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      {submitting
                        ? tr("Submitting...", "सादर करत आहे...")
                        : support
                          ? tr("Log Issue", "तक्रार नोंदवा")
                          : tr("Submit Report", "अहवाल सादर करा")}
                    </button>
                  </div>
                </form>

                {/* Right Contextual Panel */}
                <aside className="lg:col-span-5 flex flex-col rounded-2xl border border-slate-200/90 bg-[#faf9f7] p-4 sm:p-5 gap-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-700">
                      <Info
                        className="w-4 h-4 text-[#b94700]"
                        aria-hidden="true"
                      />
                      {support
                        ? tr("Reporting Guidelines", "तक्रार मार्गदर्शक तत्त्वे")
                        : tr("Submission Rules & SKUs", "नियम आणि करारबद्ध SKUs")}
                    </div>
                    {!support && currentOrder && templateHref && (
                      <a
                        download={`${currentOrder.workOrderNo}-usage.csv`}
                        href={templateHref}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#190e09] hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b94700] transition-colors shrink-0"
                      >
                        <Download className="w-3 h-3" aria-hidden="true" />
                        {tr("CSV Template", "CSV नमुना")}
                      </a>
                    )}
                  </div>

                  {support ? (
                    <ul className="space-y-2.5 text-xs text-slate-600 leading-relaxed">
                      <li className="flex items-start gap-2.5">
                        <CheckCircle2
                          className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                        <span>
                          {tr(
                            "Select the exact Work Order impacted so reviewers can trace provider ownership.",
                            "संबंधित कार्यादेश निवडा जेणेकरून प्रदात्याची पडताळणी सुलभ होईल.",
                          )}
                        </span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <CheckCircle2
                          className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                        <span>
                          {tr(
                            "Include incident start/end timestamps, affected SKU/region, and error codes.",
                            "घटनेची वेळ, प्रभावित SKU/विभाग आणि त्रुटी क्रमांक नमूद करा.",
                          )}
                        </span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <CheckCircle2
                          className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                        <span>
                          {tr(
                            "MahaIT Technical Reviewers close tickets with a recorded resolution note.",
                            "महाआयटी तांत्रिक परीक्षक निराकरणाच्या नोंदीसह तक्रार बंद करतात.",
                          )}
                        </span>
                      </li>
                    </ul>
                  ) : (
                    <>
                      <ul className="space-y-2 text-xs text-slate-600 leading-relaxed">
                        <li className="flex items-start gap-2">
                          <CheckCircle2
                            className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5"
                            aria-hidden="true"
                          />
                          <span>
                            {tr(
                              "One report per Work Order per calendar month (start and end dates in the same month).",
                              "दर महिन्याला प्रत्येक कार्यादेशासाठी एकच अहवाल द्या.",
                            )}
                          </span>
                        </li>
                        <li className="flex items-start gap-2">
                          <CheckCircle2
                            className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5"
                            aria-hidden="true"
                          />
                          <span>
                            {tr(
                              "Include every contracted SKU — enter 0 for idle services.",
                              "सर्व करारबद्ध SKUs समाविष्ट करा — न वापरलेल्या सेवेसाठी 0 लिहा.",
                            )}
                          </span>
                        </li>
                        <li className="flex items-start gap-2">
                          <CheckCircle2
                            className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5"
                            aria-hidden="true"
                          />
                          <span>
                            {tr(
                              "Re-uploading replaces an unbilled or disputed month without creating duplicates.",
                              "पुन्हा अपलोड केल्यास चलन नसलेला किंवा विवादित अहवाल अद्ययावत होतो.",
                            )}
                          </span>
                        </li>
                      </ul>

                      {currentOrder ? (
                        <div className="flex-1 flex flex-col min-h-0 pt-3 border-t border-slate-200/80 space-y-2">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-bold text-[#190e09] truncate">
                              {currentOrder.workOrderNo}
                            </span>
                            <span className="rounded-full bg-slate-200/70 px-2 py-0.5 text-[10px] font-bold text-slate-700 tabular-nums shrink-0">
                              {currentLineItems.length}{" "}
                              {tr("SKUs", "SKUs")}
                            </span>
                          </div>
                          <div className="divide-y divide-slate-200/70 rounded-xl border border-slate-200 bg-white overflow-y-auto max-h-48">
                            {currentLineItems.map((li) => (
                              <div
                                key={li.skuCode}
                                className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                              >
                                <div className="min-w-0">
                                  <div className="font-semibold text-slate-900 truncate">
                                    {li.serviceName}
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => void copySkuCode(li.skuCode)}
                                    title={tr("Copy SKU code", "SKU कोड कॉपी करा")}
                                    className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-500 hover:text-[#b94700] cursor-pointer focus-visible:outline-none focus-visible:underline"
                                  >
                                    <span>{li.skuCode}</span>
                                    {copiedSku === li.skuCode ? (
                                      <Check
                                        className="w-3 h-3 text-emerald-600"
                                        aria-hidden="true"
                                      />
                                    ) : (
                                      <Copy
                                        className="w-3 h-3"
                                        aria-hidden="true"
                                      />
                                    )}
                                  </button>
                                </div>
                                <div className="text-right shrink-0 tabular-nums">
                                  <div className="font-semibold text-slate-900">
                                    {formatINR(li.unitRate)}
                                  </div>
                                  <div className="text-[11px] text-slate-500">
                                    ≤ {li.quantity}
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <div className="flex-1 flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white/80 px-4 py-5 text-center">
                          <ClipboardList
                            className="w-5 h-5 text-slate-400 mb-1.5"
                            aria-hidden="true"
                          />
                          <div className="text-xs font-semibold text-slate-700">
                            {tr(
                              "No work order selected yet",
                              "कार्यादेश निवडलेला नाही",
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500 mt-0.5 max-w-[260px]">
                            {tr(
                              "Choose a Work Order on the left to unlock contracted SKU rates and download its pre-filled CSV template.",
                              "करारबद्ध SKUs पाहण्यासाठी आणि CSV नमुना डाउनलोड करण्यासाठी डावीकडे कार्यादेश निवडा.",
                            )}
                          </p>
                        </div>
                      )}
                    </>
                  )}
                </aside>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-dashed border-slate-300 bg-white px-4 py-3">
                <span className="text-xs text-slate-600">
                  {support
                    ? tr(
                        "Need to report a new SLA or uptime incident?",
                        "नवीन सेवा तक्रार नोंदवायची आहे का?",
                      )
                    : tr(
                        "Ready to submit another monthly consumption sheet?",
                        "नवीन मासिक वापर पत्रक सादर करायचे आहे का?",
                      )}
                </span>
                <button
                  type="button"
                  onClick={() => setFormOpen(true)}
                  className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg bg-[#b94700] hover:bg-[#8f3800] text-white text-xs font-semibold cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b94700] focus-visible:ring-offset-2 shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  {support
                    ? tr("Log Issue", "तक्रार नोंदवा")
                    : tr("New Usage Report", "नवीन अहवाल")}
                </button>
              </div>
            ))}

          {/* Toolbar & History Section */}
          <section className="space-y-3.5">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-sm font-bold text-[#190e09]">
                  {support
                    ? tr("Logged Service Issues", "नोंदवलेल्या सेवा तक्रारी")
                    : tr("Submitted Usage Reports", "सादर केलेले वापर अहवाल")}
                </h2>
                <span className="rounded-full bg-slate-200/70 px-2 py-0.5 text-[11px] font-semibold text-slate-700 tabular-nums">
                  {support ? filteredTickets.length : filteredUsage.length}
                </span>

                {/* Status Filter Pills */}
                <div
                  role="group"
                  aria-label={tr("Filter by status", "स्थितीनुसार गाळा")}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-0.5 border border-slate-200/80"
                >
                  {!support
                    ? (
                        [
                          { key: "ALL", label: tr("All", "सर्व") },
                          { key: "UNBILLED", label: tr("Unbilled", "बाकी") },
                          { key: "BILLED", label: tr("Invoiced", "बिल झालेले") },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => setUsageFilter(opt.key)}
                          className={cn(
                            "rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap",
                            usageFilter === opt.key
                              ? "bg-white text-[#190e09] shadow-2xs"
                              : "text-slate-600 hover:text-[#190e09]",
                          )}
                        >
                          {opt.label}
                        </button>
                      ))
                    : (
                        [
                          { key: "ALL", label: tr("All", "सर्व") },
                          { key: "OPEN", label: tr("Open", "प्रलंबित") },
                          {
                            key: "RESOLVED",
                            label: tr("Resolved", "निराकरण"),
                          },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => setTicketFilter(opt.key)}
                          className={cn(
                            "rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap",
                            ticketFilter === opt.key
                              ? "bg-white text-[#190e09] shadow-2xs"
                              : "text-slate-600 hover:text-[#190e09]",
                          )}
                        >
                          {opt.label}
                        </button>
                      ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative flex-1 sm:w-64 sm:flex-none">
                  <Search
                    className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    value={support ? issueSearch : searchQuery}
                    onChange={(e) =>
                      support
                        ? setIssueSearch(e.target.value)
                        : setSearchQuery(e.target.value)
                    }
                    placeholder={
                      support
                        ? tr("Filter issues...", "तक्रारी शोधा...")
                        : tr(
                            "Search by work order...",
                            "कार्यादेशानुसार शोधा...",
                          )
                    }
                    aria-label={
                      support
                        ? tr("Filter issues", "तक्रारी शोधा")
                        : tr("Search by work order", "कार्यादेश शोधा")
                    }
                    className="w-full h-9 rounded-lg border border-slate-300 bg-white pl-9 pr-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#b94700] focus:outline-none focus:ring-2 focus:ring-[#b94700]/20"
                  />
                  {(support ? issueSearch : searchQuery) && (
                    <button
                      type="button"
                      aria-label={tr("Clear search", "शोध साफ करा")}
                      onClick={() =>
                        support ? setIssueSearch("") : setSearchQuery("")
                      }
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>

                {!support && filteredUsage.length > 1 && (
                  <button
                    type="button"
                    onClick={toggleAllUsage}
                    className="inline-flex items-center gap-1 h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-[#190e09] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b94700] cursor-pointer transition-colors shrink-0"
                  >
                    {allUsageExpanded
                      ? tr("Collapse all", "सर्व बंद करा")
                      : tr("Expand all", "सर्व उघडा")}
                  </button>
                )}
              </div>
            </div>

            {activeView.loading ? (
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <RowsPlaceholder rows={4} />
              </div>
            ) : activeView.failed ? null : (
                support ? filteredTickets.length === 0 : filteredUsage.length === 0
              ) ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center">
                <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-500">
                  {support ? (
                    <LifeBuoy className="w-5 h-5" aria-hidden="true" />
                  ) : (
                    <FileSpreadsheet className="w-5 h-5" aria-hidden="true" />
                  )}
                </div>
                <div className="text-sm font-semibold text-slate-800">
                  {support
                    ? ticketFilter !== "ALL" || issueSearch
                      ? tr(
                          "No matching service issues",
                          "जुळणाऱ्या सेवा तक्रारी नाहीत",
                        )
                      : tr(
                          "No service issues logged yet",
                          "कोणत्याही सेवा तक्रारी नाहीत",
                        )
                    : usageFilter !== "ALL" || searchQuery
                      ? tr(
                          "No matching usage reports found",
                          "जुळणारे वापर अहवाल सापडले नाहीत",
                        )
                      : tr(
                          "No usage reports submitted yet",
                          "अद्याप कोणताही वापर अहवाल नाही",
                        )}
                </div>
                <p className="mt-1 text-xs text-slate-500 max-w-md mx-auto">
                  {support
                    ? ticketFilter !== "ALL" || issueSearch
                      ? tr(
                          "Try clearing the active filter or search term.",
                          "कृपया फिल्टर किंवा शोध शब्द काढा.",
                        )
                      : tr(
                          "When a department, provider, or reviewer logs an SLA or technical issue, it will appear here.",
                          "तक्रार नोंदवल्यानंतर ती येथे दिसेल.",
                        )
                    : usageFilter !== "ALL" || searchQuery
                      ? tr(
                          "Try clearing the active filter or search term.",
                          "कृपया फिल्टर किंवा शोध शब्द काढा.",
                        )
                      : tr(
                          "Select a work order above and upload its monthly CSV/XLSX usage sheet to get started.",
                          "वर कार्यादेश निवडून मासिक CSV/XLSX वापर पत्रक अपलोड करा.",
                        )}
                </p>
                {((support && (ticketFilter !== "ALL" || issueSearch)) ||
                  (!support && (usageFilter !== "ALL" || searchQuery))) && (
                  <button
                    type="button"
                    onClick={() => {
                      if (support) {
                        setTicketFilter("ALL");
                        setIssueSearch("");
                      } else {
                        setUsageFilter("ALL");
                        setSearchQuery("");
                      }
                    }}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#190e09] hover:bg-slate-50 cursor-pointer"
                  >
                    {tr("Reset filters", "फिल्टर काढा")}
                  </button>
                )}
              </div>
            ) : support ? (
              <div className="grid gap-3">
                {filteredTickets.map((ticket) => (
                  <article
                    key={ticket.id}
                    className={cn(
                      "rounded-xl border border-slate-200 border-l-[3px] bg-white p-4 sm:p-5 shadow-2xs space-y-3",
                      ticket.resolution
                        ? "border-l-emerald-500"
                        : "border-l-amber-500",
                    )}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center rounded-md bg-slate-100 border border-slate-200 px-2 py-0.5 text-[11px] font-mono font-semibold text-slate-700">
                            {ticket.workOrder.workOrderNo}
                          </span>
                          <span
                            className={cn(
                              "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold border whitespace-nowrap",
                              ticket.resolution
                                ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                                : "bg-amber-50 text-amber-800 border-amber-200",
                            )}
                          >
                            {ticket.resolution ? (
                              <CheckCircle2
                                className="w-3 h-3"
                                aria-hidden="true"
                              />
                            ) : (
                              <Clock className="w-3 h-3" aria-hidden="true" />
                            )}
                            {ticket.resolution
                              ? tr("Resolved", "निराकरण झाले")
                              : tr("Open", "प्रलंबित")}
                          </span>
                        </div>
                        <h3 className="text-sm font-bold text-[#190e09]">
                          {ticket.subject}
                        </h3>
                      </div>
                    </div>

                    <p className="text-sm text-slate-600 leading-relaxed whitespace-pre-wrap">
                      {ticket.description}
                    </p>

                    {ticket.resolution ? (
                      <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-900">
                        <strong className="font-semibold">
                          {tr("Resolution:", "निराकरण:")}
                        </strong>{" "}
                        {ticket.resolution}
                      </div>
                    ) : can(user, "support:manage") ? (
                      <div className="flex flex-col sm:flex-row gap-2 pt-2.5 border-t border-slate-100">
                        <input
                          value={resolutionMap[ticket.id] ?? ""}
                          onChange={(e) =>
                            setResolutionMap((prev) => ({
                              ...prev,
                              [ticket.id]: e.target.value,
                            }))
                          }
                          placeholder={tr(
                            "Enter resolution notes (min 5 chars)...",
                            "निराकरणाचा तपशील लिहा...",
                          )}
                          aria-label={tr(
                            "Resolution notes",
                            "निराकरणाचा तपशील",
                          )}
                          className="flex-1 h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs focus:border-[#b94700] focus:outline-none focus:ring-2 focus:ring-[#b94700]/20"
                        />
                        <button
                          type="button"
                          disabled={resolvingId === ticket.id}
                          onClick={() => void handleResolve(ticket.id)}
                          className="inline-flex items-center justify-center gap-1.5 h-9 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 cursor-pointer shrink-0"
                        >
                          {resolvingId === ticket.id && (
                            <Loader2
                              className="w-3.5 h-3.5 animate-spin"
                              aria-hidden="true"
                            />
                          )}
                          {tr("Mark Resolved", "निराकरण करा")}
                        </button>
                      </div>
                    ) : null}
                  </article>
                ))}
              </div>
            ) : (
              <div className="grid gap-3">
                {filteredUsage.map((u, idx) => {
                  const expanded = isUsageExpanded(u.id, idx);
                  return (
                    <article
                      key={u.id}
                      className="rounded-xl border border-slate-200/90 bg-white overflow-hidden shadow-2xs transition-colors hover:border-slate-300"
                    >
                      <button
                        type="button"
                        aria-expanded={expanded}
                        onClick={() =>
                          setExpandedIds((prev) => ({
                            ...prev,
                            [u.id]: !expanded,
                          }))
                        }
                        className={cn(
                          "w-full flex flex-wrap items-center justify-between gap-3 px-4 sm:px-5 py-3 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#b94700]",
                          expanded
                            ? "bg-slate-50/80 border-b border-slate-200/80"
                            : "bg-white hover:bg-slate-50/60",
                        )}
                      >
                        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 min-w-0">
                          <ChevronDown
                            className={cn(
                              "w-4 h-4 text-slate-500 transition-transform duration-200 shrink-0",
                              expanded && "rotate-180 text-[#b94700]",
                            )}
                            aria-hidden="true"
                          />
                          <span className="inline-flex items-center rounded-md bg-white border border-slate-200 px-2.5 py-0.5 text-xs font-mono font-bold text-[#0f295c]">
                            {u.workOrder.workOrderNo}
                          </span>
                          <span className="inline-flex items-center gap-1.5 text-xs text-slate-600 tabular-nums">
                            <Calendar
                              className="w-3.5 h-3.5 text-slate-500 shrink-0"
                              aria-hidden="true"
                            />
                            {formatDate(u.start)} – {formatDate(u.end)}
                          </span>
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 tabular-nums">
                            {u.items.length} {tr("SKU(s)", "SKU")}
                          </span>
                          {u.invoice ? (
                            <span className="inline-flex items-center gap-1.5">
                              <span className="text-xs font-mono text-slate-600">
                                {u.invoice.invoiceNo}
                              </span>
                              <StatusBadge status={u.invoice.status} />
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 whitespace-nowrap">
                              <Clock className="w-3 h-3" aria-hidden="true" />
                              {tr("Unbilled", "चलन नाही")}
                            </span>
                          )}
                        </div>
                        <div className="text-right tabular-nums ml-auto">
                          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                            {tr("Usage Total", "वापर रक्कम")}
                          </div>
                          <div className="text-sm font-bold text-[#190e09]">
                            <MoneyValue amount={u.amount} />
                          </div>
                        </div>
                      </button>

                      {expanded && (
                        <div className="overflow-x-auto">
                          <table className="min-w-full divide-y divide-slate-100 text-xs">
                            <thead className="bg-white text-[11px] font-semibold uppercase text-slate-600">
                              <tr>
                                <th className="px-5 py-2 text-center w-14">
                                  #
                                </th>
                                <th className="px-5 py-2 text-left">
                                  SKU Code
                                </th>
                                <th className="px-5 py-2 text-right">
                                  {tr("Quantity", "प्रमाण")}
                                </th>
                                <th className="px-5 py-2 text-right">
                                  {tr(
                                    "Amount (Excl. GST)",
                                    "रक्कम (GST वगळून)",
                                  )}
                                </th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {u.items.map((item, rowIdx) => (
                                <tr
                                  key={item.skuCode}
                                  className="hover:bg-slate-50/70"
                                >
                                  <td className="px-5 py-2.5 text-center font-mono text-slate-500 tabular-nums">
                                    {rowIdx + 1}
                                  </td>
                                  <td className="px-5 py-2.5 font-mono font-semibold text-slate-800">
                                    {item.skuCode}
                                  </td>
                                  <td className="px-5 py-2.5 text-right tabular-nums text-slate-700">
                                    {item.quantity}
                                  </td>
                                  <td className="px-5 py-2.5 text-right tabular-nums font-semibold text-slate-900">
                                    {formatINR(item.amount)}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}

            {activeView.controls}
          </section>
        </div>
      </SmoothTabPanel>
    </div>
  );
}
