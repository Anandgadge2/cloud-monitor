"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  IndianRupee,
  Loader2,
  Pencil,
  Plus,
  Search,
  Upload,
  X,
} from "lucide-react";
import { useDashboardUser } from "@/components/layout/DashboardShell";
import { Retry, useResource } from "@/components/dashboard/queries";
import { TableSkeleton } from "@/components/ui/Skeleton";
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
import { apiUrl, openApiDocument, uploadEvidence } from "@/lib/api";
import { cleanNumericCell, normalizeHeaderKey, parseCsv } from "@/lib/csv";
import { formatDate, formatINR } from "@/lib/utils";
import {
  inputErrorClass,
  sanitizeCode,
  sanitizeDecimal,
  sanitizeGstin,
  sanitizeTan,
  validateCode,
  validateEmail,
  validateGstin,
  validateHttpsOrUploadUrl,
  validateMoney,
  validateTan,
  validateText,
} from "@/lib/validation";
import type { DepartmentRecord, OnboardingStatus } from "@/types/portal";

const SAMPLE_DEPT_CSV = `code,name,allocatedBudget,nodalOfficerEmail,gstin,tan
EDU,School Education Department,4000000,nodal.edu@maharashtra.gov.in,,
TOUR,Tourism Department,2500000,nodal.tour@maharashtra.gov.in,,`;

