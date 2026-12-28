"use client";

import React, { useMemo, useState } from "react";
import {
  Building2,
  CheckCircle2,
  Clock,
  IndianRupee,
  Loader2,
  Plus,
  Search,
  Upload,
  X,
} from "lucide-react";
import { useDashboardUser } from "@/components/layout/DashboardShell";
import {
  RowsPlaceholder,
  Retry,
  useResource,
} from "@/components/dashboard/queries";
import { useClientPagination } from "@/components/dashboard/PagedList";
import {
  OnboardingHeader,
  apiJson,
} from "@/components/onboarding/OnboardingHeader";
import { KpiCard, KpiGrid } from "@/components/ui/KpiCard";
import { Modal } from "@/components/ui/Modal";
import { PageHelpBanner } from "@/components/ui/PageHelpBanner";
import {
  RecordDetailsModal,
  RecordIdButton,
  ViewEyeButton,
} from "@/components/ui/RecordDetailsModal";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { apiUrl, uploadEvidence } from "@/lib/api";
import { formatDate, formatINR } from "@/lib/utils";
import type { DepartmentRecord, OnboardingStatus } from "@/types/portal";

const SAMPLE_DEPT_CSV = `code,name,allocatedBudget,nodalOfficerEmail,gstin,tan
AGRI,Agriculture Department,5000000,nodal.agri@maharashtra.gov.in,,
EDU,School Education Department,4000000,nodal.edu@maharashtra.gov.in,,`;

