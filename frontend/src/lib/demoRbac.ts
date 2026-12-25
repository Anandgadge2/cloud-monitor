import type {
  DynamicRoleItem,
  InviteItem,
  PermissionItem,
  Role,
  RoleScope,
} from "@/types/portal";

export interface PrimaryDemoOption {
  role: Role;
  scope: RoleScope;
  email: string;
  label: string;
  labelMr: string;
}

/**
 * The 5 Primary Anchor Roles shown in the Login dropdown.
 * Dynamic sub-roles (e.g., Agriculture Dept Authority, Reviewer, Auditor, DDO)
 * are managed inside /dashboard/rbac after signing in.
 */
export const PRIMARY_DEMO_ROLES: PrimaryDemoOption[] = [
  {
    role: "MAHAIT_ADMIN",
    scope: "PLATFORM",
    email: "admin@mahait.gov.in",
    label: "Platform Admin (MahaIT Super Admin)",
    labelMr: "प्लॅटफॉर्म प्रशासक (महाआयटी सुपर अॅडमिन)",
  },
  {
    role: "MAHAIT_REVIEWER",
    scope: "MAHAIT",
    email: "reviewer@mahait.gov.in",
    label: "MahaIT Staff (Reviewer / Finance)",
    labelMr: "महाआयटी अधिकारी (समीक्षक / वित्त)",
  },
  {
    role: "DEPT_NODAL_OFFICER",
    scope: "DEPARTMENT",
    email: "nodal@mahait.gov.in",
    label: "Department User (Agriculture Dept)",
    labelMr: "विभाग वापरकर्ता (कृषी विभाग)",
  },
  {
    role: "CSP_PROVIDER",
    scope: "CSP",
    email: "csp@cloudpartner.in",
    label: "Cloud Service Provider (CSP)",
    labelMr: "क्लाउड सेवा प्रदाता (CSP)",
  },
  {
    role: "AUDITOR",
    scope: "GLOBAL_AUDIT",
    email: "auditor@mahait.gov.in",
    label: "External Auditor (CAG / Read-Only)",
    labelMr: "बाह्य लेखापरीक्षक (CAG / केवळ वाचन)",
  },
];

export const DEMO_PERMISSIONS: PermissionItem[] = [
  { key: "departments:read", module: "departments", description: "View departments and project registers within allowed scope", allowedScopes: ["PLATFORM", "MAHAIT", "DEPARTMENT", "GLOBAL_AUDIT"] },
  { key: "departments:create", module: "departments", description: "Register departments and projects", allowedScopes: ["PLATFORM", "DEPARTMENT"] },
  { key: "departments:approve", module: "departments", description: "Approve or reject department and project onboarding", allowedScopes: ["PLATFORM", "MAHAIT"] },
  { key: "providers:read", module: "providers", description: "View CSP profiles, KYC metadata, and rate cards", allowedScopes: ["PLATFORM", "MAHAIT", "DEPARTMENT", "CSP", "GLOBAL_AUDIT"] },
  { key: "providers:manage", module: "providers", description: "Submit CSP onboarding KYC, rate cards, and compliance docs", allowedScopes: ["PLATFORM", "CSP"] },
  { key: "providers:approve", module: "providers", description: "Verify and approve CSP onboarding and rate-card SKUs", allowedScopes: ["PLATFORM", "MAHAIT"] },
  { key: "requisitions:read", module: "requisitions", description: "View cloud requisitions and issued work orders", allowedScopes: ["PLATFORM", "MAHAIT", "DEPARTMENT", "CSP", "GLOBAL_AUDIT"] },
  { key: "requisitions:create", module: "requisitions", description: "Draft and submit department cloud requisitions", allowedScopes: ["PLATFORM", "DEPARTMENT"] },
  { key: "requisitions:dept_review", module: "requisitions", description: "Conduct internal department technical or budget review", allowedScopes: ["PLATFORM", "DEPARTMENT"] },
  { key: "requisitions:dept_approve", module: "requisitions", description: "Grant departmental administrative & financial sanction", allowedScopes: ["PLATFORM", "DEPARTMENT"] },
  { key: "requisitions:tech_review", module: "requisitions", description: "Perform MahaIT technical scrutiny and BoQ verification", allowedScopes: ["PLATFORM", "MAHAIT"] },
  { key: "workorders:issue", module: "requisitions", description: "Sanction and issue official Work Order PDFs", allowedScopes: ["PLATFORM", "MAHAIT"] },
  { key: "usage:submit", module: "invoices", description: "Upload monthly usage sheets against active Work Orders", allowedScopes: ["PLATFORM", "CSP"] },
  { key: "invoices:read", module: "invoices", description: "View invoices, TDS breakups, and payment ledger status", allowedScopes: ["PLATFORM", "MAHAIT", "DEPARTMENT", "CSP", "GLOBAL_AUDIT"] },
  { key: "invoices:submit", module: "invoices", description: "Submit GST tax invoices against approved usage", allowedScopes: ["PLATFORM", "CSP"] },
  { key: "invoices:verify", module: "invoices", description: "Confirm service delivery and verify invoice against rate cards", allowedScopes: ["PLATFORM", "MAHAIT", "DEPARTMENT"] },
  { key: "invoices:leg1_remit", module: "invoices", description: "Record Leg 1 Department-to-MahaIT/Treasury payment advice & UTR", allowedScopes: ["PLATFORM", "MAHAIT", "DEPARTMENT"] },
  { key: "invoices:leg2_disburse", module: "invoices", description: "Disburse Leg 2 net payable amount to CSP with TDS deductions", allowedScopes: ["PLATFORM", "MAHAIT"] },
  { key: "office:read", module: "office", description: "View officer directory, workloads, and project assignments", allowedScopes: ["PLATFORM", "MAHAIT", "DEPARTMENT", "GLOBAL_AUDIT"] },
  { key: "office:reassign", module: "office", description: "Transfer pending work and rebalance workloads across officers", allowedScopes: ["PLATFORM", "MAHAIT", "DEPARTMENT"] },
  { key: "reports:read", module: "audit", description: "View aging dashboards and filtered operational reports", allowedScopes: ["PLATFORM", "MAHAIT", "DEPARTMENT", "CSP", "GLOBAL_AUDIT"] },
  { key: "audit:read", module: "audit", description: "Read immutable audit logs within allowed scope", allowedScopes: ["PLATFORM", "MAHAIT", "DEPARTMENT", "GLOBAL_AUDIT"] },
  { key: "rbac:read", module: "rbac", description: "View roles, sub-roles, permissions, and pending invites", allowedScopes: ["PLATFORM", "DEPARTMENT", "GLOBAL_AUDIT"] },
  { key: "rbac:manage", module: "rbac", description: "Create and edit dynamic roles and permission mappings within scope", allowedScopes: ["PLATFORM", "DEPARTMENT"] },
  { key: "rbac:assign", module: "rbac", description: "Assign or revoke dynamic sub-roles on users within scope", allowedScopes: ["PLATFORM", "DEPARTMENT"] },
  { key: "users:invite", module: "rbac", description: "Generate credential onboarding invite links and send email invitations", allowedScopes: ["PLATFORM", "DEPARTMENT"] },
];

