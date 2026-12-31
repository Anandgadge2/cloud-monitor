"use client";

import type { AuthUser } from "@/types/portal";
import { can } from "@/lib/access";
import React, { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import {
  ArrowRightLeft,
  Building2,
  History,
  LayoutGrid,
  List,
  Loader2,
  Mail,
  MapPin,
  Network,
  Phone,
  Plus,
  Search,
  UserCheck,
  X,
} from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { RoleBadge, StatusBadge } from "@/components/ui/StatusBadge";
import { SmoothTabs } from "@/components/ui/SmoothTabs";
import { formatRecordId, RecordIdButton, ViewEyeButton } from "@/components/ui/RecordDetailsModal";
import { useClientPagination } from "@/components/dashboard/PagedList";
import { apiFetch } from "@/lib/api";
import { formatDate, formatINR } from "@/lib/utils";
import type { OfficeRecord, OfficerPostingRecord, Role } from "@/types/portal";
import {
  WORKLOAD_STYLES,
  officerInitials,
  type DeptOption,
  type OfficerRecord,
  type WorkloadLevel,
} from "./types";

export function OfficeHierarchyTab({
  user,
  departments,
  offices,
  officers,
  mr,
  onMutated,
}: {
  user: AuthUser;
  departments: DeptOption[];
  offices: OfficeRecord[];
  officers: OfficerRecord[];
  mr: boolean;
  onMutated: () => void;
}) {
  const t = useTranslations();
  const canManage = can(user, "office:manage");

  const [search, setSearch] = useState("");
  const [deptFilter, setDeptFilter] = useState("ALL");
  const [officeFilter, setOfficeFilter] = useState("ALL");
  const [roleFilter, setRoleFilter] = useState("ALL");
  const [loadFilter, setLoadFilter] = useState<"ALL" | WorkloadLevel>("ALL");
  const [view, setView] = useState<"cards" | "table" | "tree">("tree");

  const [selected, setSelected] = useState<OfficerRecord | null>(null);
  const [postings, setPostings] = useState<OfficerPostingRecord[]>([]);
  const [loadingPostings, setLoadingPostings] = useState(false);

  const [addOfficeOpen, setAddOfficeOpen] = useState(false);
  const [officeForm, setOfficeForm] = useState({
    code: "",
    name: "",
    teamName: "",
    location: "",
    departmentId: "",
    parentOfficeId: "",
  });

  const [transferTarget, setTransferTarget] = useState<OfficerRecord | null>(null);
  const [transferForm, setTransferForm] = useState({
    officeId: "",
    departmentId: "",
    designation: "",
    supervisorId: "",
    effectiveDate: new Date().toISOString().slice(0, 10),
    reason: "",
  });
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const openOfficer = async (o: OfficerRecord) => {
    setSelected(o);
    setPostings([]);
    setLoadingPostings(true);
    try {
      const res = await apiFetch(`/api/office/officers/${o.id}/postings`);
      const json = await res.json();
      if (res.ok && json.success) setPostings(json.data.postings ?? []);
    } finally {
      setLoadingPostings(false);
    }
  };

  const openTransfer = (o: OfficerRecord) => {
    setTransferTarget(o);
    setTransferForm({
      officeId: o.officeId || "",
      departmentId: o.departmentId || "",
      designation: o.designation || "",
      supervisorId: o.supervisorId || "",
      effectiveDate: new Date().toISOString().slice(0, 10),
      reason: "",
    });
  };

  const handleCreateOffice = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const res = await apiFetch("/api/office/offices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: officeForm.code,
          name: officeForm.name,
          teamName: officeForm.teamName || undefined,
          location: officeForm.location || undefined,
          departmentId: officeForm.departmentId || undefined,
          parentOfficeId: officeForm.parentOfficeId || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Failed to create office");
      setAddOfficeOpen(false);
      setOfficeForm({ code: "", name: "", teamName: "", location: "", departmentId: "", parentOfficeId: "" });
      setFeedback({ type: "ok", text: `Office ${json.data.office.code} registered.` });
      onMutated();
    } catch (err) {
      setFeedback({ type: "err", text: err instanceof Error ? err.message : "Create office failed" });
    } finally {
      setSaving(false);
    }
  };

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferTarget) return;
    setSaving(true);
    setFeedback(null);
    try {
      const res = await apiFetch(`/api/office/officers/${transferTarget.id}/transfer`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          officeId: transferForm.officeId || null,
          departmentId: transferForm.departmentId || null,
          designation: transferForm.designation,
          supervisorId: transferForm.supervisorId || null,
          effectiveDate: transferForm.effectiveDate,
          reason: transferForm.reason,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Transfer failed");
      setTransferTarget(null);
      setSelected(null);
      setFeedback({
        type: "ok",
        text: `Posting updated for ${transferTarget.name}. Previous posting archived in history.`,
      });
      onMutated();
    } catch (err) {
      setFeedback({ type: "err", text: err instanceof Error ? err.message : "Transfer failed" });
    } finally {
      setSaving(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return officers.filter((o) => {
      if (deptFilter !== "ALL") {
        if (deptFilter === "MAHAIT" && o.departmentId) return false;
        if (deptFilter !== "MAHAIT" && o.departmentId !== deptFilter) return false;
      }
      if (officeFilter !== "ALL" && o.officeId !== officeFilter) return false;
      if (roleFilter !== "ALL" && o.role !== roleFilter) return false;
      if (loadFilter !== "ALL" && o.workload.level !== loadFilter) return false;
      if (!q) return true;
      return (
        o.name.toLowerCase().includes(q) ||
        o.email.toLowerCase().includes(q) ||
        (o.employeeCode || "").toLowerCase().includes(q) ||
        (o.designation || "").toLowerCase().includes(q) ||
        (o.office?.name || "").toLowerCase().includes(q) ||
        (o.department?.name || "").toLowerCase().includes(q)
      );
    });
  }, [officers, search, deptFilter, officeFilter, roleFilter, loadFilter]);

  const pager = useClientPagination(
    filtered,
    `${search}|${deptFilter}|${officeFilter}|${roleFilter}|${loadFilter}|${view}`,
    view === "cards" ? 12 : 20,
  );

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

      {/* Filter & View Bar */}
      <div className="rounded-[2px] bg-white border border-slate-300 p-3.5 flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={mr ? "अधिकारी आयडी, नाव, कार्यालय शोधा..." : "Search ID, name, designation, office..."}
            className="w-full h-9 pl-9 pr-3 rounded-[2px] border border-slate-300 text-xs focus:outline-none focus:border-[#b94700]"
          />
        </div>
        <select
          value={deptFilter}
          onChange={(e) => setDeptFilter(e.target.value)}
          className="h-9 px-2.5 rounded-[2px] border border-slate-300 text-xs bg-white"
        >
          <option value="ALL">{mr ? "सर्व विभाग" : "All Departments"}</option>
          <option value="MAHAIT">MahaIT Core</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>
              {d.code} — {d.name}
            </option>
          ))}
        </select>
        <select
          value={officeFilter}
          onChange={(e) => setOfficeFilter(e.target.value)}
          className="h-9 px-2.5 rounded-[2px] border border-slate-300 text-xs bg-white"
        >
          <option value="ALL">{mr ? "सर्व कार्यालये" : "All Offices"}</option>
          {offices.map((off) => (
            <option key={off.id} value={off.id}>
              {off.code} — {off.name}
            </option>
          ))}
        </select>
        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="h-9 px-2.5 rounded-[2px] border border-slate-300 text-xs bg-white"
        >
          <option value="ALL">{mr ? "सर्व भूमिका" : "All Roles"}</option>
          {(["DEPT_NODAL_OFFICER", "DEPT_APPROVING_AUTH", "MAHAIT_REVIEWER", "MAHAIT_FINANCE", "MAHAIT_ADMIN", "AUDITOR"] as Role[]).map((r) => (
            <option key={r} value={r}>
              {t(`roles.${r}`)}
            </option>
          ))}
        </select>
        <select
          value={loadFilter}
          onChange={(e) => setLoadFilter(e.target.value as "ALL" | WorkloadLevel)}
          className="h-9 px-2.5 rounded-[2px] border border-slate-300 text-xs bg-white"
        >
          <option value="ALL">{mr ? "सर्व कार्यभार" : "All Loads"}</option>
          {(["OVERLOADED", "HEAVY", "BALANCED", "LIGHT"] as WorkloadLevel[]).map((lvl) => (
            <option key={lvl} value={lvl}>
              {mr ? WORKLOAD_STYLES[lvl].labelMr : WORKLOAD_STYLES[lvl].label}
            </option>
          ))}
        </select>

        <SmoothTabs
          layoutId="officeDirView"
          variant="segmented"
          activeKey={view}
          onChange={setView}
          tabs={[
            { key: "tree", label: "", icon: Network, title: "Office Hierarchy" },
            { key: "cards", label: "", icon: LayoutGrid, title: "Officer Cards" },
            { key: "table", label: "", icon: List, title: "Directory Table" },
          ]}
        />

        {canManage && (
          <button
            type="button"
            onClick={() => setAddOfficeOpen(true)}
            className="h-9 px-3 rounded-[2px] bg-[#140b07] hover:bg-[#b94700] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            {mr ? "कार्यालय जोडा" : "Add Office"}
          </button>
        )}
      </div>

      {/* Hierarchy Tree View */}
      {view === "tree" && (
        <div className="grid md:grid-cols-2 gap-4">
          {offices.map((off) => {
            const members = filtered.filter((o) => o.officeId === off.id);
            const head = officers.find((o) => o.id === off.headOfficerId);
            const parent = offices.find((p) => p.id === off.parentOfficeId);
            return (
              <section
                key={off.id}
                className="rounded-[2px] border border-slate-300 border-t-[3px] border-t-[#140b07] bg-white overflow-hidden"
              >
                <div className="px-4 py-3 bg-[#faf9f7] border-b border-slate-200 flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 bg-[#140b07] text-white">
                        {off.code}
                      </span>
                      <h3 className="text-sm font-bold text-[#140b07] truncate">{off.name}</h3>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-600">
                      {off.teamName && <span>Team: <strong>{off.teamName}</strong></span>}
                      {off.location && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3 h-3" />
                          {off.location}
                        </span>
                      )}
                      {parent && <span>Reports to: {parent.code}</span>}
                    </div>
                  </div>
                  <span className="text-[11px] font-semibold text-slate-600 tabular-nums shrink-0">
                    {members.length} {mr ? "अधिकारी" : "officers"}
                  </span>
                </div>

                {head && (
                  <div className="px-4 py-2 bg-orange-50/70 border-b border-slate-200 text-[11px] flex items-center gap-1.5 text-[#7c2d12]">
                    <UserCheck className="w-3.5 h-3.5 text-[#b94700] shrink-0" />
                    <span>
                      Head: <strong>{head.name}</strong> ({head.designation || t(`roles.${head.role}`)})
                    </span>
                  </div>
                )}

                <div className="divide-y divide-slate-100">
                  {members.length === 0 ? (
                    <div className="px-4 py-5 text-xs text-slate-500">
                      {mr ? "या कार्यालयात जुळणारे अधिकारी नाहीत." : "No matching officers posted to this office."}
                    </div>
                  ) : (
                    members.map((m) => (
                      <div
                        key={m.id}
                        className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs hover:bg-[#faf8f5]"
                      >
                        <button
                          type="button"
                          onClick={() => void openOfficer(m)}
                          className="text-left min-w-0 flex-1 cursor-pointer"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-[10px] font-semibold text-slate-500">
                              {m.employeeCode || formatRecordId("OFF", m.id)}
                            </span>
                            <span className="font-semibold text-[#140b07]">{m.name}</span>
                            {m.workload.isOverAllocated && (
                              <span className="px-1.5 py-0.5 text-[10px] font-bold bg-rose-50 text-rose-800 border border-rose-300">
                                {m.workload.allocationPercent}% !
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate mt-0.5">
                            {m.designation || t(`roles.${m.role}`)}
                            {m.supervisor ? ` · Reports to ${m.supervisor.name}` : ""}
                          </div>
                        </button>
                        {canManage && (
                          <button
                            type="button"
                            onClick={() => openTransfer(m)}
                            title="Transfer posting"
                            className="px-2 py-1 rounded-[2px] border border-slate-300 hover:border-[#b94700] text-[10px] font-semibold text-slate-700 cursor-pointer shrink-0 inline-flex items-center gap-1"
                          >
                            <ArrowRightLeft className="w-3 h-3" />
                            Transfer
                          </button>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Cards View */}
      {view === "cards" && (
        <>
          <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
            {pager.items.map((o) => {
              const style = WORKLOAD_STYLES[o.workload.level];
              return (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => void openOfficer(o)}
                  className="text-left rounded-[2px] bg-white border border-slate-300 hover:border-[#b94700] p-4 transition-colors space-y-3 cursor-pointer"
                >
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 bg-[#140b07] text-white font-bold text-xs flex items-center justify-center shrink-0">
                      {officerInitials(o.name)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-[#140b07] truncate">{o.name}</span>
                        <span className="font-mono text-[10px] text-slate-500">
                          {o.employeeCode || formatRecordId("OFF", o.id)}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 truncate">{o.designation || t(`roles.${o.role}`)}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <RoleBadge role={o.role} light />
                        <span className="text-[11px] text-slate-500">{o.office?.code || o.department?.code || "MahaIT"}</span>
                      </div>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-slate-600">Allocation / Load</span>
                      <span className={`px-1.5 py-0.5 border text-[10px] font-bold uppercase ${style.badge}`}>
                        {o.workload.allocationPercent ?? o.workload.capacityPercent}% · {style.label}
                      </span>
                    </div>
                    <div className="h-1.5 bg-slate-200 overflow-hidden">
                      <div
                        className={`h-full ${style.bar}`}
                        style={{ width: `${Math.min(100, o.workload.allocationPercent ?? o.workload.capacityPercent)}%` }}
                      />
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
          {pager.controls}
        </>
      )}

      {/* Table View */}
      {view === "table" && (
        <div className="rounded-[2px] bg-white border border-slate-300 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#faf9f7] border-b border-slate-300 text-slate-600 uppercase text-[10px] tracking-wider">
              <tr>
                <th className="py-3 px-4">ID</th>
                <th className="py-3 px-3">Officer</th>
                <th className="py-3 px-3">Office / Dept</th>
                <th className="py-3 px-3">Supervisor</th>
                <th className="py-3 px-3">Posted Since</th>
                <th className="py-3 px-3">Allocation</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {pager.items.map((o) => {
                const style = WORKLOAD_STYLES[o.workload.level];
                return (
                  <tr key={o.id} className="hover:bg-[#faf8f5]">
                    <td className="py-3 px-4">
                      <RecordIdButton
                        idLabel={o.employeeCode || formatRecordId("OFF", o.id)}
                        onClick={() => void openOfficer(o)}
                      />
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-bold text-[#140b07]">{o.name}</div>
                      <div className="text-[11px] text-slate-500">{o.designation || t(`roles.${o.role}`)}</div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-medium">{o.office?.name || "HQ"}</div>
                      <div className="text-[11px] text-slate-500">{o.department?.name || "MahaIT Core"}</div>
                    </td>
                    <td className="py-3 px-3 text-slate-600">{o.supervisor?.name || "—"}</td>
                    <td className="py-3 px-3 tabular-nums text-slate-600">
                      {o.postingStartDate ? formatDate(o.postingStartDate) : formatDate(o.createdAt)}
                    </td>
                    <td className="py-3 px-3">
                      <span className={`px-1.5 py-0.5 border text-[10px] font-bold uppercase ${style.badge}`}>
                        {o.workload.allocationPercent ?? 0}%
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {canManage && (
                          <button
                            type="button"
                            onClick={() => openTransfer(o)}
                            className="px-2 py-1 border border-slate-300 hover:border-[#b94700] text-[10px] font-semibold cursor-pointer"
                          >
                            Transfer
                          </button>
                        )}
                        <ViewEyeButton onClick={() => void openOfficer(o)} label={`View ${o.name}`} />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {pager.controls}
        </div>
      )}

      {/* Officer Detail & Posting History Drawer */}
      {selected && (
        <div className="fixed inset-0 z-50 bg-black/45 flex justify-end" onClick={() => setSelected(null)}>
          <div
            className="w-full max-w-xl bg-white border-l-2 border-[#140b07] h-full overflow-y-auto p-6 shadow-2xl space-y-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 bg-[#140b07] text-white font-bold flex items-center justify-center shrink-0">
                  {officerInitials(selected.name)}
                </div>
                <div>
                  <div className="font-mono text-[11px] font-bold text-[#b94700]">
                    {selected.employeeCode || formatRecordId("OFF", selected.id)}
                  </div>
                  <h2 className="text-lg font-bold text-[#140b07]">{selected.name}</h2>
                  <p className="text-xs text-slate-600">{selected.designation || t(`roles.${selected.role}`)}</p>
                </div>
              </div>
              <button type="button" onClick={() => setSelected(null)} className="p-1.5 hover:bg-slate-100 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid sm:grid-cols-2 gap-2.5 text-xs">
              <div className="border border-slate-200 bg-[#faf9f7] p-3 flex items-center gap-2">
                <Mail className="w-4 h-4 text-slate-400 shrink-0" />
                <span className="truncate">{selected.email}</span>
              </div>
              <div className="border border-slate-200 bg-[#faf9f7] p-3 flex items-center gap-2">
                <Phone className="w-4 h-4 text-slate-400 shrink-0" />
                <span>{selected.phone || "Not provided"}</span>
              </div>
              <div className="sm:col-span-2 border border-slate-200 bg-[#faf9f7] p-3 flex items-center gap-2">
                <Building2 className="w-4 h-4 text-slate-400 shrink-0" />
                <span>
                  {selected.office?.name || "HQ"} · {selected.department?.name || "MahaIT Core"}
                  {selected.supervisor ? ` · Supervisor: ${selected.supervisor.name}` : ""}
                </span>
              </div>
            </div>

            {/* Posting History Timeline */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#140b07] inline-flex items-center gap-1.5">
                  <History className="w-4 h-4 text-[#b94700]" />
                  {mr ? "पदस्थापना इतिहास" : "Posting History"}
                </h3>
                {canManage && (
                  <button
                    type="button"
                    onClick={() => openTransfer(selected)}
                    className="px-2.5 py-1 bg-[#b94700] text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <ArrowRightLeft className="w-3 h-3" />
                    Record Transfer
                  </button>
                )}
              </div>
              {loadingPostings ? (
                <p className="text-xs text-slate-500">Loading posting history...</p>
              ) : postings.length === 0 ? (
                <div className="border border-slate-200 p-3 text-xs text-slate-600">
                  Current posting since {formatDate(selected.postingStartDate || selected.createdAt)} — no prior transfers recorded.
                </div>
              ) : (
                <ol className="space-y-2 border-l-2 border-[#b94700] pl-4">
                  {postings.map((p) => (
                    <li key={p.id} className="border border-slate-200 p-3 text-xs space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[#140b07]">{p.designation}</span>
                        <span
                          className={`px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                            p.isCurrent ? "bg-emerald-50 text-emerald-800 border border-emerald-300" : "bg-slate-100 text-slate-600 border border-slate-300"
                          }`}
                        >
                          {p.isCurrent ? "Current" : "Archived"}
                        </span>
                      </div>
                      <div className="text-slate-600">
                        {p.office?.name || "HQ"} · {p.department?.name || "MahaIT Core"}
                      </div>
                      <div className="text-[11px] text-slate-500 tabular-nums">
                        {formatDate(p.startDate)} → {p.endDate ? formatDate(p.endDate) : "Present"}
                        {p.supervisor ? ` · Reports to ${p.supervisor.name}` : ""}
                      </div>
                      {p.reason && <div className="text-[11px] text-slate-700 italic">{p.reason}</div>}
                    </li>
                  ))}
                </ol>
              )}
            </div>

            {/* Assigned Projects Summary */}
            <div className="space-y-2.5">
              <h3 className="text-sm font-bold text-[#140b07]">Assigned Projects ({selected.projects.length})</h3>
              {selected.projects.map((p) => (
                <div key={p.id} className="border border-slate-200 p-3 text-xs flex items-center justify-between gap-2">
                  <div>
                    <div className="font-mono font-bold text-slate-500">{p.code}</div>
                    <div className="font-semibold text-[#140b07]">{p.name}</div>
                    <div className="text-[11px] text-slate-500 tabular-nums">
                      {formatINR(p.utilizedBudget)} / {formatINR(p.sanctionedBudget)}
                    </div>
                  </div>
                  <StatusBadge status={p.status} />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Add Office Modal */}
      <Modal
        open={canManage && addOfficeOpen}
        onClose={() => !saving && setAddOfficeOpen(false)}
        title="Register Office / Team Unit"
        subtitle="Map a new office, cell, or team into the reporting hierarchy."
        size="lg"
        busy={saving}
      >
        <form onSubmit={handleCreateOffice} className="space-y-3 text-xs">
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Office Code *</label>
              <input
                required
                value={officeForm.code}
                onChange={(e) => setOfficeForm((p) => ({ ...p, code: e.target.value }))}
                placeholder="e.g. DIT-NAG"
                className="w-full h-9 px-3 rounded-[2px] border border-slate-300"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Office Name *</label>
              <input
                required
                value={officeForm.name}
                onChange={(e) => setOfficeForm((p) => ({ ...p, name: e.target.value }))}
                placeholder="e.g. Nagpur Regional Cloud Cell"
                className="w-full h-9 px-3 rounded-[2px] border border-slate-300"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Team Name</label>
              <input
                value={officeForm.teamName}
                onChange={(e) => setOfficeForm((p) => ({ ...p, teamName: e.target.value }))}
                placeholder="e.g. Delivery & Billing Wing"
                className="w-full h-9 px-3 rounded-[2px] border border-slate-300"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Location</label>
              <input
                value={officeForm.location}
                onChange={(e) => setOfficeForm((p) => ({ ...p, location: e.target.value }))}
                placeholder="e.g. Civil Lines, Nagpur"
                className="w-full h-9 px-3 rounded-[2px] border border-slate-300"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Department</label>
              <select
                value={officeForm.departmentId}
                onChange={(e) => setOfficeForm((p) => ({ ...p, departmentId: e.target.value }))}
                className="w-full h-9 px-3 rounded-[2px] border border-slate-300 bg-white"
              >
                <option value="">MahaIT Core</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.code} — {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Parent Office</label>
              <select
                value={officeForm.parentOfficeId}
                onChange={(e) => setOfficeForm((p) => ({ ...p, parentOfficeId: e.target.value }))}
                className="w-full h-9 px-3 rounded-[2px] border border-slate-300 bg-white"
              >
                <option value="">Top-Level Unit</option>
                {offices.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.code} — {o.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button type="button" onClick={() => setAddOfficeOpen(false)} className="px-4 py-2 border border-slate-300 font-semibold cursor-pointer">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="px-4 py-2 bg-[#b94700] text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer">
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Create Office
            </button>
          </div>
        </form>
      </Modal>

      {/* Transfer Officer Modal */}
      <Modal
        open={canManage && Boolean(transferTarget)}
        onClose={() => !saving && setTransferTarget(null)}
        title={transferTarget ? `Transfer ${transferTarget.name}` : "Transfer Officer"}
        subtitle="Closes current posting and preserves full posting history in the audit log."
        size="lg"
        busy={saving}
      >
        <form onSubmit={handleTransfer} className="space-y-3 text-xs">
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">New Office</label>
              <select
                value={transferForm.officeId}
                onChange={(e) => setTransferForm((p) => ({ ...p, officeId: e.target.value }))}
                className="w-full h-9 px-3 rounded-[2px] border border-slate-300 bg-white"
              >
                <option value="">Unassigned / HQ</option>
                {offices.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.code} — {o.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">New Designation *</label>
              <input
                required
                value={transferForm.designation}
                onChange={(e) => setTransferForm((p) => ({ ...p, designation: e.target.value }))}
                className="w-full h-9 px-3 rounded-[2px] border border-slate-300"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Reporting Supervisor</label>
              <select
                value={transferForm.supervisorId}
                onChange={(e) => setTransferForm((p) => ({ ...p, supervisorId: e.target.value }))}
                className="w-full h-9 px-3 rounded-[2px] border border-slate-300 bg-white"
              >
                <option value="">None (Top level)</option>
                {officers
                  .filter((o) => o.id !== transferTarget?.id)
                  .map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name} ({o.designation || o.role})
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Effective Date *</label>
              <input
                type="date"
                required
                value={transferForm.effectiveDate}
                onChange={(e) => setTransferForm((p) => ({ ...p, effectiveDate: e.target.value }))}
                className="w-full h-9 px-3 rounded-[2px] border border-slate-300"
              />
            </div>
          </div>
          <div>
            <label className="block font-semibold mb-1">Transfer Order / Reason *</label>
            <textarea
              required
              minLength={5}
              rows={2}
              value={transferForm.reason}
              onChange={(e) => setTransferForm((p) => ({ ...p, reason: e.target.value }))}
              placeholder="e.g. Govt transfer order No. DIT/2026/210"
              className="w-full p-3 rounded-[2px] border border-slate-300"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button type="button" onClick={() => setTransferTarget(null)} className="px-4 py-2 border border-slate-300 font-semibold cursor-pointer">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="px-4 py-2 bg-[#b94700] text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer">
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Record Transfer
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
