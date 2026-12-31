"use client";
import { can, canVisit } from "@/lib/access";
import { downloadBoqTemplate, serviceRows } from "@/lib/serviceSheet";

import { usePagedList } from "@/components/dashboard/PagedList";
import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import Decimal from "decimal.js";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  Cloud,
  Download,
  Eye,
  FileCheck2,
  FilePlus2,
  FileSpreadsheet,
  FolderKanban,
  IndianRupee,
  Loader2,
  Minus,
  Plus,
  Search,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import { useToastFeedback } from "@/components/ui/ToastProvider";
import { useDashboardUser } from "@/components/layout/DashboardShell";
import {
  pageSize,
  RowsPlaceholder,
  Retry,
  useResource,
  useOptions,
} from "@/components/dashboard/queries";
import { TablePageSkeleton } from "@/components/ui/Skeleton";
import { Modal } from "@/components/ui/Modal";
import { PageHelpBanner } from "@/components/ui/PageHelpBanner";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { SmoothTabs, SmoothTabPanel } from "@/components/ui/SmoothTabs";
import { RequisitionStepper } from "@/components/ui/WorkflowStepper";
import { formatDate, formatINR } from "@/lib/utils";
import { apiFetch, apiUrl } from "@/lib/api";
import { sanitizeInteger } from "@/lib/validation";
import { useAppLocale } from "@/i18n/LocaleProvider";
import type {
  CloudProviderRecord,
  ProjectRecord,
  RateCardItemRecord,
  RequisitionRecord,
  RequisitionStatus,
  WorkOrderRecord,
} from "@/types/portal";

type ReqTab = "builder" | "workflow" | "workorders";
const REQ_STATUSES: Array<"ALL" | RequisitionStatus> = [
  "ALL",
  "DRAFT",
  "SUBMITTED_TO_APPROVING_AUTH",
  "DEPT_APPROVED",
  "MAHAIT_SCRUTINY",
  "RECOMMENDED_TO_CSP",
  "QUOTATION_SUBMITTED",
  "QUOTATION_ACCEPTED",
  "TECH_APPROVED",
  "FINANCE_SANCTIONED",
  "WORK_ORDER_ISSUED",
  "REJECTED",
];

interface DraftLineItem {
  skuCode: string;
  serviceName: string;
  unit: string;
  unitRate: string;
  quantity: number;
}

