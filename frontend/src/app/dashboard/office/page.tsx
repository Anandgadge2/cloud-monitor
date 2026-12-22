"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import {
  AlertTriangle,
  Briefcase,
  Building2,
  CheckCircle2,
  Download,
  FolderKanban,
  LayoutGrid,
  List,
  Loader2,
  Mail,
  Phone,
  Search,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { useDashboardUser } from "@/components/layout/DashboardShell";
import { RoleBadge, StatusBadge } from "@/components/ui/StatusBadge";
import { useAppLocale } from "@/i18n/LocaleProvider";
import { apiFetch } from "@/lib/api";
import { formatINR } from "@/lib/utils";
import type { OnboardingStatus, Role } from "@/types/portal";

type WorkloadLevel = "LIGHT" | "BALANCED" | "HEAVY" | "OVERLOADED";

interface OfficerProject {
  id: string;
  code: string;
  name: string;
  status: OnboardingStatus;
  sanctionedBudget: string;
  utilizedBudget: string;
  validUntil?: string | null;
}

interface OfficerRecord {
  id: string;
  name: string;
  email: string;
  designation?: string | null;
  phone?: string | null;
  role: Role;
  isActive: boolean;
  departmentId?: string | null;
  department?: {
    id: string;
    code: string;
    name: string;
    status?: OnboardingStatus;
  } | null;
  createdAt: string;
  metrics: {
    activeRequisitions: number;
    pendingActions: number;
    pendingRequisitionActions: number;
    pendingInvoiceActions: number;
    pendingInvoices: number;
    activeProjects: number;
    totalProjects: number;
    issuedWorkOrders: number;
  };
  workload: {
    score: number;
    capacityPercent: number;
    level: WorkloadLevel;
  };
  projects: OfficerProject[];
}

interface OfficeSummary {
  totalOfficers: number;
  activeOfficers: number;
  totalDepartments: number;
  totalProjects: number;
  activeProjects: number;
  totalPendingActions: number;
  overloadedOfficers: number;
  heavyOfficers: number;
}

interface DeptOption {
  id: string;
  code: string;
  name: string;
}

const WORKLOAD_STYLES: Record<
  WorkloadLevel,
  { badge: string; bar: string; label: string; labelMr: string }
> = {
  LIGHT: {
    badge: "bg-emerald-50 text-emerald-700 border-emerald-200",
    bar: "bg-emerald-500",
    label: "Light Load",
    labelMr: "कमी कार्यभार",
  },
  BALANCED: {
    badge: "bg-blue-50 text-blue-700 border-blue-200",
    bar: "bg-blue-600",
    label: "Balanced",
    labelMr: "संतुलित",
  },
  HEAVY: {
    badge: "bg-amber-50 text-amber-800 border-amber-200",
    bar: "bg-amber-500",
    label: "Heavy Load",
    labelMr: "जास्त कार्यभार",
  },
  OVERLOADED: {
    badge: "bg-rose-50 text-rose-700 border-rose-200",
    bar: "bg-rose-600",
    label: "Overloaded",
    labelMr: "अतिभारित",
  },
};

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("");
}

