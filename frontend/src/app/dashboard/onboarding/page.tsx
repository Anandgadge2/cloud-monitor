"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { AnimatePresence, motion } from "framer-motion";
import {
  Building2,
  CheckCircle2,
  Cloud,
  FileSpreadsheet,
  FolderKanban,
  Loader2,
  Search,
  ShieldCheck,
  Upload,
  XCircle,
} from "lucide-react";
import { useDashboardUser } from "@/components/layout/DashboardShell";
import { usePagedList } from "@/components/dashboard/PagedList";
import {
  RowsPlaceholder,
  Retry,
  useOptions,
} from "@/components/dashboard/queries";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { formatINR } from "@/lib/utils";
import { apiFetch, apiUrl, uploadEvidence } from "@/lib/api";
import {
  sanitizeCode,
  sanitizeDecimal,
  sanitizeGstin,
  sanitizePan,
  sanitizeTan,
  validateEmail,
  validateFutureDate,
  validateGstin,
  validateMoney,
  validatePan,
  validateTan,
} from "@/lib/validation";
import type {
  CloudProviderRecord,
  DepartmentRecord,
  OnboardingStatus,
  ProjectRecord,
  RateCardItemRecord,
} from "@/types/portal";

type TabKey = "departments" | "csps" | "ratecards" | "verification";
const ONBOARDING_STATUSES: Array<"ALL" | OnboardingStatus> = [
  "ALL",
  "PENDING",
  "UNDER_REVIEW",
  "APPROVED",
  "REJECTED",
];

