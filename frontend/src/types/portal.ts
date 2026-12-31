export type Role =
  | "DEPT_NODAL_OFFICER"
  | "DEPT_APPROVING_AUTH"
  | "CSP_PROVIDER"
  | "MAHAIT_REVIEWER"
  | "MAHAIT_FINANCE"
  | "MAHAIT_ADMIN"
  | "AUDITOR";

export type RoleScope =
  | "PLATFORM"
  | "MAHAIT"
  | "DEPARTMENT"
  | "CSP"
  | "GLOBAL_AUDIT";

export interface DynamicRoleSummary {
  id: string;
  code: string;
  name: string;
  scope: RoleScope;
  departmentId: string | null;
}

export interface PermissionItem {
  key: string;
  module: string;
  description: string;
  allowedScopes: RoleScope[];
}

export interface DynamicRoleItem {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  scope: RoleScope;
  departmentId: string | null;
  department?: { id: string; code: string; name: string } | null;
  isSystem: boolean;
  isActive: boolean;
  activeUsersCount?: number;
  permissions: string[];
  createdAt?: string;
  updatedAt?: string;
}

export interface InviteItem {
  id: string;
  email: string;
  name: string;
  designation?: string | null;
  scope: RoleScope;
  departmentId?: string | null;
  department?: { id: string; code: string; name: string } | null;
  cloudProviderId?: string | null;
  roles: Array<{ id: string; code: string; name: string; scope: RoleScope }>;
  expiresAt: string;
  acceptedAt?: string | null;
  revokedAt?: string | null;
  createdAt: string;
}

export type OnboardingStatus =
  "PENDING" | "UNDER_REVIEW" | "APPROVED" | "REJECTED" | "SUSPENDED";

export type RequisitionStatus =
  | "DRAFT"
  | "SUBMITTED_TO_APPROVING_AUTH"
  | "DEPT_APPROVED"
  | "MAHAIT_SCRUTINY"
  | "RECOMMENDED_TO_CSP"
  | "QUOTATION_SUBMITTED"
  | "QUOTATION_ACCEPTED"
  | "TECH_APPROVED"
  | "FINANCE_SANCTIONED"
  | "WORK_ORDER_ISSUED"
  | "REJECTED";

export type CspQuotationStatus =
  | "REQUESTED"
  | "SUBMITTED"
  | "ACCEPTED"
  | "REJECTED";

export interface CspQuotationRecord {
  id: string;
  requisitionId: string;
  cloudProviderId: string;
  cloudProvider?: {
    id: string;
    code: string;
    name: string;
    meityEmpanelmentNo?: string;
  };
  quotationNo?: string | null;
  status: CspQuotationStatus;
  monthlyCost?: string | null;
  totalCost?: string | null;
  gstAmount?: string | null;
  grandTotal?: string | null;
  validUntil?: string | null;
  remarks?: string | null;
  quotationDocUrl?: string | null;
  recommendedAt: string;
  submittedAt?: string | null;
  decidedAt?: string | null;
  decisionRemarks?: string | null;
}

export type PaymentLedgerStatus =
  | "INVOICE_SUBMITTED"
  | "DELIVERY_CONFIRMED"
  | "MATCHED"
  | "APPROVED_FOR_PAYMENT"
  | "DEPT_PAID_TO_MAHAIT"
  | "MAHAIT_DISBURSED_TO_CSP"
  | "DISPUTED";

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  designation?: string | null;
  phone?: string | null;
  employeeCode?: string | null;
  emailNotifications?: boolean;
  lastLoginAt?: string | null;
  mfaEnabled?: boolean;
  role: Role;
  departmentId?: string | null;
  cloudProviderId?: string | null;
  department?: {
    id: string;
    name: string;
    code: string;
    nameMr?: string | null;
  } | null;
  cloudProvider?: { id: string; name: string; code: string } | null;
  permissions?: string[];
  dynamicRoles?: DynamicRoleSummary[];
}

export interface DepartmentRecord {
  updatedAt?: string;
  id: string;
  code: string;
  name: string;
  nameMr?: string | null;
  gstin?: string | null;
  tan?: string | null;
  address?: string | null;
  nodalOfficerEmail?: string | null;
  kycDocUrl?: string | null;
  status: OnboardingStatus;
  allocatedBudget: string;
  createdAt: string;
}

export interface ProjectRecord {
  updatedAt?: string;
  id: string;
  code: string;
  name: string;
  nameMr?: string | null;
  description?: string | null;
  ddoCode?: string | null;
  budgetHead?: string | null;
  legacyAccount?: string | null;
  validUntil?: string | null;
  departmentId: string;
  department?: { id: string; name: string; code: string };
  sanctionedBudget: string;
  utilizedBudget: string;
  status: OnboardingStatus;
  createdAt: string;
}

