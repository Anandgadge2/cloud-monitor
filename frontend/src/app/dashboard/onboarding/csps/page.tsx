"use client";

import { can, canVisit } from "@/lib/access";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Cloud,
  Eye,
  FileCheck2,
  Loader2,
  Pencil,
  Plus,
  Search,
  Upload,
  X,
} from "lucide-react";
import { useToastFeedback } from "@/components/ui/ToastProvider";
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
import { formatDate } from "@/lib/utils";
import {
  inputErrorClass,
  sanitizeCode,
  sanitizeGstin,
  sanitizePan,
  sanitizePhone,
  validateCode,
  validateDate,
  validateEmail,
  validateFutureDate,
  validateGstin,
  validateGstinMatchesPan,
  validatePan,
  validatePhone,
  validateText,
} from "@/lib/validation";
import type { CloudProviderRecord, OnboardingStatus } from "@/types/portal";

type DocFieldKey =
  | "meityCertUrl"
  | "kycDocUrl"
  | "agreement"
  | "bankEvidence"
  | "securityCertificate"
  | "residencyDeclaration";

const REQUIRED_DOCS: Array<{ key: DocFieldKey; label: string; hint: string }> = [
  {
    key: "meityCertUrl",
    label: "MeitY Empanelment Certificate",
    hint: "PDF / image",
  },
  {
    key: "kycDocUrl",
    label: "KYC Documents",
    hint: "PAN, GST, COI",
  },
  {
    key: "agreement",
    label: "Signed Agreement / MSA",
    hint: "Valid contract copy",
  },
  {
    key: "bankEvidence",
    label: "Bank Mandate / Cancelled Cheque",
    hint: "NEFT/RTGS details",
  },
  {
    key: "securityCertificate",
    label: "Security Certificate",
    hint: "ISO 27001 / STQC",
  },
  {
    key: "residencyDeclaration",
    label: "Data Residency Declaration",
    hint: "India region attestation",
  },
];

function countUploadedDocs(p: CloudProviderRecord): number {
  return REQUIRED_DOCS.reduce(
    (count, doc) => count + (p[doc.key] ? 1 : 0),
    0,
  );
}

const INITIAL_DOCS: Record<DocFieldKey, string> = {
  meityCertUrl: "",
  kycDocUrl: "",
  agreement: "",
  bankEvidence: "",
  securityCertificate: "",
  residencyDeclaration: "",
};

