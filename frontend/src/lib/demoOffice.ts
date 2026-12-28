import type {
  AuditLogRecord,
  HandoverCategory,
  HandoverItemRecord,
  HandoverStatus,
  OfficeRecord,
  OfficerPostingRecord,
  OnboardingStatus,
  ProjectAssignmentRecord,
  Role,
  TaskPriority,
  TaskStatus,
  WorkQueueItem,
  WorkReassignmentRecord,
  WorkTaskRecord,
} from "@/types/portal";

export interface DemoOfficeOfficer {
  id: string;
  employeeCode: string;
  name: string;
  email: string;
  designation: string;
  phone: string;
  role: Role;
  isActive: boolean;
  departmentId: string | null;
  department: { id: string; code: string; name: string; status: OnboardingStatus } | null;
  officeId: string | null;
  supervisorId: string | null;
  postingStartDate: string;
  createdAt: string;
}

export interface DemoOfficeContext {
  department: { id: string; code: string; name: string; status: OnboardingStatus; allocatedBudget: string };
  deptHealth: { id: string; code: string; name: string; status: OnboardingStatus; allocatedBudget: string };
  projects: Array<{
    id: string;
    code: string;
    name: string;
    departmentId: string;
    status: OnboardingStatus;
    sanctionedBudget: string;
    utilizedBudget: string;
    validUntil?: string | null;
  }>;
  auditLogs: AuditLogRecord[];
}

