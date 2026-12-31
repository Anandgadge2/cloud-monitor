"use client";

import { can, canVisit } from "@/lib/access";

import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  CheckCircle2,
  Clock,
  FolderKanban,
  IndianRupee,
  Info,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useToastFeedback } from "@/components/ui/ToastProvider";
import { useDashboardUser } from "@/components/layout/DashboardShell";
import { Retry, useResource } from "@/components/dashboard/queries";
import { TableSkeleton } from "@/components/ui/Skeleton";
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
import {
  inputErrorClass,
  sanitizeCode,
  sanitizeDecimal,
  validateCode,
  validateDate,
  validateFutureDate,
  validateMoney,
  validateText,
} from "@/lib/validation";
import type {
  DepartmentRecord,
  OnboardingStatus,
  ProjectRecord,
} from "@/types/portal";

export default function ProjectsOnboardingPage() {
  const { user } = useDashboardUser();
  const canView = canVisit(user, "/dashboard/onboarding/projects");
  const canCreate = can(user, "projects:manage");
  const canDelete = can(user, "projects:delete");

  const projQuery = useResource<{ projects: ProjectRecord[] }>(canView ? "/api/projects" : null);
  const deptQuery = useResource<{ departments: DepartmentRecord[] }>(
    canCreate ? "/api/departments?view=options" : null,
  );
  const projects = useMemo(
    () => projQuery.data?.projects ?? [],
    [projQuery.data],
  );
  const departments = useMemo(
    () => deptQuery.data?.departments ?? Array.from(new Map(
      projects.flatMap(p => p.department ? [[p.department.id, p.department] as const] : []),
    ).values()),
    [deptQuery.data, projects],
  );
  const loading = projQuery.isPending;
  const [search, setSearch] = useState("");
  const [deptFilter, setDeptFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | OnboardingStatus>(
    "ALL",
  );
  const [feedback, setFeedback] = useToastFeedback();

  const [modalOpen, setModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<ProjectRecord | null>(
    null,
  );
  const [selectedProject, setSelectedProject] = useState<ProjectRecord | null>(
    null,
  );
  const [deleteTarget, setDeleteTarget] = useState<ProjectRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const handleConfirmDelete = async () => {
    if (!canDelete || !deleteTarget) return;
    setDeleting(true);
    try {
      const data = await apiJson<{
        deleted?: boolean;
        archived?: boolean;
        message?: string;
      }>(`/api/projects/${deleteTarget.id}`, { method: "DELETE" });
      setFeedback({
        type: data?.archived ? "warning" : "success",
        text: data?.archived
          ? data?.message || `"${deleteTarget.name}" was archived.`
          : `Deleted project "${deleteTarget.name}" (${deleteTarget.code}).`,
      });
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to delete project",
      });
    } finally {
      setDeleting(false);
    }
  };
  const [modalError, setModalError] = useState<string | null>(null);
  const [submittedOnce, setSubmittedOnce] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    departmentId: user.departmentId || "",
    code: "",
    name: "",
    nameMr: "",
    sanctionedBudget: "",
    budgetHead: "",
    ddoCode: "",
    validUntil: "",
    description: "",
  });

  const closeModal = () => {
    setModalOpen(false);
    setEditingProject(null);
    setModalError(null);
    setSubmittedOnce(false);
  };

  const resetForm = () => {
    setSubmittedOnce(false);
    setForm({
      departmentId: user.departmentId || departments[0]?.id || "",
      code: "",
      name: "",
      nameMr: "",
      sanctionedBudget: "",
      budgetHead: "",
      ddoCode: "",
      validUntil: "",
      description: "",
    });
  };

  const openEdit = (p: ProjectRecord) => {
    setSelectedProject(null);
    setEditingProject(p);
    setModalError(null);
    setSubmittedOnce(false);
    setForm({
      departmentId: p.departmentId || user.departmentId || "",
      code: p.code || "",
      name: p.name || "",
      nameMr: p.nameMr || "",
      sanctionedBudget: p.sanctionedBudget ? String(p.sanctionedBudget) : "",
      budgetHead: p.budgetHead || "",
      ddoCode: p.ddoCode || "",
      validUntil: p.validUntil
        ? new Date(p.validUntil).toISOString().slice(0, 10)
        : "",
      description: p.description || "",
    });
    setModalOpen(true);
  };

  useEffect(() => {
    if (!modalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !submitting) closeModal();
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
    await Promise.all([projQuery.refetch(), canCreate && deptQuery.refetch()]);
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

  const fieldErrors = useMemo(
    () => ({
      departmentId: form.departmentId ? null : "Please select a department.",
      code: validateCode(form.code, { required: true, label: "Project code" }),
      sanctionedBudget: validateMoney(form.sanctionedBudget, {
        required: true,
        allowZero: false,
        label: "Sanctioned budget",
      }),
      name: validateText(form.name, {
        required: true,
        label: "Project name",
        minLen: 2,
        maxLen: 200,
      }),
      nameMr: validateText(form.nameMr, {
        required: false,
        label: "Marathi name",
        minLen: 1,
        maxLen: 200,
      }),
      budgetHead: validateText(form.budgetHead, {
        required: true,
        label: "Budget head",
        minLen: 2,
        maxLen: 120,
      }),
      ddoCode: validateText(form.ddoCode, {
        required: true,
        label: "DDO code",
        minLen: 2,
        maxLen: 80,
      }),
      validUntil: editingProject
        ? validateDate(form.validUntil, "Valid Until", true)
        : validateFutureDate(form.validUntil, "Valid Until", true),
    }),
    [form, editingProject],
  );

  const showFieldError = (key: keyof typeof fieldErrors) => {
    if (!fieldErrors[key]) return null;
    if (submittedOnce) return fieldErrors[key];
    return form[key].trim() ? fieldErrors[key] : null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canCreate) return;
    setSubmittedOnce(true);
    setFeedback(null);
    setModalError(null);

    const firstIssue = Object.values(fieldErrors).find(Boolean);
    if (firstIssue) {
      setModalError(`Please fix the highlighted fields: ${firstIssue}`);
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        departmentId: form.departmentId,
        code: form.code.trim().toUpperCase(),
        name: form.name.trim(),
        nameMr: form.nameMr.trim() || (editingProject ? null : undefined),
        sanctionedBudget: form.sanctionedBudget.trim(),
        budgetHead: form.budgetHead.trim() || undefined,
        ddoCode: form.ddoCode.trim() || undefined,
        validUntil: form.validUntil || undefined,
        description:
          form.description.trim() || (editingProject ? null : undefined),
      };
      if (editingProject) {
        await apiJson(`/api/projects/${editingProject.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        setFeedback({
          type: "success",
          text: `Updated project "${form.name.trim()}" (${form.code.trim().toUpperCase()}).`,
        });
      } else {
        const res = await apiJson<{ autoApproved?: boolean }>("/api/projects", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setFeedback({
          type: "success",
          text: res?.autoApproved
            ? `Registered & auto-approved "${form.name.trim()}" (${form.code.trim().toUpperCase()}) — single-user department.`
            : `Registered "${form.name.trim()}" (${form.code.trim().toUpperCase()}) — sent to Approvals Queue.`,
        });
      }
      closeModal();
      resetForm();
      await loadData();
    } catch (err) {
      setModalError(
        err instanceof Error
          ? err.message
          : editingProject
            ? "Failed to update project"
            : "Failed to register project",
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

  if (!canView) return null;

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
                setEditingProject(null);
                setModalError(null);
                resetForm();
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
          <TableSkeleton rows={5} cols={6} showToolbar={false} className="border-0 rounded-none" />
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
                <th className="px-4 py-3 text-center w-28">Actions</th>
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
                      <div className="inline-flex items-center gap-1.5">
                        {canCreate && (
                          <button
                            type="button"
                            onClick={() => openEdit(p)}
                            aria-label={`Edit details for ${p.name}`}
                            title={`Edit ${p.name}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:border-[#b94700] hover:bg-orange-50 hover:text-[#b94700] transition-colors cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <ViewEyeButton
                          onClick={() => setSelectedProject(p)}
                          label={`View details for ${p.name}`}
                        />
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(p)}
                            aria-label={`Delete ${p.name}`}
                            title={`Delete ${p.name}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rose-200 bg-white text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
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
        footer={
          selectedProject && canCreate ? (
            <button
              type="button"
              onClick={() => openEdit(selectedProject)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#b94700] px-4 py-2 text-xs font-semibold text-white hover:bg-[#8f3800] transition-colors cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" />
              Edit Project
            </button>
          ) : undefined
        }
      />

      {/* Modal */}
      {canCreate && modalOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/55 backdrop-blur-[2px] p-4 sm:p-6"
            onClick={() => {
              if (!submitting) closeModal();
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
                      {editingProject ? "Edit Project" : "Register Project"}
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {editingProject
                        ? `Update project details for ${editingProject.code}.`
                        : "Link a new cloud project to an approved department."}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Close dialog"
                  disabled={submitting}
                  onClick={closeModal}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50 transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Scrollable Form */}
              <form
                onSubmit={handleSubmit}
                noValidate
                className="flex min-h-0 flex-1 flex-col"
              >
                <div className="flex-1 overflow-y-auto overflow-x-hidden px-6 py-5 space-y-4">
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
                      aria-invalid={Boolean(showFieldError("departmentId"))}
                      onChange={(e) =>
                        setForm({ ...form, departmentId: e.target.value })
                      }
                      className={inputErrorClass(
                        Boolean(showFieldError("departmentId")),
                        "w-full h-10 rounded-lg border bg-white px-3 text-sm text-slate-900",
                      )}
                    >
                      <option value="">Select Department</option>
                      {deptQuery.data?.departments.map((d) => (
                        <option
                          key={d.id}
                          value={d.id}
                          disabled={
                            d.status !== "APPROVED" &&
                            d.id !== editingProject?.departmentId
                          }
                        >
                          {d.name} ({d.code})
                          {d.status !== "APPROVED" ? ` — ${d.status}` : ""}
                        </option>
                      ))}
                    </select>
                    {showFieldError("departmentId") && (
                      <p className="mt-1 text-[11px] font-medium text-rose-600">
                        {showFieldError("departmentId")}
                      </p>
                    )}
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
                        maxLength={50}
                        value={form.code}
                        aria-invalid={Boolean(showFieldError("code"))}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            code: sanitizeCode(e.target.value),
                          })
                        }
                        placeholder="KISAN-CLOUD"
                        className={inputErrorClass(
                          Boolean(showFieldError("code")),
                          "w-full h-10 rounded-lg border bg-white px-3 text-sm font-mono uppercase text-slate-900 placeholder:text-slate-400",
                        )}
                      />
                      {showFieldError("code") && (
                        <p className="mt-1 text-[11px] font-medium text-rose-600">
                          {showFieldError("code")}
                        </p>
                      )}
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
                        type="text"
                        inputMode="decimal"
                        value={form.sanctionedBudget}
                        aria-invalid={Boolean(
                          showFieldError("sanctionedBudget"),
                        )}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            sanctionedBudget: sanitizeDecimal(
                              e.target.value,
                              2,
                              14,
                            ),
                          })
                        }
                        placeholder="1000000"
                        className={inputErrorClass(
                          Boolean(showFieldError("sanctionedBudget")),
                          "w-full h-10 rounded-lg border bg-white px-3 text-sm tabular-nums text-slate-900 placeholder:text-slate-400",
                        )}
                      />
                      {showFieldError("sanctionedBudget") && (
                        <p className="mt-1 text-[11px] font-medium text-rose-600">
                          {showFieldError("sanctionedBudget")}
                        </p>
                      )}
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
                      maxLength={200}
                      value={form.name}
                      aria-invalid={Boolean(showFieldError("name"))}
                      onChange={(e) =>
                        setForm({ ...form, name: e.target.value })
                      }
                      placeholder="MahaKisan Portal Modernization"
                      className={inputErrorClass(
                        Boolean(showFieldError("name")),
                        "w-full h-10 rounded-lg border bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400",
                      )}
                    />
                    {showFieldError("name") && (
                      <p className="mt-1 text-[11px] font-medium text-rose-600">
                        {showFieldError("name")}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="proj-name-mr"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Marathi Name{" "}
                      <span className="font-normal text-slate-400">
                        (optional)
                      </span>
                    </label>
                    <input
                      id="proj-name-mr"
                      maxLength={200}
                      value={form.nameMr}
                      aria-invalid={Boolean(showFieldError("nameMr"))}
                      onChange={(e) =>
                        setForm({ ...form, nameMr: e.target.value })
                      }
                      placeholder="महाकिसान पोर्टल आधुनिकीकरण"
                      className={inputErrorClass(
                        Boolean(showFieldError("nameMr")),
                        "w-full h-10 rounded-lg border bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400",
                      )}
                    />
                    {showFieldError("nameMr") && (
                      <p className="mt-1 text-[11px] font-medium text-rose-600">
                        {showFieldError("nameMr")}
                      </p>
                    )}
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="proj-budget-head"
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 mb-1.5"
                      >
                        <span>
                          Budget Head <span className="text-rose-600">*</span>
                        </span>
                        <span
                          className="group relative inline-flex items-center text-slate-400 hover:text-[#b94700] cursor-help"
                          tabIndex={0}
                          aria-label="Treasury Head of Account breakdown"
                        >
                          <Info className="w-3.5 h-3.5" aria-hidden="true" />
                          <span className="hidden group-hover:block group-focus:block pointer-events-none absolute left-0 bottom-full mb-2 w-60 rounded-lg bg-[#140b07] text-white text-[11px] font-normal leading-relaxed p-2.5 shadow-lg z-30">
                            <span className="block font-semibold text-[#ffb37b] mb-1">
                              Treasury Head of Account
                            </span>
                            <span className="block font-mono">
                              2401 — Major Head (dept/sector)
                            </span>
                            <span className="block font-mono">
                              00 — Sub-Major Head
                            </span>
                            <span className="block font-mono">
                              101 — Minor Head (scheme/activity)
                            </span>
                          </span>
                        </span>
                      </label>
                      <input
                        id="proj-budget-head"
                        required
                        maxLength={120}
                        value={form.budgetHead}
                        aria-invalid={Boolean(showFieldError("budgetHead"))}
                        onChange={(e) =>
                          setForm({ ...form, budgetHead: e.target.value })
                        }
                        placeholder="2401-00-101"
                        className={inputErrorClass(
                          Boolean(showFieldError("budgetHead")),
                          "w-full h-10 rounded-lg border bg-white px-3 text-sm font-mono text-slate-900 placeholder:text-slate-400",
                        )}
                      />
                      {showFieldError("budgetHead") && (
                        <p className="mt-1 text-[11px] font-medium text-rose-600">
                          {showFieldError("budgetHead")}
                        </p>
                      )}
                    </div>
                    <div>
                      <label
                        htmlFor="proj-ddo-code"
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 mb-1.5"
                      >
                        <span>
                          DDO Code <span className="text-rose-600">*</span>
                        </span>
                        <span
                          className="group relative inline-flex items-center text-slate-400 hover:text-[#b94700] cursor-help"
                          tabIndex={0}
                          aria-label="DDO Code explanation"
                        >
                          <Info className="w-3.5 h-3.5" aria-hidden="true" />
                          <span className="hidden group-hover:block group-focus:block pointer-events-none absolute right-0 sm:left-0 bottom-full mb-2 w-56 rounded-lg bg-[#140b07] text-white text-[11px] font-normal leading-relaxed p-2.5 shadow-lg z-30">
                            Drawing &amp; Disbursing Officer code issued by the treasury (e.g. <span className="font-mono">DDO-1029</span>).
                          </span>
                        </span>
                      </label>
                      <input
                        id="proj-ddo-code"
                        required
                        maxLength={80}
                        value={form.ddoCode}
                        aria-invalid={Boolean(showFieldError("ddoCode"))}
                        onChange={(e) =>
                          setForm({ ...form, ddoCode: sanitizeCode(e.target.value, 80) })
                        }
                        placeholder="DDO-1029"
                        className={inputErrorClass(
                          Boolean(showFieldError("ddoCode")),
                          "w-full h-10 rounded-lg border bg-white px-3 text-sm font-mono uppercase text-slate-900 placeholder:text-slate-400",
                        )}
                      />
                      {showFieldError("ddoCode") && (
                        <p className="mt-1 text-[11px] font-medium text-rose-600">
                          {showFieldError("ddoCode")}
                        </p>
                      )}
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
                      min={
                        editingProject
                          ? undefined
                          : new Date(Date.now() + 86400000)
                              .toISOString()
                              .slice(0, 10)
                      }
                      value={form.validUntil}
                      aria-invalid={Boolean(showFieldError("validUntil"))}
                      onChange={(e) =>
                        setForm({ ...form, validUntil: e.target.value })
                      }
                      className={inputErrorClass(
                        Boolean(showFieldError("validUntil")),
                        "w-full h-10 rounded-lg border bg-white px-3 text-sm text-slate-900",
                      )}
                    />
                    {showFieldError("validUntil") && (
                      <p className="mt-1 text-[11px] font-medium text-rose-600">
                        {showFieldError("validUntil")}
                      </p>
                    )}
                  </div>
                </div>

                {/* Footer */}
                <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50/80 px-6 py-3.5 shrink-0">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={closeModal}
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
                    {submitting
                      ? "Saving..."
                      : editingProject
                        ? "Save Changes"
                        : "Register Project"}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body,
        )}
      {canDelete && deleteTarget &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
            onClick={() => !deleting && setDeleteTarget(null)}
          >
            <div
              role="dialog"
              aria-modal="true"
              className="w-full max-w-md rounded-2xl bg-white shadow-2xl border border-slate-200 p-6 space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="space-y-1">
                <h2 className="text-base font-bold text-slate-900">
                  Delete Project?
                </h2>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Are you sure you want to delete{" "}
                  <strong>{deleteTarget.name}</strong> ({deleteTarget.code})? If
                  this project has linked requisitions, it will be safely
                  archived (Suspended) to preserve audit history.
                </p>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => setDeleteTarget(null)}
                  className="h-9 rounded-lg border border-slate-300 px-4 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={handleConfirmDelete}
                  className="inline-flex items-center gap-1.5 h-9 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-60 px-4 text-xs font-semibold text-white cursor-pointer"
                >
                  {deleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Delete / Archive
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
