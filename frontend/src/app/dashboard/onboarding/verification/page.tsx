"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Loader2, ShieldCheck, XCircle } from "lucide-react";
import { useDashboardUser } from "@/components/layout/DashboardShell";
import {
  OnboardingHeader,
  apiJson,
} from "@/components/onboarding/OnboardingHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";
import type {
  CloudProviderRecord,
  DepartmentRecord,
  OnboardingStatus,
  ProjectRecord,
} from "@/types/portal";

type EntityKind = "departments" | "projects" | "providers";

export default function VerificationQueuePage() {
  const { user } = useDashboardUser();
  const isAdmin =
    user.role === "MAHAIT_ADMIN" || user.role === "MAHAIT_REVIEWER";
  const isDeptApprover = user.role === "DEPT_APPROVING_AUTH";
  const canVerifyAny = isAdmin || isDeptApprover;

  const [departments, setDepartments] = useState<DepartmentRecord[]>([]);
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [providers, setProviders] = useState<CloudProviderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [dRes, pRes, cRes] = await Promise.all([
        isAdmin
          ? apiJson<{ departments: DepartmentRecord[] }>("/api/departments")
          : Promise.resolve({ departments: [] as DepartmentRecord[] }),
        apiJson<{ projects: ProjectRecord[] }>("/api/projects"),
        isAdmin
          ? apiJson<{ providers: CloudProviderRecord[] }>("/api/providers")
          : Promise.resolve({ providers: [] as CloudProviderRecord[] }),
      ]);
      setDepartments(
        (dRes.departments ?? []).filter(
          (x) => x.status === "PENDING" || x.status === "UNDER_REVIEW",
        ),
      );
      setProjects(
        (pRes.projects ?? []).filter(
          (x) => x.status === "PENDING" || x.status === "UNDER_REVIEW",
        ),
      );
      setProviders(
        (cRes.providers ?? []).filter(
          (x) => x.status === "PENDING" || x.status === "UNDER_REVIEW",
        ),
      );
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to load queue",
      });
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (canVerifyAny) loadAll();
  }, [canVerifyAny, loadAll]);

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
    setBusyKey(`${kind}:${id}`);
    setFeedback(null);
    try {
      await apiJson(`/api/${kind}/${id}/verify`, {
        method: "PATCH",
        body: JSON.stringify({ status, reviewedAt }),
      });
      setFeedback({
        type: "success",
        text: `${name} marked as ${status}.`,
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
            const busy = busyKey === `${kind}:${r.id}`;
            return (
              <li
                key={r.id}
                className="px-4 py-3 flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <div className="font-semibold text-sm text-slate-900">
                    {r.name}
                  </div>
                  <div className="text-xs font-mono text-slate-500">
                    {r.code}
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

      {loading ? (
        <div className="flex items-center justify-center py-12 text-sm text-slate-500 gap-2">
          <Loader2 className="w-4 h-4 animate-spin" />
          Loading pending approvals...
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
          <Section title="Pending Projects" kind="projects" rows={projects} />
          {isAdmin && (
            <Section
              title="Pending Cloud Providers (CSPs)"
              kind="providers"
              rows={providers}
            />
          )}
        </div>
      )}
    </div>
  );
}
