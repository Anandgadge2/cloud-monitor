"use client";

import React, { useMemo, useState } from "react";
import {
  CheckCircle2,
  ExternalLink,
  Info,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { useDashboardUser } from "@/components/layout/DashboardShell";
import {
  RowsPlaceholder,
  Retry,
  useResource,
} from "@/components/dashboard/queries";
import {
  OnboardingHeader,
  apiJson,
} from "@/components/onboarding/OnboardingHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { apiFetch, apiUrl } from "@/lib/api";
import { formatDate } from "@/lib/utils";
import type {
  CloudProviderRecord,
  DepartmentRecord,
  OnboardingStatus,
  ProjectRecord,
} from "@/types/portal";

type EntityKind = "departments" | "projects" | "providers";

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

export default function VerificationQueuePage() {
  const { user } = useDashboardUser();
  const isAdmin =
    user.role === "MAHAIT_ADMIN" || user.role === "MAHAIT_REVIEWER";
  const isDeptApprover = user.role === "DEPT_APPROVING_AUTH";
  const canVerifyAny = isAdmin || isDeptApprover;

  const [remarksMap, setRemarksMap] = useState<Record<string, string>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);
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

  const departments = useMemo(
    () =>
      (deptQuery.data?.departments ?? []).filter(
        (x) => x.status === "PENDING" || x.status === "UNDER_REVIEW",
      ),
    [deptQuery.data],
  );
  const projects = useMemo(
    () =>
      (projQuery.data?.projects ?? []).filter(
        (x) => x.status === "PENDING" || x.status === "UNDER_REVIEW",
      ),
    [projQuery.data],
  );
  const providers = useMemo(
    () =>
      (cspQuery.data?.providers ?? []).filter(
        (x) => x.status === "PENDING" || x.status === "UNDER_REVIEW",
      ),
    [cspQuery.data],
  );
  const loading =
    (isAdmin && (deptQuery.isPending || cspQuery.isPending)) ||
    projQuery.isPending;

  const loadAll = async () => {
    await Promise.all([
      isAdmin ? deptQuery.refetch() : Promise.resolve(),
      projQuery.refetch(),
      isAdmin ? cspQuery.refetch() : Promise.resolve(),
    ]);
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

  const totalPending =
    departments.length + projects.length + providers.length;

  const Section = ({
    title,
    kind,
    rows,
  }: {
    title: string;
    kind: EntityKind;
    rows: Array<{
      id: string;
      name: string;
      code: string;
      status: OnboardingStatus;
      updatedAt?: string;
      ddoCode?: string | null;
      budgetHead?: string | null;
      validUntil?: string | null;
      provider?: CloudProviderRecord;
    }>;
  }) => (
    <div className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-sm">
      <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
        <h2 className="text-sm font-bold text-slate-900">{title}</h2>
        <span className="text-xs font-semibold text-slate-600">
          {rows.length} pending
        </span>
      </div>
      {rows.length === 0 ? (
        <div className="px-4 py-6 text-xs text-slate-500">
          No pending records.
        </div>
      ) : (
        <ul className="divide-y divide-slate-100">
          {rows.map((r) => {
            const rowKey = `${kind}:${r.id}`;
            const busy = busyKey === rowKey;
            const prov = r.provider;
            const isAgreementExpired = prov?.agreementExpiry
              ? new Date(prov.agreementExpiry) < new Date()
              : false;
            return (
              <li key={r.id} className="px-4 py-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="font-semibold text-sm text-slate-900">
                      {r.name}
                    </div>
                    <div className="text-xs font-mono text-slate-500">
                      {r.code}
                      {r.ddoCode ? ` • DDO: ${r.ddoCode}` : ""}
                      {r.budgetHead ? ` • Head: ${r.budgetHead}` : ""}
                      {r.validUntil
                        ? ` • Valid until: ${formatDate(r.validUntil)}`
                        : ""}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={r.status} />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        act(kind, r.id, "APPROVED", r.name, r.updatedAt)
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Approve
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        act(kind, r.id, "REJECTED", r.name, r.updatedAt)
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Reject
                    </button>
                  </div>
                </div>

                {prov && (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2.5 text-xs">
                    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                      <div>
                        <span className="text-slate-500">PAN:</span>{" "}
                        <span className="font-mono font-semibold text-slate-800">
                          {prov.pan || "Missing"}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500">GSTIN:</span>{" "}
                        <span className="font-mono font-semibold text-slate-800">
                          {prov.gstin || "Missing"}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500">MeitY No:</span>{" "}
                        <span className="font-mono font-semibold text-slate-800">
                          {prov.meityEmpanelmentNo}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500">Agreement Expiry:</span>{" "}
                        <span
                          className={`font-semibold ${
                            !prov.agreementExpiry || isAgreementExpired
                              ? "text-rose-600"
                              : "text-slate-800"
                          }`}
                        >
                          {prov.agreementExpiry
                            ? `${formatDate(prov.agreementExpiry)}${isAgreementExpired ? " (Expired)" : ""}`
                            : "Missing"}
                        </span>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2 pt-1">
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
                            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0f295c] hover:bg-slate-100"
                          >
                            {doc.label}
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <input
                    value={remarksMap[rowKey] ?? ""}
                    onChange={(e) =>
                      setRemarksMap((prev) => ({
                        ...prev,
                        [rowKey]: e.target.value,
                      }))
                    }
                    placeholder="Optional reviewer remarks (recorded in audit log on approve/reject)..."
                    className="w-full max-w-lg rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );

  return (
    <div className="space-y-6">
      <OnboardingHeader
        title="Approvals Queue"
        subtitle={
          isAdmin
            ? "Review and approve or reject newly submitted departments, projects, and CSPs."
            : "Review and approve or reject pending projects for your department."
        }
      />

      <div className="flex items-start gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-xs text-blue-900">
        <Info className="w-4 h-4 shrink-0 mt-0.5 text-blue-600" />
        <span>
          <strong>Maker-Checker Policy:</strong> A different officer must
          approve a record created or submitted by another user. Self-approval
          is blocked by the server (403).
        </span>
      </div>

      {feedback && (
        <div
          className={`rounded-lg border px-4 py-3 text-sm ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : feedback.type === "warning"
                ? "border-amber-300 bg-amber-50 text-amber-900"
                : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <RowsPlaceholder rows={4} />
        </div>
      ) : (deptQuery.isError && isAdmin) ||
        projQuery.isError ||
        (cspQuery.isError && isAdmin) ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-center">
          <Retry retry={() => void loadAll()} />
        </div>
      ) : totalPending === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          <ShieldCheck className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
          All caught up! No pending onboarding approvals.
        </div>
      ) : (
        <div className="space-y-4">
          {isAdmin && (
            <Section
              title="Pending Departments"
              kind="departments"
              rows={departments}
            />
          )}
          <Section
            title="Pending Projects"
            kind="projects"
            rows={projects.map((p) => ({
              id: p.id,
              name: p.name,
              code: p.code,
              status: p.status,
              updatedAt: p.updatedAt,
              ddoCode: p.ddoCode,
              budgetHead: p.budgetHead,
              validUntil: p.validUntil,
            }))}
          />
          {isAdmin && (
            <Section
              title="Pending Cloud Providers (CSPs)"
              kind="providers"
              rows={providers.map((p) => ({
                id: p.id,
                name: p.name,
                code: p.code,
                status: p.status,
                updatedAt: p.updatedAt,
                provider: p,
              }))}
            />
          )}
        </div>
      )}
    </div>
  );
}
