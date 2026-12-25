"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, FileSpreadsheet, Loader2, Upload, X } from "lucide-react";
import { useDashboardUser } from "@/components/layout/DashboardShell";
import {
  OnboardingHeader,
  apiJson,
} from "@/components/onboarding/OnboardingHeader";
import { formatINR } from "@/lib/utils";
import type { CloudProviderRecord, RateCardItemRecord } from "@/types/portal";

const SAMPLE_RATE_CSV = `skuCode,serviceCategory,serviceName,unit,unitRate,gstPercent
VM-STD-4C16G,Compute,Standard VM 4 vCPU 16GB RAM,month,4500,18
OBJ-STG-1TB,Storage,Object Storage 1TB,month,1800,18`;

export default function RateCardsOnboardingPage() {
  const { user } = useDashboardUser();
  const isAdmin =
    user.role === "MAHAIT_ADMIN" || user.role === "MAHAIT_REVIEWER";
  const canUpload =
    user.role === "MAHAIT_ADMIN" || user.role === "CSP_PROVIDER";

  const [providers, setProviders] = useState<CloudProviderRecord[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [items, setItems] = useState<RateCardItemRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [csvText, setCsvText] = useState(SAMPLE_RATE_CSV);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    apiJson<{ providers: CloudProviderRecord[] }>("/api/providers")
      .then((res) => {
        const list = res.providers ?? [];
        setProviders(list);
        if (list.length > 0) {
          setSelectedId(list[0].id);
        } else {
          setLoading(false);
        }
      })
      .catch(() => setLoading(false));
  }, []);

  const loadRateCards = useCallback(async (providerId: string) => {
    if (!providerId) return;
    setLoading(true);
    try {
      const res = await apiJson<{ rateCards?: RateCardItemRecord[]; items?: RateCardItemRecord[] }>(
        `/api/providers/${providerId}/rate-cards`,
      );
      setItems(res.rateCards ?? res.items ?? []);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (selectedId) loadRateCards(selectedId);
  }, [selectedId, loadRateCards]);

  const handleToggleApprove = async (item: RateCardItemRecord) => {
    setFeedback(null);
    try {
      await apiJson(`/api/providers/${selectedId}/rate-cards/${item.id}`, {
        method: "PATCH",
        body: JSON.stringify({ isApproved: !item.isApproved }),
      });
      await loadRateCards(selectedId);
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to update SKU",
      });
    }
  };

  const handleUploadCsv = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      await apiJson(`/api/providers/${selectedId}/rate-cards`, {
        method: "POST",
        body: JSON.stringify({ csv: csvText }),
      });
      setFeedback({
        type: "success",
        text: "Rate card CSV submitted successfully.",
      });
      setModalOpen(false);
      await loadRateCards(selectedId);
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
          canUpload && selectedId && (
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
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <label className="text-xs font-semibold text-slate-600">
          Cloud Provider:
        </label>
        <select
          value={selectedId}
          onChange={(e) => setSelectedId(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm min-w-[240px]"
        >
          {providers.length === 0 && (
            <option value="">No providers available</option>
          )}
          {providers.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} ({p.code})
            </option>
          ))}
        </select>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
        {loading ? (
          <div className="flex items-center justify-center py-12 text-sm text-slate-500 gap-2">
            <Loader2 className="w-4 h-4 animate-spin" />
            Loading rate cards...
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
                <th className="px-4 py-3 text-right">Unit Rate</th>
                <th className="px-4 py-3 text-right">GST %</th>
                <th className="px-4 py-3 text-left">Status</th>
                {isAdmin && (
                  <th className="px-4 py-3 text-right">Action</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((item) => (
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
                  <td className="px-4 py-3 text-right font-semibold text-slate-900">
                    {formatINR(item.unitRate)}
                  </td>
                  <td className="px-4 py-3 text-right text-xs text-slate-600">
                    {item.gstPercent}%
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
                        onClick={() => handleToggleApprove(item)}
                        className="text-xs font-semibold text-[#0f295c] hover:underline cursor-pointer"
                      >
                        {item.isApproved ? "Revoke" : "Approve"}
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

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
              <p className="text-xs text-slate-600">
                Columns:{" "}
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