export default function CspsOnboardingPage() {
  const { user } = useDashboardUser();
  const canView = canVisit(user, "/dashboard/onboarding/csps");
  const canCreate = can(user, "providers:create");
  const canEdit = can(user, "providers:manage");
  const canSeeDocs = canCreate || canEdit || can(user, "providers:approve") ||
    (user.role === "CSP_PROVIDER" && can(user, "providers:read"));

  const cspQuery = useResource<{ providers: CloudProviderRecord[] }>(
    canView ? "/api/providers?page=1&limit=100" : null,
  );
  const providers = useMemo(
    () => cspQuery.data?.providers ?? [],
    [cspQuery.data],
  );
  const loading = cspQuery.isPending;
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | OnboardingStatus>(
    "ALL",
  );
  const [feedback, setFeedback] = useToastFeedback();

  const [modalOpen, setModalOpen] = useState(false);
  const [editingCsp, setEditingCsp] = useState<CloudProviderRecord | null>(null);
  const [selectedCsp, setSelectedCsp] = useState<CloudProviderRecord | null>(
    null,
  );
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [submitting, setSubmitting] = useState(false);
  const [uploadingKey, setUploadingKey] = useState<DocFieldKey | null>(null);
  const [openingKey, setOpeningKey] = useState<DocFieldKey | null>(null);
  const [docNames, setDocNames] = useState<Partial<Record<DocFieldKey, string>>>(
    {},
  );
  const [modalError, setModalError] = useState<string | null>(null);
  const [submittedOnce, setSubmittedOnce] = useState(false);

  const resetForm = () => {
    setDocNames({});
    setSubmittedOnce(false);
    setForm({
      code: "",
      name: "",
      platform: "",
      meityEmpanelmentNo: "",
      gstin: "",
      pan: "",
      contactEmail: user.role === "CSP_PROVIDER" ? user.email : "",
      contactPassword: "",
      contactPhone: "",
      agreementExpiry: "",
      ...INITIAL_DOCS,
    });
  };

  const openEdit = (p: CloudProviderRecord) => {
    setSelectedCsp(null);
    setEditingCsp(p);
    setModalError(null);
    setSubmittedOnce(false);
    setDocNames({});
    setStep(1);
    setForm({
      code: p.code || "",
      name: p.name || "",
      platform: p.platform || "",
      meityEmpanelmentNo: p.meityEmpanelmentNo || "",
      gstin: p.gstin || "",
      pan: p.pan || "",
      contactEmail: p.contactEmail || "",
      contactPassword: "",
      contactPhone: p.contactPhone || "",
      agreementExpiry: p.agreementExpiry
        ? new Date(p.agreementExpiry).toISOString().slice(0, 10)
        : "",
      meityCertUrl: p.meityCertUrl || "",
      kycDocUrl: p.kycDocUrl || "",
      agreement: p.agreement || "",
      bankEvidence: p.bankEvidence || "",
      securityCertificate: p.securityCertificate || "",
      residencyDeclaration: p.residencyDeclaration || "",
    });
    setModalOpen(true);
  };

  const [form, setForm] = useState({
    code: "",
    name: "",
    platform: "",
    meityEmpanelmentNo: "",
    gstin: "",
    pan: "",
    contactEmail: user.role === "CSP_PROVIDER" ? user.email : "",
    contactPassword: "",
    contactPhone: "",
    agreementExpiry: "",
    ...INITIAL_DOCS,
  });

  const loadProviders = async () => {
    await cspQuery.refetch();
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return providers.filter((p) => {
      if (statusFilter !== "ALL" && p.status !== statusFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q) ||
        p.meityEmpanelmentNo.toLowerCase().includes(q)
      );
    });
  }, [providers, search, statusFilter]);

  const pager = useClientPagination(filtered, `${search}|${statusFilter}`, 20);

  const handleDocUpload = async (
    key: DocFieldKey,
    file: File | undefined,
  ) => {
    if (!(editingCsp ? canEdit : canCreate) || !file) return;
    setUploadingKey(key);
    setModalError(null);
    try {
      const url = await uploadEvidence(file);
      setForm((prev) => ({ ...prev, [key]: url }));
      setDocNames((prev) => ({ ...prev, [key]: file.name }));
    } catch (err) {
      setModalError(
        err instanceof Error
          ? `Failed to upload ${key}: ${err.message}`
          : "Document upload failed",
      );
    } finally {
      setUploadingKey(null);
    }
  };

  const handleViewDoc = async (key: DocFieldKey, url: string) => {
    if (!url) return;
    setOpeningKey(key);
    setModalError(null);
    try {
      await openApiDocument(url);
    } catch (err) {
      setModalError(
        err instanceof Error ? err.message : "Unable to open document.",
      );
    } finally {
      setOpeningKey((prev) => (prev === key ? null : prev));
    }
  };

  const missingDocs = REQUIRED_DOCS.filter((d) => !form[d.key]);

  const fieldErrors = useMemo(
    () => ({
      code: validateCode(form.code, { required: false, label: "Provider code" }),
      meityEmpanelmentNo: validateText(form.meityEmpanelmentNo, {
        required: true,
        label: "MeitY empanelment number",
        minLen: 2,
        maxLen: 100,
      }),
      name: validateText(form.name, {
        required: true,
        label: "Company / MSP name",
        minLen: 2,
        maxLen: 200,
      }),
      platform: validateText(form.platform, {
        required: true,
        label: "Cloud platform",
        minLen: 2,
        maxLen: 100,
      }),
      gstin:
        validateGstin(form.gstin, true) ||
        validateGstinMatchesPan(form.gstin, form.pan),
      pan: validatePan(form.pan, true),
      contactEmail: validateEmail(form.contactEmail, true),
      contactPhone: validatePhone(form.contactPhone, false),
      agreementExpiry: editingCsp
        ? validateDate(form.agreementExpiry, "Agreement expiry date", true)
        : validateFutureDate(form.agreementExpiry, "Agreement expiry date", true),
    }),
    [form, editingCsp],
  );

  const showFieldError = (key: keyof typeof fieldErrors) => {
    if (!fieldErrors[key]) return null;
    if (submittedOnce) return fieldErrors[key];
    return form[key].trim() ? fieldErrors[key] : null;
  };

  const validateStep = (targetStep: 1 | 2): string | null => {
    if (targetStep === 1) {
      return (
        fieldErrors.code ||
        fieldErrors.meityEmpanelmentNo ||
        fieldErrors.name ||
        fieldErrors.platform
      );
    }
    return (
      fieldErrors.gstin ||
      fieldErrors.pan ||
      fieldErrors.contactEmail ||
      fieldErrors.contactPhone ||
      fieldErrors.agreementExpiry
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!(editingCsp ? canEdit : canCreate)) return;
    setSubmittedOnce(true);
    setModalError(null);

    const step1Err = validateStep(1);
    if (step1Err) {
      setModalError(step1Err);
      setStep(1);
      return;
    }
    const step2Err = validateStep(2);
    if (step2Err) {
      setModalError(step2Err);
      setStep(2);
      return;
    }
    if (!editingCsp && missingDocs.length > 0) {
      setModalError(
        `Upload all 6 required documents before submitting. Missing: ${missingDocs
          .map((d) => d.label)
          .join(", ")}.`,
      );
      setStep(3);
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    try {
      const payload = {
        code: form.code.trim() ? form.code.trim().toUpperCase() : undefined,
        name: form.name.trim(),
        platform: form.platform.trim(),
        meityEmpanelmentNo: form.meityEmpanelmentNo.trim(),
        gstin: form.gstin.trim().toUpperCase(),
        pan: form.pan.trim().toUpperCase(),
        contactEmail: form.contactEmail.trim(),
        ...(!editingCsp && form.contactPassword
          ? { contactPassword: form.contactPassword }
          : {}),
        contactPhone:
          form.contactPhone.trim() || (editingCsp ? null : undefined),
        agreementExpiry: form.agreementExpiry,
        meityCertUrl: form.meityCertUrl || undefined,
        kycDocUrl: form.kycDocUrl || undefined,
        agreement: form.agreement || undefined,
        bankEvidence: form.bankEvidence || undefined,
        securityCertificate: form.securityCertificate || undefined,
        residencyDeclaration: form.residencyDeclaration || undefined,
      };
      if (editingCsp) {
        await apiJson(`/api/providers/${editingCsp.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        setFeedback({
          type: "success",
          text: `Updated CSP details for "${form.name}".`,
        });
      } else {
        await apiJson("/api/providers/onboard", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setFeedback({
          type: "success",
          text: `Submitted CSP "${form.name}" with all 6 compliance documents for MahaIT verification.`,
        });
      }
      setModalOpen(false);
      setEditingCsp(null);
      setStep(1);
      resetForm();
      await loadProviders();
    } catch (err) {
      setModalError(
        err instanceof Error
          ? err.message
          : editingCsp
            ? "Failed to update CSP details"
            : "Failed to submit CSP onboarding",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const approvedCount = providers.filter((p) => p.status === "APPROVED").length;
  const pendingCount = providers.filter(
    (p) => p.status === "PENDING" || p.status === "UNDER_REVIEW",
  ).length;
  const expiryAlertCount = providers.filter((p) => {
    if (!p.agreementExpiry) return false;
    return (
      new Date(p.agreementExpiry).getTime() <=
      Date.now() + 30 * 24 * 60 * 60 * 1000
    );
  }).length;

  if (!canView) return null;

  return (
    <div className="space-y-6">
      <OnboardingHeader
        title="Cloud Providers (CSPs)"
        subtitle="Onboard MeitY-empanelled Cloud Service Providers and MSPs with all 6 required compliance documents."
        actions={
          canCreate && (
            <button
              type="button"
              onClick={() => {
                setEditingCsp(null);
                resetForm();
                setModalError(null);
                setStep(1);
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 h-9 rounded-[2px] bg-[#140b07] px-3.5 text-xs font-semibold text-white hover:bg-[#b94700] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Onboard CSP
            </button>
          )
        }
      />

      <PageHelpBanner pageKey="csps" />

      {feedback && (
        <div
          role="alert"
          className={`flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            aria-label="Dismiss message"
            onClick={() => setFeedback(null)}
            className="rounded p-0.5 hover:bg-black/5 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <KpiGrid label="Cloud provider metrics">
        <KpiCard
          label="Total Providers"
          value={providers.length}
          sub="Registered CSPs"
          dot="bg-[#190e09]"
          icon={Cloud}
          loading={loading}
          onClick={() => setStatusFilter("ALL")}
          active={statusFilter === "ALL"}
        />
        <KpiCard
          label="Approved"
          value={approvedCount}
          sub="Verified & empanelled"
          dot="bg-emerald-600"
          icon={CheckCircle2}
          loading={loading}
          onClick={() =>
            setStatusFilter(statusFilter === "APPROVED" ? "ALL" : "APPROVED")
          }
          active={statusFilter === "APPROVED"}
        />
        <KpiCard
          label="Pending / Review"
          value={pendingCount}
          sub="Awaiting verification"
          dot="bg-amber-500"
          icon={Clock}
          loading={loading}
          onClick={() =>
            setStatusFilter(
              statusFilter === "UNDER_REVIEW" ? "ALL" : "UNDER_REVIEW",
            )
          }
          active={statusFilter === "UNDER_REVIEW"}
        />
        <KpiCard
          label="Expiry Alerts"
          value={expiryAlertCount}
          sub="Expired or due ≤30d"
          dot={expiryAlertCount > 0 ? "bg-rose-600" : "bg-slate-400"}
          icon={AlertTriangle}
          loading={loading}
        />
      </KpiGrid>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search CSP name, code, or MeitY no..."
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
            <option value="UNDER_REVIEW">Under Review</option>
            <option value="PENDING">Pending</option>
            <option value="REJECTED">Rejected</option>
          </select>
        </div>
        <span className="text-xs font-medium text-slate-500 tabular-nums shrink-0">
          Showing {filtered.length} of {providers.length}
        </span>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
        {loading ? (
          <TableSkeleton rows={5} cols={6} showToolbar={false} className="border-0 rounded-none" />
        ) : cspQuery.isError ? (
          <div className="p-6 text-center">
            <Retry retry={() => void cspQuery.refetch()} />
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500">
            <Cloud className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            No cloud providers found. Click <strong>Onboard CSP</strong> to add
            one.
          </div>
        ) : (
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-600">
              <tr>
                <th className="px-4 py-3 text-center w-16">Sr. No.</th>
                <th className="px-4 py-3 text-left">CSP ID</th>
                <th className="px-4 py-3 text-left">Provider</th>
                <th className="px-4 py-3 text-left">MeitY Empanelment</th>
                <th className="px-4 py-3 text-left">Contact</th>
                {canSeeDocs && (
                  <th className="px-4 py-3 text-left">Tax IDs</th>
                )}
                {canSeeDocs && (
                  <th className="px-4 py-3 text-left">Documents</th>
                )}
                <th className="px-4 py-3 text-left">Agreement Expiry</th>
                <th className="px-4 py-3 text-left">Status</th>
                <th className="px-4 py-3 text-center w-28">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pager.items.map((p, idx) => {
                const docCount = countUploadedDocs(p);
                const isExpired = p.agreementExpiry
                  ? new Date(p.agreementExpiry) < new Date()
                  : false;
                return (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 text-center font-mono text-xs font-semibold text-slate-500 tabular-nums">
                      {(pager.page - 1) * 20 + idx + 1}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <RecordIdButton
                        idLabel={p.code || "—"}
                        onClick={() => setSelectedCsp(p)}
                      />
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">
                        {p.name}
                      </div>
                      {p.platform && (
                        <div className="text-xs text-slate-500">
                          {p.platform}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-700">
                      {p.meityEmpanelmentNo}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      <div>{p.contactEmail}</div>
                      {p.contactPhone && <div>{p.contactPhone}</div>}
                    </td>
                    {canSeeDocs && (
                      <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                        <div>GSTIN: {p.gstin || "—"}</div>
                        <div>PAN: {p.pan || "—"}</div>
                      </td>
                    )}
                    {canSeeDocs && (
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            docCount === 6
                              ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                              : "bg-amber-50 text-amber-800 border border-amber-200"
                          }`}
                        >
                          <FileCheck2 className="w-3.5 h-3.5" />
                          {docCount}/6 docs
                        </span>
                      </td>
                    )}
                    <td className="px-4 py-3 text-xs whitespace-nowrap">
                      {p.agreementExpiry ? (
                        <span
                          className={
                            isExpired
                              ? "font-semibold text-rose-600"
                              : "text-slate-700"
                          }
                        >
                          {formatDate(p.agreementExpiry)}
                          {isExpired ? " (Expired)" : ""}
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={p.status} />
                    </td>
                    <td className="px-4 py-3 text-center">
                      <div className="inline-flex items-center gap-1.5">
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => openEdit(p)}
                            aria-label={`Edit details for ${p.name}`}
                            title={`Edit ${p.name}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-[2px] border border-slate-300 bg-white text-slate-600 hover:border-[#b94700] hover:text-[#b94700] transition-colors cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <ViewEyeButton
                          onClick={() => setSelectedCsp(p)}
                          label={`View details for ${p.name}`}
                        />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
      {pager.controls}

      <RecordDetailsModal
        open={!!selectedCsp}
        onClose={() => setSelectedCsp(null)}
        icon={Cloud}
        title={selectedCsp?.name ?? "Cloud Provider Details"}
        subtitle={
          selectedCsp
            ? `CSP ID: ${selectedCsp.code} · ${selectedCsp.meityEmpanelmentNo}`
            : undefined
        }
        sections={
          selectedCsp
            ? [
                {
                  title: "Provider Identity & Compliance",
                  icon: Cloud,
                  fields: [
                    { label: "CSP ID / Code", value: selectedCsp.code, mono: true },
                    { label: "Status", value: <StatusBadge status={selectedCsp.status} /> },
                    { label: "Platform", value: selectedCsp.platform || "—" },
                    { label: "MeitY Empanelment No", value: selectedCsp.meityEmpanelmentNo, mono: true },
                    { label: "GSTIN", value: selectedCsp.gstin || "—", mono: true },
                    { label: "PAN", value: selectedCsp.pan || "—", mono: true },
                    { label: "Official Email", value: selectedCsp.contactEmail },
                    { label: "Contact Phone", value: selectedCsp.contactPhone || "—" },
                    { label: "Agreement Expiry", value: formatDate(selectedCsp.agreementExpiry) },
                    { label: "Submitted On", value: formatDate(selectedCsp.createdAt) },
                  ],
                },
                ...(canSeeDocs
                  ? [
                      {
                        title: `Compliance Documents (${countUploadedDocs(selectedCsp)}/6)`,
                        icon: FileCheck2,
                        fields: REQUIRED_DOCS.map((doc) => ({
                          label: doc.label,
                          value: selectedCsp[doc.key] ? "Open Document" : "Missing",
                          href: selectedCsp[doc.key]
                            ? apiUrl(selectedCsp[doc.key]!)
                            : undefined,
                        })),
                      },
                    ]
                  : []),
              ]
            : []
        }
        footer={
          selectedCsp && canEdit ? (
            <button
              type="button"
              onClick={() => openEdit(selectedCsp)}
              className="inline-flex items-center gap-1.5 rounded-[2px] bg-[#b94700] px-4 py-2 text-xs font-semibold text-white hover:bg-[#8f3800] cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" />
              Edit Information
            </button>
          ) : undefined
        }
      />

      <Modal
        open={modalOpen && (editingCsp ? canEdit : canCreate)}
        onClose={() => {
          setModalOpen(false);
          setEditingCsp(null);
        }}
        busy={submitting || uploadingKey !== null}
        size="2xl"
        icon={Cloud}
        title={
          editingCsp
            ? `Edit Cloud Provider — ${editingCsp.name} (Step ${step} of 3)`
            : `Onboard Cloud Provider (Step ${step} of 3)`
        }
        subtitle={
          editingCsp
            ? "Update identity, tax/contact details, or replace compliance documents. Click Save Changes on any step."
            : "Provide identity details, tax/validity dates, and all 6 mandatory compliance documents."
        }
      >

            <div className="flex items-center gap-2 mb-5">
              {[
                { n: 1, label: "Identity" },
                { n: 2, label: "Tax & Validity" },
                { n: 3, label: "6 Documents" },
              ].map((s) => (
                <div key={s.n} className="flex-1">
                  <div
                    className={`h-1.5 rounded-full ${
                      s.n <= step ? "bg-[#0f295c]" : "bg-slate-200"
                    }`}
                  />
                  <div className="text-[11px] font-medium text-slate-500 mt-1">
                    {s.n}. {s.label}
                  </div>
                </div>
              ))}
            </div>

            {modalError && (
              <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                {modalError}
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              {step === 1 && (
                <div className="space-y-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Provider Code (optional)
                      </label>
                      <input
                        maxLength={50}
                        value={form.code}
                        aria-invalid={Boolean(showFieldError("code"))}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            code: sanitizeCode(e.target.value),
                          })
                        }
                        placeholder="Auto-generated if blank"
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
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        MeitY Empanelment No *
                      </label>
                      <input
                        required
                        maxLength={100}
                        value={form.meityEmpanelmentNo}
                        aria-invalid={Boolean(
                          showFieldError("meityEmpanelmentNo"),
                        )}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            meityEmpanelmentNo: e.target.value,
                          })
                        }
                        placeholder="MEITY/CSP/2026/01"
                        className={inputErrorClass(
                          Boolean(showFieldError("meityEmpanelmentNo")),
                          "w-full rounded-lg border px-3 py-2 text-sm font-mono",
                        )}
                      />
                      {showFieldError("meityEmpanelmentNo") && (
                        <p className="mt-1 text-[11px] font-medium text-rose-600">
                          {showFieldError("meityEmpanelmentNo")}
                        </p>
                      )}
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Company / MSP Name *
                    </label>
                    <input
                      required
                      maxLength={200}
                      value={form.name}
                      aria-invalid={Boolean(showFieldError("name"))}
                      onChange={(e) =>
                        setForm({ ...form, name: e.target.value })
                      }
                      placeholder="Bharat Cloud Services Pvt. Ltd."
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
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Cloud Platform *
                    </label>
                    <input
                      required
                      maxLength={100}
                      value={form.platform}
                      aria-invalid={Boolean(showFieldError("platform"))}
                      onChange={(e) =>
                        setForm({ ...form, platform: e.target.value })
                      }
                      placeholder="AWS / Azure / GCP / NIC Cloud / Sovereign"
                      className={inputErrorClass(
                        Boolean(showFieldError("platform")),
                        "w-full rounded-lg border px-3 py-2 text-sm",
                      )}
                    />
                    {showFieldError("platform") && (
                      <p className="mt-1 text-[11px] font-medium text-rose-600">
                        {showFieldError("platform")}
                      </p>
                    )}
                  </div>
                </div>
              )}

              {step === 2 && (
                <div className="space-y-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-xs font-semibold text-slate-700">
                          GSTIN *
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
                        required
                        maxLength={15}
                        value={form.gstin}
                        aria-invalid={Boolean(showFieldError("gstin"))}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            gstin: sanitizeGstin(e.target.value),
                          })
                        }
                        placeholder="27AABCU9603R1ZM"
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
                          15 chars; chars 3–12 must match PAN
                        </p>
                      )}
                    </div>
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-xs font-semibold text-slate-700">
                          PAN *
                        </label>
                        <span
                          className={`text-[10px] font-mono tabular-nums ${
                            form.pan && !fieldErrors.pan
                              ? "text-emerald-700 font-semibold"
                              : "text-slate-400"
                          }`}
                        >
                          {form.pan.length}/10
                        </span>
                      </div>
                      <input
                        required
                        maxLength={10}
                        value={form.pan}
                        aria-invalid={Boolean(showFieldError("pan"))}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            pan: sanitizePan(e.target.value),
                          })
                        }
                        placeholder="AABCU9603R"
                        className={inputErrorClass(
                          Boolean(showFieldError("pan")),
                          "w-full rounded-lg border px-3 py-2 text-sm font-mono uppercase",
                        )}
                      />
                      {showFieldError("pan") && (
                        <p className="mt-1 text-[11px] font-medium text-rose-600">
                          {showFieldError("pan")}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Official Email *
                      </label>
                      <input
                        required
                        type="email"
                        maxLength={254}
                        value={form.contactEmail}
                        aria-invalid={Boolean(showFieldError("contactEmail"))}
                        onChange={(e) =>
                          setForm({ ...form, contactEmail: e.target.value })
                        }
                        placeholder="billing@provider.in"
                        className={inputErrorClass(
                          Boolean(showFieldError("contactEmail")),
                          "w-full rounded-lg border px-3 py-2 text-sm",
                        )}
                      />
                      {showFieldError("contactEmail") && (
                        <p className="mt-1 text-[11px] font-medium text-rose-600">
                          {showFieldError("contactEmail")}
                        </p>
                      )}
                    </div>
                    {!editingCsp && canCreate && (
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          CSP Login Password (optional)
                        </label>
                        <input
                          type="password"
                          autoComplete="new-password"
                          minLength={6}
                          maxLength={64}
                          value={form.contactPassword}
                          onChange={(e) =>
                            setForm({
                              ...form,
                              contactPassword: e.target.value,
                            })
                          }
                          placeholder="Set 6–64 character password"
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                        <p className="mt-1 text-[10px] text-slate-500">
                          Creates the CSP login immediately if filled.
                        </p>
                      </div>
                    )}
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Contact Phone
                      </label>
                      <input
                        type="tel"
                        inputMode="tel"
                        maxLength={16}
                        value={form.contactPhone}
                        aria-invalid={Boolean(showFieldError("contactPhone"))}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            contactPhone: sanitizePhone(e.target.value),
                          })
                        }
                        placeholder="+91 98200 11223"
                        className={inputErrorClass(
                          Boolean(showFieldError("contactPhone")),
                          "w-full rounded-lg border px-3 py-2 text-sm",
                        )}
                      />
                      {showFieldError("contactPhone") && (
                        <p className="mt-1 text-[11px] font-medium text-rose-600">
                          {showFieldError("contactPhone")}
                        </p>
                      )}
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Agreement Expiry Date *
                    </label>
                    <input
                      required
                      type="date"
                      min={
                        editingCsp
                          ? undefined
                          : new Date(Date.now() + 86400000)
                              .toISOString()
                              .slice(0, 10)
                      }
                      value={form.agreementExpiry}
                      aria-invalid={Boolean(showFieldError("agreementExpiry"))}
                      onChange={(e) =>
                        setForm({ ...form, agreementExpiry: e.target.value })
                      }
                      className={inputErrorClass(
                        Boolean(showFieldError("agreementExpiry")),
                        "w-full rounded-lg border px-3 py-2 text-sm",
                      )}
                    />
                    {showFieldError("agreementExpiry") && (
                      <p className="mt-1 text-[11px] font-medium text-rose-600">
                        {showFieldError("agreementExpiry")}
                      </p>
                    )}
                  </div>
                </div>
              )}

              {step === 3 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-700">
                      Upload all 6 required compliance documents
                    </span>
                    <span className="font-semibold text-slate-600">
                      {6 - missingDocs.length}/6 uploaded
                    </span>
                  </div>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {REQUIRED_DOCS.map((doc) => {
                      const uploaded = Boolean(form[doc.key]);
                      const busy = uploadingKey === doc.key;
                      return (
                        <div
                          key={doc.key}
                          className={`rounded-lg border p-3 ${
                            uploaded
                              ? "border-emerald-200 bg-emerald-50/50"
                              : "border-slate-200 bg-slate-50/50"
                          }`}
                        >
                          <div className="text-xs font-semibold text-slate-900">
                            {doc.label} *
                          </div>
                          <div className="text-[11px] text-slate-500 mb-2">
                            {doc.hint}
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <label className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer shrink-0">
                              {busy ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <Upload className="w-3 h-3" />
                              )}
                              {busy
                                ? "Uploading..."
                                : uploaded
                                  ? "Replace"
                                  : "Upload"}
                              <input
                                type="file"
                                accept=".pdf,.png,.jpg,.jpeg"
                                className="sr-only"
                                disabled={busy}
                                onChange={(e) => {
                                  void handleDocUpload(
                                    doc.key,
                                    e.target.files?.[0],
                                  );
                                  e.target.value = "";
                                }}
                              />
                            </label>
                            {uploaded && (
                              <>
                                <button
                                  type="button"
                                  disabled={openingKey === doc.key}
                                  onClick={() =>
                                    void handleViewDoc(doc.key, form[doc.key])
                                  }
                                  aria-label={`View ${doc.label}`}
                                  className="inline-flex items-center gap-1 rounded-md border border-[#0f295c]/30 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#0f295c] hover:border-[#0f295c] hover:bg-slate-50 disabled:opacity-50 cursor-pointer shrink-0"
                                >
                                  {openingKey === doc.key ? (
                                    <Loader2 className="w-3 h-3 animate-spin" />
                                  ) : (
                                    <Eye className="w-3 h-3" />
                                  )}
                                  View
                                </button>
                                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 min-w-0 max-w-full">
                                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                  <span className="truncate">
                                    {docNames[doc.key] || "Uploaded"}
                                  </span>
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Submissions move directly to <strong>UNDER_REVIEW</strong>{" "}
                    for a second officer to verify and approve.
                  </p>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <button
                  type="button"
                  onClick={() =>
                    step === 1
                      ? (setModalOpen(false), setEditingCsp(null))
                      : setStep((step - 1) as 1 | 2)
                  }
                  className="rounded-[2px] border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  {step === 1 ? "Cancel" : "Back"}
                </button>
                <div className="flex items-center gap-2">
                  {editingCsp && step < 3 && (
                    <button
                      key="save-intermediate"
                      type="submit"
                      disabled={submitting || uploadingKey !== null}
                      className="rounded-[2px] bg-[#b94700] px-4 py-2 text-xs font-semibold text-white hover:bg-[#8f3800] disabled:opacity-50 cursor-pointer"
                    >
                      {submitting ? "Saving..." : "Save Changes"}
                    </button>
                  )}
                  {step < 3 ? (
                    <button
                      key="next-step"
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        const stepErr = validateStep(step as 1 | 2);
                        if (stepErr) {
                          setSubmittedOnce(true);
                          setModalError(stepErr);
                          return;
                        }
                        setModalError(null);
                        setSubmittedOnce(false);
                        setStep((step + 1) as 2 | 3);
                      }}
                      className="rounded-[2px] bg-[#140b07] px-4 py-2 text-xs font-semibold text-white hover:bg-[#b94700] cursor-pointer"
                    >
                      Next Step
                    </button>
                  ) : (
                    <button
                      key="submit-step"
                      type="submit"
                      disabled={submitting || uploadingKey !== null}
                      className="rounded-[2px] bg-[#b94700] px-4 py-2 text-xs font-semibold text-white hover:bg-[#8f3800] disabled:opacity-50 cursor-pointer"
                    >
                      {submitting
                        ? "Saving..."
                        : editingCsp
                          ? "Save Changes"
                          : "Submit CSP Onboarding"}
                    </button>
                  )}
                </div>
              </div>
            </form>
      </Modal>
    </div>
  );
}
