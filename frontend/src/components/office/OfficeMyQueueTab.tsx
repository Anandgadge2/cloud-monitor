"use client";

import type { AuthUser } from "@/types/portal";
import { can, canVisit } from "@/lib/access";
import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Loader2,
  Plus,
  Search,
} from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { RowsPlaceholder, Retry, useResource } from "@/components/dashboard/queries";
import { apiFetch } from "@/lib/api";
import { formatDate } from "@/lib/utils";
import type {
  TaskPriority,
  TaskStatus,
  WorkQueueItem,
} from "@/types/portal";
import type { OfficerRecord } from "./types";

const KIND_LABELS: Record<WorkQueueItem["kind"], { en: string; mr: string; cls: string }> = {
  APPROVAL: { en: "Approval", mr: "मंजुरी", cls: "bg-indigo-50 text-indigo-800 border-indigo-200" },
  CLARIFICATION: { en: "Clarification", mr: "स्पष्टीकरण", cls: "bg-amber-50 text-amber-800 border-amber-300" },
  INVOICE_CHECK: { en: "Invoice Check", mr: "चलन तपासणी", cls: "bg-sky-50 text-sky-800 border-sky-200" },
  DISPUTE: { en: "Dispute", mr: "आक्षेप", cls: "bg-rose-50 text-rose-800 border-rose-300" },
  TASK: { en: "Task", mr: "कार्य", cls: "bg-slate-100 text-slate-800 border-slate-300" },
};

const PRIORITY_CLS: Record<TaskPriority, string> = {
  CRITICAL: "bg-rose-50 text-rose-800 border-rose-300",
  HIGH: "bg-orange-50 text-[#b94700] border-orange-300",
  MEDIUM: "bg-amber-50 text-amber-800 border-amber-200",
  LOW: "bg-slate-100 text-slate-700 border-slate-300",
};

