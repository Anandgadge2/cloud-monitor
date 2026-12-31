import type { AuthUser } from "@/types/portal";

type Principal = Pick<AuthUser, "role" | "permissions">;

/** Any listed grant is sufficient. An absent permission set never implies access. */
export function can(user: Principal | null | undefined, ...keys: string[]): boolean {
  return user?.role === "MAHAIT_ADMIN" || keys.some(key => user?.permissions?.includes(key));
}

const onboarding: Record<string, string[]> = {
  departments: ["departments:read", "departments:create", "departments:approve"],
  projects: ["projects:read", "projects:manage", "projects:delete", "projects:approve"],
  csps: ["providers:read", "providers:create", "providers:manage", "providers:approve"],
  "rate-cards": ["rates:read", "rates:manage", "rates:approve"],
  verification: ["departments:approve", "projects:approve", "providers:approve"],
};
const pages: Record<string, string[]> = {
  onboarding: Object.values(onboarding).flat(),
  requisitions: ["requisitions:read", "requisitions:create", "requisitions:dept_review", "requisitions:dept_approve", "requisitions:tech_review", "quotations:submit", "quotations:approve", "workorders:issue"],
  payments: ["invoices:read", "invoices:submit", "invoices:verify", "invoices:leg1_remit", "invoices:leg2_disburse"],
  operations: ["usage:read", "usage:submit", "support:read", "support:create", "support:manage"],
  analytics: ["reports:read"],
  audit: ["audit:read", "reports:read"],
  mapping: ["mappings:read", "mappings:manage"],
  office: ["office:read"],
  users: ["users:read", "users:invite", "rbac:assign"],
  rbac: ["users:invite", "rbac:read", "rbac:manage", "rbac:assign"],
};

/** Match individual pages, never authorize a subtree just because its parent is visible. */
export function canVisit(user: Principal, href: string): boolean {
  const path = href.split(/[?#]/)[0].replace(/\/+$/, "");
  if (["/dashboard", "/dashboard/guide", "/dashboard/profile"].includes(path)) return true;
  if (/^\/dashboard\/payments\/[^/]+$/.test(path)) return can(user, ...pages.payments);
  const match = /^\/dashboard\/(onboarding\/)?([a-z-]+)$/.exec(path);
  if (!match) return false;
  const keys = (match[1] ? onboarding : pages)[match[2]];
  return Array.isArray(keys) && can(user, ...keys);
}
