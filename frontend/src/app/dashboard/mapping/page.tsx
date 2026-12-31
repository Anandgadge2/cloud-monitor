"use client";

import { can } from "@/lib/access";
import React, { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  FolderKanban,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useDashboardUser } from "@/components/layout/DashboardShell";
import {
  Retry,
  RowsPlaceholder,
  useResource,
} from "@/components/dashboard/queries";
import { RoleBadge } from "@/components/ui/StatusBadge";
import { KpiCard, KpiGrid } from "@/components/ui/KpiCard";
import { toast } from "@/components/ui/ToastProvider";
import { apiFetch } from "@/lib/api";
import { sanitizeInteger } from "@/lib/validation";
import type { Role } from "@/types/portal";

type AssignmentStatus = "ACTIVE" | "ON_HOLD" | "COMPLETED" | "RELEASED";
type SortKey = "project" | "officer" | "allocation" | "status";
type SortDir = "asc" | "desc";

interface MappingRecord {
  id: string;
  projectId: string;
  userId: string;
  isLead: boolean;
  responsibilities: string;
  allocationPercent: number;
  userTotalAllocation: number;
  status: AssignmentStatus;
  startDate: string;
  endDate?: string | null;
  project: {
    id: string;
    code: string;
    name: string;
    status: string;
    departmentId: string;
    department?: { id: string; code: string; name: string };
  };
  user: {
    id: string;
    name: string;
    email: string;
    role: Role;
    isActive: boolean;
    departmentId?: string | null;
  };
}

interface ProjectOption {
  id: string;
  code: string;
  name: string;
  departmentId: string;
  status: string;
}

type UserOption = Pick<MappingRecord["user"], "id" | "name" | "role" | "departmentId">;

const STATUS_STYLE: Record<AssignmentStatus, string> = {
  ACTIVE: "bg-emerald-50 text-emerald-700 border-emerald-200",
  ON_HOLD: "bg-amber-50 text-amber-800 border-amber-200",
  COMPLETED: "bg-blue-50 text-blue-700 border-blue-200",
  RELEASED: "bg-slate-100 text-slate-500 border-slate-200",
};

