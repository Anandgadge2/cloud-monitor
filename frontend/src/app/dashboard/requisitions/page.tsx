"use client";

import { usePagedList } from "@/components/dashboard/PagedList";
import React, { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import Decimal from "decimal.js";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileCheck2,
  FilePlus2,
  FileSpreadsheet,
  Loader2,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { useDashboardUser } from "@/components/layout/DashboardShell";
import { PortalLoader } from "@/components/ui/PortalLoader";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { formatDate, formatINR } from "@/lib/utils";
import { apiFetch, apiUrl } from "@/lib/api";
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

function RequisitionsContent() {
  const t = useTranslations();
  const searchParams = useSearchParams();
  const { locale } = useAppLocale();
  const { user } = useDashboardUser();

  const canBuild =
    user.role === "DEPT_NODAL_OFFICER" || user.role === "MAHAIT_ADMIN";
  const isApprovingAuth = user.role === "DEPT_APPROVING_AUTH";
  const isReviewer =
    user.role === "MAHAIT_REVIEWER" || user.role === "MAHAIT_ADMIN";
  const isFinance =
    user.role === "MAHAIT_FINANCE" || user.role === "MAHAIT_ADMIN";

  const statusParam = searchParams.get("status");
  const initialStatus: "ALL" | RequisitionStatus =
    statusParam && REQ_STATUSES.includes(statusParam as RequisitionStatus)
      ? (statusParam as RequisitionStatus)
      : "ALL";

  const [activeTab, setActiveTab] = useState<ReqTab>(
    statusParam ? "workflow" : canBuild ? "builder" : "workflow",
  );
  const [optionsLoading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | RequisitionStatus>(
    initialStatus,
  );

  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [providers, setProviders] = useState<CloudProviderRecord[]>([]);
  const [rateCards, setRateCards] = useState<RateCardItemRecord[]>([]);

  const [projectId, setProjectId] = useState("");
  const [cloudProviderId, setCloudProviderId] = useState("");
  const [title, setTitle] = useState("");
  const [justification, setJustification] = useState("");
  const [durationMonths, setDurationMonths] = useState(12);
  const [selectedSku, setSelectedSku] = useState("");
  const [lineItems, setLineItems] = useState<DraftLineItem[]>([]);
  const [remarksMap, setRemarksMap] = useState<Record<string, string>>({});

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
    activeTab === "workorders" ? "/api/work-orders" : null,
    "workOrders",
    searchQuery,
  );
  const filteredRequisitions = requests.items,
    filteredWorkOrders = orders.items;
  const loading =
    activeTab === "builder"
      ? optionsLoading
      : requests.loading || orders.loading;
  const loadOptions = async () => {
    setLoading(true);
    try {
      const [pRes, cRes] = await Promise.all([
        apiFetch("/api/projects").catch(() => null),
        apiFetch("/api/providers").catch(() => null),
      ]);

      const pList: ProjectRecord[] =
        pRes && pRes.ok ? ((await pRes.json()).data?.projects ?? []) : [];
      const cList: CloudProviderRecord[] =
        cRes && cRes.ok ? ((await cRes.json()).data?.providers ?? []) : [];
      setProjects(pList);
      setProviders(cList);

      const approvedProj =
        pList.find((p) => p.status === "APPROVED") || pList[0];
      if (!projectId && approvedProj) setProjectId(approvedProj.id);

      const approvedCsp =
        cList.find((c) => c.status === "APPROVED") || cList[0];
      if (!cloudProviderId && approvedCsp) setCloudProviderId(approvedCsp.id);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === "builder") void loadOptions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  useEffect(() => {
    if (!cloudProviderId) {
      setRateCards([]);
      return;
    }
    let active = true;
    setRateCards([]);
    apiFetch(`/api/providers/${cloudProviderId}/rate-cards?approvedOnly=true`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (active && j?.success) {
          const items: RateCardItemRecord[] = j.data?.rateCards ?? [];
          setRateCards(items);
          setSelectedSku(items[0]?.id || "");
        }
      })
      .catch(() => {
        if (active) setRateCards([]);
      });
    return () => {
      active = false;
    };
  }, [cloudProviderId]);

  const selectedProject = useMemo(
    () => projects.find((p) => p.id === projectId) || null,
    [projects, projectId],
  );

  const remainingBudget = useMemo(() => {
    if (!selectedProject) return new Decimal(0);
    return new Decimal(selectedProject.sanctionedBudget || 0).minus(
      selectedProject.utilizedBudget || 0,
    );
  }, [selectedProject]);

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

  const exceedsBudget =
    selectedProject !== null && totals.grandTotal.gt(remainingBudget);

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
      setActiveTab("workflow");
      requests.refresh();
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
      requests.refresh();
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
      requests.refresh();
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
      requests.refresh();
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
          {t("requisitions.title")}
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          {t("requisitions.subtitle")}
        </p>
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
          {
            key: "workorders" as ReqTab,
            label: t("requisitions.tabWorkOrders"),
            icon: FileCheck2,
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

      {/* Filter Bar for Workbench & Work Orders */}
      {activeTab !== "builder" && (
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
          {activeTab === "workflow" && (
            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as "ALL" | RequisitionStatus)
              }
              className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700"
            >
              {REQ_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st === "ALL" ? t("common.all") : t(`statuses.${st}`)}
                </option>
              ))}
            </select>
          )}
        </div>
      )}

      {loading ? (
        <PortalLoader />
      ) : (
        <>
          {/* Tab 1: Requisition Builder */}
          {activeTab === "builder" && canBuild && (
            <div className="grid lg:grid-cols-12 gap-6">
              <div className="lg:col-span-8 rounded-2xl bg-white border border-slate-200 p-6 shadow-xs space-y-5">
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      {t("requisitions.selectProject")}
                    </label>
                    <select
                      value={projectId}
                      onChange={(e) => setProjectId(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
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
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      {t("requisitions.selectCsp")}
                    </label>
                    <select
                      value={cloudProviderId}
                      onChange={(e) => {
                        setCloudProviderId(e.target.value);
                        setLineItems([]);
                      }}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                    >
                      <option value="">{t("requisitions.selectCsp")}</option>
                      {providers.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.code} — {c.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      {t("requisitions.reqTitle")}
                    </label>
                    <input
                      required
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="e.g., Production Kubernetes & Managed Postgres Cluster"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      {t("requisitions.durationMonths")}
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={120}
                      value={durationMonths}
                      onChange={(e) =>
                        setDurationMonths(Number(e.target.value) || 1)
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      {t("requisitions.justification")}
                    </label>
                    <input
                      value={justification}
                      onChange={(e) => setJustification(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                    />
                  </div>
                </div>

                {/* Add Rate Card SKU */}
                <div className="pt-4 border-t border-slate-100 space-y-3">
                  <div className="flex flex-wrap gap-2">
                    <select
                      value={selectedSku}
                      onChange={(e) => setSelectedSku(e.target.value)}
                      className="flex-1 min-w-[220px] px-3 py-2 rounded-lg border border-slate-200 text-xs"
                    >
                      {rateCards.map((rc) => (
                        <option key={rc.id} value={rc.id}>
                          {rc.skuCode} · {rc.serviceName} (
                          {formatINR(rc.unitRate)} / {rc.unit})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={handleAddLineItem}
                      disabled={!selectedSku}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-600 text-white text-xs font-semibold cursor-pointer disabled:opacity-40"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      {t("requisitions.addLineItem")}
                    </button>
                  </div>

                  {lineItems.length > 0 && (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="text-slate-500 border-b border-slate-200 whitespace-nowrap">
                          <tr>
                            <th className="py-2 pr-3">
                              {t("onboarding.skuCode")}
                            </th>
                            <th className="py-2 pr-3">
                              {t("onboarding.serviceName")}
                            </th>
                            <th className="py-2 pr-3">
                              {t("onboarding.unitRate")}
                            </th>
                            <th className="py-2 pr-3">
                              {t("requisitions.quantity")}
                            </th>
                            <th className="py-2 pr-3">
                              {t("requisitions.monthlyCost")}
                            </th>
                            <th className="py-2"></th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {lineItems.map((item) => {
                            const rowMonthly = new Decimal(item.unitRate).mul(
                              item.quantity || 0,
                            );
                            return (
                              <tr key={item.skuCode}>
                                <td className="py-2 pr-3 font-mono font-semibold">
                                  {item.skuCode}
                                </td>
                                <td className="py-2 pr-3">
                                  {item.serviceName}
                                </td>
                                <td className="py-2 pr-3 font-mono">
                                  {formatINR(item.unitRate)}
                                </td>
                                <td className="py-2 pr-3">
                                  <input
                                    type="number"
                                    min={1}
                                    value={item.quantity}
                                    onChange={(e) => {
                                      const qty = Math.max(
                                        1,
                                        Number(e.target.value) || 1,
                                      );
                                      setLineItems((prev) =>
                                        prev.map((x) =>
                                          x.skuCode === item.skuCode
                                            ? { ...x, quantity: qty }
                                            : x,
                                        ),
                                      );
                                    }}
                                    className="w-20 px-2 py-1 rounded border border-slate-200 text-xs"
                                  />
                                </td>
                                <td className="py-2 pr-3 font-mono font-semibold">
                                  {formatINR(rowMonthly)}
                                </td>
                                <td className="py-2 text-right">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setLineItems((prev) =>
                                        prev.filter(
                                          (x) => x.skuCode !== item.skuCode,
                                        ),
                                      )
                                    }
                                    className="text-rose-500 hover:text-rose-700 cursor-pointer"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>

              {/* Cost & Budget Summary Card */}
              <div className="lg:col-span-4 rounded-2xl bg-white border border-slate-200 p-6 shadow-xs space-y-4 h-fit">
                <h2 className="text-sm font-bold text-slate-900">
                  {t("dashboard.budgetUtilization")}
                </h2>
                {selectedProject && (
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                    <div className="text-slate-500">
                      {t("dashboard.remainingBudget")}
                    </div>
                    <div className="text-base font-bold text-slate-900 font-mono">
                      {formatINR(remainingBudget)}
                    </div>
                  </div>
                )}

                <div className="space-y-2 text-xs border-t border-slate-100 pt-3">
                  <div className="flex justify-between">
                    <span className="text-slate-500">
                      {t("requisitions.estimatedMonthly")}
                    </span>
                    <span className="font-mono font-semibold">
                      {formatINR(totals.monthly)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">
                      {t("requisitions.totalEstimated")}
                    </span>
                    <span className="font-mono font-semibold">
                      {formatINR(totals.totalEstimated)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">
                      {t("requisitions.gst18")}
                    </span>
                    <span className="font-mono font-semibold">
                      {formatINR(totals.gstAmount)}
                    </span>
                  </div>
                  <div className="flex justify-between text-sm font-bold text-slate-900 border-t border-slate-200 pt-2">
                    <span>{t("requisitions.grandTotal")}</span>
                    <span className="font-mono">
                      {formatINR(totals.grandTotal)}
                    </span>
                  </div>
                </div>

                {exceedsBudget ? (
                  <div className="flex items-center gap-2 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl p-3">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{t("requisitions.budgetWarning")}</span>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl p-3">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{t("requisitions.budgetOk")}</span>
                  </div>
                )}

                <div className="flex flex-col gap-2 pt-2">
                  <button
                    type="button"
                    disabled={
                      submitting ||
                      !title.trim() ||
                      lineItems.length === 0 ||
                      exceedsBudget
                    }
                    onClick={() => handleCreateRequisition(true)}
                    className="w-full py-2.5 rounded-full bg-[#b94700] hover:bg-[#8f3800] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                  >
                    {submitting && (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    )}
                    {t("requisitions.submitForApproval")}
                  </button>
                  <button
                    type="button"
                    disabled={
                      submitting ||
                      !title.trim() ||
                      lineItems.length === 0 ||
                      exceedsBudget
                    }
                    onClick={() => handleCreateRequisition(false)}
                    className="w-full py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                  >
                    {submitting && (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    )}
                    {t("requisitions.createDraft")}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Tab 2: Requisitions Workbench */}
          {activeTab === "workflow" && (
            <div className="space-y-4">
              {filteredRequisitions.length === 0 ? (
                <div className="rounded-2xl bg-white border border-slate-200 p-10 text-center text-sm text-slate-500">
                  {t("common.noRecords")}
                </div>
              ) : (
                filteredRequisitions.map((req) => (
                  <div
                    key={req.id}
                    className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2.5">
                          <span className="font-mono text-xs font-bold text-blue-700">
                            {req.requisitionNo}
                          </span>
                          <StatusBadge status={req.status} />
                        </div>
                        <h3 className="text-base font-bold text-slate-900 mt-1">
                          {req.title}
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {req.department?.name} · {req.project?.name} ·{" "}
                          {req.cloudProvider?.name} · {req.durationMonths}{" "}
                          {t("common.months")}
                        </p>
                      </div>
                      <div className="text-right">
                        <div className="text-xs text-slate-500">
                          {t("requisitions.grandTotal")}
                        </div>
                        <div className="text-lg font-bold font-mono text-slate-900">
                          {formatINR(req.grandTotal)}
                        </div>
                      </div>
                    </div>

                    {req.scrutinyRemarks && (
                      <div className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-700">
                        <strong>{t("requisitions.scrutinyRemarks")}:</strong>{" "}
                        {req.scrutinyRemarks}
                      </div>
                    )}

                    {/* Role-gated Workflow Actions */}
                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                      {(isReviewer || isFinance || isApprovingAuth) && (
                        <input
                          placeholder={t("requisitions.scrutinyRemarks")}
                          value={remarksMap[req.id] || ""}
                          onChange={(e) =>
                            setRemarksMap((prev) => ({
                              ...prev,
                              [req.id]: e.target.value,
                            }))
                          }
                          className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg border border-slate-200 text-xs"
                        />
                      )}

                      {canBuild && req.status === "DRAFT" && (
                        <button
                          type="button"
                          disabled={busyKey === `${req.id}-SUBMIT`}
                          onClick={() =>
                            handleRequisitionAction(req.id, "SUBMIT")
                          }
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-700 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                        >
                          {busyKey === `${req.id}-SUBMIT` && (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          )}
                          {t("requisitions.submitForApproval")}
                        </button>
                      )}

                      {isApprovingAuth &&
                        req.status === "SUBMITTED_TO_APPROVING_AUTH" && (
                          <>
                            <button
                              type="button"
                              disabled={busyKey === `${req.id}-DEPT_APPROVE`}
                              onClick={() =>
                                handleRequisitionAction(req.id, "DEPT_APPROVE")
                              }
                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-indigo-600 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                            >
                              {busyKey === `${req.id}-DEPT_APPROVE` && (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              )}
                              {t("requisitions.deptApprove")}
                            </button>
                            <button
                              type="button"
                              disabled={busyKey === `${req.id}-REJECT`}
                              onClick={() =>
                                handleRequisitionAction(req.id, "REJECT")
                              }
                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-rose-600 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                            >
                              {busyKey === `${req.id}-REJECT` && (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              )}
                              {t("requisitions.rejectReq")}
                            </button>
                          </>
                        )}

                      {isReviewer &&
                        (req.status === "DEPT_APPROVED" ||
                          req.status === "MAHAIT_SCRUTINY" ||
                          req.status === "SUBMITTED_TO_APPROVING_AUTH") && (
                          <>
                            <button
                              type="button"
                              disabled={busyKey === `${req.id}-TECH_APPROVED`}
                              onClick={() =>
                                handleMahaitReview(req.id, "TECH_APPROVED")
                              }
                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                            >
                              {busyKey === `${req.id}-TECH_APPROVED` && (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              )}
                              {t("requisitions.techApprove")}
                            </button>
                            <button
                              type="button"
                              disabled={
                                busyKey === `${req.id}-TECH_CLARIFICATION`
                              }
                              onClick={() =>
                                handleMahaitReview(req.id, "TECH_CLARIFICATION")
                              }
                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-amber-600 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                            >
                              {busyKey === `${req.id}-TECH_CLARIFICATION` && (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              )}
                              {t("requisitions.startScrutiny")}
                            </button>
                            <button
                              type="button"
                              disabled={busyKey === `${req.id}-REJECTED`}
                              onClick={() =>
                                handleMahaitReview(req.id, "REJECTED")
                              }
                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-rose-600 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                            >
                              {busyKey === `${req.id}-REJECTED` && (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              )}
                              {t("requisitions.rejectReq")}
                            </button>
                          </>
                        )}

                      {isFinance && req.status === "FINANCE_SANCTIONED" && (
                        <button
                          type="button"
                          disabled={busyKey === `${req.id}-SANCTION`}
                          onClick={() => handleSanction(req.id)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#190e09] hover:bg-[#492718] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                        >
                          {busyKey === `${req.id}-SANCTION` && (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          )}
                          {t("requisitions.issueWorkOrder")}
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* Tab 3: Issued Work Orders */}
          {activeTab === "workorders" && (
            <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-slate-500 border-b border-slate-200 whitespace-nowrap">
                  <tr>
                    <th className="py-2 pr-3">
                      {t("requisitions.workOrderNo")}
                    </th>
                    <th className="py-2 pr-3">{t("requisitions.reqNo")}</th>
                    <th className="py-2 pr-3">{t("onboarding.cspName")}</th>
                    <th className="py-2 pr-3">
                      {t("requisitions.contractValue")}
                    </th>
                    <th className="py-2 pr-3">{t("requisitions.validity")}</th>
                    <th className="py-2">{t("common.actions")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredWorkOrders.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="py-8 text-center text-slate-500"
                      >
                        {t("common.noRecords")}
                      </td>
                    </tr>
                  ) : (
                    filteredWorkOrders.map((wo) => (
                      <tr key={wo.id}>
                        <td className="py-3 pr-3 font-mono font-bold text-blue-700">
                          {wo.workOrderNo}
                        </td>
                        <td className="py-3 pr-3 font-mono">
                          {wo.requisition?.requisitionNo || "—"}
                        </td>
                        <td className="py-3 pr-3">
                          {wo.cloudProvider?.name || "—"}
                        </td>
                        <td className="py-3 pr-3 font-mono font-semibold">
                          {formatINR(wo.totalContractValue)}
                        </td>
                        <td className="py-3 pr-3">
                          {formatDate(wo.validFrom, locale)} →{" "}
                          {formatDate(wo.validTo, locale)}
                        </td>
                        <td className="py-3">
                          {user.id.startsWith("demo-") ? (
                            "—"
                          ) : (
                            <a
                              href={apiUrl(`/api/work-orders/${wo.id}/pdf`)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#b94700] text-white font-semibold hover:bg-[#8f3800]"
                            >
                              <Download className="w-3.5 h-3.5" />
                              {t("common.downloadPdf")}
                            </a>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
      {requests.controls}
      {orders.controls}
    </div>
  );
}

export default function RequisitionsPage() {
  return (
    <Suspense fallback={<PortalLoader />}>
      <RequisitionsContent />
    </Suspense>
  );
}