function OnboardingContent() {
  const t = useTranslations();
  const searchParams = useSearchParams();
  const { user } = useDashboardUser();

  const isAdmin =
    user.role === "MAHAIT_ADMIN" || user.role === "MAHAIT_REVIEWER";
  const [history, setHistory] = useState<
    Record<string, { savedAt: string; rate: string; approved: string }[]>
  >({});
  const [evidence, setEvidence] = useState<Record<string, string>>({});
  const [projectDetails, setProjectDetails] = useState<Record<string, string>>(
    {},
  );
  const isNodalOrAdmin =
    user.role === "DEPT_NODAL_OFFICER" || user.role === "MAHAIT_ADMIN";
  const isCspOrAdmin =
    user.role === "CSP_PROVIDER" || user.role === "MAHAIT_ADMIN";

  const initialTabParam = searchParams.get("tab");
  const resolvedInitialTab: TabKey =
    initialTabParam === "csps" || initialTabParam === "providers"
      ? "csps"
      : initialTabParam === "ratecards"
        ? "ratecards"
        : initialTabParam === "verification" && isAdmin
          ? "verification"
          : user.role === "CSP_PROVIDER"
            ? "csps"
            : "departments";

  const [activeTab, setActiveTab] = useState<TabKey>(resolvedInitialTab);
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | OnboardingStatus>(
    "ALL",
  );

  const [providerChoice, setSelectedProviderId] = useState("");
  const [deptForm, setDeptForm] = useState({
    code: "",
    name: "",
    nameMr: "",
    gstin: "",
    tan: "",
    nodalOfficerEmail: "",
    allocatedBudget: "",
    address: "",
  });

  const [projectForm, setProjectForm] = useState({
    departmentId: user.departmentId || "",
    code: "",
    name: "",
    nameMr: "",
    sanctionedBudget: "",
    isLegacy: false,
    description: "",
  });

  const [cspStep, setCspStep] = useState<1 | 2 | 3>(1);
  const [cspForm, setCspForm] = useState({
    code: "",
    name: "",
    meityEmpanelmentNo: "",
    gstin: "",
    pan: "",
    contactEmail: user.email || "",
    contactPhone: "",
    meityCertUrl: "",
    kycDocUrl: "",
  });
  const [uploadingField, setUploadingField] = useState<string | null>(null);

  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [csvText, setCsvText] = useState("");

  useEffect(() => {
    const tabParam = searchParams.get("tab");
    if (tabParam === "csps" || tabParam === "providers") setActiveTab("csps");
    else if (tabParam === "ratecards") setActiveTab("ratecards");
    else if (tabParam === "verification" && isAdmin)
      setActiveTab("verification");
    else if (tabParam === "departments" && user.role !== "CSP_PROVIDER")
      setActiveTab("departments");
  }, [searchParams, isAdmin, user.role]);

  const verifying = activeTab === "verification";
  const showDepts = activeTab === "departments";
  const showRates = activeTab === "ratecards";
  const search = verifying ? "" : searchQuery;
  const status = verifying ? "ALL" : statusFilter;
  const depts = usePagedList<DepartmentRecord>(
    showDepts || verifying ? "/api/departments" : null,
    "departments",
    search,
    status,
  );
  const plans = usePagedList<ProjectRecord>(
    showDepts || verifying ? "/api/projects" : null,
    "projects",
    search,
    status,
  );
  const csps = usePagedList<CloudProviderRecord>(
    activeTab === "csps" || verifying ? "/api/providers" : null,
    "providers",
    search,
    status,
  );
  const departmentOptions = useOptions<DepartmentRecord>(
    showDepts && isNodalOrAdmin ? "/api/departments?view=options" : null,
    "departments",
  );
  const providerOptions = useOptions<CloudProviderRecord>(
    showRates ? "/api/providers?view=options" : null,
    "providers",
  );
  const selectedProviderId =
    providerChoice ||
    user.cloudProviderId ||
    providerOptions.items[0]?.id ||
    "";
  const rates = usePagedList<RateCardItemRecord>(
    showRates && selectedProviderId
      ? "/api/providers/" + selectedProviderId + "/rate-cards"
      : null,
    "rateCards",
  );
  const rateCards = rates.items;
  const filteredDepartments = depts.items,
    filteredProjects = plans.items,
    filteredProviders = csps.items;
  const defaultDept = departmentOptions.items[0]?.id;
  useEffect(() => {
    if (defaultDept)
      setProjectForm((prev) =>
        prev.departmentId ? prev : { ...prev, departmentId: defaultDept },
      );
  }, [defaultDept]);
  const handleFileUpload = async (
    file: File,
    field: "meityCertUrl" | "kycDocUrl",
  ) => {
    setUploadingField(field);
    setFeedback(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("folder", "csp-kyc");
      const res = await apiFetch("/api/upload", { method: "POST", body: fd });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setFeedback({ type: "error", text: json.error || "Upload failed" });
        return;
      }
      setCspForm((prev) => ({ ...prev, [field]: json.data.url }));
      setFeedback({ type: "success", text: `Uploaded ${file.name}` });
    } catch {
      setFeedback({ type: "error", text: "Upload failed" });
    } finally {
      setUploadingField(null);
    }
  };

  const handleCreateDept = async (e: React.FormEvent) => {
    e.preventDefault();
    const budgetErr = deptForm.allocatedBudget
      ? validateMoney(deptForm.allocatedBudget, {
          allowZero: true,
          label: "Allocated budget",
        })
      : null;
    const gstinErr = validateGstin(deptForm.gstin);
    const tanErr = validateTan(deptForm.tan);
    const emailErr = validateEmail(deptForm.nodalOfficerEmail, false);
    const firstErr = budgetErr || gstinErr || tanErr || emailErr;
    if (firstErr) {
      setFeedback({ type: "error", text: firstErr });
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await apiFetch("/api/departments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: deptForm.code,
          name: deptForm.name,
          nameMr: deptForm.nameMr || undefined,
          gstin: deptForm.gstin || undefined,
          tan: deptForm.tan || undefined,
          nodalOfficerEmail: deptForm.nodalOfficerEmail || undefined,
          allocatedBudget: deptForm.allocatedBudget || "0.00",
          address: deptForm.address || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setFeedback({
          type: "error",
          text: json.error || "Failed to create department",
        });
        return;
      }
      setFeedback({
        type: "success",
        text: "Department registered successfully",
      });
      setDeptForm({
        code: "",
        name: "",
        nameMr: "",
        gstin: "",
        tan: "",
        nodalOfficerEmail: "",
        allocatedBudget: "",
        address: "",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    const budgetErr = validateMoney(projectForm.sanctionedBudget, {
      required: true,
      allowZero: false,
      label: "Sanctioned budget",
    });
    const dateErr = validateFutureDate(
      projectDetails.validUntil || "",
      "Project valid until",
    );
    const firstErr = budgetErr || dateErr;
    if (firstErr) {
      setFeedback({ type: "error", text: firstErr });
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      const desc = projectForm.isLegacy
        ? `[LEGACY WORKLOAD] ${projectForm.description}`.trim()
        : projectForm.description || undefined;
      const res = await apiFetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          departmentId: projectForm.departmentId,
          code: projectForm.code,
          name: projectForm.name,
          nameMr: projectForm.nameMr || undefined,
          sanctionedBudget: projectForm.sanctionedBudget,
          description: desc,
          ...projectDetails,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setFeedback({
          type: "error",
          text: json.error || "Failed to create project",
        });
        return;
      }
      setFeedback({ type: "success", text: "Project created successfully" });
      setProjectForm((prev) => ({
        ...prev,
        code: "",
        name: "",
        nameMr: "",
        sanctionedBudget: "",
        isLegacy: false,
        description: "",
      }));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCspNext = () => {
    if (cspStep === 1) {
      if (!cspForm.name.trim() || cspForm.name.trim().length < 2) {
        setFeedback({ type: "error", text: "CSP name must be at least 2 characters." });
        return;
      }
      if (!cspForm.meityEmpanelmentNo.trim() || cspForm.meityEmpanelmentNo.trim().length < 2) {
        setFeedback({ type: "error", text: "MeitY empanelment number is required." });
        return;
      }
      const emailErr = validateEmail(cspForm.contactEmail, true);
      if (emailErr) {
        setFeedback({ type: "error", text: emailErr });
        return;
      }
    }
    if (cspStep === 2) {
      const gstinErr = validateGstin(cspForm.gstin);
      const panErr = validatePan(cspForm.pan);
      const expiryErr = evidence.agreementExpiry
        ? validateFutureDate(evidence.agreementExpiry, "Agreement expiry")
        : null;
      const firstErr = gstinErr || panErr || expiryErr;
      if (firstErr) {
        setFeedback({ type: "error", text: firstErr });
        return;
      }
    }
    setFeedback(null);
    setCspStep((s) => (s < 3 ? ((s + 1) as 2 | 3) : s));
  };

  const handleCspSubmit = async () => {
    const emailErr = validateEmail(cspForm.contactEmail, true);
    const gstinErr = validateGstin(cspForm.gstin);
    const panErr = validatePan(cspForm.pan);
    const expiryErr = validateFutureDate(
      evidence.agreementExpiry || "",
      "Agreement expiry",
    );
    const firstErr = emailErr || gstinErr || panErr || expiryErr;
    if (firstErr) {
      setFeedback({ type: "error", text: firstErr });
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await apiFetch("/api/providers/onboard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...evidence,
          code: cspForm.code || undefined,
          name: cspForm.name,
          meityEmpanelmentNo: cspForm.meityEmpanelmentNo,
          gstin: cspForm.gstin || undefined,
          pan: cspForm.pan || undefined,
          contactEmail: cspForm.contactEmail,
          contactPhone: cspForm.contactPhone || undefined,
          meityCertUrl: cspForm.meityCertUrl || undefined,
          kycDocUrl: cspForm.kycDocUrl || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setFeedback({
          type: "error",
          text: json.error || "CSP onboarding failed",
        });
        return;
      }
      setFeedback({
        type: "success",
        text: "CSP onboarding submitted for verification",
      });
      setCspStep(1);
      setEvidence({});
    } finally {
      setSubmitting(false);
    }
  };

  const handleRateCardUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProviderId) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      let res: Response;
      if (csvFile) {
        const fd = new FormData();
        fd.append("file", csvFile);
        res = await apiFetch(
          `/api/providers/${selectedProviderId}/rate-cards`,
          {
            method: "POST",
            body: fd,
          },
        );
      } else {
        const trimmed = csvText.trim();
        if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
          const parsedJson = JSON.parse(trimmed);
          const items = Array.isArray(parsedJson)
            ? parsedJson
            : parsedJson.items;
          res = await apiFetch(
            `/api/providers/${selectedProviderId}/rate-cards`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ items }),
            },
          );
        } else {
          const fd = new FormData();
          fd.append("csv", trimmed);
          res = await apiFetch(
            `/api/providers/${selectedProviderId}/rate-cards`,
            {
              method: "POST",
              body: fd,
            },
          );
        }
      }
      const json = await res.json();
      if (!res.ok || !json.success) {
        setFeedback({
          type: "error",
          text: json.error || "Rate card upload failed",
        });
        return;
      }
      setFeedback({
        type: "success",
        text: "Rate card items uploaded successfully",
      });
      setCsvFile(null);
      setCsvText("");
    } catch {
      setFeedback({ type: "error", text: "Invalid CSV/JSON format" });
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleRateCardApprove = async (item: RateCardItemRecord) => {
    setBusyId(item.id);
    try {
      const res = await apiFetch(
        `/api/providers/${item.cloudProviderId}/rate-cards/${item.id}/verify`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            reviewedAt: item.updatedAt,
            isApproved: !item.isApproved,
          }),
        },
      );
      if (!res.ok)
        setFeedback({
          type: "error",
          text: (await res.json()).error || "Unable to update rate card",
        });
    } finally {
      setBusyId(null);
    }
  };

  const handleVerifyEntity = async (
    type: "departments" | "projects" | "providers",
    id: string,
    status: OnboardingStatus,
    reviewedAt?: string,
  ) => {
    setBusyId(`${id}-${status}`);
    setFeedback(null);
    try {
      const res = await apiFetch(`/api/${type}/${id}/verify`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, reviewedAt }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setFeedback({
          type: "error",
          text: json.error || "Verification failed",
        });
        return;
      }
      setFeedback({ type: "success", text: `Updated status to ${status}` });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
          {t("onboarding.title")}
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          {t("onboarding.subtitle")}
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

      {/* 4-Step Setup Order Guide */}
      <div className="rounded-2xl bg-gradient-to-r from-orange-50 via-amber-50/70 to-white border border-orange-200/80 p-4 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold text-[#7c2d12]">
            Setup Order (1 → 2 → 3 → 4)
          </span>
          <span className="text-[11px] text-slate-600">
            Maker–Checker rule: A second Reviewer or Admin must approve every new registration.
          </span>
        </div>
        <div className="grid sm:grid-cols-4 gap-2 text-xs">
          <button
            type="button"
            onClick={() => user.role !== "CSP_PROVIDER" && setActiveTab("departments")}
            className={`text-left px-3 py-2 rounded-xl border transition-colors cursor-pointer ${
              activeTab === "departments"
                ? "bg-white border-[#b94700] text-[#190e09] font-semibold shadow-2xs"
                : "bg-white/60 border-orange-100 text-slate-700 hover:bg-white"
            }`}
          >
            1. Dept & Project
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("csps")}
            className={`text-left px-3 py-2 rounded-xl border transition-colors cursor-pointer ${
              activeTab === "csps"
                ? "bg-white border-[#b94700] text-[#190e09] font-semibold shadow-2xs"
                : "bg-white/60 border-orange-100 text-slate-700 hover:bg-white"
            }`}
          >
            2. Onboard CSP
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("ratecards")}
            className={`text-left px-3 py-2 rounded-xl border transition-colors cursor-pointer ${
              activeTab === "ratecards"
                ? "bg-white border-[#b94700] text-[#190e09] font-semibold shadow-2xs"
                : "bg-white/60 border-orange-100 text-slate-700 hover:bg-white"
            }`}
          >
            3. Rate Card SKUs
          </button>
          <button
            type="button"
            onClick={() => isAdmin && setActiveTab("verification")}
            className={`text-left px-3 py-2 rounded-xl border transition-colors ${
              isAdmin ? "cursor-pointer" : "opacity-60 cursor-default"
            } ${
              activeTab === "verification"
                ? "bg-white border-[#b94700] text-[#190e09] font-semibold shadow-2xs"
                : "bg-white/60 border-orange-100 text-slate-700 hover:bg-white"
            }`}
          >
            4. Reviewer Approval
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {[
          {
            key: "departments" as TabKey,
            label: t("onboarding.tabDepartments"),
            icon: Building2,
          },
          {
            key: "csps" as TabKey,
            label: t("onboarding.tabCsps"),
            icon: Cloud,
          },
          {
            key: "ratecards" as TabKey,
            label: t("onboarding.tabRateCards"),
            icon: FileSpreadsheet,
          },
          ...(isAdmin
            ? [
                {
                  key: "verification" as TabKey,
                  label: t("onboarding.tabVerification"),
                  icon: ShieldCheck,
                },
              ]
            : []),
        ]
          .filter(
            (tab) => tab.key !== "departments" || user.role !== "CSP_PROVIDER",
          )
          .map((tab) => {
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

      {/* Search & Status Filter Bar */}
      {(activeTab === "departments" || activeTab === "csps") && (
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
              setStatusFilter(e.target.value as "ALL" | OnboardingStatus)
            }
            className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700"
          >
            {ONBOARDING_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st === "ALL" ? t("common.all") : t(`statuses.${st}`)}
              </option>
            ))}
          </select>
        </div>
      )}

      {departmentOptions.isError && <Retry retry={departmentOptions.refetch} />}
      {providerOptions.isError && <Retry retry={providerOptions.refetch} />}
      {/* Tab 1: Departments & Projects */}
      {activeTab === "departments" && (
        <div className="space-y-6">
          {isNodalOrAdmin && (
            <div className="grid lg:grid-cols-2 gap-6">
              {user.role === "MAHAIT_ADMIN" && (
                <form
                  onSubmit={handleCreateDept}
                  className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4 shadow-xs"
                >
                  <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-blue-700" />
                    {t("onboarding.deptFormTitle")}
                  </h2>
                  <div className="grid sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        {t("onboarding.deptCode")}
                      </label>
                      <input
                        required
                        minLength={2}
                        maxLength={50}
                        placeholder="e.g. PWD"
                        value={deptForm.code}
                        onChange={(e) =>
                          setDeptForm({
                            ...deptForm,
                            code: sanitizeCode(e.target.value, 50),
                          })
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm font-mono uppercase"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        {t("onboarding.deptName")}
                      </label>
                      <input
                        required
                        placeholder={t("onboarding.deptName")}
                        value={deptForm.name}
                        onChange={(e) =>
                          setDeptForm({ ...deptForm, name: e.target.value })
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        {t("onboarding.deptNameMr")}
                      </label>
                      <input
                        placeholder={t("onboarding.deptNameMr")}
                        value={deptForm.nameMr}
                        onChange={(e) =>
                          setDeptForm({ ...deptForm, nameMr: e.target.value })
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        {t("onboarding.allocatedBudget")}
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        placeholder="5000000.00"
                        value={deptForm.allocatedBudget}
                        onChange={(e) =>
                          setDeptForm({
                            ...deptForm,
                            allocatedBudget: sanitizeDecimal(e.target.value),
                          })
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm font-mono"
                      />
                    </div>
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-xs font-semibold text-slate-600">
                          {t("onboarding.gstin")}
                        </label>
                        <span className="text-[10px] font-mono text-slate-400">
                          {deptForm.gstin.length}/15
                        </span>
                      </div>
                      <input
                        maxLength={15}
                        placeholder="27ABCDE1234F1Z5"
                        value={deptForm.gstin}
                        onChange={(e) =>
                          setDeptForm({
                            ...deptForm,
                            gstin: sanitizeGstin(e.target.value),
                          })
                        }
                        className={`w-full px-3 py-2 rounded-lg border text-sm font-mono uppercase ${
                          deptForm.gstin && validateGstin(deptForm.gstin)
                            ? "border-rose-400 focus:outline-rose-500"
                            : "border-slate-200"
                        }`}
                      />
                      {deptForm.gstin && validateGstin(deptForm.gstin) && (
                        <p className="text-[11px] text-rose-600 mt-1">
                          {validateGstin(deptForm.gstin)}
                        </p>
                      )}
                    </div>
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-xs font-semibold text-slate-600">
                          {t("onboarding.tan")}
                        </label>
                        <span className="text-[10px] font-mono text-slate-400">
                          {deptForm.tan.length}/10
                        </span>
                      </div>
                      <input
                        maxLength={10}
                        placeholder="MUMD12345A"
                        value={deptForm.tan}
                        onChange={(e) =>
                          setDeptForm({
                            ...deptForm,
                            tan: sanitizeTan(e.target.value),
                          })
                        }
                        className={`w-full px-3 py-2 rounded-lg border text-sm font-mono uppercase ${
                          deptForm.tan && validateTan(deptForm.tan)
                            ? "border-rose-400 focus:outline-rose-500"
                            : "border-slate-200"
                        }`}
                      />
                      {deptForm.tan && validateTan(deptForm.tan) && (
                        <p className="text-[11px] text-rose-600 mt-1">
                          {validateTan(deptForm.tan)}
                        </p>
                      )}
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        {t("onboarding.nodalEmail")}
                      </label>
                      <input
                        type="email"
                        placeholder={t("onboarding.nodalEmail")}
                        value={deptForm.nodalOfficerEmail}
                        onChange={(e) =>
                          setDeptForm({
                            ...deptForm,
                            nodalOfficerEmail: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-[#b94700] hover:bg-[#8f3800] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                  >
                    {submitting && (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    )}
                    {t("common.submit")}
                  </button>
                </form>
              )}

              {/* Project Form */}
              <form
                onSubmit={handleCreateProject}
                className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4 shadow-xs"
              >
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <FolderKanban className="w-4 h-4 text-indigo-700" />
                  {t("onboarding.projectFormTitle")}
                </h2>
                <div className="grid sm:grid-cols-2 gap-3">
                  <select
                    required
                    value={projectForm.departmentId}
                    onChange={(e) =>
                      setProjectForm({
                        ...projectForm,
                        departmentId: e.target.value,
                      })
                    }
                    className="px-3 py-2 rounded-lg border border-slate-200 text-sm sm:col-span-2"
                  >
                    <option value="">{t("onboarding.selectDept")}</option>
                    {departmentOptions.items
                      .filter((d) => d.status === "APPROVED")
                      .map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.code} — {d.name}
                        </option>
                      ))}
                  </select>
                  <input
                    required
                    minLength={2}
                    maxLength={50}
                    placeholder={t("onboarding.projectCode")}
                    value={projectForm.code}
                    onChange={(e) =>
                      setProjectForm({
                        ...projectForm,
                        code: sanitizeCode(e.target.value, 50),
                      })
                    }
                    className="px-3 py-2 rounded-lg border border-slate-200 text-sm font-mono uppercase"
                  />
                  <input
                    required
                    type="text"
                    inputMode="decimal"
                    placeholder={t("onboarding.sanctionedBudget")}
                    value={projectForm.sanctionedBudget}
                    onChange={(e) =>
                      setProjectForm({
                        ...projectForm,
                        sanctionedBudget: sanitizeDecimal(e.target.value),
                      })
                    }
                    className="px-3 py-2 rounded-lg border border-slate-200 text-sm font-mono"
                  />
                  <input
                    required
                    placeholder={t("onboarding.projectName")}
                    value={projectForm.name}
                    onChange={(e) =>
                      setProjectForm({
                        ...projectForm,
                        name: e.target.value,
                      })
                    }
                    className="px-3 py-2 rounded-lg border border-slate-200 text-sm"
                  />
                  <input
                    placeholder={t("onboarding.projectNameMr")}
                    value={projectForm.nameMr}
                    onChange={(e) =>
                      setProjectForm({
                        ...projectForm,
                        nameMr: e.target.value,
                      })
                    }
                    className="px-3 py-2 rounded-lg border border-slate-200 text-sm"
                  />
                  {Object.entries({
                    ddoCode: "DDO code",
                    budgetHead: "Treasury budget head",
                    validUntil: "Project valid until",
                    ...(projectForm.isLegacy
                      ? { legacyAccount: "Legacy account ID" }
                      : {}),
                  }).map(([key, label]) => (
                    <label key={key} className="text-xs">
                      {label}
                      <input
                        required
                        type={key === "validUntil" ? "date" : "text"}
                        min={
                          key === "validUntil"
                            ? new Date(Date.now() + 86400000)
                                .toISOString()
                                .slice(0, 10)
                            : undefined
                        }
                        maxLength={key === "ddoCode" ? 80 : 120}
                        className="block mt-2 border border-slate-200 rounded-lg w-full p-2"
                        value={projectDetails[key] ?? ""}
                        onChange={(e) =>
                          setProjectDetails({
                            ...projectDetails,
                            [key]:
                              key === "ddoCode"
                                ? sanitizeCode(e.target.value, 80)
                                : e.target.value,
                          })
                        }
                      />
                    </label>
                  ))}
                  <label className="flex items-center gap-2 text-xs text-slate-700 sm:col-span-2">
                    <input
                      type="checkbox"
                      checked={projectForm.isLegacy}
                      onChange={(e) =>
                        setProjectForm({
                          ...projectForm,
                          isLegacy: e.target.checked,
                        })
                      }
                    />
                    {t("onboarding.legacyProject")}
                  </label>
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-[#190e09] hover:bg-[#492718] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                >
                  {submitting && (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  )}
                  {t("common.submit")}
                </button>
              </form>
            </div>
          )}

          {/* Registered Departments & Projects Tables */}
          <div className="grid lg:grid-cols-2 gap-6">
            <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs overflow-x-auto">
              <h3 className="text-sm font-bold text-slate-900 mb-3">
                {t("onboarding.departmentsList")}
              </h3>
              <table className="mobile-records w-full text-left text-xs">
                <thead className="text-slate-500 border-b border-slate-200 whitespace-nowrap">
                  <tr>
                    <th className="py-2 pr-3">{t("onboarding.deptCode")}</th>
                    <th className="py-2 pr-3">{t("onboarding.deptName")}</th>
                    <th className="py-2 pr-3">
                      {t("onboarding.allocatedBudget")}
                    </th>
                    <th className="py-2">{t("common.status")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {depts.loading && (
                    <tr>
                      <td colSpan={8}>
                        <RowsPlaceholder rows={2} />
                      </td>
                    </tr>
                  )}
                  {depts.loading ||
                  depts.failed ? null : filteredDepartments.length === 0 ? (
                    <tr>
                      <td
                        colSpan={4}
                        className="py-6 text-center text-slate-500"
                      >
                        {t("common.noRecords")}
                      </td>
                    </tr>
                  ) : (
                    filteredDepartments.map((d) => (
                      <tr key={d.id}>
                        <td
                          data-label={t("onboarding.deptCode")}
                          className="py-2.5 pr-3 font-mono font-semibold"
                        >
                          {d.code}
                        </td>
                        <td
                          data-label={t("onboarding.deptName")}
                          className="py-2.5 pr-3"
                        >
                          {d.name}
                        </td>
                        <td
                          data-label={t("onboarding.allocatedBudget")}
                          className="py-2.5 pr-3 font-mono"
                        >
                          {formatINR(d.allocatedBudget)}
                        </td>
                        <td data-label={t("common.status")} className="py-2.5">
                          <StatusBadge status={d.status} />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
              {depts.controls}
            </div>

            <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs overflow-x-auto">
              <h3 className="text-sm font-bold text-slate-900 mb-3">
                {t("onboarding.projectsList")}
              </h3>
              <table className="mobile-records w-full text-left text-xs">
                <thead className="text-slate-500 border-b border-slate-200 whitespace-nowrap">
                  <tr>
                    <th className="py-2 pr-3">{t("onboarding.projectCode")}</th>
                    <th className="py-2 pr-3">{t("onboarding.projectName")}</th>
                    <th className="py-2 pr-3">
                      {t("dashboard.budgetUtilization")}
                    </th>
                    <th className="py-2">{t("common.status")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {plans.loading && (
                    <tr>
                      <td colSpan={8}>
                        <RowsPlaceholder rows={2} />
                      </td>
                    </tr>
                  )}
                  {plans.loading ||
                  plans.failed ? null : filteredProjects.length === 0 ? (
                    <tr>
                      <td
                        colSpan={4}
                        className="py-6 text-center text-slate-500"
                      >
                        {t("common.noRecords")}
                      </td>
                    </tr>
                  ) : (
                    filteredProjects.map((p) => {
                      const sanctioned = Number(p.sanctionedBudget || 0);
                      const utilized = Number(p.utilizedBudget || 0);
                      const pct =
                        sanctioned > 0
                          ? Math.min(
                              100,
                              Math.round((utilized / sanctioned) * 100),
                            )
                          : 0;
                      return (
                        <tr key={p.id}>
                          <td
                            data-label={t("onboarding.projectCode")}
                            className="py-2.5 pr-3 font-mono font-semibold"
                          >
                            {p.code}
                          </td>
                          <td
                            data-label={t("onboarding.projectName")}
                            className="py-2.5 pr-3"
                          >
                            {p.name}
                          </td>
                          <td
                            data-label={t("dashboard.budgetUtilization")}
                            className="py-2.5 pr-3 min-w-[140px]"
                          >
                            <div className="flex justify-between font-mono text-[11px] mb-1">
                              <span>{formatINR(utilized)}</span>
                              <span className="text-slate-500">{pct}%</span>
                            </div>
                            <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-blue-600"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </td>
                          <td
                            data-label={t("common.status")}
                            className="py-2.5"
                          >
                            <StatusBadge status={p.status} />
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
              {plans.controls}
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: CSP Multi-Step Empanelment */}
      {activeTab === "csps" && (
        <div className="space-y-6">
          {isCspOrAdmin && (
            <div className="rounded-2xl bg-white border border-slate-200 p-6 shadow-xs space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-sm font-bold text-slate-900">
                  {t("onboarding.cspFormTitle")}
                </h2>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  {[1, 2, 3].map((step) => (
                    <span
                      key={step}
                      className={`px-2.5 py-1 rounded-full font-semibold ${
                        cspStep === step
                          ? "bg-blue-700 text-white"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {t(`onboarding.cspStep${step}`)}
                    </span>
                  ))}
                </div>
              </div>

              {cspStep === 1 && (
                <div className="grid sm:grid-cols-2 gap-4">
                  <input
                    minLength={2}
                    maxLength={50}
                    placeholder={t("onboarding.cspCode")}
                    value={cspForm.code}
                    onChange={(e) =>
                      setCspForm({
                        ...cspForm,
                        code: sanitizeCode(e.target.value, 50),
                      })
                    }
                    className="px-3 py-2 rounded-lg border border-slate-200 text-sm font-mono uppercase"
                  />
                  <input
                    required
                    placeholder={t("onboarding.cspName")}
                    value={cspForm.name}
                    onChange={(e) =>
                      setCspForm({ ...cspForm, name: e.target.value })
                    }
                    className="px-3 py-2 rounded-lg border border-slate-200 text-sm"
                  />
                  <input
                    required
                    placeholder={t("onboarding.meityNo")}
                    value={cspForm.meityEmpanelmentNo}
                    onChange={(e) =>
                      setCspForm({
                        ...cspForm,
                        meityEmpanelmentNo: e.target.value,
                      })
                    }
                    className="px-3 py-2 rounded-lg border border-slate-200 text-sm"
                  />
                  <input
                    required
                    type="email"
                    placeholder={t("onboarding.contactEmail")}
                    value={cspForm.contactEmail}
                    onChange={(e) =>
                      setCspForm({
                        ...cspForm,
                        contactEmail: e.target.value,
                      })
                    }
                    className="px-3 py-2 rounded-lg border border-slate-200 text-sm"
                  />
                </div>
              )}

              {cspStep === 2 && (
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-semibold text-slate-600">
                        {t("onboarding.gstin")}
                      </label>
                      <span className="text-[10px] font-mono text-slate-400">
                        {cspForm.gstin.length}/15
                      </span>
                    </div>
                    <input
                      maxLength={15}
                      placeholder="27ABCDE1234F1Z5"
                      value={cspForm.gstin}
                      onChange={(e) =>
                        setCspForm({
                          ...cspForm,
                          gstin: sanitizeGstin(e.target.value),
                        })
                      }
                      className={`w-full px-3 py-2 rounded-lg border text-sm font-mono uppercase ${
                        cspForm.gstin && validateGstin(cspForm.gstin)
                          ? "border-rose-400 focus:outline-rose-500"
                          : "border-slate-200"
                      }`}
                    />
                    {cspForm.gstin && validateGstin(cspForm.gstin) && (
                      <p className="text-[11px] text-rose-600 mt-1">
                        {validateGstin(cspForm.gstin)}
                      </p>
                    )}
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-semibold text-slate-600">
                        {t("onboarding.pan")}
                      </label>
                      <span className="text-[10px] font-mono text-slate-400">
                        {cspForm.pan.length}/10
                      </span>
                    </div>
                    <input
                      maxLength={10}
                      placeholder="ABCDE1234F"
                      value={cspForm.pan}
                      onChange={(e) =>
                        setCspForm({
                          ...cspForm,
                          pan: sanitizePan(e.target.value),
                        })
                      }
                      className={`w-full px-3 py-2 rounded-lg border text-sm font-mono uppercase ${
                        cspForm.pan && validatePan(cspForm.pan)
                          ? "border-rose-400 focus:outline-rose-500"
                          : "border-slate-200"
                      }`}
                    />
                    {cspForm.pan && validatePan(cspForm.pan) && (
                      <p className="text-[11px] text-rose-600 mt-1">
                        {validatePan(cspForm.pan)}
                      </p>
                    )}
                  </div>
                  <div className="p-3 rounded-xl border border-dashed border-slate-300 space-y-2">
                    <div className="text-xs font-semibold text-slate-700">
                      {t("onboarding.meityCert")}
                    </div>
                    <input
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleFileUpload(f, "meityCertUrl");
                      }}
                      className="text-xs"
                    />
                    {uploadingField === "meityCertUrl" && (
                      <div className="inline-flex items-center gap-1.5 text-xs text-blue-700">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        {t("common.uploading")}
                      </div>
                    )}
                    {cspForm.meityCertUrl && (
                      <div className="text-xs text-emerald-700 truncate">
                        ✓ {cspForm.meityCertUrl}
                      </div>
                    )}
                  </div>
                  <div className="p-3 rounded-xl border border-dashed border-slate-300 space-y-2">
                    <div className="text-xs font-semibold text-slate-700">
                      {t("onboarding.kycDoc")}
                    </div>
                    <input
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleFileUpload(f, "kycDocUrl");
                      }}
                      className="text-xs"
                    />
                    {uploadingField === "kycDocUrl" && (
                      <div className="inline-flex items-center gap-1.5 text-xs text-blue-700">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        {t("common.uploading")}
                      </div>
                    )}
                    {cspForm.kycDocUrl && (
                      <div className="text-xs text-emerald-700 truncate">
                        ✓ {cspForm.kycDocUrl}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {cspStep === 2 && (
                <div className="grid sm:grid-cols-2 gap-3">
                  <p className="sm:col-span-2 text-sm">
                    Use access-controlled HTTPS links for supporting documents.
                    Do not publish bank details.
                  </p>
                  {Object.entries({
                    platform: "Underlying platform / OEM",
                    agreementExpiry: "Agreement expiry",
                    agreement: "Agreement & SLA",
                    bankEvidence: "Bank mandate",
                    securityCertificate: "Security certificate",
                    residencyDeclaration: "Data residency declaration",
                  }).map(([key, label]) => (
                    <label key={key} className="text-xs">
                      {label}
                      {key === "platform" || key === "agreementExpiry" ? (
                        <input
                          className="w-full border rounded-lg p-2"
                          type={key === "platform" ? "text" : "date"}
                          min={
                            key === "agreementExpiry"
                              ? new Date(Date.now() + 86400000)
                                  .toISOString()
                                  .slice(0, 10)
                              : undefined
                          }
                          maxLength={key === "platform" ? 100 : undefined}
                          value={evidence[key] ?? ""}
                          onChange={(e) =>
                            setEvidence({ ...evidence, [key]: e.target.value })
                          }
                        />
                      ) : (
                        <>
                          <input
                            className="block max-w-full"
                            type="file"
                            accept=".pdf,.jpg,.jpeg,.png"
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              setEvidence((prev) => ({ ...prev, [key]: "" }));
                              try {
                                const url = await uploadEvidence(file);
                                setEvidence((prev) => ({
                                  ...prev,
                                  [key]: url,
                                }));
                              } catch (err) {
                                setFeedback({
                                  type: "error",
                                  text: String(err),
                                });
                              }
                            }}
                          />
                          {evidence[key] && "✓"}
                        </>
                      )}
                    </label>
                  ))}
                </div>
              )}
              {cspStep === 3 && (
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-xs space-y-1.5">
                  <div>
                    <strong>{t("onboarding.cspName")}:</strong> {cspForm.name}
                  </div>
                  <div>
                    <strong>{t("onboarding.meityNo")}:</strong>{" "}
                    {cspForm.meityEmpanelmentNo}
                  </div>
                  <div>
                    <strong>
                      {t("onboarding.gstin")} / {t("onboarding.pan")}:
                    </strong>{" "}
                    {cspForm.gstin || "—"} / {cspForm.pan || "—"}
                  </div>
                  <div>
                    <strong>{t("onboarding.contactEmail")}:</strong>{" "}
                    {cspForm.contactEmail}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  disabled={cspStep === 1}
                  onClick={() =>
                    setCspStep((s) => (s > 1 ? ((s - 1) as 1 | 2) : s))
                  }
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold disabled:opacity-40 cursor-pointer"
                >
                  {t("common.back")}
                </button>
                {cspStep < 3 ? (
                  <button
                    type="button"
                    onClick={handleCspNext}
                    className="px-4 py-2 rounded-full bg-[#190e09] hover:bg-[#492718] text-white text-xs font-semibold cursor-pointer"
                  >
                    {t("common.next")}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleCspSubmit}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                  >
                    {submitting && (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    )}
                    {t("common.submit")}
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Empaneled CSPs Table */}
          <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs overflow-x-auto">
            <h3 className="text-sm font-bold text-slate-900 mb-3">
              {t("onboarding.cspsList")}
            </h3>
            <table className="mobile-records w-full text-left text-xs">
              <thead className="text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-2 pr-3">{t("onboarding.cspCode")}</th>
                  <th className="py-2 pr-3">{t("onboarding.cspName")}</th>
                  <th className="py-2 pr-3">{t("onboarding.meityNo")}</th>
                  <th className="py-2 pr-3">{t("onboarding.contactEmail")}</th>
                  <th className="py-2">{t("common.status")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {csps.loading && (
                  <tr>
                    <td colSpan={8}>
                      <RowsPlaceholder rows={2} />
                    </td>
                  </tr>
                )}
                {csps.loading ||
                csps.failed ? null : filteredProviders.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-slate-500">
                      {t("common.noRecords")}
                    </td>
                  </tr>
                ) : (
                  filteredProviders.map((c) => (
                    <tr key={c.id}>
                      <td
                        data-label={t("onboarding.cspCode")}
                        className="py-2.5 pr-3 font-mono font-semibold"
                      >
                        {c.code}
                      </td>
                      <td
                        data-label={t("onboarding.cspName")}
                        className="py-2.5 pr-3"
                      >
                        {c.name}
                      </td>
                      <td
                        data-label={t("onboarding.meityNo")}
                        className="py-2.5 pr-3 font-mono"
                      >
                        {c.meityEmpanelmentNo}
                      </td>
                      <td
                        data-label={t("onboarding.contactEmail")}
                        className="py-2.5 pr-3"
                      >
                        {c.contactEmail}
                      </td>
                      <td data-label={t("common.status")} className="py-2.5">
                        <StatusBadge status={c.status} />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
            {csps.controls}
          </div>
        </div>
      )}

      {/* Tab 3: Rate Cards */}
      {activeTab === "ratecards" && (
        <div className="space-y-6">
          <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-bold text-slate-900">
                {t("onboarding.rateCardUploadTitle")}
              </h2>
              <select
                value={selectedProviderId}
                onChange={(e) => setSelectedProviderId(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium"
              >
                <option value="">{t("onboarding.selectCsp")}</option>
                {providerOptions.items.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} — {c.name}
                  </option>
                ))}
              </select>
            </div>

            {isCspOrAdmin && selectedProviderId && (
              <form
                onSubmit={handleRateCardUpload}
                className="space-y-3 border-t border-slate-100 pt-4"
              >
                <p className="text-xs text-slate-500">
                  {t("onboarding.csvHelp")}
                </p>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold cursor-pointer hover:bg-slate-100">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{csvFile ? csvFile.name : "CSV / TXT"}</span>
                    <input
                      type="file"
                      accept=".csv,.txt"
                      onChange={(e) => setCsvFile(e.target.files?.[0] || null)}
                      className="hidden"
                    />
                  </label>
                </div>
                <textarea
                  rows={3}
                  placeholder="skuCode,serviceCategory,serviceName,unit,unitRate,gstPercent"
                  value={csvText}
                  onChange={(e) => setCsvText(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs font-mono"
                />
                <button
                  type="submit"
                  disabled={submitting || (!csvFile && !csvText.trim())}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-[#b94700] hover:bg-[#8f3800] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {submitting && (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  )}
                  {t("common.submit")}
                </button>
              </form>
            )}

            <div className="overflow-x-auto pt-2">
              <table className="mobile-records w-full text-left text-xs">
                <thead className="text-slate-500 border-b border-slate-200 whitespace-nowrap">
                  <tr>
                    <th className="py-2 pr-3">{t("onboarding.skuCode")}</th>
                    <th className="py-2 pr-3">{t("onboarding.category")}</th>
                    <th className="py-2 pr-3">{t("onboarding.serviceName")}</th>
                    <th className="py-2 pr-3">{t("onboarding.unit")}</th>
                    <th className="py-2 pr-3">{t("onboarding.unitRate")}</th>
                    <th className="py-2 pr-3">{t("onboarding.gstPercent")}</th>
                    <th className="py-2 pr-3">{t("common.status")}</th>
                    {isAdmin && <th className="py-2">{t("common.actions")}</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rates.loading && (
                    <tr>
                      <td colSpan={8}>
                        <RowsPlaceholder rows={2} />
                      </td>
                    </tr>
                  )}
                  {rateCards.map((item) => (
                    <tr key={item.id}>
                      <td
                        data-label={t("onboarding.skuCode")}
                        className="py-2.5 pr-3 font-mono font-semibold"
                      >
                        {item.skuCode}
                        {(isAdmin ||
                          user.role === "AUDITOR" ||
                          user.role === "CSP_PROVIDER") &&
                          !user.id.startsWith("demo-") && (
                            <details
                              onToggle={async (e) => {
                                if (!e.currentTarget.open) return;
                                try {
                                  const r = await apiFetch(
                                    "/api/providers/" +
                                      item.cloudProviderId +
                                      "/history?sku=" +
                                      encodeURIComponent(item.skuCode),
                                  );
                                  if (!r.ok) throw Error();
                                  const { data } = await r.json();
                                  setHistory((old) => ({
                                    ...old,
                                    [item.id]: data.rows,
                                  }));
                                } catch {
                                  setFeedback({
                                    type: "error",
                                    text: "Unable to load history",
                                  });
                                }
                              }}
                            >
                              <summary>History</summary>
                              {history[item.id]?.length === 0
                                ? "No changes"
                                : history[item.id]?.map((x, i) => (
                                    <p key={i}>
                                      {x.savedAt.slice(0, 10)} · ₹{x.rate} ·{" "}
                                      {x.approved === "true"
                                        ? "Approved"
                                        : "Pending"}
                                    </p>
                                  ))}
                            </details>
                          )}
                      </td>
                      <td
                        data-label={t("onboarding.category")}
                        className="py-2.5 pr-3"
                      >
                        {item.serviceCategory}
                      </td>
                      <td
                        data-label={t("onboarding.serviceName")}
                        className="py-2.5 pr-3"
                      >
                        {item.serviceName}
                      </td>
                      <td
                        data-label={t("onboarding.unit")}
                        className="py-2.5 pr-3"
                      >
                        {item.unit}
                      </td>
                      <td
                        data-label={t("onboarding.unitRate")}
                        className="py-2.5 pr-3 font-mono"
                      >
                        {formatINR(item.unitRate)}
                      </td>
                      <td
                        data-label={t("onboarding.gstPercent")}
                        className="py-2.5 pr-3"
                      >
                        {item.gstPercent}%
                      </td>
                      <td
                        data-label={t("common.status")}
                        className="py-2.5 pr-3"
                      >
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                            item.isApproved
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-amber-50 text-amber-700"
                          }`}
                        >
                          {item.isApproved
                            ? t("onboarding.approved")
                            : t("onboarding.pendingApproval")}
                        </span>
                      </td>
                      {isAdmin && (
                        <td data-label={t("common.actions")} className="py-2.5">
                          <button
                            type="button"
                            disabled={busyId === item.id}
                            onClick={() => handleToggleRateCardApprove(item)}
                            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#190e09] hover:bg-[#492718] disabled:opacity-60 text-white text-[11px] font-semibold cursor-pointer"
                          >
                            {busyId === item.id && (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            )}
                            {t("onboarding.approveSku")}
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
              {rates.controls}
            </div>
          </div>
        </div>
      )}

      {/* Tab 4: MahaIT Admin Verification Queue */}
      {activeTab === "verification" && isAdmin && (
        <div className="space-y-6">
          {[
            {
              title: t("onboarding.departmentsList"),
              type: "departments" as const,
              list: depts,
              items: depts.items.map((d) => ({
                details: d,
                id: d.id,
                code: d.code,
                name: d.name,
                status: d.status,
              })),
            },
            {
              title: t("onboarding.projectsList"),
              type: "projects" as const,
              list: plans,
              items: plans.items.map((p) => ({
                details: p,
                id: p.id,
                code: p.code,
                name: p.name,
                status: p.status,
              })),
            },
            {
              title: t("onboarding.cspsList"),
              type: "providers" as const,
              list: csps,
              items: csps.items.map((c) => ({
                details: c,
                id: c.id,
                code: c.code,
                name: c.name,
                status: c.status,
              })),
            },
          ].map((group) => (
            <div
              key={group.type}
              className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs overflow-x-auto"
            >
              <h3 className="text-sm font-bold text-slate-900 mb-3">
                {group.title}
              </h3>
              <table className="mobile-records w-full text-left text-xs">
                <thead className="text-slate-500 border-b border-slate-200 whitespace-nowrap">
                  <tr>
                    <th className="py-2 pr-3">Code</th>
                    <th className="py-2 pr-3">Name</th>
                    <th className="py-2 pr-3">{t("common.status")}</th>
                    <th className="py-2">{t("common.actions")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {group.list.loading && (
                    <tr>
                      <td colSpan={8}>
                        <RowsPlaceholder rows={2} />
                      </td>
                    </tr>
                  )}
                  {group.items.map((item) => (
                    <tr key={item.id}>
                      <td
                        data-label="Code"
                        className="py-2.5 pr-3 font-mono font-semibold"
                      >
                        {item.code}
                      </td>
                      <td data-label="Name" className="py-2.5 pr-3">
                        {item.name}
                        <details>
                          <summary>Evidence</summary>
                          {Object.entries(item.details)
                            .filter(
                              ([key]) =>
                                !["id", "status", "code", "name"].includes(key),
                            )
                            .map(([key, value]) => (
                              <p className="whitespace-normal" key={key}>
                                {key} ·{" "}
                                {String(value).startsWith("/api/upload/") ? (
                                  <a
                                    className="underline"
                                    href={apiUrl(String(value))}
                                    target="_blank"
                                    rel="noreferrer"
                                  >
                                    Open
                                  </a>
                                ) : (
                                  String(value ?? "—")
                                )}
                              </p>
                            ))}
                        </details>
                      </td>
                      <td
                        data-label={t("common.status")}
                        className="py-2.5 pr-3"
                      >
                        <StatusBadge status={item.status} />
                      </td>
                      <td
                        data-label={t("common.actions")}
                        className="py-2.5 flex items-center gap-2"
                      >
                        <button
                          type="button"
                          disabled={busyId === `${item.id}-APPROVED`}
                          onClick={() =>
                            handleVerifyEntity(
                              group.type,
                              item.id,
                              "APPROVED",
                              item.details.updatedAt,
                            )
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 disabled:opacity-60 text-white font-semibold cursor-pointer"
                        >
                          {busyId === `${item.id}-APPROVED` ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          )}
                          {t("common.approve")}
                        </button>
                        <button
                          type="button"
                          disabled={busyId === `${item.id}-REJECTED`}
                          onClick={() =>
                            handleVerifyEntity(
                              group.type,
                              item.id,
                              "REJECTED",
                              item.details.updatedAt,
                            )
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 disabled:opacity-60 text-white font-semibold cursor-pointer"
                        >
                          {busyId === `${item.id}-REJECTED` ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <XCircle className="w-3.5 h-3.5" />
                          )}
                          {t("common.reject")}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {group.list.controls}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function OnboardingPage() {
  return (
    <Suspense fallback={<RowsPlaceholder />}>
      <OnboardingContent />
    </Suspense>
  );
}
