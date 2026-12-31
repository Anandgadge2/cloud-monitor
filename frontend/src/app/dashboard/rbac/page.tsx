"use client";

import Link from "next/link";
import { useAccounts, useDirectoryRoles, eligibleRoles, roleScope, type DirectoryRole as DynamicRoleItem } from "../users/directory";
import React, { useMemo, useState } from "react";
import {
  KeyRound,
  MailPlus,
  Plus,
  RefreshCw,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import { useDashboardUser } from "@/components/layout/DashboardShell";
import { useResource } from "@/components/dashboard/queries";
import { RbacContentSkeleton } from "@/components/ui/Skeleton";
import { can } from "@/lib/access";
import { apiFetch } from "@/lib/api";
import {
  inputErrorClass,
  sanitizeRoleCode,
  validateRoleCode,
  validateText,
} from "@/lib/validation";
import { SmoothTabs, SmoothTabPanel } from "@/components/ui/SmoothTabs";

async function apiJson<T>(input: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const res = await apiFetch(input, { ...init, headers });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.success) {
    throw new Error(json.error || `Request failed (${res.status})`);
  }
  return json.data as T;
}
import type {
  CloudProviderRecord,
  DepartmentRecord,
  PermissionItem,
  RoleScope,
} from "@/types/portal";

type TabKey = "roles" | "permissions";

const SCOPE_LABELS: Record<RoleScope, string> = {
  PLATFORM: "Platform Admin",
  MAHAIT: "MahaIT Staff",
  DEPARTMENT: "Department",
  CSP: "Cloud Provider (CSP)",
  GLOBAL_AUDIT: "External Audit",
};

const SCOPE_BADGE: Record<RoleScope, string> = {
  PLATFORM: "bg-slate-900 text-white",
  MAHAIT: "bg-indigo-50 text-indigo-800 border border-indigo-200",
  DEPARTMENT: "bg-emerald-50 text-emerald-800 border border-emerald-200",
  CSP: "bg-amber-50 text-amber-800 border border-amber-200",
  GLOBAL_AUDIT: "bg-sky-50 text-sky-800 border border-sky-200",
};