export interface CloudProviderRecord {
  updatedAt?: string;
  id: string;
  code: string;
  name: string;
  platform?: string | null;
  meityEmpanelmentNo: string;
  gstin?: string | null;
  pan?: string | null;
  contactEmail: string;
  contactPhone?: string | null;
  meityCertUrl?: string | null;
  kycDocUrl?: string | null;
  bankEvidence?: string | null;
  agreement?: string | null;
  agreementExpiry?: string | null;
  securityCertificate?: string | null;
  residencyDeclaration?: string | null;
  status: OnboardingStatus;
  createdAt: string;
}

export interface RateCardItemRecord {
  updatedAt?: string;
  id: string;
  cloudProviderId: string;
  skuCode: string;
  serviceCategory: string;
  serviceName: string;
  unit: string;
  unitRate: string;
  currency: string;
  gstPercent: string;
  isApproved: boolean;
  effectiveFrom: string;
  effectiveTo?: string | null;
}

export interface RequisitionLineItem {
  rateCardItemId?: string;
  skuCode: string;
  serviceName: string;
  unit: string;
  quantity: number;
  unitRate: string;
  monthlyCost: string;
}

export interface RequisitionRecord {
  id: string;
  requisitionNo: string;
  departmentId: string;
  department?: { id: string; name: string; code: string };
  projectId: string;
  project?: {
    id: string;
    name: string;
    code: string;
    sanctionedBudget: string;
    utilizedBudget: string;
  };
  cloudProviderId: string;
  cloudProvider?: { id: string; name: string; code: string };
  requestedById: string;
  requestedBy?: { id: string; name: string; email: string };
  title: string;
  justification?: string | null;
  lineItems: RequisitionLineItem[];
  estimatedMonthlyCost: string;
  durationMonths: number;
  totalEstimatedCost: string;
  gstAmount: string;
  grandTotal: string;
  status: RequisitionStatus;
  deptApprovedBy?: string | null;
  deptApprovedAt?: string | null;
  scrutinyRemarks?: string | null;
  scrutinizedAt?: string | null;
  sanctionedAmount?: string | null;
  sanctionedAt?: string | null;
  quotations?: CspQuotationRecord[];
  workOrder?: WorkOrderRecord | null;
  createdAt: string;
}

export interface WorkOrderRecord {
  id: string;
  workOrderNo: string;
  requisitionId: string;
  requisition?: {
    id: string;
    requisitionNo: string;
    title: string;
    durationMonths?: number;
    lineItems?: RequisitionLineItem[];
    department?: {
      id: string;
      name: string;
      code: string;
      gstin?: string | null;
      tan?: string | null;
      address?: string | null;
    };
    project?: {
      id: string;
      name: string;
      code: string;
      ddoCode?: string | null;
      budgetHead?: string | null;
    };
  };
  cloudProviderId: string;
  cloudProvider?: {
    id: string;
    name: string;
    code: string;
    meityEmpanelmentNo?: string;
  };
  sanctionedAmount: string;
  gstAmount: string;
  totalContractValue: string;
  validFrom: string;
  validTo: string;
  workOrderPdfUrl?: string | null;
  issuedAt: string;
}

export interface InvoiceRecord {
  updatedAt?: string;
  adviceNo?: string;
  usage?: {
    amount: string;
    items: { skuCode: string; quantity: string; amount: string }[];
  };
  id: string;
  invoiceNo: string;
  workOrderId: string;
  workOrder?: WorkOrderRecord;
  cloudProviderId: string;
  cloudProvider?: {
    id: string;
    name: string;
    code: string;
    meityEmpanelmentNo?: string | null;
    gstin?: string | null;
    pan?: string | null;
    contactEmail?: string | null;
    contactPhone?: string | null;
  };
  billingPeriodStart: string;
  billingPeriodEnd: string;
  baseAmount: string;
  gstAmount: string;
  grossAmount: string;
  itTdsAmount: string;
  gstTdsAmount: string;
  netPayableToCsp: string;
  invoiceDocUrl?: string | null;
  status: PaymentLedgerStatus;
  deptPaymentRef?: string | null;
  deptPaidAmount?: string | null;
  deptPaidAt?: string | null;
  mahaitDisbursementRef?: string | null;
  mahaitDisbursedAmount?: string | null;
  mahaitDisbursedAt?: string | null;
  disputeReason?: string | null;
  createdAt: string;
}

export interface AuditLogRecord {
  id: string;
  actorId?: string | null;
  actorEmail?: string | null;
  actorRole?: Role | null;
  action: string;
  entityType: string;
  entityId: string;
  previousState?: unknown;
  newState?: unknown;
  ipAddress?: string | null;
  userAgent?: string | null;
  createdAt: string;
}


