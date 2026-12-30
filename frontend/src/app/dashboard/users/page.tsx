"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import {
  Building2,
  Loader2,
  Pencil,
  Search,
  UserPlus,
  Users as UsersIcon,
} from "lucide-react";
import { useDashboardUser } from "@/components/layout/DashboardShell";
import { usePagedList } from "@/components/dashboard/PagedList";
import {
  useOptions,
  RowsPlaceholder,
  Retry,
} from "@/components/dashboard/queries";
import { useActions } from "@/components/dashboard/Actions";
import { RoleBadge } from "@/components/ui/StatusBadge";
import { validateEmail, validateText } from "@/lib/validation";
import type { AuthUser, Role } from "@/types/portal";

type Account = AuthUser & { isActive: boolean };

const roles: Role[] = [
  "DEPT_NODAL_OFFICER",
  "DEPT_APPROVING_AUTH",
  "CSP_PROVIDER",
  "MAHAIT_REVIEWER",
  "MAHAIT_FINANCE",
  "MAHAIT_ADMIN",
  "AUDITOR",
];

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("");
}

export default function Users() {
  const t = useTranslations("roles");
  const { user } = useDashboardUser();
  const { tr, save, message, busy, setMessage } = useActions();
  const [q, search] = useState("");
  const [edit, choose] = useState<Account>();
  const isDeptAdmin = user.role === "DEPT_APPROVING_AUTH";
  const isCspAdmin = user.role === "CSP_PROVIDER";
  const allowedRoles: Role[] = isDeptAdmin
    ? ["DEPT_NODAL_OFFICER", "DEPT_APPROVING_AUTH"]
    : isCspAdmin
      ? ["CSP_PROVIDER"]
      : roles;
  const [role, setRole] = useState<Role>(allowedRoles[0]);
  const dept = role.startsWith("DEPT_");
  const provider = role === "CSP_PROVIDER";

  const choices = useOptions<{ id: string; name: string }>(
    !isDeptAdmin && !isCspAdmin && dept
      ? "/api/departments?view=options"
      : !isDeptAdmin && !isCspAdmin && provider
        ? "/api/providers?view=options"
        : null,
    dept ? "departments" : "providers",
  );
  const accounts = usePagedList<Account>("/api/users", "users", q);

  function select(account?: Account) {
    choose(account);
    setRole(account?.role ?? allowedRoles[0]);
    window.document.querySelector("main")?.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <div className="w-full space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#190e09] flex items-center gap-2.5">
            <UsersIcon className="w-6 h-6 text-[#b94700]" />
            {tr("Manage Users", "वापरकर्ता व्यवस्थापन")}
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            {tr(
              "Create officer accounts, assign organisations, and manage portal access.",
              "अधिकारी खाती तयार करा, संस्था नेमा आणि पोर्टल प्रवेश व्यवस्थापित करा.",
            )}
          </p>
        </div>
        <div className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 shadow-xs">
          <span>{tr("Total shown", "एकूण")}</span>
          <span className="font-bold text-[#190e09] tabular-nums">
            {accounts.items.length}
          </span>
        </div>
      </div>

      {/* Create / Edit Account Card */}
      <form
        key={edit?.id ?? "new"}
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const data = Object.fromEntries(new FormData(form));
          const nameErr = validateText(String(data.name ?? ""), {
            required: true,
            label: "Full name",
            minLen: 2,
            maxLen: 120,
          });
          const emailErr = validateEmail(String(data.email ?? ""), true);
          const pwd = String(data.password ?? "");
          const pwdErr =
            (!edit || pwd.length > 0) && (pwd.length < 6 || pwd.length > 64)
              ? "Password must be between 6 and 64 characters."
              : null;
          if (nameErr || emailErr || pwdErr) {
            setMessage(nameErr || emailErr || pwdErr || "Invalid input.");
            return;
          }
          if (!data.password) delete data.password;
          if (
            await save(
              "users" + (edit ? "/" + edit.id : ""),
              {
                ...data,
                name: String(data.name ?? "").trim(),
                email: String(data.email ?? "").trim().toLowerCase(),
                isActive: data.isActive === "on",
                departmentId: isDeptAdmin
                  ? user.departmentId
                  : dept
                    ? data.org
                    : null,
                cloudProviderId: isCspAdmin
                  ? user.cloudProviderId
                  : provider
                    ? data.org
                    : null,
              },
              edit ? "PATCH" : "POST",
            )
          ) {
            form.reset();
            select();
          }
        }}
        className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-5"
      >
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            {edit ? (
              <Pencil className="w-4 h-4 text-[#b94700]" />
            ) : (
              <UserPlus className="w-4 h-4 text-[#b94700]" />
            )}
            <h2 className="text-sm font-bold text-[#190e09]">
              {edit
                ? tr("Edit Account Access", "प्रवेश बदला")
                : tr("Create New Account", "नवीन खाते तयार करा")}
            </h2>
          </div>
          {edit && (
            <button
              type="button"
              onClick={() => select()}
              className="text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              {tr("Cancel", "रद्द करा")}
            </button>
          )}
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {tr("Full Name *", "पूर्ण नाव *")}
            </label>
            <input
              required
              name="name"
              defaultValue={edit?.name}
              placeholder="e.g. Rajesh Kulkarni"
              className="w-full h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-[#190e09] focus:outline-none focus:ring-2 focus:ring-[#b94700]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {tr("Official Email *", "अधिकृत ईमेल *")}
            </label>
            <input
              type="email"
              required
              name="email"
              defaultValue={edit?.email}
              placeholder="officer@mahait.gov.in"
              className="w-full h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-[#190e09] focus:outline-none focus:ring-2 focus:ring-[#b94700]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {tr("Role *", "भूमिका *")}
            </label>
            <select
              value={role}
              name="role"
              onChange={(e) => setRole(e.target.value as Role)}
              className="w-full h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-[#190e09] focus:outline-none focus:ring-2 focus:ring-[#b94700]"
            >
              {allowedRoles.map((r) => (
                <option key={r} value={r}>
                  {t(r)}
                </option>
              ))}
            </select>
          </div>

          {(dept || provider) && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {tr("Organisation *", "संस्था *")}
              </label>
              {isDeptAdmin ? (
                <input
                  readOnly
                  value={user.department?.name ?? "Your Department"}
                  className="w-full h-10 rounded-lg border border-slate-200 bg-slate-100 px-3 text-sm text-slate-600 cursor-not-allowed"
                />
              ) : isCspAdmin ? (
                <input
                  readOnly
                  value={user.cloudProvider?.name ?? "Your Cloud Provider"}
                  className="w-full h-10 rounded-lg border border-slate-200 bg-slate-100 px-3 text-sm text-slate-600 cursor-not-allowed"
                />
              ) : (
                <select
                  required
                  key={role + choices.items.length}
                  name="org"
                  defaultValue={edit?.departmentId ?? edit?.cloudProviderId ?? ""}
                  className="w-full h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-[#190e09] focus:outline-none focus:ring-2 focus:ring-[#b94700]"
                >
                  <option value="">
                    {dept
                      ? tr("Select Department", "विभाग निवडा")
                      : tr("Select Cloud Provider", "प्रदाता निवडा")}
                  </option>
                  {choices.items.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {edit
                ? tr("New Password (optional)", "नवीन पासवर्ड (ऐच्छिक)")
                : tr("Password (6–64 characters) *", "पासवर्ड (६–६४ अक्षरे) *")}
            </label>
            <input
              type="password"
              autoComplete="new-password"
              name="password"
              required={!edit}
              minLength={6}
              maxLength={64}
              placeholder={
                edit ? tr("Leave blank to keep current", "बदल नको असल्यास रिकामे ठेवा") : "••••••••"
              }
              className="w-full h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-[#190e09] focus:outline-none focus:ring-2 focus:ring-[#b94700]"
            />
          </div>

          <div className="flex items-end pb-2">
            <label className="inline-flex items-center gap-2.5 text-sm font-medium text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                name="isActive"
                defaultChecked={edit?.isActive ?? true}
                className="h-4 w-4 rounded border-slate-300 text-[#b94700] focus:ring-[#b94700]"
              />
              <span>{tr("Active Account", "सक्रिय खाते")}</span>
            </label>
          </div>
        </div>

        {choices.isError && <Retry retry={choices.refetch} />}

        {message && (
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-medium text-slate-800">
            {message}
          </div>
        )}

        <div className="flex items-center gap-2.5 pt-2 border-t border-slate-100">
          <button
            disabled={busy}
            className="inline-flex items-center gap-2 h-10 rounded-lg bg-[#140b07] hover:bg-[#3a2013] disabled:opacity-60 px-5 text-xs font-semibold text-white transition-colors cursor-pointer"
          >
            {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {edit
              ? tr("Update Access", "प्रवेश अद्ययावत करा")
              : tr("Create Account", "खाते तयार करा")}
          </button>
          {edit && (
            <button
              type="button"
              onClick={() => select()}
              className="h-10 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-4 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              {tr("Cancel", "रद्द करा")}
            </button>
          )}
        </div>
      </form>

      {/* Search & Directory */}
      <div className="space-y-3">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            placeholder={tr("Search by name or email...", "नाव किंवा ईमेल शोधा...")}
            value={q}
            onChange={(e) => search(e.target.value)}
            className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-200 bg-white text-sm text-[#190e09] shadow-xs focus:outline-none focus:ring-2 focus:ring-[#b94700]"
          />
        </div>

        {accounts.loading ? (
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <RowsPlaceholder rows={4} />
          </div>
        ) : accounts.items.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
            {tr("No users found.", "कोणतेही वापरकर्ते आढळले नाहीत.")}
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {accounts.items.map((a) => (
              <article
                key={a.id}
                className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs hover:border-orange-300 transition-colors flex items-start justify-between gap-3"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-lg bg-[#140b07] text-white text-xs font-bold flex items-center justify-center shrink-0">
                    {initials(a.name)}
                  </div>
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-sm text-[#190e09] truncate">
                        {a.name}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          a.isActive
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            : "bg-slate-100 text-slate-500 border border-slate-200"
                        }`}
                      >
                        {a.isActive ? tr("Active", "सक्रिय") : tr("Inactive", "निष्क्रिय")}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 truncate">{a.email}</p>
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      <RoleBadge role={a.role} light />
                      {(a.department?.name || a.cloudProvider?.name) && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-slate-600">
                          <Building2 className="w-3 h-3 text-slate-400" />
                          {a.department?.name ?? a.cloudProvider?.name}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {a.id !== user.id && (
                  <button
                    type="button"
                    onClick={() => {
                      setMessage("");
                      select(a);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-semibold text-[#190e09] shrink-0 cursor-pointer"
                  >
                    <Pencil className="w-3 h-3" />
                    {tr("Edit", "बदला")}
                  </button>
                )}
              </article>
            ))}
          </div>
        )}

        {accounts.controls}
      </div>
    </div>
  );
}
