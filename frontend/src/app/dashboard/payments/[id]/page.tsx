"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  Calculator,
  CheckCircle2,
  ExternalLink,
  FileDown,
  FilePlus2,
  Loader2,
  Pencil,
  Printer,
} from "lucide-react";
import { useDashboardUser } from "@/components/layout/DashboardShell";
import { InvoiceDocument } from "@/components/payments/InvoiceDocument";
import { Modal } from "@/components/ui/Modal";
import { useAppLocale } from "@/i18n/LocaleProvider";
import { apiFetch, apiUrl, openApiDocument } from "@/lib/api";
import { computeInvoicePreview, formatINR } from "@/lib/utils";
import { sanitizeDecimal, sanitizeRef, validateMoney } from "@/lib/validation";
import type { InvoiceRecord } from "@/types/portal";

function toDateInput(value?: string | null): string {
  if (!value) return "";
  if (/^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10);
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
}

export default function InvoiceDetailPage() {
  const params = useParams<{ id: string }>();
  const id = typeof params?.id === "string" ? params.id : "";
  const { user } = useDashboardUser();
  const { locale } = useAppLocale();
  const mr = locale === "mr";
  const demo = user.id.startsWith("demo-");

  const [invoice, setInvoice] = useState<InvoiceRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Edit modal state
  const [editOpen, setEditOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [editInvoiceNo, setEditInvoiceNo] = useState("");
  const [editBaseAmount, setEditBaseAmount] = useState("");
  const [editStart, setEditStart] = useState("");
  const [editEnd, setEditEnd] = useState("");
  const [editDocUrl, setEditDocUrl] = useState("");
  const [editDocName, setEditDocName] = useState("");
  const [uploadingDoc, setUploadingDoc] = useState(false);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    (async () => {
      try {
        const res = await apiFetch(`/api/invoices/${encodeURIComponent(id)}`);
        const json = await res.json();
        if (cancelled) return;
        if (!res.ok || !json.success || !json.data?.invoice) {
          setError(
            json.error ||
              (mr ? "देयक आढळले नाही." : "Invoice could not be found."),
          );
          setInvoice(null);
          return;
        }
        setInvoice(json.data.invoice as InvoiceRecord);
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : mr
                ? "देयक लोड करण्यात त्रुटी आली."
                : "Failed to load invoice details.",
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id, mr]);

  const canEditRole =
    user.role === "CSP_PROVIDER" || user.role === "MAHAIT_ADMIN";
  const canEditStatus =
    invoice?.status === "INVOICE_SUBMITTED" || invoice?.status === "DISPUTED";
  const canEdit = Boolean(invoice && canEditRole && canEditStatus);

  const editPreview = useMemo(
    () => computeInvoicePreview(editBaseAmount),
    [editBaseAmount],
  );

  const openEdit = () => {
    if (!invoice) return;
    setEditInvoiceNo(invoice.invoiceNo);
    setEditBaseAmount(invoice.baseAmount);
    setEditStart(toDateInput(invoice.billingPeriodStart));
    setEditEnd(toDateInput(invoice.billingPeriodEnd));
    setEditDocUrl("");
    setEditDocName("");
    setEditError(null);
    setEditOpen(true);
  };

  const handleUploadReplacement = async (file: File) => {
    setUploadingDoc(true);
    setEditError(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("folder", "csp-invoices");
      const res = await apiFetch("/api/upload", { method: "POST", body: fd });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setEditError(json.error || "Upload failed.");
        return;
      }
      setEditDocUrl(json.data.url);
      setEditDocName(file.name);
    } catch {
      setEditError("Upload failed. Please try again.");
    } finally {
      setUploadingDoc(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invoice) return;
    const trimmedNo = editInvoiceNo.trim();
    if (trimmedNo.length < 2) {
      setEditError(
        mr
          ? "देयक क्रमांक किमान २ अक्षरांचा असावा."
          : "Invoice number must be at least 2 characters.",
      );
      return;
    }
    const amountErr = validateMoney(editBaseAmount, {
      required: true,
      allowZero: false,
      label: "Base amount",
    });
    if (amountErr) {
      setEditError(amountErr);
      return;
    }
    if (!editStart || !editEnd) {
      setEditError(
        mr
          ? "कृपया बिलिंग कालावधीच्या दोन्ही तारखा निवडा."
          : "Please select both billing period dates.",
      );
      return;
    }
    if (editEnd < editStart) {
      setEditError(
        mr
          ? "अंतिम तारीख सुरुवातीच्या तारखेनंतर किंवा समान असावी."
          : "Billing period end date must be on or after the start date.",
      );
      return;
    }

    setSaving(true);
    setEditError(null);
    try {
      const res = await apiFetch(
        `/api/invoices/${encodeURIComponent(invoice.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            invoiceNo: trimmedNo,
            baseAmount: editBaseAmount,
            billingPeriodStart: editStart,
            billingPeriodEnd: editEnd,
            ...(editDocUrl ? { invoiceDocUrl: editDocUrl } : {}),
            ...(invoice.updatedAt ? { reviewedAt: invoice.updatedAt } : {}),
          }),
        },
      );
      const json = await res.json();
      if (!res.ok || !json.success || !json.data?.invoice) {
        setEditError(
          json.error ||
            (mr ? "देयक अद्यतनित करता आले नाही." : "Failed to update invoice."),
        );
        return;
      }
      setInvoice(json.data.invoice as InvoiceRecord);
      setEditOpen(false);
      setNotice({
        type: "success",
        text: mr
          ? `देयक ${trimmedNo} अद्यतनित झाले.`
          : `Invoice ${trimmedNo} updated successfully.`,
      });
    } catch (err) {
      setEditError(
        err instanceof Error ? err.message : "Failed to update invoice.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-3 pb-4">
      {/* Compact Action Toolbar (hidden when printing) */}
      <div className="print-hide flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5">
          <Link
            href="/dashboard/payments?status=ALL"
            className="inline-flex items-center gap-1.5 rounded-[2px] border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {mr ? "देयक यादीकडे परत" : "Back to Payments"}
          </Link>
          {invoice && (
            <span className="hidden md:inline-block font-mono text-xs font-bold text-slate-700">
              {invoice.invoiceNo}
            </span>
          )}
        </div>

        {invoice && (
          <div className="flex flex-wrap items-center gap-2">
            {invoice.invoiceDocUrl?.startsWith("/api/upload/") && (
              <a
                href={apiUrl(invoice.invoiceDocUrl)}
                target="_blank"
                rel="noreferrer"
                onClick={(e) => {
                  e.preventDefault();
                  setNotice(null);
                  void openApiDocument(invoice.invoiceDocUrl!).catch((err) => {
                    setNotice({
                      type: "error",
                      text:
                        err instanceof Error
                          ? err.message
                          : "Unable to open invoice document.",
                    });
                  });
                }}
                className="inline-flex items-center gap-1.5 rounded-[2px] border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                {mr ? "स्वाक्षरीकृत PDF" : "Signed PDF"}
              </a>
            )}
            {invoice.adviceNo && invoice.status !== "DISPUTED" && !demo && (
              <a
                href={apiUrl(`/api/invoices/${invoice.id}/advice-pdf`)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-[2px] border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-800 hover:bg-indigo-100 transition-colors"
              >
                <FileDown className="h-3.5 w-3.5" />
                {mr ? "देयक सूचना PDF" : "Advice PDF"}
              </a>
            )}
            {canEdit && (
              <button
                type="button"
                onClick={openEdit}
                className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#b94700] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#b94700] hover:bg-orange-50 transition-colors cursor-pointer"
              >
                <Pencil className="h-3.5 w-3.5" />
                {mr ? "देयक संपादित करा" : "Edit Invoice"}
              </button>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-[2px] bg-[#140b07] hover:bg-[#b94700] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" />
              {mr ? "प्रिंट करा" : "Print Invoice"}
            </button>
          </div>
        )}
      </div>

      {notice && (
        <div
          className={`print-hide rounded-[2px] border px-3.5 py-2 text-xs font-medium ${
            notice.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Centered Invoice Canvas */}
      {loading ? (
        <div className="flex min-h-[calc(100dvh-10rem)] items-center justify-center rounded-[2px] border border-slate-200 bg-white">
          <div className="flex flex-col items-center gap-3 text-slate-500">
            <Loader2 className="h-6 w-6 animate-spin text-[#b94700]" />
            <p className="text-xs font-medium">
              {mr ? "देयक दस्तऐवज लोड होत आहे…" : "Loading invoice document…"}
            </p>
          </div>
        </div>
      ) : error || !invoice ? (
        <div className="flex min-h-[calc(100dvh-12rem)] items-center justify-center">
          <div className="w-full max-w-lg rounded-[2px] border border-rose-200 bg-white p-8 text-center space-y-3">
            <AlertCircle className="mx-auto h-8 w-8 text-rose-500" />
            <h1 className="text-base font-bold text-slate-900">
              {mr ? "देयक उपलब्ध नाही" : "Invoice Unavailable"}
            </h1>
            <p className="text-xs text-slate-600">{error}</p>
            <div className="pt-2">
              <Link
                href="/dashboard/payments?status=ALL"
                className="inline-flex items-center gap-1.5 rounded-[2px] bg-[#140b07] px-4 py-2 text-xs font-semibold text-white hover:bg-[#b94700] transition-colors"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                {mr ? "देयक यादीकडे परत" : "Return to Payments Ledger"}
              </Link>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex min-h-[calc(100dvh-9.5rem)] items-center justify-center">
          <InvoiceDocument inv={invoice} locale={locale} demo={demo} />
        </div>
      )}

      {/* Edit Invoice Modal */}
      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title={mr ? "देयक तपशील संपादित करा" : "Edit Invoice Details"}
        subtitle={invoice?.workOrder?.workOrderNo}
        icon={Pencil}
        size="xl"
        busy={saving || uploadingDoc}
      >
        <form onSubmit={handleSaveEdit} className="space-y-4">
          {editError && (
            <div
              role="alert"
              className="rounded-[2px] border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
            >
              {editError}
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                {mr ? "देयक क्रमांक" : "Invoice Number"}
              </label>
              <input
                required
                minLength={2}
                maxLength={100}
                value={editInvoiceNo}
                onChange={(e) => setEditInvoiceNo(sanitizeRef(e.target.value, 100))}
                className="w-full px-3 py-2 rounded-[2px] border border-slate-300 text-sm font-mono uppercase focus:outline-none focus:ring-2 focus:ring-[#b94700]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                {mr ? "मूळ वापर रक्कम (₹)" : "Base Usage Amount (₹)"}
              </label>
              <input
                required
                type="text"
                inputMode="decimal"
                value={editBaseAmount}
                onChange={(e) => setEditBaseAmount(sanitizeDecimal(e.target.value))}
                className="w-full px-3 py-2 rounded-[2px] border border-slate-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#b94700]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                {mr ? "बिलिंग कालावधी सुरुवात" : "Billing Period Start"}
              </label>
              <input
                required
                type="date"
                value={editStart}
                onChange={(e) => setEditStart(e.target.value)}
                className="w-full px-3 py-2 rounded-[2px] border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#b94700]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                {mr ? "बिलिंग कालावधी शेवट" : "Billing Period End"}
              </label>
              <input
                required
                type="date"
                value={editEnd}
                onChange={(e) => setEditEnd(e.target.value)}
                className="w-full px-3 py-2 rounded-[2px] border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#b94700]"
              />
            </div>
          </div>

          {/* Optional replacement invoice PDF */}
          <div className="rounded-[2px] border border-dashed border-slate-300 bg-slate-50 px-3.5 py-3 space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-700">
                {mr
                  ? "दुरुस्त देयक PDF (ऐच्छिक)"
                  : "Replace Signed Invoice PDF (Optional)"}
              </span>
              <span className="text-[11px] text-slate-500">
                PDF, JPG, PNG (max 5 MB)
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-1.5 rounded-[2px] border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">
                {uploadingDoc ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#b94700]" />
                ) : (
                  <FilePlus2 className="h-3.5 w-3.5 text-slate-500" />
                )}
                {uploadingDoc
                  ? mr
                    ? "अपलोड होत आहे…"
                    : "Uploading…"
                  : editDocUrl
                    ? mr
                      ? "फाइल बदला"
                      : "Change File"
                    : mr
                      ? "फाइल निवडा"
                      : "Choose File"}
                <input
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png"
                  className="sr-only"
                  disabled={uploadingDoc}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleUploadReplacement(f);
                    e.target.value = "";
                  }}
                />
              </label>
              {editDocUrl && !uploadingDoc && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{editDocName || editDocUrl}</span>
                </span>
              )}
            </div>
          </div>

          {/* Live GST & TDS Recalculation Preview */}
          <div className="rounded-[2px] border border-slate-200 bg-slate-50 p-3.5 text-xs space-y-1.5">
            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-600 mb-1">
              <Calculator className="h-3.5 w-3.5 text-[#b94700]" />
              {mr
                ? "सुधारित GST व TDS गणना"
                : "Updated GST & TDS Calculation"}
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">
                {mr ? "मूळ रक्कम" : "Base Amount"}
              </span>
              <span className="font-mono font-semibold text-slate-900">
                {formatINR(editPreview.baseAmount)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">GST (18%)</span>
              <span className="font-mono font-semibold text-slate-900">
                {formatINR(editPreview.gstAmount)}
              </span>
            </div>
            <div className="flex justify-between border-t border-slate-200 pt-1 font-bold text-amber-800">
              <span>{mr ? "एकूण (टप्पा १)" : "Gross (Leg 1)"}</span>
              <span className="font-mono">
                {formatINR(editPreview.grossAmount)}
              </span>
            </div>
            <div className="flex justify-between text-rose-700">
              <span>{mr ? "वजा: आयकर TDS (२%)" : "Less: IT TDS (2%)"}</span>
              <span className="font-mono">
                - {formatINR(editPreview.itTdsAmount)}
              </span>
            </div>
            <div className="flex justify-between text-rose-700">
              <span>{mr ? "वजा: GST TDS (२%)" : "Less: GST TDS (2%)"}</span>
              <span className="font-mono">
                - {formatINR(editPreview.gstTdsAmount)}
              </span>
            </div>
            <div className="flex justify-between border-t border-slate-200 pt-1.5 text-sm font-bold text-emerald-700">
              <span>{mr ? "निव्वळ देय (टप्पा २)" : "Net Payable (Leg 2)"}</span>
              <span className="font-mono">
                {formatINR(editPreview.netPayableToCsp)}
              </span>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              disabled={saving || uploadingDoc}
              onClick={() => setEditOpen(false)}
              className="rounded-[2px] border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
            >
              {mr ? "रद्द करा" : "Cancel"}
            </button>
            <button
              type="submit"
              disabled={saving || uploadingDoc}
              className="inline-flex items-center gap-1.5 rounded-[2px] bg-[#b94700] hover:bg-[#8f3800] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {mr ? "बदल जतन करा" : "Save Changes"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