const DEMO_DEPT = { id: "demo-dept", code: "AGRI", name: "Agriculture Department" };

export function createDemoRbacStore() {
  const now = new Date().toISOString();
  const in48h = new Date(Date.now() + 48 * 3600 * 1000).toISOString();

  const roles: DynamicRoleItem[] = [
    {
      id: "role-platform-admin",
      code: "PLATFORM_ADMIN",
      name: "MahaIT Super Admin",
      description: "Full platform governance, dynamic RBAC, and tenant administration",
      scope: "PLATFORM",
      departmentId: null,
      department: null,
      isSystem: true,
      isActive: true,
      activeUsersCount: 1,
      permissions: DEMO_PERMISSIONS.map((p) => p.key),
      createdAt: now,
    },
    {
      id: "role-mahait-reviewer",
      code: "MAHAIT_REVIEWER",
      name: "MahaIT Technical Reviewer",
      description: "Scrutinizes requisitions, CSP KYC, rate cards, and invoice compliance",
      scope: "MAHAIT",
      departmentId: null,
      department: null,
      isSystem: true,
      isActive: true,
      activeUsersCount: 2,
      permissions: ["departments:read", "providers:read", "providers:approve", "requisitions:read", "requisitions:tech_review", "invoices:read", "invoices:verify", "office:read", "reports:read"],
      createdAt: now,
    },
    {
      id: "role-mahait-finance",
      code: "MAHAIT_FINANCE",
      name: "MahaIT Finance Officer",
      description: "Issues Work Orders, verifies Leg 1 receipts, and disburses Leg 2 with TDS",
      scope: "MAHAIT",
      departmentId: null,
      department: null,
      isSystem: true,
      isActive: true,
      activeUsersCount: 1,
      permissions: ["departments:read", "providers:read", "requisitions:read", "workorders:issue", "invoices:read", "invoices:verify", "invoices:leg1_remit", "invoices:leg2_disburse", "office:read", "reports:read"],
      createdAt: now,
    },
    {
      id: "role-csp-manager",
      code: "CSP_MANAGER",
      name: "CSP Billing & Catalogue Manager",
      description: "Manages CSP KYC, rate cards, monthly usage uploads, and GST invoices",
      scope: "CSP",
      departmentId: null,
      department: null,
      isSystem: true,
      isActive: true,
      activeUsersCount: 1,
      permissions: ["providers:read", "providers:manage", "requisitions:read", "usage:submit", "invoices:read", "invoices:submit", "reports:read"],
      createdAt: now,
    },
    {
      id: "role-external-auditor",
      code: "EXTERNAL_AUDITOR",
      name: "Statutory / CAG Auditor",
      description: "Cross-department read-only access to ledgers, reports, and audit trail",
      scope: "GLOBAL_AUDIT",
      departmentId: null,
      department: null,
      isSystem: true,
      isActive: true,
      activeUsersCount: 1,
      permissions: ["departments:read", "providers:read", "requisitions:read", "invoices:read", "office:read", "reports:read", "audit:read", "rbac:read"],
      createdAt: now,
    },
    {
      id: "role-agri-admin",
      code: "AGRI_DEPT_ADMIN",
      name: "Agriculture Dept Admin",
      description: "Manages Agriculture Department sub-roles and invites department officers",
      scope: "DEPARTMENT",
      departmentId: DEMO_DEPT.id,
      department: DEMO_DEPT,
      isSystem: false,
      isActive: true,
      activeUsersCount: 1,
      permissions: ["departments:read", "departments:create", "providers:read", "requisitions:read", "invoices:read", "office:read", "office:reassign", "reports:read", "audit:read", "rbac:read", "rbac:manage", "rbac:assign", "users:invite"],
      createdAt: now,
    },
    {
      id: "role-agri-authority",
      code: "AGRI_AUTHORITY",
      name: "Agriculture Dept Approving Authority",
      description: "Grants administrative & budget sanction for Agriculture Dept requisitions",
      scope: "DEPARTMENT",
      departmentId: DEMO_DEPT.id,
      department: DEMO_DEPT,
      isSystem: false,
      isActive: true,
      activeUsersCount: 1,
      permissions: ["departments:read", "providers:read", "requisitions:read", "requisitions:dept_approve", "invoices:read", "invoices:verify", "invoices:leg1_remit", "office:read", "reports:read"],
      createdAt: now,
    },
    {
      id: "role-agri-reviewer",
      code: "AGRI_REVIEWER",
      name: "Agriculture Dept Reviewer",
      description: "Internal technical and budget scrutiny inside Agriculture Department",
      scope: "DEPARTMENT",
      departmentId: DEMO_DEPT.id,
      department: DEMO_DEPT,
      isSystem: false,
      isActive: true,
      activeUsersCount: 2,
      permissions: ["departments:read", "providers:read", "requisitions:read", "requisitions:dept_review", "invoices:read", "office:read", "reports:read"],
      createdAt: now,
    },
    {
      id: "role-agri-auditor",
      code: "AGRI_AUDITOR",
      name: "Agriculture Dept Auditor",
      description: "Read-only audit access restricted strictly to Agriculture Department records",
      scope: "DEPARTMENT",
      departmentId: DEMO_DEPT.id,
      department: DEMO_DEPT,
      isSystem: false,
      isActive: true,
      activeUsersCount: 1,
      permissions: ["departments:read", "providers:read", "requisitions:read", "invoices:read", "office:read", "reports:read", "audit:read", "rbac:read"],
      createdAt: now,
    },
  ];

  const invites: InviteItem[] = [
    {
      id: "inv-agri-1",
      email: "auditor.agri@maharashtra.gov.in",
      name: "Priya Kulkarni",
      designation: "Internal Auditor (Agriculture)",
      scope: "DEPARTMENT",
      departmentId: DEMO_DEPT.id,
      department: DEMO_DEPT,
      roles: [{ id: "role-agri-auditor", code: "AGRI_AUDITOR", name: "Agriculture Dept Auditor", scope: "DEPARTMENT" }],
      expiresAt: in48h,
      acceptedAt: null,
      revokedAt: null,
      createdAt: now,
    },
    {
      id: "inv-agri-2",
      email: "authority.agri@maharashtra.gov.in",
      name: "Rajesh Patil",
      designation: "Deputy Secretary (Agriculture)",
      scope: "DEPARTMENT",
      departmentId: DEMO_DEPT.id,
      department: DEMO_DEPT,
      roles: [{ id: "role-agri-authority", code: "AGRI_AUTHORITY", name: "Agriculture Dept Approving Authority", scope: "DEPARTMENT" }],
      expiresAt: in48h,
      acceptedAt: now,
      revokedAt: null,
      createdAt: now,
    },
  ];

  return { roles, invites };
}

export function getDemoPermissionsForRole(role: Role): string[] {
  if (role === "MAHAIT_ADMIN") return DEMO_PERMISSIONS.map((p) => p.key);
  if (role === "AUDITOR")
    return ["departments:read", "providers:read", "requisitions:read", "invoices:read", "office:read", "reports:read", "audit:read", "rbac:read"];
  if (role === "MAHAIT_REVIEWER")
    return ["departments:read", "providers:read", "providers:approve", "requisitions:read", "requisitions:tech_review", "invoices:read", "invoices:verify", "office:read", "reports:read"];
  if (role === "DEPT_NODAL_OFFICER")
    return ["departments:read", "departments:create", "providers:read", "requisitions:read", "requisitions:create", "invoices:read", "invoices:verify", "office:read", "reports:read", "rbac:read"];
  return ["providers:read", "providers:manage", "requisitions:read", "usage:submit", "invoices:read", "invoices:submit", "reports:read"];
}
