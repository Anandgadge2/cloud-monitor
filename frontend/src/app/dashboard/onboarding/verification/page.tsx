"use client";

import { can, canVisit } from "@/lib/access";

import React, { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Building2,
  CheckCircle2,
  Cloud,
  ExternalLink,
  Eye,
  FolderKanban,
  Loader2,
  RefreshCw,
  Search,
  ShieldCheck,
  X,
  XCircle,
} from "lucide-react";
import { useDashboardUser } from "@/components/layout/DashboardShell";
import {
  RowsPlaceholder,
  Retry,
  useResource,
} from "@/components/dashboard/queries";
import { OnboardingHeader } from "@/components/onboarding/OnboardingHeader";
import { KpiCard, KpiGrid } from "@/components/ui/KpiCard";
import { PageHelpBanner } from "@/components/ui/PageHelpBanner";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { toast } from "@/components/ui/ToastProvider";
import { apiFetch, apiUrl, openApiDocument } from "@/lib/api";
import { formatDate, formatINR } from "@/lib/utils";
import type {
  CloudProviderRecord,
  DepartmentRecord,
  OnboardingStatus,
  ProjectRecord,
} from "@/types/portal";

type EntityKind = "departments" | "projects" | "providers";
type TypeFilter = "ALL" | EntityKind;
type StatusFilter = "ALL" | "PENDING" | "UNDER_REVIEW";
type SortKey = "name" | "kind" | "status" | "createdAt";
type SortDir = "asc" | "desc";

const CSP_DOCS: Array<{
  key: keyof Pick<
    CloudProviderRecord,
    | "meityCertUrl"
    | "kycDocUrl"
    | "agreement"
    | "bankEvidence"
    | "securityCertificate"
    | "residencyDeclaration"
  >;
  label: string;
}> = [
  { key: "meityCertUrl", label: "MeitY Cert" },
  { key: "kycDocUrl", label: "KYC Docs" },
  { key: "agreement", label: "Agreement" },
  { key: "bankEvidence", label: "Bank Mandate" },
  { key: "securityCertificate", label: "Security Cert" },
  { key: "residencyDeclaration", label: "Data Residency" },
];

const KIND_META: Record<
  EntityKind,
  {
    label: string;
    badge: string;
    icon: React.ComponentType<{ className?: string }>;
  }
> = {
  departments: {
    label: "Department",
    badge: "bg-blue-50 text-blue-700 border-blue-200",
    icon: Building2,
  },
  projects: {
    label: "Project",
    badge: "bg-emerald-50 text-emerald-700 border-emerald-200",
    icon: FolderKanban,
  },
  providers: {
    label: "Cloud Provider",
    badge: "bg-amber-50 text-amber-800 border-amber-200",
    icon: Cloud,
  },
};

interface UnifiedRow {
  rowKey: string;
  kind: EntityKind;
  id: string;
  name: string;
  code: string;
  status: OnboardingStatus;
  createdAt?: string;
  updatedAt?: string;
  summary: string;
  secondary?: string;
  department?: DepartmentRecord;
  project?: ProjectRecord;
  provider?: CloudProviderRecord;
}

const isPendingStatus = (s: OnboardingStatus) =>
  s === "PENDING" || s === "UNDER_REVIEW";