export default function RbacPage() {
  const { user } = useDashboardUser();
  const isPlatformAdmin = user.role === "MAHAIT_ADMIN";
  const canManage = can(user, "rbac:manage");
  const canAssign = can(user, "rbac:assign");
  const canInvite = can(user, "users:invite");
  const initialScope = isPlatformAdmin ? "DEPARTMENT" : roleScope(user.role);

  const [tab, setTab] = useState<TabKey>("roles");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const permQuery = useResource<{ permissions: PermissionItem[] }>(
    "/api/rbac/permissions",
  );
  const roleQuery = useDirectoryRoles();
  const deptQuery = useResource<{ departments: DepartmentRecord[] }>(
    isPlatformAdmin ? "/api/departments" : null,
  );
  const cspQuery = useResource<{ providers: CloudProviderRecord[] }>(
    isPlatformAdmin ? "/api/providers" : null,
  );
  const userQuery = useAccounts(canAssign);

  const permissions = useMemo(
    () => permQuery.data?.permissions ?? [],
    [permQuery.data],
  );
  const roles = useMemo(() => roleQuery.data ?? [], [roleQuery.data]);
  const departments = deptQuery.data?.departments ?? (user.department ? [user.department] : []);
  const providers = cspQuery.data?.providers ?? (user.cloudProvider ? [user.cloudProvider] : []);
  const users = userQuery.data ?? [];
  const loading = permQuery.isPending || roleQuery.isPending;

  const [scopeFilter, setScopeFilter] = useState<string>("ALL");
  const [deptFilter, setDeptFilter] = useState<string>("ALL");

  // Create/edit role modal state
  const [roleModalOpen, setRoleModalOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<DynamicRoleItem | null>(null);
  const [roleForm, setRoleForm] = useState<{
    code: string;
    name: string;
    description: string;
    scope: RoleScope;
    departmentId: string;
    cloudProviderId: string;
    permissionKeys: string[];
    isActive: boolean;
  }>({
    code: "",
    name: "",
    description: "",
    scope: initialScope,
    departmentId: user.departmentId ?? "",
    cloudProviderId: user.cloudProviderId ?? "",
    permissionKeys: [],
    isActive: true,
  });

  // Assign roles modal state
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [assignUserId, setAssignUserId] = useState("");
  const [assignRoleIds, setAssignRoleIds] = useState<string[]>([]);

  const [submitting, setSubmitting] = useState(false);

  const loadAll = async () => {
    setError(null);
    await Promise.all([
      permQuery.refetch(),
      roleQuery.refetch(),
      isPlatformAdmin ? deptQuery.refetch() : Promise.resolve(),
      isPlatformAdmin ? cspQuery.refetch() : Promise.resolve(),
      canAssign ? userQuery.refetch() : Promise.resolve(),
    ]);
  };

  const groupedPermissions = useMemo(() => {
    const groups = new Map<string, PermissionItem[]>();
    for (const p of permissions) {
      const list = groups.get(p.module) ?? [];
      list.push(p);
      groups.set(p.module, list);
    }
    return [...groups.entries()];
  }, [permissions]);

  const filteredRoles = useMemo(() => {
    return roles.filter((r) => {
      if (scopeFilter !== "ALL" && r.scope !== scopeFilter) return false;
      if (deptFilter === "GLOBAL" && r.departmentId !== null) return false;
      if (
        deptFilter !== "ALL" &&
        deptFilter !== "GLOBAL" &&
        r.departmentId !== deptFilter
      )
        return false;
      return true;
    });
  }, [roles, scopeFilter, deptFilter]);

  const targetUser = users.find(u => u.id === assignUserId);
  const assignmentRoles = targetUser ? eligibleRoles(
    roles, user, roleScope(targetUser.role),
    targetUser.departmentId, targetUser.cloudProviderId,
  ) : [];
  const revoking = !assignRoleIds.length && !!targetUser?.dynamicRoles?.length;

  const openCreateRole = () => {
    setEditingRole(null);
    setRoleForm({
      code: "",
      name: "",
      description: "",
      scope: initialScope,
      departmentId: user.departmentId ?? "",
      cloudProviderId: user.cloudProviderId ?? "",
      permissionKeys: [],
      isActive: true,
    });
    setError(null);
    setRoleModalOpen(true);
  };

  const openCloneRole = (role: DynamicRoleItem) => {
    setEditingRole(null);
    setRoleForm({
      code: `${role.code}_COPY`.slice(0, 60),
      name: `${role.name} Copy`.slice(0, 120),
      description: role.description ?? `Cloned from ${role.name}`,
      scope: role.scope,
      departmentId: isPlatformAdmin ? (role.departmentId ?? "") : (user.departmentId ?? ""),
      cloudProviderId: isPlatformAdmin ? (role.cloudProviderId ?? "") : (user.cloudProviderId ?? ""),
      permissionKeys: role.permissions.filter((k) => can(user, k)),
      isActive: true,
    });
    setError(null);
    setRoleModalOpen(true);
  };

  const openEditRole = (role: DynamicRoleItem) => {
    setEditingRole(role);
    setRoleForm({
      code: role.code,
      name: role.name,
      description: role.description ?? "",
      scope: role.scope,
      departmentId: role.departmentId ?? "",
      cloudProviderId: role.cloudProviderId ?? "",
      permissionKeys: [...role.permissions],
      isActive: role.isActive,
    });
    setError(null);
    setRoleModalOpen(true);
  };

  const handleSaveRole = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const codeErr = editingRole ? null : validateRoleCode(roleForm.code, true);
    const nameErr = validateText(roleForm.name, {
      required: true,
      label: "Display name",
      minLen: 2,
      maxLen: 120,
    });
    const descErr = validateText(roleForm.description, {
      required: false,
      label: "Description",
      minLen: 2,
      maxLen: 400,
    });
    if (codeErr || nameErr || descErr) {
      setError(codeErr || nameErr || descErr);
      return;
    }
    setSubmitting(true);
    try {
      if (editingRole) {
        await apiJson(`/api/rbac/roles/${editingRole.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            name: roleForm.name,
            description: roleForm.description || null,
            isActive: roleForm.isActive,
            permissionKeys: roleForm.permissionKeys,
          }),
        });
        setNotice(`Updated role "${roleForm.name}". Affected sessions were refreshed.`);
      } else {
        await apiJson("/api/rbac/roles", {
          method: "POST",
          body: JSON.stringify({
            code: roleForm.code.trim().toUpperCase(),
            name: roleForm.name,
            description: roleForm.description || undefined,
            scope: roleForm.scope,
            cloudProviderId: roleForm.scope === "CSP" ? roleForm.cloudProviderId : null,
            departmentId:
              roleForm.scope === "DEPARTMENT"
                ? roleForm.departmentId || null
                : null,
            permissionKeys: roleForm.permissionKeys,
          }),
        });
        setNotice(`Created dynamic role "${roleForm.name}".`);
      }
      setRoleModalOpen(false);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save role");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSeedDefaults = async () => {
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiJson<{ permissionsCount: number; rolesCount: number }>(
        "/api/rbac/seed",
        { method: "POST" }
      );
      setNotice(
        `Seeded ${res.permissionsCount} canonical permissions and ${res.rolesCount} default role templates.`
      );
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to seed defaults");
    } finally {
      setSubmitting(false);
    }
  };

  const handleAssignRoles = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetUser?.manageable || (!assignRoleIds.length && !revoking)) return;
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      await apiJson(`/api/rbac/users/${assignUserId}/roles`, {
        method: "POST",
        body: JSON.stringify({ roleIds: assignRoleIds }),
      });
      setNotice("Assigned dynamic roles successfully. User session refreshed.");
      setAssignModalOpen(false);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to assign roles");
    } finally {
      setSubmitting(false);
    }
  };

  const toggleRolePermission = (key: string) => {
    setRoleForm((prev) => {
      const selected = new Set(prev.permissionKeys);
      if (selected.has(key)) {
        selected.delete(key);
        if (key === "office:read") {
          for (const k of selected) if (k.startsWith("office:")) selected.delete(k);
        }
      } else {
        selected.add(key);
        if (key.startsWith("office:")) selected.add("office:read");
      }
      return { ...prev, permissionKeys: [...selected] };
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <ShieldCheck className="w-6 h-6 text-[#0f295c]" />
            Dynamic Roles &amp; Access Control (RBAC)
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Review role permissions and manage access within your organisation.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {isPlatformAdmin && (
            <button
              type="button"
              onClick={handleSeedDefaults}
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Bootstrap Defaults
            </button>
          )}
          {canAssign && (
            <button
              type="button"
              disabled={userQuery.isPending || userQuery.isError}
              onClick={() => {
                setAssignUserId("");
                setAssignRoleIds([]);
                setError(null);
                setAssignModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Users className="w-3.5 h-3.5" />
              Assign User Roles
            </button>
          )}
          {canInvite && (
            <Link
              href="/dashboard/users?invite=1"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0f295c] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#17397d] cursor-pointer"
            >
              <MailPlus className="w-3.5 h-3.5" />
              Invite Officer
            </Link>
          )}
          {canManage && (
            <button
              type="button"
              onClick={openCreateRole}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#c2410c] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#9a3412] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              New Sub-Role
            </button>
          )}
        </div>
      </div>

      {(error || roleQuery.isError || permQuery.isError || userQuery.isError) && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error ?? "Unable to load access settings. Please refresh and try again."}
        </div>
      )}
      {notice && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {notice}
        </div>
      )}

      {/* Tabs */}
      <SmoothTabs
        layoutId="rbacActiveTab"
        variant="underline"
        activeKey={tab}
        onChange={setTab}
        tabs={[
          { key: "roles" as TabKey, label: `Roles & Sub-Roles (${roles.length})` },
          {
            key: "permissions" as TabKey,
            label: `Permission Catalog (${permissions.length})`,
          },
        ]}
      />

      {loading ? (
        <RbacContentSkeleton />
      ) : (
        <SmoothTabPanel panelKey={tab}>
          {tab === "roles" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-3">
            <select
              value={scopeFilter}
              onChange={(e) => setScopeFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700"
            >
              <option value="ALL">All Scopes</option>
              {Object.entries(SCOPE_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
            {isPlatformAdmin && (
              <select
                value={deptFilter}
                onChange={(e) => setDeptFilter(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700"
              >
                <option value="ALL">All Departments &amp; Global Templates</option>
                <option value="GLOBAL">Global Templates Only</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.code})
                  </option>
                ))}
              </select>
            )}
          </div>

          {filteredRoles.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
              No dynamic roles found yet.
              {isPlatformAdmin && (
                <span>
                  {" "}
                  Click <strong>Bootstrap Defaults</strong> to seed the recommended role templates and permissions.
                </span>
              )}
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {filteredRoles.map((role) => (
                <div
                  key={role.id}
                  className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span
                          className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ${SCOPE_BADGE[role.scope]}`}
                        >
                          {SCOPE_LABELS[role.scope]}
                        </span>
                        {!role.isActive && <span className="ml-2 text-xs text-rose-700">Inactive</span>}
                        <h3 className="text-base font-bold text-slate-900 mt-1.5">
                          {role.name}
                        </h3>
                        <p className="text-xs font-mono text-slate-500">
                          {role.code}
                        </p>
                      </div>
                      {role.isSystem ? (
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                          Template
                        </span>
                      ) : (
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">
                          Custom
                        </span>
                      )}
                    </div>
                    {role.description && (
                      <p className="text-xs text-slate-600 mt-2">
                        {role.description}
                      </p>
                    )}
                    <div className="text-xs text-slate-500 mt-2">
                      Scope:{" "}
                      <strong className="text-slate-700">
                        {role.department?.name ?? role.cloudProvider?.name ?? "Global Template"}
                      </strong>{" "}
                      • Users:{" "}
                      <strong className="text-slate-700">
                        {role.activeUsersCount ?? 0}
                      </strong>
                    </div>
                    <div className="flex flex-wrap gap-1 mt-3">
                      {role.permissions.slice(0, 6).map((p) => (
                        <span
                          key={p}
                          className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-mono text-slate-700"
                        >
                          {p}
                        </span>
                      ))}
                      {role.permissions.length > 6 && (
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                          +{role.permissions.length - 6} more
                        </span>
                      )}
                    </div>
                  </div>
                  {canManage && role.scope !== "PLATFORM" && role.scope !== "GLOBAL_AUDIT" && (
                    <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-3">
                      {role.permissions.every(key => can(user, key)) && (
                        <button
                          type="button"
                          onClick={() => openCloneRole(role)}
                          className="text-xs font-semibold text-slate-600 hover:text-[#b94700] hover:underline cursor-pointer"
                        >
                          Clone Role
                        </button>
                      )}
                      {!role.isSystem &&
                        !user.dynamicRoles?.some(r => r.id === role.id) &&
                        role.permissions.every(key => can(user, key)) && (
                        <button
                          type="button"
                          onClick={() => openEditRole(role)}
                          className="text-xs font-semibold text-[#0f295c] hover:underline cursor-pointer"
                        >
                          Edit Permissions
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {groupedPermissions.map(([moduleName, items]) => (
            <div
              key={moduleName}
              className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <h3 className="text-sm font-bold uppercase tracking-wider text-slate-800 mb-3 flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[#0f295c]" />
                {moduleName}
              </h3>
              <ul className="space-y-2.5">
                {items.map((p) => (
                  <li
                    key={p.key}
                    className="border-b border-slate-100 pb-2 last:border-b-0 last:pb-0"
                  >
                    <div className="font-mono text-xs font-semibold text-slate-900">
                      {p.key}
                    </div>
                    <div className="text-xs text-slate-600">{p.description}</div>
                    <div className="flex flex-wrap gap-1 mt-1">
                      {p.allowedScopes.map((s) => (
                        <span
                          key={s}
                          className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600"
                        >
                          {s}
                        </span>
                      ))}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
          )}
        </SmoothTabPanel>
      )}

      {/* Create / Edit Role Modal */}
      {roleModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-slate-900">
                {editingRole
                  ? `Edit Role: ${editingRole.name}`
                  : "Create Dynamic Role / Sub-Role"}
              </h2>
              <button
                type="button"
                onClick={() => setRoleModalOpen(false)}
                className="p-1 rounded hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveRole} noValidate className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                {!editingRole && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Role Code (UPPER_SNAKE_CASE)
                    </label>
                    <input
                      required
                      maxLength={50}
                      value={roleForm.code}
                      aria-invalid={Boolean(
                        roleForm.code && validateRoleCode(roleForm.code, true),
                      )}
                      onChange={(e) =>
                        setRoleForm({
                          ...roleForm,
                          code: sanitizeRoleCode(e.target.value),
                        })
                      }
                      placeholder="AGRI_DEPT_AUDITOR"
                      className={inputErrorClass(
                        Boolean(
                          roleForm.code &&
                            validateRoleCode(roleForm.code, true),
                        ),
                        "w-full rounded-lg border px-3 py-2 text-sm font-mono uppercase",
                      )}
                    />
                    {roleForm.code && validateRoleCode(roleForm.code, true) && (
                      <p className="mt-1 text-[11px] font-medium text-rose-600">
                        {validateRoleCode(roleForm.code, true)}
                      </p>
                    )}
                  </div>
                )}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Display Name
                  </label>
                  <input
                    required
                    value={roleForm.name}
                    onChange={(e) =>
                      setRoleForm({ ...roleForm, name: e.target.value })
                    }
                    placeholder="Agriculture Dept Auditor"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Scope
                  </label>
                  <select
                    disabled={!!editingRole || !isPlatformAdmin}
                    value={roleForm.scope}
                    onChange={(e) =>
                      setRoleForm({
                        ...roleForm,
                        scope: e.target.value as RoleScope,
                        permissionKeys: [],
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white disabled:bg-slate-100"
                  >
                    {Object.entries(SCOPE_LABELS).filter(([k]) => k !== "PLATFORM" && k !== "GLOBAL_AUDIT").map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
                {roleForm.scope === "CSP" && (
                  <label className="block text-xs font-semibold text-slate-700">
                    Cloud Provider
                    <select required disabled={!!editingRole || !isPlatformAdmin}
                      value={roleForm.cloudProviderId}
                      onChange={e => setRoleForm({ ...roleForm, cloudProviderId: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white">
                      <option value="">Select CSP</option>
                      {providers.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>
                  </label>
                )}
                {roleForm.scope === "DEPARTMENT" && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Department
                    </label>
                    <select
                      disabled={!!editingRole || !isPlatformAdmin}
                      required
                    value={roleForm.departmentId}
                      onChange={(e) =>
                        setRoleForm({ ...roleForm, departmentId: e.target.value })
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white disabled:bg-slate-100"
                    >
                      {isPlatformAdmin && (
                        <option value="">Select Department</option>
                      )}
                      {departments.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name} ({d.code})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Description
                </label>
                <input
                  value={roleForm.description}
                  onChange={(e) =>
                    setRoleForm({ ...roleForm, description: e.target.value })
                  }
                  placeholder="Responsibilities for this dynamic sub-role"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <div className="text-xs font-semibold text-slate-700 mb-2">
                  Mapped Permissions (filtered to {roleForm.scope} scope)
                </div>
                <div className="grid gap-3 sm:grid-cols-2 max-h-64 overflow-y-auto rounded-lg border border-slate-200 p-3 bg-slate-50">
                  {permissions
                    .filter((p) => p.allowedScopes.includes(roleForm.scope) && can(user, p.key))
                    .map((p) => {
                      const checked = roleForm.permissionKeys.includes(p.key);
                      return (
                        <label
                          key={p.key}
                          className="flex items-start gap-2 text-xs cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleRolePermission(p.key)}
                            className="mt-0.5"
                          />
                          <span>
                            <span className="font-mono font-semibold text-slate-900 block">
                              {p.key}
                            </span>
                            <span className="text-slate-600">
                              {p.description}
                            </span>
                          </span>
                        </label>
                      );
                    })}
                </div>
              </div>

              {editingRole && (
                <label className="flex gap-2 items-center text-sm text-slate-700">
                  <input type="checkbox" checked={roleForm.isActive}
                    onChange={e => setRoleForm({ ...roleForm, isActive: e.target.checked })} />
                  Active (uncheck to suspend this role for all assigned users)
                </label>
              )}
              {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRoleModalOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting || roleForm.permissionKeys.length === 0}
                  className="rounded-lg bg-[#0f295c] px-4 py-2 text-xs font-semibold text-white hover:bg-[#17397d] disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? "Saving..." : "Save Role"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Assign Multiple Sub-Roles to Existing User Modal */}
      {assignModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-slate-900">
                Assign Dynamic Sub-Roles to User
              </h2>
              <button
                type="button"
                onClick={() => setAssignModalOpen(false)}
                className="p-1 rounded hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleAssignRoles} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  User
                </label>
                <select
                  required
                  value={assignUserId}
                  onChange={(e) => {
                    const uid = e.target.value;
                    setAssignUserId(uid);
                    const target = users.find((u) => u.id === uid);
                    setAssignRoleIds(
                      target?.dynamicRoles?.map((d) => d.role.id) ?? []
                    );
                  }}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="">Select a user</option>
                  {users
                    .filter((u) => u.manageable)
                    .map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name} ({u.email}) — {u.role}
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <div className="text-xs font-semibold text-slate-700 mb-1.5">
                  {revoking ? "Saving will revoke all dynamic permissions." : "Roles for this user’s organisation"}
                </div>
                <div className="max-h-56 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 p-2.5 space-y-1.5">
                  {targetUser && !assignmentRoles.length && <p className="p-2 text-xs text-slate-600">No compatible roles available.</p>}
                  {assignmentRoles
                    .map((r) => (
                      <label
                        key={r.id}
                        className="flex items-center gap-2 text-xs cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={assignRoleIds.includes(r.id)}
                          onChange={() =>
                            setAssignRoleIds((prev) =>
                              prev.includes(r.id)
                                ? prev.filter((id) => id !== r.id)
                                : [...prev, r.id]
                            )
                          }
                        />
                        <span className="font-semibold text-slate-800">
                          {r.name}
                        </span>
                        <span className="text-slate-500">
                          ({SCOPE_LABELS[r.scope]}
                          {r.department ? ` • ${r.department.name}` : ""})
                        </span>
                      </label>
                    ))}
                </div>
              </div>
              {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAssignModalOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting || (!assignRoleIds.length && !revoking)}
                  className="rounded-lg bg-[#0f295c] px-4 py-2 text-xs font-semibold text-white hover:bg-[#17397d] disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? "Assigning..." : revoking ? "Revoke all permissions" : "Save Role Assignments"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
