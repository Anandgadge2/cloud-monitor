"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import Decimal from "decimal.js";
import {
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  Info,
  Upload,
  X,
} from "lucide-react";
import { useDashboardUser } from "@/components/layout/DashboardShell";
import {
  portalQuery,
  RowsPlaceholder,
  Retry,
  useResource,
} from "@/components/dashboard/queries";
import { useClientPagination } from "@/components/dashboard/PagedList";
import {
  OnboardingHeader,
  apiJson,
} from "@/components/onboarding/OnboardingHeader";
import { apiFetch } from "@/lib/api";
import { formatDate, formatINR } from "@/lib/utils";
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
  const isAdmin =
    user.role === "MAHAIT_ADMIN" || user.role === "MAHAIT_REVIEWER";
  const canUpload =
    user.role === "MAHAIT_ADMIN" || user.role === "CSP_PROVIDER";

  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error" | "warning";
    text: string;
  } | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [csvText, setCsvText] = useState(SAMPLE_RATE_CSV);
  const [csvFileName, setCsvFileName] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const providersQuery = useResource<{ providers: CloudProviderRecord[] }>(
    "/api/providers",
  );
  const providers = useMemo(
    () => providersQuery.data?.providers ?? [],
    [providersQuery.data],
  );
  const activeId = selectedId || providers[0]?.id || "";
  const selectedProvider = providers.find((p) => p.id === activeId) ?? null;

  useEffect(() => {
    for (const p of providers.slice(0, 6)) {
      void queryClient.prefetchQuery(
        portalQuery(`/api/providers/${p.id}/rate-cards`),
      );
    }
  }, [providers, queryClient]);

  const rateCardQuery = useResource<{
    rateCards?: RateCardItemRecord[];
    items?: RateCardItemRecord[];
  }>(activeId ? `/api/providers/${activeId}/rate-cards` : null);
  const items = useMemo(
    () => rateCardQuery.data?.rateCards ?? rateCardQuery.data?.items ?? [],
    [rateCardQuery.data],
  );
  const loading =
    providersQuery.isPending || (!!activeId && rateCardQuery.isPending);
  const pager = useClientPagination(items, activeId, 25);

  const loadRateCards = async () => {
    await rateCardQuery.refetch();
  };

  const handleToggleApprove = async (item: RateCardItemRecord) => {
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

  const handleCsvFileSelect = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      setCsvText(text);
      setCsvFileName(file.name);
    } catch {
      setFeedback({
        type: "error",
        text: "Could not read the selected CSV file.",
      });
    }
  };

  const handleUploadCsv = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeId) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      await apiJson(`/api/providers/${activeId}/rate-cards`, {
        method: "POST",
        body: JSON.stringify({ csv: csvText }),
      });
      setFeedback({
        type: "success",
        text:
          user.role === "MAHAIT_ADMIN"
            ? "Rate card CSV submitted. A second officer (MahaIT Reviewer or another Admin) must approve these SKUs."
            : "Rate card CSV submitted for MahaIT verification.",
      });
      setModalOpen(false);
      setCsvFileName("");
      await loadRateCards();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Upload failed",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <OnboardingHeader
        title="Service Rate Cards"
        subtitle="Manage approved cloud SKU unit prices and GST rates per Cloud Service Provider."
        actions={
          canUpload &&
          selectedId && (
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0f295c] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#17397d] cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              Upload Rate Card CSV
            </button>
          )
        }
      />

      {feedback && (
        <div
          className={`rounded-lg border px-4 py-3 text-sm ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : feedback.type === "warning"
                ? "border-amber-300 bg-amber-50 text-amber-900"
                : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {user.role === "MAHAIT_ADMIN" && (
        <div className="flex items-start gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-xs text-blue-900">
          <Info className="w-4 h-4 shrink-0 mt-0.5 text-blue-600" />
          <span>
            <strong>Maker-Checker Rule:</strong> SKUs uploaded by you must be
            approved by a different officer (another Admin or MahaIT Reviewer).
          </span>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <label className="text-xs font-semibold text-slate-600">
          Cloud Provider:
        </label>
        <select
          value={activeId}
          onChange={(e) => setSelectedId(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm min-w-[260px]"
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
          <div className="p-4">
            <RowsPlaceholder rows={5} />
          </div>
        ) : rateCardQuery.isError ? (
          <div className="p-6 text-center">
            <Retry retry={() => void rateCardQuery.refetch()} />
          </div>
        ) : items.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500">
            <FileSpreadsheet className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            No SKUs uploaded for this provider yet.
          </div>
        ) : (
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-600">
              <tr>
                <th className="px-4 py-3 text-left">SKU</th>
                <th className="px-4 py-3 text-left">Category</th>
                <th className="px-4 py-3 text-left">Currency</th>
                <th className="px-4 py-3 text-right">Unit Rate</th>
                <th className="px-4 py-3 text-right">GST %</th>
                <th className="px-4 py-3 text-right">Incl. GST (INR)</th>
                <th className="px-4 py-3 text-left">Effective Window</th>
                <th className="px-4 py-3 text-left">Status</th>
                {isAdmin && (
                  <th className="px-4 py-3 text-right">Action</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pager.items.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-900">
                      {item.serviceName}
                    </div>
                    <div className="text-xs font-mono text-slate-500">
                      {item.skuCode} • per {item.unit}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {item.serviceCategory}
                  </td>
                  <td className="px-4 py-3 text-xs font-mono text-slate-700">
                    {item.currency || "INR"}
                  </td>
                  <td className="px-4 py-3 text-right font-semibold text-slate-900 whitespace-nowrap">
                    {formatINR(item.unitRate)}
                  </td>
                  <td className="px-4 py-3 text-right text-xs text-slate-600 whitespace-nowrap">
                    {item.gstPercent}%
                  </td>
                  <td className="px-4 py-3 text-right text-xs font-semibold text-slate-800 whitespace-nowrap">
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
                  {isAdmin && (
                    <td className="px-4 py-3 text-right">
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
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {pager.controls}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-xl rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-lg font-bold text-slate-900">
                Upload Rate Card CSV
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 rounded hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleUploadCsv} className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  Choose .csv file
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    className="sr-only"
                    onChange={(e) => {
                      void handleCsvFileSelect(e.target.files?.[0]);
                      e.target.value = "";
                    }}
                  />
                </label>
                {csvFileName && (
                  <span className="text-xs text-emerald-700 font-medium">
                    Loaded: {csvFileName}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-600">
                Or paste CSV rows below. Columns:{" "}
                <code className="bg-slate-100 px-1 rounded">
                  skuCode,serviceCategory,serviceName,unit,unitRate,gstPercent
                </code>
              </p>
              <textarea
                rows={7}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                className="w-full rounded-lg border border-slate-300 p-3 text-xs font-mono"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-lg bg-[#0f295c] px-4 py-2 text-xs font-semibold text-white hover:bg-[#17397d] disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? "Uploading..." : "Upload CSV"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