export function OfficeMyQueueTab({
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
  const queueQuery = useResource<{ items: WorkQueueItem[] }>("/api/office/my-queue");
  const canCreateTask = can(user, "office:reassign");
  const canUpdate = can(user, "office:update", "office:reassign");

  const [search, setSearch] = useState("");
  const [kindFilter, setKindFilter] = useState<"ALL" | WorkQueueItem["kind"]>("ALL");
  const [onlyOverdue, setOnlyOverdue] = useState(false);

  const [activeTask, setActiveTask] = useState<WorkQueueItem | null>(null);
  const [taskStatus, setTaskStatus] = useState<TaskStatus>("IN_PROGRESS");
  const [taskNote, setTaskNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [newTask, setNewTask] = useState({
    title: "",
    description: "",
    assignedToId: officers[0]?.id || "",
    projectId: "",
    priority: "HIGH" as TaskPriority,
    dueDate: "",
  });

  const allProjects = useMemo(() => {
    const map = new Map<string, { id: string; code: string; name: string }>();
    officers.forEach((o) =>
      o.projects.forEach((p) => {
        if (!map.has(p.id)) map.set(p.id, { id: p.id, code: p.code, name: p.name });
      }),
    );
    return Array.from(map.values());
  }, [officers]);

  const items = useMemo(() => {
    const raw = queueQuery.data?.items ?? [];
    const q = search.trim().toLowerCase();
    return raw.filter((it) => {
      if (kindFilter !== "ALL" && it.kind !== kindFilter) return false;
      if (onlyOverdue && !it.isOverdue) return false;
      if (!q) return true;
      return (
        it.title.toLowerCase().includes(q) ||
        it.code.toLowerCase().includes(q) ||
        it.projectName.toLowerCase().includes(q) ||
        it.nextAction.toLowerCase().includes(q)
      );
    });
  }, [queueQuery.data, search, kindFilter, onlyOverdue]);

  const overdueCount = (queueQuery.data?.items ?? []).filter((x) => x.isOverdue).length;

  const handleUpdateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTask?.taskId) return;
    setSaving(true);
    setFeedback(null);
    try {
      const res = await apiFetch(`/api/office/tasks/${activeTask.taskId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: taskStatus, progressNote: taskNote }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Update failed");
      setActiveTask(null);
      setFeedback({ type: "ok", text: `Updated ${activeTask.code} (${taskStatus}).` });
      void queueQuery.refetch();
      onMutated();
    } catch (err) {
      setFeedback({ type: "err", text: err instanceof Error ? err.message : "Failed to update task" });
    } finally {
      setSaving(false);
    }
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const res = await apiFetch("/api/office/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: newTask.title,
          description: newTask.description || undefined,
          assignedToId: newTask.assignedToId || officers[0]?.id,
          projectId: newTask.projectId || undefined,
          priority: newTask.priority,
          dueDate: newTask.dueDate || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Create failed");
      setCreateOpen(false);
      setNewTask({ title: "", description: "", assignedToId: officers[0]?.id || "", projectId: "", priority: "HIGH", dueDate: "" });
      setFeedback({ type: "ok", text: "New task created and added to officer queue." });
      void queueQuery.refetch();
      onMutated();
    } catch (err) {
      setFeedback({ type: "err", text: err instanceof Error ? err.message : "Failed to create task" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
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

      {/* Filter Bar */}
      <div className="rounded-[2px] bg-white border border-slate-300 p-3.5 flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={mr ? "काम, प्रकल्प किंवा कोड शोधा..." : "Search task, approval, project, or code..."}
            className="w-full h-9 pl-9 pr-3 rounded-[2px] border border-slate-300 text-xs focus:outline-none focus:border-[#b94700]"
          />
        </div>

        <select
          value={kindFilter}
          onChange={(e) => setKindFilter(e.target.value as "ALL" | WorkQueueItem["kind"])}
          className="h-9 px-3 rounded-[2px] border border-slate-300 text-xs bg-white"
        >
          <option value="ALL">{mr ? "सर्व प्रकार" : "All Queue Items"}</option>
          {(Object.keys(KIND_LABELS) as WorkQueueItem["kind"][]).map((k) => (
            <option key={k} value={k}>
              {mr ? KIND_LABELS[k].mr : KIND_LABELS[k].en}
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={() => setOnlyOverdue((v) => !v)}
          className={`h-9 px-3 rounded-[2px] border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
            onlyOverdue
              ? "bg-rose-600 text-white border-rose-600"
              : "bg-white text-slate-700 border-slate-300 hover:border-rose-400"
          }`}
        >
          <AlertTriangle className="w-3.5 h-3.5" />
          {mr ? `मुदत उलटलेली (${overdueCount})` : `Overdue (${overdueCount})`}
        </button>

        {canCreateTask && (
          <button
            type="button"
            onClick={() => {
              setNewTask((p) => ({ ...p, assignedToId: p.assignedToId || officers[0]?.id || "" }));
              setCreateOpen(true);
            }}
            className="h-9 px-3.5 rounded-[2px] bg-[#b94700] hover:bg-[#8f3800] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            {mr ? "नवीन कार्य" : "Assign Task"}
          </button>
        )}
      </div>

      {/* Queue List */}
      {queueQuery.isPending ? (
        <div className="rounded-[2px] bg-white border border-slate-300 p-4">
          <RowsPlaceholder rows={4} />
        </div>
      ) : queueQuery.isError ? (
        <Retry retry={() => void queueQuery.refetch()} />
      ) : items.length === 0 ? (
        <div className="rounded-[2px] bg-white border border-slate-300 p-10 text-center space-y-1.5">
          <CheckCircle2 className="w-7 h-7 text-emerald-600 mx-auto" />
          <div className="text-sm font-semibold text-[#140b07]">
            {mr ? "सध्या कोणतेही प्रलंबित काम नाही" : "Your queue is clear"}
          </div>
          <p className="text-xs text-slate-500">
            {mr ? "सर्व मंजुरी व कार्ये अद्ययावत आहेत." : "No approvals, clarifications, or assigned tasks match your filter."}
          </p>
        </div>
      ) : (
        <div className="rounded-[2px] bg-white border border-slate-300 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#faf9f7] border-b border-slate-300 text-slate-600 uppercase text-[10px] tracking-wider">
              <tr>
                <th className="py-3 px-4">{mr ? "आयडी व प्रकार" : "Ref & Type"}</th>
                <th className="py-3 px-3">{mr ? "शीर्षक व प्रकल्प" : "Item & Project"}</th>
                <th className="py-3 px-3">{mr ? "प्राधान्य" : "Priority"}</th>
                <th className="py-3 px-3">{mr ? "मुदत / प्रलंबित" : "Due / Pending"}</th>
                <th className="py-3 px-3">{mr ? "पुढचे पाऊल" : "Next Action"}</th>
                <th className="py-3 px-4 text-right">{mr ? "कृती" : "Action"}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {items.map((item) => {
                const kMeta = KIND_LABELS[item.kind];
                return (
                  <tr
                    key={item.id}
                    className={`hover:bg-[#faf8f5] transition-colors ${item.isOverdue ? "border-l-[3px] border-l-rose-600" : ""}`}
                  >
                    <td className="py-3.5 px-4 whitespace-nowrap align-top">
                      <div className="font-mono font-bold text-[#140b07]">{item.code}</div>
                      <span className={`mt-1 inline-flex px-1.5 py-0.5 rounded-[2px] border text-[10px] font-semibold uppercase ${kMeta.cls}`}>
                        {mr ? kMeta.mr : kMeta.en}
                      </span>
                    </td>
                    <td className="py-3.5 px-3 align-top min-w-[220px]">
                      <div className="font-semibold text-[#140b07]">{item.title}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">{item.projectName}</div>
                      {item.progressNote && (
                        <div className="text-[11px] text-[#b94700] mt-1">
                          Note: {item.progressNote}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-3 whitespace-nowrap align-top">
                      <span className={`inline-flex px-2 py-0.5 rounded-[2px] border text-[10px] font-bold uppercase ${PRIORITY_CLS[item.priority]}`}>
                        {item.priority}
                      </span>
                    </td>
                    <td className="py-3.5 px-3 whitespace-nowrap align-top tabular-nums">
                      <div className="flex items-center gap-1 font-semibold text-[#140b07]">
                        <Clock className="w-3.5 h-3.5 text-slate-400" />
                        {item.daysPending} {mr ? "दिवस" : "days"}
                      </div>
                      {item.dueDate && (
                        <div className={`text-[11px] mt-0.5 ${item.isOverdue ? "text-rose-700 font-bold" : "text-slate-500"}`}>
                          {item.isOverdue ? "OVERDUE · " : "Due "}
                          {formatDate(item.dueDate)}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-3 align-top text-slate-700 max-w-[220px]">
                      {item.nextAction}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap text-right align-top">
                      <div className="inline-flex items-center gap-2">
                        {item.taskId && canUpdate && (
                          <button
                            type="button"
                            onClick={() => {
                              setActiveTask(item);
                              setTaskStatus((item.status as TaskStatus) || "IN_PROGRESS");
                              setTaskNote(item.progressNote || "");
                            }}
                            className="px-2.5 py-1.5 rounded-[2px] border border-slate-300 bg-white hover:border-[#b94700] hover:text-[#b94700] font-semibold cursor-pointer"
                          >
                            {mr ? "अद्ययावत" : "Update"}
                          </button>
                        )}
                        {canVisit(user, item.href) && <Link
                          href={item.href}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[2px] bg-[#140b07] hover:bg-[#b94700] text-white font-semibold"
                        >
                          {mr ? "उघडा" : "Open"}
                          <ArrowUpRight className="w-3 h-3" />
                        </Link>}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Update Task Progress Modal */}
      <Modal
        open={canUpdate && Boolean(activeTask)}
        onClose={() => !saving && setActiveTask(null)}
        title={activeTask ? `Update ${activeTask.code}` : "Update Task"}
        subtitle={activeTask?.title}
        size="md"
        busy={saving}
      >
        <form onSubmit={handleUpdateTask} className="space-y-4 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Status</label>
            <select
              value={taskStatus}
              onChange={(e) => setTaskStatus(e.target.value as TaskStatus)}
              className="w-full h-9 px-3 rounded-[2px] border border-slate-300 bg-white"
            >
              <option value="OPEN">Open</option>
              <option value="IN_PROGRESS">In Progress</option>
              <option value="BLOCKED">Blocked</option>
              <option value="COMPLETED">Completed</option>
            </select>
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Progress Note</label>
            <textarea
              rows={3}
              value={taskNote}
              onChange={(e) => setTaskNote(e.target.value)}
              placeholder="Summarize action taken, blocker, or document reference..."
              className="w-full p-3 rounded-[2px] border border-slate-300 bg-white"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setActiveTask(null)}
              className="px-4 py-2 rounded-[2px] border border-slate-300 font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-[2px] bg-[#b94700] text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Save Progress
            </button>
          </div>
        </form>
      </Modal>

      {/* Assign New Task Modal */}
      <Modal
        open={canCreateTask && createOpen}
        onClose={() => !saving && setCreateOpen(false)}
        title="Assign Delivery Task"
        subtitle="Create a tracked work item inside the officer's personal work queue."
        size="lg"
        busy={saving}
      >
        <form onSubmit={handleCreateTask} className="space-y-4 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Task Title *</label>
            <input
              required
              value={newTask.title}
              onChange={(e) => setNewTask((p) => ({ ...p, title: e.target.value }))}
              placeholder="e.g. Confirm Q4 cloud sizing & SLA report"
              className="w-full h-9 px-3 rounded-[2px] border border-slate-300"
            />
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Assign To *</label>
              <select
                required
                value={newTask.assignedToId}
                onChange={(e) => setNewTask((p) => ({ ...p, assignedToId: e.target.value }))}
                className="w-full h-9 px-3 rounded-[2px] border border-slate-300 bg-white"
              >
                {officers.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name} ({o.designation || o.role})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Project</label>
              <select
                value={newTask.projectId}
                onChange={(e) => setNewTask((p) => ({ ...p, projectId: e.target.value }))}
                className="w-full h-9 px-3 rounded-[2px] border border-slate-300 bg-white"
              >
                <option value="">General Office Task</option>
                {allProjects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} — {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Priority</label>
              <select
                value={newTask.priority}
                onChange={(e) => setNewTask((p) => ({ ...p, priority: e.target.value as TaskPriority }))}
                className="w-full h-9 px-3 rounded-[2px] border border-slate-300 bg-white"
              >
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High</option>
                <option value="CRITICAL">Critical</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Due Date</label>
              <input
                type="date"
                value={newTask.dueDate}
                onChange={(e) => setNewTask((p) => ({ ...p, dueDate: e.target.value }))}
                className="w-full h-9 px-3 rounded-[2px] border border-slate-300"
              />
            </div>
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Description / Context</label>
            <textarea
              rows={2}
              value={newTask.description}
              onChange={(e) => setNewTask((p) => ({ ...p, description: e.target.value }))}
              className="w-full p-3 rounded-[2px] border border-slate-300"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="px-4 py-2 rounded-[2px] border border-slate-300 font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-[2px] bg-[#b94700] text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Create Task
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
