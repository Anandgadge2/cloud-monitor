"use client";

import Link from "next/link";
import { can } from "@/lib/access";
import React, { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Building2,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
  UserPlus,
  Users as UsersIcon,
  X,
} from "lucide-react";
import { useDashboardUser } from "@/components/layout/DashboardShell";
import {
  useOptions,
  useResource,
  RowsPlaceholder,
  Retry,
} from "@/components/dashboard/queries";
import { RoleBadge } from "@/components/ui/StatusBadge";
import { KpiCard, KpiGrid } from "@/components/ui/KpiCard";
import { toast } from "@/components/ui/ToastProvider";
import { apiFetch } from "@/lib/api";
import { validateEmail, validateText } from "@/lib/validation";
import type { AuthUser, Role } from "@/types/portal";

type Account = Omit<AuthUser, "dynamicRoles"> & {
  isActive: boolean;
  manageable: boolean;
  hasRoleHistory: boolean;
  dynamicRoles: { role: { name: string } }[];
};
type SortKey = "name" | "email" | "role" | "org" | "status";
type SortDir = "asc" | "desc";

const ALL_ROLES: Role[] = [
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

export default function UsersPage() {
  const t = useTranslations("roles");
  const { user } = useDashboardUser();

  const canManage = can(user, "users:invite");
  const canAssign = can(user, "rbac:assign");
  const isDeptAdmin = user.role.startsWith("DEPT_");
  const isCspAdmin = user.role === "CSP_PROVIDER";
  const usersQuery = useResource<{ users: Account[]; grantableDefaults: Role[] }>("/api/users");
  const allowedRoles = usersQuery.data?.grantableDefaults ?? [];
  const users = useMemo(() => usersQuery.data?.users ?? [], [usersQuery.data]);

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<"ALL" | Role>("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "INACTIVE">("ALL");
  const [sortKey, setSortKey] = useState<SortKey>("name");
  const [sortDir, setSortDir] = useState<SortDir>("asc");

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<Account | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const [form, setForm] = useState({
    name: "",
    email: "",
    role: allowedRoles[0] ?? "DEPT_NODAL_OFFICER" as Role,
    org: "",
    password: "",
    isActive: true,
  });

  // Delete confirmation state
  const [deleteTarget, setDeleteTarget] = useState<Account | null>(null);
  const [deleting, setDeleting] = useState(false);

  const formIsDept = form.role.startsWith("DEPT_");
  const formIsCsp = form.role === "CSP_PROVIDER";

  const choices = useOptions<{ id: string; name: string }>(
    modalOpen && !isDeptAdmin && !isCspAdmin && formIsDept
      ? "/api/departments?view=options"
      : modalOpen && !isDeptAdmin && !isCspAdmin && formIsCsp
        ? "/api/providers?view=options"
        : null,
    formIsDept ? "departments" : "providers",
  );

  const openAdd = () => {
    setEditingUser(null);
    setModalError(null);
    setForm({
      name: "",
      email: "",
      role: allowedRoles[0] ?? "DEPT_NODAL_OFFICER" as Role,
      org: "",
      password: "",
      isActive: true,
    });
    setModalOpen(true);
  };

  const openEdit = (account: Account) => {
    setEditingUser(account);
    setModalError(null);
    setForm({
      name: account.name,
      email: account.email,
      role: account.role,
      org: account.departmentId ?? account.cloudProviderId ?? "",
      password: "",
      isActive: account.isActive,
    });
    setModalOpen(true);
  };

  const closeModal = () => {
    if (submitting) return;
    setModalOpen(false);
    setEditingUser(null);
    setModalError(null);
  };

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("asc");
    }
  };

  const SortIcon = ({ col }: { col: SortKey }) => {
    if (sortKey !== col) return <ArrowUpDown className="w-3 h-3 text-slate-300" />;
    return sortDir === "asc" ? (
      <ArrowUp className="w-3 h-3 text-[#b94700]" />
    ) : (
      <ArrowDown className="w-3 h-3 text-[#b94700]" />
    );
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = users.filter((u) => {
      if (roleFilter !== "ALL" && u.role !== roleFilter) return false;
      if (statusFilter === "ACTIVE" && !u.isActive) return false;
      if (statusFilter === "INACTIVE" && u.isActive) return false;
      if (!q) return true;
      const org = (u.department?.name ?? u.cloudProvider?.name ?? "MahaIT Core").toLowerCase();
      return (
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        t(u.role).toLowerCase().includes(q) ||
        u.dynamicRoles.some(d => d.role.name.toLowerCase().includes(q)) ||
        org.includes(q)
      );
    });

    return [...list].sort((a, b) => {
      let av = "";
      let bv = "";
      switch (sortKey) {
        case "name":
          av = a.name.toLowerCase();
          bv = b.name.toLowerCase();
          break;
        case "email":
          av = a.email.toLowerCase();
          bv = b.email.toLowerCase();
          break;
        case "role":
          av = t(a.role).toLowerCase();
          bv = t(b.role).toLowerCase();
          break;
        case "org":
          av = (a.department?.name ?? a.cloudProvider?.name ?? "MahaIT Core").toLowerCase();
          bv = (b.department?.name ?? b.cloudProvider?.name ?? "MahaIT Core").toLowerCase();
          break;
        case "status":
          av = a.isActive ? "active" : "inactive";
          bv = b.isActive ? "active" : "inactive";
          break;
      }
      if (av < bv) return sortDir === "asc" ? -1 : 1;
      if (av > bv) return sortDir === "asc" ? 1 : -1;
      return 0;
    });
  }, [users, search, roleFilter, statusFilter, sortKey, sortDir, t]);

  const activeCount = users.filter((u) => u.isActive).length;
  const inactiveCount = users.length - activeCount;
  const adminCount = users.filter(
    (u) =>
      u.role === "MAHAIT_ADMIN" ||
      u.role === "DEPT_APPROVING_AUTH" ||
      u.role === "CSP_PROVIDER",
  ).length;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);

    const nameErr = validateText(form.name, {
      required: true,
      label: "Full name",
      minLen: 2,
      maxLen: 120,
    });
    const emailErr = validateEmail(form.email, true);
    const pwdErr =
      (!editingUser || form.password.length > 0) &&
      (form.password.length < 14 || form.password.length > 64)
        ? "Password must be between 14 and 64 characters."
        : null;
    const orgErr =
      !isDeptAdmin && !isCspAdmin && (formIsDept || formIsCsp) && !form.org
        ? `Please select a ${formIsDept ? "department" : "cloud provider"}.`
        : null;

    if (nameErr || emailErr || pwdErr || orgErr) {
      setModalError(nameErr || emailErr || pwdErr || orgErr || "Invalid input.");
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        name: form.name.trim(),
        email: form.email.trim().toLowerCase(),
        role: form.role,
        isActive: form.isActive,
        departmentId: isDeptAdmin
          ? user.departmentId
          : formIsDept
            ? form.org
            : null,
        cloudProviderId: isCspAdmin
          ? user.cloudProviderId
          : formIsCsp
            ? form.org
            : null,
        ...(form.password ? { password: form.password } : {}),
      };

      const res = await apiFetch(
        editingUser ? `/api/users/${editingUser.id}` : "/api/users",
        {
          method: editingUser ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setModalError(json?.error || `Failed to save user (${res.status}).`);
        return;
      }

      toast({
        type: "success",
        text: editingUser
          ? `Updated user "${payload.name}".`
          : `Added user "${payload.name}" (${payload.email}).`,
      });
      closeModal();
      await usersQuery.refetch();
    } catch {
      setModalError("Network error while saving user.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await apiFetch(`/api/users/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        toast({
          type: "error",
          text: json?.error || `Unable to delete user (${res.status}).`,
        });
        return;
      }

      toast({
        type: json.data?.deactivated ? "warning" : "success",
        text: json.data?.deactivated
          ? json.data?.message || `"${deleteTarget.name}" was deactivated.`
          : `Deleted user "${deleteTarget.name}".`,
      });
      setDeleteTarget(null);
      await usersQuery.refetch();
    } catch {
      toast({ type: "error", text: "Network error while deleting user." });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="w-full space-y-5">
      {/* Page Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#190e09] flex items-center gap-2.5">
            <UsersIcon className="w-6 h-6 text-[#b94700]" />
            {canManage ? "Manage Users" : "User Directory"}
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            {!canManage ? "View accounts and assigned roles in your organisation." : isDeptAdmin
              ? `Add and manage officers inside ${user.department?.name ?? "your department"}.`
              : isCspAdmin
                ? `Add and manage team members inside ${user.cloudProvider?.name ?? "your cloud provider"}.`
                : "Create officer accounts, assign organisations, and manage portal access."}
          </p>
        </div>

        <div className="flex gap-2">
        {(canAssign || canManage) && (
          <Link className="inline-flex items-center h-10 rounded-lg border border-slate-300 bg-white px-4 text-xs font-semibold" href="/dashboard/rbac">
            {canAssign ? "Assign Roles" : "Invite Users"}
          </Link>
        )}
        {canManage && allowedRoles.length > 0 && <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center gap-2 h-10 rounded-lg bg-[#140b07] hover:bg-[#3a2013] px-4 text-xs font-semibold text-white shadow-xs transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add User
        </button>}
        </div>
      </div>

      {/* KPI Strip (shared KpiGrid/KpiCard component) */}
      <KpiGrid label="User directory metrics" contained>
        <KpiCard
          label="Total Users"
          value={users.length}
          sub="Registered accounts"
          dot="bg-[#b94700]"
          icon={UsersIcon}
          loading={usersQuery.isPending}
          active={statusFilter === "ALL" && roleFilter === "ALL"}
          onClick={() => {
            setStatusFilter("ALL");
            setRoleFilter("ALL");
          }}
        />
        <KpiCard
          label="Active Users"
          value={activeCount}
          sub="Enabled for login"
          dot="bg-emerald-600"
          loading={usersQuery.isPending}
          active={statusFilter === "ACTIVE"}
          onClick={() => setStatusFilter("ACTIVE")}
        />
        <KpiCard
          label="Inactive Users"
          value={inactiveCount}
          sub="Disabled or archived"
          dot="bg-slate-400"
          loading={usersQuery.isPending}
          active={statusFilter === "INACTIVE"}
          onClick={() => setStatusFilter("INACTIVE")}
        />
        <KpiCard
          label="Admins / Leads"
          value={adminCount}
          sub="Platform, Dept & CSP"
          dot="bg-indigo-600"
          loading={usersQuery.isPending}
        />
      </KpiGrid>

      {/* Search & Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, email, role, or organisation..."
            className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-200 bg-white text-xs text-[#190e09] shadow-xs focus:outline-none focus:ring-2 focus:ring-[#b94700]"
          />
        </div>

        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value as "ALL" | Role)}
          className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-700 shadow-xs"
        >
          <option value="ALL">All Roles</option>
          {ALL_ROLES.filter(role => users.some(account => account.role === role)).map((r) => (
            <option key={r} value={r}>
              {t(r)}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) =>
            setStatusFilter(e.target.value as "ALL" | "ACTIVE" | "INACTIVE")
          }
          className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-700 shadow-xs"
        >
          <option value="ALL">All Statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="INACTIVE">Inactive</option>
        </select>

        <span className="ml-auto text-xs font-medium text-slate-500 tabular-nums">
          Showing {filtered.length} of {users.length}
        </span>
      </div>

      {/* Enterprise Users Table */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        {usersQuery.isPending ? (
          <div className="p-5">
            <RowsPlaceholder rows={5} />
          </div>
        ) : usersQuery.isError ? (
          <div className="p-6 text-center">
            <Retry retry={() => void usersQuery.refetch()} />
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <UsersIcon className="w-8 h-8 text-slate-300 mx-auto" />
            <div className="text-sm font-semibold text-slate-700">
              No users found
            </div>
            <p className="text-xs text-slate-500">
              Try adjusting your filters or click <strong>Add User</strong> to create one.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500 whitespace-nowrap">
                <tr>
                  <th className="px-4 py-3 w-16">Sr. No.</th>
                  <th className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => toggleSort("name")}
                      className="inline-flex items-center gap-1 hover:text-[#190e09] cursor-pointer"
                    >
                      User <SortIcon col="name" />
                    </button>
                  </th>
                  <th className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => toggleSort("email")}
                      className="inline-flex items-center gap-1 hover:text-[#190e09] cursor-pointer"
                    >
                      Email <SortIcon col="email" />
                    </button>
                  </th>
                  <th className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => toggleSort("role")}
                      className="inline-flex items-center gap-1 hover:text-[#190e09] cursor-pointer"
                    >
                      Role <SortIcon col="role" />
                    </button>
                  </th>
                  <th className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => toggleSort("org")}
                      className="inline-flex items-center gap-1 hover:text-[#190e09] cursor-pointer"
                    >
                      Organisation <SortIcon col="org" />
                    </button>
                  </th>
                  <th className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => toggleSort("status")}
                      className="inline-flex items-center gap-1 hover:text-[#190e09] cursor-pointer"
                    >
                      Status <SortIcon col="status" />
                    </button>
                  </th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((a, idx) => {
                  const isSelf = a.id === user.id;
                  const orgName =
                    a.department?.name ?? a.cloudProvider?.name ?? "MahaIT Core";
                  return (
                    <tr
                      key={a.id}
                      className="hover:bg-slate-50/70 transition-colors"
                    >
                      <td className="px-4 py-3 font-mono text-slate-500 tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-lg bg-[#140b07] text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                            {initials(a.name)}
                          </div>
                          <div>
                            <div className="font-semibold text-[#190e09] whitespace-nowrap">
                              {a.name}
                              {isSelf && (
                                <span className="ml-1.5 text-[10px] font-bold text-[#b94700] bg-orange-50 border border-orange-200 px-1.5 py-0.5 rounded">
                                  You
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-600 font-mono whitespace-nowrap">
                        {a.email}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <RoleBadge role={a.role} light />
                        {a.hasRoleHistory && (
                          <div className="text-xs text-slate-600 mt-1">
                            {a.dynamicRoles.map(d => d.role.name).join(", ") || "No active permissions"}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5 text-slate-700">
                          <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          {orgName}
                        </span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold border ${
                            a.isActive
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : "bg-slate-100 text-slate-500 border-slate-200"
                          }`}
                        >
                          {a.isActive ? "Active" : "Inactive"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {canManage && a.manageable ? <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isSelf}
                            title={isSelf ? "Use My Profile to edit yourself" : "Edit user"}
                            onClick={() => openEdit(a)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" />
                            Edit
                          </button>
                          <button
                            type="button"
                            disabled={isSelf}
                            title={isSelf ? "You cannot delete your own account" : "Delete user"}
                            onClick={() => setDeleteTarget(a)}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 disabled:opacity-40 disabled:cursor-not-allowed px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                            Delete
                          </button>
                        </div> : <span className="text-xs text-slate-500">Read only</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit User Dialog */}
      {modalOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
            onClick={closeModal}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="user-modal-title"
              className="w-full max-w-lg rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-6 py-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#140b07] text-white flex items-center justify-center shrink-0">
                    {editingUser ? (
                      <Pencil className="w-4 h-4" />
                    ) : (
                      <UserPlus className="w-4 h-4" />
                    )}
                  </div>
                  <div>
                    <h2
                      id="user-modal-title"
                      className="text-base font-bold text-slate-900"
                    >
                      {editingUser ? "Edit User Access" : "Add New User"}
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {editingUser
                        ? `Update role, status, or reset password for ${editingUser.email}.`
                        : "Create a new officer account with immediate login access."}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={closeModal}
                  aria-label="Close dialog"
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="p-6 space-y-4">
                {modalError && (
                  <div
                    role="alert"
                    className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
                  >
                    {modalError}
                  </div>
                )}

                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Full Name <span className="text-rose-600">*</span>
                    </label>
                    <input
                      required
                      maxLength={120}
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      placeholder="e.g. Rajesh Kulkarni"
                      className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#b94700]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Official Email <span className="text-rose-600">*</span>
                    </label>
                    <input
                      type="email"
                      required
                      maxLength={254}
                      value={form.email}
                      onChange={(e) => setForm({ ...form, email: e.target.value })}
                      placeholder="officer@mahait.gov.in"
                      className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#b94700]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Role <span className="text-rose-600">*</span>
                    </label>
                    <select
                      disabled={!!editingUser && !canAssign}
                      value={form.role}
                      onChange={(e) =>
                        setForm({ ...form, role: e.target.value as Role, org: "" })
                      }
                      className="w-full h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#b94700]"
                    >
                      {editingUser && !allowedRoles.includes(editingUser.role) && (
                        <option value={editingUser.role}>{t(editingUser.role)}</option>
                      )}
                      {allowedRoles.map((r) => (
                        <option key={r} value={r}>
                          {t(r)}
                        </option>
                      ))}
                    </select>
                  </div>

                  {editingUser?.hasRoleHistory && (editingUser.role !== form.role ||
                    (editingUser.departmentId ?? editingUser.cloudProviderId ?? "") !== form.org) && (
                    <p className="text-xs text-amber-800">Changing role or organisation will clear all assignments and apply the selected base role’s default permissions.</p>
                  )}
                  {(formIsDept || formIsCsp) && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Organisation <span className="text-rose-600">*</span>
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
                          value={form.org}
                          onChange={(e) => setForm({ ...form, org: e.target.value })}
                          className="w-full h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#b94700]"
                        >
                          <option value="">
                            {formIsDept ? "Select Department" : "Select CSP"}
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

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {editingUser
                        ? "New Password (optional)"
                        : "Password (14–64 characters) *"}
                    </label>
                    <input
                      type="password"
                      autoComplete="new-password"
                      required={!editingUser}
                      minLength={14}
                      maxLength={64}
                      value={form.password}
                      onChange={(e) =>
                        setForm({ ...form, password: e.target.value })
                      }
                      placeholder={
                        editingUser
                          ? "Leave blank to keep current password"
                          : "Set 14–64 character password"
                      }
                      className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#b94700]"
                    />
                  </div>
                </div>

                <label className="inline-flex items-center gap-2.5 text-sm font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.isActive}
                    onChange={(e) =>
                      setForm({ ...form, isActive: e.target.checked })
                    }
                    className="h-4 w-4 rounded border-slate-300 text-[#b94700] focus:ring-[#b94700]"
                  />
                  Active Account
                </label>

                <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={closeModal}
                    className="h-10 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-4 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-2 h-10 rounded-lg bg-[#140b07] hover:bg-[#3a2013] disabled:opacity-60 px-5 text-xs font-semibold text-white cursor-pointer"
                  >
                    {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    {editingUser ? "Save Changes" : "Create User"}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body,
        )}

      {/* Delete Confirmation Dialog */}
      {deleteTarget &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
            onClick={() => !deleting && setDeleteTarget(null)}
          >
            <div
              role="dialog"
              aria-modal="true"
              className="w-full max-w-md rounded-2xl bg-white shadow-2xl border border-slate-200 p-6 space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="space-y-1">
                <h2 className="text-base font-bold text-slate-900">
                  Delete User Account?
                </h2>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Are you sure you want to delete{" "}
                  <strong>{deleteTarget.name}</strong> ({deleteTarget.email})?
                  If this user has linked portal history, their account will be
                  safely deactivated instead.
                </p>
              </div>
              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => setDeleteTarget(null)}
                  className="h-9 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-4 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={handleConfirmDelete}
                  className="inline-flex items-center gap-1.5 h-9 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-60 px-4 text-xs font-semibold text-white cursor-pointer"
                >
                  {deleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Delete User
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