export default function DepartmentsOnboardingPage() {
  const { user } = useDashboardUser();
  const canCreate = user.role === "MAHAIT_ADMIN";

  const deptQuery = useResource<{ departments: DepartmentRecord[] }>(
    "/api/departments",
  );
  const departments = useMemo(
    () => deptQuery.data?.departments ?? [],
    [deptQuery.data],
  );
  const loading = deptQuery.isPending;
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | OnboardingStatus>(
    "ALL",
  );
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [selectedDept, setSelectedDept] = useState<DepartmentRecord | null>(
    null,
  );
  const [modalError, setModalError] = useState<string | null>(null);
  const [mode, setMode] = useState<"single" | "bulk">("single");
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    code: "",
    name: "",
    nameMr: "",
    allocatedBudget: "",
    nodalOfficerEmail: "",
    gstin: "",
    tan: "",
    address: "",
    kycDocUrl: "",
  });

  const [bulkCsv, setBulkCsv] = useState(SAMPLE_DEPT_CSV);
  const [bulkSummary, setBulkSummary] = useState<string | null>(null);
  const [kycUploading, setKycUploading] = useState(false);
  const [kycFileName, setKycFileName] = useState("");
  const [kycUploadError, setKycUploadError] = useState<string | null>(null);

  const handleKycUpload = async (file: File | undefined) => {
    if (!file) return;
    setKycUploading(true);
    setKycUploadError(null);
    try {
      const uploadedPath = await uploadEvidence(file);
      setForm((prev) => ({ ...prev, kycDocUrl: uploadedPath }));
      setKycFileName(file.name);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message.replace(/\.+$/, "")
          : "Upload failed";
      setKycUploadError(
        `${msg}. You can paste a document URL below instead.`,
      );
    } finally {
      setKycUploading(false);
    }
  };

  const loadDepartments = async () => {
    await deptQuery.refetch();
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return departments.filter((d) => {
      if (statusFilter !== "ALL" && d.status !== statusFilter) return false;
      if (!q) return true;
      return (
        d.name.toLowerCase().includes(q) ||
        d.code.toLowerCase().includes(q) ||
        (d.nodalOfficerEmail ?? "").toLowerCase().includes(q)
      );
    });
  }, [departments, search, statusFilter]);

  const pager = useClientPagination(filtered, `${search}|${statusFilter}`, 20);

  const handleSingleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    setModalError(null);
    try {
      await apiJson("/api/departments", {
        method: "POST",
        body: JSON.stringify({
          code: form.code.trim().toUpperCase(),
          name: form.name.trim(),
          nameMr: form.nameMr.trim() || undefined,
          allocatedBudget: form.allocatedBudget.trim() || "0",
          nodalOfficerEmail: form.nodalOfficerEmail.trim() || undefined,
          gstin: form.gstin.trim().toUpperCase() || undefined,
          tan: form.tan.trim().toUpperCase() || undefined,
          address: form.address.trim() || undefined,
          kycDocUrl: form.kycDocUrl.trim() || undefined,
        }),
      });
      setFeedback({
        type: "success",
        text: `Registered "${form.name}" (${form.code.toUpperCase()}).`,
      });
      setModalOpen(false);
      setForm({
        code: "",
        name: "",
        nameMr: "",
        allocatedBudget: "",
        nodalOfficerEmail: "",
        gstin: "",
        tan: "",
        address: "",
        kycDocUrl: "",
      });
      setKycFileName("");
      setKycUploadError(null);
      await loadDepartments();
    } catch (err) {
      setModalError(
        err instanceof Error ? err.message : "Failed to register department",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleBulkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    setModalError(null);
    setBulkSummary(null);

    const lines = bulkCsv
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) {
      setModalError("Provide a header row plus at least one department row.");
      setSubmitting(false);
      return;
    }

    const headers = lines[0].split(",").map((h) => h.trim());
    let created = 0;
    const errors: string[] = [];

    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(",").map((c) => c.trim());
      const row: Record<string, string> = {};
      headers.forEach((h, idx) => {
        row[h] = cols[idx] ?? "";
      });
      if (!row.code || !row.name) {
        errors.push(`Row ${i}: missing code or name`);
        continue;
      }
      try {
        await apiJson("/api/departments", {
          method: "POST",
          body: JSON.stringify({
            code: row.code.toUpperCase(),
            name: row.name,
            allocatedBudget: row.allocatedBudget || "0",
            nodalOfficerEmail: row.nodalOfficerEmail || undefined,
            gstin: row.gstin ? row.gstin.toUpperCase() : undefined,
            tan: row.tan ? row.tan.toUpperCase() : undefined,
          }),
        });
        created += 1;
      } catch (err) {
        errors.push(
          `Row ${i} (${row.code}): ${err instanceof Error ? err.message : "failed"}`,
        );
      }
    }

    setBulkSummary(
      `Created ${created} department(s).${errors.length ? ` Failed: ${errors.join("; ")}` : ""}`,
    );
    await loadDepartments();
    setSubmitting(false);
  };

  const approvedCount = departments.filter((d) => d.status === "APPROVED").length;
  const pendingCount = departments.filter((d) => d.status === "PENDING").length;

  return (
    <div className="space-y-6">
      <OnboardingHeader
        title="Departments"
        subtitle="Register state government departments individually or upload multiple departments at once using CSV."
        actions={
          canCreate && (
            <>
              <button
                type="button"
                onClick={() => {
                  setModalError(null);
                  setMode("bulk");
                  setBulkSummary(null);
                  setModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Bulk Import (CSV)
              </button>
              <button
                type="button"
                onClick={() => {
                  setModalError(null);
                  setMode("single");
                  setModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 h-9 rounded-lg bg-[#0f295c] px-3.5 text-xs font-semibold text-white hover:bg-[#17397d] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Register Department
              </button>
            </>
          )
        }
      />

      <PageHelpBanner pageKey="departments" />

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

      {/* KPI Strip — 4 cards (2x2 on mobile) */}
      <KpiGrid label="Department metrics">
        <KpiCard
          label="Total Departments"
          value={departments.length}
          sub="Registered units"
          dot="bg-[#190e09]"
          icon={Building2}
          loading={loading}
          onClick={() => setStatusFilter("ALL")}
          active={statusFilter === "ALL"}
        />
        <KpiCard
          label="Approved"
          value={approvedCount}
          sub="Verified & active"
          dot="bg-emerald-600"
          icon={CheckCircle2}
          loading={loading}
          onClick={() =>
            setStatusFilter(statusFilter === "APPROVED" ? "ALL" : "APPROVED")
          }
          active={statusFilter === "APPROVED"}
        />
        <KpiCard
          label="Pending Review"
          value={pendingCount}
          sub="Awaiting approval"
          dot="bg-amber-500"
          icon={Clock}
          loading={loading}
          onClick={() =>
            setStatusFilter(statusFilter === "PENDING" ? "ALL" : "PENDING")
          }
          active={statusFilter === "PENDING"}
        />
        <KpiCard
          label="Allocated Budget"
          value={formatINR(
            departments.reduce(
              (sum, d) => sum + Number(d.allocatedBudget || 0),
              0,
            ),
          )}
          sub="Combined dept. budget"
          dot="bg-[#b94700]"
          icon={IndianRupee}
          loading={loading}
        />
      </KpiGrid>

      {/* Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search department code, name, or nodal email..."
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
          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as "ALL" | OnboardingStatus)
            }
            className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-700 focus:border-[#0f295c] focus:outline-none focus:ring-2 focus:ring-[#0f295c]/20"
          >
            <option value="ALL">All Statuses</option>
            <option value="APPROVED">Approved</option>
            <option value="PENDING">Pending</option>
            <option value="UNDER_REVIEW">Under Review</option>
            <option value="REJECTED">Rejected</option>
          </select>
        </div>
        <span className="text-xs font-medium text-slate-500 tabular-nums shrink-0">
          Showing {filtered.length} of {departments.length}
        </span>
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
        {loading ? (
          <div className="p-4">
            <RowsPlaceholder rows={5} />
          </div>
        ) : deptQuery.isError ? (
          <div className="p-6 text-center">
            <Retry retry={() => void deptQuery.refetch()} />
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500">
            <Building2 className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            No departments found. Click <strong>Register Department</strong> to
            add one.
          </div>
        ) : (
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-600">
              <tr>
                <th className="px-4 py-3 text-center w-16">Sr. No.</th>
                <th className="px-4 py-3 text-left">Dept ID</th>
                <th className="px-4 py-3 text-left">Department</th>
                <th className="px-4 py-3 text-left">Tax IDs</th>
                <th className="px-4 py-3 text-left">Nodal Officer</th>
                <th className="px-4 py-3 text-right">Allocated Budget</th>
                <th className="px-4 py-3 text-left">Status</th>
                <th className="px-4 py-3 text-center w-16">View</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pager.items.map((dept, idx) => (
                <tr key={dept.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 text-center font-mono text-xs font-semibold text-slate-500 tabular-nums">
                    {(pager.page - 1) * 20 + idx + 1}
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <RecordIdButton
                      idLabel={dept.code}
                      onClick={() => setSelectedDept(dept)}
                    />
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-900">
                      {dept.name}
                    </div>
                    {dept.nameMr && (
                      <div className="text-xs text-slate-500">
                        {dept.nameMr}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600 space-y-0.5">
                    <div>GSTIN: {dept.gstin || "—"}</div>
                    <div>TAN: {dept.tan || "—"}</div>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {dept.nodalOfficerEmail || "—"}
                  </td>
                  <td className="px-4 py-3 text-right font-semibold text-slate-900 tabular-nums">
                    {formatINR(dept.allocatedBudget)}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={dept.status} />
                  </td>
                  <td className="px-4 py-3 text-center">
                    <ViewEyeButton
                      onClick={() => setSelectedDept(dept)}
                      label={`View details for ${dept.name}`}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {pager.controls}

      <RecordDetailsModal
        open={!!selectedDept}
        onClose={() => setSelectedDept(null)}
        icon={Building2}
        title={selectedDept?.name ?? "Department Details"}
        subtitle={selectedDept ? `Dept ID: ${selectedDept.code}` : undefined}
        sections={
          selectedDept
            ? [
                {
                  title: "Department Overview",
                  icon: Building2,
                  fields: [
                    { label: "Department ID / Code", value: selectedDept.code, mono: true },
                    { label: "Status", value: <StatusBadge status={selectedDept.status} /> },
                    { label: "Name (English)", value: selectedDept.name },
                    { label: "Name (Marathi)", value: selectedDept.nameMr || "—" },
                    { label: "Allocated Budget", value: formatINR(selectedDept.allocatedBudget), mono: true },
                    { label: "Nodal Officer Email", value: selectedDept.nodalOfficerEmail || "—" },
                    { label: "GSTIN", value: selectedDept.gstin || "—", mono: true },
                    { label: "TAN", value: selectedDept.tan || "—", mono: true },
                    { label: "Address", value: selectedDept.address || "—", fullWidth: true },
                    {
                      label: "KYC Document",
                      value: selectedDept.kycDocUrl ? "Open KYC Document" : "Not uploaded",
                      href: selectedDept.kycDocUrl ? apiUrl(selectedDept.kycDocUrl) : undefined,
                    },
                    { label: "Registered On", value: formatDate(selectedDept.createdAt) },
                    { label: "Last Updated", value: formatDate(selectedDept.updatedAt) },
                  ],
                },
              ]
            : []
        }
      />

      {/* Modal: Single or Bulk Multiple Departments */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        busy={submitting}
        size="xl"
        icon={Building2}
        title={
          mode === "single"
            ? "Register Department"
            : "Register Multiple Departments (CSV)"
        }
        subtitle="New departments enter the approvals queue for independent verification."
      >
        <div className="flex rounded-lg bg-slate-100 p-1 mb-4">
          <button
            type="button"
            onClick={() => {
              setModalError(null);
              setMode("single");
            }}
            className={`flex-1 rounded-md py-1.5 text-xs font-semibold cursor-pointer ${
              mode === "single"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600"
            }`}
          >
            Single Department
          </button>
          <button
            type="button"
            onClick={() => {
              setModalError(null);
              setMode("bulk");
            }}
            className={`flex-1 rounded-md py-1.5 text-xs font-semibold cursor-pointer ${
              mode === "bulk"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600"
            }`}
          >
            Multiple (CSV Bulk)
          </button>
        </div>

        {modalError && (
          <div
            role="alert"
            className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
          >
            {modalError}
          </div>
        )}

            {mode === "single" ? (
              <form onSubmit={handleSingleSubmit} className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Department Code *
                    </label>
                    <input
                      required
                      value={form.code}
                      onChange={(e) =>
                        setForm({ ...form, code: e.target.value.toUpperCase() })
                      }
                      placeholder="AGRI"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Allocated Budget (INR)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={form.allocatedBudget}
                      onChange={(e) =>
                        setForm({ ...form, allocatedBudget: e.target.value })
                      }
                      placeholder="5000000 (defaults to 0)"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Department Name *
                  </label>
                  <input
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="Agriculture Department"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Nodal Officer Email
                    </label>
                    <input
                      type="email"
                      value={form.nodalOfficerEmail}
                      onChange={(e) =>
                        setForm({ ...form, nodalOfficerEmail: e.target.value })
                      }
                      placeholder="nodal@maharashtra.gov.in"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Marathi Name (optional)
                    </label>
                    <input
                      value={form.nameMr}
                      onChange={(e) =>
                        setForm({ ...form, nameMr: e.target.value })
                      }
                      placeholder="कृषी विभाग"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      GSTIN (optional)
                    </label>
                    <input
                      value={form.gstin}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          gstin: e.target.value.toUpperCase(),
                        })
                      }
                      maxLength={15}
                      pattern="^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$"
                      title="15-character GSTIN (e.g. 27AAAAA0000A1Z5)"
                      placeholder="27AAAAA0000A1Z5"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      TAN (optional)
                    </label>
                    <input
                      value={form.tan}
                      onChange={(e) =>
                        setForm({ ...form, tan: e.target.value.toUpperCase() })
                      }
                      maxLength={10}
                      pattern="^[A-Z]{4}[0-9]{5}[A-Z]$"
                      title="10-character TAN (e.g. MUMM12345A)"
                      placeholder="MUMM12345A"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Address (optional)
                  </label>
                  <input
                    value={form.address}
                    onChange={(e) =>
                      setForm({ ...form, address: e.target.value })
                    }
                    placeholder="Mantralaya, Mumbai 400032"
                    maxLength={500}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    KYC Document (optional)
                  </label>
                  <p className="text-[11px] text-slate-500 mb-2">
                    Upload Department Authorization Letter, Nodal Officer
                    Appointment Order, or GST / TAN / PAN Certificate. Accepted
                    formats: PDF, JPEG, or PNG (max 5 MB).
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">
                      {kycUploading ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Upload className="w-3.5 h-3.5" />
                      )}
                      {kycUploading
                        ? "Uploading..."
                        : form.kycDocUrl
                          ? "Replace File"
                          : "Upload KYC Document"}
                      <input
                        type="file"
                        accept=".pdf,.png,.jpg,.jpeg"
                        className="sr-only"
                        disabled={kycUploading}
                        onChange={(e) => {
                          void handleKycUpload(e.target.files?.[0]);
                          e.target.value = "";
                        }}
                      />
                    </label>
                    {form.kycDocUrl && (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {kycFileName || "Uploaded"}
                      </span>
                    )}
                  </div>
                  {kycUploadError && (
                    <div className="mt-2 space-y-1.5">
                      <p className="text-xs text-rose-600">{kycUploadError}</p>
                      <input
                        type="url"
                        value={form.kycDocUrl}
                        onChange={(e) =>
                          setForm({ ...form, kycDocUrl: e.target.value })
                        }
                        placeholder="Fallback URL: https://..."
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                  )}
                </div>
                <div className="flex justify-end gap-2 pt-3">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="rounded-lg bg-[#0f295c] px-4 py-2 text-xs font-semibold text-white hover:bg-[#17397d] disabled:opacity-50 cursor-pointer"
                  >
                    {submitting ? "Saving..." : "Register Department"}
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleBulkSubmit} className="space-y-3">
                <p className="text-xs text-slate-600">
                  Paste rows in CSV format to register multiple departments in
                  one go. Columns:{" "}
                  <code className="bg-slate-100 px-1 rounded">
                    code,name,allocatedBudget,nodalOfficerEmail,gstin,tan
                  </code>
                  <span className="block mt-1 text-[11px] text-slate-500">
                    Optional columns also supported: <code>nameMr</code>,{" "}
                    <code>address</code>, <code>kycDocUrl</code>.
                  </span>
                </p>
                <textarea
                  rows={6}
                  value={bulkCsv}
                  onChange={(e) => setBulkCsv(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 p-3 text-xs font-mono"
                />
                {bulkSummary && (
                  <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{bulkSummary}</span>
                  </div>
                )}
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    Close
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="rounded-lg bg-[#0f295c] px-4 py-2 text-xs font-semibold text-white hover:bg-[#17397d] disabled:opacity-50 cursor-pointer"
                  >
                    {submitting ? "Importing..." : "Import Departments"}
                  </button>
                </div>
              </form>
            )}
      </Modal>
    </div>
  );
}
