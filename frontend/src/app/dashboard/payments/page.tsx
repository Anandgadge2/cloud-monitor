"use client";

import { can } from "@/lib/access";
import { usePagedList } from "@/components/dashboard/PagedList";
import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import Decimal from "decimal.js";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  Calculator,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CreditCard,
  FileDown,
  FilePlus2,
  FileText,
  Info,
  Landmark,
  Loader2,
  Search,
  Zap,
} from "lucide-react";
import { useToastFeedback } from "@/components/ui/ToastProvider";
import { useDashboardUser } from "@/components/layout/DashboardShell";
import {
  pageSize,
  RowsPlaceholder,
  Retry,
  useOptions,
} from "@/components/dashboard/queries";
import { TablePageSkeleton } from "@/components/ui/Skeleton";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { PageHelpBanner } from "@/components/ui/PageHelpBanner";
import { SmoothTabs, SmoothTabPanel } from "@/components/ui/SmoothTabs";
import { InvoiceStepper } from "@/components/ui/WorkflowStepper";
import { computeInvoicePreview, formatDate, formatINR } from "@/lib/utils";
import { apiFetch, apiUrl, openApiDocument, uploadEvidence } from "@/lib/api";
import {
  sanitizeDecimal,
  sanitizeRef,
  validateMoney,
} from "@/lib/validation";
import { useAppLocale } from "@/i18n/LocaleProvider";
import type {
  InvoiceRecord,
  PaymentLedgerStatus,
  WorkOrderRecord,
} from "@/types/portal";

type PayTab = "submit" | "ledger";
const PAY_STATUSES: Array<"ALL" | PaymentLedgerStatus> = [
  "ALL",
  "INVOICE_SUBMITTED",
  "DELIVERY_CONFIRMED",
  "MATCHED",
  "APPROVED_FOR_PAYMENT",
  "DEPT_PAID_TO_MAHAIT",
  "MAHAIT_DISBURSED_TO_CSP",
  "DISPUTED",
];

function getProgressPercent(status: PaymentLedgerStatus): number {
  switch (status) {
    case "INVOICE_SUBMITTED":
      return 20;
    case "DELIVERY_CONFIRMED":
      return 30;
    case "MATCHED":
      return 40;
    case "APPROVED_FOR_PAYMENT":
      return 60;
    case "DEPT_PAID_TO_MAHAIT":
      return 80;
    case "MAHAIT_DISBURSED_TO_CSP":
      return 100;
    case "DISPUTED":
      return 50;
  }
}

