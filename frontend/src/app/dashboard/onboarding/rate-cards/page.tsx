"use client";

import { can, canVisit } from "@/lib/access";

import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useQueryClient } from "@tanstack/react-query";
import Decimal from "decimal.js";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  FileText,
  Info,
  Layers,
  Loader2,
  Pencil,
  Plus,
  Search,
  Upload,
  X,
} from "lucide-react";
import { useToastFeedback } from "@/components/ui/ToastProvider";
import { useDashboardUser } from "@/components/layout/DashboardShell";
import {
  portalQuery,
  Retry,
  useResource,
} from "@/components/dashboard/queries";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { useClientPagination } from "@/components/dashboard/PagedList";
import {
  OnboardingHeader,
  apiJson,
} from "@/components/onboarding/OnboardingHeader";
import { KpiCard, KpiGrid } from "@/components/ui/KpiCard";
import { Modal } from "@/components/ui/Modal";
import { PageHelpBanner } from "@/components/ui/PageHelpBanner";
import {
  RecordDetailsModal,
  RecordIdButton,
  ViewEyeButton,
} from "@/components/ui/RecordDetailsModal";
import { apiFetch } from "@/lib/api";
import { normalizeHeaderKey, parseCsv } from "@/lib/csv";
import { createSimplePdfBlob, triggerBlobDownload } from "@/lib/pdfTemplate";
import { formatDate, formatINR } from "@/lib/utils";
import {
  inputErrorClass,
  sanitizeCurrency,
  sanitizeDecimal,
  validateCurrency,
  validateDate,
  validateMoney,
  validatePercent,
  validateText,
} from "@/lib/validation";
import type { CloudProviderRecord, RateCardItemRecord } from "@/types/portal";

const SAMPLE_RATE_CSV = `skuCode,serviceCategory,serviceName,unit,unitRate,gstPercent
VM-STD-4C16G,Compute,Standard VM 4 vCPU 16GB RAM,month,4500,18
OBJ-STG-1TB,Storage,Object Storage 1TB,month,1800,18`;

function gstInclusiveINR(unitRate: string, gstPercent: string): string {
  try {
    const base = new Decimal(unitRate || 0);
    const gst = new Decimal(gstPercent || 0);
    return formatINR(
      base
        .mul(new Decimal(1).plus(gst.div(100)))
        .toDecimalPlaces(2, Decimal.ROUND_HALF_UP),
    );
  } catch {
    return "—";
  }
}

