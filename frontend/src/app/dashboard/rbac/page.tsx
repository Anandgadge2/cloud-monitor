"use client";

import React, { useMemo, useState } from "react";
import {
  Check,
  Copy,
  KeyRound,
  MailPlus,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { useDashboardUser } from "@/components/layout/DashboardShell";
import { useResource } from "@/components/dashboard/queries";
import { RbacContentSkeleton } from "@/components/ui/Skeleton";
import { apiFetch } from "@/lib/api";
import {
  inputErrorClass,
  sanitizeRoleCode,
  validateEmail,
  validateRoleCode,
  validateText,
} from "@/lib/validation";
import { SmoothTabs, SmoothTabPanel } from "@/components/ui/SmoothTabs";
import {
  formatRecordId,
  RecordDetailsModal,
  RecordIdButton,
  ViewEyeButton,
} from "@/components/ui/RecordDetailsModal";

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
  DynamicRoleItem,
  InviteItem,
  PermissionItem,
  RoleScope,
} from "@/types/portal";

type TabKey = "roles" | "invites" | "permissions";

interface UserWithRoles {
  id: string;
  name: string;
  email: string;
  role: string;
  departmentId?: string | null;
  cloudProviderId?: string | null;
  department?: { id: string; code: string; name: string } | null;
  dynamicRoles?: Array<{
    role: { id: string; code: string; name: string; scope: RoleScope; departmentId: string | null };
  }>;
}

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
  const perms = user.permissions ?? [];
  const canManage = isPlatformAdmin || perms.includes("rbac:manage");
  const canAssign = isPlatformAdmin || perms.includes("rbac:assign");
  const canInvite = isPlatformAdmin || perms.includes("users:invite");

  const [tab, setTab] = useState<TabKey>("roles");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const permQuery = useResource<{ permissions: PermissionItem[] }>(
    "/api/rbac/permissions",
  );
  const roleQuery = useResource<{ roles: DynamicRoleItem[] }>(
    "/api/rbac/roles",
  );
  const invQuery = useResource<{ invites: InviteItem[] }>("/api/invites");
  const deptQuery = useResource<{ departments: DepartmentRecord[] }>(
    "/api/departments",
  );
  const cspQuery = useResource<{ providers: CloudProviderRecord[] }>(
    isPlatformAdmin ? "/api/providers" : null,
  );
  const userQuery = useResource<{ users: UserWithRoles[] }>(
    isPlatformAdmin || canAssign ? "/api/users" : null,
  );

  const permissions = useMemo(
    () => permQuery.data?.permissions ?? [],
    [permQuery.data],
  );
  const roles = useMemo(() => roleQuery.data?.roles ?? [], [roleQuery.data]);
  const invites = useMemo(() => invQuery.data?.invites ?? [], [invQuery.data]);
  const departments = useMemo(
    () => deptQuery.data?.departments ?? [],
    [deptQuery.data],
  );
  const providers = useMemo(
    () => cspQuery.data?.providers ?? [],
    [cspQuery.data],
  );
  const users = useMemo(() => userQuery.data?.users ?? [], [userQuery.data]);
  const loading =
    permQuery.isPending || roleQuery.isPending || invQuery.isPending;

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
    permissionKeys: string[];
    isActive: boolean;
  }>({
    code: "",
    name: "",
    description: "",
    scope: "DEPARTMENT",
    departmentId: user.departmentId ?? "",
    permissionKeys: [],
    isActive: true,
  });

  // Invite modal state
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [inviteForm, setInviteForm] = useState<{
    name: string;
    email: string;
    designation: string;
    scope: RoleScope;
    departmentId: string;
    cloudProviderId: string;
    roleIds: string[];
  }>({
    name: "",
    email: "",
    designation: "",
    scope: "DEPARTMENT",
    departmentId: user.departmentId ?? "",
    cloudProviderId: "",
    roleIds: [],
  });
  const [previewInviteUrl, setPreviewInviteUrl] = useState<string | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);

  // Assign roles modal state
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [assignUserId, setAssignUserId] = useState("");
  const [assignRoleIds, setAssignRoleIds] = useState<string[]>([]);
  const [selectedInvite, setSelectedInvite] = useState<InviteItem | null>(null);

  const [submitting, setSubmitting] = useState(false);

  const loadAll = async () => {
    setError(null);
    await Promise.all([
      permQuery.refetch(),
      roleQuery.refetch(),
      invQuery.refetch(),
      deptQuery.refetch(),
      isPlatformAdmin ? cspQuery.refetch() : Promise.resolve(),
      isPlatformAdmin || canAssign ? userQuery.refetch() : Promise.resolve(),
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

  const inviteEligibleRoles = useMemo(() => {
    return roles.filter((r) => {
      if (!r.isActive || r.scope !== inviteForm.scope) return false;
      if (inviteForm.scope === "DEPARTMENT") {
        return (
          r.departmentId === null || r.departmentId === inviteForm.departmentId
        );
      }
      return true;
    });
  }, [roles, inviteForm.scope, inviteForm.departmentId]);

  const openCreateRole = () => {
    setEditingRole(null);
    setRoleForm({
      code: "",
      name: "",
      description: "",
      scope: "DEPARTMENT",
      departmentId: user.departmentId ?? departments[0]?.id ?? "",
      permissionKeys: [],
      isActive: true,
    });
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
      permissionKeys: [...role.permissions],
      isActive: role.isActive,
    });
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
      maxLen: 500,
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

  const handleSendInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setPreviewInviteUrl(null);
    setCopiedUrl(false);
    const nameErr = validateText(inviteForm.name, {
      required: true,
      label: "Full name",
      minLen: 2,
      maxLen: 120,
    });
    const emailErr = validateEmail(inviteForm.email, true);
    const desigErr = validateText(inviteForm.designation, {
      required: false,
      label: "Designation",
      minLen: 2,
      maxLen: 150,
    });
    if (nameErr || emailErr || desigErr) {
      setError(nameErr || emailErr || desigErr);
      return;
    }
    if (inviteForm.scope === "DEPARTMENT" && !inviteForm.departmentId) {
      setError("Please select a department.");
      return;
    }
    if (inviteForm.scope === "CSP" && !inviteForm.cloudProviderId) {
      setError("Please select a cloud provider.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiJson<{
        invite: { email: string; organizationName: string };
        deliveredVia: "SMTP" | "PREVIEW";
        inviteUrl?: string;
      }>("/api/invites", {
        method: "POST",
        body: JSON.stringify({
          name: inviteForm.name,
          email: inviteForm.email,
          designation: inviteForm.designation || undefined,
          scope: inviteForm.scope,
          departmentId:
            inviteForm.scope === "DEPARTMENT"
              ? inviteForm.departmentId || null
              : null,
          cloudProviderId:
            inviteForm.scope === "CSP"
              ? inviteForm.cloudProviderId || null
              : null,
          roleIds: inviteForm.roleIds,
        }),
      });
      if (res.deliveredVia === "SMTP") {
        setNotice(
          `Invitation email sent to ${res.invite.email} for ${res.invite.organizationName}.`
        );
        setInviteModalOpen(false);
      } else {
        setPreviewInviteUrl(res.inviteUrl ?? null);
        setNotice(
          `SMTP is not configured on this server. Share the one-time setup link below securely with ${res.invite.email}.`
        );
      }
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send invite");
    } finally {
      setSubmitting(false);
    }
  };

  const handleRevokeInvite = async (id: string) => {
    setError(null);
    try {
      await apiJson(`/api/invites/${id}`, { method: "DELETE" });
      setNotice("Invitation revoked.");
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to revoke invite");
    }
  };

  const handleAssignRoles = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignUserId || assignRoleIds.length === 0) return;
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
    setRoleForm((prev) => ({
      ...prev,
      permissionKeys: prev.permissionKeys.includes(key)
        ? prev.permissionKeys.filter((k) => k !== key)
        : [...prev.permissionKeys, key],
    }));
  };

  const copyPreviewUrl = async () => {
    if (!previewInviteUrl) return;
    await navigator.clipboard.writeText(previewInviteUrl);
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 2000);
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
            Map granular permissions to system templates or department-specific
            sub-roles (Authority, Reviewer, Auditor, DDO) and invite officers via
            one-time credential links.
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
              onClick={() => {
                setAssignUserId(users[0]?.id ?? "");
                setAssignRoleIds([]);
                setAssignModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Users className="w-3.5 h-3.5" />
              Assign User Roles
            </button>
          )}
          {canInvite && (
            <button
              type="button"
              onClick={() => {
                setPreviewInviteUrl(null);
                void deptQuery.refetch();
                if (isPlatformAdmin) void cspQuery.refetch();
                const defaultDept =
                  user.departmentId ??
                  departments.find((d) => d.status === "APPROVED")?.id ??
                  departments[0]?.id ??
                  "";
                setInviteForm({
                  name: "",
                  email: "",
                  designation: "",
                  scope: "DEPARTMENT",
                  departmentId: defaultDept,
                  cloudProviderId: providers[0]?.id ?? "",
                  roleIds: [],
                });
                setInviteModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0f295c] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#17397d] cursor-pointer"
            >
              <MailPlus className="w-3.5 h-3.5" />
              Invite Officer
            </button>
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

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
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
          { key: "invites" as TabKey, label: `Invitations (${invites.length})` },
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
                  Click <strong>Bootstrap Defaults</strong> to seed the 12
                  recommended role templates and 26 canonical permissions.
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
                        {role.department ? role.department.name : "Global Template"}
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
                  {canManage && (isPlatformAdmin || !role.isSystem) && (
                    <div className="pt-2 border-t border-slate-100 flex justify-end">
                      <button
                        type="button"
                        onClick={() => openEditRole(role)}
                        className="text-xs font-semibold text-[#0f295c] hover:underline cursor-pointer"
                      >
                        Edit Permissions
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : tab === "invites" ? (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-600">
              <tr>
                <th className="px-4 py-3 text-center w-16">Sr. No.</th>
                <th className="px-4 py-3 text-left">Invite ID</th>
                <th className="px-4 py-3 text-left">Officer</th>
                <th className="px-4 py-3 text-left">Scope / Department</th>
                <th className="px-4 py-3 text-left">Assigned Sub-Roles</th>
                <th className="px-4 py-3 text-left">Status</th>
                <th className="px-4 py-3 text-left">Expires</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {invites.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-10 text-center text-slate-500"
                  >
                    No invitations sent yet.
                  </td>
                </tr>
              ) : (
                invites.map((inv, idx) => {
                  const status = inv.acceptedAt
                    ? "ACCEPTED"
                    : inv.revokedAt
                      ? "REVOKED"
                      : new Date(inv.expiresAt).getTime() <= Date.now()
                        ? "EXPIRED"
                        : "PENDING";
                  const invCode = formatRecordId("INV", inv.id, idx);
                  return (
                    <tr key={inv.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 text-center font-mono text-xs font-semibold text-slate-500 tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <RecordIdButton
                          idLabel={invCode}
                          onClick={() => setSelectedInvite(inv)}
                        />
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">
                          {inv.name}
                        </div>
                        <div className="text-xs text-slate-500">{inv.email}</div>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <div>{SCOPE_LABELS[inv.scope]}</div>
                        {inv.department && (
                          <div className="text-slate-500">
                            {inv.department.name}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1">
                          {inv.roles.map((r) => (
                            <span
                              key={r.id}
                              className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700"
                            >
                              {r.name}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs font-semibold">
                        <span
                          className={
                            status === "ACCEPTED"
                              ? "text-emerald-700"
                              : status === "PENDING"
                                ? "text-amber-700"
                                : "text-rose-700"
                          }
                        >
                          {status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {new Date(inv.expiresAt).toLocaleString()}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-2">
                          <ViewEyeButton
                            onClick={() => setSelectedInvite(inv)}
                            label={`View invite ${invCode}`}
                          />
                          {canInvite && status === "PENDING" && (
                            <button
                              type="button"
                              onClick={() => handleRevokeInvite(inv.id)}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700 hover:underline cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Revoke
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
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
                    {Object.entries(SCOPE_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
                {roleForm.scope === "DEPARTMENT" && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Department (leave empty for reusable template)
                    </label>
                    <select
                      disabled={!!editingRole || !isPlatformAdmin}
                      value={roleForm.departmentId}
                      onChange={(e) =>
                        setRoleForm({ ...roleForm, departmentId: e.target.value })
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white disabled:bg-slate-100"
                    >
                      {isPlatformAdmin && (
                        <option value="">All Departments (Template)</option>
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
                    .filter((p) => p.allowedScopes.includes(roleForm.scope))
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

      {/* Invite Officer Modal */}
      {inviteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-slate-900">
                Invite Officer &amp; Generate Credentials
              </h2>
              <button
                type="button"
                onClick={() => setInviteModalOpen(false)}
                className="p-1 rounded hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {previewInviteUrl ? (
              <div className="space-y-4">
                <p className="text-sm text-slate-700">
                  SMTP is not configured on this server. Share this secure
                  one-time 48-hour setup link directly with the officer so they
                  can set their password:
                </p>
                <div className="flex items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 p-2">
                  <input
                    readOnly
                    value={previewInviteUrl}
                    className="w-full bg-transparent text-xs font-mono text-slate-800 outline-none"
                  />
                  <button
                    type="button"
                    onClick={copyPreviewUrl}
                    className="shrink-0 inline-flex items-center gap-1 rounded bg-[#0f295c] px-2.5 py-1.5 text-xs font-semibold text-white cursor-pointer"
                  >
                    {copiedUrl ? (
                      <>
                        <Check className="w-3.5 h-3.5" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" /> Copy
                      </>
                    )}
                  </button>
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setInviteModalOpen(false)}
                    className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSendInvite} noValidate className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Full Name
                  </label>
                  <input
                    required
                    maxLength={120}
                    value={inviteForm.name}
                    aria-invalid={Boolean(
                      inviteForm.name &&
                        validateText(inviteForm.name, {
                          required: true,
                          label: "Full name",
                          minLen: 2,
                          maxLen: 120,
                        }),
                    )}
                    onChange={(e) =>
                      setInviteForm({ ...inviteForm, name: e.target.value })
                    }
                    className={inputErrorClass(
                      Boolean(
                        inviteForm.name &&
                          validateText(inviteForm.name, {
                            required: true,
                            label: "Full name",
                            minLen: 2,
                            maxLen: 120,
                          }),
                      ),
                      "w-full rounded-lg border px-3 py-2 text-sm",
                    )}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Official Email
                  </label>
                  <input
                    required
                    type="email"
                    maxLength={254}
                    value={inviteForm.email}
                    aria-invalid={Boolean(
                      inviteForm.email &&
                        validateEmail(inviteForm.email, true),
                    )}
                    onChange={(e) =>
                      setInviteForm({ ...inviteForm, email: e.target.value })
                    }
                    placeholder="officer@maharashtra.gov.in"
                    className={inputErrorClass(
                      Boolean(
                        inviteForm.email &&
                          validateEmail(inviteForm.email, true),
                      ),
                      "w-full rounded-lg border px-3 py-2 text-sm",
                    )}
                  />
                  {inviteForm.email &&
                    validateEmail(inviteForm.email, true) && (
                      <p className="mt-1 text-[11px] font-medium text-rose-600">
                        {validateEmail(inviteForm.email, true)}
                      </p>
                    )}
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Designation
                  </label>
                  <input
                    value={inviteForm.designation}
                    onChange={(e) =>
                      setInviteForm({
                        ...inviteForm,
                        designation: e.target.value,
                      })
                    }
                    placeholder="Deputy Director (IT)"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Scope
                    </label>
                    <select
                      disabled={!isPlatformAdmin}
                      value={inviteForm.scope}
                      onChange={(e) =>
                        setInviteForm({
                          ...inviteForm,
                          scope: e.target.value as RoleScope,
                          roleIds: [],
                        })
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white disabled:bg-slate-100"
                    >
                      {Object.entries(SCOPE_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </div>
                  {inviteForm.scope === "DEPARTMENT" && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Department
                      </label>
                      <select
                        required
                        disabled={!isPlatformAdmin}
                        value={inviteForm.departmentId}
                        onChange={(e) =>
                          setInviteForm({
                            ...inviteForm,
                            departmentId: e.target.value,
                            roleIds: [],
                          })
                        }
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white disabled:bg-slate-100"
                      >
                        <option value="">Select Department</option>
                        {departments.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name}
                            {d.status && d.status !== "APPROVED"
                              ? ` (${d.status.replaceAll("_", " ")})`
                              : ""}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  {inviteForm.scope === "CSP" && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Cloud Provider
                      </label>
                      <select
                        required
                        value={inviteForm.cloudProviderId}
                        onChange={(e) =>
                          setInviteForm({
                            ...inviteForm,
                            cloudProviderId: e.target.value,
                          })
                        }
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                      >
                        <option value="">Select CSP</option>
                        {providers.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
                <div>
                  <div className="text-xs font-semibold text-slate-700 mb-1.5">
                    Assign Sub-Roles (multi-select allowed)
                  </div>
                  <div className="max-h-40 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 p-2.5 space-y-1.5">
                    {inviteEligibleRoles.length === 0 ? (
                      <div className="text-xs text-slate-500">
                        No active roles available for this scope.
                      </div>
                    ) : (
                      inviteEligibleRoles.map((r) => (
                        <label
                          key={r.id}
                          className="flex items-center gap-2 text-xs cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={inviteForm.roleIds.includes(r.id)}
                            onChange={() =>
                              setInviteForm((prev) => ({
                                ...prev,
                                roleIds: prev.roleIds.includes(r.id)
                                  ? prev.roleIds.filter((id) => id !== r.id)
                                  : [...prev.roleIds, r.id],
                              }))
                            }
                          />
                          <span className="font-semibold text-slate-800">
                            {r.name}
                          </span>
                          <span className="text-slate-500 font-mono">
                            ({r.code})
                          </span>
                        </label>
                      ))
                    )}
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setInviteModalOpen(false)}
                    className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting || inviteForm.roleIds.length === 0}
                    className="rounded-lg bg-[#0f295c] px-4 py-2 text-xs font-semibold text-white hover:bg-[#17397d] disabled:opacity-50 cursor-pointer"
                  >
                    {submitting ? "Sending..." : "Send Invite Link"}
                  </button>
                </div>
              </form>
            )}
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
                  {users
                    .filter((u) => u.id !== user.id)
                    .map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name} ({u.email}) — {u.role}
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <div className="text-xs font-semibold text-slate-700 mb-1.5">
                  Roles (select one or more)
                </div>
                <div className="max-h-56 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 p-2.5 space-y-1.5">
                  {roles
                    .filter((r) => r.isActive)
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
                  disabled={submitting || assignRoleIds.length === 0}
                  className="rounded-lg bg-[#0f295c] px-4 py-2 text-xs font-semibold text-white hover:bg-[#17397d] disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? "Assigning..." : "Save Role Assignments"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <RecordDetailsModal
        open={!!selectedInvite}
        onClose={() => setSelectedInvite(null)}
        icon={MailPlus}
        title={selectedInvite?.name ?? "Invitation Details"}
        subtitle={
          selectedInvite
            ? `Invite ID: ${formatRecordId("INV", selectedInvite.id)} · ${selectedInvite.email}`
            : undefined
        }
        sections={
          selectedInvite
            ? [
                {
                  title: "Invitation Summary",
                  icon: MailPlus,
                  fields: [
                    { label: "Invite ID", value: formatRecordId("INV", selectedInvite.id), mono: true },
                    { label: "Full Name", value: selectedInvite.name },
                    { label: "Email", value: selectedInvite.email },
                    { label: "Scope", value: SCOPE_LABELS[selectedInvite.scope] },
                    {
                      label: "Department",
                      value: selectedInvite.department?.name || "Platform / Global",
                    },
                    {
                      label: "Status",
                      value: selectedInvite.acceptedAt
                        ? "ACCEPTED"
                        : selectedInvite.revokedAt
                          ? "REVOKED"
                          : new Date(selectedInvite.expiresAt).getTime() <=
                              Date.now()
                            ? "EXPIRED"
                            : "PENDING",
                    },
                    {
                      label: "Assigned Sub-Roles",
                      value:
                        selectedInvite.roles.map((r) => r.name).join(", ") || "—",
                      fullWidth: true,
                    },
                    {
                      label: "Expires At",
                      value: new Date(selectedInvite.expiresAt).toLocaleString(),
                    },
                    {
                      label: "Created At",
                      value: new Date(selectedInvite.createdAt).toLocaleString(),
                    },
                  ],
                },
              ]
            : []
        }
      />
    </div>
  );
}