function PaymentsContent() {
  const t = useTranslations();
  const searchParams = useSearchParams();
  const { locale } = useAppLocale();
  const { user } = useDashboardUser();

  const demo = user.id.startsWith("demo-");
  const sandboxGatewayEnabled =
    !demo &&
    process.env.NODE_ENV !== "production" &&
    process.env.NEXT_PUBLIC_DISABLE_DEMO !== "true";
  const admin = user.role === "MAHAIT_ADMIN";
  const department = user.role.startsWith("DEPT_");
  const canSubmitInvoice = can(user, "invoices:submit");
  const canVerifyMatch = can(user, "invoices:verify") && (admin || !department);
  const canConfirm = can(user, "invoices:verify") && (admin || department);
  const canApproveDelivery = canConfirm;
  const canRecordLeg1 = can(user, "invoices:leg1_remit");
  const canDisburseLeg2 = can(user, "invoices:leg2_disburse");
  const mr = locale === "mr";
  const [disputeReasons, setDisputeReasons] = useState<Record<string, string>>({});
  const [resubmitDocUrls, setResubmitDocUrls] = useState<Record<string, string>>({});

  const statusParam = searchParams.get("status");
  const initialStatus: "ALL" | PaymentLedgerStatus =
    statusParam && PAY_STATUSES.includes(statusParam as PaymentLedgerStatus)
      ? (statusParam as PaymentLedgerStatus)
      : "ALL";

  const [activeTab, setActiveTab] = useState<PayTab>(
    statusParam ? "ledger" : canSubmitInvoice ? "submit" : "ledger",
  );
  const [submitting, setSubmitting] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useToastFeedback();

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | PaymentLedgerStatus>(
    initialStatus,
  );

  const [workOrderChoice, setWorkOrderId] = useState("");
  const [invoiceNo, setInvoiceNo] = useState("");
  const [billingPeriodStart, setBillingPeriodStart] = useState("");
  const [billingPeriodEnd, setBillingPeriodEnd] = useState("");
  const [baseAmount, setBaseAmount] = useState("");
  const [invoiceDocUrl, setInvoiceDocUrl] = useState("");
  const [invoiceDocName, setInvoiceDocName] = useState("");
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadingDoc, setUploadingDoc] = useState(false);

  const [legRefMap, setLegRefMap] = useState<Record<string, string>>({});
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const toggleExpanded = (id: string) =>
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));

  useEffect(() => {
    const sp = searchParams.get("status");
    if (sp && PAY_STATUSES.includes(sp as PaymentLedgerStatus)) {
      setStatusFilter(sp as PaymentLedgerStatus);
      setActiveTab("ledger");
    }
  }, [searchParams]);

  const preview = useMemo(
    () => computeInvoicePreview(baseAmount),
    [baseAmount],
  );

  const ledger = usePagedList<InvoiceRecord>(
    activeTab === "ledger" ? "/api/invoices" : null,
    "invoices",
    searchQuery,
    statusFilter,
  );
  const filteredInvoices = ledger.items;
  const options = useOptions<WorkOrderRecord>(
    activeTab === "submit" ? "/api/work-orders?view=options" : null,
    "workOrders",
  );
  const workOrders = options.items;
  const workOrderId = workOrderChoice || workOrders[0]?.id || "";
  const loading = ledger.loading;
  const handleInvoiceDocUpload = async (file: File) => {
    setUploadingDoc(true);
    setUploadError(null);
    setFeedback(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("folder", "csp-invoices");
      const res = await apiFetch("/api/upload", { method: "POST", body: fd });
      const json = await res.json();
      if (!res.ok || !json.success) {
        const msg = json.error || "Upload failed";
        setUploadError(msg);
        setInvoiceDocUrl("");
        setInvoiceDocName("");
        setFeedback({ type: "error", text: msg });
        return;
      }
      setInvoiceDocUrl(json.data.url);
      setInvoiceDocName(file.name);
    } catch {
      const msg = "Upload failed. Please try again.";
      setUploadError(msg);
      setFeedback({ type: "error", text: msg });
    } finally {
      setUploadingDoc(false);
    }
  };

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (invoiceNo.trim().length < 2) {
      setFeedback({ type: "error", text: "Invoice number must be at least 2 characters." });
      return;
    }
    const amountErr = validateMoney(baseAmount, {
      required: true,
      allowZero: false,
      label: "Base amount",
    });
    if (amountErr) {
      setFeedback({ type: "error", text: amountErr });
      return;
    }
    if (billingPeriodStart && billingPeriodEnd && billingPeriodEnd < billingPeriodStart) {
      setFeedback({
        type: "error",
        text: "Billing period end date must be on or after the start date.",
      });
      return;
    }
    if (!invoiceDocUrl.trim()) {
      setFeedback({
        type: "error",
        text: mr
          ? "कृपया स्वाक्षरीकृत देयक PDF अपलोड करा."
          : "Signed invoice PDF is required before submitting the invoice.",
      });
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await apiFetch("/api/invoices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          invoiceNo,
          workOrderId,
          billingPeriodStart,
          billingPeriodEnd,
          baseAmount,
          invoiceDocUrl: invoiceDocUrl || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setFeedback({
          type: "error",
          text: json.error || "Invoice submission failed",
        });
        return;
      }
      setFeedback({ type: "success", text: `Invoice ${invoiceNo} submitted` });
      setInvoiceNo("");
      setBaseAmount("");
      setInvoiceDocUrl("");
      setInvoiceDocName("");
      setUploadError(null);
      setActiveTab("ledger");
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyInvoice = async (
    id: string,
    action:
      | "RESUBMIT"
      | "CONFIRM_RECEIPT"
      | "MATCH_RATES"
      | "APPROVE_DELIVERY"
      | "DISPUTE",
  ) => {
    setBusyKey(`${id}-${action}`);
    setFeedback(null);
    try {
      const payload: Record<string, unknown> = {
        action,
        reviewedAt: filteredInvoices.find((x) => x.id === id)?.updatedAt,
      };
      if (action === "DISPUTE") {
        payload.disputeReason = disputeReasons[id]?.trim();
      } else if (action === "RESUBMIT") {
        payload.invoiceDocUrl = resubmitDocUrls[id]?.trim();
      }
      const res = await apiFetch(`/api/invoices/${id}/verify`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setFeedback({
          type: "error",
          text: json.error || "Verification failed",
        });
        return;
      }
      if (action === "DISPUTE") {
        setDisputeReasons((prev) => ({ ...prev, [id]: "" }));
      } else if (action === "RESUBMIT") {
        setResubmitDocUrls((prev) => ({ ...prev, [id]: "" }));
      }
      setFeedback({ type: "success", text: `Invoice updated (${action})` });
      ledger.refresh?.();
    } finally {
      setBusyKey(null);
    }
  };

  function printVoucher(inv: InvoiceRecord) {
    const w = window.open("", "_blank");
    if (!w) return;
    const base = new Decimal(inv.baseAmount || 0);
    const gst = new Decimal(inv.gstAmount || 0);
    const gross = new Decimal(inv.grossAmount || 0);
    const itTds = new Decimal(inv.itTdsAmount || 0);
    const gstTds = new Decimal(inv.gstTdsAmount || 0);
    const net = new Decimal(inv.netPayableToCsp || 0);
    w.document.title = inv.adviceNo ?? inv.invoiceNo;
    const paper = w.document.createElement("main");
    paper.style.cssText =
      "font:15px/1.9 system-ui;max-width:640px;margin:48px auto;white-space:pre-line;border-top:5px solid #b94700;padding-top:16px";
    paper.textContent = [
      "MahaIT Cloud · " +
        (demo ? "SAMPLE · " : "") +
        (inv.status === "MAHAIT_DISBURSED_TO_CSP"
          ? "Settlement Record"
          : "Payment Advice"),
      inv.adviceNo ? "Advice No: " + inv.adviceNo : "",
      "Invoice No: " + inv.invoiceNo + " · WO: " + (inv.workOrder?.workOrderNo || "—"),
      inv.cloudProvider?.name ? "CSP: " + inv.cloudProvider.name : "",
      "----------------------------------------",
      "Base Usage Amount: " + formatINR(base),
      "GST (18%): " + formatINR(gst),
      "Gross Amount (Leg 1: Dept -> MahaIT): " + formatINR(gross),
      "Less: IT TDS (2% of base): - " + formatINR(itTds),
      "Less: GST TDS (2% of base): - " + formatINR(gstTds),
      "Net Payable to CSP (Leg 2: MahaIT -> CSP): " + formatINR(net),
      "----------------------------------------",
      inv.deptPaymentRef ? "Leg 1 Ref: " + inv.deptPaymentRef : "Leg 1 Ref: Pending",
      inv.mahaitDisbursementRef
        ? "Leg 2 UTR: " + inv.mahaitDisbursementRef
        : "Leg 2 UTR: Pending",
      "Portal record only. Verify settlement independently.",
    ]
      .filter(Boolean)
      .join("\n");
    w.document.body.appendChild(paper);
    w.print();
  }

  const handleGatewayLeg1 = async (inv: InvoiceRecord) => {
    setBusyKey(`${inv.id}-GW-LEG1`);
    setFeedback(null);
    try {
      const initRes = await apiFetch("/api/payments/gateway/leg1/initiate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ invoiceId: inv.id }),
      });
      const initJson = await initRes.json();
      if (!initRes.ok || !initJson.success) {
        setFeedback({
          type: "error",
          text: initJson.error || "Failed to initiate Leg 1 gateway payment",
        });
        return;
      }
      const { orderId, signature, suggestedPayload } = initJson.data ?? {};
      if (!signature || !suggestedPayload) {
        setFeedback({
          type: "error",
          text: "Sandbox gateway did not return signed webhook payload.",
        });
        return;
      }
      const whRes = await apiFetch("/api/payments/gateway/leg1/webhook", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-gateway-signature": String(signature),
        },
        body: JSON.stringify(suggestedPayload),
      });
      const whJson = await whRes.json();
      if (!whRes.ok || !whJson.success) {
        setFeedback({
          type: "error",
          text: whJson.error || "Leg 1 gateway webhook verification failed",
        });
        return;
      }
      setFeedback({
        type: "success",
        text: `Sandbox Leg 1 payment completed (${orderId || inv.invoiceNo}).`,
      });
      ledger.refresh?.();
    } catch (err) {
      setFeedback({ type: "error", text: String(err) });
    } finally {
      setBusyKey(null);
    }
  };

  const handleGatewayLeg2 = async (inv: InvoiceRecord) => {
    setBusyKey(`${inv.id}-GW-LEG2`);
    setFeedback(null);
    try {
      const initRes = await apiFetch("/api/payments/gateway/leg2/initiate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ invoiceId: inv.id }),
      });
      const initJson = await initRes.json();
      if (!initRes.ok || !initJson.success) {
        setFeedback({
          type: "error",
          text: initJson.error || "Failed to initiate Leg 2 gateway payout",
        });
        return;
      }
      const { payoutId, signature, suggestedPayload } = initJson.data ?? {};
      if (!signature || !suggestedPayload) {
        setFeedback({
          type: "error",
          text: "Sandbox gateway did not return signed webhook payload.",
        });
        return;
      }
      const whRes = await apiFetch("/api/payments/gateway/leg2/webhook", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-gateway-signature": String(signature),
        },
        body: JSON.stringify(suggestedPayload),
      });
      const whJson = await whRes.json();
      if (!whRes.ok || !whJson.success) {
        setFeedback({
          type: "error",
          text: whJson.error || "Leg 2 gateway webhook verification failed",
        });
        return;
      }
      setFeedback({
        type: "success",
        text: `Sandbox Leg 2 payout settled (${payoutId || inv.invoiceNo}).`,
      });
      ledger.refresh?.();
    } catch (err) {
      setFeedback({ type: "error", text: String(err) });
    } finally {
      setBusyKey(null);
    }
  };
  const handleLeg1 = async (inv: InvoiceRecord) => {
    const ref = legRefMap[inv.id]?.trim();
    if (!ref) {
      setFeedback({
        type: "error",
        text: "Please enter Dept Challan / UTR reference",
      });
      return;
    }
    setBusyKey(`${inv.id}-LEG1`);
    setFeedback(null);
    try {
      const res = await apiFetch(`/api/invoices/${inv.id}/leg1-remittance`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reviewedAt: inv.updatedAt,
          deptPaymentRef: ref,
          deptPaidAmount: inv.grossAmount,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setFeedback({
          type: "error",
          text: json.error || "Leg 1 update failed",
        });
        return;
      }
      setLegRefMap((prev) => ({ ...prev, [inv.id]: "" }));
      setFeedback({
        type: "success",
        text: `Leg 1 recorded for ${inv.invoiceNo}`,
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleLeg2 = async (inv: InvoiceRecord) => {
    const ref = legRefMap[inv.id]?.trim();
    if (!ref) {
      setFeedback({
        type: "error",
        text: "Please enter MahaIT Bank UTR reference",
      });
      return;
    }
    setBusyKey(`${inv.id}-LEG2`);
    setFeedback(null);
    try {
      const res = await apiFetch(`/api/invoices/${inv.id}/leg2-disbursement`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "DISBURSE",
          reviewedAt: inv.updatedAt,
          mahaitDisbursementRef: ref,
          mahaitDisbursedAmount: inv.netPayableToCsp,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setFeedback({
          type: "error",
          text: json.error || "Leg 2 disbursement failed",
        });
        return;
      }
      setFeedback({
        type: "success",
        text: `Leg 2 disbursed for ${inv.invoiceNo}`,
      });
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
          {t("payments.title")}
        </h1>
        <p className="text-sm text-slate-500 mt-1">{t("payments.subtitle")}</p>
      </div>

      <PageHelpBanner pageKey="payments" />

      <AnimatePresence mode="wait">
        {feedback && (
          <motion.div
            key={feedback.text}
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className={`rounded-xl border px-4 py-3 text-sm font-medium ${
              feedback.type === "success"
                ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                : "bg-rose-50 border-rose-200 text-rose-800"
            }`}
          >
            {feedback.text}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Tabs */}
      <SmoothTabs
        layoutId="paymentsActiveTab"
        activeKey={activeTab}
        onChange={setActiveTab}
        tabs={[
          ...(canSubmitInvoice
            ? [
                {
                  key: "submit" as PayTab,
                  label: t("payments.tabSubmit"),
                  icon: FilePlus2,
                },
              ]
            : []),
          {
            key: "ledger" as PayTab,
            label: t("payments.tabLedger"),
            icon: CreditCard,
          },
        ]}
      />

      {/* Filter Bar for Ledger */}
      {activeTab === "ledger" && (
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
          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as "ALL" | PaymentLedgerStatus)
            }
            className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700"
          >
            {PAY_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st === "ALL" ? t("common.all") : t(`statuses.${st}`)}
              </option>
            ))}
          </select>
        </div>
      )}

      {options.isError && <Retry retry={options.refetch} />}
      {loading ? (
        <RowsPlaceholder />
      ) : (
        <SmoothTabPanel panelKey={activeTab}>
          {/* Tab 1: Submit CSP Invoice */}
          {activeTab === "submit" && canSubmitInvoice && (
            <div className="grid lg:grid-cols-12 gap-6">
              <form
                onSubmit={handleCreateInvoice}
                className="lg:col-span-7 rounded-2xl bg-white border border-slate-200 p-6 shadow-xs space-y-4"
              >
                <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-3.5 text-xs text-amber-900 flex items-start gap-2.5">
                  <Info className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                  <div className="space-y-1">
                    <p className="font-semibold">
                      {mr
                        ? "देयक सादर करण्यापूर्वी मासिक वापर CSV आवश्यक आहे"
                        : "Monthly Usage CSV required before submitting an invoice"}
                    </p>
                    <p className="text-amber-800/90 leading-relaxed">
                      {mr
                        ? "सर्व करारबद्ध सेवांचा (शून्य वापरासह) मासिक वापर नोंदवावा लागेल; त्यानंतरच स्वाक्षरीकृत देयक PDF स्वीकारले जाईल."
                        : "Submit monthly usage covering every contracted service SKU (including zero usage) first, then upload the signed invoice PDF."}
                    </p>
                    <Link
                      href="/dashboard/operations"
                      className="inline-flex items-center gap-1 font-semibold underline text-amber-950 hover:text-[#b94700]"
                    >
                      {mr ? "वापर आणि सहाय्य उघडा →" : "Open Usage & Support →"}
                    </Link>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    {t("payments.selectWorkOrder")}
                  </label>
                  <select
                    required
                    value={workOrderId}
                    onChange={(e) => setWorkOrderId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                  >
                    <option value="">{t("payments.selectWorkOrder")}</option>
                    {workOrders.map((wo) => (
                      <option key={wo.id} value={wo.id}>
                        {wo.workOrderNo} — {formatINR(wo.totalContractValue)}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      {t("payments.invoiceNo")}
                    </label>
                    <input
                      required
                      minLength={2}
                      maxLength={100}
                      value={invoiceNo}
                      onChange={(e) => setInvoiceNo(sanitizeRef(e.target.value, 100))}
                      placeholder="INV-CSP-2026-001"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm font-mono uppercase"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      {t("payments.baseAmount")}
                    </label>
                    <input
                      required
                      type="text"
                      inputMode="decimal"
                      value={baseAmount}
                      onChange={(e) => setBaseAmount(sanitizeDecimal(e.target.value))}
                      placeholder="100000.00"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      {t("payments.billingStart")}
                    </label>
                    <input
                      required
                      type="date"
                      value={billingPeriodStart}
                      onChange={(e) => setBillingPeriodStart(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      {t("payments.billingEnd")}
                    </label>
                    <input
                      required
                      type="date"
                      value={billingPeriodEnd}
                      onChange={(e) => setBillingPeriodEnd(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                    />
                  </div>
                </div>

                <div
                  className={`p-3.5 rounded-xl border border-dashed space-y-2 ${
                    uploadError
                      ? "border-rose-300 bg-rose-50/50"
                      : invoiceDocUrl
                        ? "border-emerald-300 bg-emerald-50/40"
                        : "border-slate-300 bg-slate-50/40"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-semibold text-slate-700">
                      {t("payments.invoiceDoc")}
                    </div>
                    <span className="text-[11px] text-slate-500">
                      PDF, JPG, or PNG (max 5 MB)
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">
                      {uploadingDoc ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600" />
                      ) : (
                        <FilePlus2 className="w-3.5 h-3.5 text-slate-500" />
                      )}
                      {uploadingDoc
                        ? t("common.uploading")
                        : invoiceDocUrl
                          ? "Replace File"
                          : "Choose File"}
                      <input
                        type="file"
                        accept=".pdf,.jpg,.jpeg,.png"
                        className="sr-only"
                        disabled={uploadingDoc}
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void handleInvoiceDocUpload(f);
                          e.target.value = "";
                        }}
                      />
                    </label>
                    {invoiceDocUrl && !uploadingDoc && (
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 truncate max-w-full">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">
                          {invoiceDocName || invoiceDocUrl}
                        </span>
                        {demo && (
                          <span className="text-[11px] text-emerald-600/80 font-normal shrink-0">
                            (demo only)
                          </span>
                        )}
                      </span>
                    )}
                  </div>
                  {uploadError && (
                    <p role="alert" className="text-xs font-medium text-rose-700">
                      {uploadError}
                    </p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={
                    submitting ||
                    uploadingDoc ||
                    !workOrderId ||
                    !baseAmount ||
                    !invoiceDocUrl
                  }
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#b94700] hover:bg-[#8f3800] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {submitting && (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  )}
                  {t("payments.submitInvoice")}
                </button>
              </form>

              {/* TDS Auto-Preview */}
              <div className="lg:col-span-5 rounded-2xl bg-gradient-to-br from-blue-50 via-white to-indigo-50 border border-blue-200 text-slate-900 p-6 shadow-xs space-y-4 h-fit">
                <div className="flex items-center gap-2 text-blue-700 text-xs font-bold uppercase tracking-wider">
                  <Calculator className="w-4 h-4" />
                  {t("payments.tdsPreviewTitle")}
                </div>

                <div className="space-y-2.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-600">
                      {t("payments.baseAmount")}
                    </span>
                    <span className="font-mono font-semibold text-slate-900">
                      {formatINR(preview.baseAmount)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">
                      {t("payments.gst18")}
                    </span>
                    <span className="font-mono font-semibold text-slate-900">
                      {formatINR(preview.gstAmount)}
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-bold">
                    <span className="text-slate-900">
                      {t("payments.grossAmount")}
                    </span>
                    <span className="font-mono text-amber-700">
                      {formatINR(preview.grossAmount)}
                    </span>
                  </div>
                  <div className="flex justify-between text-rose-700">
                    <span>{t("payments.itTds2")}</span>
                    <span className="font-mono">
                      - {formatINR(preview.itTdsAmount)}
                    </span>
                  </div>
                  <div className="flex justify-between text-rose-700">
                    <span>{t("payments.gstTds2")}</span>
                    <span className="font-mono">
                      - {formatINR(preview.gstTdsAmount)}
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-blue-200 pt-3 text-base font-bold text-emerald-700">
                    <span>{t("payments.netPayable")}</span>
                    <span className="font-mono">
                      {formatINR(preview.netPayableToCsp)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Tab 2: Two-Leg Payment Ledger */}
          {activeTab === "ledger" && (
            <div className="space-y-4">
              {filteredInvoices.length === 0 ? (
                <div className="rounded-2xl bg-white border border-slate-200 p-10 text-center text-sm text-slate-500">
                  {t("common.noRecords")}
                </div>
              ) : (
                <div className="rounded-2xl bg-white border border-slate-200 shadow-xs overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50/80 text-slate-500 border-b border-slate-200 whitespace-nowrap">
                        <tr>
                          <th className="py-3 pl-4 pr-3 w-14 text-center font-semibold">
                            {mr ? "अ.क्र." : "Sr. No."}
                          </th>
                          <th className="py-3 pr-4 font-semibold">
                            {t("payments.invoiceNo")}
                          </th>
                          <th className="py-3 pr-4 font-semibold">
                            {t("requisitions.workOrderNo")}
                          </th>
                          <th className="py-3 pr-4 font-semibold">
                            {t("onboarding.cspName")}
                          </th>
                          <th className="py-3 pr-4 text-right font-semibold">
                            {t("payments.netPayable")}
                          </th>
                          <th className="py-3 pr-4 font-semibold">
                            {t("common.status")}
                          </th>
                          <th className="py-3 pr-4 text-right font-semibold w-28">
                            {mr ? "कृती" : "Action"}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredInvoices.map((inv, idx) => {
                          const serialNo = (ledger.page - 1) * pageSize + idx + 1;
                          const isExpanded = Boolean(expandedIds[inv.id]);
                          const pct = getProgressPercent(inv.status);
                          const base = new Decimal(inv.baseAmount || 0);
                          const gross = new Decimal(inv.grossAmount || 0);
                          const gst =
                            inv.gstAmount !== undefined &&
                            inv.gstAmount !== null &&
                            inv.gstAmount !== ""
                              ? new Decimal(inv.gstAmount)
                              : gross.gt(base)
                                ? gross.minus(base)
                                : new Decimal(0);
                          const itTds = new Decimal(inv.itTdsAmount || 0);
                          const gstTds = new Decimal(inv.gstTdsAmount || 0);
                          const net = new Decimal(inv.netPayableToCsp || 0);
                          return (
                            <React.Fragment key={inv.id}>
                              <tr
                                onClick={() => toggleExpanded(inv.id)}
                                className={`cursor-pointer transition-colors hover:bg-slate-50/80 ${
                                  isExpanded ? "bg-slate-50/60" : ""
                                }`}
                              >
                                <td className="py-3 pl-4 pr-3 text-center font-mono font-semibold text-slate-500 tabular-nums whitespace-nowrap">
                                  {serialNo}
                                </td>
                                <td
                                  className="py-3 pr-4 whitespace-nowrap"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <Link
                                    href={`/dashboard/payments/${inv.id}`}
                                    className="font-mono font-bold text-slate-900 hover:text-[#b94700] hover:underline transition-colors"
                                  >
                                    {inv.invoiceNo}
                                  </Link>
                                </td>
                                <td className="py-3 pr-4 font-mono text-slate-600 whitespace-nowrap">
                                  {inv.workOrder?.workOrderNo || "—"}
                                </td>
                                <td
                                  className="py-3 pr-4 text-slate-700 max-w-[200px] truncate whitespace-nowrap"
                                  title={inv.cloudProvider?.name || undefined}
                                >
                                  {inv.cloudProvider?.name || "—"}
                                </td>
                                <td className="py-3 pr-4 text-right font-mono font-bold text-emerald-700 tabular-nums whitespace-nowrap">
                                  {formatINR(net)}
                                </td>
                                <td className="py-3 pr-4 whitespace-nowrap">
                                  <StatusBadge status={inv.status} />
                                </td>
                                <td
                                  className="py-3 pr-4 text-right whitespace-nowrap"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <div className="inline-flex items-center justify-end gap-1.5">
                                    <Link
                                      href={`/dashboard/payments/${inv.id}`}
                                      title={
                                        mr
                                          ? "देयक तपशील पहा"
                                          : "View Invoice Details"
                                      }
                                      className="inline-flex items-center gap-1 rounded-[2px] bg-[#140b07] hover:bg-[#b94700] px-2.5 py-1 text-[11px] font-semibold text-white transition-colors"
                                    >
                                      <FileText className="w-3 h-3" />
                                      {mr ? "पहा" : "View"}
                                    </Link>
                                    <button
                                      type="button"
                                      aria-expanded={isExpanded}
                                      aria-label={
                                        isExpanded
                                          ? mr
                                            ? "तपशील लपवा"
                                            : "Collapse details"
                                          : mr
                                            ? "तपशील दाखवा"
                                            : "Expand details"
                                      }
                                      onClick={() => toggleExpanded(inv.id)}
                                      className="inline-flex items-center justify-center w-6 h-6 rounded-md border border-slate-200 bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
                                    >
                                      {isExpanded ? (
                                        <ChevronUp className="w-3.5 h-3.5" />
                                      ) : (
                                        <ChevronDown className="w-3.5 h-3.5" />
                                      )}
                                    </button>
                                  </div>
                                </td>
                              </tr>
                              {isExpanded && (
                                <tr className="bg-slate-50/40">
                                  <td colSpan={7} className="p-4 sm:p-5">
                                    <div className="rounded-xl bg-white border border-slate-200 p-4 sm:p-5 space-y-4">
                                      <div className="flex flex-wrap items-start justify-between gap-4">
                                        <div className="space-y-1.5 min-w-0">
                                          <div className="flex flex-wrap items-center gap-2">
                                            <span className="font-mono text-sm font-bold text-slate-900">
                                              {inv.invoiceNo}
                                            </span>
                                            <StatusBadge status={inv.status} />
                                            {inv.adviceNo && (
                                              <span className="rounded-[2px] border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px] font-medium text-slate-600">
                                                {inv.adviceNo}
                                              </span>
                                            )}
                                          </div>
                                          <div className="text-xs text-slate-500">
                                            {inv.workOrder?.workOrderNo} ·{" "}
                                            {inv.cloudProvider?.name} ·{" "}
                                            {formatDate(inv.billingPeriodStart, locale)} →{" "}
                                            {formatDate(inv.billingPeriodEnd, locale)}
                                          </div>
                                          <div className="pt-1 flex flex-wrap items-center gap-2">
                                            <Link
                                              href={`/dashboard/payments/${inv.id}`}
                                              className="inline-flex items-center gap-1.5 rounded-[2px] bg-[#140b07] hover:bg-[#b94700] px-3.5 py-2 text-xs font-semibold text-white transition-colors"
                                            >
                                              <FileText className="w-3.5 h-3.5" />
                                              {mr ? "देयक तपशील पहा" : "View Invoice Details"}
                                            </Link>
                                          </div>
                                        </div>
                                        <div className="min-w-[260px] rounded-xl bg-slate-50 border border-slate-200/80 p-3 text-xs space-y-1">
                                          <div className="flex justify-between gap-4">
                                            <span className="text-slate-600">
                                              {mr ? "मूळ वापर रक्कम" : "Base Usage Amount"}
                                            </span>
                                            <span className="font-mono font-semibold text-slate-900">
                                              {formatINR(base)}
                                            </span>
                                          </div>
                                          <div className="flex justify-between gap-4">
                                            <span className="text-slate-600">
                                              {mr ? "GST (१८%)" : "GST (18%)"}
                                            </span>
                                            <span className="font-mono font-semibold text-slate-900">
                                              {formatINR(gst)}
                                            </span>
                                          </div>
                                          <div className="flex justify-between gap-4 border-t border-slate-200 pt-1 font-bold text-amber-800">
                                            <span>
                                              {mr
                                                ? "एकूण (टप्पा १: विभाग → MahaIT)"
                                                : "Gross Amount (Leg 1: Dept → MahaIT)"}
                                            </span>
                                            <span className="font-mono">{formatINR(gross)}</span>
                                          </div>
                                          <div className="flex justify-between gap-4 text-rose-700">
                                            <span>
                                              {mr
                                                ? "वजा: आयकर TDS (मूळ रकमेवर २%)"
                                                : "Less: IT TDS (2% of base)"}
                                            </span>
                                            <span className="font-mono">- {formatINR(itTds)}</span>
                                          </div>
                                          <div className="flex justify-between gap-4 text-rose-700">
                                            <span>
                                              {mr
                                                ? "वजा: GST TDS (मूळ रकमेवर २%)"
                                                : "Less: GST TDS (2% of base)"}
                                            </span>
                                            <span className="font-mono">- {formatINR(gstTds)}</span>
                                          </div>
                                          <div className="flex justify-between gap-4 border-t border-slate-200 pt-1 font-bold text-emerald-700">
                                            <span>
                                              {mr
                                                ? "निव्वळ देय (टप्पा २: MahaIT → CSP)"
                                                : "Net Payable to CSP (Leg 2: MahaIT → CSP)"}
                                            </span>
                                            <span className="font-mono">{formatINR(net)}</span>
                                          </div>
                                        </div>
                                      </div>

                                      {/* Leg 1 -> Leg 2 Stepper */}
                                      <InvoiceStepper status={inv.status} locale={locale} />
                                      <div className="space-y-1">
                                        <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                                          <div
                                            className={`h-full rounded-full transition-all duration-500 ${
                                              inv.status === "DISPUTED"
                                                ? "bg-rose-500"
                                                : "bg-gradient-to-r from-amber-500 via-blue-600 to-emerald-600"
                                            }`}
                                            style={{ width: `${pct}%` }}
                                          />
                                        </div>
                                      </div>

                                      {/* Two-Leg Visual Traceability */}
                                      <div className="grid md:grid-cols-2 gap-3">
                                        <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3.5 text-xs space-y-1">
                                          <div className="font-bold text-amber-900 flex items-center gap-1.5">
                                            <Landmark className="w-3.5 h-3.5" />
                                            {t("payments.leg1Badge")}
                                          </div>
                                          {inv.deptPaymentRef ? (
                                            <div className="text-amber-800 space-y-0.5">
                                              <div>
                                                Ref:{" "}
                                                <span className="font-mono font-semibold">
                                                  {inv.deptPaymentRef}
                                                </span>
                                              </div>
                                              <div>
                                                {formatINR(inv.deptPaidAmount)} ·{" "}
                                                {formatDate(inv.deptPaidAt, locale)}
                                              </div>
                                            </div>
                                          ) : (
                                            <div className="text-amber-700/80">
                                              {t("payments.pendingLeg1")}
                                            </div>
                                          )}
                                        </div>

                                        <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5 text-xs space-y-1">
                                          <div className="font-bold text-emerald-900 flex items-center gap-1.5">
                                            <CheckCircle2 className="w-3.5 h-3.5" />
                                            {t("payments.leg2Badge")}
                                          </div>
                                          {inv.mahaitDisbursementRef ? (
                                            <div className="text-emerald-800 space-y-0.5">
                                              <div>
                                                UTR:{" "}
                                                <span className="font-mono font-semibold">
                                                  {inv.mahaitDisbursementRef}
                                                </span>
                                              </div>
                                              <div>
                                                {formatINR(inv.mahaitDisbursedAmount)} ·{" "}
                                                {formatDate(inv.mahaitDisbursedAt, locale)}
                                              </div>
                                            </div>
                                          ) : (
                                            <div className="text-emerald-700/80">
                                              {t("payments.pendingLeg2")}
                                            </div>
                                          )}
                                        </div>
                                      </div>

                                      <div className="text-sm flex flex-wrap gap-3 items-center">
                                        {inv.invoiceDocUrl?.startsWith("/api/upload/") && (
                                          <a
                                            className="underline cursor-pointer"
                                            target="_blank"
                                            rel="noreferrer"
                                            href={apiUrl(inv.invoiceDocUrl)}
                                            onClick={(e) => {
                                              e.preventDefault();
                                              void openApiDocument(inv.invoiceDocUrl!).catch(
                                                (err) => {
                                                  setFeedback({
                                                    type: "error",
                                                    text:
                                                      err instanceof Error
                                                        ? err.message
                                                        : "Unable to open invoice document.",
                                                  });
                                                },
                                              );
                                            }}
                                          >
                                            {mr ? "चलन पहा" : "View invoice"}
                                          </a>
                                        )}
                                        {!demo &&
                                          !inv.usage &&
                                          inv.status !== "MAHAIT_DISBURSED_TO_CSP" && (
                                            <p className="text-amber-900">
                                              Legacy invoice · Provider must attach matching
                                              usage in Usage & support, then resubmit the
                                              original document for review.
                                            </p>
                                          )}
                                        {inv.deptPaymentRef && !inv.adviceNo && !demo && (
                                          <p className="text-amber-900">
                                            Remittance already recorded. Do not transfer again.
                                          </p>
                                        )}
                                        {inv.disputeReason && (
                                          <p className="text-xs font-medium text-rose-700">
                                            {inv.disputeReason}
                                          </p>
                                        )}
                                        {inv.adviceNo && inv.status !== "DISPUTED" && (
                                          <>
                                            {!demo && (
                                              <a
                                                href={apiUrl(`/api/invoices/${inv.id}/advice-pdf`)}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-800 text-xs font-semibold hover:bg-indigo-100 transition-colors"
                                              >
                                                <FileDown className="w-3.5 h-3.5" />
                                                {mr
                                                  ? "देयक सूचना PDF डाउनलोड करा"
                                                  : "Download Payment Advice PDF"}
                                              </a>
                                            )}
                                            <button
                                              className="underline text-xs font-medium cursor-pointer"
                                              onClick={() => printVoucher(inv)}
                                            >
                                              {inv.adviceNo} ·{" "}
                                              {inv.status === "MAHAIT_DISBURSED_TO_CSP"
                                                ? mr
                                                  ? "पावती प्रिंट करा"
                                                  : "Print Receipt"
                                                : mr
                                                  ? "देयक सूचना प्रिंट करा"
                                                  : "Print Advice"}
                                            </button>
                                          </>
                                        )}
                                      </div>
                                      {((inv.status === "DISPUTED" && canSubmitInvoice) ||
                                        ((canApproveDelivery || canConfirm || canVerifyMatch) &&
                                          [
                                            "INVOICE_SUBMITTED",
                                            "DELIVERY_CONFIRMED",
                                            "MATCHED",
                                            "APPROVED_FOR_PAYMENT",
                                          ].includes(inv.status))) && (
                                        <details className="text-sm">
                                          <summary className="cursor-pointer">
                                            {inv.status === "DISPUTED"
                                              ? mr
                                                ? "दुरुस्त चलन"
                                                : "Resubmit corrected invoice"
                                              : mr
                                                ? "आक्षेप नोंदवा"
                                                : "Raise a dispute"}
                                          </summary>
                                          <div className="flex flex-wrap gap-2 py-2">
                                            {inv.status === "DISPUTED" ? (
                                              !demo ? (
                                                <input
                                                  type="file"
                                                  accept=".pdf,.jpg,.jpeg,.png"
                                                  onChange={async (e) => {
                                                    const f = e.target.files?.[0];
                                                    if (!f) return;
                                                    setResubmitDocUrls((prev) => ({
                                                      ...prev,
                                                      [inv.id]: "",
                                                    }));
                                                    try {
                                                      const url = await uploadEvidence(f);
                                                      setResubmitDocUrls((prev) => ({
                                                        ...prev,
                                                        [inv.id]: url,
                                                      }));
                                                    } catch (error) {
                                                      setFeedback({
                                                        type: "error",
                                                        text: String(error),
                                                      });
                                                    }
                                                  }}
                                                />
                                              ) : (
                                                <input
                                                  className="border rounded-lg px-3 flex-1"
                                                  placeholder={
                                                    mr
                                                      ? "दुरुस्त चलन URL"
                                                      : "Corrected invoice document URL"
                                                  }
                                                  value={resubmitDocUrls[inv.id] ?? ""}
                                                  onChange={(e) =>
                                                    setResubmitDocUrls((prev) => ({
                                                      ...prev,
                                                      [inv.id]: e.target.value,
                                                    }))
                                                  }
                                                />
                                              )
                                            ) : (
                                              <input
                                                className="border rounded-lg px-3 flex-1"
                                                placeholder={mr ? "आक्षेपाचे कारण" : "Dispute reason"}
                                                value={disputeReasons[inv.id] ?? ""}
                                                onChange={(e) =>
                                                  setDisputeReasons((prev) => ({
                                                    ...prev,
                                                    [inv.id]: e.target.value,
                                                  }))
                                                }
                                              />
                                            )}
                                            <button
                                              className="pill orange"
                                              disabled={
                                                !!busyKey ||
                                                (inv.status === "DISPUTED"
                                                  ? !resubmitDocUrls[inv.id]?.trim()
                                                  : !disputeReasons[inv.id]?.trim())
                                              }
                                              onClick={() =>
                                                handleVerifyInvoice(
                                                  inv.id,
                                                  inv.status === "DISPUTED"
                                                    ? "RESUBMIT"
                                                    : "DISPUTE",
                                                )
                                              }
                                            >
                                              {t("common.submit")}
                                            </button>
                                          </div>
                                        </details>
                                      )}
                                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                                        {canConfirm && inv.status === "INVOICE_SUBMITTED" && (
                                          <button
                                            disabled={!!busyKey}
                                            className="pill orange"
                                            onClick={() =>
                                              handleVerifyInvoice(inv.id, "CONFIRM_RECEIPT")
                                            }
                                          >
                                            {mr
                                              ? "सेवा प्राप्त झाल्याची पुष्टी"
                                              : "Confirm service receipt"}
                                          </button>
                                        )}
                                        {canVerifyMatch &&
                                          inv.status === "DELIVERY_CONFIRMED" && (
                                            <button
                                              type="button"
                                              disabled={busyKey === `${inv.id}-MATCH_RATES`}
                                              onClick={() =>
                                                handleVerifyInvoice(inv.id, "MATCH_RATES")
                                              }
                                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#190e09] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                                            >
                                              {busyKey === `${inv.id}-MATCH_RATES` && (
                                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                              )}
                                              {t("payments.markMatched")}
                                            </button>
                                          )}

                                        {canApproveDelivery && inv.status === "MATCHED" && (
                                          <button
                                            type="button"
                                            disabled={busyKey === `${inv.id}-APPROVE_DELIVERY`}
                                            onClick={() =>
                                              handleVerifyInvoice(inv.id, "APPROVE_DELIVERY")
                                            }
                                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-indigo-600 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                                          >
                                            {busyKey === `${inv.id}-APPROVE_DELIVERY` && (
                                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                            )}
                                            {t("payments.approvePayment")}
                                          </button>
                                        )}

                                        {(demo || !!inv.adviceNo) &&
                                          ((canRecordLeg1 &&
                                            inv.status === "APPROVED_FOR_PAYMENT") ||
                                            (canDisburseLeg2 &&
                                              inv.status === "DEPT_PAID_TO_MAHAIT")) && (
                                            <>
                                              <input
                                                maxLength={100}
                                                placeholder={
                                                  inv.status === "APPROVED_FOR_PAYMENT"
                                                    ? t("payments.leg1Ref")
                                                    : t("payments.leg2Ref")
                                                }
                                                value={legRefMap[inv.id] || ""}
                                                onChange={(e) =>
                                                  setLegRefMap((prev) => ({
                                                    ...prev,
                                                    [inv.id]: sanitizeRef(e.target.value, 100),
                                                  }))
                                                }
                                                className="flex-1 min-w-[210px] px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-mono uppercase"
                                              />
                                              {inv.status === "APPROVED_FOR_PAYMENT" &&
                                                canRecordLeg1 && (
                                                  <>
                                                    {sandboxGatewayEnabled && (
                                                      <button
                                                        type="button"
                                                        disabled={!!busyKey}
                                                        onClick={() => handleGatewayLeg1(inv)}
                                                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#b94700] hover:bg-[#8f3800] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                                                      >
                                                        {busyKey === `${inv.id}-GW-LEG1` ? (
                                                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                                        ) : (
                                                          <Zap className="w-3.5 h-3.5" />
                                                        )}
                                                        {mr
                                                          ? "सँडबॉक्स गेटवेद्वारे टप्पा १ भरा"
                                                          : "Pay Leg 1 (Sandbox Gateway)"}
                                                      </button>
                                                    )}
                                                    <button
                                                      type="button"
                                                      disabled={busyKey === `${inv.id}-LEG1`}
                                                      onClick={() => handleLeg1(inv)}
                                                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-amber-600 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                                                    >
                                                      {busyKey === `${inv.id}-LEG1` && (
                                                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                                      )}
                                                      {t("payments.recordLeg1")}
                                                      <ArrowRight className="w-3.5 h-3.5" />
                                                    </button>
                                                  </>
                                                )}
                                              {inv.status === "DEPT_PAID_TO_MAHAIT" &&
                                                canDisburseLeg2 && (
                                                  <>
                                                    {sandboxGatewayEnabled && (
                                                      <button
                                                        type="button"
                                                        disabled={!!busyKey}
                                                        onClick={() => handleGatewayLeg2(inv)}
                                                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#190e09] hover:bg-[#b94700] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer transition-colors"
                                                      >
                                                        {busyKey === `${inv.id}-GW-LEG2` ? (
                                                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                                        ) : (
                                                          <Zap className="w-3.5 h-3.5" />
                                                        )}
                                                        {mr
                                                          ? "सँडबॉक्स गेटवेद्वारे टप्पा २ वितरित करा"
                                                          : "Disburse Leg 2 (Sandbox Gateway)"}
                                                      </button>
                                                    )}
                                                    <button
                                                      type="button"
                                                      disabled={busyKey === `${inv.id}-LEG2`}
                                                      onClick={() => handleLeg2(inv)}
                                                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                                                    >
                                                      {busyKey === `${inv.id}-LEG2` && (
                                                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                                      )}
                                                      {t("payments.recordLeg2")}
                                                      <ArrowRight className="w-3.5 h-3.5" />
                                                    </button>
                                                  </>
                                                )}
                                            </>
                                          )}
                                      </div>
                                    </div>
                                  </td>
                                </tr>
                              )}
                            </React.Fragment>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </SmoothTabPanel>
      )}
      {ledger.controls}
    </div>
  );
}

export default function PaymentsPage() {
  return (
    <Suspense fallback={<TablePageSkeleton rows={6} cols={6} showKpis={true} showTabs={true} />}>
      <PaymentsContent />
    </Suspense>
  );
}
