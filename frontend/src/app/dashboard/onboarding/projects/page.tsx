"use client";

import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  CheckCircle2,
  Clock,
  FolderKanban,
  IndianRupee,
  Loader2,
  Plus,
  Search,
  X,
} from "lucide-react";
import { useDashboardUser } from "@/components/layout/DashboardShell";
import {
  RowsPlaceholder,
  Retry,
  useResource,
} from "@/components/dashboard/queries";
import { useClientPagination } from "@/components/dashboard/PagedList";
import {
  OnboardingHeader,
  apiJson,
} from "@/components/onboarding/OnboardingHeader";
import { KpiCard, KpiGrid } from "@/components/ui/KpiCard";
import { PageHelpBanner } from "@/components/ui/PageHelpBanner";
import {
  RecordDetailsModal,
  RecordIdButton,
  ViewEyeButton,
} from "@/components/ui/RecordDetailsModal";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { formatDate, formatINR } from "@/lib/utils";
import type {
  DepartmentRecord,
  OnboardingStatus,
  ProjectRecord,
} from "@/types/portal";

export default function ProjectsOnboardingPage() {
  const { user } = useDashboardUser();
  const canCreate =
    user.role === "MAHAIT_ADMIN" || user.role === "DEPT_NODAL_OFFICER";

  const projQuery = useResource<{ projects: ProjectRecord[] }>("/api/projects");
  const deptQuery = useResource<{ departments: DepartmentRecord[] }>(
    "/api/departments",
  );
  const projects = useMemo(
    () => projQuery.data?.projects ?? [],
    [projQuery.data],
  );
  const departments = useMemo(
    () => deptQuery.data?.departments ?? [],
    [deptQuery.data],
  );
  const loading = projQuery.isPending;
  const [search, setSearch] = useState("");
  const [deptFilter, setDeptFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | OnboardingStatus>(
    "ALL",
  );
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [selectedProject, setSelectedProject] = useState<ProjectRecord | null>(
    null,
  );
  const [modalError, setModalError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    departmentId: user.departmentId || "",
    code: "",
    name: "",
    sanctionedBudget: "",
    budgetHead: "",
    ddoCode: "",
    validUntil: "",
    description: "",
  });

  useEffect(() => {
    if (!modalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !submitting) setModalOpen(false);
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [modalOpen, submitting]);

  const loadData = async () => {
    await Promise.all([projQuery.refetch(), deptQuery.refetch()]);
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return projects.filter((p) => {
      if (deptFilter !== "ALL" && p.departmentId !== deptFilter) return false;
      if (statusFilter !== "ALL" && p.status !== statusFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q) ||
        (p.department?.name ?? "").toLowerCase().includes(q)
      );
    });
  }, [projects, search, deptFilter, statusFilter]);

  const pager = useClientPagination(
    filtered,
    `${search}|${deptFilter}|${statusFilter}`,
    20,
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    setModalError(null);
    try {
      await apiJson("/api/projects", {
        method: "POST",
        body: JSON.stringify({
          departmentId: form.departmentId,
          code: form.code.trim().toUpperCase(),
          name: form.name.trim(),
          sanctionedBudget: form.sanctionedBudget.trim(),
          budgetHead: form.budgetHead.trim() || undefined,
          ddoCode: form.ddoCode.trim() || undefined,
          validUntil: form.validUntil || undefined,
          description: form.description.trim() || undefined,
        }),
      });
      setFeedback({
        type: "success",
        text: `Registered project "${form.name}" (${form.code.toUpperCase()}).`,
      });
      setModalOpen(false);
      setForm({
        departmentId: user.departmentId || departments[0]?.id || "",
        code: "",
        name: "",
        sanctionedBudget: "",
        budgetHead: "",
        ddoCode: "",
        validUntil: "",
        description: "",
      });
      await loadData();
    } catch (err) {
      setModalError(
        err instanceof Error ? err.message : "Failed to register project",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const approvedCount = projects.filter((p) => p.status === "APPROVED").length;
  const pendingCount = projects.filter(
    (p) => p.status === "PENDING" || p.status === "UNDER_REVIEW",
  ).length;
  const totalSanctioned = projects.reduce(
    (sum, p) => sum + Number(p.sanctionedBudget || 0),
    0,
  );

  return (
    <div className="space-y-6">
      <OnboardingHeader
        title="Projects"
        subtitle="Create cloud projects linked to a department with sanctioned budgets, DDO codes, and validity dates."
        actions={
          canCreate && (
            <button
              type="button"
              onClick={() => {
                setModalError(null);
                setForm((prev) => ({
                  ...prev,
                  departmentId:
                    prev.departmentId ||
                    user.departmentId ||
                    departments[0]?.id ||
                    "",
                }));
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 h-9 rounded-lg bg-[#0f295c] px-3.5 text-xs font-semibold text-white hover:bg-[#17397d] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Register Project
            </button>
          )
        }
      />

      <PageHelpBanner pageKey="projects" />

      {feedback && (
        <div
          role="alert"
          className={`flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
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
      <KpiGrid label="Project metrics">
        <KpiCard
          label="Total Projects"
          value={projects.length}
          sub="Registered projects"
          dot="bg-[#190e09]"
          icon={FolderKanban}
          loading={loading}
          onClick={() => setStatusFilter("ALL")}
          active={statusFilter === "ALL"}
        />
        <KpiCard
          label="Approved"
          value={approvedCount}
          sub="Active for requisitions"
          dot="bg-emerald-600"
          icon={CheckCircle2}
          loading={loading}
          onClick={() =>
            setStatusFilter(statusFilter === "APPROVED" ? "ALL" : "APPROVED")
          }
          active={statusFilter === "APPROVED"}
        />
        <KpiCard
          label="Pending Review"
          value={pendingCount}
          sub="Awaiting approval"
          dot="bg-amber-500"
          icon={Clock}
          loading={loading}
          onClick={() =>
            setStatusFilter(statusFilter === "PENDING" ? "ALL" : "PENDING")
          }
          active={statusFilter === "PENDING"}
        />
        <KpiCard
          label="Sanctioned Budget"
          value={formatINR(totalSanctioned)}
          sub="Total project allocation"
          dot="bg-[#b94700]"
          icon={IndianRupee}
          loading={loading}
        />
      </KpiGrid>

      {/* Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search project code, name, or department..."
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
            aria-label="Filter by department"
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-700 focus:border-[#0f295c] focus:outline-none focus:ring-2 focus:ring-[#0f295c]/20"
          >
            <option value="ALL">All Departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name} ({d.code})
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as "ALL" | OnboardingStatus)
            }
            className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-700 focus:border-[#0f295c] focus:outline-none focus:ring-2 focus:ring-[#0f295c]/20"
          >
            <option value="ALL">All Statuses</option>
            <option value="APPROVED">Approved</option>
            <option value="PENDING">Pending</option>
            <option value="UNDER_REVIEW">Under Review</option>
            <option value="REJECTED">Rejected</option>
          </select>
        </div>
        <span className="text-xs font-medium text-slate-500 tabular-nums shrink-0">
          Showing {filtered.length} of {projects.length}
        </span>
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
        {loading ? (
          <div className="p-4">
            <RowsPlaceholder rows={5} />
          </div>
        ) : projQuery.isError ? (
          <div className="p-6 text-center">
            <Retry retry={() => void projQuery.refetch()} />
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500">
            <FolderKanban className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            No projects found. Click <strong>Register Project</strong> to add
            one.
          </div>
        ) : (
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-600">
              <tr>
                <th className="px-4 py-3 text-center w-16">Sr. No.</th>
                <th className="px-4 py-3 text-left">Project ID</th>
                <th className="px-4 py-3 text-left">Project</th>
                <th className="px-4 py-3 text-left">Department</th>
                <th className="px-4 py-3 text-left">DDO Code</th>
                <th className="px-4 py-3 text-left">Budget Head</th>
                <th className="px-4 py-3 text-left">Valid Until</th>
                <th className="px-4 py-3 text-left">Budget Utilization</th>
                <th className="px-4 py-3 text-left">Status</th>
                <th className="px-4 py-3 text-center w-16">View</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pager.items.map((p, idx) => {
                const sanctioned = Number(p.sanctionedBudget || 0);
                const utilized = Number(p.utilizedBudget || 0);
                const pct =
                  sanctioned > 0
                    ? Math.min(100, Math.round((utilized / sanctioned) * 100))
                    : 0;
                const isExpired =
                  p.validUntil ? new Date(p.validUntil) < new Date() : false;
                return (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 text-center font-mono text-xs font-semibold text-slate-500 tabular-nums">
                      {(pager.page - 1) * 20 + idx + 1}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <RecordIdButton
                        idLabel={p.code}
                        onClick={() => setSelectedProject(p)}
                      />
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">
                        {p.name}
                      </div>
                      {p.nameMr && (
                        <div className="text-xs text-slate-500">{p.nameMr}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">
                      {p.department?.name ?? "—"}
                    </td>
                    <td className="px-4 py-3 text-xs font-mono text-slate-700 whitespace-nowrap">
                      {p.ddoCode || "—"}
                    </td>
                    <td className="px-4 py-3 text-xs font-mono text-slate-700 whitespace-nowrap">
                      {p.budgetHead || "—"}
                    </td>
                    <td className="px-4 py-3 text-xs whitespace-nowrap">
                      <span
                        className={
                          isExpired
                            ? "font-semibold text-rose-600"
                            : "text-slate-700"
                        }
                      >
                        {formatDate(p.validUntil)}
                      </span>
                    </td>
                    <td className="px-4 py-3 min-w-[200px]">
                      <div className="flex justify-between text-xs mb-1">
                        <span className="font-semibold text-slate-900">
                          {formatINR(utilized)}
                        </span>
                        <span className="text-slate-500">
                          of {formatINR(sanctioned)} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            pct > 85 ? "bg-rose-500" : "bg-emerald-600"
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={p.status} />
                    </td>
                    <td className="px-4 py-3 text-center">
                      <ViewEyeButton
                        onClick={() => setSelectedProject(p)}
                        label={`View details for ${p.name}`}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
      {pager.controls}

      <RecordDetailsModal
        open={!!selectedProject}
        onClose={() => setSelectedProject(null)}
        icon={FolderKanban}
        title={selectedProject?.name ?? "Project Details"}
        subtitle={
          selectedProject
            ? `Project ID: ${selectedProject.code}${
                selectedProject.department?.name
                  ? ` · ${selectedProject.department.name}`
                  : ""
              }`
            : undefined
        }
        sections={
          selectedProject
            ? [
                {
                  title: "Project & Budget Summary",
                  icon: FolderKanban,
                  fields: [
                    { label: "Project ID / Code", value: selectedProject.code, mono: true },
                    { label: "Status", value: <StatusBadge status={selectedProject.status} /> },
                    { label: "Department", value: selectedProject.department?.name || "—" },
                    { label: "Name (Marathi)", value: selectedProject.nameMr || "—" },
                    { label: "DDO Code", value: selectedProject.ddoCode || "—", mono: true },
                    { label: "Budget Head", value: selectedProject.budgetHead || "—", mono: true },
                    { label: "Sanctioned Budget", value: formatINR(selectedProject.sanctionedBudget), mono: true },
                    { label: "Utilized Budget", value: formatINR(selectedProject.utilizedBudget), mono: true },
                    {
                      label: "Available Balance",
                      value: formatINR(
                        Math.max(
                          0,
                          Number(selectedProject.sanctionedBudget || 0) -
                            Number(selectedProject.utilizedBudget || 0),
                        ),
                      ),
                      mono: true,
                    },
                    { label: "Valid Until", value: formatDate(selectedProject.validUntil) },
                    { label: "Registered On", value: formatDate(selectedProject.createdAt) },
                    { label: "Last Updated", value: formatDate(selectedProject.updatedAt) },
                  ],
                },
              ]
            : []
        }
      />

      {/* Modal */}
      {modalOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/55 backdrop-blur-[2px] p-4 sm:p-6"
            onClick={() => {
              if (!submitting) setModalOpen(false);
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="register-project-title"
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg max-h-[calc(100dvh-2rem)] sm:max-h-[calc(100dvh-3rem)] flex flex-col overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-slate-900/10"
            >
              {/* Header */}
              <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4 shrink-0">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0f295c]/10 text-[#0f295c]">
                    <FolderKanban className="w-4.5 h-4.5" />
                  </div>
                  <div className="min-w-0">
                    <h2
                      id="register-project-title"
                      className="text-base font-bold text-slate-900 leading-tight"
                    >
                      Register Project
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Link a new cloud project to an approved department.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Close dialog"
                  disabled={submitting}
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50 transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Scrollable Form */}
              <form
                onSubmit={handleSubmit}
                className="flex min-h-0 flex-1 flex-col"
              >
                <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
                  {modalError && (
                    <div
                      role="alert"
                      className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
                    >
                      {modalError}
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="proj-department"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Department <span className="text-rose-600">*</span>
                    </label>
                    <select
                      id="proj-department"
                      required
                      value={form.departmentId}
                      onChange={(e) =>
                        setForm({ ...form, departmentId: e.target.value })
                      }
                      className="w-full h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#0f295c] focus:outline-none focus:ring-2 focus:ring-[#0f295c]/20"
                    >
                      <option value="">Select Department</option>
                      {departments.map((d) => (
                        <option
                          key={d.id}
                          value={d.id}
                          disabled={d.status !== "APPROVED"}
                        >
                          {d.name} ({d.code})
                          {d.status !== "APPROVED" ? ` — ${d.status}` : ""}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="proj-code"
                        className="block text-xs font-semibold text-slate-700 mb-1.5"
                      >
                        Project Code <span className="text-rose-600">*</span>
                      </label>
                      <input
                        id="proj-code"
                        required
                        value={form.code}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            code: e.target.value.toUpperCase(),
                          })
                        }
                        placeholder="KISAN-CLOUD"
                        className="w-full h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm font-mono text-slate-900 placeholder:text-slate-400 focus:border-[#0f295c] focus:outline-none focus:ring-2 focus:ring-[#0f295c]/20"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="proj-budget"
                        className="block text-xs font-semibold text-slate-700 mb-1.5"
                      >
                        Sanctioned Budget (INR){" "}
                        <span className="text-rose-600">*</span>
                      </label>
                      <input
                        id="proj-budget"
                        required
                        type="number"
                        min="0.01"
                        step="0.01"
                        value={form.sanctionedBudget}
                        onChange={(e) =>
                          setForm({ ...form, sanctionedBudget: e.target.value })
                        }
                        placeholder="1000000"
                        className="w-full h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm tabular-nums text-slate-900 placeholder:text-slate-400 focus:border-[#0f295c] focus:outline-none focus:ring-2 focus:ring-[#0f295c]/20"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="proj-name"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Project Name <span className="text-rose-600">*</span>
                    </label>
                    <input
                      id="proj-name"
                      required
                      value={form.name}
                      onChange={(e) =>
                        setForm({ ...form, name: e.target.value })
                      }
                      placeholder="MahaKisan Portal Modernization"
                      className="w-full h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0f295c] focus:outline-none focus:ring-2 focus:ring-[#0f295c]/20"
                    />
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="proj-budget-head"
                        className="block text-xs font-semibold text-slate-700 mb-1.5"
                      >
                        Budget Head <span className="text-rose-600">*</span>
                      </label>
                      <input
                        id="proj-budget-head"
                        required
                        value={form.budgetHead}
                        onChange={(e) =>
                          setForm({ ...form, budgetHead: e.target.value })
                        }
                        placeholder="2401-00-101"
                        className="w-full h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm font-mono text-slate-900 placeholder:text-slate-400 focus:border-[#0f295c] focus:outline-none focus:ring-2 focus:ring-[#0f295c]/20"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="proj-ddo-code"
                        className="block text-xs font-semibold text-slate-700 mb-1.5"
                      >
                        DDO Code <span className="text-rose-600">*</span>
                      </label>
                      <input
                        id="proj-ddo-code"
                        required
                        value={form.ddoCode}
                        onChange={(e) =>
                          setForm({ ...form, ddoCode: e.target.value })
                        }
                        placeholder="DDO-1029"
                        className="w-full h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm font-mono text-slate-900 placeholder:text-slate-400 focus:border-[#0f295c] focus:outline-none focus:ring-2 focus:ring-[#0f295c]/20"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="proj-valid-until"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Valid Until <span className="text-rose-600">*</span>
                    </label>
                    <input
                      id="proj-valid-until"
                      required
                      type="date"
                      min={new Date(Date.now() + 86400000)
                        .toISOString()
                        .slice(0, 10)}
                      value={form.validUntil}
                      onChange={(e) =>
                        setForm({ ...form, validUntil: e.target.value })
                      }
                      className="w-full h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#0f295c] focus:outline-none focus:ring-2 focus:ring-[#0f295c]/20"
                    />
                  </div>
                </div>

                {/* Footer */}
                <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50/80 px-6 py-3.5 shrink-0">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => setModalOpen(false)}
                    className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#0f295c] px-4 py-2 text-xs font-semibold text-white hover:bg-[#17397d] disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    {submitting ? "Saving..." : "Register Project"}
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