// =========================================================================
// Office Management & Delivery Workflow Types (Deliverables 07–12)
// =========================================================================

export type AssignmentStatus = "ACTIVE" | "ON_HOLD" | "COMPLETED" | "RELEASED";
export type TaskPriority = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
export type TaskStatus = "OPEN" | "IN_PROGRESS" | "BLOCKED" | "COMPLETED";
export type ReassignEntityType = "TASK" | "ASSIGNMENT" | "REQUISITION" | "INVOICE";
export type HandoverCategory =
  | "TEST_CASE"
  | "UAT"
  | "ISSUE"
  | "GUIDE"
  | "TRAINING"
  | "DEPLOYMENT"
  | "SIGN_OFF";
export type HandoverStatus =
  | "PENDING"
  | "IN_PROGRESS"
  | "PASSED"
  | "FAILED"
  | "SIGNED_OFF"
  | "CLOSED";

export interface OfficeRecord {
  id: string;
  code: string;
  name: string;
  teamName?: string | null;
  location?: string | null;
  departmentId?: string | null;
  department?: { id: string; code: string; name: string } | null;
  parentOfficeId?: string | null;
  headOfficerId?: string | null;
  isActive: boolean;
  memberCount?: number;
  createdAt?: string;
}

export interface OfficerPostingRecord {
  id: string;
  userId: string;
  officeId?: string | null;
  office?: { id: string; code: string; name: string; teamName?: string | null } | null;
  departmentId?: string | null;
  department?: { id: string; code: string; name: string } | null;
  designation: string;
  portalRole: Role;
  supervisorId?: string | null;
  supervisor?: { id: string; name: string; designation?: string | null } | null;
  startDate: string;
  endDate?: string | null;
  reason?: string | null;
  isCurrent: boolean;
  createdAt: string;
}

export interface ProjectMilestone {
  title: string;
  dueDate?: string;
  done: boolean;
}

export interface ProjectAssignmentRecord {
  id: string;
  projectId: string;
  project?: {
    id: string;
    code: string;
    name: string;
    status: OnboardingStatus;
    departmentId?: string;
    department?: { id: string; code: string; name: string } | null;
  };
  userId: string;
  user?: {
    id: string;
    name: string;
    email: string;
    employeeCode?: string | null;
    designation?: string | null;
    role: Role;
    officeId?: string | null;
    office?: { id: string; code: string; name: string } | null;
  };
  isLead: boolean;
  responsibilities: string;
  allocationPercent: string;
  startDate: string;
  endDate?: string | null;
  milestones?: ProjectMilestone[] | null;
  status: AssignmentStatus;
  previousOwnerId?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface WorkTaskRecord {
  id: string;
  taskNo: string;
  title: string;
  description?: string | null;
  projectId?: string | null;
  project?: { id: string; code: string; name: string } | null;
  officeId?: string | null;
  office?: { id: string; code: string; name: string } | null;
  assignedToId: string;
  assignedTo?: { id: string; name: string; designation?: string | null; role: Role } | null;
  previousOwnerId?: string | null;
  previousOwner?: { id: string; name: string } | null;
  sourceType?: string | null;
  sourceId?: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  dueDate?: string | null;
  progressNote?: string | null;
  completedAt?: string | null;
  createdAt: string;
  updatedAt?: string;
}

export interface WorkQueueItem {
  id: string;
  kind: "TASK" | "APPROVAL" | "CLARIFICATION" | "INVOICE_CHECK" | "DISPUTE";
  code: string;
  title: string;
  projectName: string;
  priority: TaskPriority;
  status: string;
  dueDate?: string | null;
  daysPending: number;
  isOverdue: boolean;
  nextAction: string;
  href: string;
  taskId?: string;
  progressNote?: string | null;
}

export interface WorkReassignmentRecord {
  id: string;
  entityType: ReassignEntityType;
  entityId: string;
  title: string;
  fromOfficerId: string;
  fromOfficer?: { id: string; name: string; email?: string; designation?: string | null };
  toOfficerId: string;
  toOfficer?: { id: string; name: string; email?: string; designation?: string | null };
  reason: string;
  effectiveDate: string;
  reassignedById: string;
  reassignedBy?: { id: string; name: string; role?: Role };
  createdAt: string;
}

export interface HandoverItemRecord {
  id: string;
  code: string;
  category: HandoverCategory;
  title: string;
  module?: string | null;
  owner?: string | null;
  severity?: string | null;
  status: HandoverStatus;
  evidenceUrl?: string | null;
  notes?: string | null;
  signedOffById?: string | null;
  signedOffBy?: { id: string; name: string; email?: string } | null;
  signedOffAt?: string | null;
  updatedAt?: string;
}
