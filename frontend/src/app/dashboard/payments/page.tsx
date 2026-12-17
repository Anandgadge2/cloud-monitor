"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import {
  ArrowRight,
  Calculator,
  CheckCircle2,
  CreditCard,
  FilePlus2,
  Landmark,
  Loader2,
} from "lucide-react";
import { useDashboardUser } from "@/components/dashboard/DashboardShell";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { computeInvoicePreview, formatDate, formatINR } from "@/lib/utils";
import { apiFetch } from "@/lib/api";
import { useAppLocale } from "@/i18n/LocaleProvider";
import type { InvoiceRecord, WorkOrderRecord } from "@/types/portal";

type PayTab = "submit" | "ledger";

export default function PaymentsPage() {
  const t = useTranslations();
  const { locale } = useAppLocale();
  const { user } = useDashboardUser();

  const canSubmitInvoice =
    user.role === "CSP_PROVIDER" || user.role === "MAHAIT_ADMIN";
  const canVerifyMatch =
    user.role === "MAHAIT_FINANCE" || user.role === "MAHAIT_ADMIN";
  const canApproveDelivery =
    user.role === "DEPT_APPROVING_AUTH" ||
    user.role === "DEPT_NODAL_OFFICER" ||
    user.role === "MAHAIT_FINANCE" ||
    user.role === "MAHAIT_ADMIN";
  const canRecordLeg1 =
    user.role === "DEPT_APPROVING_AUTH" ||
    user.role === "MAHAIT_FINANCE" ||
    user.role === "MAHAIT_ADMIN";
  const canDisburseLeg2 =
    user.role === "MAHAIT_FINANCE" || user.role === "MAHAIT_ADMIN";

  const [activeTab, setActiveTab] = useState<PayTab>(
    canSubmitInvoice ? "submit" : "ledger"
  );
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [workOrders, setWorkOrders] = useState<WorkOrderRecord[]>([]);
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);

  // Submit Invoice Form
  const [workOrderId, setWorkOrderId] = useState("");
  const [invoiceNo, setInvoiceNo] = useState("");
  const [billingPeriodStart, setBillingPeriodStart] = useState("");
  const [billingPeriodEnd, setBillingPeriodEnd] = useState("");
  const [baseAmount, setBaseAmount] = useState("");
  const [invoiceDocUrl, setInvoiceDocUrl] = useState("");
  const [uploadingDoc, setUploadingDoc] = useState(false);

  // Per-invoice Leg 1 / Leg 2 ref inputs
  const [legRefMap, setLegRefMap] = useState<Record<string, string>>({});

  const preview = useMemo(() => computeInvoicePreview(baseAmount), [baseAmount]);

  const loadData = async () => {
    setLoading(true);
    try {
      const [woRes, invRes] = await Promise.all([
        apiFetch("/api/work-orders").catch(() => null),
        apiFetch("/api/invoices").catch(() => null),
      ]);
      const woList: WorkOrderRecord[] =
        woRes && woRes.ok ? (await woRes.json()).data?.workOrders ?? [] : [];
      const invList: InvoiceRecord[] =
        invRes && invRes.ok ? (await invRes.json()).data?.invoices ?? [] : [];

      setWorkOrders(woList);
      setInvoices(invList);
      if (!workOrderId && woList[0]) setWorkOrderId(woList[0].id);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
        setFeedback({ type: "error", text: json.error || "Invoice submission failed" });
        return;
      }
      setFeedback({ type: "success", text: `Invoice ${invoiceNo} submitted` });
      setInvoiceNo("");
      setBaseAmount("");
      setInvoiceDocUrl("");
      setActiveTab("ledger");
      await loadData();
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyInvoice = async (
    id: string,
    action: "MATCH_RATES" | "APPROVE_DELIVERY" | "DISPUTE"
  ) => {
    setFeedback(null);
    const res = await apiFetch(`/api/invoices/${id}/verify`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      setFeedback({ type: "error", text: json.error || "Verification failed" });
      return;
    }
    setFeedback({ type: "success", text: `Invoice updated (${action})` });
    await loadData();
  };

  const handleLeg1 = async (inv: InvoiceRecord) => {
    const ref = legRefMap[inv.id]?.trim();
    if (!ref) {
      setFeedback({ type: "error", text: "Please enter Dept Challan / UTR reference" });
      return;
    }
    setFeedback(null);
    const res = await apiFetch(`/api/invoices/${inv.id}/leg1-remittance`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        deptPaymentRef: ref,
        deptPaidAmount: inv.grossAmount,
      }),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      setFeedback({ type: "error", text: json.error || "Leg 1 update failed" });
      return;
    }
    setFeedback({ type: "success", text: `Leg 1 recorded for ${inv.invoiceNo}` });
    await loadData();
  };

  const handleLeg2 = async (inv: InvoiceRecord) => {
    const ref = legRefMap[inv.id]?.trim();
    if (!ref) {
      setFeedback({ type: "error", text: "Please enter MahaIT Bank UTR reference" });
      return;
    }
    setFeedback(null);
    const res = await apiFetch(`/api/invoices/${inv.id}/leg2-disbursement`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "DISBURSE",
        mahaitDisbursementRef: ref,
        mahaitDisbursedAmount: inv.netPayableToCsp,
      }),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      setFeedback({ type: "error", text: json.error || "Leg 2 disbursement failed" });
      return;
    }
    setFeedback({ type: "success", text: `Leg 2 disbursed for ${inv.invoiceNo}` });
    await loadData();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
          {t("payments.title")}
        </h1>
        <p className="text-sm text-slate-500 mt-1">{t("payments.subtitle")}</p>
      </div>

      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm font-medium ${
            feedback.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-rose-50 border-rose-200 text-rose-800"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {[
          ...(canSubmitInvoice
            ? [{ key: "submit" as PayTab, label: t("payments.tabSubmit"), icon: FilePlus2 }]
            : []),
          { key: "ledger" as PayTab, label: t("payments.tabLedger"), icon: CreditCard },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                activeTab === tab.key
                  ? "bg-blue-700 text-white shadow-sm"
                  : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-100"
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12 text-slate-500 gap-2">
          <Loader2 className="w-5 h-5 animate-spin" />
          <span className="text-sm">{t("common.loading")}</span>
        </div>
      ) : (
        <>
          {/* Tab 1: Submit CSP Invoice */}
          {activeTab === "submit" && canSubmitInvoice && (
            <div className="grid lg:grid-cols-12 gap-6">
              <form
                onSubmit={handleCreateInvoice}
                className="lg:col-span-7 rounded-2xl bg-white border border-slate-200 p-6 shadow-sm space-y-4"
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
                      value={invoiceNo}
                      onChange={(e) => setInvoiceNo(e.target.value)}
                      placeholder="INV-CSP-2026-001"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      {t("payments.baseAmount")}
                    </label>
                    <input
                      required
                      type="number"
                      step="0.01"
                      min="1"
                      value={baseAmount}
                      onChange={(e) => setBaseAmount(e.target.value)}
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
                    <div className="text-xs text-sky-600">{t("common.uploading")}</div>
                  )}
                  {invoiceDocUrl && (
                    <div className="text-xs text-emerald-600 truncate">✓ {invoiceDocUrl}</div>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={submitting || !workOrderId || !baseAmount}
                  className="px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {t("payments.submitInvoice")}
                </button>
              </form>

              {/* TDS Auto-Preview (Light Government Theme) */}
              <div className="lg:col-span-5 rounded-2xl bg-gradient-to-br from-blue-50 via-white to-indigo-50 border border-blue-200 text-slate-900 p-6 shadow-sm space-y-4 h-fit">
                <div className="flex items-center gap-2 text-blue-700 text-xs font-bold uppercase tracking-wider">
                  <Calculator className="w-4 h-4" />
                  {t("payments.tdsPreviewTitle")}
                </div>

                <div className="space-y-2.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-600">{t("payments.baseAmount")}</span>
                    <span className="font-mono font-semibold text-slate-900">{formatINR(preview.baseAmount)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">{t("payments.gst18")}</span>
                    <span className="font-mono font-semibold text-slate-900">{formatINR(preview.gstAmount)}</span>
                  </div>
                  <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-bold">
                    <span className="text-slate-900">{t("payments.grossAmount")}</span>
                    <span className="font-mono text-amber-700">
                      {formatINR(preview.grossAmount)}
                    </span>
                  </div>
                  <div className="flex justify-between text-rose-700">
                    <span>{t("payments.itTds2")}</span>
                    <span className="font-mono">- {formatINR(preview.itTdsAmount)}</span>
                  </div>
                  <div className="flex justify-between text-rose-700">
                    <span>{t("payments.gstTds2")}</span>
                    <span className="font-mono">- {formatINR(preview.gstTdsAmount)}</span>
                  </div>
                  <div className="flex justify-between border-t border-blue-200 pt-3 text-base font-bold text-emerald-700">
                    <span>{t("payments.netPayable")}</span>
                    <span className="font-mono">{formatINR(preview.netPayableToCsp)}</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Tab 2: Two-Leg Payment Ledger */}
          {activeTab === "ledger" && (
            <div className="space-y-4">
              {invoices.length === 0 ? (
                <div className="rounded-2xl bg-white border border-slate-200 p-10 text-center text-sm text-slate-500">
                  {t("common.noRecords")}
                </div>
              ) : (
                invoices.map((inv) => (
                  <div
                    key={inv.id}
                    className="rounded-2xl bg-white border border-slate-200 p-5 shadow-sm space-y-4"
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
                          {inv.workOrder?.workOrderNo} · {inv.cloudProvider?.name} ·{" "}
                          {formatDate(inv.billingPeriodStart, locale)} →{" "}
                          {formatDate(inv.billingPeriodEnd, locale)}
                        </div>
                      </div>
                      <div className="text-right text-xs space-y-0.5">
                        <div>
                          <span className="text-slate-500">{t("payments.grossAmount")}: </span>
                          <span className="font-mono font-bold text-slate-900">
                            {formatINR(inv.grossAmount)}
                          </span>
                        </div>
                        <div className="text-rose-600">
                          TDS (2% IT + 2% GST):{" "}
                          <span className="font-mono">
                            {formatINR(
                              Number(inv.itTdsAmount) + Number(inv.gstTdsAmount)
                            )}
                          </span>
                        </div>
                        <div className="text-emerald-700 font-bold">
                          {t("payments.netPayable")}:{" "}
                          <span className="font-mono">{formatINR(inv.netPayableToCsp)}</span>
                        </div>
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
                              Ref: <span className="font-mono font-semibold">{inv.deptPaymentRef}</span>
                            </div>
                            <div>
                              {formatINR(inv.deptPaidAmount)} ·{" "}
                              {formatDate(inv.deptPaidAt, locale)}
                            </div>
                          </div>
                        ) : (
                          <div className="text-amber-700/80">{t("payments.pendingLeg1")}</div>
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
                          <div className="text-emerald-700/80">{t("payments.pendingLeg2")}</div>
                        )}
                      </div>
                    </div>

                    {/* Role-Gated Payment Actions */}
                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                      {canVerifyMatch && inv.status === "INVOICE_SUBMITTED" && (
                        <button
                          type="button"
                          onClick={() => handleVerifyInvoice(inv.id, "MATCH_RATES")}
                          className="px-3.5 py-1.5 rounded-lg bg-sky-600 text-white text-xs font-semibold cursor-pointer"
                        >
                          {t("payments.markMatched")}
                        </button>
                      )}

                      {canApproveDelivery && inv.status === "MATCHED" && (
                        <button
                          type="button"
                          onClick={() => handleVerifyInvoice(inv.id, "APPROVE_DELIVERY")}
                          className="px-3.5 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold cursor-pointer"
                        >
                          {t("payments.approvePayment")}
                        </button>
                      )}

                      {((canRecordLeg1 && inv.status === "APPROVED_FOR_PAYMENT") ||
                        (canDisburseLeg2 && inv.status === "DEPT_PAID_TO_MAHAIT")) && (
                        <>
                          <input
                            placeholder={
                              inv.status === "APPROVED_FOR_PAYMENT"
                                ? t("payments.leg1Ref")
                                : t("payments.leg2Ref")
                            }
                            value={legRefMap[inv.id] || ""}
                            onChange={(e) =>
                              setLegRefMap((prev) => ({
                                ...prev,
                                [inv.id]: e.target.value,
                              }))
                            }
                            className="flex-1 min-w-[210px] px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-mono"
                          />
                          {inv.status === "APPROVED_FOR_PAYMENT" && canRecordLeg1 && (
                            <button
                              type="button"
                              onClick={() => handleLeg1(inv)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-semibold cursor-pointer"
                            >
                              {t("payments.recordLeg1")}
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {inv.status === "DEPT_PAID_TO_MAHAIT" && canDisburseLeg2 && (
                            <button
                              type="button"
                              onClick={() => handleLeg2(inv)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                            >
                              {t("payments.recordLeg2")}
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
