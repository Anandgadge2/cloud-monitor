"use client";

import React, { useMemo, useState } from "react";
import {
  Building2,
  CheckCircle2,
  Clock,
  Cloud,
  ExternalLink,
  FolderKanban,
  Info,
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

interface QueueRow {
  id: string;
  name: string;
  code: string;
  status: OnboardingStatus;
  updatedAt?: string;
  createdAt?: string;
  // Department fields
  allocatedBudget?: string;
  gstin?: string | null;
  tan?: string | null;
  nodalOfficerEmail?: string | null;
  // Project fields
  departmentName?: string | null;
  sanctionedBudget?: string;
  ddoCode?: string | null;
  budgetHead?: string | null;
  validUntil?: string | null;
  // Provider fields
  provider?: CloudProviderRecord;
}

export default function VerificationQueuePage() {
  const { user } = useDashboardUser();
  const isAdmin =
    user.role === "MAHAIT_ADMIN" || user.role === "MAHAIT_REVIEWER";
  const isDeptApprover = user.role === "DEPT_APPROVING_AUTH";
  const canVerifyAny = isAdmin || isDeptApprover;

  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("ALL");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [remarksMap, setRemarksMap] = useState<Record<string, string>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error" | "warning";
    text: string;
  } | null>(null);

  const deptQuery = useResource<{ departments: DepartmentRecord[] }>(
    canVerifyAny && isAdmin ? "/api/departments" : null,
  );
  const projQuery = useResource<{ projects: ProjectRecord[] }>(
    canVerifyAny ? "/api/projects" : null,
  );
  const cspQuery = useResource<{ providers: CloudProviderRecord[] }>(
    canVerifyAny && isAdmin ? "/api/providers?page=1&limit=100" : null,
  );

  const allDepartments = useMemo(
    () =>
      (deptQuery.data?.departments ?? []).filter(
        (x) => x.status === "PENDING" || x.status === "UNDER_REVIEW",
      ),
    [deptQuery.data],
  );
  const allProjects = useMemo(
    () =>
      (projQuery.data?.projects ?? []).filter(
        (x) => x.status === "PENDING" || x.status === "UNDER_REVIEW",
      ),
    [projQuery.data],
  );
  const allProviders = useMemo(
    () =>
      (cspQuery.data?.providers ?? []).filter(
        (x) => x.status === "PENDING" || x.status === "UNDER_REVIEW",
      ),
    [cspQuery.data],
  );

  const matchesFilters = (name: string, code: string, status: OnboardingStatus, extra = "") => {
    if (statusFilter !== "ALL" && status !== statusFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return `${name} ${code} ${extra}`.toLowerCase().includes(q);
  };

  const departments = useMemo(
    () =>
      allDepartments.filter((d) =>
        matchesFilters(
          d.name,
          d.code,
          d.status,
          `${d.gstin ?? ""} ${d.tan ?? ""} ${d.nodalOfficerEmail ?? ""}`,
        ),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [allDepartments, search, statusFilter],
  );

  const projects = useMemo(
    () =>
      allProjects.filter((p) =>
        matchesFilters(
          p.name,
          p.code,
          p.status,
          `${p.department?.name ?? ""} ${p.ddoCode ?? ""} ${p.budgetHead ?? ""}`,
        ),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [allProjects, search, statusFilter],
  );

  const providers = useMemo(
    () =>
      allProviders.filter((p) =>
        matchesFilters(
          p.name,
          p.code,
          p.status,
          `${p.meityEmpanelmentNo} ${p.platform ?? ""} ${p.gstin ?? ""} ${p.pan ?? ""}`,
        ),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [allProviders, search, statusFilter],
  );

  const loading =
    (isAdmin && (deptQuery.isPending || cspQuery.isPending)) ||
    projQuery.isPending;

  const totalPendingAll =
    allDepartments.length + allProjects.length + allProviders.length;
  const visibleCount =
    (typeFilter === "ALL" || typeFilter === "departments"
      ? departments.length
      : 0) +
    (typeFilter === "ALL" || typeFilter === "projects" ? projects.length : 0) +
    (typeFilter === "ALL" || typeFilter === "providers" ? providers.length : 0);

  const loadAll = async () => {
    setRefreshing(true);
    try {
      await Promise.all([
        isAdmin ? deptQuery.refetch() : Promise.resolve(),
        projQuery.refetch(),
        isAdmin ? cspQuery.refetch() : Promise.resolve(),
      ]);
    } finally {
      setRefreshing(false);
    }
  };

  const act = async (
    kind: EntityKind,
    id: string,
    status: "APPROVED" | "REJECTED",
    name: string,
    reviewedAt?: string,
  ) => {
    if (!reviewedAt) {
      setFeedback({
        type: "error",
        text: `Missing timestamp for ${name}. Refresh the page and try again.`,
      });
      return;
    }
    const rowKey = `${kind}:${id}`;
    const remarks = remarksMap[rowKey]?.trim();
    setBusyKey(rowKey);
    setFeedback(null);
    try {
      const res = await apiFetch(`/api/${kind}/${id}/verify`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status,
          reviewedAt,
          ...(remarks ? { remarks } : {}),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        if (res.status === 403) {
          setFeedback({
            type: "warning",
            text:
              json.error ||
              "Maker-checker policy: A different officer must approve a record created by another user.",
          });
          return;
        }
        throw new Error(json.error || `Request failed (${res.status})`);
      }
      setFeedback({
        type: "success",
        text: `${name} marked as ${status}.`,
      });
      setRemarksMap((prev) => {
        const next = { ...prev };
        delete next[rowKey];
        return next;
      });
      await loadAll();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Verification action failed",
      });
    } finally {
      setBusyKey(null);
    }
  };

  if (!canVerifyAny) {
    return (
      <div className="space-y-6">
        <OnboardingHeader
          title="Approvals Queue"
          subtitle="Restricted to MahaIT Administrators, Technical Reviewers, and Department Approving Authorities."
        />
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
          You do not have permission to verify onboarding submissions.
        </div>
      </div>
    );
  }

  const renderSection = (
    title: string,
    kind: EntityKind,
    Icon: React.ComponentType<{ className?: string }>,
    rows: QueueRow[],
  ) => {
    if (typeFilter !== "ALL" && typeFilter !== kind) return null;
    return (
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-xs">
        <div className="px-5 py-3.5 bg-slate-50/90 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Icon className="w-4 h-4 text-[#0f295c]" />
            <h2 className="text-sm font-bold text-slate-900">{title}</h2>
          </div>
          <span
            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums ${
              rows.length > 0
                ? "bg-amber-50 text-amber-800 border border-amber-200"
                : "bg-slate-100 text-slate-500 border border-slate-200"
            }`}
          >
            {rows.length} pending
          </span>
        </div>

        {rows.length === 0 ? (
          <div className="px-5 py-8 text-center text-xs text-slate-500">
            No matching pending records in this queue.
          </div>
        ) : (
          <ul className="divide-y divide-slate-200/80">
            {rows.map((r) => {
              const rowKey = `${kind}:${r.id}`;
              const busy = busyKey === rowKey;
              const prov = r.provider;
              const isAgreementExpired = prov?.agreementExpiry
                ? new Date(prov.agreementExpiry) < new Date()
                : false;

              const chips: Array<{ label: string; value: string; mono?: boolean; alert?: boolean }> = [];
              if (kind === "departments") {
                if (r.allocatedBudget !== undefined)
                  chips.push({ label: "Allocated Budget", value: formatINR(r.allocatedBudget) });
                if (r.gstin) chips.push({ label: "GSTIN", value: r.gstin, mono: true });
                if (r.tan) chips.push({ label: "TAN", value: r.tan, mono: true });
                if (r.nodalOfficerEmail)
                  chips.push({ label: "Nodal Officer", value: r.nodalOfficerEmail });
              } else if (kind === "projects") {
                if (r.departmentName)
                  chips.push({ label: "Department", value: r.departmentName });
                if (r.sanctionedBudget !== undefined)
                  chips.push({ label: "Sanctioned Budget", value: formatINR(r.sanctionedBudget) });
                if (r.ddoCode) chips.push({ label: "DDO Code", value: r.ddoCode, mono: true });
                if (r.budgetHead)
                  chips.push({ label: "Budget Head", value: r.budgetHead, mono: true });
                if (r.validUntil)
                  chips.push({
                    label: "Valid Until",
                    value: formatDate(r.validUntil),
                    alert: new Date(r.validUntil) < new Date(),
                  });
              }

              return (
                <li key={r.id} className="p-5 space-y-4 hover:bg-slate-50/40 transition-colors">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-bold text-base text-slate-900 leading-snug">
                          {r.name}
                        </h3>
                        <span className="inline-flex items-center rounded-md bg-slate-100 border border-slate-200 px-2 py-0.5 text-[11px] font-mono font-semibold text-slate-700">
                          {r.code}
                        </span>
                        <StatusBadge status={r.status} />
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                        {r.createdAt && (
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5 text-slate-400" />
                            Submitted {formatDate(r.createdAt)}
                          </span>
                        )}
                        {r.updatedAt && (
                          <span className="tabular-nums">
                            Last updated {formatDate(r.updatedAt)}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          act(kind, r.id, "APPROVED", r.name, r.updatedAt)
                        }
                        className="inline-flex items-center justify-center gap-1.5 h-9 rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 transition-colors cursor-pointer"
                      >
                        {busy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        )}
                        Approve
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          act(kind, r.id, "REJECTED", r.name, r.updatedAt)
                        }
                        className="inline-flex items-center justify-center gap-1.5 h-9 rounded-lg bg-rose-600 px-4 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50 transition-colors cursor-pointer"
                      >
                        {busy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <XCircle className="w-3.5 h-3.5" />
                        )}
                        Reject
                      </button>
                    </div>
                  </div>

                  {chips.length > 0 && (
                    <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4 rounded-xl border border-slate-200/80 bg-slate-50/70 px-4 py-3 text-xs">
                      {chips.map((chip) => (
                        <div key={chip.label} className="min-w-0">
                          <div className="text-[11px] font-medium text-slate-500">
                            {chip.label}
                          </div>
                          <div
                            className={`mt-0.5 font-semibold truncate ${
                              chip.mono ? "font-mono" : ""
                            } ${chip.alert ? "text-rose-600" : "text-slate-900"}`}
                          >
                            {chip.value}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {prov && (
                    <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 space-y-3 text-xs">
                      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        <div>
                          <div className="text-[11px] font-medium text-slate-500">PAN</div>
                          <div className="mt-0.5 font-mono font-semibold text-slate-900">
                            {prov.pan || "Missing"}
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] font-medium text-slate-500">GSTIN</div>
                          <div className="mt-0.5 font-mono font-semibold text-slate-900">
                            {prov.gstin || "Missing"}
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] font-medium text-slate-500">
                            MeitY Empanelment
                          </div>
                          <div className="mt-0.5 font-mono font-semibold text-slate-900">
                            {prov.meityEmpanelmentNo}
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] font-medium text-slate-500">
                            Agreement Expiry
                          </div>
                          <div
                            className={`mt-0.5 font-semibold ${
                              !prov.agreementExpiry || isAgreementExpired
                                ? "text-rose-600"
                                : "text-slate-900"
                            }`}
                          >
                            {prov.agreementExpiry
                              ? `${formatDate(prov.agreementExpiry)}${isAgreementExpired ? " (Expired)" : ""}`
                              : "Missing"}
                          </div>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-200/70">
                        {CSP_DOCS.map((doc) => {
                          const url = prov[doc.key];
                          if (!url) {
                            return (
                              <span
                                key={doc.key}
                                className="inline-flex items-center rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-medium text-rose-700"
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
                                  setFeedback({
                                    type: "error",
                                    text:
                                      err instanceof Error
                                        ? err.message
                                        : "Unable to open document.",
                                  });
                                });
                              }}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0f295c] hover:bg-slate-100 transition-colors"
                            >
                              {doc.label}
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 pt-2 border-t border-slate-100">
                    <label
                      htmlFor={`remarks-${rowKey}`}
                      className="text-xs font-semibold text-slate-600 shrink-0"
                    >
                      Reviewer Remarks
                    </label>
                    <input
                      id={`remarks-${rowKey}`}
                      value={remarksMap[rowKey] ?? ""}
                      onChange={(e) =>
                        setRemarksMap((prev) => ({
                          ...prev,
                          [rowKey]: e.target.value,
                        }))
                      }
                      placeholder="Optional note recorded in the immutable audit log on approve or reject..."
                      className="flex-1 h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0f295c] focus:outline-none focus:ring-2 focus:ring-[#0f295c]/20"
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    );
  };

  return (
    <div className="space-y-6">
      <OnboardingHeader
        title="Approvals Queue"
        subtitle={
          isAdmin
            ? "Review and approve or reject newly submitted departments, projects, and CSPs."
            : "Review and approve or reject pending projects for your department."
        }
        actions={
          <button
            type="button"
            disabled={refreshing || loading}
            onClick={() => void loadAll()}
            className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition-colors cursor-pointer"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`}
            />
            Refresh Queue
          </button>
        }
      />

      <PageHelpBanner pageKey="verification" />

      <div className="flex items-start gap-2.5 rounded-xl border border-blue-200 bg-blue-50/80 px-4 py-3 text-xs text-blue-900">
        <Info className="w-4 h-4 shrink-0 mt-0.5 text-blue-600" />
        <span>
          <strong>Maker-Checker Policy:</strong> A different officer must
          approve a record created or submitted by another user. Self-approval
          is blocked by the server (403).
        </span>
      </div>

      {feedback && (
        <div
          role="alert"
          className={`flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : feedback.type === "warning"
                ? "border-amber-300 bg-amber-50 text-amber-900"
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
      <KpiGrid label="Pending approval counts">
        <KpiCard
          label="Total Pending"
          value={totalPendingAll}
          sub="Awaiting verification"
          dot="bg-[#b94700]"
          icon={ShieldCheck}
          loading={loading}
          onClick={() => setTypeFilter("ALL")}
          active={typeFilter === "ALL"}
        />
        {isAdmin && (
          <KpiCard
            label="Departments"
            value={allDepartments.length}
            sub="Pending dept. reviews"
            dot="bg-indigo-600"
            icon={Building2}
            loading={loading}
            onClick={() =>
              setTypeFilter(typeFilter === "departments" ? "ALL" : "departments")
            }
            active={typeFilter === "departments"}
          />
        )}
        <KpiCard
          label="Projects"
          value={allProjects.length}
          sub="Pending budget reviews"
          dot="bg-emerald-600"
          icon={FolderKanban}
          loading={loading}
          onClick={() =>
            setTypeFilter(typeFilter === "projects" ? "ALL" : "projects")
          }
          active={typeFilter === "projects"}
        />
        {isAdmin && (
          <KpiCard
            label="Cloud Providers"
            value={allProviders.length}
            sub="Pending KYC reviews"
            dot="bg-amber-500"
            icon={Cloud}
            loading={loading}
            onClick={() =>
              setTypeFilter(typeFilter === "providers" ? "ALL" : "providers")
            }
            active={typeFilter === "providers"}
          />
        )}
      </KpiGrid>

      {/* Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, code, GSTIN, DDO, or MeitY no..."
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

          {isAdmin && (
            <select
              aria-label="Filter by entity type"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as TypeFilter)}
              className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-700 focus:border-[#0f295c] focus:outline-none focus:ring-2 focus:ring-[#0f295c]/20"
            >
              <option value="ALL">All Types</option>
              <option value="departments">Departments</option>
              <option value="projects">Projects</option>
              <option value="providers">Cloud Providers</option>
            </select>
          )}

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
            className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-700 focus:border-[#0f295c] focus:outline-none focus:ring-2 focus:ring-[#0f295c]/20"
          >
            <option value="ALL">All Pending Statuses</option>
            <option value="PENDING">Pending</option>
            <option value="UNDER_REVIEW">Under Review</option>
          </select>
        </div>

        <span className="text-xs font-medium text-slate-500 tabular-nums shrink-0">
          Showing {visibleCount} of {totalPendingAll} pending
        </span>
      </div>

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <RowsPlaceholder rows={4} />
        </div>
      ) : (deptQuery.isError && isAdmin) ||
        projQuery.isError ||
        (cspQuery.isError && isAdmin) ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-center">
          <Retry retry={() => void loadAll()} />
        </div>
      ) : totalPendingAll === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-500">
          <ShieldCheck className="w-9 h-9 text-emerald-500 mx-auto mb-2.5" />
          <div className="font-semibold text-slate-800">All caught up!</div>
          <p className="mt-1 text-xs text-slate-500">
            There are no pending onboarding approvals right now.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {isAdmin &&
            renderSection(
              "Pending Departments",
              "departments",
              Building2,
              departments.map((d) => ({
                id: d.id,
                name: d.name,
                code: d.code,
                status: d.status,
                createdAt: d.createdAt,
                updatedAt: d.updatedAt,
                allocatedBudget: d.allocatedBudget,
                gstin: d.gstin,
                tan: d.tan,
                nodalOfficerEmail: d.nodalOfficerEmail,
              })),
            )}
          {renderSection(
            "Pending Projects",
            "projects",
            FolderKanban,
            projects.map((p) => ({
              id: p.id,
              name: p.name,
              code: p.code,
              status: p.status,
              createdAt: p.createdAt,
              updatedAt: p.updatedAt,
              departmentName: p.department?.name,
              sanctionedBudget: p.sanctionedBudget,
              ddoCode: p.ddoCode,
              budgetHead: p.budgetHead,
              validUntil: p.validUntil,
            })),
          )}
          {isAdmin &&
            renderSection(
              "Pending Cloud Providers (CSPs)",
              "providers",
              Cloud,
              providers.map((p) => ({
                id: p.id,
                name: p.name,
                code: p.code,
                status: p.status,
                createdAt: p.createdAt,
                updatedAt: p.updatedAt,
                provider: p,
              })),
            )}
        </div>
      )}
    </div>
  );
}