export default function RateCardsOnboardingPage() {
  const { user } = useDashboardUser();
  const canView = canVisit(user, "/dashboard/onboarding/rate-cards");
  const canApprove = can(user, "rates:approve");
  const canUpload = can(user, "rates:manage");

  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState("");
  const [search, setSearch] = useState("");
  const [approvalFilter, setApprovalFilter] = useState<
    "ALL" | "APPROVED" | "PENDING"
  >("ALL");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useToastFeedback();

  const [modalOpen, setModalOpen] = useState(false);
  const [singleModalOpen, setSingleModalOpen] = useState(false);
  const [singleError, setSingleError] = useState<string | null>(null);
  const [singleSubmitting, setSingleSubmitting] = useState(false);
  const [singleForm, setSingleForm] = useState({
    skuCode: "",
    serviceCategory: "Compute",
    customCategory: "",
    serviceName: "",
    unit: "month",
    customUnit: "",
    unitRate: "",
    gstPercent: "18.00",
  });

  const handleSingleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canUpload) return;
    if (!activeId) return;
    setSingleError(null);
    const rate = Number(singleForm.unitRate);
    const finalCategory =
      singleForm.serviceCategory === "Other"
        ? singleForm.customCategory.trim()
        : singleForm.serviceCategory.trim();
    const finalUnit =
      singleForm.unit === "Other"
        ? singleForm.customUnit.trim()
        : singleForm.unit.trim();
    if (!singleForm.skuCode.trim()) {
      setSingleError("SKU Code is required.");
      return;
    }
    if (!finalCategory) {
      setSingleError("Enter a custom category name.");
      return;
    }
    if (!singleForm.serviceName.trim()) {
      setSingleError("Service Name is required.");
      return;
    }
    if (!finalUnit) {
      setSingleError("Enter a custom billing unit.");
      return;
    }
    if (!rate || rate <= 0) {
      setSingleError("Unit Rate must be greater than zero.");
      return;
    }
    setSingleSubmitting(true);
    try {
      await apiJson(`/api/providers/${activeId}/rate-cards`, {
        method: "POST",
        body: JSON.stringify({
          items: [
            {
              skuCode: singleForm.skuCode.trim().toUpperCase(),
              serviceCategory: finalCategory,
              serviceName: singleForm.serviceName.trim(),
              unit: finalUnit,
              unitRate: rate.toFixed(2),
              currency: "INR",
              gstPercent: Number(singleForm.gstPercent || 18).toFixed(2),
            },
          ],
        }),
      });
      setFeedback({
        type: "success",
        text: `Added SKU "${singleForm.skuCode.trim().toUpperCase()}".`,
      });
      setSingleModalOpen(false);
      setSingleForm({
        skuCode: "",
        serviceCategory: "Compute",
        customCategory: "",
        serviceName: "",
        unit: "month",
        customUnit: "",
        unitRate: "",
        gstPercent: "18.00",
      });
      await loadRateCards();
    } catch (err) {
      setSingleError(err instanceof Error ? err.message : "Failed to add SKU");
    } finally {
      setSingleSubmitting(false);
    }
  };
  const [selectedSku, setSelectedSku] = useState<RateCardItemRecord | null>(
    null,
  );
  const [editingSku, setEditingSku] = useState<RateCardItemRecord | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [editSubmittedOnce, setEditSubmittedOnce] = useState(false);
  const [editSubmitting, setEditSubmitting] = useState(false);
  const [editForm, setEditForm] = useState({
    skuCode: "",
    serviceCategory: "",
    serviceName: "",
    unit: "",
    unitRate: "",
    currency: "INR",
    gstPercent: "18.00",
    effectiveFrom: "",
    effectiveTo: "",
  });
  const [modalError, setModalError] = useState<string | null>(null);
  const [csvText, setCsvText] = useState("");
  const [csvFileName, setCsvFileName] = useState("");
  const [csvRowCount, setCsvRowCount] = useState(0);
  const [isDraggingCsv, setIsDraggingCsv] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const openEditSku = (item: RateCardItemRecord) => {
    setSelectedSku(null);
    setEditError(null);
    setEditSubmittedOnce(false);
    setEditingSku(item);
    setEditForm({
      skuCode: item.skuCode || "",
      serviceCategory: item.serviceCategory || "",
      serviceName: item.serviceName || "",
      unit: item.unit || "",
      unitRate: item.unitRate ? String(item.unitRate) : "",
      currency: item.currency || "INR",
      gstPercent: item.gstPercent ? String(item.gstPercent) : "18.00",
      effectiveFrom: item.effectiveFrom
        ? new Date(item.effectiveFrom).toISOString().slice(0, 10)
        : "",
      effectiveTo: item.effectiveTo
        ? new Date(item.effectiveTo).toISOString().slice(0, 10)
        : "",
    });
  };

  const editFieldErrors = useMemo(
    () => ({
      skuCode: validateText(editForm.skuCode, {
        required: true,
        label: "SKU code",
        minLen: 1,
        maxLen: 100,
      }),
      serviceCategory: validateText(editForm.serviceCategory, {
        required: true,
        label: "Service category",
        minLen: 1,
        maxLen: 100,
      }),
      serviceName: validateText(editForm.serviceName, {
        required: true,
        label: "Service name",
        minLen: 1,
        maxLen: 300,
      }),
      unit: validateText(editForm.unit, {
        required: true,
        label: "Billing unit",
        minLen: 1,
        maxLen: 50,
      }),
      currency: validateCurrency(editForm.currency, true),
      unitRate: validateMoney(editForm.unitRate, {
        required: true,
        allowZero: false,
        label: "Unit rate",
      }),
      gstPercent: validatePercent(editForm.gstPercent, {
        required: true,
        label: "GST %",
        max: 100,
      }),
      effectiveFrom: validateDate(editForm.effectiveFrom, "Effective From", true),
      effectiveTo:
        editForm.effectiveTo
          ? validateDate(editForm.effectiveTo, "Effective To", false) ||
            (editForm.effectiveFrom && editForm.effectiveTo < editForm.effectiveFrom
              ? "Effective To must be on or after Effective From."
              : null)
          : null,
    }),
    [editForm],
  );

  const showEditError = (key: keyof typeof editFieldErrors) => {
    if (!editFieldErrors[key]) return null;
    if (editSubmittedOnce) return editFieldErrors[key];
    return editForm[key].trim() ? editFieldErrors[key] : null;
  };

  const handleSaveEditSku = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canUpload) return;
    if (!activeId || !editingSku) return;
    setEditSubmittedOnce(true);
    setEditError(null);
    setFeedback(null);

    const firstIssue = Object.values(editFieldErrors).find(Boolean);
    if (firstIssue) {
      setEditError(firstIssue);
      return;
    }

    setEditSubmitting(true);
    try {
      await apiJson(`/api/providers/${activeId}/rate-cards/${editingSku.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          skuCode: editForm.skuCode.trim(),
          serviceCategory: editForm.serviceCategory.trim(),
          serviceName: editForm.serviceName.trim(),
          unit: editForm.unit.trim(),
          unitRate: editForm.unitRate.trim(),
          currency: editForm.currency.trim().toUpperCase(),
          gstPercent: editForm.gstPercent.trim(),
          effectiveFrom: editForm.effectiveFrom
            ? `${editForm.effectiveFrom}T00:00:00.000Z`
            : undefined,
          effectiveTo: editForm.effectiveTo
            ? `${editForm.effectiveTo}T23:59:59.000Z`
            : null,
        }),
      });
      setFeedback({
        type: "success",
        text: `Updated SKU "${editForm.skuCode.trim()}". Approval status reset to Pending for maker-checker verification.`,
      });
      setEditingSku(null);
      await loadRateCards();
    } catch (err) {
      setEditError(
        err instanceof Error ? err.message : "Failed to update SKU",
      );
    } finally {
      setEditSubmitting(false);
    }
  };

  const providersQuery = useResource<{ providers: CloudProviderRecord[] }>(
    canView ? "/api/providers?view=options" : null,
  );
  const providers = useMemo(
    () => providersQuery.data?.providers ?? [],
    [providersQuery.data],
  );
  const activeId = selectedId || providers[0]?.id || "";
  const selectedProvider = providers.find((p) => p.id === activeId) ?? null;

  useEffect(() => {
    if (!canView) return;
    for (const p of providers.slice(0, 6)) {
      void queryClient.prefetchQuery(
        portalQuery(`/api/providers/${p.id}/rate-cards`),
      );
    }
  }, [providers, queryClient, canView]);

  const rateCardQuery = useResource<{
    rateCards?: RateCardItemRecord[];
    items?: RateCardItemRecord[];
  }>(canView && activeId ? `/api/providers/${activeId}/rate-cards` : null);
  const items = useMemo(
    () => rateCardQuery.data?.rateCards ?? rateCardQuery.data?.items ?? [],
    [rateCardQuery.data],
  );
  const categories = useMemo(
    () => [...new Set(items.map((i) => i.serviceCategory).filter(Boolean))].sort(),
    [items],
  );
  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (approvalFilter === "APPROVED" && !item.isApproved) return false;
      if (approvalFilter === "PENDING" && item.isApproved) return false;
      if (categoryFilter !== "ALL" && item.serviceCategory !== categoryFilter)
        return false;
      if (!q) return true;
      return `${item.skuCode} ${item.serviceName} ${item.serviceCategory}`
        .toLowerCase()
        .includes(q);
    });
  }, [items, search, approvalFilter, categoryFilter]);
  const loading =
    providersQuery.isPending || (!!activeId && rateCardQuery.isPending);
  const pager = useClientPagination(
    filteredItems,
    `${activeId}|${search}|${approvalFilter}|${categoryFilter}`,
    25,
  );
  const approvedCount = items.filter((i) => i.isApproved).length;
  const pendingCount = items.length - approvedCount;

  const loadRateCards = async () => {
    await rateCardQuery.refetch();
  };

  const handleToggleApprove = async (item: RateCardItemRecord) => {
    if (!canApprove) return;
    setFeedback(null);
    if (!item.updatedAt) {
      setFeedback({
        type: "error",
        text: `Missing timestamp for ${item.skuCode}. Refresh the page and try again.`,
      });
      return;
    }
    setBusyId(item.id);
    try {
      const res = await apiFetch(
        `/api/providers/${activeId}/rate-cards/${item.id}/verify`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            isApproved: !item.isApproved,
            reviewedAt: item.updatedAt,
          }),
        },
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        if (res.status === 403) {
          setFeedback({
            type: "warning",
            text:
              json.error ||
              "Maker-checker policy: A different officer must approve a rate card uploaded by you.",
          });
          return;
        }
        throw new Error(json.error || `Request failed (${res.status})`);
      }
      setFeedback({
        type: "success",
        text: `${item.skuCode} ${!item.isApproved ? "approved" : "revoked"} successfully.`,
      });
      await loadRateCards();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to update SKU",
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleDownloadCsvTemplate = () => {
    const blob = new Blob([SAMPLE_RATE_CSV + "\n"], {
      type: "text/csv;charset=utf-8;",
    });
    triggerBlobDownload(blob, "rate-card-template.csv");
  };

  const handleDownloadPdfGuide = () => {
    const blob = createSimplePdfBlob([
      {
        text: "Service Rate Card - Upload Format Guide",
        size: 16,
        bold: true,
        gap: 28,
        color: [0.06, 0.16, 0.36],
      },
      {
        text: selectedProvider
          ? `Provider: ${selectedProvider.name} (${selectedProvider.code})`
          : "MahaIT Empanelled Cloud Service Provider Rate Card",
        size: 10,
        color: [0.35, 0.4, 0.47],
        gap: 18,
      },
      { text: "1. Required CSV Columns", size: 12, bold: true, gap: 26 },
      { text: "skuCode          - Unique SKU identifier (e.g. VM-STD-4C16G)", size: 9.5, gap: 16 },
      { text: "serviceCategory  - Group name (Compute, Storage, Network, DB)", size: 9.5, gap: 15 },
      { text: "serviceName      - Full description of the cloud service", size: 9.5, gap: 15 },
      { text: "unit             - Billing unit (month, hour, GB, TB, license)", size: 9.5, gap: 15 },
      { text: "unitRate         - Positive number, max 2 decimals (excl. GST)", size: 9.5, gap: 15 },
      { text: "gstPercent       - GST percentage 0-100 (standard: 18)", size: 9.5, gap: 15 },
      { text: "currency         - Optional 3-letter ISO code (default: INR)", size: 9.5, gap: 15 },
      { text: "2. Sample CSV Content", size: 12, bold: true, gap: 26 },
      {
        text: "skuCode,serviceCategory,serviceName,unit,unitRate,gstPercent",
        size: 8.5,
        bold: true,
        gap: 16,
        color: [0.06, 0.16, 0.36],
      },
      {
        text: "VM-STD-4C16G,Compute,Standard VM 4 vCPU 16GB RAM,month,4500,18",
        size: 8.5,
        gap: 14,
      },
      {
        text: "OBJ-STG-1TB,Storage,Object Storage 1TB,month,1800,18",
        size: 8.5,
        gap: 14,
      },
      { text: "3. Upload Rules & Maker-Checker Policy", size: 12, bold: true, gap: 28 },
      { text: "- Save the populated spreadsheet as UTF-8 CSV (.csv) before uploading.", size: 9.5, gap: 16 },
      { text: "- Header names are matched flexibly (camelCase or snake_case).", size: 9.5, gap: 15 },
      { text: "- Only approved INR SKUs with 18% GST are usable in requisitions.", size: 9.5, gap: 15 },
      { text: "- Uploaded SKUs enter Pending status until a second officer approves.", size: 9.5, gap: 15 },
    ]);
    triggerBlobDownload(blob, "rate-card-format-guide.pdf");
  };

  const resetCsvUpload = () => {
    setCsvText("");
    setCsvFileName("");
    setCsvRowCount(0);
    setModalError(null);
  };

  const handleCsvFileSelect = async (file: File | undefined) => {
    if (!file) return;
    setModalError(null);
    if (!file.name.toLowerCase().endsWith(".csv") && file.type !== "text/csv") {
      setModalError(
        "Please upload a .csv file. Use the PDF Format Guide for column rules and the CSV Template to enter SKUs.",
      );
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setModalError("CSV file must be 5 MB or smaller.");
      return;
    }
    try {
      const text = await file.text();
      const parsed = parseCsv(text);
      const normHeaders = parsed.headers.map(normalizeHeaderKey);
      const required = ["skucode", "servicecategory", "servicename", "unitrate"];
      const hasAllRequired = required.every((k) =>
        normHeaders.some(
          (h) =>
            h === k ||
            (k === "skucode" && h === "sku") ||
            (k === "servicecategory" && h === "category") ||
            (k === "servicename" && h === "name") ||
            (k === "unitrate" && h === "rate"),
        ),
      );
      if (!parsed.headers.length || !parsed.rows.length) {
        setModalError("The selected CSV file is empty or missing data rows.");
        return;
      }
      if (!hasAllRequired) {
        setModalError(
          "CSV is missing required columns (skuCode, serviceCategory, serviceName, unitRate). Download the Format Guide (PDF) or CSV Template.",
        );
        return;
      }
      setCsvText(text);
      setCsvFileName(file.name);
      setCsvRowCount(parsed.rows.length);
    } catch {
      setModalError("Could not read the selected CSV file.");
    }
  };

  const handleUploadCsv = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canUpload) return;
    if (!activeId) return;
    setFeedback(null);
    setModalError(null);

    if (!csvText.trim() || csvRowCount === 0) {
      setModalError("Choose a valid .csv file to upload first.");
      return;
    }

    setSubmitting(true);
    try {
      await apiJson(`/api/providers/${activeId}/rate-cards`, {
        method: "POST",
        body: JSON.stringify({ csv: csvText }),
      });
      setFeedback({
        type: "success",
        text:
          user.role === "MAHAIT_ADMIN"
            ? `Uploaded ${csvRowCount} SKU(s) from ${csvFileName || "CSV"}. Review the pending SKUs before approval.`
            : `Uploaded ${csvRowCount} SKU(s) from ${csvFileName || "CSV"} for MahaIT verification.`,
      });
      setModalOpen(false);
      resetCsvUpload();
      await loadRateCards();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setSubmitting(false);
    }
  };

  if (!canView) return null;

  return (
    <div className="space-y-6">
      <OnboardingHeader
        title="Service Rate Cards"
        subtitle="Manage approved cloud SKU unit prices and GST rates per Cloud Service Provider."
        actions={
          canUpload &&
          activeId && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setSingleError(null);
                  setSingleModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 h-9 rounded-lg bg-[#140b07] px-3.5 text-xs font-semibold text-white hover:bg-[#3a2013] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Rate Card
              </button>
              <button
                type="button"
                onClick={() => {
                  setModalError(null);
                  setModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Upload Rate Card CSV
              </button>
            </div>
          )
        }
      />

      <PageHelpBanner pageKey="rateCards" />

      {feedback && (
        <div
          role="alert"
          className={`flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : feedback.type === "warning"
                ? "border-amber-300 bg-amber-50 text-amber-900"
                : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            aria-label="Dismiss message"
            onClick={() => setFeedback(null)}
            className="rounded p-0.5 hover:bg-black/5 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <KpiGrid label="Rate card metrics">
        <KpiCard
          label="Total SKUs"
          value={items.length}
          sub={selectedProvider ? selectedProvider.code : "Selected CSP"}
          dot="bg-[#190e09]"
          icon={FileSpreadsheet}
          loading={loading}
          onClick={() => setApprovalFilter("ALL")}
          active={approvalFilter === "ALL"}
        />
        <KpiCard
          label="Approved SKUs"
          value={approvedCount}
          sub="Available for orders"
          dot="bg-emerald-600"
          icon={CheckCircle2}
          loading={loading}
          onClick={() =>
            setApprovalFilter(
              approvalFilter === "APPROVED" ? "ALL" : "APPROVED",
            )
          }
          active={approvalFilter === "APPROVED"}
        />
        <KpiCard
          label="Pending Approval"
          value={pendingCount}
          sub="Awaiting verification"
          dot="bg-amber-500"
          icon={Clock}
          loading={loading}
          onClick={() =>
            setApprovalFilter(approvalFilter === "PENDING" ? "ALL" : "PENDING")
          }
          active={approvalFilter === "PENDING"}
        />
        <KpiCard
          label="Categories"
          value={categories.length}
          sub="Service groups"
          dot="bg-indigo-600"
          icon={Layers}
          loading={loading}
        />
      </KpiGrid>

      {/* Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1">
          <select
            aria-label="Select cloud provider"
            value={activeId}
            onChange={(e) => {
              setSelectedId(e.target.value);
              setCategoryFilter("ALL");
            }}
            className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-800 min-w-[240px] focus:border-[#0f295c] focus:outline-none focus:ring-2 focus:ring-[#0f295c]/20"
          >
            {providers.length === 0 && (
              <option value="">No providers available</option>
            )}
            {providers.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.code}) — {p.status}
              </option>
            ))}
          </select>

          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search SKU code or service..."
              className="w-full h-10 rounded-lg border border-slate-300 bg-white pl-9 pr-8 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0f295c] focus:outline-none focus:ring-2 focus:ring-[#0f295c]/20"
            />
            {search && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearch("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-700 focus:border-[#0f295c] focus:outline-none focus:ring-2 focus:ring-[#0f295c]/20"
          >
            <option value="ALL">All Categories</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by approval status"
            value={approvalFilter}
            onChange={(e) =>
              setApprovalFilter(
                e.target.value as "ALL" | "APPROVED" | "PENDING",
              )
            }
            className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-700 focus:border-[#0f295c] focus:outline-none focus:ring-2 focus:ring-[#0f295c]/20"
          >
            <option value="ALL">All Statuses</option>
            <option value="APPROVED">Approved</option>
            <option value="PENDING">Pending</option>
          </select>
        </div>

        <span className="text-xs font-medium text-slate-500 tabular-nums shrink-0">
          Showing {filteredItems.length} of {items.length}
        </span>
      </div>

      {selectedProvider && selectedProvider.status !== "APPROVED" && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
          <span>
            <strong>{selectedProvider.name}</strong> is currently{" "}
            <strong>{selectedProvider.status}</strong> (not{" "}
            <strong>APPROVED</strong>). Complete provider document verification
            before using these rate cards in department requisitions.
          </span>
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
        {loading ? (
          <TableSkeleton rows={5} cols={7} showToolbar={false} className="border-0 rounded-none" />
        ) : rateCardQuery.isError ? (
          <div className="p-6 text-center">
            <Retry retry={() => void rateCardQuery.refetch()} />
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500">
            <FileSpreadsheet className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            {items.length === 0
              ? "No SKUs uploaded for this provider yet."
              : "No SKUs match the current search or filters."}
          </div>
        ) : (
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-600">
              <tr>
                <th className="px-4 py-3 text-center w-16">Sr. No.</th>
                <th className="px-4 py-3 text-left">SKU ID</th>
                <th className="px-4 py-3 text-left">Service</th>
                <th className="px-4 py-3 text-left">Category</th>
                <th className="px-4 py-3 text-left">Currency</th>
                <th className="px-4 py-3 text-right">Unit Rate</th>
                <th className="px-4 py-3 text-right">GST %</th>
                <th className="px-4 py-3 text-right">Incl. GST (INR)</th>
                <th className="px-4 py-3 text-left">Effective Window</th>
                <th className="px-4 py-3 text-left">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pager.items.map((item, idx) => (
                <tr key={item.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 text-center font-mono text-xs font-semibold text-slate-500 tabular-nums">
                    {(pager.page - 1) * 25 + idx + 1}
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <RecordIdButton
                      idLabel={item.skuCode}
                      onClick={() => setSelectedSku(item)}
                    />
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-900">
                      {item.serviceName}
                    </div>
                    <div className="text-xs text-slate-500">
                      per {item.unit}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {item.serviceCategory}
                  </td>
                  <td className="px-4 py-3 text-xs font-mono text-slate-700">
                    {item.currency || "INR"}
                  </td>
                  <td className="px-4 py-3 text-right font-semibold text-slate-900 whitespace-nowrap tabular-nums">
                    {formatINR(item.unitRate)}
                  </td>
                  <td className="px-4 py-3 text-right text-xs text-slate-600 whitespace-nowrap tabular-nums">
                    {item.gstPercent}%
                  </td>
                  <td className="px-4 py-3 text-right text-xs font-semibold text-slate-800 whitespace-nowrap tabular-nums">
                    {item.currency === "INR" || !item.currency
                      ? gstInclusiveINR(item.unitRate, item.gstPercent)
                      : "Non-INR"}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                    <div>{formatDate(item.effectiveFrom)}</div>
                    <div className="text-slate-400">
                      to {item.effectiveTo ? formatDate(item.effectiveTo) : "Open"}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs font-semibold">
                    {item.isApproved ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Approved
                      </span>
                    ) : (
                      <span className="text-amber-700">Pending</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-2">
                      {canUpload && (
                        <button
                          type="button"
                          onClick={() => openEditSku(item)}
                          aria-label={`Edit ${item.skuCode}`}
                          title={`Edit ${item.skuCode}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:border-[#b94700] hover:bg-orange-50 hover:text-[#b94700] transition-colors cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <ViewEyeButton
                        onClick={() => setSelectedSku(item)}
                        label={`View details for ${item.skuCode}`}
                      />
                      {canApprove && (
                        <button
                          type="button"
                          disabled={busyId === item.id}
                          onClick={() => handleToggleApprove(item)}
                          className="text-xs font-semibold text-[#0f295c] hover:underline disabled:opacity-50 cursor-pointer"
                        >
                          {busyId === item.id
                            ? "Saving..."
                            : item.isApproved
                              ? "Revoke"
                              : "Approve"}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {pager.controls}

      <RecordDetailsModal
        open={!!selectedSku}
        onClose={() => setSelectedSku(null)}
        icon={FileSpreadsheet}
        title={selectedSku?.serviceName ?? "SKU Details"}
        subtitle={
          selectedSku
            ? `SKU ID: ${selectedSku.skuCode}${
                selectedProvider ? ` · ${selectedProvider.name}` : ""
              }`
            : undefined
        }
        sections={
          selectedSku
            ? [
                {
                  title: "Rate Card Item Details",
                  icon: FileSpreadsheet,
                  fields: [
                    { label: "SKU Code", value: selectedSku.skuCode, mono: true },
                    {
                      label: "Approval Status",
                      value: selectedSku.isApproved ? "Approved" : "Pending Approval",
                    },
                    { label: "Service Category", value: selectedSku.serviceCategory },
                    { label: "Billing Unit", value: `per ${selectedSku.unit}` },
                    { label: "Unit Rate (Excl. GST)", value: formatINR(selectedSku.unitRate), mono: true },
                    { label: "GST Rate", value: `${selectedSku.gstPercent}%`, mono: true },
                    {
                      label: "Rate Incl. GST",
                      value:
                        selectedSku.currency === "INR" || !selectedSku.currency
                          ? gstInclusiveINR(selectedSku.unitRate, selectedSku.gstPercent)
                          : "Non-INR",
                      mono: true,
                    },
                    { label: "Currency", value: selectedSku.currency || "INR", mono: true },
                    { label: "Effective From", value: formatDate(selectedSku.effectiveFrom) },
                    {
                      label: "Effective To",
                      value: selectedSku.effectiveTo
                        ? formatDate(selectedSku.effectiveTo)
                        : "Open-ended",
                    },
                  ],
                },
              ]
            : []
        }
        footer={
          selectedSku && canUpload ? (
            <button
              type="button"
              onClick={() => openEditSku(selectedSku)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#b94700] px-4 py-2 text-xs font-semibold text-white hover:bg-[#8f3800] transition-colors cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" />
              Edit SKU
            </button>
          ) : undefined
        }
      />

      <Modal
        open={canUpload && !!editingSku}
        onClose={() => {
          setEditingSku(null);
          setEditError(null);
        }}
        busy={editSubmitting}
        size="xl"
        icon={FileSpreadsheet}
        title={editingSku ? `Edit SKU — ${editingSku.skuCode}` : "Edit SKU"}
        subtitle="Previous values are archived in Rate History. Saving resets status to Pending for maker-checker re-verification."
      >
        {editError && (
          <div
            role="alert"
            className="mb-3 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
          >
            {editError}
          </div>
        )}
        <form onSubmit={handleSaveEditSku} noValidate className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="sku-code"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                SKU Code *
              </label>
              <input
                id="sku-code"
                required
                maxLength={100}
                value={editForm.skuCode}
                aria-invalid={Boolean(showEditError("skuCode"))}
                onChange={(e) =>
                  setEditForm({ ...editForm, skuCode: e.target.value })
                }
                className={inputErrorClass(
                  Boolean(showEditError("skuCode")),
                  "w-full h-10 rounded-lg border px-3 text-sm font-mono",
                )}
              />
              {showEditError("skuCode") && (
                <p className="mt-1 text-[11px] font-medium text-rose-600">
                  {showEditError("skuCode")}
                </p>
              )}
            </div>
            <div>
              <label
                htmlFor="sku-category"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Service Category *
              </label>
              <input
                id="sku-category"
                required
                maxLength={100}
                value={editForm.serviceCategory}
                aria-invalid={Boolean(showEditError("serviceCategory"))}
                onChange={(e) =>
                  setEditForm({ ...editForm, serviceCategory: e.target.value })
                }
                className={inputErrorClass(
                  Boolean(showEditError("serviceCategory")),
                  "w-full h-10 rounded-lg border px-3 text-sm",
                )}
              />
              {showEditError("serviceCategory") && (
                <p className="mt-1 text-[11px] font-medium text-rose-600">
                  {showEditError("serviceCategory")}
                </p>
              )}
            </div>
          </div>

          <div>
            <label
              htmlFor="sku-service-name"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Service Name *
            </label>
            <input
              id="sku-service-name"
              required
              maxLength={300}
              value={editForm.serviceName}
              aria-invalid={Boolean(showEditError("serviceName"))}
              onChange={(e) =>
                setEditForm({ ...editForm, serviceName: e.target.value })
              }
              className={inputErrorClass(
                Boolean(showEditError("serviceName")),
                "w-full h-10 rounded-lg border px-3 text-sm",
              )}
            />
            {showEditError("serviceName") && (
              <p className="mt-1 text-[11px] font-medium text-rose-600">
                {showEditError("serviceName")}
              </p>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="sku-unit"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Billing Unit *
              </label>
              <input
                id="sku-unit"
                required
                maxLength={50}
                value={editForm.unit}
                aria-invalid={Boolean(showEditError("unit"))}
                onChange={(e) =>
                  setEditForm({ ...editForm, unit: e.target.value })
                }
                placeholder="month / hour / GB"
                className={inputErrorClass(
                  Boolean(showEditError("unit")),
                  "w-full h-10 rounded-lg border px-3 text-sm",
                )}
              />
              {showEditError("unit") && (
                <p className="mt-1 text-[11px] font-medium text-rose-600">
                  {showEditError("unit")}
                </p>
              )}
            </div>
            <div>
              <label
                htmlFor="sku-currency"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Currency *
              </label>
              <input
                id="sku-currency"
                required
                maxLength={3}
                value={editForm.currency}
                aria-invalid={Boolean(showEditError("currency"))}
                onChange={(e) =>
                  setEditForm({
                    ...editForm,
                    currency: sanitizeCurrency(e.target.value, 3),
                  })
                }
                placeholder="INR"
                className={inputErrorClass(
                  Boolean(showEditError("currency")),
                  "w-full h-10 rounded-lg border px-3 text-sm font-mono uppercase",
                )}
              />
              {showEditError("currency") && (
                <p className="mt-1 text-[11px] font-medium text-rose-600">
                  {showEditError("currency")}
                </p>
              )}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="sku-rate"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Unit Rate (Excl. GST) *
              </label>
              <input
                id="sku-rate"
                required
                type="text"
                inputMode="decimal"
                value={editForm.unitRate}
                aria-invalid={Boolean(showEditError("unitRate"))}
                onChange={(e) =>
                  setEditForm({
                    ...editForm,
                    unitRate: sanitizeDecimal(e.target.value, 2, 12),
                  })
                }
                className={inputErrorClass(
                  Boolean(showEditError("unitRate")),
                  "w-full h-10 rounded-lg border px-3 text-sm tabular-nums",
                )}
              />
              {showEditError("unitRate") && (
                <p className="mt-1 text-[11px] font-medium text-rose-600">
                  {showEditError("unitRate")}
                </p>
              )}
            </div>
            <div>
              <label
                htmlFor="sku-gst"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                GST % *
              </label>
              <input
                id="sku-gst"
                required
                type="text"
                inputMode="decimal"
                value={editForm.gstPercent}
                aria-invalid={Boolean(showEditError("gstPercent"))}
                onChange={(e) =>
                  setEditForm({
                    ...editForm,
                    gstPercent: sanitizeDecimal(e.target.value, 2, 3),
                  })
                }
                className={inputErrorClass(
                  Boolean(showEditError("gstPercent")),
                  "w-full h-10 rounded-lg border px-3 text-sm tabular-nums",
                )}
              />
              {showEditError("gstPercent") && (
                <p className="mt-1 text-[11px] font-medium text-rose-600">
                  {showEditError("gstPercent")}
                </p>
              )}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="sku-effective-from"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Effective From *
              </label>
              <input
                id="sku-effective-from"
                required
                type="date"
                value={editForm.effectiveFrom}
                aria-invalid={Boolean(showEditError("effectiveFrom"))}
                onChange={(e) =>
                  setEditForm({ ...editForm, effectiveFrom: e.target.value })
                }
                className={inputErrorClass(
                  Boolean(showEditError("effectiveFrom")),
                  "w-full h-10 rounded-lg border px-3 text-sm",
                )}
              />
              {showEditError("effectiveFrom") && (
                <p className="mt-1 text-[11px] font-medium text-rose-600">
                  {showEditError("effectiveFrom")}
                </p>
              )}
            </div>
            <div>
              <label
                htmlFor="sku-effective-to"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Effective To{" "}
                <span className="font-normal text-slate-400">(optional)</span>
              </label>
              <input
                id="sku-effective-to"
                type="date"
                min={editForm.effectiveFrom || undefined}
                value={editForm.effectiveTo}
                aria-invalid={Boolean(showEditError("effectiveTo"))}
                onChange={(e) =>
                  setEditForm({ ...editForm, effectiveTo: e.target.value })
                }
                className={inputErrorClass(
                  Boolean(showEditError("effectiveTo")),
                  "w-full h-10 rounded-lg border px-3 text-sm",
                )}
              />
              {showEditError("effectiveTo") && (
                <p className="mt-1 text-[11px] font-medium text-rose-600">
                  {showEditError("effectiveTo")}
                </p>
              )}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              disabled={editSubmitting}
              onClick={() => {
                setEditingSku(null);
                setEditError(null);
              }}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={editSubmitting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0f295c] px-4 py-2 text-xs font-semibold text-white hover:bg-[#17397d] disabled:opacity-50 cursor-pointer"
            >
              {editSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {editSubmitting ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={canUpload && modalOpen}
        onClose={() => {
          setModalOpen(false);
          resetCsvUpload();
        }}
        busy={submitting}
        size="xl"
        icon={FileSpreadsheet}
        title="Upload Rate Card"
        subtitle={
          selectedProvider
            ? `Download the format guide, then upload the rate card file for ${selectedProvider.name} (${selectedProvider.code}).`
            : "Download the format guide, then upload the cloud SKU rate card file."
        }
      >
        {modalError && (
          <div
            role="alert"
            className="mb-3 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
          >
            {modalError}
          </div>
        )}
        <form onSubmit={handleUploadCsv} className="space-y-4">
          {/* Downloadable Format & Template */}
          <div className="grid gap-2.5 sm:grid-cols-2">
            <button
              type="button"
              onClick={handleDownloadPdfGuide}
              className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-left hover:border-[#0f295c] hover:bg-blue-50/40 transition-colors cursor-pointer"
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-rose-100 text-rose-700">
                <FileText className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-900 flex items-center gap-1">
                  Format Guide (PDF)
                  <Download className="w-3 h-3 text-slate-500" />
                </div>
                <div className="text-[11px] text-slate-500 truncate">
                  Columns, rules &amp; sample layout
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={handleDownloadCsvTemplate}
              className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-left hover:border-[#0f295c] hover:bg-blue-50/40 transition-colors cursor-pointer"
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
                <FileSpreadsheet className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-900 flex items-center gap-1">
                  CSV Template
                  <Download className="w-3 h-3 text-slate-500" />
                </div>
                <div className="text-[11px] text-slate-500 truncate">
                  Ready-to-fill upload file
                </div>
              </div>
            </button>
          </div>

          {/* File Upload Dropzone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDraggingCsv(true);
            }}
            onDragLeave={() => setIsDraggingCsv(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDraggingCsv(false);
              void handleCsvFileSelect(e.dataTransfer.files?.[0]);
            }}
            className={`rounded-xl border-2 border-dashed p-6 text-center transition-colors ${
              isDraggingCsv
                ? "border-[#0f295c] bg-blue-50/60"
                : csvFileName
                  ? "border-emerald-300 bg-emerald-50/40"
                  : "border-slate-300 bg-slate-50/40"
            }`}
          >
            {csvFileName ? (
              <div className="space-y-2">
                <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
                <div className="text-sm font-semibold text-slate-900 truncate max-w-full">
                  {csvFileName}
                </div>
                <div className="text-xs text-emerald-700 font-medium">
                  {csvRowCount} SKU row(s) ready to upload
                </div>
                <div className="flex items-center justify-center gap-2 pt-1">
                  <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    Replace File
                    <input
                      id="rate-card-csv-input"
                      type="file"
                      accept=".csv,text/csv"
                      className="sr-only"
                      onChange={(e) => {
                        void handleCsvFileSelect(e.target.files?.[0]);
                        e.target.value = "";
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={resetCsvUpload}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:text-rose-600 hover:border-rose-200 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    Remove
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                <Upload className="w-8 h-8 text-slate-400 mx-auto" />
                <div className="text-sm font-semibold text-slate-800">
                  Drop your populated rate card file here
                </div>
                <div className="text-xs text-slate-500">
                  Accepted format: <strong>.csv</strong> (max 5 MB)
                </div>
                <label className="inline-flex items-center gap-1.5 rounded-lg bg-[#0f295c] px-4 py-2 text-xs font-semibold text-white hover:bg-[#17397d] cursor-pointer mt-1">
                  <Upload className="w-3.5 h-3.5" />
                  Choose .csv file
                  <input
                    id="rate-card-csv-input"
                    type="file"
                    accept=".csv,text/csv"
                    className="sr-only"
                    onChange={(e) => {
                      void handleCsvFileSelect(e.target.files?.[0]);
                      e.target.value = "";
                    }}
                  />
                </label>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={submitting}
              onClick={() => {
                setModalOpen(false);
                resetCsvUpload();
              }}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !csvFileName || csvRowCount === 0}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0f295c] px-4 py-2 text-xs font-semibold text-white hover:bg-[#17397d] disabled:opacity-50 cursor-pointer"
            >
              {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {submitting ? "Uploading..." : "Upload Rate Card"}
            </button>
          </div>
        </form>
      </Modal>
      {canUpload && singleModalOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
            onClick={() => !singleSubmitting && setSingleModalOpen(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              className="w-full max-w-lg rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-6 py-4">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Add Rate Card SKU
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Add a single cloud service price directly without uploading a CSV.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSingleModalOpen(false)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <form onSubmit={handleSingleSubmit} className="p-6 space-y-4">
                {singleError && (
                  <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
                    {singleError}
                  </div>
                )}
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      SKU Code *
                    </label>
                    <input
                      required
                      maxLength={100}
                      value={singleForm.skuCode}
                      onChange={(e) =>
                        setSingleForm({
                          ...singleForm,
                          skuCode: e.target.value.toUpperCase().replace(/[^A-Z0-9\-_/]/g, ""),
                        })
                      }
                      placeholder="VM-STD-8C32G"
                      className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm font-mono uppercase"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Category *
                    </label>
                    <select
                      value={singleForm.serviceCategory}
                      onChange={(e) =>
                        setSingleForm({
                          ...singleForm,
                          serviceCategory: e.target.value,
                        })
                      }
                      className="w-full h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
                    >
                      <option value="Compute">Compute</option>
                      <option value="Storage">Storage</option>
                      <option value="Database">Database</option>
                      <option value="Network">Network</option>
                      <option value="Security">Security</option>
                      <option value="Backup">Backup</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                </div>
                {singleForm.serviceCategory === "Other" && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Custom Category *
                    </label>
                    <input
                      required
                      maxLength={100}
                      value={singleForm.customCategory}
                      onChange={(e) =>
                        setSingleForm({
                          ...singleForm,
                          customCategory: e.target.value,
                        })
                      }
                      placeholder="e.g. AI / ML, Disaster Recovery, Monitoring"
                      className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm"
                    />
                  </div>
                )}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Service Name *
                  </label>
                  <input
                    required
                    maxLength={300}
                    value={singleForm.serviceName}
                    onChange={(e) =>
                      setSingleForm({
                        ...singleForm,
                        serviceName: e.target.value,
                      })
                    }
                    placeholder="e.g. MeitY Cloud Standard VM (8 vCPU, 32 GB RAM)"
                    className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm"
                  />
                </div>
                <div className="grid sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Unit *
                    </label>
                    <select
                      value={singleForm.unit}
                      onChange={(e) =>
                        setSingleForm({ ...singleForm, unit: e.target.value })
                      }
                      className="w-full h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
                    >
                      <option value="month">month</option>
                      <option value="hour">hour</option>
                      <option value="GB">GB</option>
                      <option value="TB">TB</option>
                      <option value="unit">unit</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Unit Rate (INR) *
                    </label>
                    <input
                      required
                      type="text"
                      inputMode="decimal"
                      value={singleForm.unitRate}
                      onChange={(e) =>
                        setSingleForm({
                          ...singleForm,
                          unitRate: e.target.value.replace(/[^0-9.]/g, ""),
                        })
                      }
                      placeholder="12000.00"
                      className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      GST %
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={singleForm.gstPercent}
                      onChange={(e) =>
                        setSingleForm({
                          ...singleForm,
                          gstPercent: e.target.value.replace(/[^0-9.]/g, ""),
                        })
                      }
                      className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm font-mono"
                    />
                  </div>
                </div>
                {singleForm.unit === "Other" && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Custom Unit *
                    </label>
                    <input
                      required
                      maxLength={50}
                      value={singleForm.customUnit}
                      onChange={(e) =>
                        setSingleForm({
                          ...singleForm,
                          customUnit: e.target.value,
                        })
                      }
                      placeholder="e.g. license, node, Mbps"
                      className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm"
                    />
                  </div>
                )}
                <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    disabled={singleSubmitting}
                    onClick={() => setSingleModalOpen(false)}
                    className="h-9 rounded-lg border border-slate-300 px-4 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={singleSubmitting}
                    className="inline-flex items-center gap-1.5 h-9 rounded-lg bg-[#140b07] hover:bg-[#3a2013] disabled:opacity-60 px-5 text-xs font-semibold text-white cursor-pointer"
                  >
                    {singleSubmitting && (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    )}
                    Save Rate Card
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
