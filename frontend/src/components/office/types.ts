import type {
  OfficeRecord,
  OnboardingStatus,
  Role,
} from "@/types/portal";

export type WorkloadLevel = "LIGHT" | "BALANCED" | "HEAVY" | "OVERLOADED";

export interface OfficerProject {
  id: string;
  code: string;
  name: string;
  status: OnboardingStatus;
  sanctionedBudget: string;
  utilizedBudget: string;
  validUntil?: string | null;
}

export interface OfficerRecord {
  id: string;
  employeeCode?: string | null;
  name: string;
  email: string;
  designation?: string | null;
  phone?: string | null;
  role: Role;
  isActive: boolean;
  departmentId?: string | null;
  department?: {
    id: string;
    code: string;
    name: string;
    status?: OnboardingStatus;
  } | null;
  officeId?: string | null;
  office?: {
    id: string;
    code: string;
    name: string;
    teamName?: string | null;
    location?: string | null;
  } | null;
  supervisorId?: string | null;
  supervisor?: {
    id: string;
    name: string;
    designation?: string | null;
  } | null;
  postingStartDate?: string | null;
  postingEndDate?: string | null;
  createdAt: string;
  metrics: {
    activeRequisitions: number;
    pendingActions: number;
    pendingRequisitionActions: number;
    pendingInvoiceActions: number;
    pendingInvoices: number;
    openTasks?: number;
    overdueTasks?: number;
    allocationPercent?: number;
    activeProjects: number;
    totalProjects: number;
    issuedWorkOrders: number;
  };
  workload: {
    score: number;
    capacityPercent: number;
    allocationPercent?: number;
    isOverAllocated?: boolean;
    level: WorkloadLevel;
  };
  projects: OfficerProject[];
}

export interface OfficeSummary {
  totalOfficers: number;
  activeOfficers: number;
  totalDepartments: number;
  totalOffices?: number;
  totalProjects: number;
  activeProjects: number;
  totalPendingActions: number;
  openTasks?: number;
  overdueTasks?: number;
  overAllocatedOfficers?: number;
  overloadedOfficers: number;
  heavyOfficers: number;
}

export interface DeptOption {
  id: string;
  code: string;
  name: string;
}

export interface OfficeOverviewPayload {
  summary: OfficeSummary;
  departments: DeptOption[];
  offices: OfficeRecord[];
  officers: OfficerRecord[];
}

export const WORKLOAD_STYLES: Record<
  WorkloadLevel,
  { badge: string; bar: string; label: string; labelMr: string }
> = {
  LIGHT: {
    badge: "bg-emerald-50 text-emerald-800 border-emerald-300",
    bar: "bg-emerald-600",
    label: "Light",
    labelMr: "कमी",
  },
  BALANCED: {
    badge: "bg-blue-50 text-blue-800 border-blue-200",
    bar: "bg-blue-600",
    label: "Balanced",
    labelMr: "संतुलित",
  },
  HEAVY: {
    badge: "bg-amber-50 text-amber-800 border-amber-300",
    bar: "bg-amber-500",
    label: "Heavy",
    labelMr: "जास्त",
  },
  OVERLOADED: {
    badge: "bg-rose-50 text-rose-800 border-rose-300",
    bar: "bg-rose-600",
    label: "Overloaded",
    labelMr: "अतिभारित",
  },
};

export function officerInitials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("");
}