export default function ProjectMappingPage() {
  const t = useTranslations("roles");
  const { user } = useDashboardUser();
  const canEdit = can(user, "mappings:manage");

  const mappingsQuery = useResource<{
    mappings: MappingRecord[];
    officers: UserOption[];
    userAllocationTotals: Record<string, number>;
  }>(can(user, "mappings:read", "mappings:manage") ? "/api/mappings" : null);
  const projectsQuery = useResource<{ projects: ProjectOption[] }>(
    canEdit ? "/api/projects?view=options" : null,
  );


  const mappings = useMemo(
    () => mappingsQuery.data?.mappings ?? [],
    [mappingsQuery.data],
  );
  const totals = useMemo(
    () => mappingsQuery.data?.userAllocationTotals ?? {},
    [mappingsQuery.data],
  );
  const projectOptions = useMemo(
    () => projectsQuery.data?.projects ?? [],
    [projectsQuery.data],
  );
  const userOptions = useMemo(
    () => mappingsQuery.data?.officers ?? [],
    [mappingsQuery.data],
  );

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | AssignmentStatus>("ALL");
  const [sortKey, setSortKey] = useState<SortKey>("project");
  const [sortDir, setSortDir] = useState<SortDir>("asc");

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<MappingRecord | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const [form, setForm] = useState({
    projectId: "",
    userId: "",
    allocationPercent: "50",
    responsibilities: "",
    isLead: false,
    status: "ACTIVE" as AssignmentStatus,
    endDate: "",
  });

  const selectedDepartment = projectOptions.find(p => p.id === form.projectId)?.departmentId;
  const [deleteTarget, setDeleteTarget] = useState<MappingRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const openAdd = () => {
    setEditing(null);
    setModalError(null);
    setForm({
      projectId: projectOptions[0]?.id ?? "",
      userId: userOptions.find(u => u.departmentId === projectOptions[0]?.departmentId)?.id ?? "",
      allocationPercent: "50",
      responsibilities: "",
      isLead: false,
      status: "ACTIVE",
      endDate: "",
    });
    setModalOpen(true);
  };

  const openEdit = (m: MappingRecord) => {
    setEditing(m);
    setModalError(null);
    setForm({
      projectId: m.projectId,
      userId: m.userId,
      allocationPercent: String(m.allocationPercent),
      responsibilities: m.responsibilities,
      isLead: m.isLead,
      status: m.status,
      endDate: m.endDate ? m.endDate.slice(0, 10) : "",
    });
    setModalOpen(true);
  };

  const closeModal = () => {
    if (submitting) return;
    setModalOpen(false);
    setEditing(null);
    setModalError(null);
  };

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSortKey(key);
      setSortDir("asc");
    }
  };

  const SortIcon = ({ col }: { col: SortKey }) => {
    if (sortKey !== col) return <ArrowUpDown className="w-3 h-3 text-slate-300" />;
    return sortDir === "asc" ? (
      <ArrowUp className="w-3 h-3 text-[#b94700]" />
    ) : (
      <ArrowDown className="w-3 h-3 text-[#b94700]" />
    );
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = mappings.filter((m) => {
      if (statusFilter !== "ALL" && m.status !== statusFilter) return false;
      if (!q) return true;
      return (
        m.project.name.toLowerCase().includes(q) ||
        m.project.code.toLowerCase().includes(q) ||
        m.user.name.toLowerCase().includes(q) ||
        m.user.email.toLowerCase().includes(q) ||
        m.responsibilities.toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      let av: string | number = "";
      let bv: string | number = "";
      if (sortKey === "project") {
        av = a.project.name.toLowerCase();
        bv = b.project.name.toLowerCase();
      } else if (sortKey === "officer") {
        av = a.user.name.toLowerCase();
        bv = b.user.name.toLowerCase();
      } else if (sortKey === "allocation") {
        av = a.allocationPercent;
        bv = b.allocationPercent;
      } else {
        av = a.status;
        bv = b.status;
      }
      if (av < bv) return sortDir === "asc" ? -1 : 1;
      if (av > bv) return sortDir === "asc" ? 1 : -1;
      return 0;
    });
  }, [mappings, search, statusFilter, sortKey, sortDir]);

  const overAllocatedOfficers = Object.values(totals).filter((v) => v > 100).length;
  const activeCount = mappings.filter((m) => m.status === "ACTIVE").length;
  const leadCount = mappings.filter((m) => m.isLead && m.status === "ACTIVE").length;

  // Live preview of allocation when creating/editing
  const selectedUserId = editing ? editing.userId : form.userId;
  const currentOtherAllocation =
    (totals[selectedUserId] ?? 0) -
    (editing && editing.status === "ACTIVE" ? editing.allocationPercent : 0);
  const projectedAllocation =
    form.status === "ACTIVE"
      ? currentOtherAllocation + (Number(form.allocationPercent) || 0)
      : currentOtherAllocation;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);
    const alloc = Number(form.allocationPercent);
    if (!alloc || alloc < 1 || alloc > 100) {
      setModalError("Allocation must be between 1% and 100%.");
      return;
    }
    if (form.responsibilities.trim().length < 2) {
      setModalError("Enter brief responsibilities (at least 2 characters).");
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch(
        editing ? `/api/mappings/${editing.id}` : "/api/mappings",
        {
          method: editing ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            editing
              ? {
                  allocationPercent: alloc,
                  responsibilities: form.responsibilities.trim(),
                  isLead: form.isLead,
                  status: form.status,
                  endDate: form.endDate || null,
                }
              : {
                  projectId: form.projectId,
                  userId: form.userId,
                  allocationPercent: alloc,
                  responsibilities: form.responsibilities.trim(),
                  isLead: form.isLead,
                  endDate: form.endDate || null,
                },
          ),
        },
      );
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setModalError(json?.error || `Failed to save mapping (${res.status}).`);
        return;
      }

      if (json.data?.overAllocated) {
        toast({
          type: "warning",
          text: `Saved! Note: Officer is now over-allocated (${json.data.totalAllocation}% total).`,
        });
      } else {
        toast({
          type: "success",
          text: editing
            ? "Project assignment updated."
            : "Officer mapped to project successfully.",
        });
      }
      closeModal();
      await mappingsQuery.refetch();
    } catch {
      setModalError("Network error while saving mapping.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await apiFetch(`/api/mappings/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        toast({
          type: "error",
          text: json?.error || `Unable to remove mapping (${res.status}).`,
        });
        return;
      }
      toast({
        type: "success",
        text: `Removed ${deleteTarget.user.name} from ${deleteTarget.project.code}.`,
      });
      setDeleteTarget(null);
      await mappingsQuery.refetch();
    } catch {
      toast({ type: "error", text: "Network error while removing mapping." });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="w-full space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#190e09] flex items-center gap-2.5">
            <FolderKanban className="w-6 h-6 text-[#b94700]" />
            Project Mapping
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Assign officers to projects with allocation percentages. Nodal Officers only see projects mapped to them here.
          </p>
        </div>

        {canEdit && (
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-2 h-10 rounded-lg bg-[#140b07] hover:bg-[#3a2013] px-4 text-xs font-semibold text-white shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Map Officer
          </button>
        )}
      </div>

      {/* KPI Strip (shared KpiGrid/KpiCard component) */}
      <KpiGrid label="Project mapping metrics" contained>
        <KpiCard
          label="Total Mappings"
          value={mappings.length}
          sub="Officer-project links"
          dot="bg-[#b94700]"
          icon={FolderKanban}
          loading={mappingsQuery.isPending}
          active={statusFilter === "ALL"}
          onClick={() => setStatusFilter("ALL")}
        />
        <KpiCard
          label="Active Assignments"
          value={activeCount}
          sub="Currently mapped"
          dot="bg-emerald-600"
          loading={mappingsQuery.isPending}
          active={statusFilter === "ACTIVE"}
          onClick={() => setStatusFilter("ACTIVE")}
        />
        <KpiCard
          label="Project Leads"
          value={leadCount}
          sub="Primary owners"
          dot="bg-indigo-600"
          loading={mappingsQuery.isPending}
        />
        <KpiCard
          label="Over-Allocated (>100%)"
          value={overAllocatedOfficers}
          sub="Needs workload review"
          dot="bg-rose-600"
          icon={AlertTriangle}
          loading={mappingsQuery.isPending}
        />
      </KpiGrid>

      {/* Search & Filter */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search project, officer, email, or role..."
            className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-200 bg-white text-xs text-[#190e09] shadow-xs focus:outline-none focus:ring-2 focus:ring-[#b94700]"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) =>
            setStatusFilter(e.target.value as "ALL" | AssignmentStatus)
          }
          className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-700 shadow-xs"
        >
          <option value="ALL">All Statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="ON_HOLD">On Hold</option>
          <option value="COMPLETED">Completed</option>
          <option value="RELEASED">Released</option>
        </select>

        <span className="ml-auto text-xs font-medium text-slate-500 tabular-nums">
          Showing {filtered.length} of {mappings.length}
        </span>
      </div>

      {/* Table */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        {mappingsQuery.isPending ? (
          <div className="p-5">
            <RowsPlaceholder rows={4} />
          </div>
        ) : mappingsQuery.isError ? (
          <div className="p-6 text-center">
            <Retry retry={() => void mappingsQuery.refetch()} />
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <FolderKanban className="w-8 h-8 text-slate-300 mx-auto" />
            <div className="text-sm font-semibold text-slate-700">
              No project mappings yet
            </div>
            <p className="text-xs text-slate-500">
              Click <strong>Map Officer</strong> to assign officers to projects with allocation percentages.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500 whitespace-nowrap">
                <tr>
                  <th className="px-4 py-3 w-16">Sr. No.</th>
                  <th className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => toggleSort("project")}
                      className="inline-flex items-center gap-1 hover:text-[#190e09] cursor-pointer"
                    >
                      Project <SortIcon col="project" />
                    </button>
                  </th>
                  <th className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => toggleSort("officer")}
                      className="inline-flex items-center gap-1 hover:text-[#190e09] cursor-pointer"
                    >
                      Officer <SortIcon col="officer" />
                    </button>
                  </th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => toggleSort("allocation")}
                      className="inline-flex items-center gap-1 hover:text-[#190e09] cursor-pointer"
                    >
                      Allocation <SortIcon col="allocation" />
                    </button>
                  </th>
                  <th className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => toggleSort("status")}
                      className="inline-flex items-center gap-1 hover:text-[#190e09] cursor-pointer"
                    >
                      Status <SortIcon col="status" />
                    </button>
                  </th>
                  {canEdit && <th className="px-4 py-3 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((m, idx) => {
                  const over = m.userTotalAllocation > 100 && m.status === "ACTIVE";
                  return (
                    <tr key={m.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-4 py-3 font-mono text-slate-500 tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-[#190e09] flex items-center gap-1.5">
                          <span>{m.project.name}</span>
                          {m.isLead && (
                            <span className="rounded bg-indigo-50 border border-indigo-200 px-1.5 py-0.5 text-[10px] font-bold text-indigo-700">
                              Lead
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500">
                          {m.project.code}
                          {m.project.department?.name
                            ? ` · ${m.project.department.name}`
                            : ""}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-[#190e09]">
                          {m.user.name}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500">
                          {m.user.email}
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <RoleBadge role={m.user.role} light />
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-[#190e09]">
                            {m.allocationPercent}%
                          </span>
                          {over && (
                            <span
                              title={`Total active allocation: ${m.userTotalAllocation}%`}
                              className="inline-flex items-center gap-1 rounded-full bg-rose-50 border border-rose-200 px-2 py-0.5 text-[10px] font-bold text-rose-700"
                            >
                              <AlertTriangle className="w-3 h-3" />
                              Total {m.userTotalAllocation}%
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${STATUS_STYLE[m.status]}`}
                        >
                          {m.status.replace("_", " ")}
                        </span>
                      </td>
                      {canEdit && (
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEdit(m)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer"
                            >
                              <Pencil className="w-3 h-3" />
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(m)}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              Remove
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Mapping Modal */}
      {canEdit && modalOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
            onClick={closeModal}
          >
            <div
              role="dialog"
              aria-modal="true"
              className="w-full max-w-lg rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-6 py-4">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    {editing ? "Edit Project Mapping" : "Map Officer to Project"}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Assign workload % and responsibilities. Multiple officers can share a project.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={closeModal}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="p-6 space-y-4">
                {modalError && (
                  <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
                    {modalError}
                  </div>
                )}

                {!editing && (
                  <div className="grid sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Project *
                      </label>
                      <select
                        required
                        value={form.projectId}
                        onChange={(e) =>
                          setForm({ ...form, projectId: e.target.value, userId: "" })
                        }
                        className="w-full h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
                      >
                        <option value="">Select Project</option>
                        {projectOptions.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.code} — {p.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Officer *
                      </label>
                      <select
                        required
                        value={form.userId}
                        onChange={(e) =>
                          setForm({ ...form, userId: e.target.value })
                        }
                        className="w-full h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
                      >
                        <option value="">Select Officer</option>
                        {userOptions.filter(u => u.departmentId === selectedDepartment).map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.name} ({t(u.role)})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}

                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Allocation % (1–100) *
                    </label>
                    <input
                      required
                      type="text"
                      inputMode="numeric"
                      maxLength={3}
                      value={form.allocationPercent}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          allocationPercent: sanitizeInteger(e.target.value, 3),
                        })
                      }
                      className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      End Date (optional)
                    </label>
                    <input
                      type="date"
                      value={form.endDate}
                      onChange={(e) =>
                        setForm({ ...form, endDate: e.target.value })
                      }
                      className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm"
                    />
                  </div>
                </div>

                {selectedUserId && projectedAllocation > 100 && (
                  <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                    <span>
                      <strong>Over-allocation warning:</strong> This officer will be at{" "}
                      <strong>{projectedAllocation}%</strong> total active workload across projects.
                    </span>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Responsibilities *
                  </label>
                  <input
                    required
                    maxLength={500}
                    value={form.responsibilities}
                    onChange={(e) =>
                      setForm({ ...form, responsibilities: e.target.value })
                    }
                    placeholder="e.g. Cloud BoQ preparation & invoice receipt confirmation"
                    className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.isLead}
                      onChange={(e) =>
                        setForm({ ...form, isLead: e.target.checked })
                      }
                      className="h-4 w-4 rounded border-slate-300 text-[#b94700]"
                    />
                    Project Lead
                  </label>

                  {editing && (
                    <select
                      value={form.status}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          status: e.target.value as AssignmentStatus,
                        })
                      }
                      className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs"
                    >
                      <option value="ACTIVE">Active</option>
                      <option value="ON_HOLD">On Hold</option>
                      <option value="COMPLETED">Completed</option>
                      <option value="RELEASED">Released</option>
                    </select>
                  )}
                </div>

                <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={closeModal}
                    className="h-10 rounded-lg border border-slate-300 px-4 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-2 h-10 rounded-lg bg-[#140b07] hover:bg-[#3a2013] disabled:opacity-60 px-5 text-xs font-semibold text-white cursor-pointer"
                  >
                    {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    {editing ? "Save Changes" : "Map Officer"}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body,
        )}

      {/* Delete Confirmation */}
      {canEdit && deleteTarget &&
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
                  Remove Project Mapping?
                </h2>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Unmap <strong>{deleteTarget.user.name}</strong> from{" "}
                  <strong>{deleteTarget.project.code}</strong> ({deleteTarget.project.name})?
                  If they are a Nodal Officer, they will immediately lose access to this project.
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
                  Remove
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
