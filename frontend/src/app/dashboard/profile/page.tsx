"use client";

import React, { useState } from "react";
import { useTranslations } from "next-intl";
import { AnimatePresence, motion } from "framer-motion";
import {
  Building2,
  CheckCircle2,
  Loader2,
  Mail,
  Phone,
  Save,
  ShieldCheck,
  UserCircle,
} from "lucide-react";
import { useDashboardUser } from "@/components/layout/DashboardShell";
import { RoleBadge } from "@/components/ui/StatusBadge";
import { apiFetch } from "@/lib/api";
import { sanitizePhone, validatePhone } from "@/lib/validation";
import type { Role } from "@/types/portal";

const ROLE_PERMISSIONS: Record<Role, string[]> = {
  DEPT_NODAL_OFFICER: [
    "Register Department & Project Budgets",
    "Build & Submit Cloud BoQ Requisitions",
    "Approve Delivery & Track Leg 1 Remittances",
  ],
  DEPT_APPROVING_AUTH: [
    "Approve or Reject Department Requisitions",
    "Approve Cloud Delivery on Matched Invoices",
    "Record Leg 1 Treasury / Challan Remittance",
  ],
  CSP_PROVIDER: [
    "Submit MeitY Empanelment & KYC Documents",
    "Upload CSV / JSON SKU Rate Cards",
    "Submit Monthly / Milestone Invoices & Track Leg 2 UTR",
  ],
  MAHAIT_REVIEWER: [
    "Conduct Technical Scrutiny of Department BoQs",
    "Validate SKUs Against Approved CSP Rate Cards",
    "Approve, Request Clarification, or Reject Requisitions",
  ],
  MAHAIT_FINANCE: [
    "Sanction Funds & Issue PDF Work Orders",
    "Verify & Match CSP Invoices Against Work Orders",
    "Execute Leg 2 Disbursement with 2% IT + 2% GST TDS",
  ],
  MAHAIT_ADMIN: [
    "Approve Department, Project & CSP Onboarding",
    "Approve CSP Rate Card SKUs",
    "Full Platform Governance & AuditLog Inspection",
  ],
  AUDITOR: [
    "Read-Only Access to All Dashboards & Analytics",
    "Inspect Pending Payment Aging Buckets (0-60+ Days)",
    "Export Immutable AuditLog & Aging Reports (.xlsx)",
  ],
};