export default function VerificationQueuePage() {
  const { user } = useDashboardUser();
  const canApproveDepartments = can(user, "departments:approve");
  const canApproveProjects = can(user, "projects:approve");
  const canApproveProviders = can(user, "providers:approve");

  const deptQuery = useResource<{ departments: DepartmentRecord[] }>(
    canApproveDepartments ? "/api/departments" : null,
  );
  const projQuery = useResource<{ projects: ProjectRecord[] }>(
    canApproveProjects ? "/api/projects" : null,
  );
  const cspQuery = useResource<{ providers: CloudProviderRecord[] }>(
    canApproveProviders ? "/api/providers?page=1&limit=100" : null,
  );

  const departments = useMemo(
    () => (deptQuery.data?.departments ?? []).filter((d) => isPendingStatus(d.status)),
    [deptQuery.data],
  );
  const projects = useMemo(
    () => (canApproveProjects ? projQuery.data?.projects ?? [] : []).filter((p) => isPendingStatus(p.status)),
    [projQuery.data, canApproveProjects],
  );
  const providers = useMemo(
    () => (cspQuery.data?.providers ?? []).filter((p) => isPendingStatus(p.status)),
    [cspQuery.data],
  );

  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("ALL");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [sortKey, setSortKey] = useState<SortKey>("createdAt");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const [refreshing, setRefreshing] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [remarksMap, setRemarksMap] = useState<Record<string, string>>({});
  const [selected, setSelected] = useState<UnifiedRow | null>(null);

  const loading =
    (canApproveDepartments && deptQuery.isPending) ||
    (canApproveProjects && projQuery.isPending) ||
    (canApproveProviders && cspQuery.isPending);

  const allRows = useMemo<UnifiedRow[]>(() => {
    const rows: UnifiedRow[] = [];
    if (canApproveDepartments) {
      for (const d of departments) {
        rows.push({
          rowKey: `departments:${d.id}`,
          kind: "departments",
          id: d.id,
          name: d.name,
          code: d.code,
          status: d.status,
          createdAt: d.createdAt,
          updatedAt: d.updatedAt,
          summary: `Budget: ${formatINR(d.allocatedBudget || 0)}`,
          secondary: d.gstin || d.nodalOfficerEmail || undefined,
          department: d,
        });
      }
    }
    for (const p of projects) {
      rows.push({
        rowKey: `projects:${p.id}`,
        kind: "projects",
        id: p.id,
        name: p.name,
        code: p.code,
        status: p.status,
        createdAt: p.createdAt,
        updatedAt: p.updatedAt,
        summary: `Budget: ${formatINR(p.sanctionedBudget || 0)}`,
        secondary: p.department?.name || p.ddoCode || undefined,
        project: p,
      });
    }
    if (canApproveProviders) {
      for (const p of providers) {
        const docsAttached = CSP_DOCS.filter((doc) => Boolean(p[doc.key])).length;
        rows.push({
          rowKey: `providers:${p.id}`,
          kind: "providers",
          id: p.id,
          name: p.name,
          code: p.code,
          status: p.status,
          createdAt: p.createdAt,
          updatedAt: p.updatedAt,
          summary: `MeitY: ${p.meityEmpanelmentNo || "—"}`,
          secondary: `${docsAttached}/6 docs attached`,
          provider: p,
        });
      }
    }
    return rows;
  }, [canApproveDepartments, canApproveProviders, departments, projects, providers]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = allRows.filter((r) => {
      if (typeFilter !== "ALL" && r.kind !== typeFilter) return false;
      if (statusFilter !== "ALL" && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.code.toLowerCase().includes(q) ||
        r.summary.toLowerCase().includes(q) ||
        (r.secondary || "").toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      let av = "";
      let bv = "";
      if (sortKey === "name") {
        av = a.name.toLowerCase();
        bv = b.name.toLowerCase();
      } else if (sortKey === "kind") {
        av = KIND_META[a.kind].label;
        bv = KIND_META[b.kind].label;
      } else if (sortKey === "status") {
        av = a.status;
        bv = b.status;
      } else {
        av = a.createdAt || "";
        bv = b.createdAt || "";
      }
      if (av < bv) return sortDir === "asc" ? -1 : 1;
      if (av > bv) return sortDir === "asc" ? 1 : -1;
      return 0;
    });
  }, [allRows, search, typeFilter, statusFilter, sortKey, sortDir]);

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

  const loadAll = async () => {
    setRefreshing(true);
    try {
      await Promise.all([
        canApproveDepartments ? deptQuery.refetch() : Promise.resolve(),
        canApproveProjects ? projQuery.refetch() : Promise.resolve(),
        canApproveProviders ? cspQuery.refetch() : Promise.resolve(),
      ]);
    } finally {
      setRefreshing(false);
    }
  };

  const act = async (
    row: UnifiedRow,
    status: "APPROVED" | "REJECTED",
  ) => {
    if (!can(user, `${row.kind}:approve`)) return;
    if (!row.updatedAt) {
      toast({
        type: "error",
        text: `Missing timestamp for ${row.name}. Refresh and try again.`,
      });
      return;
    }
    const actionKey = `${row.rowKey}:${status}`;
    const remarks = remarksMap[row.rowKey]?.trim();
    setBusyKey(actionKey);
    try {
      const res = await apiFetch(`/api/${row.kind}/${row.id}/verify`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status,
          reviewedAt: row.updatedAt,
          ...(remarks ? { remarks } : {}),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        toast({
          type: res.status === 403 ? "warning" : "error",
          text: json.error || `Request failed (${res.status})`,
        });
        return;
      }
      toast({
        type: "success",
        text: `${row.name} marked as ${status}.`,
      });
      setRemarksMap((prev) => {
        const next = { ...prev };
        delete next[row.rowKey];
        return next;
      });
      if (selected?.rowKey === row.rowKey) setSelected(null);
      await loadAll();
    } catch (err) {
      toast({
        type: "error",
        text: err instanceof Error ? err.message : "Verification action failed",
      });
    } finally {
      setBusyKey(null);
    }
  };

  if (!canVisit(user, "/dashboard/onboarding/verification")) {
    return (
      <div className="space-y-6">
        <OnboardingHeader
          title="Approvals Queue"
          subtitle="You do not have approval permissions."
        />
      </div>
    );
  }

  return (
    <div className="w-full space-y-5">
      <OnboardingHeader
        title="Approvals Queue"
        subtitle="Review and approve or reject newly submitted departments, projects, and CSPs."
        actions={
          <button
            type="button"
            disabled={refreshing}
            onClick={() => void loadAll()}
            className="inline-flex items-center gap-2 h-9 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-3.5 text-xs font-semibold text-slate-700 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
            Refresh Queue
          </button>
        }
      />

      <PageHelpBanner pageKey="verification" />

      {/* Shared KPI Strip */}
      <KpiGrid label="Pending approval counts" contained>
        <KpiCard
          label="Total Pending"
          value={allRows.length}
          sub="Awaiting verification"
          dot="bg-[#b94700]"
          icon={ShieldCheck}
          loading={loading}
          active={typeFilter === "ALL"}
          onClick={() => setTypeFilter("ALL")}
        />
        {canApproveDepartments && (
          <KpiCard
            label="Departments"
            value={departments.length}
            sub="Pending dept. reviews"
            dot="bg-blue-600"
            icon={Building2}
            loading={loading}
            active={typeFilter === "departments"}
            onClick={() => setTypeFilter("departments")}
          />
        )}
        {canApproveProjects && (
          <KpiCard
            label="Projects"
            value={projects.length}
            sub="Pending budget reviews"
            dot="bg-emerald-600"
            icon={FolderKanban}
            loading={loading}
            active={typeFilter === "projects"}
            onClick={() => setTypeFilter("projects")}
          />
        )}
        {canApproveProviders && (
          <KpiCard
            label="Cloud Providers"
            value={providers.length}
            sub="Pending KYC reviews"
            dot="bg-amber-500"
            icon={Cloud}
            loading={loading}
            active={typeFilter === "providers"}
            onClick={() => setTypeFilter("providers")}
          />
        )}
      </KpiGrid>

      {/* Search & Filter Bar */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, code, GSTIN, DDO, or MeitY no..."
            className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-200 bg-white text-xs text-[#190e09] shadow-xs focus:outline-none focus:ring-2 focus:ring-[#b94700]"
          />
        </div>

        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value as TypeFilter)}
          className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-700 shadow-xs"
        >
          <option value="ALL">All Types</option>
          {canApproveDepartments && <option value="departments">Departments</option>}
          {canApproveProjects && <option value="projects">Projects</option>}
          {canApproveProviders && <option value="providers">Cloud Providers</option>}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
          className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-700 shadow-xs"
        >
          <option value="ALL">All Pending Statuses</option>
          <option value="PENDING">Pending</option>
          <option value="UNDER_REVIEW">Under Review</option>
        </select>

        <span className="ml-auto text-xs font-medium text-slate-500 tabular-nums">
          Showing {filtered.length} of {allRows.length} pending
        </span>
      </div>

      {/* Unified Sortable Enterprise Table */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-5">
            <RowsPlaceholder rows={4} />
          </div>
        ) : (deptQuery.isError && canApproveDepartments) ||
          (projQuery.isError && canApproveProjects) ||
          (cspQuery.isError && canApproveProviders) ? (
          <div className="p-6 text-center">
            <Retry retry={() => void loadAll()} />
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center text-sm text-slate-500">
            <ShieldCheck className="w-9 h-9 text-emerald-500 mx-auto mb-2.5" />
            <div className="font-semibold text-slate-800">All caught up!</div>
            <p className="mt-1 text-xs text-slate-500">
              There are no matching pending approvals right now.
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
                      onClick={() => toggleSort("name")}
                      className="inline-flex items-center gap-1 hover:text-[#190e09] cursor-pointer"
                    >
                      Entity <SortIcon col="name" />
                    </button>
                  </th>
                  <th className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => toggleSort("kind")}
                      className="inline-flex items-center gap-1 hover:text-[#190e09] cursor-pointer"
                    >
                      Type <SortIcon col="kind" />
                    </button>
                  </th>
                  <th className="px-4 py-3">Key Details</th>
                  <th className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => toggleSort("createdAt")}
                      className="inline-flex items-center gap-1 hover:text-[#190e09] cursor-pointer"
                    >
                      Submitted <SortIcon col="createdAt" />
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
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((r, idx) => {
                  const meta = KIND_META[r.kind];
                  const KindIcon = meta.icon;
                  const approving = busyKey === `${r.rowKey}:APPROVED`;
                  const rejecting = busyKey === `${r.rowKey}:REJECTED`;
                  const isRowBusy = approving || rejecting;
                  return (
                    <tr
                      key={r.rowKey}
                      className="hover:bg-slate-50/70 transition-colors"
                    >
                      <td className="px-4 py-3 font-mono text-slate-500 tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-bold text-[#190e09]">{r.name}</div>
                        <div className="text-[11px] font-mono text-slate-500">
                          {r.code}
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${meta.badge}`}
                        >
                          <KindIcon className="w-3 h-3" />
                          {meta.label}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-800 whitespace-nowrap">
                          {r.summary}
                        </div>
                        {r.secondary && (
                          <div className="text-[11px] text-slate-500 truncate max-w-[220px]">
                            {r.secondary}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-600 whitespace-nowrap tabular-nums">
                        {r.createdAt ? formatDate(r.createdAt) : "—"}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <StatusBadge status={r.status} />
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelected(r)}
                            title="Inspect details & documents"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={isRowBusy}
                            onClick={() => void act(r, "APPROVED")}
                            className="inline-flex items-center gap-1 h-8 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 px-3 text-[11px] font-semibold text-white cursor-pointer"
                          >
                            {approving ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <CheckCircle2 className="w-3 h-3" />
                            )}
                            Approve
                          </button>
                          <button
                            type="button"
                            disabled={isRowBusy}
                            onClick={() => void act(r, "REJECTED")}
                            className="inline-flex items-center gap-1 h-8 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-50 px-3 text-[11px] font-semibold text-white cursor-pointer"
                          >
                            {rejecting ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <XCircle className="w-3 h-3" />
                            )}
                            Reject
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Inspection & Decision Modal */}
      {selected && can(user, `${selected.kind}:approve`) &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
            onClick={() => setSelected(null)}
          >
            <div
              role="dialog"
              aria-modal="true"
              className="w-full max-w-xl rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-6 py-4">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-bold text-slate-900">
                      {selected.name}
                    </h2>
                    <span className="font-mono text-[11px] font-semibold bg-slate-100 border border-slate-200 px-2 py-0.5 rounded">
                      {selected.code}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {KIND_META[selected.kind].label} · Submitted{" "}
                    {selected.createdAt ? formatDate(selected.createdAt) : "—"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 space-y-4 text-xs">
                <div className="grid sm:grid-cols-2 gap-3 rounded-xl bg-slate-50 border border-slate-200 p-4">
                  <div>
                    <div className="text-slate-500">Summary</div>
                    <div className="font-bold text-slate-900 mt-0.5">
                      {selected.summary}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Details</div>
                    <div className="font-semibold text-slate-900 mt-0.5">
                      {selected.secondary || "—"}
                    </div>
                  </div>
                  {selected.department && (
                    <>
                      <div>
                        <div className="text-slate-500">GSTIN</div>
                        <div className="font-mono font-semibold mt-0.5">
                          {selected.department.gstin || "—"}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-500">TAN</div>
                        <div className="font-mono font-semibold mt-0.5">
                          {selected.department.tan || "—"}
                        </div>
                      </div>
                    </>
                  )}
                  {selected.project && (
                    <>
                      <div>
                        <div className="text-slate-500">DDO Code</div>
                        <div className="font-mono font-semibold mt-0.5">
                          {selected.project.ddoCode || "—"}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-500">Budget Head</div>
                        <div className="font-mono font-semibold mt-0.5">
                          {selected.project.budgetHead || "—"}
                        </div>
                      </div>
                    </>
                  )}
                  {selected.provider && (
                    <>
                      <div>
                        <div className="text-slate-500">GSTIN / PAN</div>
                        <div className="font-mono font-semibold mt-0.5">
                          {selected.provider.gstin || "—"} / {selected.provider.pan || "—"}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-500">Agreement Expiry</div>
                        <div className="font-semibold mt-0.5">
                          {selected.provider.agreementExpiry
                            ? formatDate(selected.provider.agreementExpiry)
                            : "Missing"}
                        </div>
                      </div>
                    </>
                  )}
                </div>

                {selected.provider && (
                  <div className="space-y-2">
                    <div className="font-semibold text-slate-700">
                      Compliance Documents (6)
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {CSP_DOCS.map((doc) => {
                        const url = selected.provider?.[doc.key];
                        if (!url) {
                          return (
                            <span
                              key={doc.key}
                              className="rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-medium text-rose-700"
                            >
                              {doc.label}: Missing
                            </span>
                          );
                        }
                        return (
                          <a
                            key={doc.key}
                            href={apiUrl(url)}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => {
                              e.preventDefault();
                              void openApiDocument(url).catch((err) => {
                                toast({
                                  type: "error",
                                  text:
                                    err instanceof Error
                                      ? err.message
                                      : "Unable to open document.",
                                });
                              });
                            }}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white hover:bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-[#0f295c]"
                          >
                            {doc.label}
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Reviewer Remarks (optional)
                  </label>
                  <input
                    value={remarksMap[selected.rowKey] ?? ""}
                    onChange={(e) =>
                      setRemarksMap((prev) => ({
                        ...prev,
                        [selected.rowKey]: e.target.value,
                      }))
                    }
                    placeholder="Optional note recorded in the immutable audit log..."
                    className="w-full h-10 rounded-lg border border-slate-300 px-3 text-xs focus:outline-none focus:ring-2 focus:ring-[#b94700]"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    disabled={Boolean(busyKey)}
                    onClick={() => void act(selected, "REJECTED")}
                    className="inline-flex items-center gap-1.5 h-9 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-50 px-4 text-xs font-semibold text-white cursor-pointer"
                  >
                    {busyKey === `${selected.rowKey}:REJECTED` ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <XCircle className="w-3.5 h-3.5" />
                    )}
                    Reject
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(busyKey)}
                    onClick={() => void act(selected, "APPROVED")}
                    className="inline-flex items-center gap-1.5 h-9 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 px-4 text-xs font-semibold text-white cursor-pointer"
                  >
                    {busyKey === `${selected.rowKey}:APPROVED` ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    )}
                    Approve
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