export function createDemoOfficeStore(ctx: DemoOfficeContext) {
  const daysAgo = (d: number) => new Date(Date.now() - d * 86400000).toISOString();
  const daysAhead = (d: number) => new Date(Date.now() + d * 86400000).toISOString();
  let seq = 500;
  const nextId = (prefix: string) => `${prefix}-${++seq}`;

  const offices: OfficeRecord[] = [
    {
      id: "demo-office-hq",
      code: "MHT-HQ",
      name: "MahaIT Core Directorate",
      teamName: "Cloud Governance PMO",
      location: "Mantralaya Annexe, Mumbai",
      departmentId: null,
      department: null,
      parentOfficeId: null,
      headOfficerId: "demo-off-5",
      isActive: true,
      createdAt: daysAgo(180),
    },
    {
      id: "demo-office-tech",
      code: "MHT-TECH",
      name: "Cloud Architecture & Scrutiny Cell",
      teamName: "Technical Review Wing",
      location: "Fort, Mumbai",
      departmentId: null,
      department: null,
      parentOfficeId: "demo-office-hq",
      headOfficerId: "demo-off-3",
      isActive: true,
      createdAt: daysAgo(150),
    },
    {
      id: "demo-office-fin",
      code: "MHT-FIN",
      name: "Treasury & Settlement Unit",
      teamName: "Accounts & TDS Cell",
      location: "Fort, Mumbai",
      departmentId: null,
      department: null,
      parentOfficeId: "demo-office-hq",
      headOfficerId: "demo-off-4",
      isActive: true,
      createdAt: daysAgo(150),
    },
    {
      id: "demo-office-dit",
      code: "DIT-MUM",
      name: "DIT Digital Infrastructure Office",
      teamName: "State Data Centre Team",
      location: "Nariman Point, Mumbai",
      departmentId: ctx.department.id,
      department: { id: ctx.department.id, code: ctx.department.code, name: ctx.department.name },
      parentOfficeId: "demo-office-hq",
      headOfficerId: "demo-off-2",
      isActive: true,
      createdAt: daysAgo(140),
    },
    {
      id: "demo-office-health",
      code: "PHFW-PUNE",
      name: "Health IT Operations Office",
      teamName: "eHospital Cloud Desk",
      location: "Pune",
      departmentId: ctx.deptHealth.id,
      department: { id: ctx.deptHealth.id, code: ctx.deptHealth.code, name: ctx.deptHealth.name },
      parentOfficeId: "demo-office-hq",
      headOfficerId: "demo-off-6",
      isActive: true,
      createdAt: daysAgo(110),
    },
  ];

  const officers: DemoOfficeOfficer[] = [
    {
      id: "demo-off-5",
      employeeCode: "MHT-001",
      name: "Vikram Shinde",
      email: "admin@mahait.gov.in",
      designation: "Director & Platform Administrator",
      phone: "+91 98222 99001",
      role: "MAHAIT_ADMIN",
      isActive: true,
      departmentId: null,
      department: null,
      officeId: "demo-office-hq",
      supervisorId: null,
      postingStartDate: daysAgo(360),
      createdAt: daysAgo(360),
    },
    {
      id: "demo-off-3",
      employeeCode: "MHT-014",
      name: "Amit Joshi",
      email: "reviewer@mahait.gov.in",
      designation: "Senior Cloud Technical Reviewer",
      phone: "+91 98192 33445",
      role: "MAHAIT_REVIEWER",
      isActive: true,
      departmentId: null,
      department: null,
      officeId: "demo-office-tech",
      supervisorId: "demo-off-5",
      postingStartDate: daysAgo(210),
      createdAt: daysAgo(210),
    },
    {
      id: "demo-off-4",
      employeeCode: "MHT-021",
      name: "Priya Patil",
      email: "finance@mahait.gov.in",
      designation: "Accounts & Treasury Officer",
      phone: "+91 98210 77889",
      role: "MAHAIT_FINANCE",
      isActive: true,
      departmentId: null,
      department: null,
      officeId: "demo-office-fin",
      supervisorId: "demo-off-5",
      postingStartDate: daysAgo(190),
      createdAt: daysAgo(190),
    },
    {
      id: "demo-off-2",
      employeeCode: "DIT-102",
      name: "Sunita Deshmukh",
      email: "approving@mahait.gov.in",
      designation: "Joint Secretary (Approving Authority)",
      phone: "+91 98204 55678",
      role: "DEPT_APPROVING_AUTH",
      isActive: true,
      departmentId: ctx.department.id,
      department: { ...ctx.department },
      officeId: "demo-office-dit",
      supervisorId: "demo-off-5",
      postingStartDate: daysAgo(160),
      createdAt: daysAgo(160),
    },
    {
      id: "demo-off-1",
      employeeCode: "DIT-118",
      name: "Rajesh Kulkarni",
      email: "nodal@mahait.gov.in",
      designation: "Department Nodal Officer (IT)",
      phone: "+91 98201 11223",
      role: "DEPT_NODAL_OFFICER",
      isActive: true,
      departmentId: ctx.department.id,
      department: { ...ctx.department },
      officeId: "demo-office-dit",
      supervisorId: "demo-off-2",
      postingStartDate: daysAgo(120),
      createdAt: daysAgo(120),
    },
    {
      id: "demo-off-6",
      employeeCode: "PHF-204",
      name: "Dr. Meena Pawar",
      email: "meena.pawar@maharashtra.gov.in",
      designation: "Deputy Director (Health Cloud)",
      phone: "+91 98230 44112",
      role: "DEPT_NODAL_OFFICER",
      isActive: true,
      departmentId: ctx.deptHealth.id,
      department: { ...ctx.deptHealth },
      officeId: "demo-office-health",
      supervisorId: "demo-off-5",
      postingStartDate: daysAgo(95),
      createdAt: daysAgo(95),
    },
  ];

  const postings: OfficerPostingRecord[] = [
    {
      id: "post-1",
      userId: "demo-off-1",
      officeId: "demo-office-tech",
      office: { id: "demo-office-tech", code: "MHT-TECH", name: "Cloud Architecture & Scrutiny Cell", teamName: "Technical Review Wing" },
      departmentId: null,
      department: null,
      designation: "Systems Analyst (Cloud Migration)",
      portalRole: "DEPT_NODAL_OFFICER",
      supervisorId: "demo-off-3",
      supervisor: { id: "demo-off-3", name: "Amit Joshi", designation: "Senior Cloud Technical Reviewer" },
      startDate: daysAgo(420),
      endDate: daysAgo(121),
      reason: "Deputation to DIT State Data Centre Team",
      isCurrent: false,
      createdAt: daysAgo(420),
    },
    {
      id: "post-2",
      userId: "demo-off-1",
      officeId: "demo-office-dit",
      office: { id: "demo-office-dit", code: "DIT-MUM", name: "DIT Digital Infrastructure Office", teamName: "State Data Centre Team" },
      departmentId: ctx.department.id,
      department: { id: ctx.department.id, code: ctx.department.code, name: ctx.department.name },
      designation: "Department Nodal Officer (IT)",
      portalRole: "DEPT_NODAL_OFFICER",
      supervisorId: "demo-off-2",
      supervisor: { id: "demo-off-2", name: "Sunita Deshmukh", designation: "Joint Secretary (Approving Authority)" },
      startDate: daysAgo(120),
      endDate: null,
      reason: "Regular posting order No. DIT/2026/118",
      isCurrent: true,
      createdAt: daysAgo(120),
    },
    {
      id: "post-3",
      userId: "demo-off-2",
      officeId: "demo-office-dit",
      office: { id: "demo-office-dit", code: "DIT-MUM", name: "DIT Digital Infrastructure Office", teamName: "State Data Centre Team" },
      departmentId: ctx.department.id,
      department: { id: ctx.department.id, code: ctx.department.code, name: ctx.department.name },
      designation: "Joint Secretary (Approving Authority)",
      portalRole: "DEPT_APPROVING_AUTH",
      supervisorId: "demo-off-5",
      supervisor: { id: "demo-off-5", name: "Vikram Shinde", designation: "Director & Platform Administrator" },
      startDate: daysAgo(160),
      endDate: null,
      reason: "Appointed Approving Authority for Cloud Procurement",
      isCurrent: true,
      createdAt: daysAgo(160),
    },
  ];

  const p0 = ctx.projects[0];
  const p1 = ctx.projects[1] ?? p0;
  const p2 = ctx.projects[2] ?? p0;

  const assignments: ProjectAssignmentRecord[] = [
    {
      id: "asg-1",
      projectId: p0.id,
      userId: "demo-off-2",
      isLead: true,
      responsibilities: "Administrative approval, Work Order sanction, Leg 1 payment authorization",
      allocationPercent: "65",
      startDate: daysAgo(90),
      endDate: daysAhead(180),
      milestones: [
        { title: "Budget head & DDO clearance", dueDate: daysAgo(60).slice(0, 10), done: true },
        { title: "Work Order issuance", dueDate: daysAgo(15).slice(0, 10), done: true },
        { title: "Q4 utilization review", dueDate: daysAhead(25).slice(0, 10), done: false },
      ],
      status: "ACTIVE",
    },
    {
      id: "asg-2",
      projectId: p1.id,
      userId: "demo-off-2",
      isLead: false,
      responsibilities: "Secondary approver & SLA escalation oversight (causes >100% alert)",
      allocationPercent: "50",
      startDate: daysAgo(45),
      endDate: daysAhead(120),
      milestones: [
        { title: "Approve CSP rate card alignment", dueDate: daysAgo(10).slice(0, 10), done: true },
        { title: "Review monthly billing variance", dueDate: daysAhead(12).slice(0, 10), done: false },
      ],
      status: "ACTIVE",
    },
    {
      id: "asg-3",
      projectId: p0.id,
      userId: "demo-off-1",
      isLead: false,
      responsibilities: "BoQ preparation, monthly service receipt confirmation, scrutiny replies",
      allocationPercent: "60",
      startDate: daysAgo(90),
      endDate: daysAhead(180),
      milestones: [
        { title: "Submit BoQ requisition", dueDate: daysAgo(50).slice(0, 10), done: true },
        { title: "Verify December usage CSV", dueDate: daysAhead(5).slice(0, 10), done: false },
      ],
      status: "ACTIVE",
    },
    {
      id: "asg-4",
      projectId: p2.id,
      userId: "demo-off-3",
      isLead: true,
      responsibilities: "Technical scrutiny, sizing validation & MeitY CSP recommendation",
      allocationPercent: "55",
      startDate: daysAgo(60),
      endDate: daysAhead(150),
      milestones: [
        { title: "Complete DR architecture review", dueDate: daysAgo(20).slice(0, 10), done: true },
        { title: "Publish final rate check memo", dueDate: daysAhead(8).slice(0, 10), done: false },
      ],
      status: "ACTIVE",
    },
    {
      id: "asg-5",
      projectId: p0.id,
      userId: "demo-off-4",
      isLead: false,
      responsibilities: "Statutory TDS reconciliation & Leg 2 disbursement verification",
      allocationPercent: "35",
      startDate: daysAgo(75),
      endDate: daysAhead(180),
      milestones: [
        { title: "Verify GST TDS u/s 51 mapping", dueDate: daysAgo(30).slice(0, 10), done: true },
        { title: "Monthly UTR reconciliation", dueDate: daysAhead(14).slice(0, 10), done: false },
      ],
      status: "ACTIVE",
    },
  ];

  const tasks: WorkTaskRecord[] = [
    {
      id: "tsk-1",
      taskNo: "TSK-2026-101",
      title: "Verify Q4 cloud utilization against sanctioned budget",
      description: "Reconcile active Work Orders with December usage sheets before closing Q4.",
      projectId: p0.id,
      officeId: "demo-office-dit",
      assignedToId: "demo-off-2",
      previousOwnerId: "demo-off-1",
      sourceType: "PROJECT",
      priority: "HIGH",
      status: "IN_PROGRESS",
      dueDate: daysAgo(3),
      progressNote: "Draft variance sheet uploaded for review.",
      createdAt: daysAgo(18),
    },
    {
      id: "tsk-2",
      taskNo: "TSK-2026-102",
      title: "Confirm DR failover SLA evidence from CSP",
      description: "Collect India data-residency and quarterly drill report.",
      projectId: p2.id,
      officeId: "demo-office-tech",
      assignedToId: "demo-off-3",
      sourceType: "MANUAL",
      priority: "CRITICAL",
      status: "OPEN",
      dueDate: daysAgo(1),
      progressNote: null,
      createdAt: daysAgo(12),
    },
    {
      id: "tsk-3",
      taskNo: "TSK-2026-103",
      title: "Prepare Leg 2 TDS challan summary (2% IT + 2% GST)",
      description: "Cross-check paid Leg 1 UTRs prior to releasing CSP disbursements.",
      projectId: p0.id,
      officeId: "demo-office-fin",
      assignedToId: "demo-off-4",
      sourceType: "INVOICE",
      priority: "MEDIUM",
      status: "IN_PROGRESS",
      dueDate: daysAhead(4),
      progressNote: "Matched 4 of 5 invoices.",
      createdAt: daysAgo(7),
    },
    {
      id: "tsk-4",
      taskNo: "TSK-2026-104",
      title: "Upload revised BoQ specs for eOffice archival storage",
      description: "Address MahaIT scrutiny comments on IOPS sizing.",
      projectId: p1.id,
      officeId: "demo-office-dit",
      assignedToId: "demo-off-1",
      sourceType: "REQUISITION",
      priority: "HIGH",
      status: "OPEN",
      dueDate: daysAhead(2),
      progressNote: null,
      createdAt: daysAgo(9),
    },
    {
      id: "tsk-5",
      taskNo: "TSK-2026-105",
      title: "Finalize UAT sign-off dossier for Phase 2 release",
      description: "Verify all test cases and deployment checklist items with MahaIT QA.",
      projectId: p0.id,
      officeId: "demo-office-hq",
      assignedToId: "demo-off-5",
      sourceType: "MANUAL",
      priority: "HIGH",
      status: "IN_PROGRESS",
      dueDate: daysAhead(6),
      progressNote: "8 of 10 test scenarios passed.",
      createdAt: daysAgo(5),
    },
  ];

  const reassignments: WorkReassignmentRecord[] = [
    {
      id: "reasg-1",
      entityType: "TASK",
      entityId: "tsk-1",
      title: "TSK-2026-101: Verify Q4 cloud utilization against sanctioned budget",
      fromOfficerId: "demo-off-1",
      toOfficerId: "demo-off-2",
      reason: "Escalated to Approving Authority for year-end budget freeze review",
      effectiveDate: daysAgo(4).slice(0, 10),
      reassignedById: "demo-off-5",
      createdAt: daysAgo(4),
    },
  ];

  const handoverItems: HandoverItemRecord[] = [
    {
      id: "ho-1",
      code: "TC-07",
      category: "TEST_CASE",
      title: "Officer transfer closes prior posting and retains history",
      module: "Hierarchy & Directory",
      owner: "QA Team",
      status: "PASSED",
      notes: "Verified immutable posting log order and audit entry.",
      updatedAt: daysAgo(2),
    },
    {
      id: "ho-2",
      code: "TC-08",
      category: "TEST_CASE",
      title: "Project assignment flags officer allocation above 100%",
      module: "Project Assignments",
      owner: "QA Team",
      status: "PASSED",
      notes: "Verified live warning banner when combined active allocation = 115%.",
      updatedAt: daysAgo(2),
    },
    {
      id: "ho-3",
      code: "TC-10",
      category: "TEST_CASE",
      title: "Self-approval / same-owner reassignment blocked server-side",
      module: "Workload & Reassign",
      owner: "Security QA",
      status: "PASSED",
      notes: "403 returned on self-reassignment & missing reason rejected.",
      updatedAt: daysAgo(1),
    },
    {
      id: "ho-4",
      code: "UAT-01",
      category: "UAT",
      title: "Department Nodal & Approving Auth end-to-end work queue walkthrough",
      module: "Personal Work Queue",
      owner: "DIT Officers",
      status: "IN_PROGRESS",
      notes: "Pending final Marathi label confirmation.",
      updatedAt: daysAgo(1),
    },
    {
      id: "ho-5",
      code: "UAT-02",
      category: "UAT",
      title: "PDF & Excel workload/budget/payment exports reconciliation",
      module: "Reports & Audit",
      owner: "MahaIT Finance",
      status: "PASSED",
      notes: "Formula injection escaping and landscape PDF pagination checked.",
      updatedAt: daysAgo(1),
    },
    {
      id: "ho-6",
      code: "ISS-01",
      category: "ISSUE",
      title: "Apply office-workflow.sql migration on staging PostgreSQL before go-live",
      module: "Deployment",
      owner: "DevOps",
      severity: "MEDIUM",
      status: "PENDING",
      notes: "Run prisma generate after restarting backend API process.",
      updatedAt: daysAgo(1),
    },
    {
      id: "ho-7",
      code: "GD-01",
      category: "GUIDE",
      title: "Bilingual Admin & User Guide (Deliverables 01–12)",
      module: "Flow Guide",
      owner: "PMO",
      status: "PASSED",
      notes: "Embedded in portal Help drawer and /dashboard/guide.",
      updatedAt: daysAgo(3),
    },
    {
      id: "ho-8",
      code: "TRN-01",
      category: "TRAINING",
      title: "Role-based onboarding session for Dept Nodal & Approving Officers",
      module: "Training",
      owner: "MahaIT Academy",
      status: "IN_PROGRESS",
      notes: "Session deck & live demo accounts prepared.",
      updatedAt: daysAgo(1),
    },
    {
      id: "ho-9",
      code: "DEP-01",
      category: "DEPLOYMENT",
      title: "Pre-release checklist: env vars, CORS origins, RBAC seed, SSL, backups",
      module: "Deployment",
      owner: "Platform Ops",
      status: "PENDING",
      notes: "Awaiting staging verification sign-off.",
      updatedAt: daysAgo(1),
    },
    {
      id: "ho-10",
      code: "SGN-01",
      category: "SIGN_OFF",
      title: "Final MahaIT Production Release Sign-off (Deliverables 07–12)",
      module: "Governance",
      owner: "MahaIT Director",
      status: "PENDING",
      notes: "Requires MahaIT Admin sign-off after UAT closure.",
      updatedAt: daysAgo(1),
    },
  ];

  const officerById = (id?: string | null) => officers.find((o) => o.id === id) ?? null;
  const officeById = (id?: string | null) => offices.find((o) => o.id === id) ?? null;
  const projectById = (id?: string | null) => ctx.projects.find((p) => p.id === id) ?? null;

  function activeAllocationFor(userId: string) {
    const now = Date.now();
    return Math.round(
      assignments
        .filter((a) => {
          if (a.userId !== userId || a.status !== "ACTIVE") return false;
          const start = new Date(a.startDate).getTime();
          const end = a.endDate ? new Date(a.endDate).getTime() : Infinity;
          return start <= now && end >= now;
        })
        .reduce((s, a) => s + Number(a.allocationPercent || 0), 0),
    );
  }

  function buildOverview() {
    const now = Date.now();
    const enrichedOfficers = officers.map((o) => {
      const off = officeById(o.officeId);
      const sup = officerById(o.supervisorId);
      const alloc = activeAllocationFor(o.id);
      const userTasks = tasks.filter((t) => t.assignedToId === o.id && t.status !== "COMPLETED");
      const overdue = userTasks.filter((t) => t.dueDate && new Date(t.dueDate).getTime() < now).length;
      const userAsgs = assignments.filter((a) => a.userId === o.id);
      const assignedProjects = userAsgs
        .map((a) => projectById(a.projectId))
        .filter((p): p is NonNullable<typeof p> => Boolean(p));

      const score = userTasks.length * 3 + overdue * 4 + assignedProjects.length * 2 + Math.round(alloc / 20);
      const isOverAllocated = alloc > 100;
      const level = isOverAllocated || score >= 20 ? "OVERLOADED" : alloc >= 85 || score >= 12 ? "HEAVY" : alloc >= 40 || score >= 5 ? "BALANCED" : "LIGHT";

      return {
        ...o,
        office: off ? { id: off.id, code: off.code, name: off.name, teamName: off.teamName, location: off.location } : null,
        supervisor: sup ? { id: sup.id, name: sup.name, designation: sup.designation } : null,
        metrics: {
          activeRequisitions: o.role === "DEPT_NODAL_OFFICER" ? 2 : 1,
          pendingActions: userTasks.length + (o.role === "DEPT_APPROVING_AUTH" ? 2 : 1),
          pendingRequisitionActions: o.role === "DEPT_APPROVING_AUTH" ? 1 : 0,
          pendingInvoiceActions: o.role === "MAHAIT_FINANCE" ? 1 : 0,
          pendingInvoices: o.role === "MAHAIT_FINANCE" ? 1 : 0,
          openTasks: userTasks.length,
          overdueTasks: overdue,
          allocationPercent: alloc,
          activeProjects: assignedProjects.filter((p) => p.status === "APPROVED").length,
          totalProjects: assignedProjects.length,
          issuedWorkOrders: o.role === "DEPT_APPROVING_AUTH" ? 3 : 1,
        },
        workload: {
          score,
          capacityPercent: Math.max(alloc, Math.min(100, score * 4)),
          allocationPercent: alloc,
          isOverAllocated,
          level,
        },
        projects: assignedProjects.map((p) => ({
          id: p.id,
          code: p.code,
          name: p.name,
          status: p.status,
          sanctionedBudget: p.sanctionedBudget,
          utilizedBudget: p.utilizedBudget,
          validUntil: p.validUntil,
        })),
      };
    });

    return {
      summary: {
        totalOfficers: enrichedOfficers.length,
        activeOfficers: enrichedOfficers.filter((o) => o.isActive).length,
        totalDepartments: 2,
        totalOffices: offices.length,
        totalProjects: ctx.projects.length,
        activeProjects: ctx.projects.filter((p) => p.status === "APPROVED").length,
        totalPendingActions: enrichedOfficers.reduce((s, o) => s + o.metrics.pendingActions, 0),
        openTasks: tasks.filter((t) => t.status !== "COMPLETED").length,
        overdueTasks: tasks.filter((t) => t.status !== "COMPLETED" && t.dueDate && new Date(t.dueDate).getTime() < now).length,
        overAllocatedOfficers: enrichedOfficers.filter((o) => o.workload.isOverAllocated).length,
        overloadedOfficers: enrichedOfficers.filter((o) => o.workload.level === "OVERLOADED").length,
        heavyOfficers: enrichedOfficers.filter((o) => o.workload.level === "HEAVY").length,
      },
      departments: [ctx.department, ctx.deptHealth],
      offices: offices.map((off) => ({
        ...off,
        memberCount: officers.filter((o) => o.officeId === off.id).length,
      })),
      officers: enrichedOfficers,
    };
  }

  function hydrateAssignments() {
    return assignments.map((a) => {
      const p = projectById(a.projectId);
      const u = officerById(a.userId);
      const off = u ? officeById(u.officeId) : null;
      return {
        ...a,
        project: p
          ? {
              id: p.id,
              code: p.code,
              name: p.name,
              status: p.status,
              departmentId: p.departmentId,
              department: p.departmentId === ctx.deptHealth.id ? ctx.deptHealth : ctx.department,
            }
          : undefined,
        user: u
          ? {
              id: u.id,
              name: u.name,
              email: u.email,
              employeeCode: u.employeeCode,
              designation: u.designation,
              role: u.role,
              officeId: u.officeId,
              office: off ? { id: off.id, code: off.code, name: off.name } : null,
            }
          : undefined,
      };
    });
  }

  function hydrateTasks() {
    return tasks.map((t) => {
      const p = projectById(t.projectId);
      const off = officeById(t.officeId);
      const u = officerById(t.assignedToId);
      const prev = officerById(t.previousOwnerId);
      return {
        ...t,
        project: p ? { id: p.id, code: p.code, name: p.name } : null,
        office: off ? { id: off.id, code: off.code, name: off.name } : null,
        assignedTo: u ? { id: u.id, name: u.name, designation: u.designation, role: u.role } : null,
        previousOwner: prev ? { id: prev.id, name: prev.name } : null,
      };
    });
  }

  function hydrateReassignments() {
    return reassignments.map((r) => {
      const from = officerById(r.fromOfficerId);
      const to = officerById(r.toOfficerId);
      const actor = officerById(r.reassignedById);
      return {
        ...r,
        fromOfficer: from ? { id: from.id, name: from.name, email: from.email, designation: from.designation } : undefined,
        toOfficer: to ? { id: to.id, name: to.name, email: to.email, designation: to.designation } : undefined,
        reassignedBy: actor ? { id: actor.id, name: actor.name, role: actor.role } : undefined,
      };
    });
  }

  function buildQueueForRole(role: Role): WorkQueueItem[] {
    const now = Date.now();
    const daysSince = (iso: string) => Math.max(0, Math.floor((now - new Date(iso).getTime()) / 86400000));
    const items: WorkQueueItem[] = [];

    for (const t of tasks.filter((x) => x.status !== "COMPLETED")) {
      const p = projectById(t.projectId);
      const isOverdue = Boolean(t.dueDate && new Date(t.dueDate).getTime() < now);
      items.push({
        id: `task-${t.id}`,
        kind: "TASK",
        code: t.taskNo,
        title: t.title,
        projectName: p ? `${p.code} — ${p.name}` : "General Office",
        priority: t.priority,
        status: t.status,
        dueDate: t.dueDate ?? null,
        daysPending: daysSince(t.createdAt),
        isOverdue,
        nextAction: "Open task & update delivery progress",
        href: "/dashboard/office",
        taskId: t.id,
        progressNote: t.progressNote ?? null,
      });
    }

    if (role === "MAHAIT_ADMIN" || role === "DEPT_APPROVING_AUTH" || role === "MAHAIT_REVIEWER") {
      items.push({
        id: "req-demo-102",
        kind: "APPROVAL",
        code: "REQ-2026-102",
        title: "Approve cloud sizing for Citizen Portal scaling",
        projectName: `${p0.code} — ${p0.name}`,
        priority: "HIGH",
        status: "SUBMITTED_TO_APPROVING_AUTH",
        dueDate: daysAhead(1),
        daysPending: 8,
        isOverdue: false,
        nextAction: "Review BoQ & approve for MahaIT scrutiny",
        href: "/dashboard/requisitions?status=SUBMITTED_TO_APPROVING_AUTH",
      });
    }
    if (role === "DEPT_NODAL_OFFICER" || role === "MAHAIT_ADMIN") {
      items.push({
        id: "clar-demo-105",
        kind: "CLARIFICATION",
        code: "REQ-2026-105",
        title: "Clarification requested on archival IOPS estimate",
        projectName: `${p1.code} — ${p1.name}`,
        priority: "HIGH",
        status: "MAHAIT_SCRUTINY",
        dueDate: daysAgo(1),
        daysPending: 11,
        isOverdue: true,
        nextAction: "Reply to MahaIT scrutiny remarks & resubmit",
        href: "/dashboard/requisitions?status=MAHAIT_SCRUTINY",
      });
    }
    items.push({
      id: "inv-demo-204",
      kind: "INVOICE_CHECK",
      code: "INV-2026-204",
      title: "Verify monthly cloud invoice vs usage CSV",
      projectName: `${p0.code} — ${p0.name}`,
      priority: "MEDIUM",
      status: "DELIVERY_CONFIRMED",
      dueDate: daysAhead(3),
      daysPending: 6,
      isOverdue: false,
      nextAction: "Verify SKU rates & approve payment advice",
      href: "/dashboard/payments?status=DELIVERY_CONFIRMED",
    });

    const rank: Record<TaskPriority, number> = { CRITICAL: 4, HIGH: 3, MEDIUM: 2, LOW: 1 };
    return items.sort(
      (a, b) => Number(b.isOverdue) - Number(a.isOverdue) || rank[b.priority] - rank[a.priority] || b.daysPending - a.daysPending,
    );
  }

  function logDemoAudit(action: string, entityType: string, entityId: string, actorRole: Role, newState: unknown) {
    ctx.auditLogs.unshift({
      id: nextId("aud"),
      actorEmail: "demo@mahait.gov.in",
      actorRole,
      action,
      entityType,
      entityId,
      newState,
      createdAt: new Date().toISOString(),
    });
  }

  return {
    offices,
    officers,
    postings,
    assignments,
    tasks,
    reassignments,
    handoverItems,
    handle(pathname: string, method: string, body: Record<string, unknown>, role: Role, actorEmail: string): Response | null {
      const ok = (data: unknown) => Response.json({ success: true, data });
      const err = (msg: string, status = 400) => Response.json({ success: false, error: msg }, { status });

      if (pathname === "/api/office/overview" && method === "GET") return ok(buildOverview());
      if (pathname === "/api/office/offices" && method === "GET") {
        return ok({
          offices: offices.map((o) => ({ ...o, memberCount: officers.filter((m) => m.officeId === o.id).length })),
        });
      }
      if (pathname === "/api/office/offices" && method === "POST") {
        const created: OfficeRecord = {
          id: nextId("demo-office"),
          code: String(body.code || "OFF").toUpperCase(),
          name: String(body.name || "New Office"),
          teamName: (body.teamName as string) || null,
          location: (body.location as string) || null,
          departmentId: (body.departmentId as string) || null,
          department:
            body.departmentId === ctx.deptHealth.id
              ? { id: ctx.deptHealth.id, code: ctx.deptHealth.code, name: ctx.deptHealth.name }
              : body.departmentId === ctx.department.id
                ? { id: ctx.department.id, code: ctx.department.code, name: ctx.department.name }
                : null,
          parentOfficeId: (body.parentOfficeId as string) || null,
          isActive: true,
          createdAt: new Date().toISOString(),
        };
        offices.push(created);
        logDemoAudit("OFFICE_CREATED", "Office", created.id, role, { code: created.code, name: created.name });
        return ok({ office: created });
      }
      const postMatch = pathname.match(/^\/api\/office\/officers\/([^/]+)\/postings$/);
      if (postMatch && method === "GET") {
        return ok({ postings: postings.filter((p) => p.userId === postMatch[1]) });
      }
      const xferMatch = pathname.match(/^\/api\/office\/officers\/([^/]+)\/transfer$/);
      if (xferMatch && method === "POST") {
        const officer = officerById(xferMatch[1]);
        if (!officer) return err("Officer not found", 404);
        const effDate = String(body.effectiveDate || new Date().toISOString().slice(0, 10));
        postings.forEach((p) => {
          if (p.userId === officer.id && p.isCurrent) {
            p.isCurrent = false;
            p.endDate = effDate;
          }
        });
        const newOff = officeById(body.officeId as string);
        const newSup = officerById(body.supervisorId as string);
        const newDept = body.departmentId === ctx.deptHealth.id ? ctx.deptHealth : ctx.department;
        const posting: OfficerPostingRecord = {
          id: nextId("post"),
          userId: officer.id,
          officeId: newOff?.id ?? null,
          office: newOff ? { id: newOff.id, code: newOff.code, name: newOff.name, teamName: newOff.teamName } : null,
          departmentId: body.departmentId ? newDept.id : officer.departmentId,
          department: body.departmentId ? { id: newDept.id, code: newDept.code, name: newDept.name } : officer.department,
          designation: String(body.designation || officer.designation),
          portalRole: officer.role,
          supervisorId: newSup?.id ?? null,
          supervisor: newSup ? { id: newSup.id, name: newSup.name, designation: newSup.designation } : null,
          startDate: effDate,
          endDate: null,
          reason: String(body.reason || "Official transfer order"),
          isCurrent: true,
          createdAt: new Date().toISOString(),
        };
        postings.unshift(posting);
        officer.officeId = posting.officeId ?? null;
        officer.designation = posting.designation;
        officer.supervisorId = posting.supervisorId ?? null;
        officer.postingStartDate = effDate;
        logDemoAudit("OFFICER_POSTING_TRANSFERRED", "OfficerPosting", posting.id, role, {
          officer: officer.name,
          office: newOff?.name,
          reason: posting.reason,
        });
        return ok({ posting });
      }
      if (pathname === "/api/office/assignments" && method === "GET") {
        return ok({ assignments: hydrateAssignments() });
      }
      if (pathname === "/api/office/assignments" && method === "POST") {
        const created: ProjectAssignmentRecord = {
          id: nextId("asg"),
          projectId: String(body.projectId || p0.id),
          userId: String(body.userId || "demo-off-1"),
          isLead: Boolean(body.isLead),
          responsibilities: String(body.responsibilities || "Cloud delivery support"),
          allocationPercent: String(body.allocationPercent ?? 25),
          startDate: String(body.startDate || new Date().toISOString().slice(0, 10)),
          endDate: (body.endDate as string) || null,
          milestones: Array.isArray(body.milestones) ? (body.milestones as ProjectAssignmentRecord["milestones"]) : [],
          status: (body.status as ProjectAssignmentRecord["status"]) || "ACTIVE",
        };
        assignments.unshift(created);
        const totalAlloc = activeAllocationFor(created.userId);
        logDemoAudit("PROJECT_ASSIGNMENT_CREATED", "ProjectAssignment", created.id, role, {
          userId: created.userId,
          projectId: created.projectId,
          allocationPercent: created.allocationPercent,
          totalOfficerAllocation: totalAlloc,
        });
        return ok({
          assignment: created,
          totalOfficerAllocation: totalAlloc,
          overAllocatedWarning: totalAlloc > 100,
        });
      }
      const asgPatch = pathname.match(/^\/api\/office\/assignments\/([^/]+)$/);
      if (asgPatch && method === "PATCH") {
        const target = assignments.find((a) => a.id === asgPatch[1]);
        if (!target) return err("Assignment not found", 404);
        if (body.status) target.status = body.status as ProjectAssignmentRecord["status"];
        if (body.allocationPercent !== undefined) target.allocationPercent = String(body.allocationPercent);
        if (body.milestones) target.milestones = body.milestones as ProjectAssignmentRecord["milestones"];
        if (body.isLead !== undefined) target.isLead = Boolean(body.isLead);
        logDemoAudit("PROJECT_ASSIGNMENT_UPDATED", "ProjectAssignment", target.id, role, {
          status: target.status,
          allocationPercent: target.allocationPercent,
        });
        return ok({ assignment: target });
      }
      if (pathname === "/api/office/my-queue" && method === "GET") {
        return ok({ items: buildQueueForRole(role) });
      }
      if (pathname === "/api/office/tasks" && method === "GET") {
        return ok({ tasks: hydrateTasks() });
      }
      if (pathname === "/api/office/tasks" && method === "POST") {
        const created: WorkTaskRecord = {
          id: nextId("tsk"),
          taskNo: `TSK-2026-${tasks.length + 101}`,
          title: String(body.title || "New Task"),
          description: (body.description as string) || null,
          projectId: (body.projectId as string) || null,
          officeId: (body.officeId as string) || null,
          assignedToId: String(body.assignedToId || "demo-off-1"),
          sourceType: (body.sourceType as string) || "MANUAL",
          priority: (body.priority as TaskPriority) || "MEDIUM",
          status: "OPEN",
          dueDate: (body.dueDate as string) || null,
          progressNote: null,
          createdAt: new Date().toISOString(),
        };
        tasks.unshift(created);
        logDemoAudit("WORK_TASK_CREATED", "WorkTask", created.id, role, { taskNo: created.taskNo, title: created.title });
        return ok({ task: created });
      }
      const taskPatch = pathname.match(/^\/api\/office\/tasks\/([^/]+)$/);
      if (taskPatch && method === "PATCH") {
        const target = tasks.find((t) => t.id === taskPatch[1]);
        if (!target) return err("Task not found", 404);
        if (body.status) target.status = body.status as TaskStatus;
        if (body.progressNote !== undefined) target.progressNote = String(body.progressNote);
        if (body.priority) target.priority = body.priority as TaskPriority;
        if (target.status === "COMPLETED") target.completedAt = new Date().toISOString();
        logDemoAudit("WORK_TASK_UPDATED", "WorkTask", target.id, role, { status: target.status, note: target.progressNote });
        return ok({ task: target });
      }
      if (pathname === "/api/office/reassignments" && method === "GET") {
        return ok({ reassignments: hydrateReassignments() });
      }
      if (pathname === "/api/office/reassign" && method === "POST") {
        const entityType = String(body.entityType || "TASK") as "TASK" | "ASSIGNMENT";
        const entityId = String(body.entityId || "");
        const toOfficerId = String(body.toOfficerId || "");
        const reason = String(body.reason || "").trim();
        const effectiveDate = String(body.effectiveDate || new Date().toISOString().slice(0, 10));
        if (reason.length < 8) return err("Provide a clear reason (min 8 characters).");

        let fromOfficerId = "";
        let title = "";
        if (entityType === "TASK") {
          const t = tasks.find((x) => x.id === entityId);
          if (!t) return err("Task not found", 404);
          if (t.assignedToId === toOfficerId) return err("Select a different officer than the current owner.");
          fromOfficerId = t.assignedToId;
          title = `${t.taskNo}: ${t.title}`;
          t.previousOwnerId = fromOfficerId;
          t.assignedToId = toOfficerId;
        } else {
          const a = assignments.find((x) => x.id === entityId);
          if (!a) return err("Assignment not found", 404);
          if (a.userId === toOfficerId) return err("Select a different officer than the current owner.");
          fromOfficerId = a.userId;
          const p = projectById(a.projectId);
          title = `${p?.code || "PROJ"}: ${p?.name || "Assignment"}`;
          a.previousOwnerId = fromOfficerId;
          a.userId = toOfficerId;
        }
        const actor = officers.find((o) => o.email === actorEmail) ?? officers[0];
        const log: WorkReassignmentRecord = {
          id: nextId("reasg"),
          entityType,
          entityId,
          title,
          fromOfficerId,
          toOfficerId,
          reason,
          effectiveDate,
          reassignedById: actor.id,
          createdAt: new Date().toISOString(),
        };
        reassignments.unshift(log);
        logDemoAudit("WORK_REASSIGNED", entityType, entityId, role, { fromOfficerId, toOfficerId, reason, effectiveDate });
        return ok({ reassignment: log });
      }
      if (pathname === "/api/office/audit" && method === "GET") {
        return ok({ logs: ctx.auditLogs });
      }
      if (pathname === "/api/office/handover" && method === "GET") {
        return ok({ items: handoverItems });
      }
      if (pathname === "/api/office/handover" && method === "POST") {
        const created: HandoverItemRecord = {
          id: nextId("ho"),
          code: String(body.code || `HO-${handoverItems.length + 1}`).toUpperCase(),
          category: (body.category as HandoverCategory) || "ISSUE",
          title: String(body.title || "Handover item"),
          module: (body.module as string) || "General",
          owner: (body.owner as string) || "PMO",
          severity: (body.severity as string) || null,
          status: "PENDING",
          notes: (body.notes as string) || "",
          updatedAt: new Date().toISOString(),
        };
        handoverItems.unshift(created);
        logDemoAudit("HANDOVER_ITEM_CREATED", "HandoverItem", created.id, role, created);
        return ok({ item: created });
      }
      const hoPatch = pathname.match(/^\/api\/office\/handover\/([^/]+)$/);
      if (hoPatch && method === "PATCH") {
        const item = handoverItems.find((x) => x.id === hoPatch[1]);
        if (!item) return err("Handover item not found", 404);
        if (body.status === "SIGNED_OFF" && role !== "MAHAIT_ADMIN") {
          return err("Only MahaIT Admin can record final sign-off.", 403);
        }
        if (body.status) item.status = body.status as HandoverStatus;
        if (body.notes !== undefined) item.notes = String(body.notes);
        if (body.status === "SIGNED_OFF") {
          item.signedOffAt = new Date().toISOString();
          item.signedOffBy = { id: "demo-off-5", name: "Vikram Shinde", email: actorEmail };
        }
        item.updatedAt = new Date().toISOString();
        logDemoAudit(
          body.status === "SIGNED_OFF" ? "HANDOVER_SIGNED_OFF" : "HANDOVER_ITEM_UPDATED",
          "HandoverItem",
          item.id,
          role,
          { status: item.status, notes: item.notes },
        );
        return ok({ item });
      }
      return null;
    },
  };
}
