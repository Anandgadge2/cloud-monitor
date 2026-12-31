"use client";

import type { AuthUser } from "@/types/portal";
import { can } from "@/lib/access";
import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRightLeft,
  Loader2,
} from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { useResource } from "@/components/dashboard/queries";
import { apiFetch } from "@/lib/api";
import { formatDate } from "@/lib/utils";
import type {
  OfficeRecord,
  WorkReassignmentRecord,
  WorkTaskRecord,
} from "@/types/portal";
import { WORKLOAD_STYLES, type OfficerRecord } from "./types";

export function OfficeWorkloadTab({
  user,
  offices,
  officers,
  mr,
  onMutated,
}: {
  user: AuthUser;
  offices: OfficeRecord[];
  officers: OfficerRecord[];
  mr: boolean;
  onMutated: () => void;
}) {
  const canReassign = can(user, "office:reassign");

  const tasksQuery = useResource<{ tasks: WorkTaskRecord[] }>("/api/office/tasks");
  const historyQuery = useResource<{ reassignments: WorkReassignmentRecord[] }>("/api/office/reassignments");

  const [scopeView, setScopeView] = useState<"officer" | "office" | "project">("officer");
  const [reassignOpen, setReassignOpen] = useState(false);
  const [selectedTask, setSelectedTask] = useState<WorkTaskRecord | null>(null);
  const [toOfficerId, setToOfficerId] = useState("");
  const [reason, setReason] = useState("");
  const [effectiveDate, setEffectiveDate] = useState(new Date().toISOString().slice(0, 10));
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const tasks = useMemo(() => tasksQuery.data?.tasks ?? [], [tasksQuery.data]);
  const openTasks = useMemo(() => tasks.filter((t) => t.status !== "COMPLETED"), [tasks]);
  const overAllocated = useMemo(() => officers.filter((o) => o.workload.isOverAllocated), [officers]);

  const officeRollup = useMemo(() => {
    return offices.map((off) => {
      const members = officers.filter((o) => o.officeId === off.id);
      const avgAlloc = members.length
        ? Math.round(members.reduce((s, m) => s + (m.workload.allocationPercent ?? 0), 0) / members.length)
        : 0;
      const openCount = members.reduce((s, m) => s + (m.metrics.openTasks ?? 0), 0);
      const overdueCount = members.reduce((s, m) => s + (m.metrics.overdueTasks ?? 0), 0);
      const activeProj = new Set(members.flatMap((m) => m.projects.map((p) => p.id))).size;
      const hasOverAlloc = members.some((m) => m.workload.isOverAllocated);
      return { off, members: members.length, avgAlloc, openCount, overdueCount, activeProj, hasOverAlloc };
    });
  }, [offices, officers]);

  const projectRollup = useMemo(() => {
    const map = new Map<string, { code: string; name: string; officers: number; openTasks: number; overdueTasks: number }>();
    officers.forEach((o) => {
      o.projects.forEach((p) => {
        if (!map.has(p.id)) map.set(p.id, { code: p.code, name: p.name, officers: 0, openTasks: 0, overdueTasks: 0 });
        map.get(p.id)!.officers += 1;
      });
    });
    openTasks.forEach((t) => {
      if (t.projectId && map.has(t.projectId)) {
        map.get(t.projectId)!.openTasks += 1;
        if (t.dueDate && new Date(t.dueDate).getTime() < Date.now()) {
          map.get(t.projectId)!.overdueTasks += 1;
        }
      }
    });
    return Array.from(map.values());
  }, [officers, openTasks]);

  const handleReassign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTask) return;
    setSaving(true);
    setFeedback(null);
    try {
      const res = await apiFetch("/api/office/reassign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entityType: "TASK",
          entityId: selectedTask.id,
          toOfficerId,
          reason,
          effectiveDate,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Reassignment failed");
      setReassignOpen(false);
      setSelectedTask(null);
      setReason("");
      setFeedback({ type: "ok", text: "Work transferred. Previous owner retained in audit history." });
      void tasksQuery.refetch();
      void historyQuery.refetch();
      onMutated();
    } catch (err) {
      setFeedback({ type: "err", text: err instanceof Error ? err.message : "Failed to reassign" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {overAllocated.length > 0 && (
        <div className="rounded-[2px] border border-rose-300 border-l-[3px] border-l-rose-600 bg-rose-50 px-4 py-3 text-xs text-rose-900 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <div>
            <strong>Allocation Above 100% Flagged:</strong>{" "}
            {overAllocated
              .map((o) => `${o.name} (${o.workload.allocationPercent}%)`)
              .join(", ")}
            . Reassign pending work below to balance capacity.
          </div>
        </div>
      )}

      {feedback && (
        <div
          className={`rounded-[2px] border px-4 py-2.5 text-xs font-medium flex items-center justify-between ${
            feedback.type === "ok"
              ? "bg-emerald-50 border-emerald-300 text-emerald-900"
              : "bg-rose-50 border-rose-300 text-rose-900"
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer font-bold">
            ×
          </button>
        </div>
      )}

      {/* Breakdown Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex border border-slate-300">
          {(["officer", "office", "project"] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setScopeView(k)}
              className={`px-3.5 py-2 text-xs font-semibold capitalize cursor-pointer ${
                scopeView === k ? "bg-[#140b07] text-white" : "bg-white text-slate-700 hover:bg-slate-100"
              }`}
            >
              {mr ? (k === "officer" ? "अधिकारी" : k === "office" ? "कार्यालय" : "प्रकल्प") : `By ${k}`}
            </button>
          ))}
        </div>
      </div>

      {/* Comparison Table */}
      <div className="rounded-[2px] border border-slate-300 bg-white overflow-x-auto">
        {scopeView === "officer" && (
          <table className="w-full text-left text-xs">
            <thead className="bg-[#faf9f7] border-b border-slate-300 text-[10px] uppercase tracking-wider text-slate-600">
              <tr>
                <th className="py-3 px-4">Officer</th>
                <th className="py-3 px-3">Office</th>
                <th className="py-3 px-3 text-right">Projects</th>
                <th className="py-3 px-3 text-right">Open Tasks</th>
                <th className="py-3 px-3 text-right">Overdue</th>
                <th className="py-3 px-4">Allocation %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {officers.map((o) => {
                const style = WORKLOAD_STYLES[o.workload.level];
                const alloc = o.workload.allocationPercent ?? 0;
                return (
                  <tr key={o.id} className={o.workload.isOverAllocated ? "bg-rose-50/40" : "hover:bg-[#faf8f5]"}>
                    <td className="py-3 px-4">
                      <div className="font-bold text-[#140b07]">{o.name}</div>
                      <div className="text-[11px] text-slate-500">{o.designation || o.role}</div>
                    </td>
                    <td className="py-3 px-3 text-slate-600">{o.office?.code || "HQ"}</td>
                    <td className="py-3 px-3 text-right font-mono font-semibold">{o.metrics.activeProjects}</td>
                    <td className="py-3 px-3 text-right font-mono font-semibold">{o.metrics.openTasks ?? 0}</td>
                    <td className="py-3 px-3 text-right font-mono font-bold text-rose-700">{o.metrics.overdueTasks ?? 0}</td>
                    <td className="py-3 px-4 min-w-[180px]">
                      <div className="flex items-center justify-between text-[11px] mb-1">
                        <span className={`font-bold ${o.workload.isOverAllocated ? "text-rose-700" : "text-[#140b07]"}`}>
                          {alloc}% {o.workload.isOverAllocated && "(! >100%)"}
                        </span>
                        <span className={`px-1.5 py-0.5 text-[10px] font-bold uppercase border ${style.badge}`}>
                          {style.label}
                        </span>
                      </div>
                      <div className="h-1.5 bg-slate-200 overflow-hidden">
                        <div className={`h-full ${style.bar}`} style={{ width: `${Math.min(100, alloc)}%` }} />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}

        {scopeView === "office" && (
          <table className="w-full text-left text-xs">
            <thead className="bg-[#faf9f7] border-b border-slate-300 text-[10px] uppercase tracking-wider text-slate-600">
              <tr>
                <th className="py-3 px-4">Office Unit</th>
                <th className="py-3 px-3 text-right">Officers</th>
                <th className="py-3 px-3 text-right">Active Projects</th>
                <th className="py-3 px-3 text-right">Open Tasks</th>
                <th className="py-3 px-3 text-right">Overdue</th>
                <th className="py-3 px-4 text-right">Avg Allocation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {officeRollup.map((row) => (
                <tr key={row.off.id} className="hover:bg-[#faf8f5]">
                  <td className="py-3 px-4">
                    <span className="font-mono text-[10px] font-bold text-[#b94700] mr-2">{row.off.code}</span>
                    <span className="font-semibold text-[#140b07]">{row.off.name}</span>
                  </td>
                  <td className="py-3 px-3 text-right font-mono">{row.members}</td>
                  <td className="py-3 px-3 text-right font-mono">{row.activeProj}</td>
                  <td className="py-3 px-3 text-right font-mono">{row.openCount}</td>
                  <td className="py-3 px-3 text-right font-mono text-rose-700 font-bold">{row.overdueCount}</td>
                  <td className="py-3 px-4 text-right font-mono font-bold">
                    {row.avgAlloc}% {row.hasOverAlloc && <span className="text-rose-700 ml-1">(!)</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {scopeView === "project" && (
          <table className="w-full text-left text-xs">
            <thead className="bg-[#faf9f7] border-b border-slate-300 text-[10px] uppercase tracking-wider text-slate-600">
              <tr>
                <th className="py-3 px-4">Project</th>
                <th className="py-3 px-3 text-right">Officers</th>
                <th className="py-3 px-3 text-right">Open Tasks</th>
                <th className="py-3 px-4 text-right">Overdue Tasks</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {projectRollup.map((p) => (
                <tr key={p.code} className="hover:bg-[#faf8f5]">
                  <td className="py-3 px-4">
                    <span className="font-mono text-[10px] font-bold text-slate-500 mr-2">{p.code}</span>
                    <span className="font-semibold text-[#140b07]">{p.name}</span>
                  </td>
                  <td className="py-3 px-3 text-right font-mono">{p.officers}</td>
                  <td className="py-3 px-3 text-right font-mono">{p.openTasks}</td>
                  <td className="py-3 px-4 text-right font-mono font-bold text-rose-700">{p.overdueTasks}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Reassignable Open Tasks */}
      <section className="rounded-[2px] border border-slate-300 bg-white overflow-hidden">
        <div className="px-4 py-3 bg-[#faf9f7] border-b border-slate-300 flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#140b07]">
            Pending Tasks — Reassignment Control
          </h3>
          <span className="text-[11px] text-slate-500">{openTasks.length} open</span>
        </div>
        <div className="divide-y divide-slate-200 text-xs">
          {openTasks.map((tk) => (
            <div key={tk.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-bold text-[#140b07]">{tk.taskNo}</span>
                  <span className="font-semibold text-[#140b07]">{tk.title}</span>
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Owner: <strong className="text-slate-700">{tk.assignedTo?.name || tk.assignedToId}</strong>
                  {tk.previousOwner ? ` · Previous: ${tk.previousOwner.name}` : ""}
                  {tk.dueDate ? ` · Due ${formatDate(tk.dueDate)}` : ""}
                </div>
              </div>
              {canReassign && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedTask(tk);
                    const alt = officers.find((o) => o.id !== tk.assignedToId);
                    setToOfficerId(alt?.id || "");
                    setReason("");
                    setReassignOpen(true);
                  }}
                  className="px-3 py-1.5 rounded-[2px] border border-slate-300 hover:border-[#b94700] hover:text-[#b94700] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ArrowRightLeft className="w-3.5 h-3.5" />
                  Reassign
                </button>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Transfer Audit History */}
      <section className="rounded-[2px] border border-slate-300 bg-white overflow-x-auto">
        <div className="px-4 py-3 bg-[#faf9f7] border-b border-slate-300">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#140b07]">
            Reassignment Audit Trail
          </h3>
        </div>
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 text-[10px] uppercase tracking-wider text-slate-500">
            <tr>
              <th className="py-2.5 px-4">Work Item</th>
              <th className="py-2.5 px-3">From → To</th>
              <th className="py-2.5 px-3">Reason</th>
              <th className="py-2.5 px-4">Effective Date</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {(historyQuery.data?.reassignments ?? []).length === 0 ? (
              <tr>
                <td colSpan={4} className="py-5 px-4 text-center text-slate-500">
                  No work reassignments recorded yet.
                </td>
              </tr>
            ) : (
              (historyQuery.data?.reassignments ?? []).map((r) => (
                <tr key={r.id}>
                  <td className="py-2.5 px-4 font-semibold text-[#140b07]">{r.title}</td>
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    {r.fromOfficer?.name || r.fromOfficerId} → <strong>{r.toOfficer?.name || r.toOfficerId}</strong>
                  </td>
                  <td className="py-2.5 px-3 text-slate-600">{r.reason}</td>
                  <td className="py-2.5 px-4 tabular-nums">{formatDate(r.effectiveDate)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>

      {/* Reassign Modal */}
      <Modal
        open={canReassign && reassignOpen}
        onClose={() => !saving && setReassignOpen(false)}
        title={selectedTask ? `Reassign ${selectedTask.taskNo}` : "Reassign Work"}
        subtitle="Retains the previous owner and enforces maker-checker self-approval protection."
        size="md"
        busy={saving}
      >
        <form onSubmit={handleReassign} className="space-y-3 text-xs">
          <div>
            <label className="block font-semibold mb-1">New Owner *</label>
            <select
              required
              value={toOfficerId}
              onChange={(e) => setToOfficerId(e.target.value)}
              className="w-full h-9 px-3 border border-slate-300 bg-white"
            >
              {officers
                .filter((o) => o.id !== selectedTask?.assignedToId)
                .map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name} ({o.workload.allocationPercent ?? 0}% alloc)
                  </option>
                ))}
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1">Effective Date *</label>
            <input
              type="date"
              required
              value={effectiveDate}
              onChange={(e) => setEffectiveDate(e.target.value)}
              className="w-full h-9 px-3 border border-slate-300"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Reason for Transfer (min 8 chars) *</label>
            <textarea
              required
              minLength={8}
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Rebalancing workload because current officer exceeds 100% allocation"
              className="w-full p-3 border border-slate-300"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button type="button" onClick={() => setReassignOpen(false)} className="px-4 py-2 border border-slate-300 font-semibold cursor-pointer">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="px-4 py-2 bg-[#b94700] text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer">
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Transfer Work
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