export default function OfficeManagementPage() {
  const t = useTranslations();
  const { locale } = useAppLocale();
  const mr = locale === "mr";
  const { user } = useDashboardUser();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<OfficeSummary | null>(null);
  const [departments, setDepartments] = useState<DeptOption[]>([]);
  const [officers, setOfficers] = useState<OfficerRecord[]>([]);

  const [search, setSearch] = useState("");
  const [deptFilter, setDeptFilter] = useState("ALL");
  const [roleFilter, setRoleFilter] = useState("ALL");
  const [loadFilter, setLoadFilter] = useState<"ALL" | WorkloadLevel>("ALL");
  const [view, setView] = useState<"cards" | "table">("cards");
  const [selected, setSelected] = useState<OfficerRecord | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await apiFetch("/api/office/overview");
        const json = await res.json().catch(() => null);
        if (!res.ok || !json?.success) {
          if (active) setError(json?.error || "Unable to load office overview");
          return;
        }
        if (active) {
          setSummary(json.data.summary);
          setDepartments(json.data.departments ?? []);
          setOfficers(json.data.officers ?? []);
        }
      } catch {
        if (active) setError("Network error while loading office management");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return officers.filter((o) => {
      if (deptFilter !== "ALL") {
        if (deptFilter === "MAHAIT" && o.departmentId) return false;
        if (deptFilter !== "MAHAIT" && o.departmentId !== deptFilter)
          return false;
      }
      if (roleFilter !== "ALL" && o.role !== roleFilter) return false;
      if (loadFilter !== "ALL" && o.workload.level !== loadFilter) return false;
      if (!q) return true;
      return (
        o.name.toLowerCase().includes(q) ||
        o.email.toLowerCase().includes(q) ||
        (o.designation || "").toLowerCase().includes(q) ||
        (o.department?.name || "").toLowerCase().includes(q) ||
        o.projects.some(
          (p) =>
            p.name.toLowerCase().includes(q) ||
            p.code.toLowerCase().includes(q),
        )
      );
    });
  }, [officers, search, deptFilter, roleFilter, loadFilter]);

  function exportCsv() {
    const headers = [
      "Name",
      "Email",
      "Designation",
      "Role",
      "Department",
      "Status",
      "Active Projects",
      "Active Requisitions",
      "Pending Actions",
      "Issued Work Orders",
      "Workload Level",
      "Capacity %",
    ];
    const rows = filtered.map((o) => [
      o.name,
      o.email,
      o.designation || "",
      o.role,
      o.department?.name || "MahaIT Core",
      o.isActive ? "Active" : "Inactive",
      o.metrics.activeProjects,
      o.metrics.activeRequisitions,
      o.metrics.pendingActions,
      o.metrics.issuedWorkOrders,
      o.workload.level,
      o.workload.capacityPercent,
    ]);
    const csv = [headers, ...rows]
      .map((r) =>
        r.map((v) => `"${String(v).replaceAll('"', '""')}"`).join(","),
      )
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "office-workload-report.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#190e09] flex items-center gap-2.5">
            <Briefcase className="w-6 h-6 text-[#b94700]" />
            {mr ? "कार्यालय व कार्यभार व्यवस्थापन" : "Office & Workload Management"}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {mr
              ? "अधिकारी, त्यांचे प्रकल्प, प्रलंबित कामे आणि कार्यभाराचा HRMS दृष्टिकोन."
              : "HRMS-style directory of officers, assigned projects, pending approvals, and real-time workload capacity."}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={exportCsv}
            disabled={!filtered.length}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 disabled:opacity-50 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            {t("common.exportCsv")}
          </button>
          {user.role === "MAHAIT_ADMIN" && (
            <Link
              href="/dashboard/users"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#b94700] hover:bg-[#8f3800] text-white text-xs font-semibold"
            >
              <UserPlus className="w-3.5 h-3.5" />
              {mr ? "अधिकारी व्यवस्थापित करा" : "Add / Manage Officers"}
            </Link>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      {summary && (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="rounded-2xl bg-white border border-slate-200 border-t-4 border-t-[#190e09] p-4 shadow-xs">
            <div className="text-xs text-slate-500 font-medium flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5" />
              {mr ? "एकूण अधिकारी" : "Officers"}
            </div>
            <div className="text-2xl font-bold text-[#190e09] mt-1">
              {summary.totalOfficers}
            </div>
            <div className="text-[11px] text-emerald-700 font-medium mt-0.5">
              {summary.activeOfficers} {mr ? "सक्रिय" : "active"}
            </div>
          </div>

          <div className="rounded-2xl bg-white border border-slate-200 border-t-4 border-t-blue-600 p-4 shadow-xs">
            <div className="text-xs text-slate-500 font-medium flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5" />
              {mr ? "विभाग" : "Departments"}
            </div>
            <div className="text-2xl font-bold text-[#190e09] mt-1">
              {summary.totalDepartments}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {mr ? "नोंदणीकृत" : "Registered units"}
            </div>
          </div>

          <div className="rounded-2xl bg-white border border-slate-200 border-t-4 border-t-indigo-600 p-4 shadow-xs">
            <div className="text-xs text-slate-500 font-medium flex items-center gap-1.5">
              <FolderKanban className="w-3.5 h-3.5" />
              {mr ? "सक्रिय प्रकल्प" : "Active Projects"}
            </div>
            <div className="text-2xl font-bold text-[#190e09] mt-1">
              {summary.activeProjects}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {mr ? `एकूण ${summary.totalProjects}` : `of ${summary.totalProjects} total`}
            </div>
          </div>

          <div className="rounded-2xl bg-white border border-slate-200 border-t-4 border-t-amber-500 p-4 shadow-xs">
            <div className="text-xs text-slate-500 font-medium flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5" />
              {mr ? "प्रलंबित कामे" : "Pending Actions"}
            </div>
            <div className="text-2xl font-bold text-[#190e09] mt-1">
              {summary.totalPendingActions}
            </div>
            <div className="text-[11px] text-amber-700 mt-0.5">
              {mr ? "मंजुरी व तपासणी" : "Approvals & reviews"}
            </div>
          </div>

          <div className="rounded-2xl bg-white border border-slate-200 border-t-4 border-t-rose-600 p-4 shadow-xs">
            <div className="text-xs text-slate-500 font-medium flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5" />
              {mr ? "अतिभारित अधिकारी" : "High / Overloaded"}
            </div>
            <div className="text-2xl font-bold text-rose-700 mt-1">
              {summary.overloadedOfficers + summary.heavyOfficers}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {summary.overloadedOfficers} {mr ? "अतिभारित" : "overloaded"} ·{" "}
              {summary.heavyOfficers} {mr ? "जास्त" : "heavy"}
            </div>
          </div>
        </div>
      )}

      {/* Filters & View Switch */}
      <div className="rounded-2xl bg-white border border-slate-200 p-4 flex flex-wrap items-center gap-3 shadow-xs">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              mr
                ? "अधिकारी, पदनाम, विभाग किंवा प्रकल्प शोधा..."
                : "Search officer, designation, department, or project..."
            }
            className="w-full h-9 pl-9 pr-3 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-[#b94700]"
          />
        </div>

        <select
          value={deptFilter}
          onChange={(e) => setDeptFilter(e.target.value)}
          className="h-9 px-3 rounded-xl border border-slate-200 text-xs bg-white"
        >
          <option value="ALL">{mr ? "सर्व विभाग" : "All Departments"}</option>
          <option value="MAHAIT">MahaIT Core</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>
              {d.code} — {d.name}
            </option>
          ))}
        </select>

        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="h-9 px-3 rounded-xl border border-slate-200 text-xs bg-white"
        >
          <option value="ALL">{mr ? "सर्व भूमिका" : "All Roles"}</option>
          {(
            [
              "DEPT_NODAL_OFFICER",
              "DEPT_APPROVING_AUTH",
              "MAHAIT_REVIEWER",
              "MAHAIT_FINANCE",
              "MAHAIT_ADMIN",
              "AUDITOR",
            ] as Role[]
          ).map((r) => (
            <option key={r} value={r}>
              {t(`roles.${r}`)}
            </option>
          ))}
        </select>

        <select
          value={loadFilter}
          onChange={(e) => setLoadFilter(e.target.value as "ALL" | WorkloadLevel)}
          className="h-9 px-3 rounded-xl border border-slate-200 text-xs bg-white"
        >
          <option value="ALL">{mr ? "सर्व कार्यभार" : "All Workloads"}</option>
          {(["OVERLOADED", "HEAVY", "BALANCED", "LIGHT"] as WorkloadLevel[]).map(
            (lvl) => (
              <option key={lvl} value={lvl}>
                {mr ? WORKLOAD_STYLES[lvl].labelMr : WORKLOAD_STYLES[lvl].label}
              </option>
            ),
          )}
        </select>

        <div className="inline-flex rounded-xl border border-slate-200 p-0.5 bg-slate-50">
          <button
            type="button"
            onClick={() => setView("cards")}
            className={`p-1.5 rounded-lg cursor-pointer ${
              view === "cards" ? "bg-white shadow-xs text-[#190e09]" : "text-slate-500"
            }`}
            title="Card View"
          >
            <LayoutGrid className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setView("table")}
            className={`p-1.5 rounded-lg cursor-pointer ${
              view === "table" ? "bg-white shadow-xs text-[#190e09]" : "text-slate-500"
            }`}
            title="Table View"
          >
            <List className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Loading / Error */}
      {loading && (
        <div className="rounded-2xl bg-white border border-slate-200 p-12 flex items-center justify-center gap-2 text-sm text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin" />
          {t("common.loading")}
        </div>
      )}

      {error && (
        <div className="rounded-2xl bg-rose-50 border border-rose-200 p-4 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Officer Cards View */}
      {!loading && !error && view === "cards" && (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.length === 0 ? (
            <div className="md:col-span-2 xl:col-span-3 rounded-2xl bg-white border border-slate-200 p-10 text-center text-sm text-slate-500">
              {t("common.noRecords")}
            </div>
          ) : (
            filtered.map((o) => {
              const style = WORKLOAD_STYLES[o.workload.level];
              return (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => setSelected(o)}
                  className="text-left rounded-2xl bg-white border border-slate-200 hover:border-[#b94700] p-5 shadow-xs hover:shadow-md transition-all space-y-4 cursor-pointer"
                >
                  <div className="flex items-start gap-3">
                    <div className="w-11 h-11 rounded-xl bg-[#190e09] text-white font-bold text-sm flex items-center justify-center shrink-0">
                      {initials(o.name)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-[#190e09] truncate">
                          {o.name}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                            o.isActive
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-slate-100 text-slate-500"
                          }`}
                        >
                          {o.isActive ? "Active" : "Inactive"}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 truncate mt-0.5">
                        {o.designation || t(`roles.${o.role}`)}
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        <RoleBadge role={o.role} light />
                        <span className="text-[11px] text-slate-500">
                          {o.department ? o.department.code : "MahaIT"}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Workload Capacity Bar */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-slate-600">
                        {mr ? "कार्यभार क्षमता" : "Workload Capacity"}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${style.badge}`}
                      >
                        {mr ? style.labelMr : style.label} · {o.workload.capacityPercent}%
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${style.bar}`}
                        style={{ width: `${o.workload.capacityPercent}%` }}
                      />
                    </div>
                  </div>

                  {/* Mini Metrics */}
                  <div className="grid grid-cols-4 gap-2 text-center">
                    <div className="rounded-lg bg-slate-50 py-2">
                      <div className="text-sm font-bold text-[#190e09]">
                        {o.metrics.totalProjects}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {mr ? "प्रकल्प" : "Projects"}
                      </div>
                    </div>
                    <div className="rounded-lg bg-slate-50 py-2">
                      <div className="text-sm font-bold text-indigo-700">
                        {o.metrics.activeRequisitions}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {mr ? "सक्रिय" : "Requests"}
                      </div>
                    </div>
                    <div className="rounded-lg bg-orange-50 py-2">
                      <div className="text-sm font-bold text-[#b94700]">
                        {o.metrics.pendingActions}
                      </div>
                      <div className="text-[10px] text-orange-800">
                        {mr ? "प्रलंबित" : "Pending"}
                      </div>
                    </div>
                    <div className="rounded-lg bg-emerald-50 py-2">
                      <div className="text-sm font-bold text-emerald-700">
                        {o.metrics.issuedWorkOrders}
                      </div>
                      <div className="text-[10px] text-emerald-800">
                        {mr ? "कार्यादेश" : "Orders"}
                      </div>
                    </div>
                  </div>

                  {/* Assigned Projects preview */}
                  <div className="flex flex-wrap gap-1.5 pt-1 border-t border-slate-100">
                    {o.projects.length === 0 ? (
                      <span className="text-[11px] text-slate-400">
                        {mr ? "प्रकल्प नियुक्त नाही" : "No projects assigned"}
                      </span>
                    ) : (
                      <>
                        {o.projects.slice(0, 2).map((p) => (
                          <span
                            key={p.id}
                            className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10px] font-mono font-semibold"
                          >
                            {p.code}
                          </span>
                        ))}
                        {o.projects.length > 2 && (
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-500 text-[10px]">
                            +{o.projects.length - 2} more
                          </span>
                        )}
                      </>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>
      )}

      {/* Table View */}
      {!loading && !error && view === "table" && (
        <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="text-slate-500 border-b border-slate-200 whitespace-nowrap">
              <tr>
                <th className="py-2 pr-3">{mr ? "अधिकारी" : "Officer"}</th>
                <th className="py-2 pr-3">{mr ? "विभाग" : "Department"}</th>
                <th className="py-2 pr-3">{mr ? "प्रकल्प" : "Projects"}</th>
                <th className="py-2 pr-3">{mr ? "प्रलंबित कामे" : "Pending"}</th>
                <th className="py-2 pr-3">{mr ? "कार्यभार" : "Workload"}</th>
                <th className="py-2">{t("common.actions")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((o) => {
                const style = WORKLOAD_STYLES[o.workload.level];
                return (
                  <tr key={o.id} className="hover:bg-slate-50/70">
                    <td className="py-3 pr-3">
                      <div className="font-bold text-[#190e09]">{o.name}</div>
                      <div className="text-[11px] text-slate-500">
                        {o.designation || t(`roles.${o.role}`)}
                      </div>
                    </td>
                    <td className="py-3 pr-3">
                      {o.department ? `${o.department.code} — ${o.department.name}` : "MahaIT Core"}
                    </td>
                    <td className="py-3 pr-3 font-mono font-semibold">
                      {o.metrics.totalProjects}
                    </td>
                    <td className="py-3 pr-3 font-mono font-bold text-[#b94700]">
                      {o.metrics.pendingActions}
                    </td>
                    <td className="py-3 pr-3">
                      <span
                        className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${style.badge}`}
                      >
                        {mr ? style.labelMr : style.label} ({o.workload.capacityPercent}%)
                      </span>
                    </td>
                    <td className="py-3">
                      <button
                        type="button"
                        onClick={() => setSelected(o)}
                        className="text-[#b94700] font-semibold hover:underline cursor-pointer"
                      >
                        {t("common.viewDetails")}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Officer Detail Modal / Drawer */}
      {selected && (
        <div
          className="fixed inset-0 z-50 bg-black/40 flex justify-end"
          onClick={() => setSelected(null)}
        >
          <div
            className="w-full max-w-xl bg-white h-full overflow-y-auto p-6 shadow-2xl space-y-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-[#190e09] text-white font-bold flex items-center justify-center">
                  {initials(selected.name)}
                </div>
                <div>
                  <h2 className="text-lg font-bold text-[#190e09]">
                    {selected.name}
                  </h2>
                  <p className="text-xs text-slate-600">
                    {selected.designation || t(`roles.${selected.role}`)}
                  </p>
                  <div className="mt-1">
                    <RoleBadge role={selected.role} light />
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Contact Info */}
            <div className="grid sm:grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 flex items-center gap-2">
                <Mail className="w-4 h-4 text-slate-400 shrink-0" />
                <span className="truncate">{selected.email}</span>
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 flex items-center gap-2">
                <Phone className="w-4 h-4 text-slate-400 shrink-0" />
                <span>{selected.phone || "Not provided"}</span>
              </div>
              <div className="sm:col-span-2 rounded-xl bg-slate-50 border border-slate-200 p-3 flex items-center gap-2">
                <Building2 className="w-4 h-4 text-slate-400 shrink-0" />
                <span>
                  {selected.department
                    ? `${selected.department.code} — ${selected.department.name}`
                    : t("common.mahaitFull")}
                </span>
              </div>
            </div>

            {/* Workload Breakdown */}
            <div className="space-y-3">
              <h3 className="text-sm font-bold text-[#190e09]">
                {mr ? "कार्यभार तपशील" : "Workload Breakdown"}
              </h3>
              <div className="rounded-xl border border-slate-200 p-4 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span>{mr ? "एकूण क्षमता" : "Capacity Utilization"}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${
                      WORKLOAD_STYLES[selected.workload.level].badge
                    }`}
                  >
                    {mr
                      ? WORKLOAD_STYLES[selected.workload.level].labelMr
                      : WORKLOAD_STYLES[selected.workload.level].label}{" "}
                    · {selected.workload.capacityPercent}%
                  </span>
                </div>
                <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${WORKLOAD_STYLES[selected.workload.level].bar}`}
                    style={{ width: `${selected.workload.capacityPercent}%` }}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3 pt-1 text-xs">
                  <div className="rounded-lg bg-orange-50/70 p-3">
                    <div className="text-slate-600">
                      {mr ? "प्रलंबित मागणी निर्णय" : "Pending Requisitions"}
                    </div>
                    <div className="text-lg font-bold text-[#b94700]">
                      {selected.metrics.pendingRequisitionActions}
                    </div>
                  </div>
                  <div className="rounded-lg bg-amber-50/70 p-3">
                    <div className="text-slate-600">
                      {mr ? "प्रलंबित देयके" : "Pending Invoices"}
                    </div>
                    <div className="text-lg font-bold text-amber-800">
                      {selected.metrics.pendingInvoiceActions}
                    </div>
                  </div>
                  <div className="rounded-lg bg-indigo-50/70 p-3">
                    <div className="text-slate-600">
                      {mr ? "सक्रिय मागण्या" : "Active Requests"}
                    </div>
                    <div className="text-lg font-bold text-indigo-800">
                      {selected.metrics.activeRequisitions}
                    </div>
                  </div>
                  <div className="rounded-lg bg-emerald-50/70 p-3">
                    <div className="text-slate-600">
                      {mr ? "जारी कार्यादेश" : "Issued Work Orders"}
                    </div>
                    <div className="text-lg font-bold text-emerald-800">
                      {selected.metrics.issuedWorkOrders}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Assigned Projects */}
            <div className="space-y-3">
              <h3 className="text-sm font-bold text-[#190e09]">
                {mr
                  ? `नियुक्त प्रकल्प (${selected.projects.length})`
                  : `Assigned Projects (${selected.projects.length})`}
              </h3>
              {selected.projects.length === 0 ? (
                <p className="text-xs text-slate-500">
                  {mr
                    ? "सध्या कोणताही प्रकल्प नियुक्त नाही."
                    : "No projects currently assigned to this officer."}
                </p>
              ) : (
                <div className="space-y-2.5">
                  {selected.projects.map((p) => {
                    const sanc = Number(p.sanctionedBudget) || 0;
                    const util = Number(p.utilizedBudget) || 0;
                    const pct = sanc > 0 ? Math.min(100, Math.round((util / sanc) * 100)) : 0;
                    return (
                      <div
                        key={p.id}
                        className="rounded-xl border border-slate-200 p-3.5 space-y-2 text-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-mono font-bold text-slate-500 text-[11px]">
                              {p.code}
                            </div>
                            <div className="font-bold text-[#190e09]">
                              {p.name}
                            </div>
                          </div>
                          <StatusBadge status={p.status} />
                        </div>
                        <div className="flex justify-between text-[11px] text-slate-600">
                          <span>
                            Utilized: <strong className="font-mono">{formatINR(util)}</strong>
                          </span>
                          <span>
                            Sanctioned: <strong className="font-mono">{formatINR(sanc)}</strong>
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              pct >= 80 ? "bg-rose-500" : "bg-blue-600"
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {user.role === "MAHAIT_ADMIN" && (
              <div className="pt-3 border-t border-slate-200">
                <Link
                  href="/dashboard/users"
                  className="inline-flex items-center justify-center w-full py-2.5 rounded-full bg-[#190e09] hover:bg-[#492718] text-white text-xs font-semibold"
                >
                  {mr ? "अधिकारी प्रवेश व विभाग बदला" : "Edit Officer Access & Department"}
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
