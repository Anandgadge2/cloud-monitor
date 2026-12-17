"use client";

import React, { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import {
  Building2,
  CheckCircle2,
  Cloud,
  FileSpreadsheet,
  FolderKanban,
  Loader2,
  ShieldCheck,
  Upload,
  XCircle,
} from "lucide-react";
import { useDashboardUser } from "@/components/dashboard/DashboardShell";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { formatINR } from "@/lib/utils";
import { apiFetch } from "@/lib/api";
import type {
  CloudProviderRecord,
  DepartmentRecord,
  OnboardingStatus,
  ProjectRecord,
  RateCardItemRecord,
} from "@/types/portal";

type TabKey = "departments" | "csps" | "ratecards" | "verification";

export default function OnboardingPage() {
  const t = useTranslations();
  const { user } = useDashboardUser();

  const isAdmin = user.role === "MAHAIT_ADMIN";
  const isNodalOrAdmin =
    user.role === "DEPT_NODAL_OFFICER" || user.role === "MAHAIT_ADMIN";
  const isCspOrAdmin =
    user.role === "CSP_PROVIDER" || user.role === "MAHAIT_ADMIN";

  const [activeTab, setActiveTab] = useState<TabKey>(
    user.role === "CSP_PROVIDER" ? "csps" : "departments"
  );
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [departments, setDepartments] = useState<DepartmentRecord[]>([]);
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [providers, setProviders] = useState<CloudProviderRecord[]>([]);
  const [selectedProviderId, setSelectedProviderId] = useState<string>("");
  const [rateCards, setRateCards] = useState<RateCardItemRecord[]>([]);

  // Department form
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

  // Project form
  const [projectForm, setProjectForm] = useState({
    departmentId: user.departmentId || "",
    code: "",
    name: "",
    nameMr: "",
    sanctionedBudget: "",
    isLegacy: false,
    description: "",
  });

  // CSP Multi-step form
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

  // Rate card upload
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [csvText, setCsvText] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [dRes, pRes, cRes] = await Promise.all([
        apiFetch("/api/departments").catch(() => null),
        apiFetch("/api/projects").catch(() => null),
        apiFetch("/api/providers").catch(() => null),
      ]);
      const dList: DepartmentRecord[] =
        dRes && dRes.ok ? (await dRes.json()).data?.departments ?? [] : [];
      const pList: ProjectRecord[] =
        pRes && pRes.ok ? (await pRes.json()).data?.projects ?? [] : [];
      const cList: CloudProviderRecord[] =
        cRes && cRes.ok ? (await cRes.json()).data?.providers ?? [] : [];

      setDepartments(dList);
      setProjects(pList);
      setProviders(cList);

      if (!projectForm.departmentId && dList.length > 0) {
        setProjectForm((prev) => ({ ...prev, departmentId: dList[0].id }));
      }
      const defaultCsp = user.cloudProviderId || cList[0]?.id || "";
      if (!selectedProviderId && defaultCsp) {
        setSelectedProviderId(defaultCsp);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!selectedProviderId) {
      setRateCards([]);
      return;
    }
    apiFetch(`/api/providers/${selectedProviderId}/rate-cards`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (j?.success) setRateCards(j.data?.rateCards ?? []);
      })
      .catch(() => setRateCards([]));
  }, [selectedProviderId]);

  const handleFileUpload = async (
    file: File,
    field: "meityCertUrl" | "kycDocUrl"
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
        setFeedback({ type: "error", text: json.error || "Failed to create department" });
        return;
      }
      setFeedback({ type: "success", text: "Department registered successfully" });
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
      await loadData();
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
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
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setFeedback({ type: "error", text: json.error || "Failed to create project" });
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
      await loadData();
    } finally {
      setSubmitting(false);
    }
  };

  const handleCspSubmit = async () => {
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await apiFetch("/api/providers/onboard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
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
        setFeedback({ type: "error", text: json.error || "CSP onboarding failed" });
        return;
      }
      setFeedback({ type: "success", text: "CSP onboarding submitted for verification" });
      setCspStep(1);
      await loadData();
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
        res = await apiFetch(`/api/providers/${selectedProviderId}/rate-cards`, {
          method: "POST",
          body: fd,
        });
      } else {
        const trimmed = csvText.trim();
        if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
          const parsedJson = JSON.parse(trimmed);
          const items = Array.isArray(parsedJson) ? parsedJson : parsedJson.items;
          res = await apiFetch(`/api/providers/${selectedProviderId}/rate-cards`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ items }),
          });
        } else {
          const fd = new FormData();
          fd.append("csv", trimmed);
          res = await apiFetch(`/api/providers/${selectedProviderId}/rate-cards`, {
            method: "POST",
            body: fd,
          });
        }
      }
      const json = await res.json();
      if (!res.ok || !json.success) {
        setFeedback({ type: "error", text: json.error || "Rate card upload failed" });
        return;
      }
      setFeedback({ type: "success", text: "Rate card items uploaded successfully" });
      setCsvFile(null);
      setCsvText("");
      const rcRes = await apiFetch(`/api/providers/${selectedProviderId}/rate-cards`);
      if (rcRes.ok) {
        const rcJson = await rcRes.json();
        setRateCards(rcJson.data?.rateCards ?? []);
      }
    } catch {
      setFeedback({ type: "error", text: "Invalid CSV/JSON format" });
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleRateCardApprove = async (item: RateCardItemRecord) => {
    const res = await apiFetch(
      `/api/providers/${item.cloudProviderId}/rate-cards/${item.id}/verify`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isApproved: !item.isApproved }),
      }
    );
    if (res.ok) {
      setRateCards((prev) =>
        prev.map((r) => (r.id === item.id ? { ...r, isApproved: !item.isApproved } : r))
      );
    }
  };

  const handleVerifyEntity = async (
    type: "departments" | "projects" | "providers",
    id: string,
    status: OnboardingStatus
  ) => {
    setFeedback(null);
    const res = await apiFetch(`/api/${type}/${id}/verify`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      setFeedback({ type: "error", text: json.error || "Verification failed" });
      return;
    }
    setFeedback({ type: "success", text: `Updated status to ${status}` });
    await loadData();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
          {t("onboarding.title")}
        </h1>
        <p className="text-sm text-slate-500 mt-1">{t("onboarding.subtitle")}</p>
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
          { key: "departments" as TabKey, label: t("onboarding.tabDepartments"), icon: Building2 },
          { key: "csps" as TabKey, label: t("onboarding.tabCsps"), icon: Cloud },
          { key: "ratecards" as TabKey, label: t("onboarding.tabRateCards"), icon: FileSpreadsheet },
          ...(isAdmin
            ? [{ key: "verification" as TabKey, label: t("onboarding.tabVerification"), icon: ShieldCheck }]
            : []),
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
          {/* Tab 1: Departments & Projects */}
          {activeTab === "departments" && (
            <div className="space-y-6">
              {isNodalOrAdmin && (
                <div className="grid lg:grid-cols-2 gap-6">
                  {/* Department Form */}
                  <form
                    onSubmit={handleCreateDept}
                    className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4 shadow-sm"
                  >
                    <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <Building2 className="w-4 h-4 text-sky-600" />
                      {t("onboarding.deptFormTitle")}
                    </h2>
                    <div className="grid sm:grid-cols-2 gap-3">
                      <input
                        required
                        placeholder={t("onboarding.deptCode")}
                        value={deptForm.code}
                        onChange={(e) => setDeptForm({ ...deptForm, code: e.target.value })}
                        className="px-3 py-2 rounded-lg border border-slate-200 text-sm"
                      />
                      <input
                        required
                        placeholder={t("onboarding.deptName")}
                        value={deptForm.name}
                        onChange={(e) => setDeptForm({ ...deptForm, name: e.target.value })}
                        className="px-3 py-2 rounded-lg border border-slate-200 text-sm"
                      />
                      <input
                        placeholder={t("onboarding.deptNameMr")}
                        value={deptForm.nameMr}
                        onChange={(e) => setDeptForm({ ...deptForm, nameMr: e.target.value })}
                        className="px-3 py-2 rounded-lg border border-slate-200 text-sm"
                      />
                      <input
                        placeholder={t("onboarding.allocatedBudget")}
                        value={deptForm.allocatedBudget}
                        onChange={(e) =>
                          setDeptForm({ ...deptForm, allocatedBudget: e.target.value })
                        }
                        className="px-3 py-2 rounded-lg border border-slate-200 text-sm"
                      />
                      <input
                        placeholder={t("onboarding.gstin")}
                        value={deptForm.gstin}
                        onChange={(e) => setDeptForm({ ...deptForm, gstin: e.target.value })}
                        className="px-3 py-2 rounded-lg border border-slate-200 text-sm"
                      />
                      <input
                        placeholder={t("onboarding.tan")}
                        value={deptForm.tan}
                        onChange={(e) => setDeptForm({ ...deptForm, tan: e.target.value })}
                        className="px-3 py-2 rounded-lg border border-slate-200 text-sm"
                      />
                      <input
                        type="email"
                        placeholder={t("onboarding.nodalEmail")}
                        value={deptForm.nodalOfficerEmail}
                        onChange={(e) =>
                          setDeptForm({ ...deptForm, nodalOfficerEmail: e.target.value })
                        }
                        className="px-3 py-2 rounded-lg border border-slate-200 text-sm sm:col-span-2"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold cursor-pointer"
                    >
                      {t("common.submit")}
                    </button>
                  </form>

                  {/* Project Form */}
                  <form
                    onSubmit={handleCreateProject}
                    className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4 shadow-sm"
                  >
                    <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <FolderKanban className="w-4 h-4 text-indigo-600" />
                      {t("onboarding.projectFormTitle")}
                    </h2>
                    <div className="grid sm:grid-cols-2 gap-3">
                      <select
                        required
                        value={projectForm.departmentId}
                        onChange={(e) =>
                          setProjectForm({ ...projectForm, departmentId: e.target.value })
                        }
                        className="px-3 py-2 rounded-lg border border-slate-200 text-sm sm:col-span-2"
                      >
                        <option value="">{t("onboarding.selectDept")}</option>
                        {departments.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.code} — {d.name}
                          </option>
                        ))}
                      </select>
                      <input
                        required
                        placeholder={t("onboarding.projectCode")}
                        value={projectForm.code}
                        onChange={(e) => setProjectForm({ ...projectForm, code: e.target.value })}
                        className="px-3 py-2 rounded-lg border border-slate-200 text-sm"
                      />
                      <input
                        required
                        placeholder={t("onboarding.sanctionedBudget")}
                        value={projectForm.sanctionedBudget}
                        onChange={(e) =>
                          setProjectForm({ ...projectForm, sanctionedBudget: e.target.value })
                        }
                        className="px-3 py-2 rounded-lg border border-slate-200 text-sm"
                      />
                      <input
                        required
                        placeholder={t("onboarding.projectName")}
                        value={projectForm.name}
                        onChange={(e) => setProjectForm({ ...projectForm, name: e.target.value })}
                        className="px-3 py-2 rounded-lg border border-slate-200 text-sm"
                      />
                      <input
                        placeholder={t("onboarding.projectNameMr")}
                        value={projectForm.nameMr}
                        onChange={(e) =>
                          setProjectForm({ ...projectForm, nameMr: e.target.value })
                        }
                        className="px-3 py-2 rounded-lg border border-slate-200 text-sm"
                      />
                      <label className="flex items-center gap-2 text-xs text-slate-700 sm:col-span-2">
                        <input
                          type="checkbox"
                          checked={projectForm.isLegacy}
                          onChange={(e) =>
                            setProjectForm({ ...projectForm, isLegacy: e.target.checked })
                          }
                        />
                        {t("onboarding.legacyProject")}
                      </label>
                    </div>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold cursor-pointer"
                    >
                      {t("common.submit")}
                    </button>
                  </form>
                </div>
              )}

              {/* Registered Departments & Projects Tables */}
              <div className="grid lg:grid-cols-2 gap-6">
                <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-sm overflow-x-auto">
                  <h3 className="text-sm font-bold text-slate-900 mb-3">
                    {t("onboarding.departmentsList")}
                  </h3>
                  <table className="w-full text-left text-xs">
                    <thead className="text-slate-500 border-b border-slate-200">
                      <tr>
                        <th className="py-2 pr-3">{t("onboarding.deptCode")}</th>
                        <th className="py-2 pr-3">{t("onboarding.deptName")}</th>
                        <th className="py-2 pr-3">{t("onboarding.allocatedBudget")}</th>
                        <th className="py-2">{t("common.status")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {departments.map((d) => (
                        <tr key={d.id}>
                          <td className="py-2.5 pr-3 font-mono font-semibold">{d.code}</td>
                          <td className="py-2.5 pr-3">{d.name}</td>
                          <td className="py-2.5 pr-3 font-mono">{formatINR(d.allocatedBudget)}</td>
                          <td className="py-2.5">
                            <StatusBadge status={d.status} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-sm overflow-x-auto">
                  <h3 className="text-sm font-bold text-slate-900 mb-3">
                    {t("onboarding.projectsList")}
                  </h3>
                  <table className="w-full text-left text-xs">
                    <thead className="text-slate-500 border-b border-slate-200">
                      <tr>
                        <th className="py-2 pr-3">{t("onboarding.projectCode")}</th>
                        <th className="py-2 pr-3">{t("onboarding.projectName")}</th>
                        <th className="py-2 pr-3">{t("onboarding.sanctionedBudget")}</th>
                        <th className="py-2">{t("common.status")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {projects.map((p) => (
                        <tr key={p.id}>
                          <td className="py-2.5 pr-3 font-mono font-semibold">{p.code}</td>
                          <td className="py-2.5 pr-3">{p.name}</td>
                          <td className="py-2.5 pr-3 font-mono">{formatINR(p.sanctionedBudget)}</td>
                          <td className="py-2.5">
                            <StatusBadge status={p.status} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* Tab 2: CSP Multi-Step Empanelment */}
          {activeTab === "csps" && (
            <div className="space-y-6">
              {isCspOrAdmin && (
                <div className="rounded-2xl bg-white border border-slate-200 p-6 shadow-sm space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="text-sm font-bold text-slate-900">
                      {t("onboarding.cspFormTitle")}
                    </h2>
                    <div className="flex items-center gap-2 text-xs">
                      {[1, 2, 3].map((step) => (
                        <span
                          key={step}
                          className={`px-2.5 py-1 rounded-full font-semibold ${
                            cspStep === step
                              ? "bg-sky-600 text-white"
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
                        placeholder={t("onboarding.cspCode")}
                        value={cspForm.code}
                        onChange={(e) => setCspForm({ ...cspForm, code: e.target.value })}
                        className="px-3 py-2 rounded-lg border border-slate-200 text-sm"
                      />
                      <input
                        required
                        placeholder={t("onboarding.cspName")}
                        value={cspForm.name}
                        onChange={(e) => setCspForm({ ...cspForm, name: e.target.value })}
                        className="px-3 py-2 rounded-lg border border-slate-200 text-sm"
                      />
                      <input
                        required
                        placeholder={t("onboarding.meityNo")}
                        value={cspForm.meityEmpanelmentNo}
                        onChange={(e) =>
                          setCspForm({ ...cspForm, meityEmpanelmentNo: e.target.value })
                        }
                        className="px-3 py-2 rounded-lg border border-slate-200 text-sm"
                      />
                      <input
                        required
                        type="email"
                        placeholder={t("onboarding.contactEmail")}
                        value={cspForm.contactEmail}
                        onChange={(e) =>
                          setCspForm({ ...cspForm, contactEmail: e.target.value })
                        }
                        className="px-3 py-2 rounded-lg border border-slate-200 text-sm"
                      />
                    </div>
                  )}

                  {cspStep === 2 && (
                    <div className="grid sm:grid-cols-2 gap-4">
                      <input
                        placeholder={t("onboarding.gstin")}
                        value={cspForm.gstin}
                        onChange={(e) => setCspForm({ ...cspForm, gstin: e.target.value })}
                        className="px-3 py-2 rounded-lg border border-slate-200 text-sm"
                      />
                      <input
                        placeholder={t("onboarding.pan")}
                        value={cspForm.pan}
                        onChange={(e) => setCspForm({ ...cspForm, pan: e.target.value })}
                        className="px-3 py-2 rounded-lg border border-slate-200 text-sm"
                      />
                      <div className="p-3 rounded-xl border border-dashed border-slate-300 space-y-2">
                        <div className="text-xs font-semibold text-slate-700">
                          {t("onboarding.meityCert")}
                        </div>
                        <input
                          type="file"
                          accept=".pdf,image/*"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) handleFileUpload(f, "meityCertUrl");
                          }}
                          className="text-xs"
                        />
                        {uploadingField === "meityCertUrl" && (
                          <div className="text-xs text-sky-600">{t("common.uploading")}</div>
                        )}
                        {cspForm.meityCertUrl && (
                          <div className="text-xs text-emerald-600 truncate">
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
                          accept=".pdf,image/*"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) handleFileUpload(f, "kycDocUrl");
                          }}
                          className="text-xs"
                        />
                        {uploadingField === "kycDocUrl" && (
                          <div className="text-xs text-sky-600">{t("common.uploading")}</div>
                        )}
                        {cspForm.kycDocUrl && (
                          <div className="text-xs text-emerald-600 truncate">
                            ✓ {cspForm.kycDocUrl}
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {cspStep === 3 && (
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-xs space-y-1.5">
                      <div>
                        <strong>{t("onboarding.cspName")}:</strong> {cspForm.name}
                      </div>
                      <div>
                        <strong>{t("onboarding.meityNo")}:</strong> {cspForm.meityEmpanelmentNo}
                      </div>
                      <div>
                        <strong>{t("onboarding.gstin")} / {t("onboarding.pan")}:</strong>{" "}
                        {cspForm.gstin || "—"} / {cspForm.pan || "—"}
                      </div>
                      <div>
                        <strong>{t("onboarding.contactEmail")}:</strong> {cspForm.contactEmail}
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-2">
                    <button
                      type="button"
                      disabled={cspStep === 1}
                      onClick={() => setCspStep((s) => (s > 1 ? ((s - 1) as 1 | 2) : s))}
                      className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold disabled:opacity-40 cursor-pointer"
                    >
                      {t("common.back")}
                    </button>
                    {cspStep < 3 ? (
                      <button
                        type="button"
                        onClick={() => setCspStep((s) => (s < 3 ? ((s + 1) as 2 | 3) : s))}
                        className="px-4 py-2 rounded-xl bg-sky-600 text-white text-xs font-semibold cursor-pointer"
                      >
                        {t("common.next")}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={handleCspSubmit}
                        className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                      >
                        {t("common.submit")}
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Empaneled CSPs Table */}
              <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-sm overflow-x-auto">
                <h3 className="text-sm font-bold text-slate-900 mb-3">
                  {t("onboarding.cspsList")}
                </h3>
                <table className="w-full text-left text-xs">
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
                    {providers.map((c) => (
                      <tr key={c.id}>
                        <td className="py-2.5 pr-3 font-mono font-semibold">{c.code}</td>
                        <td className="py-2.5 pr-3">{c.name}</td>
                        <td className="py-2.5 pr-3 font-mono">{c.meityEmpanelmentNo}</td>
                        <td className="py-2.5 pr-3">{c.contactEmail}</td>
                        <td className="py-2.5">
                          <StatusBadge status={c.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Tab 3: Rate Cards */}
          {activeTab === "ratecards" && (
            <div className="space-y-6">
              <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-sm space-y-4">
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
                    {providers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code} — {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                {isCspOrAdmin && selectedProviderId && (
                  <form onSubmit={handleRateCardUpload} className="space-y-3 border-t border-slate-100 pt-4">
                    <p className="text-xs text-slate-500">{t("onboarding.csvHelp")}</p>
                    <div className="flex flex-wrap items-center gap-3">
                      <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold cursor-pointer hover:bg-slate-100">
                        <Upload className="w-3.5 h-3.5" />
                        <span>{csvFile ? csvFile.name : "CSV / XLSX File"}</span>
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
                      className="px-4 py-2 rounded-xl bg-sky-600 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                    >
                      {t("common.submit")}
                    </button>
                  </form>
                )}

                <div className="overflow-x-auto pt-2">
                  <table className="w-full text-left text-xs">
                    <thead className="text-slate-500 border-b border-slate-200">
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
                      {rateCards.map((item) => (
                        <tr key={item.id}>
                          <td className="py-2.5 pr-3 font-mono font-semibold">{item.skuCode}</td>
                          <td className="py-2.5 pr-3">{item.serviceCategory}</td>
                          <td className="py-2.5 pr-3">{item.serviceName}</td>
                          <td className="py-2.5 pr-3">{item.unit}</td>
                          <td className="py-2.5 pr-3 font-mono">{formatINR(item.unitRate)}</td>
                          <td className="py-2.5 pr-3">{item.gstPercent}%</td>
                          <td className="py-2.5 pr-3">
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
                            <td className="py-2.5">
                              <button
                                type="button"
                                onClick={() => handleToggleRateCardApprove(item)}
                                className="px-2.5 py-1 rounded-lg bg-blue-700 hover:bg-blue-600 text-white text-[11px] font-semibold cursor-pointer"
                              >
                                {t("onboarding.approveSku")}
                              </button>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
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
                  items: departments.map((d) => ({
                    id: d.id,
                    code: d.code,
                    name: d.name,
                    status: d.status,
                  })),
                },
                {
                  title: t("onboarding.projectsList"),
                  type: "projects" as const,
                  items: projects.map((p) => ({
                    id: p.id,
                    code: p.code,
                    name: p.name,
                    status: p.status,
                  })),
                },
                {
                  title: t("onboarding.cspsList"),
                  type: "providers" as const,
                  items: providers.map((c) => ({
                    id: c.id,
                    code: c.code,
                    name: c.name,
                    status: c.status,
                  })),
                },
              ].map((group) => (
                <div
                  key={group.type}
                  className="rounded-2xl bg-white border border-slate-200 p-5 shadow-sm overflow-x-auto"
                >
                  <h3 className="text-sm font-bold text-slate-900 mb-3">{group.title}</h3>
                  <table className="w-full text-left text-xs">
                    <thead className="text-slate-500 border-b border-slate-200">
                      <tr>
                        <th className="py-2 pr-3">Code</th>
                        <th className="py-2 pr-3">Name</th>
                        <th className="py-2 pr-3">{t("common.status")}</th>
                        <th className="py-2">{t("common.actions")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {group.items.map((item) => (
                        <tr key={item.id}>
                          <td className="py-2.5 pr-3 font-mono font-semibold">{item.code}</td>
                          <td className="py-2.5 pr-3">{item.name}</td>
                          <td className="py-2.5 pr-3">
                            <StatusBadge status={item.status} />
                          </td>
                          <td className="py-2.5 flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleVerifyEntity(group.type, item.id, "APPROVED")}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              {t("common.approve")}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleVerifyEntity(group.type, item.id, "REJECTED")}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 text-white font-semibold cursor-pointer"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              {t("common.reject")}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
