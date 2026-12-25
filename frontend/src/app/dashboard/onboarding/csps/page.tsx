"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Cloud, Loader2, Plus, Search, X } from "lucide-react";
import { useDashboardUser } from "@/components/layout/DashboardShell";
import {
  OnboardingHeader,
  apiJson,
} from "@/components/onboarding/OnboardingHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";
import type { CloudProviderRecord, OnboardingStatus } from "@/types/portal";

export default function CspsOnboardingPage() {
  const { user } = useDashboardUser();
  const canCreate =
    user.role === "MAHAIT_ADMIN" || user.role === "CSP_PROVIDER";

  const [providers, setProviders] = useState<CloudProviderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | OnboardingStatus>(
    "ALL",
  );
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    code: "",
    name: "",
    meityEmpanelmentNo: "",
    gstin: "",
    pan: "",
    contactEmail: user.role === "CSP_PROVIDER" ? user.email : "",
    contactPhone: "",
  });

  const loadProviders = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiJson<{ providers: CloudProviderRecord[] }>(
        "/api/providers",
      );
      setProviders(res.providers ?? []);
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to load CSPs",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProviders();
  }, [loadProviders]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return providers.filter((p) => {
      if (statusFilter !== "ALL" && p.status !== statusFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q) ||
        p.meityEmpanelmentNo.toLowerCase().includes(q)
      );
    });
  }, [providers, search, statusFilter]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    try {
      await apiJson("/api/providers", {
        method: "POST",
        body: JSON.stringify({
          code: form.code.trim().toUpperCase(),
          name: form.name.trim(),
          meityEmpanelmentNo: form.meityEmpanelmentNo.trim(),
          gstin: form.gstin.trim().toUpperCase() || undefined,
          pan: form.pan.trim().toUpperCase() || undefined,
          contactEmail: form.contactEmail.trim(),
          contactPhone: form.contactPhone.trim() || undefined,
        }),
      });
      setFeedback({
        type: "success",
        text: `Submitted CSP "${form.name}" for MahaIT verification.`,
      });
      setModalOpen(false);
      setStep(1);
      setForm({
        code: "",
        name: "",
        meityEmpanelmentNo: "",
        gstin: "",
        pan: "",
        contactEmail: user.role === "CSP_PROVIDER" ? user.email : "",
        contactPhone: "",
      });
      await loadProviders();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to register CSP",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <OnboardingHeader
        title="Cloud Providers (CSPs)"
        subtitle="Onboard MeitY-empanelled Cloud Service Providers and MSPs through a guided 3-step wizard."
        actions={
          canCreate && (
            <button
              type="button"
              onClick={() => {
                setStep(1);
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0f295c] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#17397d] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Register CSP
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

      <div className="flex flex-wrap gap-3 items-center">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search CSP name, code, or MeitY no..."
            className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) =>
            setStatusFilter(e.target.value as "ALL" | OnboardingStatus)
          }
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
        >
          <option value="ALL">All Statuses</option>
          <option value="APPROVED">Approved</option>
          <option value="PENDING">Pending</option>
          <option value="REJECTED">Rejected</option>
        </select>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
        {loading ? (
          <div className="flex items-center justify-center py-12 text-sm text-slate-500 gap-2">
            <Loader2 className="w-4 h-4 animate-spin" />
            Loading cloud providers...
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500">
            <Cloud className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            No cloud providers found. Click <strong>Register CSP</strong> to add
            one.
          </div>
        ) : (
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-600">
              <tr>
                <th className="px-4 py-3 text-left">Provider</th>
                <th className="px-4 py-3 text-left">MeitY Empanelment</th>
                <th className="px-4 py-3 text-left">Contact</th>
                <th className="px-4 py-3 text-left">Tax IDs</th>
                <th className="px-4 py-3 text-left">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-900">{p.name}</div>
                    <div className="text-xs font-mono text-slate-500">
                      {p.code}
                    </div>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-700">
                    {p.meityEmpanelmentNo}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    <div>{p.contactEmail}</div>
                    {p.contactPhone && <div>{p.contactPhone}</div>}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    <div>GSTIN: {p.gstin || "—"}</div>
                    <div>PAN: {p.pan || "—"}</div>
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={p.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-slate-900">
                Register Cloud Provider (Step {step} of 3)
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 rounded hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex items-center gap-2 mb-5">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className={`h-1.5 flex-1 rounded-full ${
                    n <= step ? "bg-[#0f295c]" : "bg-slate-200"
                  }`}
                />
              ))}
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {step === 1 && (
                <div className="space-y-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Provider Code *
                      </label>
                      <input
                        required
                        value={form.code}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            code: e.target.value.toUpperCase(),
                          })
                        }
                        placeholder="AWS-MSP"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        MeitY Empanelment No *
                      </label>
                      <input
                        required
                        value={form.meityEmpanelmentNo}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            meityEmpanelmentNo: e.target.value,
                          })
                        }
                        placeholder="MEITY/CSP/2026/01"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Company / MSP Name *
                    </label>
                    <input
                      required
                      value={form.name}
                      onChange={(e) =>
                        setForm({ ...form, name: e.target.value })
                      }
                      placeholder="Bharat Cloud Services Pvt. Ltd."
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                </div>
              )}

              {step === 2 && (
                <div className="space-y-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        GSTIN
                      </label>
                      <input
                        value={form.gstin}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            gstin: e.target.value.toUpperCase(),
                          })
                        }
                        placeholder="27AABCU9603R1ZM"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        PAN
                      </label>
                      <input
                        value={form.pan}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            pan: e.target.value.toUpperCase(),
                          })
                        }
                        placeholder="AABCU9603R"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                      />
                    </div>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Official Email *
                      </label>
                      <input
                        required
                        type="email"
                        value={form.contactEmail}
                        onChange={(e) =>
                          setForm({ ...form, contactEmail: e.target.value })
                        }
                        placeholder="billing@provider.in"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Contact Phone
                      </label>
                      <input
                        value={form.contactPhone}
                        onChange={(e) =>
                          setForm({ ...form, contactPhone: e.target.value })
                        }
                        placeholder="+91 98200 11223"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                  </div>
                </div>
              )}

              {step === 3 && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm space-y-2">
                  <div className="font-semibold text-slate-900">
                    Review Submission
                  </div>
                  <div className="grid grid-cols-2 gap-y-1.5 text-xs">
                    <span className="text-slate-500">Code</span>
                    <span className="font-mono font-semibold">{form.code}</span>
                    <span className="text-slate-500">Name</span>
                    <span className="font-semibold">{form.name}</span>
                    <span className="text-slate-500">MeitY No.</span>
                    <span className="font-mono">{form.meityEmpanelmentNo}</span>
                    <span className="text-slate-500">Email</span>
                    <span>{form.contactEmail}</span>
                    <span className="text-slate-500">GSTIN / PAN</span>
                    <span>
                      {form.gstin || "—"} / {form.pan || "—"}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 pt-2">
                    After submission, MahaIT reviewers can verify and approve
                    this provider from the Approvals Queue.
                  </p>
                </div>
              )}

              <div className="flex justify-between pt-2">
                <button
                  type="button"
                  onClick={() =>
                    step === 1 ? setModalOpen(false) : setStep((step - 1) as 1 | 2)
                  }
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  {step === 1 ? "Cancel" : "Back"}
                </button>
                {step < 3 ? (
                  <button
                    type="button"
                    onClick={() => setStep((step + 1) as 2 | 3)}
                    className="rounded-lg bg-[#0f295c] px-4 py-2 text-xs font-semibold text-white hover:bg-[#17397d] cursor-pointer"
                  >
                    Next Step
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={submitting}
                    className="rounded-lg bg-[#0f295c] px-4 py-2 text-xs font-semibold text-white hover:bg-[#17397d] disabled:opacity-50 cursor-pointer"
                  >
                    {submitting ? "Submitting..." : "Submit CSP"}
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