const DEPT_HEADER_ALIASES: Record<string, string> = {
  code: "code",
  deptcode: "code",
  departmentcode: "code",
  deptid: "code",
  name: "name",
  departmentname: "name",
  deptname: "name",
  namemr: "nameMr",
  marathiname: "nameMr",
  allocatedbudget: "allocatedBudget",
  budget: "allocatedBudget",
  nodalofficeremail: "nodalOfficerEmail",
  nodalemail: "nodalOfficerEmail",
  email: "nodalOfficerEmail",
  gstin: "gstin",
  gst: "gstin",
  gstno: "gstin",
  tan: "tan",
  tanno: "tan",
  address: "address",
  kycdocurl: "kycDocUrl",
  kycurl: "kycDocUrl",
};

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
  const [editingDept, setEditingDept] = useState<DepartmentRecord | null>(null);
  const [selectedDept, setSelectedDept] = useState<DepartmentRecord | null>(
    null,
  );
  const [modalError, setModalError] = useState<string | null>(null);
  const [submittedOnce, setSubmittedOnce] = useState(false);
  const [mode, setMode] = useState<"single" | "bulk">("single");
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    code: "",
    name: "",
    nameMr: "",
    allocatedBudget: "",
    nodalOfficerEmail: "",
    nodalOfficerPassword: "",
    gstin: "",
    tan: "",
    address: "",
    kycDocUrl: "",
  });

  const resetForm = () => {
    setForm({
      code: "",
      name: "",
      nameMr: "",
      allocatedBudget: "",
      nodalOfficerEmail: "",
      nodalOfficerPassword: "",
      gstin: "",
      tan: "",
      address: "",
      kycDocUrl: "",
    });
    setKycFileName("");
    setKycUploadError(null);
    setSubmittedOnce(false);
  };

  const closeModal = () => {
    setModalOpen(false);
    setEditingDept(null);
    setModalError(null);
    setSubmittedOnce(false);
  };

  const openEdit = (dept: DepartmentRecord) => {
    setSelectedDept(null);
    setEditingDept(dept);
    setMode("single");
    setModalError(null);
    setSubmittedOnce(false);
    setKycFileName("");
    setKycUploadError(null);
    setForm({
      code: dept.code || "",
      name: dept.name || "",
      nameMr: dept.nameMr || "",
      allocatedBudget: dept.allocatedBudget
        ? String(dept.allocatedBudget)
        : "0",
      nodalOfficerEmail: dept.nodalOfficerEmail || "",
      nodalOfficerPassword: "",
      gstin: dept.gstin || "",
      tan: dept.tan || "",
      address: dept.address || "",
      kycDocUrl: dept.kycDocUrl || "",
    });
    setModalOpen(true);
  };

  const [bulkCsv, setBulkCsv] = useState(SAMPLE_DEPT_CSV);
  const [bulkFileName, setBulkFileName] = useState("");
  const [bulkResult, setBulkResult] = useState<{
    created: number;
    errors: string[];
  } | null>(null);
  const [kycUploading, setKycUploading] = useState(false);
  const [kycOpening, setKycOpening] = useState(false);
  const [kycFileName, setKycFileName] = useState("");
  const [kycUploadError, setKycUploadError] = useState<string | null>(null);

  const handleBulkFileSelect = async (file: File | undefined) => {
    if (!file) return;
    setModalError(null);
    setBulkResult(null);
    try {
      const text = await file.text();
      setBulkCsv(text);
      setBulkFileName(file.name);
    } catch {
      setModalError("Could not read the selected CSV file.");
    }
  };

  const handleDownloadTemplate = () => {
    const blob = new Blob([SAMPLE_DEPT_CSV + "\n"], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "departments-template.csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const parsedBulkPreview = useMemo(() => {
    const parsed = parseCsv(bulkCsv);
    const mappedHeaders = parsed.headers.map(
      (h) => DEPT_HEADER_ALIASES[normalizeHeaderKey(h)] ?? h.trim(),
    );
    return {
      headers: mappedHeaders,
      rowCount: parsed.rows.length,
      hasCode: mappedHeaders.includes("code"),
      hasName: mappedHeaders.includes("name"),
    };
  }, [bulkCsv]);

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

  const fieldErrors = useMemo(
    () => ({
      code: validateCode(form.code, { required: true, label: "Department code" }),
      name: validateText(form.name, {
        required: true,
        label: "Department name",
        minLen: 2,
        maxLen: 200,
      }),
      nameMr: validateText(form.nameMr, {
        required: false,
        label: "Marathi name",
        minLen: 1,
        maxLen: 200,
      }),
      allocatedBudget: validateMoney(form.allocatedBudget, {
        required: false,
        allowZero: true,
        label: "Allocated budget",
      }),
      nodalOfficerEmail: validateEmail(form.nodalOfficerEmail, false),
      nodalOfficerPassword:
        !editingDept && form.nodalOfficerPassword
          ? !form.nodalOfficerEmail.trim()
            ? "Enter Nodal Officer Email before setting a password."
            : form.nodalOfficerPassword.length < 6 ||
                form.nodalOfficerPassword.length > 64
              ? "Password must be between 6 and 64 characters."
              : null
          : null,
      gstin: validateGstin(form.gstin, false),
      tan: validateTan(form.tan, false),
      address: validateText(form.address, {
        required: false,
        label: "Address",
        minLen: 3,
        maxLen: 500,
      }),
      kycDocUrl: validateHttpsOrUploadUrl(form.kycDocUrl, false),
    }),
    [form],
  );

  const showFieldError = (key: keyof typeof fieldErrors) => {
    if (!fieldErrors[key]) return null;
    if (submittedOnce) return fieldErrors[key];
    return form[key].trim() ? fieldErrors[key] : null;
  };

  const handleSingleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittedOnce(true);
    setFeedback(null);
    setModalError(null);

    const validationIssues = Object.entries(fieldErrors)
      .filter(([, err]) => Boolean(err))
      .map(([, err]) => err as string);
    if (validationIssues.length > 0) {
      setModalError(
        `Please fix the highlighted fields: ${validationIssues[0]}`,
      );
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        code: form.code.trim().toUpperCase(),
        name: form.name.trim(),
        nameMr: form.nameMr.trim() || (editingDept ? null : undefined),
        allocatedBudget: form.allocatedBudget.trim() || "0",
        nodalOfficerEmail:
          form.nodalOfficerEmail.trim() || (editingDept ? null : undefined),
        ...(!editingDept && form.nodalOfficerPassword
          ? { nodalOfficerPassword: form.nodalOfficerPassword }
          : {}),
        gstin:
          form.gstin.trim().toUpperCase() || (editingDept ? null : undefined),
        tan: form.tan.trim().toUpperCase() || (editingDept ? null : undefined),
        address: form.address.trim() || (editingDept ? null : undefined),
        kycDocUrl: form.kycDocUrl.trim() || (editingDept ? null : undefined),
      };
      if (editingDept) {
        await apiJson(`/api/departments/${editingDept.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        setFeedback({
          type: "success",
          text: `Updated "${form.name.trim()}" (${form.code.trim().toUpperCase()}).`,
        });
      } else {
        await apiJson("/api/departments", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setFeedback({
          type: "success",
          text: form.nodalOfficerPassword
            ? `Registered "${form.name.trim()}" (${form.code.trim().toUpperCase()}) and created Nodal Officer login for ${form.nodalOfficerEmail.trim()}.`
            : `Registered "${form.name.trim()}" (${form.code.trim().toUpperCase()}).`,
        });
      }
      closeModal();
      resetForm();
      await loadDepartments();
    } catch (err) {
      setModalError(
        err instanceof Error
          ? err.message
          : editingDept
            ? "Failed to update department"
            : "Failed to register department",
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
    setBulkResult(null);

    const parsed = parseCsv(bulkCsv);
    if (parsed.headers.length === 0 || parsed.rows.length === 0) {
      setModalError(
        "Provide a header row plus at least one department row (columns: code,name,...).",
      );
      setSubmitting(false);
      return;
    }

    const headers = parsed.headers.map(
      (h) => DEPT_HEADER_ALIASES[normalizeHeaderKey(h)] ?? h.trim(),
    );
    if (!headers.includes("code") || !headers.includes("name")) {
      setModalError(
        'CSV header must include both "code" and "name" columns.',
      );
      setSubmitting(false);
      return;
    }

    let created = 0;
    const errors: string[] = [];
    const seenCodesInCsv = new Set<string>();

    for (let i = 0; i < parsed.rows.length; i++) {
      const cols = parsed.rows[i];
      const rowNum = i + 2; // 1-indexed including header row
      const row: Record<string, string> = {};
      headers.forEach((h, idx) => {
        row[h] = (cols[idx] ?? "").trim();
      });

      const codeUpper = (row.code ?? "").toUpperCase();
      const cleanedBudget = row.allocatedBudget
        ? cleanNumericCell(row.allocatedBudget)
        : "";

      const rowErrors = [
        validateCode(codeUpper, { required: true, label: "code" }),
        validateText(row.name ?? "", {
          required: true,
          label: "name",
          minLen: 2,
          maxLen: 200,
        }),
        validateMoney(cleanedBudget, {
          required: false,
          allowZero: true,
          label: "allocatedBudget",
        }),
        validateEmail(row.nodalOfficerEmail ?? "", false),
        validateGstin(row.gstin ?? "", false),
        validateTan(row.tan ?? "", false),
        validateText(row.address ?? "", {
          required: false,
          label: "address",
          minLen: 3,
          maxLen: 500,
        }),
        validateHttpsOrUploadUrl(row.kycDocUrl ?? "", false),
      ].filter(Boolean);

      if (rowErrors.length > 0) {
        errors.push(`Row ${rowNum} (${codeUpper || "blank"}): ${rowErrors[0]}`);
        continue;
      }

      if (seenCodesInCsv.has(codeUpper)) {
        errors.push(
          `Row ${rowNum} (${codeUpper}): Duplicate department code in this CSV.`,
        );
        continue;
      }
      seenCodesInCsv.add(codeUpper);

      try {
        await apiJson("/api/departments", {
          method: "POST",
          body: JSON.stringify({
            code: codeUpper,
            name: row.name,
            ...(row.nameMr ? { nameMr: row.nameMr } : {}),
            ...(row.address ? { address: row.address } : {}),
            ...(row.kycDocUrl ? { kycDocUrl: row.kycDocUrl } : {}),
            allocatedBudget: cleanedBudget || "0",
            nodalOfficerEmail: row.nodalOfficerEmail || undefined,
            gstin: row.gstin ? row.gstin.toUpperCase() : undefined,
            tan: row.tan ? row.tan.toUpperCase() : undefined,
          }),
        });
        created += 1;
      } catch (err) {
        errors.push(
          `Row ${rowNum} (${codeUpper}): ${err instanceof Error ? err.message : "failed"}`,
        );
      }
    }

    await loadDepartments();
    setSubmitting(false);

    if (created > 0 && errors.length === 0) {
      setFeedback({
        type: "success",
        text: `Imported ${created} department(s) successfully. They are now pending independent verification.`,
      });
      setBulkCsv(SAMPLE_DEPT_CSV);
      setBulkFileName("");
      setBulkResult(null);
      closeModal();
      return;
    }

    setBulkResult({ created, errors });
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
                  setEditingDept(null);
                  setModalError(null);
                  setMode("bulk");
                  setBulkResult(null);
                  setBulkFileName("");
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
                  setEditingDept(null);
                  resetForm();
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
          <TableSkeleton rows={5} cols={6} showToolbar={false} className="border-0 rounded-none" />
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
                <th className="px-4 py-3 text-center w-28">Actions</th>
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
                    <div className="inline-flex items-center gap-1.5">
                      {canCreate && (
                        <button
                          type="button"
                          onClick={() => openEdit(dept)}
                          aria-label={`Edit details for ${dept.name}`}
                          title={`Edit ${dept.name}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:border-[#b94700] hover:bg-orange-50 hover:text-[#b94700] transition-colors cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <ViewEyeButton
                        onClick={() => setSelectedDept(dept)}
                        label={`View details for ${dept.name}`}
                      />
                    </div>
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
        footer={
          selectedDept && canCreate ? (
            <button
              type="button"
              onClick={() => openEdit(selectedDept)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#b94700] px-4 py-2 text-xs font-semibold text-white hover:bg-[#8f3800] transition-colors cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" />
              Edit Department
            </button>
          ) : undefined
        }
      />

      {/* Modal: Single or Bulk Multiple Departments */}
      <Modal
        open={modalOpen}
        onClose={closeModal}
        busy={submitting}
        size="xl"
        icon={Building2}
        title={
          editingDept
            ? "Edit Department"
            : mode === "single"
              ? "Register Department"
              : "Register Multiple Departments (CSV)"
        }
        subtitle={
          editingDept
            ? `Update details for ${editingDept.code}.`
            : "New departments enter the approvals queue for independent verification."
        }
      >
        {!editingDept && (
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
        )}

        {modalError && (
          <div
            role="alert"
            className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
          >
            {modalError}
          </div>
        )}

            {mode === "single" ? (
              <form
                onSubmit={handleSingleSubmit}
                noValidate
                className="space-y-3"
              >
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="dept-code"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Department Code *
                    </label>
                    <input
                      id="dept-code"
                      required
                      maxLength={50}
                      value={form.code}
                      aria-invalid={Boolean(showFieldError("code"))}
                      onChange={(e) =>
                        setForm({ ...form, code: sanitizeCode(e.target.value) })
                      }
                      placeholder="AGRI"
                      className={inputErrorClass(
                        Boolean(showFieldError("code")),
                        "w-full rounded-lg border px-3 py-2 text-sm font-mono",
                      )}
                    />
                    {showFieldError("code") && (
                      <p className="mt-1 text-[11px] font-medium text-rose-600">
                        {showFieldError("code")}
                      </p>
                    )}
                  </div>
                  <div>
                    <label
                      htmlFor="dept-budget"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Allocated Budget (INR)
                    </label>
                    <input
                      id="dept-budget"
                      type="text"
                      inputMode="decimal"
                      value={form.allocatedBudget}
                      aria-invalid={Boolean(showFieldError("allocatedBudget"))}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          allocatedBudget: sanitizeDecimal(e.target.value, 2, 14),
                        })
                      }
                      placeholder="5000000 (defaults to 0)"
                      className={inputErrorClass(
                        Boolean(showFieldError("allocatedBudget")),
                        "w-full rounded-lg border px-3 py-2 text-sm tabular-nums",
                      )}
                    />
                    {showFieldError("allocatedBudget") && (
                      <p className="mt-1 text-[11px] font-medium text-rose-600">
                        {showFieldError("allocatedBudget")}
                      </p>
                    )}
                  </div>
                </div>
                <div>
                  <label
                    htmlFor="dept-name"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Department Name *
                  </label>
                  <input
                    id="dept-name"
                    required
                    maxLength={200}
                    value={form.name}
                    aria-invalid={Boolean(showFieldError("name"))}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="Agriculture Department"
                    className={inputErrorClass(
                      Boolean(showFieldError("name")),
                      "w-full rounded-lg border px-3 py-2 text-sm",
                    )}
                  />
                  {showFieldError("name") && (
                    <p className="mt-1 text-[11px] font-medium text-rose-600">
                      {showFieldError("name")}
                    </p>
                  )}
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="dept-email"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Nodal Officer Email
                    </label>
                    <input
                      id="dept-email"
                      type="email"
                      maxLength={254}
                      value={form.nodalOfficerEmail}
                      aria-invalid={Boolean(showFieldError("nodalOfficerEmail"))}
                      onChange={(e) =>
                        setForm({ ...form, nodalOfficerEmail: e.target.value })
                      }
                      placeholder="nodal@maharashtra.gov.in"
                      className={inputErrorClass(
                        Boolean(showFieldError("nodalOfficerEmail")),
                        "w-full rounded-lg border px-3 py-2 text-sm",
                      )}
                    />
                    {showFieldError("nodalOfficerEmail") && (
                      <p className="mt-1 text-[11px] font-medium text-rose-600">
                        {showFieldError("nodalOfficerEmail")}
                      </p>
                    )}
                  </div>
                  {!editingDept && (
                    <div>
                      <label
                        htmlFor="dept-nodal-password"
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        Nodal Officer Password (optional)
                      </label>
                      <input
                        id="dept-nodal-password"
                        type="password"
                        autoComplete="new-password"
                        minLength={6}
                        maxLength={64}
                        value={form.nodalOfficerPassword}
                        aria-invalid={Boolean(
                          showFieldError("nodalOfficerPassword"),
                        )}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            nodalOfficerPassword: e.target.value,
                          })
                        }
                        placeholder="Set 6–64 character password"
                        className={inputErrorClass(
                          Boolean(showFieldError("nodalOfficerPassword")),
                          "w-full rounded-lg border px-3 py-2 text-sm",
                        )}
                      />
                      {showFieldError("nodalOfficerPassword") ? (
                        <p className="mt-1 text-[11px] font-medium text-rose-600">
                          {showFieldError("nodalOfficerPassword")}
                        </p>
                      ) : (
                        <p className="mt-1 text-[10px] text-slate-500">
                          Creates the Nodal Officer login immediately if filled.
                        </p>
                      )}
                    </div>
                  )}
                  <div>
                    <label
                      htmlFor="dept-name-mr"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Marathi Name (optional)
                    </label>
                    <input
                      id="dept-name-mr"
                      maxLength={200}
                      value={form.nameMr}
                      aria-invalid={Boolean(showFieldError("nameMr"))}
                      onChange={(e) =>
                        setForm({ ...form, nameMr: e.target.value })
                      }
                      placeholder="कृषी विभाग"
                      className={inputErrorClass(
                        Boolean(showFieldError("nameMr")),
                        "w-full rounded-lg border px-3 py-2 text-sm",
                      )}
                    />
                    {showFieldError("nameMr") && (
                      <p className="mt-1 text-[11px] font-medium text-rose-600">
                        {showFieldError("nameMr")}
                      </p>
                    )}
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label
                        htmlFor="dept-gstin"
                        className="block text-xs font-semibold text-slate-700"
                      >
                        GSTIN (optional)
                      </label>
                      <span
                        className={`text-[10px] font-mono tabular-nums ${
                          form.gstin && !fieldErrors.gstin
                            ? "text-emerald-700 font-semibold"
                            : "text-slate-400"
                        }`}
                      >
                        {form.gstin.length}/15
                      </span>
                    </div>
                    <input
                      id="dept-gstin"
                      value={form.gstin}
                      aria-invalid={Boolean(showFieldError("gstin"))}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          gstin: sanitizeGstin(e.target.value),
                        })
                      }
                      maxLength={15}
                      placeholder="27AAAAA0000A1Z5"
                      className={inputErrorClass(
                        Boolean(showFieldError("gstin")),
                        "w-full rounded-lg border px-3 py-2 text-sm font-mono uppercase",
                      )}
                    />
                    {showFieldError("gstin") ? (
                      <p className="mt-1 text-[11px] font-medium text-rose-600">
                        {showFieldError("gstin")}
                      </p>
                    ) : (
                      <p className="mt-1 text-[10px] text-slate-400">
                        Format: 2 digits + 5 letters + 4 digits + 1 letter + 1 alnum + Z + 1 alnum
                      </p>
                    )}
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label
                        htmlFor="dept-tan"
                        className="block text-xs font-semibold text-slate-700"
                      >
                        TAN (optional)
                      </label>
                      <span
                        className={`text-[10px] font-mono tabular-nums ${
                          form.tan && !fieldErrors.tan
                            ? "text-emerald-700 font-semibold"
                            : "text-slate-400"
                        }`}
                      >
                        {form.tan.length}/10
                      </span>
                    </div>
                    <input
                      id="dept-tan"
                      value={form.tan}
                      aria-invalid={Boolean(showFieldError("tan"))}
                      onChange={(e) =>
                        setForm({ ...form, tan: sanitizeTan(e.target.value) })
                      }
                      maxLength={10}
                      placeholder="MUMM12345A"
                      className={inputErrorClass(
                        Boolean(showFieldError("tan")),
                        "w-full rounded-lg border px-3 py-2 text-sm font-mono uppercase",
                      )}
                    />
                    {showFieldError("tan") ? (
                      <p className="mt-1 text-[11px] font-medium text-rose-600">
                        {showFieldError("tan")}
                      </p>
                    ) : (
                      <p className="mt-1 text-[10px] text-slate-400">
                        Format: 4 letters + 5 digits + 1 letter (10 chars)
                      </p>
                    )}
                  </div>
                </div>
                <div>
                  <label
                    htmlFor="dept-address"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Address (optional)
                  </label>
                  <input
                    id="dept-address"
                    value={form.address}
                    aria-invalid={Boolean(showFieldError("address"))}
                    onChange={(e) =>
                      setForm({ ...form, address: e.target.value })
                    }
                    placeholder="Mantralaya, Mumbai 400032"
                    maxLength={500}
                    className={inputErrorClass(
                      Boolean(showFieldError("address")),
                      "w-full rounded-lg border px-3 py-2 text-sm",
                    )}
                  />
                  {showFieldError("address") && (
                    <p className="mt-1 text-[11px] font-medium text-rose-600">
                      {showFieldError("address")}
                    </p>
                  )}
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
                      <>
                        <button
                          type="button"
                          disabled={kycOpening}
                          onClick={async () => {
                            setKycOpening(true);
                            setModalError(null);
                            try {
                              await openApiDocument(form.kycDocUrl);
                            } catch (err) {
                              setModalError(
                                err instanceof Error
                                  ? err.message
                                  : "Unable to open document.",
                              );
                            } finally {
                              setKycOpening(false);
                            }
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#0f295c]/30 bg-white px-3 py-2 text-xs font-semibold text-[#0f295c] hover:border-[#0f295c] hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                        >
                          {kycOpening ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Eye className="w-3.5 h-3.5" />
                          )}
                          View
                        </button>
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {kycFileName || "Uploaded"}
                        </span>
                      </>
                    )}
                  </div>
                  {kycUploadError && (
                    <div className="mt-2 space-y-1.5">
                      <p className="text-xs text-rose-600">{kycUploadError}</p>
                      <input
                        type="url"
                        value={form.kycDocUrl}
                        aria-invalid={Boolean(showFieldError("kycDocUrl"))}
                        onChange={(e) =>
                          setForm({ ...form, kycDocUrl: e.target.value })
                        }
                        placeholder="Fallback URL: https://..."
                        className={inputErrorClass(
                          Boolean(showFieldError("kycDocUrl")),
                          "w-full rounded-lg border px-3 py-2 text-sm",
                        )}
                      />
                      {showFieldError("kycDocUrl") && (
                        <p className="text-[11px] font-medium text-rose-600">
                          {showFieldError("kycDocUrl")}
                        </p>
                      )}
                    </div>
                  )}
                </div>
                <div className="flex justify-end gap-2 pt-3">
                  <button
                    type="button"
                    onClick={closeModal}
                    className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="rounded-lg bg-[#0f295c] px-4 py-2 text-xs font-semibold text-white hover:bg-[#17397d] disabled:opacity-50 cursor-pointer"
                  >
                    {submitting
                      ? "Saving..."
                      : editingDept
                        ? "Save Changes"
                        : "Register Department"}
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleBulkSubmit} noValidate className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      Choose .csv file
                      <input
                        id="dept-bulk-file"
                        type="file"
                        accept=".csv,text/csv"
                        className="sr-only"
                        onChange={(e) => {
                          void handleBulkFileSelect(e.target.files?.[0]);
                          e.target.value = "";
                        }}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={handleDownloadTemplate}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download Template
                    </button>
                  </div>
                  {bulkFileName && (
                    <span className="text-xs font-medium text-emerald-700 truncate max-w-[200px]">
                      Loaded: {bulkFileName}
                    </span>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="dept-bulk-csv"
                    className="text-xs text-slate-600"
                  >
                    Upload a CSV file or paste rows below. Required columns:{" "}
                    <code className="bg-slate-100 px-1 rounded">code,name</code>
                  </label>
                  <span
                    className={`text-[11px] font-medium tabular-nums shrink-0 ${
                      parsedBulkPreview.rowCount > 0 &&
                      parsedBulkPreview.hasCode &&
                      parsedBulkPreview.hasName
                        ? "text-emerald-700"
                        : "text-slate-400"
                    }`}
                  >
                    {parsedBulkPreview.rowCount} row(s) detected
                  </span>
                </div>
                <p className="text-[11px] text-slate-500">
                  Optional columns:{" "}
                  <code className="bg-slate-100 px-1 rounded">
                    allocatedBudget,nodalOfficerEmail,gstin,tan,nameMr,address,kycDocUrl
                  </code>
                  . Supports quoted commas, Excel UTF-8 BOM, and snake_case headers.
                </p>

                <textarea
                  id="dept-bulk-csv"
                  name="bulkCsv"
                  rows={6}
                  value={bulkCsv}
                  onChange={(e) => {
                    setBulkCsv(e.target.value);
                    setBulkResult(null);
                    setModalError(null);
                  }}
                  className="w-full rounded-lg border border-slate-300 p-3 text-xs font-mono focus:border-[#0f295c] focus:outline-none focus:ring-2 focus:ring-[#0f295c]/20"
                />

                {bulkResult && (
                  <div
                    role="alert"
                    className={`flex items-start gap-2 rounded-lg border p-3 text-xs ${
                      bulkResult.created === 0
                        ? "border-rose-200 bg-rose-50 text-rose-800"
                        : bulkResult.errors.length > 0
                          ? "border-amber-300 bg-amber-50 text-amber-900"
                          : "border-emerald-200 bg-emerald-50 text-emerald-800"
                    }`}
                  >
                    {bulkResult.created === 0 ||
                    bulkResult.errors.length > 0 ? (
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    )}
                    <div className="space-y-1 min-w-0">
                      <div className="font-semibold">
                        Created {bulkResult.created} department(s)
                        {bulkResult.errors.length > 0
                          ? `, ${bulkResult.errors.length} failed`
                          : "."}
                      </div>
                      {bulkResult.errors.length > 0 && (
                        <ul className="list-disc pl-4 space-y-0.5 break-words">
                          {bulkResult.errors.map((err, i) => (
                            <li key={i}>{err}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={closeModal}
                    className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    Close
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#0f295c] px-4 py-2 text-xs font-semibold text-white hover:bg-[#17397d] disabled:opacity-50 cursor-pointer"
                  >
                    {submitting && (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    )}
                    {submitting ? "Importing..." : "Import Departments"}
                  </button>
                </div>
              </form>
            )}
      </Modal>
    </div>
  );
}
