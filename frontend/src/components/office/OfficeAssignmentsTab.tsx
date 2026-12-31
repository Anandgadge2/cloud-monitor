"use client";

import type { AuthUser } from "@/types/portal";
import { can } from "@/lib/access";
import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Crown,
  Loader2,
  Plus,
} from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { RowsPlaceholder, Retry, useResource } from "@/components/dashboard/queries";
import { apiFetch } from "@/lib/api";
import { formatDate } from "@/lib/utils";
import type { ProjectAssignmentRecord } from "@/types/portal";
import type { OfficerRecord } from "./types";

export function OfficeAssignmentsTab({
  user,
  officers,
  mr,
  onMutated,
}: {
  user: AuthUser;
  officers: OfficerRecord[];
  mr: boolean;
  onMutated: () => void;
}) {
  const canManage = can(user, "office:reassign");

  const asgQuery = useResource<{ assignments: ProjectAssignmentRecord[] }>("/api/office/assignments");
  const [groupBy, setGroupBy] = useState<"project" | "officer">("project");
  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "warn" | "err"; text: string } | null>(null);

  const allProjects = useMemo(() => {
    const map = new Map<string, { id: string; code: string; name: string }>();
    officers.forEach((o) =>
      o.projects.forEach((p) => {
        if (!map.has(p.id)) map.set(p.id, { id: p.id, code: p.code, name: p.name });
      }),
    );
    (asgQuery.data?.assignments ?? []).forEach((a) => {
      if (a.project && !map.has(a.project.id)) {
        map.set(a.project.id, { id: a.project.id, code: a.project.code, name: a.project.name });
      }
    });
    return Array.from(map.values());
  }, [officers, asgQuery.data]);

  const [form, setForm] = useState({
    projectId: "",
    userId: "",
    isLead: false,
    responsibilities: "",
    allocationPercent: "40",
    startDate: new Date().toISOString().slice(0, 10),
    endDate: "",
    milestoneTitle: "",
  });

  const assignments = useMemo(() => asgQuery.data?.assignments ?? [], [asgQuery.data]);

  const officerTotals = useMemo(() => {
    const totals = new Map<string, number>();
    assignments.forEach((a) => {
      if (a.status === "ACTIVE") {
        totals.set(a.userId, (totals.get(a.userId) ?? 0) + Number(a.allocationPercent || 0));
      }
    });
    return totals;
  }, [assignments]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const res = await apiFetch("/api/office/assignments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: form.projectId || allProjects[0]?.id,
          userId: form.userId || officers[0]?.id,
          isLead: form.isLead,
          responsibilities: form.responsibilities,
          allocationPercent: Number(form.allocationPercent),
          startDate: form.startDate,
          endDate: form.endDate || null,
          milestones: form.milestoneTitle.trim()
            ? [{ title: form.milestoneTitle.trim(), done: false }]
            : [],
          status: "ACTIVE",
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Failed to assign");
      setCreateOpen(false);
      setForm({
        projectId: allProjects[0]?.id || "",
        userId: officers[0]?.id || "",
        isLead: false,
        responsibilities: "",
        allocationPercent: "40",
        startDate: new Date().toISOString().slice(0, 10),
        endDate: "",
        milestoneTitle: "",
      });
      if (json.data?.overAllocatedWarning) {
        setFeedback({
          type: "warn",
          text: `Assignment saved — Warning: officer's combined active allocation is now ${json.data.totalOfficerAllocation}% (>100%).`,
        });
      } else {
        setFeedback({ type: "ok", text: "Project assignment recorded." });
      }
      void asgQuery.refetch();
      onMutated();
    } catch (err) {
      setFeedback({ type: "err", text: err instanceof Error ? err.message : "Failed" });
    } finally {
      setSaving(false);
    }
  };

  const toggleMilestone = async (asg: ProjectAssignmentRecord, idx: number) => {
    if (!canManage) return;
    const nextMilestones = (asg.milestones ?? []).map((m, i) =>
      i === idx ? { ...m, done: !m.done } : m,
    );
    await apiFetch(`/api/office/assignments/${asg.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ milestones: nextMilestones }),
    });
    void asgQuery.refetch();
  };

  const grouped = useMemo(() => {
    const groups = new Map<string, { title: string; subtitle: string; items: ProjectAssignmentRecord[]; badge?: string; alert?: boolean }>();
    for (const a of assignments) {
      if (groupBy === "project") {
        const key = a.projectId;
        if (!groups.has(key)) {
          groups.set(key, {
            title: a.project ? `${a.project.code} — ${a.project.name}` : key,
            subtitle: a.project?.department?.name || "MahaIT Portfolio",
            items: [],
          });
        }
        groups.get(key)!.items.push(a);
      } else {
        const key = a.userId;
        const total = Math.round(officerTotals.get(key) ?? 0);
        if (!groups.has(key)) {
          groups.set(key, {
            title: a.user?.name || key,
            subtitle: `${a.user?.designation || a.user?.role || ""} · ${a.user?.office?.name || "HQ"}`,
            badge: `${total}% allocated`,
            alert: total > 100,
            items: [],
          });
        }
        groups.get(key)!.items.push(a);
      }
    }
    return Array.from(groups.entries());
  }, [assignments, groupBy, officerTotals]);

  return (
    <div className="space-y-4">
      {feedback && (
        <div
          className={`rounded-[2px] border px-4 py-2.5 text-xs font-medium flex items-center justify-between ${
            feedback.type === "warn"
              ? "bg-amber-50 border-amber-300 text-amber-900"
              : feedback.type === "ok"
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

      <div className="rounded-[2px] bg-white border border-slate-300 p-3.5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="inline-flex border border-slate-300">
          <button
            type="button"
            onClick={() => setGroupBy("project")}
            className={`px-3 py-1.5 text-xs font-semibold cursor-pointer ${
              groupBy === "project" ? "bg-[#140b07] text-white" : "bg-white text-slate-700 hover:bg-slate-100"
            }`}
          >
            {mr ? "प्रकल्पानुसार" : "By Project"}
          </button>
          <button
            type="button"
            onClick={() => setGroupBy("officer")}
            className={`px-3 py-1.5 text-xs font-semibold cursor-pointer ${
              groupBy === "officer" ? "bg-[#140b07] text-white" : "bg-white text-slate-700 hover:bg-slate-100"
            }`}
          >
            {mr ? "अधिकाऱ्यानुसार" : "By Officer"}
          </button>
        </div>

        {canManage && (
          <button
            type="button"
            onClick={() => {
              setForm((p) => ({
                ...p,
                projectId: p.projectId || allProjects[0]?.id || "",
                userId: p.userId || officers[0]?.id || "",
              }));
              setCreateOpen(true);
            }}
            className="h-9 px-3.5 rounded-[2px] bg-[#b94700] hover:bg-[#8f3800] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            {mr ? "नवीन नियुक्ती" : "Assign Officer to Project"}
          </button>
        )}
      </div>

      {asgQuery.isPending ? (
        <div className="border border-slate-300 bg-white p-4">
          <RowsPlaceholder rows={4} />
        </div>
      ) : asgQuery.isError ? (
        <Retry retry={() => void asgQuery.refetch()} />
      ) : (
        <div className="space-y-4">
          {grouped.map(([key, g]) => (
            <section
              key={key}
              className={`rounded-[2px] border bg-white overflow-hidden ${
                g.alert ? "border-rose-400 border-t-[3px] border-t-rose-600" : "border-slate-300 border-t-[3px] border-t-[#140b07]"
              }`}
            >
              <div className="px-4 py-3 bg-[#faf9f7] border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-[#140b07]">{g.title}</h3>
                  <p className="text-[11px] text-slate-600">{g.subtitle}</p>
                </div>
                {g.badge && (
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold uppercase border ${
                      g.alert
                        ? "bg-rose-50 text-rose-800 border-rose-300"
                        : "bg-emerald-50 text-emerald-800 border-emerald-300"
                    }`}
                  >
                    {g.alert && <AlertTriangle className="w-3 h-3" />}
                    {g.badge}
                  </span>
                )}
              </div>

              <div className="divide-y divide-slate-200">
                {g.items.map((a) => {
                  const total = Math.round(officerTotals.get(a.userId) ?? 0);
                  return (
                    <div key={a.id} className="p-4 grid lg:grid-cols-12 gap-4 text-xs items-start">
                      <div className="lg:col-span-4 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-bold text-[#140b07]">
                            {groupBy === "project" ? a.user?.name : `${a.project?.code} — ${a.project?.name}`}
                          </span>
                          {a.isLead && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-[#140b07] text-[#fe6b02] text-[10px] font-bold uppercase">
                              <Crown className="w-2.5 h-2.5" />
                              Lead
                            </span>
                          )}
                          {total > 100 && groupBy === "project" && (
                            <span className="px-1.5 py-0.5 bg-rose-50 text-rose-800 border border-rose-300 text-[10px] font-bold">
                              {total}% total !
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-600">{a.responsibilities}</p>
                        <div className="text-[11px] text-slate-500 tabular-nums">
                          {formatDate(a.startDate)} → {a.endDate ? formatDate(a.endDate) : "Ongoing"}
                        </div>
                      </div>

                      <div className="lg:col-span-3 space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-slate-600 font-medium">Allocation</span>
                          <span className="font-bold tabular-nums">{a.allocationPercent}%</span>
                        </div>
                        <div className="h-2 bg-slate-200 overflow-hidden">
                          <div
                            className={`h-full ${Number(a.allocationPercent) >= 80 || total > 100 ? "bg-rose-600" : "bg-[#b94700]"}`}
                            style={{ width: `${Math.min(100, Number(a.allocationPercent))}%` }}
                          />
                        </div>
                        <span className="inline-flex mt-1 px-1.5 py-0.5 text-[10px] font-semibold uppercase bg-slate-100 border border-slate-300 text-slate-700">
                          {a.status}
                        </span>
                      </div>

                      <div className="lg:col-span-5 space-y-1.5">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                          Milestones ({(a.milestones ?? []).filter((m) => m.done).length}/{(a.milestones ?? []).length})
                        </div>
                        {(a.milestones ?? []).length === 0 ? (
                          <span className="text-[11px] text-slate-400">No milestones logged</span>
                        ) : (
                          <div className="space-y-1">
                            {(a.milestones ?? []).map((m, idx) => (
                              <button
                                key={`${a.id}-m-${idx}`}
                                type="button"
                                disabled={!canManage}
                                onClick={() => void toggleMilestone(a, idx)}
                                className="flex items-center gap-2 text-left text-[11px] w-full hover:text-[#b94700] cursor-pointer disabled:cursor-default"
                              >
                                <CheckCircle2
                                  className={`w-3.5 h-3.5 shrink-0 ${m.done ? "text-emerald-600" : "text-slate-300"}`}
                                />
                                <span className={m.done ? "line-through text-slate-500" : "text-slate-800"}>
                                  {m.title}
                                </span>
                                {m.dueDate && (
                                  <span className="ml-auto text-[10px] text-slate-400 tabular-nums shrink-0">
                                    {m.dueDate}
                                  </span>
                                )}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      <Modal
        open={canManage && createOpen}
        onClose={() => !saving && setCreateOpen(false)}
        title="Assign Officer to Project"
        subtitle="Record project lead, responsibilities, allocation %, and milestones."
        size="lg"
        busy={saving}
      >
        <form onSubmit={handleCreate} className="space-y-3 text-xs">
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Project *</label>
              <select
                required
                value={form.projectId}
                onChange={(e) => setForm((p) => ({ ...p, projectId: e.target.value }))}
                className="w-full h-9 px-3 border border-slate-300 bg-white"
              >
                {allProjects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} — {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Officer *</label>
              <select
                required
                value={form.userId}
                onChange={(e) => setForm((p) => ({ ...p, userId: e.target.value }))}
                className="w-full h-9 px-3 border border-slate-300 bg-white"
              >
                {officers.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name} ({Math.round(officerTotals.get(o.id) ?? 0)}% currently)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Allocation % *</label>
              <input
                type="number"
                min={0}
                max={200}
                required
                value={form.allocationPercent}
                onChange={(e) => setForm((p) => ({ ...p, allocationPercent: e.target.value }))}
                className="w-full h-9 px-3 border border-slate-300"
              />
            </div>
            <div className="flex items-end pb-2">
              <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isLead}
                  onChange={(e) => setForm((p) => ({ ...p, isLead: e.target.checked }))}
                />
                Assign as Project Lead
              </label>
            </div>
            <div>
              <label className="block font-semibold mb-1">Start Date *</label>
              <input
                type="date"
                required
                value={form.startDate}
                onChange={(e) => setForm((p) => ({ ...p, startDate: e.target.value }))}
                className="w-full h-9 px-3 border border-slate-300"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">End Date</label>
              <input
                type="date"
                value={form.endDate}
                onChange={(e) => setForm((p) => ({ ...p, endDate: e.target.value }))}
                className="w-full h-9 px-3 border border-slate-300"
              />
            </div>
          </div>
          <div>
            <label className="block font-semibold mb-1">Responsibilities *</label>
            <textarea
              required
              rows={2}
              value={form.responsibilities}
              onChange={(e) => setForm((p) => ({ ...p, responsibilities: e.target.value }))}
              placeholder="e.g. BoQ sizing review, monthly invoice check, SLA monitoring"
              className="w-full p-3 border border-slate-300"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Initial Milestone (optional)</label>
            <input
              value={form.milestoneTitle}
              onChange={(e) => setForm((p) => ({ ...p, milestoneTitle: e.target.value }))}
              placeholder="e.g. Complete Q4 utilization sign-off"
              className="w-full h-9 px-3 border border-slate-300"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button type="button" onClick={() => setCreateOpen(false)} className="px-4 py-2 border border-slate-300 font-semibold cursor-pointer">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="px-4 py-2 bg-[#b94700] text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer">
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Save Assignment
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
