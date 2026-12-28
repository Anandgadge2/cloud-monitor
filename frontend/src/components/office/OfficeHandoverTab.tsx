"use client";

import React, { useMemo, useState } from "react";
import * as XLSX from "xlsx";
import {
  CheckCircle2,
  ClipboardCheck,
  Download,
  ShieldCheck,
} from "lucide-react";
import { RowsPlaceholder, Retry, useResource } from "@/components/dashboard/queries";
import { apiFetch } from "@/lib/api";
import type {
  HandoverCategory,
  HandoverItemRecord,
  HandoverStatus,
  Role,
} from "@/types/portal";

const CAT_LABELS: Record<HandoverCategory, string> = {
  TEST_CASE: "Test Cases",
  UAT: "UAT Results",
  ISSUE: "Issue Log",
  GUIDE: "Admin / User Guides",
  TRAINING: "Training",
  DEPLOYMENT: "Deployment Checklist",
  SIGN_OFF: "MahaIT Sign-off",
};

const STATUS_STYLE: Record<HandoverStatus, string> = {
  PENDING: "bg-slate-100 text-slate-700 border-slate-300",
  IN_PROGRESS: "bg-amber-50 text-amber-800 border-amber-300",
  PASSED: "bg-emerald-50 text-emerald-800 border-emerald-300",
  FAILED: "bg-rose-50 text-rose-800 border-rose-300",
  SIGNED_OFF: "bg-[#140b07] text-[#fe6b02] border-[#140b07]",
  CLOSED: "bg-blue-50 text-blue-800 border-blue-200",
};

const ROLE_MATRIX: Array<{ role: string; office: string; assign: string; queue: string; reassign: string; signoff: string }> = [
  { role: "MAHAIT_ADMIN", office: "Full (All)", assign: "Create / Edit", queue: "Global", reassign: "Yes (No Self)", signoff: "Yes" },
  { role: "MAHAIT_REVIEWER", office: "Read (All)", assign: "Create / Edit", queue: "Scrutiny / QA", reassign: "Yes (No Self)", signoff: "No" },
  { role: "DEPT_APPROVING_AUTH", office: "Own Dept", assign: "Own Dept", queue: "Approvals", reassign: "Own Dept", signoff: "No" },
  { role: "DEPT_NODAL_OFFICER", office: "Own Dept", assign: "Read", queue: "Own Tasks", reassign: "No", signoff: "No" },
  { role: "MAHAIT_FINANCE", office: "Read (All)", assign: "Read", queue: "Leg 2 / TDS", reassign: "No", signoff: "No" },
  { role: "AUDITOR", office: "Read-Only", assign: "Read-Only", queue: "Audit Watch", reassign: "No", signoff: "No" },
  { role: "CSP_PROVIDER", office: "Blocked (403)", assign: "Blocked", queue: "N/A", reassign: "No", signoff: "No" },
];

