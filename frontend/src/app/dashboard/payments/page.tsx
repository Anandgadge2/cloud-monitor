"use client";

import { usePagedList } from "@/components/dashboard/PagedList";
import React, { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  Calculator,
  CheckCircle2,
  CreditCard,
  FilePlus2,
  Landmark,
  Loader2,
  Search,
} from "lucide-react";
import { useDashboardUser } from "@/components/layout/DashboardShell";
import {
  RowsPlaceholder,
  Retry,
  useOptions,
} from "@/components/dashboard/queries";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { InvoiceStepper } from "@/components/ui/WorkflowStepper";
import { computeInvoicePreview, formatDate, formatINR } from "@/lib/utils";
import { apiFetch, apiUrl, uploadEvidence } from "@/lib/api";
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
  const previewAdmin = demo && user.role === "MAHAIT_ADMIN";
  const canSubmitInvoice = user.role === "CSP_PROVIDER" || previewAdmin;
  const canVerifyMatch = user.role === "MAHAIT_REVIEWER" || previewAdmin;
  const canConfirm = user.role === "DEPT_NODAL_OFFICER" || previewAdmin;
  const canApproveDelivery =
    user.role === "DEPT_APPROVING_AUTH" || previewAdmin;
  const canRecordLeg1 = canApproveDelivery;
  const canDisburseLeg2 = user.role === "MAHAIT_FINANCE" || previewAdmin;
  const mr = locale === "mr";
  const [notes, setNotes] = useState<Record<string, string>>({});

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
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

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
  const [uploadingDoc, setUploadingDoc] = useState(false);

  const [legRefMap, setLegRefMap] = useState<Record<string, string>>({});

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
    setFeedback(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("folder", "csp-invoices");
      const res = await apiFetch("/api/upload", { method: "POST", body: fd });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setFeedback({ type: "error", text: json.error || "Upload failed" });
        return;
      }
      setInvoiceDocUrl(json.data.url);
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
      const res = await apiFetch(`/api/invoices/${id}/verify`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          reviewedAt: filteredInvoices.find((x) => x.id === id)?.updatedAt,
          disputeReason: notes[id],
          invoiceDocUrl: notes[id],
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setFeedback({
          type: "error",
          text: json.error || "Verification failed",
        });
        return;
      }
      setFeedback({ type: "success", text: `Invoice updated (${action})` });
    } finally {
      setBusyKey(null);
    }
  };

  function printVoucher(inv: InvoiceRecord) {
    const w = window.open("", "_blank");
    if (!w) return;
    w.document.title = inv.adviceNo ?? inv.invoiceNo;
    const paper = w.document.createElement("main");
    paper.style.cssText =
      "font:16px/2 system-ui;max-width:640px;margin:50px auto;white-space:pre-line;border-top:5px solid #b94700";
    paper.textContent = [
      "MahaIT Cloud · " +
        (demo ? "SAMPLE · " : "") +
        (inv.status === "MAHAIT_DISBURSED_TO_CSP"
          ? "Settlement record"
          : "Payment advice"),
      inv.adviceNo,
      inv.invoiceNo + " · " + inv.workOrder?.workOrderNo,
      inv.cloudProvider?.name,
      "Gross " + formatINR(inv.grossAmount),
      "IT TDS " + formatINR(inv.itTdsAmount),
      "GST TDS " + formatINR(inv.gstTdsAmount),
      "Net " + formatINR(inv.netPayableToCsp),
      inv.deptPaymentRef,
      inv.mahaitDisbursementRef,
      "Portal record only. Verify settlement independently.",
    ]
      .filter(Boolean)
      .join("\n");
    w.document.body.appendChild(paper);
    w.print();
  }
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
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {[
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
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                activeTab === tab.key
                  ? "bg-[#190e09] text-white shadow-sm"
                  : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-100"
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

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
        <>
          {/* Tab 1: Submit CSP Invoice */}
          {activeTab === "submit" && canSubmitInvoice && (
            <div className="grid lg:grid-cols-12 gap-6">
              <form
                onSubmit={handleCreateInvoice}
                className="lg:col-span-7 rounded-2xl bg-white border border-slate-200 p-6 shadow-xs space-y-4"
              >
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

                <div className="p-3 rounded-xl border border-dashed border-slate-300 space-y-1.5">
                  <div className="text-xs font-semibold text-slate-700">
                    {t("payments.invoiceDoc")}
                  </div>
                  <input
                    type="file"
                    accept=".pdf,image/*"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleInvoiceDocUpload(f);
                    }}
                    className="text-xs"
                  />
                  {uploadingDoc && (
                    <div className="inline-flex items-center gap-1.5 text-xs text-blue-700">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      {t("common.uploading")}
                    </div>
                  )}
                  {invoiceDocUrl && (
                    <div className="text-xs text-emerald-700 truncate">
                      ✓ {invoiceDocUrl}
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={submitting || !workOrderId || !baseAmount}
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
                filteredInvoices.map((inv) => {
                  const pct = getProgressPercent(inv.status);
                  return (
                    <div
                      key={inv.id}
                      className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs space-y-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2.5">
                            <span className="font-mono text-sm font-bold text-slate-900">
                              {inv.invoiceNo}
                            </span>
                            <StatusBadge status={inv.status} />
                          </div>
                          <div className="text-xs text-slate-500 mt-1">
                            {inv.workOrder?.workOrderNo} ·{" "}
                            {inv.cloudProvider?.name} ·{" "}
                            {formatDate(inv.billingPeriodStart, locale)} →{" "}
                            {formatDate(inv.billingPeriodEnd, locale)}
                          </div>
                        </div>
                        <div className="text-right text-xs space-y-0.5">
                          <div>
                            <span className="text-slate-500">
                              {t("payments.grossAmount")}:{" "}
                            </span>
                            <span className="font-mono font-bold text-slate-900">
                              {formatINR(inv.grossAmount)}
                            </span>
                          </div>
                          <div className="text-rose-600">
                            TDS (2% IT + 2% GST):{" "}
                            <span className="font-mono">
                              {formatINR(
                                Number(inv.itTdsAmount) +
                                  Number(inv.gstTdsAmount),
                              )}
                            </span>
                          </div>
                          <div className="text-emerald-700 font-bold">
                            {t("payments.netPayable")}:{" "}
                            <span className="font-mono">
                              {formatINR(inv.netPayableToCsp)}
                            </span>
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
                            className="underline"
                            target="_blank"
                            rel="noreferrer"
                            href={apiUrl(inv.invoiceDocUrl)}
                          >
                            {mr ? "चलन पहा" : "View invoice"}
                          </a>
                        )}
                        {inv.usage && (
                          <details>
                            <summary>
                              {mr ? "वापर" : "Usage"} ·{" "}
                              {formatINR(inv.usage.amount)}
                            </summary>
                            {inv.usage.items.map((i) => (
                              <p key={i.skuCode}>
                                {i.skuCode} · {i.quantity} ·{" "}
                                {formatINR(i.amount)}
                              </p>
                            ))}
                          </details>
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
                        {inv.disputeReason && <p>{inv.disputeReason}</p>}
                        {inv.adviceNo && inv.status !== "DISPUTED" && (
                          <button
                            className="underline"
                            onClick={() => printVoucher(inv)}
                          >
                            {inv.adviceNo} ·{" "}
                            {inv.status === "MAHAIT_DISBURSED_TO_CSP"
                              ? mr
                                ? "पावती"
                                : "Receipt"
                              : mr
                                ? "देयक सूचना"
                                : "Payment advice"}
                          </button>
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
                            {inv.status === "DISPUTED" && !demo ? (
                              <input
                                type="file"
                                accept=".pdf,.jpg,.jpeg,.png"
                                onChange={async (e) => {
                                  const f = e.target.files?.[0];
                                  if (!f) return;
                                  setNotes((prev) => ({
                                    ...prev,
                                    [inv.id]: "",
                                  }));
                                  try {
                                    const url = await uploadEvidence(f);
                                    setNotes((prev) => ({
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
                                  mr ? "कारण" : "Reason or sample correction"
                                }
                                value={notes[inv.id] ?? ""}
                                onChange={(e) =>
                                  setNotes({
                                    ...notes,
                                    [inv.id]: e.target.value,
                                  })
                                }
                              />
                            )}
                            <button
                              className="pill orange"
                              disabled={!!busyKey || !notes[inv.id]?.trim()}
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
                                )}
                              {inv.status === "DEPT_PAID_TO_MAHAIT" &&
                                canDisburseLeg2 && (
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
                                )}
                            </>
                          )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </>
      )}
      {ledger.controls}
    </div>
  );
}

export default function PaymentsPage() {
  return (
    <Suspense fallback={<RowsPlaceholder />}>
      <PaymentsContent />
    </Suspense>
  );
}
