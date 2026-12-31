"use client";

import type { AuthUser } from "@/types/portal";
import { can } from "@/lib/access";
import React, { useState } from "react";
import * as XLSX from "xlsx";
import { Download, FileSpreadsheet, FileText, ShieldAlert } from "lucide-react";
import { useResource } from "@/components/dashboard/queries";
import { apiUrl } from "@/lib/api";
import { formatDate } from "@/lib/utils";
import type { AuditLogRecord } from "@/types/portal";
import type { OfficerRecord } from "./types";

const REPORT_TYPES = [
  { key: "workloads", title: "Officer & Office Workloads", desc: "Active projects, open/overdue tasks, and allocation % (>100% flagged)." },
  { key: "budgets", title: "Project Budgets", desc: "Sanctioned vs. utilized budgets, validity dates, and department breakdown." },
  { key: "orders", title: "Order Status", desc: "Requisitions, scrutiny state, issued Work Order numbers, and contract values." },
  { key: "invoices", title: "Invoices", desc: "Invoice verification states, CSP codes, billing periods, and gross values." },
  { key: "payments", title: "Two-Leg Payments", desc: "Leg 1 (Dept→MahaIT) and Leg 2 (MahaIT→CSP) amounts, TDS, and UTR refs." },
] as const;

export function OfficeReportsAuditTab({
  user,
  officers,
  mr,
  isDemo,
}: {
  user: AuthUser;
  officers: OfficerRecord[];
  mr: boolean;
  isDemo: boolean;
}) {
  const canAudit = can(user, "audit:read");
  const auditQuery = useResource<{ logs: AuditLogRecord[] }>(canAudit ? "/api/office/audit" : null);
  const [notice, setNotice] = useState<string | null>(null);

  const exportDemoSheet = (type: string, format: "csv" | "xlsx") => {
    const rows =
      type === "workloads"
        ? officers.map((o) => ({
            EmployeeID: o.employeeCode || "-",
            Officer: o.name,
            Office: o.office?.name || "HQ",
            Role: o.role,
            AllocationPct: o.workload.allocationPercent ?? 0,
            OpenTasks: o.metrics.openTasks ?? 0,
            OverdueTasks: o.metrics.overdueTasks ?? 0,
            Flag: o.workload.isOverAllocated ? "OVER >100%" : "OK",
          }))
        : officers.flatMap((o) =>
            o.projects.map((p) => ({
              Officer: o.name,
              ProjectCode: p.code,
              Project: p.name,
              Status: p.status,
              SanctionedINR: p.sanctionedBudget,
              UtilizedINR: p.utilizedBudget,
            })),
          );
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, type.toUpperCase());
    if (format === "xlsx") {
      XLSX.writeFile(wb, `mahait-${type}-report.xlsx`);
    } else {
      XLSX.writeFile(wb, `mahait-${type}-report.csv`, { bookType: "csv" });
    }
    setNotice(`Downloaded ${type} report (${format.toUpperCase()}).`);
  };

  const handleDownload = (type: string, format: "pdf" | "csv" | "xlsx") => {
    if (format === "xlsx" || isDemo) {
      if (isDemo && format === "pdf") {
        setNotice("PDF export streams directly from the Express backend (pdf-lib). Switch to live mode or export Excel/CSV in sample mode.");
        return;
      }
      exportDemoSheet(type, format === "pdf" ? "csv" : format);
      return;
    }
    window.open(apiUrl(`/api/office/reports/export?type=${type}&format=${format}`), "_blank");
  };

  return (
    <div className="space-y-5">
      {notice && (
        <div className="rounded-[2px] border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs text-blue-900 flex items-center justify-between">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="cursor-pointer font-bold">
            ×
          </button>
        </div>
      )}

      {/* Report Export Grid */}
      {can(user, "reports:read") && <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
        {REPORT_TYPES.map((rep) => (
          <div
            key={rep.key}
            className="rounded-[2px] border border-slate-300 border-t-[3px] border-t-[#140b07] bg-white p-4 flex flex-col justify-between gap-4"
          >
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-[#140b07]">{rep.title}</h3>
              <p className="text-xs text-slate-600 leading-relaxed">{rep.desc}</p>
            </div>
            <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => handleDownload(rep.key, "pdf")}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[2px] bg-[#140b07] hover:bg-[#b94700] text-white text-[11px] font-semibold cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" />
                PDF
              </button>
              <button
                type="button"
                onClick={() => handleDownload(rep.key, "xlsx")}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[2px] border border-slate-300 bg-white hover:border-[#b94700] text-slate-800 text-[11px] font-semibold cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Excel
              </button>
              <button
                type="button"
                onClick={() => handleDownload(rep.key, "csv")}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[2px] border border-slate-300 bg-white hover:border-[#b94700] text-slate-800 text-[11px] font-semibold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                CSV
              </button>
            </div>
          </div>
        ))}
      </div>}

      {/* Scoped Immutable Audit History */}
      {canAudit && <section className="rounded-[2px] border border-slate-300 bg-white overflow-x-auto">
        <div className="px-4 py-3 bg-[#faf9f7] border-b border-slate-300 flex items-center justify-between gap-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#140b07] inline-flex items-center gap-1.5">
            <ShieldAlert className="w-4 h-4 text-[#b94700]" />
            {mr ? "कार्यालय व नियुक्ती लेखापरीक्षण नोंदी" : "Office, Assignment & Approval Audit History"}
          </h3>
          <span className="text-[11px] text-slate-500">Immutable · Role & Office Scoped</span>
        </div>
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 text-[10px] uppercase tracking-wider text-slate-500">
            <tr>
              <th className="py-2.5 px-4">Timestamp</th>
              <th className="py-2.5 px-3">Action</th>
              <th className="py-2.5 px-3">Entity</th>
              <th className="py-2.5 px-3">Actor</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {(auditQuery.data?.logs ?? []).slice(0, 25).map((log) => (
              <tr key={log.id} className="hover:bg-[#faf8f5]">
                <td className="py-2.5 px-4 tabular-nums whitespace-nowrap text-slate-600">
                  {formatDate(log.createdAt)}
                </td>
                <td className="py-2.5 px-3 font-mono font-bold text-[#140b07]">
                  {log.action}
                </td>
                <td className="py-2.5 px-3 text-slate-700">
                  {log.entityType} · <span className="font-mono text-[11px] text-slate-500">{log.entityId}</span>
                </td>
                <td className="py-2.5 px-3 text-slate-600">
                  {log.actorEmail || "System"} ({log.actorRole || "—"})
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>}
    </div>
  );
}