export function OfficeHandoverTab({
  userRole,
}: {
  userRole: Role;
}) {
  const query = useResource<{ items: HandoverItemRecord[] }>("/api/office/handover");
  const canEdit = userRole === "MAHAIT_ADMIN" || userRole === "MAHAIT_REVIEWER";
  const canSignOff = userRole === "MAHAIT_ADMIN";

  const [catFilter, setCatFilter] = useState<"ALL" | HandoverCategory>("ALL");
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const items = useMemo(() => {
    const raw = query.data?.items ?? [];
    return catFilter === "ALL" ? raw : raw.filter((i) => i.category === catFilter);
  }, [query.data, catFilter]);

  const stats = useMemo(() => {
    const raw = query.data?.items ?? [];
    return {
      total: raw.length,
      done: raw.filter((i) => i.status === "PASSED" || i.status === "SIGNED_OFF" || i.status === "CLOSED").length,
      signed: raw.filter((i) => i.status === "SIGNED_OFF").length,
    };
  }, [query.data]);

  const updateStatus = async (item: HandoverItemRecord, status: HandoverStatus) => {
    setFeedback(null);
    try {
      const res = await apiFetch(`/api/office/handover/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Update failed");
      setFeedback({ type: "ok", text: `${item.code} marked ${status}.` });
      void query.refetch();
    } catch (err) {
      setFeedback({ type: "err", text: err instanceof Error ? err.message : "Failed" });
    }
  };

  const exportDossier = () => {
    const raw = query.data?.items ?? [];
    const ws = XLSX.utils.json_to_sheet(
      raw.map((i) => ({
        Code: i.code,
        Category: i.category,
        Title: i.title,
        Module: i.module || "",
        Owner: i.owner || "",
        Status: i.status,
        Notes: i.notes || "",
        SignedOffBy: i.signedOffBy?.name || "",
      })),
    );
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Handover_D12");
    XLSX.writeFile(wb, "mahait-handover-checklist-d12.xlsx");
  };

  return (
    <div className="space-y-5">
      {/* Progress Summary */}
      <div className="rounded-[2px] border border-slate-300 border-t-[3px] border-t-[#b94700] bg-white p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-0.5">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#b94700]">
            <ClipboardCheck className="w-4 h-4" />
            Deliverable 12 · Testing, Deployment & Handover
          </div>
          <p className="text-xs text-slate-600">
            {stats.done} of {stats.total} readiness items passed/closed · {stats.signed} signed off by MahaIT
          </p>
        </div>
        <button
          type="button"
          onClick={exportDossier}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[2px] bg-[#140b07] hover:bg-[#b94700] text-white text-xs font-semibold cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          Export Handover (.xlsx)
        </button>
      </div>

      {feedback && (
        <div
          className={`rounded-[2px] border px-4 py-2.5 text-xs font-medium ${
            feedback.type === "ok"
              ? "bg-emerald-50 border-emerald-300 text-emerald-900"
              : "bg-rose-50 border-rose-300 text-rose-900"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Role Matrix */}
      <section className="rounded-[2px] border border-slate-300 bg-white overflow-x-auto">
        <div className="px-4 py-3 bg-[#faf9f7] border-b border-slate-300 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[#b94700]" />
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#140b07]">
            Deliverables 07–12 Access Control Role Matrix
          </h3>
        </div>
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 text-[10px] uppercase tracking-wider text-slate-500">
            <tr>
              <th className="py-2.5 px-4">Role</th>
              <th className="py-2.5 px-3">Office Hierarchy</th>
              <th className="py-2.5 px-3">Assignments</th>
              <th className="py-2.5 px-3">Work Queue</th>
              <th className="py-2.5 px-3">Reassign</th>
              <th className="py-2.5 px-4">MahaIT Sign-off</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {ROLE_MATRIX.map((row) => (
              <tr key={row.role}>
                <td className="py-2.5 px-4 font-mono font-bold text-[#140b07]">{row.role}</td>
                <td className="py-2.5 px-3">{row.office}</td>
                <td className="py-2.5 px-3">{row.assign}</td>
                <td className="py-2.5 px-3">{row.queue}</td>
                <td className="py-2.5 px-3">{row.reassign}</td>
                <td className="py-2.5 px-4 font-semibold">{row.signoff}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {/* Filter Pills */}
      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => setCatFilter("ALL")}
          className={`px-3 py-1.5 rounded-[2px] border text-xs font-semibold cursor-pointer ${
            catFilter === "ALL" ? "bg-[#140b07] text-white border-[#140b07]" : "bg-white text-slate-700 border-slate-300"
          }`}
        >
          All ({query.data?.items?.length ?? 0})
        </button>
        {(Object.keys(CAT_LABELS) as HandoverCategory[]).map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCatFilter(cat)}
            className={`px-3 py-1.5 rounded-[2px] border text-xs font-semibold cursor-pointer ${
              catFilter === cat ? "bg-[#b94700] text-white border-[#b94700]" : "bg-white text-slate-700 border-slate-300 hover:border-[#b94700]"
            }`}
          >
            {CAT_LABELS[cat]}
          </button>
        ))}
      </div>

      {/* Checklist Table */}
      {query.isPending ? (
        <div className="border border-slate-300 bg-white p-4">
          <RowsPlaceholder rows={5} />
        </div>
      ) : query.isError ? (
        <Retry retry={() => void query.refetch()} />
      ) : (
        <div className="rounded-[2px] border border-slate-300 bg-white overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#faf9f7] border-b border-slate-300 text-[10px] uppercase tracking-wider text-slate-600">
              <tr>
                <th className="py-3 px-4">Code</th>
                <th className="py-3 px-3">Deliverable Item</th>
                <th className="py-3 px-3">Owner</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-4 text-right">Update</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {items.map((item) => (
                <tr key={item.id} className="hover:bg-[#faf8f5]">
                  <td className="py-3 px-4 font-mono font-bold text-[#140b07] whitespace-nowrap">
                    {item.code}
                    <div className="text-[10px] font-sans font-normal text-slate-500">
                      {CAT_LABELS[item.category]}
                    </div>
                  </td>
                  <td className="py-3 px-3 min-w-[240px]">
                    <div className="font-semibold text-[#140b07]">{item.title}</div>
                    {item.notes && <div className="text-[11px] text-slate-500 mt-0.5">{item.notes}</div>}
                    {item.signedOffBy && (
                      <div className="text-[11px] text-emerald-700 font-semibold mt-0.5 inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" />
                        Signed off by {item.signedOffBy.name}
                      </div>
                    )}
                  </td>
                  <td className="py-3 px-3 text-slate-600 whitespace-nowrap">{item.owner || "—"}</td>
                  <td className="py-3 px-3 whitespace-nowrap">
                    <span className={`px-2 py-0.5 border text-[10px] font-bold uppercase ${STATUS_STYLE[item.status]}`}>
                      {item.status.replace("_", " ")}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    {canEdit && item.status !== "SIGNED_OFF" ? (
                      <div className="inline-flex gap-1.5">
                        {item.category !== "SIGN_OFF" && item.status !== "PASSED" && (
                          <button
                            type="button"
                            onClick={() => void updateStatus(item, "PASSED")}
                            className="px-2 py-1 border border-emerald-300 bg-emerald-50 text-emerald-800 text-[10px] font-bold cursor-pointer"
                          >
                            Pass
                          </button>
                        )}
                        {item.category === "SIGN_OFF" && canSignOff && (
                          <button
                            type="button"
                            onClick={() => void updateStatus(item, "SIGNED_OFF")}
                            className="px-2.5 py-1 bg-[#b94700] text-white text-[10px] font-bold cursor-pointer"
                          >
                            Sign Off
                          </button>
                        )}
                      </div>
                    ) : (
                      <span className="text-[11px] text-slate-400">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