function History({ id }: { id: string }) {
  const [open, setOpen] = useState(false);
  const t = useTranslations();
  const { locale } = useAppLocale();
  const mr = locale === "mr";
  const query = useResource<{
    auditLogs: {
      id: string;
      createdAt: string;
      action: string;
      actorRole?: string;
    }[];
  }>(open ? "/api/requisitions/" + id : null);
  return (
    <details
      onToggle={(e) => setOpen(e.currentTarget.open)}
      className="group rounded-lg border border-slate-200/80 bg-[#faf9f7]/60 text-xs"
    >
      <summary className="list-none [&::-webkit-details-marker]:hidden cursor-pointer flex items-center justify-between gap-2 px-3 py-2 font-semibold text-slate-700 hover:text-[#190e09] transition-colors">
        <span>{mr ? "मागणीचा इतिहास" : "Request history"}</span>
        <ChevronDown
          className="w-3.5 h-3.5 text-slate-400 transition-transform duration-200 group-open:rotate-180 shrink-0"
          aria-hidden="true"
        />
      </summary>
      {open && (
        <div className="px-3 pb-3 pt-1 border-t border-slate-200/60">
          {query.isError ? (
            <Retry retry={query.refetch} />
          ) : query.isPending ? (
            <RowsPlaceholder />
          ) : (
            <ol className="ml-2 mt-2 border-l border-orange-300 pl-4 space-y-2.5">
              {query.data?.auditLogs.map((row) => (
                <li key={row.id} className="break-words">
                  <strong className="capitalize text-[#190e09]">
                    {row.action
                      .replace(/^REQUISITION_/, "")
                      .replaceAll("_", " ")
                      .toLowerCase()}
                  </strong>
                  <p className="text-xs text-slate-600">
                    {row.actorRole && t("roles." + row.actorRole)} ·{" "}
                    {new Date(row.createdAt).toLocaleString(
                      mr ? "mr-IN" : "en-IN",
                      { timeZone: "Asia/Kolkata" },
                    )}{" "}
                    IST
                  </p>
                </li>
              ))}
              {!query.data?.auditLogs.length && (
                <li>{t("common.noRecords")}</li>
              )}
              {query.data?.auditLogs.length === 100 && (
                <li>{mr ? "नवीनतम १०० नोंदी" : "Latest 100 events"}</li>
              )}
            </ol>
          )}
        </div>
      )}
    </details>
  );
}
function RequisitionsContent() {
  const t = useTranslations();
  const searchParams = useSearchParams();
  const { locale } = useAppLocale();
  const { user } = useDashboardUser();

  const canBuild = can(user, "requisitions:create");
  const canDeptApprove = can(user, "requisitions:dept_approve");
  const canDeptReview = can(user, "requisitions:dept_review", "requisitions:dept_approve");
  const isCsp = user.role === "CSP_PROVIDER";
  const canSubmitQuotation = can(user, "quotations:submit");
  const canReview = can(user, "requisitions:tech_review");
  const canSanction = can(user, "workorders:issue");
  const canDecideQuotation = can(user, "quotations:approve");
  const canReadOrders = can(user, "requisitions:read");
  const canSeePayments = canVisit(user, "/dashboard/payments");

  const statusParam = searchParams.get("status");
  const initialStatus: "ALL" | RequisitionStatus =
    statusParam && REQ_STATUSES.includes(statusParam as RequisitionStatus)
      ? (statusParam as RequisitionStatus)
      : "ALL";

  const [activeTab, setActiveTab] = useState<ReqTab>(
    statusParam ? "workflow" : canBuild ? "builder" : "workflow",
  );
  const [submitting, setSubmitting] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useToastFeedback();

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | RequisitionStatus>(
    initialStatus,
  );
  const [selectedWorkOrder, setSelectedWorkOrder] =
    useState<WorkOrderRecord | null>(null);
  const [boqFileName, setBoqFileName] = useState<string | null>(null);
  const [isDraggingBoq, setIsDraggingBoq] = useState(false);

  const [projectChoice, setProjectId] = useState("");
  const [providerChoice, setCloudProviderId] = useState("");
  const [title, setTitle] = useState("");
  const [justification, setJustification] = useState("");
  const [durationMonths, setDurationMonths] = useState(12);
  const [skuChoice, setSelectedSku] = useState("");
  const [lineItems, setLineItems] = useState<DraftLineItem[]>([]);
  const [remarksMap, setRemarksMap] = useState<Record<string, string>>({});
  const [recommendMap, setRecommendMap] = useState<Record<string, string[]>>({});
  const [quoteFormMap, setQuoteFormMap] = useState<
    Record<
      string,
      { quotationNo: string; monthlyCost: string; validUntil: string; remarks: string }
    >
  >({});

  useEffect(() => {
    const sp = searchParams.get("status");
    if (sp && REQ_STATUSES.includes(sp as RequisitionStatus)) {
      setStatusFilter(sp as RequisitionStatus);
      setActiveTab("workflow");
    }
  }, [searchParams]);

  const requests = usePagedList<RequisitionRecord>(
    activeTab === "workflow" ? "/api/requisitions" : null,
    "requisitions",
    searchQuery,
    statusFilter,
  );
  const orders = usePagedList<WorkOrderRecord>(
    canReadOrders && activeTab === "workorders" ? "/api/work-orders" : null,
    "workOrders",
    searchQuery,
  );
  const filteredRequisitions = requests.items,
    filteredWorkOrders = orders.items;
  const builder = activeTab === "builder";
  const projectQuery = useOptions<ProjectRecord>(
    builder ? "/api/projects?view=options" : null,
    "projects",
  );
  const providerQuery = useOptions<CloudProviderRecord>(
    builder || (canReview && activeTab === "workflow")
      ? "/api/providers?view=options"
      : null,
    "providers",
  );
  const projects = useMemo(
    () => projectQuery.items.filter((x) => x.status === "APPROVED"),
    [projectQuery.items],
  );
  const providers = providerQuery.items.filter((x) => x.status === "APPROVED");
  const projectId =
    projectChoice ||
    projects.find((p) => p.status === "APPROVED")?.id ||
    projects[0]?.id ||
    "";
  const cloudProviderId =
    providerChoice ||
    providers.find((p) => p.status === "APPROVED")?.id ||
    providers[0]?.id ||
    "";
  const rates = useOptions<RateCardItemRecord>(
    builder && cloudProviderId
      ? "/api/providers/" + cloudProviderId + "/rate-cards?approvedOnly=true"
      : null,
    "rateCards",
  );
  const rateCards = rates.items;
  const selectedSku = rateCards.some((r) => r.id === skuChoice)
    ? skuChoice
    : rateCards[0]?.id || "";
  const loading = requests.loading || orders.loading;
  const selectedProject = useMemo(
    () => projects.find((p) => p.id === projectId) || null,
    [projects, projectId],
  );

  const existingUtilized = useMemo(() => {
    if (!selectedProject) return new Decimal(0);
    return new Decimal(selectedProject.utilizedBudget || 0);
  }, [selectedProject]);

  const sanctionedBudget = useMemo(() => {
    if (!selectedProject) return new Decimal(0);
    return new Decimal(selectedProject.sanctionedBudget || 0);
  }, [selectedProject]);

  const remainingBudget = useMemo(() => {
    if (!selectedProject) return new Decimal(0);
    return Decimal.max(0, sanctionedBudget.minus(existingUtilized));
  }, [selectedProject, sanctionedBudget, existingUtilized]);

  const totals = useMemo(() => {
    let monthly = new Decimal(0);
    for (const item of lineItems) {
      monthly = monthly.plus(
        new Decimal(item.unitRate).mul(item.quantity || 0),
      );
    }
    const monthlyRounded = monthly.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    const totalEstimated = monthlyRounded
      .mul(durationMonths || 1)
      .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    const gstAmount = totalEstimated
      .mul("0.18")
      .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    const grandTotal = totalEstimated
      .plus(gstAmount)
      .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    return {
      monthly: monthlyRounded,
      totalEstimated,
      gstAmount,
      grandTotal,
    };
  }, [lineItems, durationMonths]);

  const budgetBar = useMemo(() => {
    if (sanctionedBudget.lte(0)) {
      return { utilizedPct: 0, proposedPct: 0, projectedAfter: new Decimal(0) };
    }
    const utilizedPct = Math.min(
      100,
      existingUtilized.div(sanctionedBudget).mul(100).toNumber(),
    );
    const rawProposedPct = totals.grandTotal
      .div(sanctionedBudget)
      .mul(100)
      .toNumber();
    const proposedPct = Math.min(
      Math.max(0, 100 - utilizedPct),
      Math.max(0, rawProposedPct),
    );
    const projectedAfter = remainingBudget.minus(totals.grandTotal);
    return { utilizedPct, proposedPct, projectedAfter };
  }, [sanctionedBudget, existingUtilized, remainingBudget, totals.grandTotal]);

  const exceedsBudget =
    selectedProject !== null && totals.grandTotal.gt(remainingBudget);
  const hasTitle = title.trim().length > 0;
  const hasLineItems = lineItems.length > 0;
  const canSubmitBuilder =
    !submitting &&
    Boolean(projectId) &&
    Boolean(cloudProviderId) &&
    hasTitle &&
    hasLineItems &&
    !exceedsBudget;

  async function importBoq(file?: File) {
    if (!file) return;
    try {
      const rows = await serviceRows(file);
      const seen = new Set<string>();
      const lines = rows.map(([skuCode, q]) => {
        const rc = rateCards.find((r) => r.skuCode === skuCode?.trim()),
          quantity = Number(q);
        if (
          !rc ||
          seen.has(rc.skuCode) ||
          !Number.isSafeInteger(quantity) ||
          quantity < 1
        )
          throw Error(
            "Check approved SKU and positive integer quantity: " + skuCode,
          );
        seen.add(rc.skuCode);
        return {
          skuCode: rc.skuCode,
          unit: rc.unit,
          serviceName: rc.serviceName,
          unitRate: rc.unitRate,
          quantity,
        };
      });
      setLineItems(lines);
      setBoqFileName(file.name);
      setFeedback({
        type: "success",
        text:
          locale === "mr"
            ? `${file.name} मधून ${lines.length} सेवा आयटम आयात केले`
            : `Imported ${lines.length} line item${lines.length === 1 ? "" : "s"} from ${file.name}`,
      });
    } catch (e) {
      setFeedback({ type: "error", text: String(e) });
    }
  }
  const handleAddLineItem = () => {
    const rc = rateCards.find((r) => r.id === selectedSku);
    if (!rc) return;
    setLineItems((prev) => {
      const existing = prev.find((i) => i.skuCode === rc.skuCode);
      if (existing) {
        return prev.map((i) =>
          i.skuCode === rc.skuCode ? { ...i, quantity: i.quantity + 1 } : i,
        );
      }
      return [
        ...prev,
        {
          skuCode: rc.skuCode,
          serviceName: rc.serviceName,
          unit: rc.unit,
          unitRate: rc.unitRate,
          quantity: 1,
        },
      ];
    });
  };

  const handleCreateRequisition = async (submitImmediately: boolean) => {
    if (!projectId || !cloudProviderId || lineItems.length === 0) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await apiFetch("/api/requisitions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId,
          cloudProviderId,
          title,
          justification: justification || undefined,
          durationMonths: Number(durationMonths),
          submitImmediately,
          lineItems: lineItems.map((i) => ({
            skuCode: i.skuCode,
            serviceName: i.serviceName,
            quantity: Number(i.quantity),
            unitRate: i.unitRate,
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setFeedback({
          type: "error",
          text: json.error || "Failed to create requisition",
        });
        return;
      }
      setFeedback({
        type: "success",
        text: `Requisition ${json.data?.requisition?.requisitionNo || ""} created`,
      });
      setTitle("");
      setJustification("");
      setLineItems([]);
      setBoqFileName(null);
      setActiveTab("workflow");
    } finally {
      setSubmitting(false);
    }
  };

  const handleMahaitReview = async (
    id: string,
    decision: "TECH_APPROVED" | "TECH_CLARIFICATION" | "REJECTED",
  ) => {
    setBusyKey(`${id}-${decision}`);
    setFeedback(null);
    try {
      const scrutinyRemarks =
        remarksMap[id]?.trim() ||
        (decision === "TECH_APPROVED"
          ? "BoQ verified against approved MeitY CSP rate card."
          : "Clarification requested during technical scrutiny.");
      const res = await apiFetch(`/api/requisitions/${id}/mahait-review`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision, scrutinyRemarks }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setFeedback({ type: "error", text: json.error || "Review failed" });
        return;
      }
      setFeedback({
        type: "success",
        text: `Updated requisition (${decision})`,
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleRequisitionAction = async (
    id: string,
    action: "SUBMIT" | "DEPT_APPROVE" | "REJECT",
  ) => {
    setBusyKey(`${id}-${action}`);
    setFeedback(null);
    try {
      const res = await apiFetch(`/api/requisitions/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          remarks: remarksMap[id]?.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setFeedback({ type: "error", text: json.error || "Action failed" });
        return;
      }
      setFeedback({ type: "success", text: `Requisition updated (${action})` });
    } finally {
      setBusyKey(null);
    }
  };

  const handleSanction = async (id: string) => {
    setBusyKey(`${id}-SANCTION`);
    setFeedback(null);
    try {
      const res = await apiFetch(`/api/requisitions/${id}/sanction`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          remarks: remarksMap[id]?.trim() || "Approved & Sanctioned",
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setFeedback({ type: "error", text: json.error || "Sanction failed" });
        return;
      }
      setFeedback({ type: "success", text: "Work Order issued successfully" });
      requests.refresh?.();
    } finally {
      setBusyKey(null);
    }
  };

  const handleRecommendCsp = async (req: RequisitionRecord) => {
    const selected = recommendMap[req.id] ?? [];
    if (!selected.length) {
      setFeedback({
        type: "error",
        text: "Select at least one approved CSP to recommend.",
      });
      return;
    }
    setBusyKey(`${req.id}-RECOMMEND`);
    setFeedback(null);
    try {
      const res = await apiFetch(`/api/requisitions/${req.id}/recommend-csp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cloudProviderIds: selected,
          scrutinyRemarks:
            remarksMap[req.id]?.trim() ||
            "Reviewed by MahaIT and recommended to CSP(s) for formal quotation.",
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setFeedback({
          type: "error",
          text: json.error || "Failed to recommend to CSP",
        });
        return;
      }
      setFeedback({
        type: "success",
        text: `Recommended ${req.requisitionNo} to ${selected.length} CSP(s) for quotation.`,
      });
      requests.refresh?.();
    } finally {
      setBusyKey(null);
    }
  };

  const handleSubmitQuotation = async (
    req: RequisitionRecord,
    providerId: string,
    form: (typeof quoteFormMap)[string],
  ) => {
    const monthlyCost = form?.monthlyCost?.trim();
    if (!monthlyCost || Number(monthlyCost) <= 0) {
      setFeedback({
        type: "error",
        text: "Enter a valid positive monthly cost for your quotation.",
      });
      return;
    }
    setBusyKey(`${req.id}-QUOTE`);
    setFeedback(null);
    try {
      const res = await apiFetch(`/api/requisitions/${req.id}/quotations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cloudProviderId: providerId,
          quotationNo: form?.quotationNo?.trim() || undefined,
          monthlyCost,
          validUntil: form?.validUntil || undefined,
          remarks: form?.remarks?.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setFeedback({
          type: "error",
          text: json.error || "Failed to submit quotation",
        });
        return;
      }
      setFeedback({
        type: "success",
        text: `Quotation submitted for ${req.requisitionNo}.`,
      });
      requests.refresh?.();
    } finally {
      setBusyKey(null);
    }
  };

  const handleQuotationDecision = async (
    req: RequisitionRecord,
    quotationId: string,
    decision: "ACCEPT" | "REJECT",
  ) => {
    setBusyKey(`${quotationId}-${decision}`);
    setFeedback(null);
    try {
      const res = await apiFetch(
        `/api/requisitions/${req.id}/quotations/${quotationId}/decision`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            decision,
            remarks: remarksMap[req.id]?.trim() || undefined,
          }),
        },
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        setFeedback({
          type: "error",
          text: json.error || "Failed to save quotation decision",
        });
        return;
      }
      setFeedback({
        type: "success",
        text:
          decision === "ACCEPT"
            ? "Quotation accepted! You can now issue the Work Order."
            : "Quotation rejected.",
      });
      requests.refresh?.();
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="w-full space-y-6">
      {/* Executive Page Header */}
      <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 pb-5 border-b border-slate-200/80">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#b94700]">
            <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              {locale === "mr" ? "खरेदी व कार्यादेश" : "Procurement & Work Orders"}
            </span>
          </div>
          <h1 className="text-2xl sm:text-[28px] font-semibold tracking-tight text-[#190e09] leading-tight">
            {t("requisitions.title")}
          </h1>
          <p className="text-sm text-slate-600 max-w-3xl">
            {t("requisitions.subtitle")}
          </p>
        </div>

        <SmoothTabs
          layoutId="requisitionsActiveTab"
          variant="tray"
          activeKey={activeTab}
          onChange={setActiveTab}
          className="shrink-0 self-start sm:self-end"
          tabs={[
            ...(canBuild
              ? [
                  {
                    key: "builder" as ReqTab,
                    label: t("requisitions.tabBuilder"),
                    icon: FilePlus2,
                  },
                ]
              : []),
            {
              key: "workflow" as ReqTab,
              label: t("requisitions.tabWorkflow"),
              icon: FileSpreadsheet,
            },
            ...(canReadOrders ? [{
              key: "workorders" as ReqTab,
              label: t("requisitions.tabWorkOrders"),
              icon: FileCheck2,
            }] : []),
          ]}
        />
      </header>

      <PageHelpBanner pageKey="requisitions" />

      <AnimatePresence mode="wait">
        {feedback && (
          <motion.div
            key={feedback.text}
            role={feedback.type === "error" ? "alert" : "status"}
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-medium ${
              feedback.type === "success"
                ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                : "bg-rose-50 border-rose-200 text-rose-900"
            }`}
          >
            <span className="inline-flex items-center gap-2.5 min-w-0">
              {feedback.type === "success" ? (
                <CheckCircle2
                  className="w-4 h-4 text-emerald-600 shrink-0"
                  aria-hidden="true"
                />
              ) : (
                <AlertTriangle
                  className="w-4 h-4 text-rose-600 shrink-0"
                  aria-hidden="true"
                />
              )}
              <span className="break-words">{feedback.text}</span>
            </span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              aria-label={locale === "mr" ? "संदेश बंद करा" : "Dismiss message"}
              className="p-1 rounded-md opacity-70 hover:opacity-100 hover:bg-black/5 transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Filter Bar for Workbench & Work Orders */}
      {activeTab !== "builder" && (
        <div className="flex flex-wrap items-center gap-3 p-3 rounded-xl bg-[#faf9f7] border border-slate-200/80">
          <div className="relative flex-1 min-w-[220px]">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t("common.searchPlaceholder")}
              aria-label={t("common.search")}
              className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-200 bg-white text-sm text-[#190e09] placeholder:text-slate-400 hover:border-slate-300 focus:outline-none focus:border-[#b94700] focus:ring-2 focus:ring-[#b94700]/20 transition-colors"
            />
          </div>
          {activeTab === "workflow" && (
            <div className="relative">
              <select
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as "ALL" | RequisitionStatus)
                }
                aria-label={t("common.status")}
                className="appearance-none h-10 pl-3.5 pr-9 rounded-lg border border-slate-200 bg-white text-sm font-medium text-[#190e09] hover:border-slate-300 focus:outline-none focus:border-[#b94700] focus:ring-2 focus:ring-[#b94700]/20 transition-colors cursor-pointer"
              >
                {REQ_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st === "ALL" ? t("common.all") : t(`statuses.${st}`)}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
            </div>
          )}
          {(searchQuery || (activeTab === "workflow" && statusFilter !== "ALL")) && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setStatusFilter("ALL");
              }}
              className="h-10 px-3 rounded-lg text-xs font-semibold text-slate-600 hover:text-[#b94700] hover:bg-orange-50/70 transition-colors cursor-pointer inline-flex items-center gap-1"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
              {locale === "mr" ? "फिल्टर साफ करा" : "Clear"}
            </button>
          )}
        </div>
      )}

      {builder &&
        [projectQuery, providerQuery, rates].map((q, i) =>
          q.isError ? <Retry key={i} retry={q.refetch} /> : null,
        )}
      {loading ? (
        <RowsPlaceholder />
      ) : (
        <SmoothTabPanel panelKey={activeTab}>
          {/* Tab 1: Requisition Builder */}
          {activeTab === "builder" && canBuild && (
            <div className="grid lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-8 rounded-2xl bg-white border border-slate-200/90 shadow-2xs overflow-hidden divide-y divide-slate-100">
                {/* Section 1: Project & Empaneled CSP */}
                <section className="p-5 sm:p-6 space-y-4">
                  <div className="flex items-center gap-2.5">
                    <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#190e09] text-white text-[11px] font-bold shrink-0">
                      1
                    </span>
                    <div>
                      <h2 className="text-sm font-semibold text-[#190e09] leading-tight">
                        {locale === "mr"
                          ? "प्रकल्प व मंजूर क्लाउड सेवा प्रदाता"
                          : "Project & Cloud Service Provider"}
                      </h2>
                      <p className="text-xs text-slate-500">
                        {locale === "mr"
                          ? "बजेट आणि दरपत्रकाची पडताळणी या निवडीवर आधारित असेल"
                          : "Budget caps and approved SKU rate cards load automatically"}
                      </p>
                    </div>
                  </div>

                  <div className="grid sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label
                        htmlFor="req-project-select"
                        className="block text-xs font-semibold text-slate-700"
                      >
                        {t("requisitions.selectProject")}
                        <span className="text-[#b94700] ml-0.5">*</span>
                      </label>
                      <div className="relative">
                        <FolderKanban
                          className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                          aria-hidden="true"
                        />
                        <select
                          id="req-project-select"
                          value={projectId}
                          onChange={(e) => setProjectId(e.target.value)}
                          className="appearance-none w-full h-10 pl-9 pr-9 rounded-lg border border-slate-200 bg-white text-sm text-[#190e09] hover:border-slate-300 focus:outline-none focus:border-[#b94700] focus:ring-2 focus:ring-[#b94700]/20 transition-colors cursor-pointer"
                        >
                          <option value="">
                            {t("requisitions.selectProject")}
                          </option>
                          {projects.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.code} — {p.name}
                            </option>
                          ))}
                        </select>
                        <ChevronDown
                          className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                          aria-hidden="true"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="req-csp-select"
                        className="block text-xs font-semibold text-slate-700"
                      >
                        {t("requisitions.selectCsp")}
                        <span className="text-[#b94700] ml-0.5">*</span>
                      </label>
                      <div className="relative">
                        <Cloud
                          className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                          aria-hidden="true"
                        />
                        <select
                          id="req-csp-select"
                          value={cloudProviderId}
                          onChange={(e) => {
                            setCloudProviderId(e.target.value);
                            setLineItems([]);
                            setBoqFileName(null);
                          }}
                          className="appearance-none w-full h-10 pl-9 pr-9 rounded-lg border border-slate-200 bg-white text-sm text-[#190e09] hover:border-slate-300 focus:outline-none focus:border-[#b94700] focus:ring-2 focus:ring-[#b94700]/20 transition-colors cursor-pointer"
                        >
                          <option value="">{t("requisitions.selectCsp")}</option>
                          {providers.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.code} — {c.name}
                            </option>
                          ))}
                        </select>
                        <ChevronDown
                          className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                          aria-hidden="true"
                        />
                      </div>
                    </div>
                  </div>
                </section>

                {/* Section 2: Requisition Details */}
                <section className="p-5 sm:p-6 space-y-4">
                  <div className="flex items-center gap-2.5">
                    <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#190e09] text-white text-[11px] font-bold shrink-0">
                      2
                    </span>
                    <div>
                      <h2 className="text-sm font-semibold text-[#190e09] leading-tight">
                        {locale === "mr"
                          ? "मागणीचे तपशील"
                          : "Requisition Details"}
                      </h2>
                      <p className="text-xs text-slate-500">
                        {locale === "mr"
                          ? "कार्यकाळ व तांत्रिक गरजेचे स्पष्ट वर्णन नोंदवा"
                          : "Describe the workload scope, contract term, and business need"}
                      </p>
                    </div>
                  </div>

                  <div className="grid sm:grid-cols-12 gap-4">
                    <div className="sm:col-span-12 space-y-1.5">
                      <label
                        htmlFor="req-title-input"
                        className="block text-xs font-semibold text-slate-700"
                      >
                        {t("requisitions.reqTitle")}
                        <span className="text-[#b94700] ml-0.5">*</span>
                      </label>
                      <input
                        id="req-title-input"
                        required
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder={
                          locale === "mr"
                            ? "उदा., प्रोडक्शन कुबर्नेट्स आणि मॅनेज्ड पोस्टग्रेस क्लस्टर"
                            : "e.g., Production Kubernetes & Managed Postgres Cluster"
                        }
                        className="w-full h-10 px-3.5 rounded-lg border border-slate-200 bg-white text-sm text-[#190e09] placeholder:text-slate-400 hover:border-slate-300 focus:outline-none focus:border-[#b94700] focus:ring-2 focus:ring-[#b94700]/20 transition-colors"
                      />
                    </div>

                    <div className="sm:col-span-4 space-y-1.5">
                      <label
                        htmlFor="req-duration-input"
                        className="block text-xs font-semibold text-slate-700"
                      >
                        {t("requisitions.durationMonths")}
                      </label>
                      <div className="relative">
                        <input
                          id="req-duration-input"
                          type="text"
                          inputMode="numeric"
                          maxLength={3}
                          value={durationMonths}
                          onChange={(e) => {
                            const raw = sanitizeInteger(e.target.value, 3);
                            const num = raw
                              ? Math.min(120, Math.max(1, Number(raw)))
                              : 1;
                            setDurationMonths(num);
                          }}
                          className="w-full h-10 pl-3.5 pr-16 rounded-lg border border-slate-200 bg-white text-sm font-medium text-[#190e09] tabular-nums hover:border-slate-300 focus:outline-none focus:border-[#b94700] focus:ring-2 focus:ring-[#b94700]/20 transition-colors"
                        />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-slate-400 pointer-events-none">
                          {locale === "mr" ? "महिने" : "months"}
                        </span>
                      </div>
                    </div>

                    <div className="sm:col-span-8 space-y-1.5">
                      <label
                        htmlFor="req-justification-input"
                        className="block text-xs font-semibold text-slate-700"
                      >
                        {t("requisitions.justification")}
                      </label>
                      <input
                        id="req-justification-input"
                        value={justification}
                        onChange={(e) => setJustification(e.target.value)}
                        placeholder={
                          locale === "mr"
                            ? "उदा., नागरिक सेवेसाठी उच्च उपलब्धता आणि DR आवश्यकता"
                            : "e.g., High-availability citizen service hosting & DR readiness"
                        }
                        className="w-full h-10 px-3.5 rounded-lg border border-slate-200 bg-white text-sm text-[#190e09] placeholder:text-slate-400 hover:border-slate-300 focus:outline-none focus:border-[#b94700] focus:ring-2 focus:ring-[#b94700]/20 transition-colors"
                      />
                    </div>
                  </div>
                </section>

                {/* Section 3: Bill of Quantities (BoQ) */}
                <section className="p-5 sm:p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#190e09] text-white text-[11px] font-bold shrink-0">
                        3
                      </span>
                      <div>
                        <h2 className="text-sm font-semibold text-[#190e09] leading-tight">
                          {locale === "mr"
                            ? "सेवा यादी (Bill of Quantities)"
                            : "Bill of Quantities (BoQ)"}
                        </h2>
                        <p className="text-xs text-slate-500">
                          {locale === "mr"
                            ? "मंजूर रेट कार्डमधून SKU जोडा किंवा CSV/XLSX आयात करा"
                            : "Add SKUs from the approved rate card or import a CSV / XLSX sheet"}
                        </p>
                      </div>
                    </div>
                    {lineItems.length > 0 && (
                      <span className="inline-flex items-center rounded-full bg-orange-50 border border-orange-200 px-2.5 py-0.5 text-xs font-semibold text-[#963900] tabular-nums">
                        {lineItems.length}{" "}
                        {lineItems.length === 1
                          ? locale === "mr"
                            ? "सेवा"
                            : "item"
                          : locale === "mr"
                            ? "सेवा"
                            : "items"}
                      </span>
                    )}
                  </div>

                  {/* SKU Picker Toolbar */}
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <div className="relative flex-1 min-w-0">
                      <label htmlFor="req-sku-select" className="sr-only">
                        {t("requisitions.addLineItem")}
                      </label>
                      <select
                        id="req-sku-select"
                        value={selectedSku}
                        onChange={(e) => setSelectedSku(e.target.value)}
                        disabled={rateCards.length === 0}
                        className="appearance-none w-full h-10 pl-3.5 pr-9 rounded-lg border border-slate-200 bg-white text-sm text-[#190e09] hover:border-slate-300 focus:outline-none focus:border-[#b94700] focus:ring-2 focus:ring-[#b94700]/20 disabled:bg-slate-50 disabled:text-slate-400 transition-colors cursor-pointer"
                      >
                        {rateCards.length === 0 ? (
                          <option value="">
                            {locale === "mr"
                              ? "निवडलेल्या CSP साठी कोणतेही मंजूर SKU नाहीत"
                              : "No approved SKUs for selected CSP"}
                          </option>
                        ) : (
                          rateCards.map((rc) => (
                            <option key={rc.id} value={rc.id}>
                              {rc.skuCode} · {rc.serviceName} (
                              {formatINR(rc.unitRate)} / {rc.unit})
                            </option>
                          ))
                        )}
                      </select>
                      <ChevronDown
                        className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                        aria-hidden="true"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleAddLineItem}
                      disabled={!selectedSku}
                      className="h-10 shrink-0 inline-flex items-center justify-center gap-1.5 px-4 rounded-lg bg-[#190e09] hover:bg-[#b94700] text-white text-sm font-semibold transition-colors cursor-pointer disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed whitespace-nowrap"
                    >
                      <Plus className="w-4 h-4" aria-hidden="true" />
                      {t("requisitions.addLineItem")}
                    </button>
                  </div>

                  {/* BoQ Template Download, Instructions & CSV/XLSX Upload Dropzone */}
                  <div className="rounded-xl border border-slate-200/90 bg-[#faf9f7] p-3.5 sm:p-4 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div className="min-w-0 space-y-0.5">
                        <div className="text-xs font-semibold text-[#190e09] leading-snug break-words">
                          {locale === "mr"
                            ? "BoQ स्प्रेडशीट टेम्पलेट डाउनलोड व अपलोड करा"
                            : "Import BoQ Spreadsheet (Template Format)"}
                        </div>
                        <p className="text-[11px] text-slate-600 leading-relaxed">
                          {locale === "mr"
                            ? "प्रथम टेम्पलेट डाउनलोड करा, मंजूर SKU व संख्या भरा आणि तीच फाइल अपलोड करा."
                            : "Download the official template first, fill approved SKU codes and quantities, then upload it below."}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            void downloadBoqTemplate("csv", rateCards)
                          }
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:border-[#b94700] hover:text-[#b94700] px-2.5 text-xs font-semibold text-[#190e09] transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          {locale === "mr" ? "CSV टेम्पलेट" : "CSV Template"}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void downloadBoqTemplate("xlsx", rateCards)
                          }
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-orange-300 bg-orange-50/70 hover:bg-orange-100 hover:border-[#b94700] px-2.5 text-xs font-semibold text-[#b94700] transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          {locale === "mr" ? "XLSX टेम्पलेट" : "XLSX Template"}
                        </button>
                      </div>
                    </div>

                    <label
                      htmlFor="boq-file-upload"
                      onDragOver={(e) => {
                        e.preventDefault();
                        setIsDraggingBoq(true);
                      }}
                      onDragLeave={() => setIsDraggingBoq(false)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setIsDraggingBoq(false);
                        void importBoq(e.dataTransfer.files?.[0]);
                      }}
                      className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-dashed px-4 py-3 transition-colors cursor-pointer ${
                        isDraggingBoq
                          ? "border-[#b94700] bg-orange-50/70"
                          : "border-slate-300 bg-white hover:border-[#b94700]/70 hover:bg-orange-50/30"
                      }`}
                    >
                      <input
                        id="boq-file-upload"
                        type="file"
                        className="sr-only"
                        accept=".csv,.xlsx"
                        onChange={(e) => {
                          void importBoq(e.target.files?.[0]);
                          e.target.value = "";
                        }}
                      />
                      <div className="flex items-start sm:items-center gap-3 min-w-0">
                        <span className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-[#faf9f7] border border-slate-200 text-[#b94700] shrink-0">
                          <UploadCloud className="w-4 h-4" aria-hidden="true" />
                        </span>
                        <div className="min-w-0 space-y-0.5">
                          <div className="text-xs font-semibold text-[#190e09] leading-snug break-words">
                            {boqFileName
                              ? boqFileName
                              : locale === "mr"
                                ? "मंजूर सेवा यादी आयात करा (सध्याच्या आयटम्स बदलतील)"
                                : "Upload filled BoQ spreadsheet (replaces current items)"}
                          </div>
                          <div className="text-[11px] text-slate-500 leading-snug break-words">
                            {locale === "mr"
                              ? "ड्रॅग व ड्रॉप करा किंवा फाइल निवडा · कॉलम: skuCode, quantity"
                              : "Drag & drop or click to browse · .csv or .xlsx · Columns: skuCode, quantity"}
                          </div>
                        </div>
                      </div>
                      <span className="inline-flex items-center justify-center px-3 py-1.5 rounded-lg bg-[#faf9f7] border border-slate-200 text-xs font-semibold text-[#190e09] shrink-0 whitespace-nowrap">
                        {locale === "mr" ? "फाइल निवडा" : "Choose File"}
                      </span>
                    </label>

                    <div className="rounded-lg border border-slate-200/80 bg-white px-3.5 py-2.5 text-[11px] text-slate-600 space-y-1.5">
                      <div className="font-semibold text-[#190e09]">
                        {locale === "mr"
                          ? "अपलोड सूचना (आवश्यक फॉरमॅट)"
                          : "Template Instructions"}
                      </div>
                      <ul className="list-disc pl-4 space-y-1 leading-relaxed">
                        {locale === "mr" ? (
                          <>
                            <li>
                              वरील <strong className="text-[#190e09]">CSV</strong> किंवा{" "}
                              <strong className="text-[#190e09]">XLSX</strong> टेम्पलेट डाउनलोड करा आणि पहिली ओळ अचूक{" "}
                              <code className="px-1 py-0.5 rounded bg-slate-100 text-[#190e09]">
                                skuCode,quantity
                              </code>{" "}
                              अशीच ठेवा.
                            </li>
                            <li>
                              फक्त <strong className="text-[#190e09]">१ वर्कशीट</strong> व{" "}
                              <strong className="text-[#190e09]">२ कॉलम</strong> वापरा — अतिरिक्त कॉलम किंवा फॉर्म्युला वापरू नका.
                            </li>
                            <li>
                              निवडलेल्या CSP चे फक्त मंजूर SKU कोड (पुनरावृत्तीशिवाय) आणि{" "}
                              <strong className="text-[#190e09]">quantity</strong> साठी धन पूर्णांक (1 ते 500 ओळी, कमाल 1 MB) भरा.
                            </li>
                            <li>
                              फाइल अपलोड केल्यावर सध्याची BoQ यादी नवीन यादीने बदलली जाईल.
                            </li>
                          </>
                        ) : (
                          <>
                            <li>
                              Download the <strong className="text-[#190e09]">CSV</strong> or{" "}
                              <strong className="text-[#190e09]">XLSX</strong> template above and keep row 1 headers exactly as{" "}
                              <code className="px-1 py-0.5 rounded bg-slate-100 text-[#190e09]">
                                skuCode,quantity
                              </code>
                              .
                            </li>
                            <li>
                              Use only <strong className="text-[#190e09]">1 worksheet</strong> and{" "}
                              <strong className="text-[#190e09]">2 columns</strong> — do not add extra columns or formulas.
                            </li>
                            <li>
                              Enter approved SKU codes for the selected CSP (no duplicates) and positive whole numbers for{" "}
                              <strong className="text-[#190e09]">quantity</strong> (1–500 rows, max 1 MB).
                            </li>
                            <li>
                              Uploading a valid file replaces the current BoQ line items below.
                            </li>
                          </>
                        )}
                      </ul>
                    </div>
                  </div>

                  {/* Line Items Table or Helpful Empty State */}
                  {lineItems.length === 0 ? (
                    <div className="rounded-xl border border-slate-200/80 bg-slate-50/50 py-8 px-4 text-center space-y-1.5">
                      <div className="mx-auto w-9 h-9 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-400">
                        <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
                      </div>
                      <p className="text-sm font-semibold text-slate-700">
                        {locale === "mr"
                          ? "अद्याप कोणतीही सेवा जोडलेली नाही"
                          : "No BoQ line items added yet"}
                      </p>
                      <p className="text-xs text-slate-500 max-w-md mx-auto">
                        {locale === "mr"
                          ? "वरील ड्रॉपडाउनमधून रेट कार्ड SKU निवडा आणि 'जोडा' क्लिक करा, किंवा CSV/XLSX फाइल अपलोड करा."
                          : "Select an approved rate card SKU above and click Add Rate Card SKU, or upload a CSV/XLSX BoQ sheet."}
                      </p>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-slate-200/90 overflow-hidden">
                      <div className="overflow-x-auto">
                        <table className="mobile-records w-full text-left text-xs">
                          <thead className="bg-[#faf9f7] text-slate-600 border-b border-slate-200 whitespace-nowrap">
                            <tr>
                              <th className="py-2.5 pl-4 pr-2 w-12 text-center font-semibold">
                                #
                              </th>
                              <th className="py-2.5 px-3 font-semibold">
                                {t("onboarding.serviceName")}
                              </th>
                              <th className="py-2.5 px-3 text-right font-semibold">
                                {t("onboarding.unitRate")}
                              </th>
                              <th className="py-2.5 px-3 text-center font-semibold">
                                {t("requisitions.quantity")}
                              </th>
                              <th className="py-2.5 px-3 text-right font-semibold">
                                {t("requisitions.monthlyCost")}
                              </th>
                              <th className="py-2.5 pl-2 pr-4 w-12">
                                <span className="sr-only">
                                  {t("common.actions")}
                                </span>
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 bg-white">
                            {lineItems.map((item, idx) => {
                              const rowMonthly = new Decimal(item.unitRate).mul(
                                item.quantity || 0,
                              );
                              return (
                                <tr
                                  key={item.skuCode}
                                  className="hover:bg-slate-50/70 transition-colors max-md:px-4"
                                >
                                  <td
                                    data-label="#"
                                    className="py-3 pl-4 pr-2 text-center text-slate-400 font-medium tabular-nums"
                                  >
                                    {idx + 1}
                                  </td>
                                  <td
                                    data-label={t("onboarding.serviceName")}
                                    className="py-3 px-3 min-w-[200px]"
                                  >
                                    <div className="font-semibold text-[#190e09]">
                                      {item.serviceName}
                                    </div>
                                    <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                                      <span className="font-medium text-slate-600">
                                        {item.skuCode}
                                      </span>
                                      <span className="mx-1.5 text-slate-300">
                                        ·
                                      </span>
                                      {item.unit}
                                    </div>
                                  </td>
                                  <td
                                    data-label={t("onboarding.unitRate")}
                                    className="py-3 px-3 text-right text-slate-700 tabular-nums whitespace-nowrap"
                                  >
                                    {formatINR(item.unitRate)}
                                  </td>
                                  <td
                                    data-label={t("requisitions.quantity")}
                                    className="py-3 px-3"
                                  >
                                    <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white overflow-hidden">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setLineItems((prev) =>
                                            prev.map((x) =>
                                              x.skuCode === item.skuCode
                                                ? {
                                                    ...x,
                                                    quantity: Math.max(
                                                      1,
                                                      x.quantity - 1,
                                                    ),
                                                  }
                                                : x,
                                            ),
                                          )
                                        }
                                        disabled={item.quantity <= 1}
                                        aria-label={`Decrease quantity for ${item.skuCode}`}
                                        className="w-10 sm:w-7 h-8 inline-flex items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-[#190e09] disabled:opacity-40 cursor-pointer transition-colors"
                                      >
                                        <Minus className="w-3 h-3" aria-hidden="true" />
                                      </button>
                                      <input
                                        type="text"
                                        inputMode="numeric"
                                        maxLength={6}
                                        aria-label={`Quantity for ${item.skuCode}`}
                                        value={item.quantity}
                                        onChange={(e) => {
                                          const raw = sanitizeInteger(
                                            e.target.value,
                                            6,
                                          );
                                          const qty = Math.max(
                                            1,
                                            Number(raw) || 1,
                                          );
                                          setLineItems((prev) =>
                                            prev.map((x) =>
                                              x.skuCode === item.skuCode
                                                ? { ...x, quantity: qty }
                                                : x,
                                            ),
                                          );
                                        }}
                                        className="w-12 h-8 text-center border-x border-slate-200 text-xs font-semibold text-[#190e09] tabular-nums focus:outline-none focus:bg-orange-50/40"
                                      />
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setLineItems((prev) =>
                                            prev.map((x) =>
                                              x.skuCode === item.skuCode
                                                ? {
                                                    ...x,
                                                    quantity: Math.min(
                                                      999999,
                                                      x.quantity + 1,
                                                    ),
                                                  }
                                                : x,
                                            ),
                                          )
                                        }
                                        aria-label={`Increase quantity for ${item.skuCode}`}
                                        className="w-10 sm:w-7 h-8 inline-flex items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-[#190e09] cursor-pointer transition-colors"
                                      >
                                        <Plus className="w-3 h-3" aria-hidden="true" />
                                      </button>
                                    </div>
                                  </td>
                                  <td
                                    data-label={t("requisitions.monthlyCost")}
                                    className="py-3 px-3 text-right font-semibold text-[#190e09] tabular-nums whitespace-nowrap"
                                  >
                                    {formatINR(rowMonthly)}
                                  </td>
                                  <td
                                    data-label={t("common.actions")}
                                    className="py-3 pl-2 pr-4 text-right"
                                  >
                                    <button
                                      type="button"
                                      aria-label={`Remove ${item.skuCode}`}
                                      onClick={() =>
                                        setLineItems((prev) =>
                                          prev.filter(
                                            (x) => x.skuCode !== item.skuCode,
                                          ),
                                        )
                                      }
                                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer transition-colors"
                                    >
                                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                                    </button>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                          <tfoot className="bg-[#faf9f7] border-t border-slate-200">
                            <tr className="max-md:px-4">
                              <td
                                colSpan={4}
                                className="py-2.5 px-4 text-right text-xs font-semibold text-slate-600"
                              >
                                {t("requisitions.estimatedMonthly")}
                              </td>
                              <td className="py-2.5 px-3 text-right text-sm font-bold text-[#190e09] tabular-nums whitespace-nowrap">
                                {formatINR(totals.monthly)}
                              </td>
                              <td />
                            </tr>
                          </tfoot>
                        </table>
                      </div>
                    </div>
                  )}
                </section>
              </div>

              {/* Sticky Cost & Budget Summary Card */}
              <aside className="lg:col-span-4 lg:sticky lg:top-4 rounded-2xl bg-white border border-slate-200/90 p-5 sm:p-6 shadow-2xs space-y-5">
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
                  <h2 className="text-sm font-semibold text-[#190e09]">
                    {t("dashboard.budgetUtilization")}
                  </h2>
                  {selectedProject && (
                    <span className="text-[11px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md tabular-nums">
                      {selectedProject.code}
                    </span>
                  )}
                </div>

                {selectedProject && (
                  <div className="p-4 rounded-xl bg-[#faf9f7] border border-slate-200/80 space-y-3">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-xs font-medium text-slate-600">
                        {t("dashboard.remainingBudget")}
                      </span>
                      <span className="text-[11px] font-medium text-slate-500 tabular-nums">
                        / {formatINR(sanctionedBudget)}
                      </span>
                    </div>
                    <div className="text-2xl font-bold tracking-tight text-[#190e09] tabular-nums leading-none">
                      {formatINR(remainingBudget)}
                    </div>

                    {/* Stacked Utilization Preview Bar */}
                    <div className="space-y-1.5 pt-1">
                      <div
                        className="h-2 w-full rounded-full bg-slate-200/80 overflow-hidden flex"
                        role="img"
                        aria-label={`Budget utilization ${Math.round(budgetBar.utilizedPct)}% existing, ${Math.round(budgetBar.proposedPct)}% proposed`}
                      >
                        {budgetBar.utilizedPct > 0 && (
                          <div
                            className="h-full bg-[#190e09] transition-all duration-300"
                            style={{ width: `${budgetBar.utilizedPct}%` }}
                          />
                        )}
                        {budgetBar.proposedPct > 0 && (
                          <div
                            className={`h-full transition-all duration-300 ${
                              exceedsBudget ? "bg-rose-500" : "bg-[#b94700]"
                            }`}
                            style={{ width: `${budgetBar.proposedPct}%` }}
                          />
                        )}
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-[#190e09]" />
                          {locale === "mr" ? "वापर" : "Used"}{" "}
                          {Math.round(budgetBar.utilizedPct)}%
                        </span>
                        {totals.grandTotal.gt(0) && (
                          <span
                            className={`inline-flex items-center gap-1.5 font-semibold ${
                              exceedsBudget ? "text-rose-700" : "text-[#963900]"
                            }`}
                          >
                            <span
                              className={`w-2 h-2 rounded-full ${
                                exceedsBudget ? "bg-rose-500" : "bg-[#b94700]"
                              }`}
                            />
                            {locale === "mr" ? "हा प्रस्ताव" : "This req"}{" "}
                            {sanctionedBudget.gt(0)
                              ? `+${Math.round(totals.grandTotal.div(sanctionedBudget).mul(100).toNumber())}%`
                              : ""}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* Cost Breakdown */}
                <div className="space-y-2.5 text-xs">
                  <div className="flex justify-between items-baseline">
                    <span className="text-slate-600">
                      {t("requisitions.estimatedMonthly")}
                    </span>
                    <span className="font-semibold text-[#190e09] tabular-nums">
                      {formatINR(totals.monthly)}
                    </span>
                  </div>
                  <div className="flex justify-between items-baseline">
                    <span className="text-slate-600">
                      {t("requisitions.totalEstimated")} ({durationMonths}{" "}
                      {locale === "mr" ? "म." : "mo"})
                    </span>
                    <span className="font-semibold text-[#190e09] tabular-nums">
                      {formatINR(totals.totalEstimated)}
                    </span>
                  </div>
                  <div className="flex justify-between items-baseline">
                    <span className="text-slate-600">
                      {t("requisitions.gst18")}
                    </span>
                    <span className="font-semibold text-[#190e09] tabular-nums">
                      {formatINR(totals.gstAmount)}
                    </span>
                  </div>
                  <div className="flex justify-between items-baseline text-sm font-bold text-[#190e09] border-t border-slate-200 pt-3">
                    <span>{t("requisitions.grandTotal")}</span>
                    <span className="text-base tabular-nums text-[#b94700]">
                      {formatINR(totals.grandTotal)}
                    </span>
                  </div>
                  {selectedProject && totals.grandTotal.gt(0) && !exceedsBudget && (
                    <div className="flex justify-between items-baseline text-[11px] text-slate-500 pt-0.5">
                      <span>
                        {locale === "mr"
                          ? "मंजुरीनंतर शिल्लक बजेट"
                          : "Remaining after approval"}
                      </span>
                      <span className="font-semibold text-emerald-700 tabular-nums">
                        {formatINR(budgetBar.projectedAfter)}
                      </span>
                    </div>
                  )}
                </div>

                {/* Budget Status Banner */}
                {exceedsBudget ? (
                  <div className="flex items-start gap-2.5 text-xs font-medium text-rose-800 bg-rose-50 border border-rose-200 rounded-xl p-3">
                    <AlertTriangle
                      className="w-4 h-4 shrink-0 mt-0.5 text-rose-600"
                      aria-hidden="true"
                    />
                    <span>{t("requisitions.budgetWarning")}</span>
                  </div>
                ) : (
                  <div className="flex items-center gap-2.5 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl p-3">
                    <CheckCircle2
                      className="w-4 h-4 shrink-0 text-emerald-600"
                      aria-hidden="true"
                    />
                    <span>{t("requisitions.budgetOk")}</span>
                  </div>
                )}

                {/* Readiness Checklist (only shown until ready) */}
                {!canSubmitBuilder && !exceedsBudget && (
                  <ul className="space-y-2 text-[11px] text-slate-600 pt-1">
                    <li className="flex items-center gap-2">
                      <span
                        className={`w-4 h-4 rounded-full inline-flex items-center justify-center shrink-0 transition-colors ${
                          hasTitle
                            ? "bg-emerald-600 text-white"
                            : "border border-slate-300 bg-white"
                        }`}
                      >
                        {hasTitle && (
                          <Check className="w-2.5 h-2.5" aria-hidden="true" />
                        )}
                      </span>
                      <span className={hasTitle ? "text-slate-500 line-through decoration-slate-300" : "font-medium text-slate-700"}>
                        {locale === "mr"
                          ? "मागणीचे शीर्षक नोंदवा"
                          : "Enter a requisition title"}
                      </span>
                    </li>
                    <li className="flex items-center gap-2">
                      <span
                        className={`w-4 h-4 rounded-full inline-flex items-center justify-center shrink-0 transition-colors ${
                          hasLineItems
                            ? "bg-emerald-600 text-white"
                            : "border border-slate-300 bg-white"
                        }`}
                      >
                        {hasLineItems && (
                          <Check className="w-2.5 h-2.5" aria-hidden="true" />
                        )}
                      </span>
                      <span className={hasLineItems ? "text-slate-500 line-through decoration-slate-300" : "font-medium text-slate-700"}>
                        {locale === "mr"
                          ? "किमान १ रेट कार्ड SKU जोडा"
                          : "Add at least 1 rate card SKU"}
                      </span>
                    </li>
                  </ul>
                )}

                {/* Primary & Secondary Actions */}
                <div className="flex flex-col gap-2.5 pt-1">
                  <button
                    type="button"
                    disabled={!canSubmitBuilder}
                    onClick={() => handleCreateRequisition(true)}
                    className="w-full h-10 px-4 rounded-lg bg-[#b94700] hover:bg-[#963900] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:bg-slate-200 disabled:text-slate-600 disabled:cursor-not-allowed"
                  >
                    {submitting && (
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    )}
                    {t("requisitions.submitForApproval")}
                  </button>
                  <button
                    type="button"
                    disabled={!canSubmitBuilder}
                    onClick={() => handleCreateRequisition(false)}
                    className="w-full h-10 px-4 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 hover:border-slate-400 text-[#190e09] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:bg-slate-50 disabled:border-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed"
                  >
                    {submitting && (
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    )}
                    {t("requisitions.createDraft")}
                  </button>
                </div>
              </aside>
            </div>
          )}

          {/* Tab 2: Requisitions Workbench */}
          {activeTab === "workflow" && (
            <div className="space-y-4">
              {filteredRequisitions.length === 0 ? (
                <div className="rounded-2xl bg-white border border-slate-200/90 p-12 text-center space-y-3">
                  <div className="mx-auto w-11 h-11 rounded-full bg-[#faf9f7] border border-slate-200 flex items-center justify-center text-slate-400">
                    <FileSpreadsheet className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-[#190e09]">
                      {t("common.noRecords")}
                    </p>
                    <p className="text-xs text-slate-500">
                      {searchQuery || statusFilter !== "ALL"
                        ? locale === "mr"
                          ? "निवडलेल्या फिल्टरसाठी कोणतीही मागणी आढळली नाही."
                          : "Try adjusting your search or status filter."
                        : canBuild
                          ? locale === "mr"
                            ? "नवीन क्लाउड मागणी तयार करून सुरुवात करा."
                            : "Create your first cloud requisition to start the approval workflow."
                          : locale === "mr"
                            ? "सध्या कोणतीही मागणी उपलब्ध नाही."
                            : "No requisitions are waiting in your queue right now."}
                    </p>
                  </div>
                  {canBuild && !(searchQuery || statusFilter !== "ALL") && (
                    <button
                      type="button"
                      onClick={() => setActiveTab("builder")}
                      className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-[#b94700] hover:bg-[#963900] text-white text-xs font-semibold transition-colors cursor-pointer"
                    >
                      <FilePlus2 className="w-3.5 h-3.5" aria-hidden="true" />
                      {t("requisitions.tabBuilder")}
                    </button>
                  )}
                </div>
              ) : (
                filteredRequisitions.map((req) => (
                  <article
                    key={req.id}
                    className="rounded-2xl bg-white border border-slate-200/90 hover:border-slate-300/90 p-5 shadow-2xs transition-colors space-y-3.5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-bold text-[#b94700] tabular-nums tracking-tight">
                            {req.requisitionNo}
                          </span>
                          <StatusBadge status={req.status} />
                        </div>
                        <h3 className="text-base font-semibold text-[#190e09] mt-1 leading-snug">
                          {req.title}
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                          {req.department?.name} · {req.project?.name} ·{" "}
                          {req.cloudProvider?.name} · {req.durationMonths}{" "}
                          {t("common.months")}
                        </p>
                      </div>
                      <div className="text-left sm:text-right shrink-0">
                        <div className="text-[11px] font-medium text-slate-500">
                          {t("requisitions.grandTotal")}
                        </div>
                        <div className="text-lg font-bold tabular-nums text-[#190e09]">
                          {formatINR(req.grandTotal)}
                        </div>
                      </div>
                    </div>

                    <RequisitionStepper status={req.status} locale={locale} />

                    {!isCsp && <History id={req.id} />}
                    {req.scrutinyRemarks && (
                      <div className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-700">
                        <strong>{t("requisitions.scrutinyRemarks")}:</strong>{" "}
                        {req.scrutinyRemarks}
                      </div>
                    )}

                    <details className="group rounded-lg border border-slate-200/80 bg-[#faf9f7]/60 text-xs">
                      <summary className="list-none [&::-webkit-details-marker]:hidden cursor-pointer flex items-center justify-between gap-2 px-3 py-2 font-semibold text-slate-700 hover:text-[#190e09] transition-colors">
                        <span>
                          {locale === "mr"
                            ? "मागणी तपशील"
                            : "Review requested services"}
                        </span>
                        <ChevronDown
                          className="w-3.5 h-3.5 text-slate-400 transition-transform duration-200 group-open:rotate-180 shrink-0"
                          aria-hidden="true"
                        />
                      </summary>
                      <div className="px-3 pb-3 pt-2 border-t border-slate-200/60 space-y-2">
                        {req.justification && (
                          <p className="text-slate-600">{req.justification}</p>
                        )}
                        <div className="divide-y divide-slate-200/60">
                          {req.lineItems?.map((line, i) => (
                            <p
                              key={i}
                              className="py-1.5 text-xs text-slate-700 tabular-nums"
                            >
                              <span className="font-semibold text-slate-500">
                                {line.skuCode}
                              </span>{" "}
                              · {line.serviceName} · {line.quantity} ×{" "}
                              {formatINR(line.unitRate)}
                            </p>
                          ))}
                        </div>
                      </div>
                    </details>

                    {/* CSP Quotations Table — sealed bid: CSP sees only own quote; Dept & MahaIT see all */}
                    {req.quotations && req.quotations.length > 0 && (
                      <div className="pt-3 border-t border-slate-200/80 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                            {t("requisitions.quotationsHeading")} (
                            {req.quotations.length})
                          </h4>
                          {isCsp && (
                            <span className="text-[11px] text-slate-400">
                              Sealed bid — only visible to you & Department
                            </span>
                          )}
                        </div>
                        <div className="divide-y divide-slate-100">
                          {req.quotations.map((q) => (
                            <div
                              key={q.id}
                              className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                            >
                              <div className="space-y-0.5 min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-semibold text-[#190e09]">
                                    {q.cloudProvider?.name || "CSP"}
                                  </span>
                                  {q.quotationNo && (
                                    <span className="font-mono text-slate-400">
                                      {q.quotationNo}
                                    </span>
                                  )}
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                      q.status === "ACCEPTED"
                                        ? "bg-emerald-50 text-emerald-700"
                                        : q.status === "SUBMITTED"
                                          ? "bg-violet-50 text-violet-700"
                                          : q.status === "REJECTED"
                                            ? "bg-rose-50 text-rose-700"
                                            : "bg-amber-50 text-amber-700"
                                    }`}
                                  >
                                    {q.status}
                                  </span>
                                </div>
                                {q.status !== "REQUESTED" ? (
                                  <div className="text-slate-600 tabular-nums">
                                    Monthly:{" "}
                                    <strong className="text-[#190e09]">
                                      {formatINR(q.monthlyCost)}
                                    </strong>{" "}
                                    · Total (incl. 18% GST):{" "}
                                    <strong className="text-[#b94700]">
                                      {formatINR(q.grandTotal)}
                                    </strong>
                                    {q.validUntil && (
                                      <>
                                        {" "}
                                        · Valid until{" "}
                                        {formatDate(q.validUntil, locale)}
                                      </>
                                    )}
                                  </div>
                                ) : (
                                  <div className="text-slate-400">
                                    Recommended — awaiting quotation submission
                                  </div>
                                )}
                                {q.remarks && (
                                  <p className="text-slate-500">{q.remarks}</p>
                                )}
                                {q.decisionRemarks && (
                                  <p className="text-slate-500 italic">
                                    Decision note: {q.decisionRemarks}
                                  </p>
                                )}
                              </div>

                              {canDecideQuotation &&
                                q.status === "SUBMITTED" &&
                                req.status === "QUOTATION_SUBMITTED" && (
                                  <div className="flex items-center gap-2 shrink-0">
                                    <button
                                      type="button"
                                      disabled={busyKey === `${q.id}-ACCEPT`}
                                      onClick={() =>
                                        handleQuotationDecision(
                                          req,
                                          q.id,
                                          "ACCEPT",
                                        )
                                      }
                                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                                    >
                                      {busyKey === `${q.id}-ACCEPT` && (
                                        <Loader2 className="w-3 h-3 animate-spin" />
                                      )}
                                      {t("requisitions.acceptQuotation")}
                                    </button>
                                    <button
                                      type="button"
                                      disabled={busyKey === `${q.id}-REJECT`}
                                      onClick={() =>
                                        handleQuotationDecision(
                                          req,
                                          q.id,
                                          "REJECT",
                                        )
                                      }
                                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 disabled:opacity-60 text-xs font-semibold cursor-pointer"
                                    >
                                      {t("requisitions.rejectQuotation")}
                                    </button>
                                  </div>
                                )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* MahaIT Panel: Recommend Requisition to Approved CSP(s) */}
                    {canReview &&
                      [
                        "DEPT_APPROVED",
                        "TECH_APPROVED",
                        "RECOMMENDED_TO_CSP",
                        "QUOTATION_SUBMITTED",
                      ].includes(req.status) &&
                      providers.length > 0 && (
                        <div className="pt-3 border-t border-slate-200/80 space-y-2.5 bg-[#faf9f7] -mx-5 px-5 py-3">
                          <div className="text-xs font-semibold text-[#190e09]">
                            {locale === "mr"
                              ? "कोटेशनसाठी पात्र CSP निवडा"
                              : "Recommend to approved CSP(s) for quotation"}
                          </div>
                          <div className="flex flex-wrap gap-3">
                            {providers.map((p) => {
                              const already = req.quotations?.some(
                                (q) => q.cloudProviderId === p.id,
                              );
                              const checked =
                                (recommendMap[req.id] ?? []).includes(p.id) ||
                                false;
                              return (
                                <label
                                  key={p.id}
                                  className={`inline-flex items-center gap-2 text-xs px-3 py-1.5 rounded-lg border cursor-pointer transition-colors ${
                                    already
                                      ? "bg-emerald-50 border-emerald-200 text-emerald-800 cursor-default"
                                      : checked
                                        ? "bg-[#b94700]/10 border-[#b94700] text-[#963900] font-semibold"
                                        : "bg-white border-slate-200 text-slate-700 hover:border-slate-300"
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    disabled={already}
                                    checked={already || checked}
                                    onChange={(e) => {
                                      setRecommendMap((prev) => {
                                        const curr = prev[req.id] ?? [];
                                        return {
                                          ...prev,
                                          [req.id]: e.target.checked
                                            ? [...curr, p.id]
                                            : curr.filter((x) => x !== p.id),
                                        };
                                      });
                                    }}
                                  />
                                  <span>
                                    {p.code} — {p.name}
                                    {already ? " (Recommended)" : ""}
                                  </span>
                                </label>
                              );
                            })}
                          </div>
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <button
                              type="button"
                              disabled={
                                busyKey === `${req.id}-RECOMMEND` ||
                                !(recommendMap[req.id]?.length > 0)
                              }
                              onClick={() => handleRecommendCsp(req)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#190e09] hover:bg-[#b94700] disabled:opacity-40 text-white text-xs font-semibold cursor-pointer transition-colors"
                            >
                              {busyKey === `${req.id}-RECOMMEND` && (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              )}
                              {t("requisitions.recommendCsp")}
                            </button>
                          </div>
                        </div>
                      )}

                    {/* CSP Panel: Submit Formal Quotation */}
                    {canSubmitQuotation &&
                      (req.status === "RECOMMENDED_TO_CSP" ||
                        req.status === "QUOTATION_SUBMITTED") &&
                      req.quotations?.map((myInvite) => {
                        if ((isCsp && myInvite.cloudProviderId !== user.cloudProviderId) || myInvite.status === "ACCEPTED") {
                          return null;
                        }
                        const form = quoteFormMap[myInvite.id] ?? {
                          quotationNo: myInvite.quotationNo || "",
                          monthlyCost: myInvite.monthlyCost || "",
                          validUntil: myInvite.validUntil
                            ? myInvite.validUntil.slice(0, 10)
                            : "",
                          remarks: myInvite.remarks || "",
                        };
                        const monthlyNum = Number(form.monthlyCost || 0);
                        const previewTotal =
                          monthlyNum > 0
                            ? monthlyNum * req.durationMonths * 1.18
                            : 0;
                        return (
                          <div key={myInvite.id} className="pt-3 border-t border-slate-200/80 space-y-3 bg-[#faf9f7] -mx-5 px-5 py-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-[#190e09]">
                                {!isCsp && `${myInvite.cloudProvider?.name ?? myInvite.cloudProviderId}: `}
                                {myInvite.status === "SUBMITTED"
                                  ? "Update your submitted quotation"
                                  : "Submit your quotation for this requisition"}
                              </span>
                              {previewTotal > 0 && (
                                <span className="text-xs text-slate-600 tabular-nums">
                                  Total ({req.durationMonths} mo + 18% GST):{" "}
                                  <strong className="text-[#b94700]">
                                    {formatINR(previewTotal)}
                                  </strong>
                                </span>
                              )}
                            </div>
                            <div className="grid sm:grid-cols-4 gap-2.5 text-xs">
                              <input
                                placeholder="Quotation No (optional)"
                                value={form.quotationNo}
                                onChange={(e) =>
                                  setQuoteFormMap((prev) => ({
                                    ...prev,
                                    [myInvite.id]: {
                                      ...form,
                                      quotationNo: e.target.value,
                                    },
                                  }))
                                }
                                className="px-3 py-2 rounded-lg border border-slate-200 bg-white"
                              />
                              <input
                                type="number"
                                min="1"
                                step="0.01"
                                placeholder="Monthly Cost (INR) *"
                                value={form.monthlyCost}
                                onChange={(e) =>
                                  setQuoteFormMap((prev) => ({
                                    ...prev,
                                    [myInvite.id]: {
                                      ...form,
                                      monthlyCost: e.target.value,
                                    },
                                  }))
                                }
                                className="px-3 py-2 rounded-lg border border-slate-200 bg-white font-mono"
                              />
                              <input
                                type="date"
                                value={form.validUntil}
                                onChange={(e) =>
                                  setQuoteFormMap((prev) => ({
                                    ...prev,
                                    [myInvite.id]: {
                                      ...form,
                                      validUntil: e.target.value,
                                    },
                                  }))
                                }
                                className="px-3 py-2 rounded-lg border border-slate-200 bg-white"
                              />
                              <input
                                placeholder="SLA / commercial terms"
                                value={form.remarks}
                                onChange={(e) =>
                                  setQuoteFormMap((prev) => ({
                                    ...prev,
                                    [myInvite.id]: {
                                      ...form,
                                      remarks: e.target.value,
                                    },
                                  }))
                                }
                                className="px-3 py-2 rounded-lg border border-slate-200 bg-white"
                              />
                            </div>
                            <button
                              type="button"
                              disabled={
                                busyKey === `${req.id}-QUOTE` ||
                                !(monthlyNum > 0)
                              }
                              onClick={() => handleSubmitQuotation(req, myInvite.cloudProviderId, form)}
                              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#b94700] hover:bg-[#963900] disabled:opacity-40 text-white text-xs font-semibold cursor-pointer"
                            >
                              {busyKey === `${req.id}-QUOTE` && (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              )}
                              {t("requisitions.submitQuotation")}
                            </button>
                          </div>
                        );
                      })}

                    <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100">
                      {(canReview ||
                        canDeptReview ||
                        canDecideQuotation ||
                        (canBuild && req.status === "MAHAIT_SCRUTINY")) && (
                        <input
                          placeholder={t("requisitions.scrutinyRemarks")}
                          aria-label={t("requisitions.scrutinyRemarks")}
                          value={remarksMap[req.id] || ""}
                          onChange={(e) =>
                            setRemarksMap((prev) => ({
                              ...prev,
                              [req.id]: e.target.value,
                            }))
                          }
                          className="flex-1 min-w-[200px] h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs text-[#190e09] placeholder:text-slate-400 focus:outline-none focus:border-[#b94700] focus:ring-2 focus:ring-[#b94700]/20 transition-colors"
                        />
                      )}

                      {canBuild &&
                        (req.status === "DRAFT" ||
                          req.status === "MAHAIT_SCRUTINY") && (
                          <button
                            type="button"
                            disabled={busyKey === `${req.id}-SUBMIT`}
                            onClick={() =>
                              handleRequisitionAction(req.id, "SUBMIT")
                            }
                            className="h-9 inline-flex items-center gap-1.5 px-4 rounded-lg bg-[#b94700] hover:bg-[#963900] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer transition-colors"
                          >
                            {busyKey === `${req.id}-SUBMIT` && (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                            )}
                            {t("requisitions.submitForApproval")}
                          </button>
                        )}

                      {canDeptReview &&
                        req.status === "SUBMITTED_TO_APPROVING_AUTH" && (
                          <>
                            {canDeptApprove && (
                              <button
                                type="button"
                                disabled={busyKey === `${req.id}-DEPT_APPROVE`}
                                onClick={() =>
                                  handleRequisitionAction(req.id, "DEPT_APPROVE")
                                }
                                className="h-9 inline-flex items-center gap-1.5 px-4 rounded-lg bg-[#190e09] hover:bg-[#b94700] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer transition-colors"
                              >
                                {busyKey === `${req.id}-DEPT_APPROVE` && (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                                )}
                                {t("requisitions.deptApprove")}
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={busyKey === `${req.id}-REJECT`}
                              onClick={() =>
                                handleRequisitionAction(req.id, "REJECT")
                              }
                              className="h-9 inline-flex items-center gap-1.5 px-4 rounded-lg bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white border border-rose-200 hover:border-rose-600 disabled:opacity-60 text-xs font-semibold cursor-pointer transition-colors"
                            >
                              {busyKey === `${req.id}-REJECT` && (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                              )}
                              {t("requisitions.rejectReq")}
                            </button>
                          </>
                        )}

                      {canReview &&
                        (req.status === "DEPT_APPROVED" ||
                          req.status === "FINANCE_SANCTIONED") && (
                          <>
                            <button
                              type="button"
                              disabled={
                                busyKey === `${req.id}-TECH_CLARIFICATION`
                              }
                              onClick={() =>
                                handleMahaitReview(req.id, "TECH_CLARIFICATION")
                              }
                              className="h-9 inline-flex items-center gap-1.5 px-4 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer transition-colors"
                            >
                              {busyKey === `${req.id}-TECH_CLARIFICATION` && (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                              )}
                              {t("requisitions.requestClarification")}
                            </button>
                            <button
                              type="button"
                              disabled={busyKey === `${req.id}-REJECTED`}
                              onClick={() =>
                                handleMahaitReview(req.id, "REJECTED")
                              }
                              className="h-9 inline-flex items-center gap-1.5 px-4 rounded-lg bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white border border-rose-200 hover:border-rose-600 disabled:opacity-60 text-xs font-semibold cursor-pointer transition-colors"
                            >
                              {busyKey === `${req.id}-REJECTED` && (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                              )}
                              {t("requisitions.rejectReq")}
                            </button>
                          </>
                        )}

                      {canSanction &&
                        (req.status === "QUOTATION_ACCEPTED" ||
                          req.status === "TECH_APPROVED") && (
                          <button
                            type="button"
                            disabled={busyKey === `${req.id}-SANCTION`}
                            onClick={() => handleSanction(req.id)}
                            className="h-9 inline-flex items-center gap-1.5 px-4 rounded-lg bg-[#190e09] hover:bg-[#b94700] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer transition-colors"
                          >
                            {busyKey === `${req.id}-SANCTION` && (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                            )}
                            {t("requisitions.issueWorkOrder")}
                          </button>
                        )}

                      {canSeePayments && req.status === "WORK_ORDER_ISSUED" && (
                        <Link
                          href="/dashboard/payments"
                          className="h-9 inline-flex items-center gap-1.5 px-4 rounded-lg bg-[#b94700] hover:bg-[#963900] text-white text-xs font-semibold transition-colors"
                        >
                          {t("requisitions.generateInvoice")} →
                        </Link>
                      )}
                    </div>
                  </article>
                ))
              )}
            </div>
          )}

          {/* Tab 3: Issued Work Orders */}
          {canReadOrders && activeTab === "workorders" && (
            <div className="rounded-2xl bg-white border border-slate-200/90 shadow-2xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="mobile-records w-full text-left text-xs">
                  <thead className="bg-[#faf9f7] text-slate-600 border-b border-slate-200 whitespace-nowrap">
                    <tr>
                      <th className="py-3 pl-5 pr-3 w-14 text-center font-semibold">
                        {locale === "mr" ? "अ.क्र." : "#"}
                      </th>
                      <th className="py-3 px-3 font-semibold">
                        {t("requisitions.workOrderNo")}
                      </th>
                      <th className="py-3 px-3 font-semibold">
                        {t("requisitions.reqNo")}
                      </th>
                      <th className="py-3 px-3 font-semibold">
                        {t("onboarding.cspName")}
                      </th>
                      <th className="py-3 px-3 text-right font-semibold">
                        {t("requisitions.baseSanctioned")}
                      </th>
                      <th className="py-3 px-3 text-right font-semibold">
                        {t("requisitions.gstValue")}
                      </th>
                      <th className="py-3 px-3 text-right font-semibold">
                        {t("requisitions.lockedTotal")}
                      </th>
                      <th className="py-3 px-3 font-semibold">
                        {t("requisitions.validity")}
                      </th>
                      <th className="py-3 pl-3 pr-5 text-right font-semibold">
                        {t("common.actions")}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredWorkOrders.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="py-12 px-4 text-center">
                          <div className="mx-auto w-10 h-10 rounded-full bg-[#faf9f7] border border-slate-200 flex items-center justify-center text-slate-400 mb-2">
                            <FileCheck2 className="w-5 h-5" aria-hidden="true" />
                          </div>
                          <p className="text-sm font-semibold text-[#190e09]">
                            {t("common.noRecords")}
                          </p>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {locale === "mr"
                              ? "मंजुरीनंतर जारी केलेले कार्यादेश येथे दिसतील."
                              : "Issued work orders appear here once requisitions are sanctioned."}
                          </p>
                        </td>
                      </tr>
                    ) : (
                      filteredWorkOrders.map((wo, idx) => {
                        const serialNo = (orders.page - 1) * pageSize + idx + 1;
                        return (
                          <tr
                            key={wo.id}
                            className="hover:bg-[#faf9f7]/80 transition-colors"
                          >
                            <td
                              data-label={locale === "mr" ? "अ.क्र." : "#"}
                              className="py-3.5 pl-5 pr-3 text-center font-medium text-slate-400 tabular-nums"
                            >
                              {serialNo}
                            </td>
                            <td
                              data-label={t("requisitions.workOrderNo")}
                              className="py-3.5 px-3"
                            >
                              <button
                                type="button"
                                onClick={() => setSelectedWorkOrder(wo)}
                                className="font-semibold text-[#190e09] hover:text-[#b94700] hover:underline underline-offset-2 transition-colors cursor-pointer text-left tabular-nums"
                              >
                                {wo.workOrderNo}
                              </button>
                            </td>
                            <td
                              data-label={t("requisitions.reqNo")}
                              className="py-3.5 px-3 text-slate-600 tabular-nums"
                            >
                              {wo.requisition?.requisitionNo || "—"}
                            </td>
                            <td
                              data-label={t("onboarding.cspName")}
                              className="py-3.5 px-3 text-slate-800 font-medium"
                            >
                              {wo.cloudProvider?.name || "—"}
                            </td>
                            <td
                              data-label={t("requisitions.baseSanctioned")}
                              className="py-3.5 px-3 text-right text-slate-700 tabular-nums whitespace-nowrap"
                            >
                              {formatINR(wo.sanctionedAmount)}
                            </td>
                            <td
                              data-label={t("requisitions.gstValue")}
                              className="py-3.5 px-3 text-right text-slate-600 tabular-nums whitespace-nowrap"
                            >
                              {formatINR(wo.gstAmount)}
                            </td>
                            <td
                              data-label={t("requisitions.lockedTotal")}
                              className="py-3.5 px-3 text-right font-semibold text-[#190e09] tabular-nums whitespace-nowrap"
                            >
                              <div>{formatINR(wo.totalContractValue)}</div>
                              <span className="inline-flex items-center gap-1 mt-0.5 px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-[10px] font-semibold text-emerald-700">
                                {t("requisitions.budgetLocked")}
                              </span>
                            </td>
                            <td
                              data-label={t("requisitions.validity")}
                              className="py-3.5 px-3 whitespace-nowrap text-slate-700 tabular-nums"
                            >
                              {formatDate(wo.validFrom, locale)} →{" "}
                              {formatDate(wo.validTo, locale)}
                            </td>
                            <td
                              data-label={t("common.actions")}
                              className="py-3.5 pl-3 pr-5 text-right"
                            >
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => setSelectedWorkOrder(wo)}
                                  className="h-8 inline-flex items-center gap-1.5 px-3 rounded-lg border border-slate-200 bg-white text-[#190e09] text-xs font-semibold hover:bg-slate-50 hover:border-slate-300 cursor-pointer transition-colors"
                                >
                                  <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                                  {locale === "mr" ? "तपशील" : "View"}
                                </button>
                                {!user.id.startsWith("demo-") && (
                                  <a
                                    href={apiUrl(`/api/work-orders/${wo.id}/pdf`)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="h-8 inline-flex items-center gap-1.5 px-3 rounded-lg bg-[#b94700] text-white text-xs font-semibold hover:bg-[#963900] transition-colors whitespace-nowrap"
                                  >
                                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                                    {t("common.downloadPdf")}
                                  </a>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </SmoothTabPanel>
      )}
      {requests.controls}
      {orders.controls}

      {/* Work Order Details Modal */}
      <Modal
        open={!!selectedWorkOrder}
        onClose={() => setSelectedWorkOrder(null)}
        size="2xl"
        icon={FileCheck2}
        title={selectedWorkOrder?.workOrderNo ?? "Work Order Details"}
        subtitle={
          selectedWorkOrder?.requisition?.title
            ? `${selectedWorkOrder.requisition.requisitionNo} · ${selectedWorkOrder.requisition.title}`
            : selectedWorkOrder?.requisition?.requisitionNo
        }
      >
        {selectedWorkOrder && (
          <div className="space-y-5 text-xs">
            {/* Key Metadata */}
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-1">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <Building2 className="w-3.5 h-3.5 text-[#0f295c]" />
                  {locale === "mr" ? "विभाग व प्रकल्प" : "Department & Project"}
                </div>
                <div className="font-bold text-slate-900">
                  {selectedWorkOrder.requisition?.department?.name || "—"}
                </div>
                <div className="flex items-center gap-1.5 text-slate-600">
                  <FolderKanban className="w-3.5 h-3.5 text-slate-400" />
                  <span>
                    {selectedWorkOrder.requisition?.project?.name || "—"}
                    {selectedWorkOrder.requisition?.project?.code
                      ? ` (${selectedWorkOrder.requisition.project.code})`
                      : ""}
                  </span>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-1">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <Cloud className="w-3.5 h-3.5 text-[#b94700]" />
                  {t("onboarding.cspName")}
                </div>
                <div className="font-bold text-slate-900">
                  {selectedWorkOrder.cloudProvider?.name || "—"}
                </div>
                <div className="font-mono text-[11px] text-slate-500">
                  {selectedWorkOrder.cloudProvider?.code || "—"}
                  {selectedWorkOrder.cloudProvider?.meityEmpanelmentNo
                    ? ` · ${selectedWorkOrder.cloudProvider.meityEmpanelmentNo}`
                    : ""}
                </div>
              </div>
            </div>

            {/* Financial Summary */}
            <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
              <div className="flex items-center justify-between px-4 py-2.5 bg-slate-50 border-b border-slate-200">
                <span className="inline-flex items-center gap-1.5 font-bold text-slate-800">
                  <IndianRupee className="w-3.5 h-3.5 text-emerald-700" />
                  {locale === "mr"
                    ? "मंजूर आर्थिक तपशील"
                    : "Sanctioned Financial Summary"}
                </span>
                <span className="inline-flex items-center rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                  {t("requisitions.budgetLocked")}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-100">
                <div className="p-4">
                  <div className="text-[11px] text-slate-500">
                    {t("requisitions.baseSanctioned")}
                  </div>
                  <div className="mt-1 text-base font-bold font-mono text-slate-900 tabular-nums">
                    {formatINR(selectedWorkOrder.sanctionedAmount)}
                  </div>
                </div>
                <div className="p-4">
                  <div className="text-[11px] text-slate-500">
                    {t("requisitions.gstValue")}
                  </div>
                  <div className="mt-1 text-base font-bold font-mono text-slate-700 tabular-nums">
                    {formatINR(selectedWorkOrder.gstAmount)}
                  </div>
                </div>
                <div className="p-4 bg-emerald-50/40">
                  <div className="text-[11px] font-semibold text-emerald-800">
                    {t("requisitions.lockedTotal")}
                  </div>
                  <div className="mt-1 text-base font-bold font-mono text-emerald-800 tabular-nums">
                    {formatINR(selectedWorkOrder.totalContractValue)}
                  </div>
                </div>
              </div>
            </div>

            {/* Validity & Issuance */}
            <div className="grid gap-3 sm:grid-cols-3 rounded-xl border border-slate-200 bg-slate-50/50 px-4 py-3">
              <div>
                <div className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                  <Calendar className="w-3 h-3" />
                  {locale === "mr" ? "जारी दिनांक" : "Issued Date"}
                </div>
                <div className="mt-0.5 font-semibold text-slate-900">
                  {formatDate(selectedWorkOrder.issuedAt, locale)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">
                  {t("requisitions.validity")}
                </div>
                <div className="mt-0.5 font-semibold text-slate-900">
                  {formatDate(selectedWorkOrder.validFrom, locale)} →{" "}
                  {formatDate(selectedWorkOrder.validTo, locale)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">
                  {locale === "mr" ? "कालावधी" : "Contract Duration"}
                </div>
                <div className="mt-0.5 font-semibold text-slate-900">
                  {selectedWorkOrder.requisition?.durationMonths
                    ? `${selectedWorkOrder.requisition.durationMonths} ${
                        locale === "mr" ? "महिने" : "months"
                      }`
                    : "—"}
                </div>
              </div>
            </div>

            {/* Contracted Line Items (BoQ) */}
            {Array.isArray(selectedWorkOrder.requisition?.lineItems) &&
              selectedWorkOrder.requisition.lineItems.length > 0 && (
                <div className="rounded-xl border border-slate-200 overflow-hidden">
                  <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 font-bold text-slate-800">
                    {locale === "mr"
                      ? "करारबद्ध सेवा तपशील (BoQ)"
                      : "Contracted Services (BoQ)"}
                  </div>
                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-slate-100">
                      <thead className="bg-white text-[11px] uppercase text-slate-500">
                        <tr>
                          <th className="px-3.5 py-2 text-left w-12">#</th>
                          <th className="px-3.5 py-2 text-left">SKU / Service</th>
                          <th className="px-3.5 py-2 text-right">Qty</th>
                          <th className="px-3.5 py-2 text-right">Unit Rate</th>
                          <th className="px-3.5 py-2 text-right">Monthly</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {selectedWorkOrder.requisition.lineItems.map(
                          (item, i) => (
                            <tr key={`${item.skuCode}-${i}`}>
                              <td className="px-3.5 py-2 font-mono text-slate-400">
                                {i + 1}
                              </td>
                              <td className="px-3.5 py-2">
                                <div className="font-semibold text-slate-900">
                                  {item.serviceName}
                                </div>
                                <div className="font-mono text-[11px] text-slate-500">
                                  {item.skuCode}
                                </div>
                              </td>
                              <td className="px-3.5 py-2 text-right tabular-nums text-slate-700">
                                {item.quantity}
                              </td>
                              <td className="px-3.5 py-2 text-right font-mono tabular-nums text-slate-700">
                                {formatINR(item.unitRate)}
                              </td>
                              <td className="px-3.5 py-2 text-right font-mono font-semibold tabular-nums text-slate-900">
                                {formatINR(
                                  item.monthlyCost ??
                                    Number(item.unitRate || 0) *
                                      Number(item.quantity || 0),
                                )}
                              </td>
                            </tr>
                          ),
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

            {/* Footer Actions */}
            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setSelectedWorkOrder(null)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                {locale === "mr" ? "बंद करा" : "Close"}
              </button>
              {!user.id.startsWith("demo-") && (
                <a
                  href={apiUrl(`/api/work-orders/${selectedWorkOrder.id}/pdf`)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#b94700] px-4 py-2 text-xs font-semibold text-white hover:bg-[#8f3800] transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  {t("common.downloadPdf")}
                </a>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

export default function RequisitionsPage() {
  return (
    <Suspense fallback={<TablePageSkeleton rows={6} cols={6} showKpis={true} showTabs={true} />}>
      <RequisitionsContent />
    </Suspense>
  );
}
