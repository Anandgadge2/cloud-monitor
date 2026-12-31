"use client";

import React, { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import {
  Activity,
  Bell,
  Building2,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  LogOut,
  Mail,
  Phone,
  Save,
  ShieldAlert,
  ShieldCheck,
  UserCircle,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useToastFeedback } from "@/components/ui/ToastProvider";
import { useDashboardUser } from "@/components/layout/DashboardShell";
import { RoleBadge } from "@/components/ui/StatusBadge";
import { apiFetch } from "@/lib/api";
import { formatDate } from "@/lib/utils";
import { sanitizePhone, validatePhone } from "@/lib/validation";

interface ActivityEntry {
  id: string;
  action: string;
  entityType: string;
  ipAddress?: string | null;
  createdAt: string;
}

function getPasswordStrength(pw: string): { label: string; pct: number; color: string } {
  if (!pw) return { label: "", pct: 0, color: "bg-slate-200" };
  let score = 0;
  if (pw.length >= 6) score += 1;
  if (pw.length >= 10) score += 1;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score += 1;
  if (/\d/.test(pw)) score += 1;
  if (/[^A-Za-z0-9]/.test(pw)) score += 1;
  if (score <= 2) return { label: "Weak", pct: 33, color: "bg-rose-500" };
  if (score <= 3) return { label: "Fair", pct: 60, color: "bg-amber-500" };
  if (score === 4) return { label: "Good", pct: 80, color: "bg-emerald-500" };
  return { label: "Strong", pct: 100, color: "bg-emerald-600" };
}

export default function ProfilePage() {
  const t = useTranslations();
  const router = useRouter();
  const { user, refreshUser } = useDashboardUser();

  const [name, setName] = useState(user.name || "");
  const [designation, setDesignation] = useState(user.designation || "");
  const [phone, setPhone] = useState(user.phone || "");
  const [emailNotifications, setEmailNotifications] = useState(
    user.emailNotifications !== false
  );
  const [saving, setSaving] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [revokingSessions, setRevokingSessions] = useState(false);

  const [activity, setActivity] = useState<ActivityEntry[]>([]);
  const [loadingActivity, setLoadingActivity] = useState(true);

  const [, setFeedback] = useToastFeedback();

  useEffect(() => {
    setName(user.name || "");
    setDesignation(user.designation || "");
    setPhone(user.phone || "");
    setEmailNotifications(user.emailNotifications !== false);
  }, [user.name, user.designation, user.phone, user.emailNotifications]);

  useEffect(() => {
    let active = true;
    apiFetch("/api/users/me/activity", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (active && json?.success && Array.isArray(json.data?.activity)) {
          setActivity(json.data.activity);
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setLoadingActivity(false);
      });
    return () => {
      active = false;
    };
  }, []);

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
          designation: designation.trim() || null,
          phone: phone.trim() || null,
          emailNotifications,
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

  const handleToggleEmailPrefs = async (next: boolean) => {
    setEmailNotifications(next);
    try {
      const res = await apiFetch("/api/users/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ emailNotifications: next }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setEmailNotifications(!next);
        setFeedback({
          type: "error",
          text: json?.error || "Failed to update notification preference",
        });
        return;
      }
      await refreshUser();
      setFeedback({
        type: "success",
        text: next
          ? "Email notifications enabled."
          : "Email notifications muted (in-app alerts remain active).",
      });
    } catch {
      setEmailNotifications(!next);
      setFeedback({ type: "error", text: "Network error updating preference" });
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6 || newPassword.length > 64) {
      setFeedback({
        type: "error",
        text: "New password must be 6–64 characters.",
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      setFeedback({ type: "error", text: "New passwords do not match." });
      return;
    }
    setChangingPassword(true);
    setFeedback(null);
    try {
      const res = await apiFetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setFeedback({
          type: "error",
          text: json?.error || "Failed to change password",
        });
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setFeedback({
        type: "success",
        text: "Password updated. Other active sessions have been signed out.",
      });
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while changing password",
      });
    } finally {
      setChangingPassword(false);
    }
  };

  const handleLogoutAll = async () => {
    setRevokingSessions(true);
    setFeedback(null);
    try {
      const res = await apiFetch("/api/auth/logout-all", { method: "POST" });
      if (!res.ok) {
        setFeedback({ type: "error", text: "Failed to revoke active sessions" });
        return;
      }
      router.replace("/login");
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while revoking active sessions",
      });
    } finally {
      setRevokingSessions(false);
    }
  };

  const strength = getPasswordStrength(newPassword);
  const roleNames =
    user.dynamicRoles && user.dynamicRoles.length > 0
      ? user.dynamicRoles.map((r) => r.name).join(", ")
      : null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#190e09] dark:text-slate-100">
            {t("profile.title")}
          </h1>
          <p className="text-sm text-[#475569] dark:text-slate-400 mt-1">
            {t("profile.subtitle")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border ${
              user.mfaEnabled
                ? "bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800"
                : "bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800"
            }`}
          >
            {user.mfaEnabled ? (
              <ShieldCheck className="w-3.5 h-3.5" />
            ) : (
              <ShieldAlert className="w-3.5 h-3.5" />
            )}
            {user.mfaEnabled ? "MFA Active" : "MFA Not Enrolled"}
          </span>
          {user.lastLoginAt && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
              <Clock className="w-3.5 h-3.5" />
              Last login: {formatDate(user.lastLoginAt)}
            </span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Editable Personal Details Card */}
        <form
          onSubmit={handleSave}
          className="lg:col-span-7 rounded-2xl bg-white dark:bg-slate-900 border border-[#E2E8F0] dark:border-slate-800 p-6 shadow-xs space-y-5"
        >
          <div className="flex items-center gap-4 pb-4 border-b border-[#E2E8F0] dark:border-slate-800">
            <div className="w-12 h-12 rounded-2xl bg-[#190e09] text-white flex items-center justify-center shrink-0">
              <UserCircle className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <div className="font-bold text-[#190e09] dark:text-slate-100 truncate">
                {user.name}
              </div>
              <div className="text-xs text-[#475569] dark:text-slate-400 truncate">
                {user.email}
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                {roleNames ? (
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-orange-50 dark:bg-orange-950/40 text-[#b94700] dark:text-orange-300 border border-orange-200 dark:border-orange-900">
                    {roleNames}
                  </span>
                ) : (
                  <RoleBadge role={user.role} />
                )}
                {user.employeeCode && (
                  <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    ID: {user.employeeCode}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#475569] dark:text-slate-300 mb-1">
                {t("profile.emailReadOnly")}
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  readOnly
                  value={user.email}
                  className="w-full h-10 pl-9 pr-3 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-sm text-slate-500 dark:text-slate-400 cursor-not-allowed"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#475569] dark:text-slate-300 mb-1">
                {t("profile.fullName")}
              </label>
              <input
                required
                minLength={2}
                maxLength={120}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-[#190e09] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#b94700]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#475569] dark:text-slate-300 mb-1">
                {t("profile.designation")}
              </label>
              <input
                maxLength={150}
                value={designation}
                onChange={(e) => setDesignation(e.target.value)}
                placeholder="e.g. Joint Director (IT)"
                className="w-full h-10 px-3 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-[#190e09] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#b94700]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#475569] dark:text-slate-300 mb-1">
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
                  className={`w-full h-10 pl-9 pr-3 rounded-xl border bg-white dark:bg-slate-800 text-sm text-[#190e09] dark:text-slate-100 focus:outline-none focus:ring-2 ${
                    phone && validatePhone(phone)
                      ? "border-rose-400 focus:ring-rose-500"
                      : "border-[#E2E8F0] dark:border-slate-700 focus:ring-[#b94700]"
                  }`}
                />
              </div>
              {phone && validatePhone(phone) ? (
                <p className="text-[11px] text-rose-600 mt-1">
                  {validatePhone(phone)}
                </p>
              ) : (
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  Used for mobile sign-in. Leave empty to remove.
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

        {/* Right Column: Notification Preferences, Affiliation & Permissions */}
        <div className="lg:col-span-5 space-y-6">
          {/* Email Notification Preferences */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E2E8F0] dark:border-slate-800 p-6 shadow-xs space-y-3">
            <h2 className="text-sm font-bold text-[#190e09] dark:text-slate-100 flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#b94700]" />
              Notification Preferences
            </h2>
            <label className="flex items-start justify-between gap-4 cursor-pointer pt-1">
              <div>
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Email notifications
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Receive emails for approvals, payments, overdue alerts, and security events.
                </p>
              </div>
              <input
                type="checkbox"
                checked={emailNotifications}
                onChange={(e) => void handleToggleEmailPrefs(e.target.checked)}
                className="mt-1 h-4 w-4 accent-[#b94700] cursor-pointer"
              />
            </label>
          </div>

          {/* Organisation Affiliation */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E2E8F0] dark:border-slate-800 p-6 shadow-xs space-y-3">
            <h2 className="text-sm font-bold text-[#190e09] dark:text-slate-100 flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[#190e09] dark:text-slate-200" />
              {t("profile.affiliationTitle")}
            </h2>
            <div className="text-xs text-[#475569] dark:text-slate-300 space-y-1.5">
              {user.department ? (
                <div className="p-3 rounded-xl bg-[#f3f3f3] dark:bg-slate-800 border border-[#E2E8F0] dark:border-slate-700">
                  <div className="font-bold text-[#190e09] dark:text-slate-100">
                    {user.department.name}
                  </div>
                  <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Code: {user.department.code}
                  </div>
                </div>
              ) : user.cloudProvider ? (
                <div className="p-3 rounded-xl bg-[#f3f3f3] dark:bg-slate-800 border border-[#E2E8F0] dark:border-slate-700">
                  <div className="font-bold text-[#b94700] dark:text-orange-400">
                    {user.cloudProvider.name}
                  </div>
                  <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Code: {user.cloudProvider.code}
                  </div>
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-[#f3f3f3] dark:bg-slate-800 border border-[#E2E8F0] dark:border-slate-700 font-semibold text-[#190e09] dark:text-slate-100">
                  {t("common.mahaitFull")}
                </div>
              )}
            </div>
          </div>

          {/* Permissions Matrix */}
          <div className="rounded-2xl bg-[#190e09] text-white p-6 shadow-xs space-y-3">
            <h2 className="text-sm font-bold flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#b94700]" />
              {t("profile.permissionsTitle")}
            </h2>
            <div className="flex flex-wrap gap-1.5 max-h-48 overflow-y-auto pr-1">
              {(user.permissions ?? []).map((perm) => (
                <span
                  key={perm}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/10 text-[11px] text-slate-100 capitalize"
                >
                  <CheckCircle2 className="w-3 h-3 text-[#b94700] shrink-0" />
                  {perm.replace(":", " · ").replaceAll("_", " ")}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Security & Sessions */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E2E8F0] dark:border-slate-800 p-6 shadow-xs space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#E2E8F0] dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-slate-900 dark:bg-slate-800 text-white flex items-center justify-center">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#190e09] dark:text-slate-100">
                Security &amp; Active Sessions
              </h2>
              <p className="text-xs text-[#475569] dark:text-slate-400">
                Update your password (6–64 chars) or sign out from all active devices.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogoutAll}
            disabled={revokingSessions}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 hover:bg-rose-100 dark:hover:bg-rose-950/50 text-rose-700 dark:text-rose-300 text-xs font-bold transition-colors disabled:opacity-60 cursor-pointer"
          >
            {revokingSessions ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <LogOut className="w-3.5 h-3.5" />
            )}
            Sign Out All Devices
          </button>
        </div>

        <form onSubmit={handleChangePassword} className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#475569] dark:text-slate-300 mb-1">
              Current Password
            </label>
            <div className="relative">
              <input
                type={showCurrent ? "text" : "password"}
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                autoComplete="current-password"
                className="w-full h-10 pl-3 pr-9 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-[#190e09] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#b94700]"
              />
              <button
                type="button"
                onClick={() => setShowCurrent((v) => !v)}
                aria-label="Toggle current password visibility"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                {showCurrent ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#475569] dark:text-slate-300 mb-1">
              New Password (6–64 chars)
            </label>
            <div className="relative">
              <input
                type={showNew ? "text" : "password"}
                required
                minLength={6}
                maxLength={64}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                autoComplete="new-password"
                className="w-full h-10 pl-3 pr-9 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-[#190e09] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#b94700]"
              />
              <button
                type="button"
                onClick={() => setShowNew((v) => !v)}
                aria-label="Toggle new password visibility"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {newPassword && (
              <div className="mt-1.5 flex items-center gap-2">
                <div className="h-1 flex-1 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                  <div
                    className={`h-full transition-all ${strength.color}`}
                    style={{ width: `${strength.pct}%` }}
                  />
                </div>
                <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                  {strength.label}
                </span>
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#475569] dark:text-slate-300 mb-1">
              Confirm New Password
            </label>
            <input
              type="password"
              required
              minLength={6}
              maxLength={64}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
              className="w-full h-10 px-3 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-[#190e09] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#b94700]"
            />
          </div>

          <div className="md:col-span-3">
            <button
              type="submit"
              disabled={changingPassword || !currentPassword || !newPassword}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#190e09] dark:bg-[#b94700] hover:bg-[#b94700] dark:hover:bg-[#8f3800] disabled:opacity-60 text-white text-xs font-bold transition-colors cursor-pointer"
            >
              {changingPassword ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <KeyRound className="w-3.5 h-3.5" />
              )}
              Change Password
            </button>
          </div>
        </form>
      </div>

      {/* Recent Account Activity */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E2E8F0] dark:border-slate-800 p-6 shadow-xs space-y-4">
        <h2 className="text-sm font-bold text-[#190e09] dark:text-slate-100 flex items-center gap-2">
          <Activity className="w-4 h-4 text-[#b94700]" />
          Recent Account Activity
        </h2>
        {loadingActivity ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">Loading activity…</p>
        ) : activity.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            No recent activity recorded yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 uppercase tracking-wider text-[10px]">
                  <th className="py-2 pr-4">Event</th>
                  <th className="py-2 pr-4">Module</th>
                  <th className="py-2 pr-4">IP Address</th>
                  <th className="py-2 text-right">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {activity.map((item) => (
                  <tr key={item.id}>
                    <td className="py-2.5 pr-4 font-semibold text-slate-800 dark:text-slate-200">
                      {item.action.replaceAll("_", " ")}
                    </td>
                    <td className="py-2.5 pr-4 text-slate-600 dark:text-slate-400">
                      {item.entityType}
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-slate-500 dark:text-slate-400">
                      {item.ipAddress || "—"}
                    </td>
                    <td className="py-2.5 text-right text-slate-500 dark:text-slate-400 tabular-nums">
                      {new Date(item.createdAt).toLocaleString("en-IN")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
