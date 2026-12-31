import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api";
import { can } from "@/lib/access";
import type { AuthUser, DynamicRoleItem, Role, RoleScope } from "@/types/portal";

export type Account = Omit<AuthUser, "dynamicRoles"> & {
  isActive: boolean;
  manageable: boolean;
  hasRoleHistory: boolean;
  temporaryPasswordExpiresAt: string | null;
  dynamicRoles: { role: { id: string; name: string } }[];
};

export type DirectoryRole = DynamicRoleItem & {
  cloudProviderId: string | null;
  cloudProvider?: { id: string; name: string } | null;
};

// The directory sorts and filters locally; assignment pickers need every option too.
function useDirectory<T>(endpoint: string, field: string, enabled: boolean) {
  return useQuery({
    queryKey: ["portal", endpoint, "directory"],
    enabled,
    queryFn: async ({ signal }) => {
      const rows: T[] = [];
      for (let page = 1; ; page++) {
        const response = await apiFetch(`${endpoint}?limit=100&page=${page}`, { signal, cache: "no-store" });
        if (response.status === 401) window.location.replace("/login");
        if (!response.ok) throw new Error(`Unable to load ${field}`);
        const { success, data } = await response.json();
        if (!success || !Array.isArray(data?.[field])) throw new Error(`Missing ${field}`);
        rows.push(...data[field]);
        if (!data.pagination?.hasMore) return rows;
      }
    },
  });
}

export function useAccounts(enabled = true) {
  return useDirectory<Account>("/api/users", "users", enabled);
}

export function useDirectoryRoles(enabled = true) {
  return useDirectory<DirectoryRole>("/api/rbac/roles", "roles", enabled);
}

export function roleScope(role: Role): RoleScope {
  if (role.startsWith("DEPT_")) return "DEPARTMENT";
  if (role === "CSP_PROVIDER") return "CSP";
  if (role === "AUDITOR") return "GLOBAL_AUDIT";
  if (role === "MAHAIT_ADMIN") return "PLATFORM";
  return "MAHAIT";
}

export function eligibleRoles(roles: DirectoryRole[], actor: AuthUser, scope: RoleScope,
  departmentId?: string | null, cloudProviderId?: string | null) {
  if (scope === "PLATFORM" || (actor.role !== "MAHAIT_ADMIN" && roleScope(actor.role) !== scope)) return [];
  if (scope === "DEPARTMENT" && (!departmentId || (actor.departmentId && departmentId !== actor.departmentId))) return [];
  if (scope === "CSP" && (!cloudProviderId || (actor.cloudProviderId && cloudProviderId !== actor.cloudProviderId))) return [];
  return roles.filter(r => r.isActive && r.scope === scope &&
    r.permissions.every(key => can(actor, key)) &&
    (!r.departmentId || r.departmentId === departmentId) &&
    (!r.cloudProviderId || r.cloudProviderId === cloudProviderId) &&
    (r.isSystem || (scope !== "CSP" || !!r.cloudProviderId) && (scope !== "DEPARTMENT" || !!r.departmentId)));
}
