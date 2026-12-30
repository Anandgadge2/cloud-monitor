"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { useDashboardUser } from "@/components/layout/DashboardShell";
import { usePagedList } from "@/components/dashboard/PagedList";
import {
  useOptions,
  RowsPlaceholder,
  Retry,
} from "@/components/dashboard/queries";
import { useActions } from "@/components/dashboard/Actions";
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
export default function Users() {
  const t = useTranslations("roles");
  const { user } = useDashboardUser();
  const { tr, save, message, busy, setMessage } = useActions();
  const [q, search] = useState("");
  const [edit, choose] = useState<Account>();
  const [role, setRole] = useState<Role>(roles[0]);
  const dept = role.startsWith("DEPT_"),
    provider = role === "CSP_PROVIDER";
  const choices = useOptions<{ id: string; name: string }>(
    dept
      ? "/api/departments?view=options"
      : provider
        ? "/api/providers?view=options"
        : null,
    dept ? "departments" : "providers",
  );
  const accounts = usePagedList<Account>("/api/users", "users", q);
  function select(account?: Account) {
    choose(account);
    setRole(account?.role ?? roles[0]);
    window.document.querySelector("main")?.scrollTo(0, 0);
  }
  const demo = user.id.startsWith("demo-");
  return (
    <div className="pilot space-y-5">
      <h1 className="text-2xl">{tr("Manage users", "वापरकर्ता व्यवस्थापन")}</h1>
      {demo && (
        <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
          {tr(
            "Demo workspace: new or edited accounts stay active in this tab and reset on refresh or sign-out.",
            "डेमो कार्यक्षेत्र: नवीन किंवा बदललेली खाती या टॅबमध्ये सक्रिय राहतील आणि रिफ्रेश केल्यावर रीसेट होतील.",
          )}
        </p>
      )}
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
              (!edit || pwd.length > 0) && (pwd.length < 14 || pwd.length > 64)
                ? "Password must be between 14 and 64 characters."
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
                  departmentId: dept ? data.org : null,
                  cloudProviderId: provider ? data.org : null,
                },
                edit ? "PATCH" : "POST",
              )
            ) {
              form.reset();
              select();
            }
          }}
        >
          <h2>
            {edit
              ? tr("Edit access", "प्रवेश बदला")
              : tr("Create account", "खाते तयार करा")}
          </h2>
          <div className="grid gap-4 md:grid-cols-2">
            <label>
              {tr("Full name", "पूर्ण नाव")}
              <input required name="name" defaultValue={edit?.name} />
            </label>
            <label>
              {tr("Official email", "ईमेल")}
              <input
                type="email"
                required
                name="email"
                defaultValue={edit?.email}
              />
            </label>
            <label>
              {tr("Role", "भूमिका")}
              <select
                value={role}
                name="role"
                onChange={(e) => setRole(e.target.value as Role)}
              >
                {roles.map((r) => (
                  <option key={r} value={r}>
                    {t(r)}
                  </option>
                ))}
              </select>
            </label>
            {(dept || provider) && (
              <label>
                {tr("Organisation", "संस्था")}
                <select
                  required
                  key={role + choices.items.length}
                  name="org"
                  defaultValue={
                    edit?.departmentId ?? edit?.cloudProviderId ?? ""
                  }
                >
                  <option value="">—</option>
                  {choices.items.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label>
              {tr(
                "New password · 14–64 characters",
                "नवीन पासवर्ड · १४–६४ अक्षरे",
              )}
              <input
                type="password"
                autoComplete="new-password"
                name="password"
                required={!edit}
                minLength={14}
                maxLength={64}
              />
            </label>
            <label>
              <input
                type="checkbox"
                name="isActive"
                defaultChecked={edit?.isActive ?? true}
              />{" "}
              {tr("Active", "सक्रिय")}
            </label>
          </div>
          {choices.isError && <Retry retry={choices.refetch} />}
          <div className="flex gap-3">
            <button disabled={busy}>{tr("Save access", "जतन करा")}</button>
            {edit && (
              <button type="button" onClick={() => select()}>
                {tr("Cancel", "रद्द करा")}
              </button>
            )}
          </div>
        </form>
      {message}
      <input
        placeholder={tr("Search by name or email", "नाव किंवा ईमेल शोधा")}
        value={q}
        onChange={(e) => search(e.target.value)}
      />
      {accounts.loading && <RowsPlaceholder />}
      {accounts.items.map((a) => (
        <article key={a.id}>
          <strong>
            {a.name} · {t(a.role)}
          </strong>
          <p>
            {a.email} · {a.department?.name ?? a.cloudProvider?.name}{" "}
            {a.isActive ? tr("Active", "सक्रिय") : tr("Inactive", "निष्क्रिय")}
          </p>
          {a.id !== user.id && (
            <button
              onClick={() => {
                setMessage("");
                select(a);
              }}
            >
              {tr("Edit access", "प्रवेश बदला")}
            </button>
          )}
        </article>
      ))}
      {accounts.controls}
    </div>
  );
}
