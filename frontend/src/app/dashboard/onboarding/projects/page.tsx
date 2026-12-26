"use client";

import React, { useMemo, useState } from "react";
import { FolderKanban, Plus, Search, X } from "lucide-react";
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
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to register project",
      });
    } finally {
      setSubmitting(false);
    }
  };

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
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0f295c] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#17397d] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Register Project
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

      {/* Toolbar */}
      <div className="flex flex-wrap gap-3 items-center">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search project code or name..."
            className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm"
          />
        </div>
        <select
          value={deptFilter}
          onChange={(e) => setDeptFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
        >
          <option value="ALL">All Departments</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name} ({d.code})
            </option>
          ))}
        </select>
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
                <th className="px-4 py-3 text-left">Project</th>
                <th className="px-4 py-3 text-left">Department</th>
                <th className="px-4 py-3 text-left">DDO Code</th>
                <th className="px-4 py-3 text-left">Budget Head</th>
                <th className="px-4 py-3 text-left">Valid Until</th>
                <th className="px-4 py-3 text-left">Budget Utilization</th>
                <th className="px-4 py-3 text-left">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pager.items.map((p) => {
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
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">
                        {p.name}
                      </div>
                      <div className="text-xs font-mono text-slate-500">
                        {p.code}
                      </div>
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
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
      {pager.controls}

      {/* Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-slate-900">
                Register Project
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 rounded hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Department *
                </label>
                <select
                  required
                  value={form.departmentId}
                  onChange={(e) =>
                    setForm({ ...form, departmentId: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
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
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Project Code *
                  </label>
                  <input
                    required
                    value={form.code}
                    onChange={(e) =>
                      setForm({ ...form, code: e.target.value.toUpperCase() })
                    }
                    placeholder="KISAN-CLOUD"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Sanctioned Budget (INR) *
                  </label>
                  <input
                    required
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={form.sanctionedBudget}
                    onChange={(e) =>
                      setForm({ ...form, sanctionedBudget: e.target.value })
                    }
                    placeholder="1000000"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Project Name *
                </label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="MahaKisan Portal Modernization"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Budget Head *
                  </label>
                  <input
                    required
                    value={form.budgetHead}
                    onChange={(e) =>
                      setForm({ ...form, budgetHead: e.target.value })
                    }
                    placeholder="2401-00-101"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    DDO Code *
                  </label>
                  <input
                    required
                    value={form.ddoCode}
                    onChange={(e) =>
                      setForm({ ...form, ddoCode: e.target.value })
                    }
                    placeholder="DDO-1029"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Valid Until *
                </label>
                <input
                  required
                  type="date"
                  min={new Date(Date.now() + 86400000).toISOString().slice(0, 10)}
                  value={form.validUntil}
                  onChange={(e) =>
                    setForm({ ...form, validUntil: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3">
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
                  {submitting ? "Saving..." : "Register Project"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