export default function ProfilePage() {
  const t = useTranslations();
  const { user, refreshUser } = useDashboardUser();

  const [name, setName] = useState(user.name || "");
  const [designation, setDesignation] = useState(user.designation || "");
  const [phone, setPhone] = useState(user.phone || "");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      setFeedback({ type: "error", text: "Name must be at least 2 characters." });
      return;
    }
    const phoneErr = validatePhone(phone, false);
    if (phoneErr) {
      setFeedback({ type: "error", text: phoneErr });
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      const res = await apiFetch("/api/users/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          designation: designation.trim() || undefined,
          phone: phone.trim() || undefined,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setFeedback({
          type: "error",
          text: json?.error || "Failed to update profile",
        });
        return;
      }
      await refreshUser();
      setFeedback({ type: "success", text: t("profile.savedToast") });
    } catch {
      setFeedback({ type: "error", text: "Network error while saving profile" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-[#190e09]">
          {t("profile.title")}
        </h1>
        <p className="text-sm text-[#475569] mt-1">{t("profile.subtitle")}</p>
      </div>

      <AnimatePresence mode="wait">
        {feedback && (
          <motion.div
            key={feedback.text}
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className={`rounded-xl border px-4 py-3 text-sm font-medium ${
              feedback.type === "success"
                ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                : "bg-rose-50 border-rose-200 text-rose-800"
            }`}
          >
            {feedback.text}
          </motion.div>
        )}
      </AnimatePresence>

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Edit Profile Form */}
        <form
          onSubmit={handleSave}
          className="lg:col-span-7 rounded-2xl bg-white border border-[#E2E8F0] p-6 shadow-xs space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#E2E8F0]">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-[#190e09] text-white flex items-center justify-center">
                <UserCircle className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[#190e09]">
                  {t("profile.editTitle")}
                </h2>
                <p className="text-xs text-[#475569]">{user.email}</p>
              </div>
            </div>
            <RoleBadge role={user.role} light />
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#475569] mb-1">
                {t("profile.emailReadOnly")}
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  disabled
                  value={user.email}
                  className="w-full h-10 pl-9 pr-3 rounded-xl border border-[#E2E8F0] bg-slate-100 text-xs text-slate-500 cursor-not-allowed"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#475569] mb-1">
                {t("profile.fullName")}
              </label>
              <input
                required
                minLength={2}
                maxLength={120}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-[#E2E8F0] bg-white text-sm text-[#190e09] focus:outline-none focus:ring-2 focus:ring-[#b94700]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#475569] mb-1">
                {t("profile.designation")}
              </label>
              <input
                maxLength={150}
                value={designation}
                onChange={(e) => setDesignation(e.target.value)}
                placeholder="e.g. Joint Director (IT)"
                className="w-full h-10 px-3 rounded-xl border border-[#E2E8F0] bg-white text-sm text-[#190e09] focus:outline-none focus:ring-2 focus:ring-[#b94700]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#475569] mb-1">
                {t("profile.phone")}
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="tel"
                  inputMode="tel"
                  maxLength={16}
                  value={phone}
                  onChange={(e) => setPhone(sanitizePhone(e.target.value))}
                  placeholder="+91 9876543210"
                  className={`w-full h-10 pl-9 pr-3 rounded-xl border bg-white text-sm text-[#190e09] focus:outline-none focus:ring-2 ${
                    phone && validatePhone(phone)
                      ? "border-rose-400 focus:ring-rose-500"
                      : "border-[#E2E8F0] focus:ring-[#b94700]"
                  }`}
                />
              </div>
              {phone && validatePhone(phone) && (
                <p className="text-[11px] text-rose-600 mt-1">
                  {validatePhone(phone)}
                </p>
              )}
            </div>
          </div>

          <button
            type="submit"
            disabled={saving || !name.trim()}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#b94700] hover:bg-[#8f3800] disabled:opacity-60 text-white text-xs font-bold transition-colors cursor-pointer"
          >
            {saving ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Save className="w-3.5 h-3.5" />
            )}
            {t("profile.saveChanges")}
          </button>
        </form>

        {/* Affiliation & Permissions Matrix */}
        <div className="lg:col-span-5 space-y-6">
          <div className="rounded-2xl bg-white border border-[#E2E8F0] p-6 shadow-xs space-y-3">
            <h2 className="text-sm font-bold text-[#190e09] flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[#190e09]" />
              {t("profile.affiliationTitle")}
            </h2>
            <div className="text-xs text-[#475569] space-y-1.5">
              {user.department ? (
                <div className="p-3 rounded-xl bg-[#f3f3f3] border border-[#E2E8F0]">
                  <div className="font-bold text-[#190e09]">{user.department.name}</div>
                  <div className="font-mono text-[11px] text-slate-500 mt-0.5">
                    Code: {user.department.code}
                  </div>
                </div>
              ) : user.cloudProvider ? (
                <div className="p-3 rounded-xl bg-[#f3f3f3] border border-[#E2E8F0]">
                  <div className="font-bold text-[#b94700]">{user.cloudProvider.name}</div>
                  <div className="font-mono text-[11px] text-slate-500 mt-0.5">
                    Code: {user.cloudProvider.code}
                  </div>
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-[#f3f3f3] border border-[#E2E8F0] font-semibold text-[#190e09]">
                  {t("common.mahaitFull")}
                </div>
              )}
            </div>
          </div>

          <div className="rounded-2xl bg-[#190e09] text-white p-6 shadow-xs space-y-3">
            <h2 className="text-sm font-bold flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#b94700]" />
              {t("profile.permissionsTitle")}
            </h2>
            <ul className="space-y-2 text-xs text-slate-200">
              {ROLE_PERMISSIONS[user.role].map((perm) => (
                <li key={perm} className="flex items-start gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#b94700] shrink-0 mt-0.5" />
                  <span>{perm}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
