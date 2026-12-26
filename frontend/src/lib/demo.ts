import type {
  AuthUser,
  Role,
  RequisitionRecord,
  InvoiceRecord,
  WorkOrderRecord,
  AuditLogRecord,
} from "@/types/portal";
import { computeInvoicePreview } from "./utils";
import {
  DEMO_PERMISSIONS,
  createDemoRbacStore,
  getDemoPermissionsForRole,
} from "./demoRbac";

// Public sample credentials only. No tokens or live data are used by this adapter.
export const demoPassword = "111111";
export const demoAccounts: Record<Role, string> = {
  DEPT_NODAL_OFFICER: "nodal@mahait.gov.in",
  DEPT_APPROVING_AUTH: "approving@mahait.gov.in",
  CSP_PROVIDER: "csp@cloudpartner.in",
  MAHAIT_REVIEWER: "reviewer@mahait.gov.in",
  MAHAIT_FINANCE: "finance@mahait.gov.in",
  MAHAIT_ADMIN: "admin@mahait.gov.in",
  AUDITOR: "auditor@mahait.gov.in",
};
const storageKey = "mahait.sample.role";
let sample: ReturnType<typeof createSample> | undefined;
export function demoRole(email: string) {
  if (process.env.NEXT_PUBLIC_DISABLE_DEMO === "true") return undefined;
  return (Object.keys(demoAccounts) as Role[]).find(
    (role) => demoAccounts[role] === email.toLowerCase(),
  );
}
export function startDemo(role: Role) {
  sample = createSample(role);
  sessionStorage.setItem(storageKey, role);
}
export function currentDemo() {
  if (process.env.NEXT_PUBLIC_DISABLE_DEMO === "true") return null;
  if (typeof window === "undefined" || typeof sessionStorage === "undefined")
    return;
  const role = sessionStorage.getItem(storageKey) as Role | null;
  if (!role || !Object.prototype.hasOwnProperty.call(demoAccounts, role))
    return;
  if (!sample || sample.user.role !== role) sample = createSample(role);
  return sample;
}
function ok(data: unknown) {
  return Response.json({ success: true, data });
}
function unavailable() {
  return Response.json(
    {
      success: false,
      error: "This action is unavailable in the sample workspace.",
    },
    { status: 403 },
  );
}

function createSample(role: Role) {
  const createdAt = new Date().toISOString();
  const department = {
    id: "demo-dept",
    name: "Sample Services Department",
    code: "SSD",
    status: "APPROVED",
    allocatedBudget: "2000000",
    createdAt,
    updatedAt: createdAt,
  };
  const project = {
    id: "demo-project",
    name: "Citizen Service Centre",
    code: "CSC",
    department,
    departmentId: department.id,
    sanctionedBudget: "1000000",
    utilizedBudget: "118000",
    status: "APPROVED",
    createdAt,
    updatedAt: createdAt,
  };
  const cloudProvider = {
    id: "demo-provider",
    code: "SCP",
    name: "Sample Cloud",
    meityEmpanelmentNo: "DEMO-01",
    contactEmail: "demo@example.org",
    contactPhone: "",
    status: "APPROVED",
    createdAt,
    updatedAt: createdAt,
  };
  const cloudProvider2 = {
    id: "demo-provider-2",
    code: "BSC",
    name: "Bharat Sovereign Cloud",
    meityEmpanelmentNo: "DEMO-02",
    contactEmail: "quotes@bharatcloud.in",
    contactPhone: "",
    status: "APPROVED",
    createdAt,
    updatedAt: createdAt,
  };
  let user: AuthUser = {
    id: "demo-" + role,
    name: "Demo User",
    email: demoAccounts[role],
    role,
    departmentId: null,
    cloudProviderId: null,
    permissions: getDemoPermissionsForRole(role),
    dynamicRoles: [],
  };
  const rbacStore = createDemoRbacStore();
  if (role.startsWith("DEPT_"))
    Object.assign(user, { department, departmentId: department.id });
  if (role === "CSP_PROVIDER")
    Object.assign(user, { cloudProvider, cloudProviderId: cloudProvider.id });
  const rate = {
    id: "demo-rate",
    cloudProviderId: cloudProvider.id,
    serviceCategory: "Compute",
    serviceName: "Compute instance",
    skuCode: "CPU-01",
    unit: "month",
    unitRate: "10000",
    currency: "INR",
    gstPercent: "18",
    isApproved: true,
    createdAt,
    updatedAt: createdAt,
  };
  const base = {
    department,
    departmentId: department.id,
    project,
    projectId: project.id,
    cloudProvider,
    cloudProviderId: cloudProvider.id,
    requestedById: "demo-nodal",
    title: "Service centre hosting",
    durationMonths: 10,
    lineItems: [{ ...rate, quantity: 1, monthlyCost: "10000" }],
    estimatedMonthlyCost: "10000",
    totalEstimatedCost: "100000",
    gstAmount: "18000",
    grandTotal: "118000",
    createdAt,
  };
  const requisitions: RequisitionRecord[] = (
    [
      "SUBMITTED_TO_APPROVING_AUTH",
      "RECOMMENDED_TO_CSP",
      "QUOTATION_SUBMITTED",
      "WORK_ORDER_ISSUED",
    ] as const
  ).map((status, i) => ({
    ...base,
    status,
    id: "demo-req-" + i,
    requisitionNo: "SAMPLE-" + (i + 1),
    quotations:
      status === "RECOMMENDED_TO_CSP"
        ? [
            {
              id: "demo-qt-req1-1",
              requisitionId: "demo-req-1",
              cloudProviderId: cloudProvider.id,
              cloudProvider,
              status: "REQUESTED",
              recommendedAt: createdAt,
            },
            {
              id: "demo-qt-req1-2",
              requisitionId: "demo-req-1",
              cloudProviderId: cloudProvider2.id,
              cloudProvider: cloudProvider2,
              status: "REQUESTED",
              recommendedAt: createdAt,
            },
          ]
        : status === "QUOTATION_SUBMITTED"
          ? [
              {
                id: "demo-qt-req2-1",
                requisitionId: "demo-req-2",
                cloudProviderId: cloudProvider.id,
                cloudProvider,
                quotationNo: "QT-SCP-101",
                status: "SUBMITTED",
                monthlyCost: "9500.00",
                totalCost: "95000.00",
                gstAmount: "17100.00",
                grandTotal: "112100.00",
                validUntil: new Date(Date.now() + 30 * 86400000).toISOString(),
                remarks: "Includes 99.95% uptime SLA and managed backups.",
                recommendedAt: createdAt,
                submittedAt: createdAt,
              },
              {
                id: "demo-qt-req2-2",
                requisitionId: "demo-req-2",
                cloudProviderId: cloudProvider2.id,
                cloudProvider: cloudProvider2,
                quotationNo: "QT-BSC-204",
                status: "SUBMITTED",
                monthlyCost: "8900.00",
                totalCost: "89000.00",
                gstAmount: "16020.00",
                grandTotal: "105020.00",
                validUntil: new Date(Date.now() + 30 * 86400000).toISOString(),
                remarks: "Sovereign Tier-IV data centre in Navi Mumbai.",
                recommendedAt: createdAt,
                submittedAt: createdAt,
              },
            ]
          : [],
  }));
  const workOrders: WorkOrderRecord[] = [];
  function issue(req: RequisitionRecord) {
    const order = {
      id: "demo-wo-" + req.id,
      workOrderNo: "WO-" + req.requisitionNo,
      requisitionId: req.id,
      requisition: { ...req },
      cloudProvider,
      cloudProviderId: cloudProvider.id,
      sanctionedAmount: req.totalEstimatedCost,
      gstAmount: req.gstAmount,
      totalContractValue: req.grandTotal,
      validFrom: createdAt,
      validTo: new Date(Date.now() + 300 * 86400000).toISOString(),
      issuedAt: createdAt,
    };
    workOrders.unshift(order);
    req.workOrder = order;
    req.status = "WORK_ORDER_ISSUED";
  }
  issue(requisitions[3]);
  const invoices: InvoiceRecord[] = (
    [
      "INVOICE_SUBMITTED",
      "MATCHED",
      "APPROVED_FOR_PAYMENT",
      "DEPT_PAID_TO_MAHAIT",
    ] as const
  ).map((status, i) => ({
    id: "demo-inv-" + i,
    invoiceNo: "INV-SAMPLE-" + (i + 1),
    workOrder: workOrders[0],
    workOrderId: workOrders[0].id,
    cloudProvider,
    cloudProviderId: cloudProvider.id,
    billingPeriodStart: createdAt,
    billingPeriodEnd: createdAt,
    createdAt,
    status,
    ...computeInvoicePreview(10000),
  }));
  const projects = [project],
    departments = [department],
    providers = [cloudProvider, cloudProvider2];
  const auditLogs: AuditLogRecord[] = [
    {
      id: "demo-log",
      actorEmail: user.email,
      actorRole: role,
      action: "DEMO_STARTED",
      entityType: "Sample",
      entityId: user.id,
      createdAt,
    },
  ];
  const tickets: Record<string, unknown>[] = [];
  const usage: Record<string, unknown>[] = [];
  const users = Object.entries(demoAccounts).map(([role, email]) => ({
    id: email,
    name: "Demo User",
    email,
    role,
    isActive: true,
  }));
  function respond(input: string, init: RequestInit) {
    const { pathname, searchParams: params } = new URL(
      input,
      "https://sample.invalid",
    );
    const [, , resource, id, step] = pathname.split("/");
    if (pathname === "/api/auth/logout") {
      sessionStorage.removeItem(storageKey);
      sample = undefined;
      return ok({ loggedOut: true });
    }
    if (pathname === "/api/auth/me") return ok({ user });
    if (resource === "rbac") {
      const method = (init.method ?? "GET").toUpperCase();
      if (method === "GET" && id === "permissions") {
        return ok({ permissions: DEMO_PERMISSIONS });
      }
      if (method === "GET" && id === "roles") {
        return ok({ roles: rbacStore.roles });
      }
      if (method === "POST" && id === "seed") {
        return ok({
          permissionsCount: DEMO_PERMISSIONS.length,
          rolesCount: rbacStore.roles.length,
        });
      }
      if (method === "POST" && id === "roles") {
        const body =
          typeof init.body === "string" ? JSON.parse(init.body) : {};
        const created = {
          id: "demo-role-" + crypto.randomUUID().slice(0, 8),
          code: String(body.code || "CUSTOM_ROLE").toUpperCase(),
          name: String(body.name || "Custom Role"),
          description: body.description ?? null,
          scope: body.scope ?? "DEPARTMENT",
          departmentId: body.departmentId ?? null,
          department: body.departmentId
            ? { id: department.id, code: "AGRI", name: "Agriculture Department" }
            : null,
          isSystem: false,
          isActive: true,
          activeUsersCount: 0,
          permissions: Array.isArray(body.permissionKeys)
            ? body.permissionKeys
            : [],
          createdAt,
        };
        rbacStore.roles.push(created);
        return ok({ role: created });
      }
      if (method === "PATCH" && id === "roles" && step) {
        const body =
          typeof init.body === "string" ? JSON.parse(init.body) : {};
        const target = rbacStore.roles.find((r) => r.id === step);
        if (!target) return unavailable();
        if (body.name !== undefined) target.name = body.name;
        if (body.description !== undefined) target.description = body.description;
        if (body.isActive !== undefined) target.isActive = body.isActive;
        if (Array.isArray(body.permissionKeys))
          target.permissions = body.permissionKeys;
        return ok({ role: target });
      }
      if (method === "POST" && id === "users") {
        const body =
          typeof init.body === "string" ? JSON.parse(init.body) : {};
        return ok({
          userId: step,
          assignedRoles: rbacStore.roles.filter((r) =>
            (body.roleIds ?? []).includes(r.id),
          ),
        });
      }
    }
    if (resource === "invites") {
      const method = (init.method ?? "GET").toUpperCase();
      if (method === "GET" && !id) {
        return ok({ invites: rbacStore.invites });
      }
      if (method === "POST" && !id) {
        const body =
          typeof init.body === "string" ? JSON.parse(init.body) : {};
        const assigned = rbacStore.roles.filter((r) =>
          (body.roleIds ?? []).includes(r.id),
        );
        const token = "demo_" + crypto.randomUUID().replace(/-/g, "");
        const inv = {
          id: "inv-" + crypto.randomUUID().slice(0, 8),
          email: String(body.email || "user@maharashtra.gov.in"),
          name: String(body.name || "Invited Officer"),
          designation: body.designation ?? null,
          scope: body.scope ?? "DEPARTMENT",
          departmentId: body.departmentId ?? null,
          department: body.departmentId
            ? { id: department.id, code: "AGRI", name: "Agriculture Department" }
            : null,
          roles: assigned.map((r) => ({
            id: r.id,
            code: r.code,
            name: r.name,
            scope: r.scope,
          })),
          expiresAt: new Date(Date.now() + 48 * 3600 * 1000).toISOString(),
          acceptedAt: null,
          revokedAt: null,
          createdAt,
        };
        rbacStore.invites.unshift(inv);
        return ok({
          invite: {
            ...inv,
            organizationName: inv.department?.name ?? "MahaIT Platform",
          },
          deliveredVia: "PREVIEW",
          inviteUrl: `${window.location.origin}/accept-invite?token=${token}`,
        });
      }
      if (method === "DELETE" && id) {
        const target = rbacStore.invites.find((i) => i.id === id);
        if (target) target.revokedAt = new Date().toISOString();
        return ok({ revoked: true });
      }
    }
    if ((init.method ?? "GET") !== "GET") {
      if (typeof init.body !== "string" || !init.body.startsWith("{"))
        return unavailable();
      const body = JSON.parse(init.body);
      const newId = "demo-" + crypto.randomUUID();
      let result = {};
      if (pathname === "/api/users/me")
        Object.assign(user, {
          name: body.name,
          designation: body.designation,
          phone: body.phone,
        });
      else if (resource === "tickets" || resource === "usage") {
        const rows = resource === "tickets" ? tickets : usage;
        if (id) {
          const item = rows.find((x) => x.id === id);
          if (!item) return unavailable();
          Object.assign(item, body);
        } else {
          const workOrder = workOrders.find((o) => o.id === body.workOrderId);
          if (!workOrder) return unavailable();
          const items = body.items?.map(
            (x: { skuCode: string; quantity: string }) => ({
              ...x,
              amount: String(Number(x.quantity) * Number(rate.unitRate)),
            }),
          );
          rows.unshift({
            ...body,
            workOrder,
            items,
            amount: items?.reduce(
              (v: number, i: { amount: string }) => v + Number(i.amount),
              0,
            ),
            id: newId,
          });
        }
      } else if (resource === "requisitions" && !id) {
        const monthly = body.lineItems.reduce(
          (sum: number, item: { quantity: number; unitRate: string }) =>
            sum + item.quantity * Number(item.unitRate),
          0,
        );
        const total = monthly * body.durationMonths;
        const req = {
          ...base,
          ...body,
          id: newId,
          requisitionNo: "SAMPLE-" + (requisitions.length + 1),
          status: body.submitImmediately
            ? "SUBMITTED_TO_APPROVING_AUTH"
            : "DRAFT",
          estimatedMonthlyCost: String(monthly),
          totalEstimatedCost: String(total),
          gstAmount: (total * 0.18).toFixed(2),
          grandTotal: (total * 1.18).toFixed(2),
        };
        requisitions.unshift(req);
        result = { requisition: req };
      } else if (resource === "requisitions") {
        const req = requisitions.find((r) => r.id === id);
        if (!req) return unavailable();
        if (step === "sanction") {
          issue(req);
        } else if (step === "recommend-csp") {
          const ids: string[] = Array.isArray(body.cloudProviderIds)
            ? body.cloudProviderIds
            : [];
          if (!ids.length) return unavailable();
          req.quotations = req.quotations ?? [];
          for (const pid of ids) {
            const p = providers.find((x) => x.id === pid);
            if (!p) continue;
            if (!req.quotations.some((q) => q.cloudProviderId === pid)) {
              req.quotations.push({
                id: "demo-qt-" + crypto.randomUUID().slice(0, 8),
                requisitionId: req.id,
                cloudProviderId: pid,
                cloudProvider: p,
                status: "REQUESTED",
                recommendedAt: new Date().toISOString(),
              });
            }
          }
          if (req.status !== "QUOTATION_SUBMITTED") {
            req.status = "RECOMMENDED_TO_CSP";
          }
          if (body.scrutinyRemarks) req.scrutinyRemarks = body.scrutinyRemarks;
          result = { requisition: req };
        } else if (step === "quotations") {
          const parts = pathname.split("/");
          const qId = parts[5];
          const sub = parts[6];
          if (qId && sub === "decision") {
            const quote = req.quotations?.find((q) => q.id === qId);
            if (!quote) return unavailable();
            if (body.decision === "ACCEPT") {
              quote.status = "ACCEPTED";
              quote.decidedAt = new Date().toISOString();
              quote.decisionRemarks = body.remarks ?? null;
              for (const other of req.quotations ?? []) {
                if (other.id !== qId && other.status !== "ACCEPTED") {
                  other.status = "REJECTED";
                  other.decisionRemarks = "Another quotation was accepted.";
                }
              }
              req.status = "QUOTATION_ACCEPTED";
              if (quote.cloudProvider) req.cloudProvider = quote.cloudProvider;
              req.cloudProviderId = quote.cloudProviderId;
              req.estimatedMonthlyCost = quote.monthlyCost || req.estimatedMonthlyCost;
              req.totalEstimatedCost = quote.totalCost || req.totalEstimatedCost;
              req.gstAmount = quote.gstAmount || req.gstAmount;
              req.grandTotal = quote.grandTotal || req.grandTotal;
              if (body.remarks) req.scrutinyRemarks = body.remarks;
            } else {
              quote.status = "REJECTED";
              quote.decidedAt = new Date().toISOString();
              quote.decisionRemarks = body.remarks ?? null;
            }
            result = { requisition: req, quotation: quote };
          } else {
            // CSP submits quotation
            const invite = req.quotations?.find(
              (q) => q.cloudProviderId === user.cloudProviderId,
            );
            if (!invite) return unavailable();
            const monthly = Number(body.monthlyCost || 0);
            const total = monthly * req.durationMonths;
            const gst = total * 0.18;
            const grand = total + gst;
            Object.assign(invite, {
              quotationNo:
                body.quotationNo ||
                "QT-" + crypto.randomUUID().slice(0, 6).toUpperCase(),
              status: "SUBMITTED",
              monthlyCost: monthly.toFixed(2),
              totalCost: total.toFixed(2),
              gstAmount: gst.toFixed(2),
              grandTotal: grand.toFixed(2),
              validUntil: body.validUntil || null,
              remarks: body.remarks || null,
              submittedAt: new Date().toISOString(),
            });
            req.status = "QUOTATION_SUBMITTED";
            result = { quotation: invite };
          }
        } else {
          const states: Record<string, RequisitionRecord["status"]> = {
            SUBMIT: "SUBMITTED_TO_APPROVING_AUTH",
            DEPT_APPROVE: "DEPT_APPROVED",
            REJECT: "REJECTED",
            REJECTED: "REJECTED",
            TECH_APPROVED: "TECH_APPROVED",
            TECH_CLARIFICATION: "MAHAIT_SCRUTINY",
          };
          const next = states[body.action ?? body.decision];
          if (!next) return unavailable();
          req.status = next;
          req.scrutinyRemarks = body.scrutinyRemarks;
        }
      } else if (resource === "invoices" && !id) {
        invoices.unshift({
          ...body,
          ...computeInvoicePreview(body.baseAmount),
          id: newId,
          createdAt,
          cloudProvider,
          cloudProviderId: cloudProvider.id,
          workOrder: workOrders.find((w) => w.id === body.workOrderId),
          status: "INVOICE_SUBMITTED",
        });
      } else if (resource === "invoices") {
        const invoice = invoices.find((i) => i.id === id);
        if (!invoice) return unavailable();
        const states: Record<string, InvoiceRecord["status"]> = {
          CONFIRM_RECEIPT: "DELIVERY_CONFIRMED",
          RESUBMIT: "INVOICE_SUBMITTED",
          MATCH_RATES: "MATCHED",
          APPROVE_DELIVERY: "APPROVED_FOR_PAYMENT",
          DISPUTE: "DISPUTED",
          "leg1-remittance": "DEPT_PAID_TO_MAHAIT",
          DISBURSE: "MAHAIT_DISBURSED_TO_CSP",
        };
        const status = states[body.action ?? step];
        if (!status) return unavailable();
        Object.assign(
          invoice,
          body,
          { status },
          status === "APPROVED_FOR_PAYMENT"
            ? { adviceNo: "ADV-" + invoice.invoiceNo }
            : {},
        );
      } else if (step === "verify") {
        const entry = [...departments, ...projects, ...providers].find(
          (v) => v.id === id,
        );
        if (!entry) return unavailable();
        entry.status = body.status;
        entry.updatedAt = new Date().toISOString();
      } else if (step === "rate-cards" && typeof body.isApproved === "boolean") {
        rate.isApproved = body.isApproved;
        rate.updatedAt = new Date().toISOString();
      } else if (pathname === "/api/departments") {
        const nowIso = new Date().toISOString();
        departments.unshift({
          ...body,
          id: newId,
          createdAt: nowIso,
          updatedAt: nowIso,
          status: "PENDING",
        });
      } else if (pathname === "/api/projects") {
        const nowIso = new Date().toISOString();
        const linkedDept =
          departments.find((d) => d.id === body.departmentId) ?? department;
        projects.unshift({
          ...body,
          id: newId,
          createdAt: nowIso,
          updatedAt: nowIso,
          department: linkedDept,
          status: "PENDING",
          utilizedBudget: "0",
        });
      } else if (pathname === "/api/providers/onboard") {
        const nowIso = new Date().toISOString();
        providers.unshift({
          ...body,
          id: newId,
          createdAt: nowIso,
          updatedAt: nowIso,
          status: "PENDING",
        });
      } else return unavailable();
      auditLogs.unshift({
        id: newId,
        actorEmail: user.email,
        actorRole: role,
        action: body.action ?? body.decision ?? step ?? "SAVE",
        entityType: resource,
        entityId: id ?? newId,
        createdAt: new Date().toISOString(),
      });
      return ok(result);
    }
    const pendingInvoices = invoices.filter(
      (i) => i.status !== "MAHAIT_DISBURSED_TO_CSP",
    );
    if (resource === "requisitions" && id)
      return ok({
        auditLogs: auditLogs.filter(
          (a) => a.entityId === id && a.entityType === "requisitions",
        ),
      });
    if (pathname === "/api/dashboard/summary") {
      function counts(rows: { status: string }[]) {
        const totals: Record<string, number> = {};
        for (const row of rows)
          totals[row.status] = (totals[row.status] ?? 0) + 1;
        return totals;
      }
      const first = pendingInvoices.filter(
        (i) => i.status === "APPROVED_FOR_PAYMENT",
      );
      const second = pendingInvoices.filter(
        (i) => i.status === "DEPT_PAID_TO_MAHAIT",
      );
      return ok({
        invoiceCounts: counts(invoices),
        requestCounts: counts(requisitions),
        projects,
        requisitions: requisitions.slice(0, 4),
        totalSanctionedBudget: project.sanctionedBudget,
        utilizedBudget: project.utilizedBudget,
        activeRequisitions: requisitions.filter((r) => r.status !== "REJECTED")
          .length,
        issuedWorkOrders: workOrders.length,
        pendingLeg1Count: first.length,
        pendingLeg1Amount: first.reduce((s, i) => s + Number(i.grossAmount), 0),
        pendingLeg2Amount: second.reduce(
          (s, i) => s + Number(i.netPayableToCsp),
          0,
        ),
        totalDisbursed: invoices.reduce(
          (s, i) => s + Number(i.mahaitDisbursedAmount ?? 0),
          0,
        ),
      });
    }
    if (pathname === "/api/reports/pending-payments") {
      const band = (item: InvoiceRecord) => {
        const days = Math.floor(
          (Date.now() - Date.parse(item.createdAt)) / 86400000,
        );
        return days <= 15
          ? "0_15"
          : days <= 30
            ? "16_30"
            : days <= 60
              ? "31_60"
              : "60_PLUS";
      };
      if (params.get("view") === "buckets")
        return ok(
          Object.fromEntries(
            ["0_15", "16_30", "31_60", "60_PLUS"].map((key) => [
              key,
              pendingInvoices.filter((item) => band(item) === key).length,
            ]),
          ),
        );
      const q = params.get("q")?.toLowerCase() ?? "";
      return ok({
        pendingInvoices: pendingInvoices.filter(
          (item) =>
            (!params.has("bucket") || band(item) === params.get("bucket")) &&
            [
              item.invoiceNo,
              item.workOrder?.workOrderNo,
              item.cloudProvider?.name,
            ].some((name) => name?.toLowerCase().includes(q)),
        ),
      });
    }
    if (resource === "providers" && step === "rate-cards")
      return ok({
        rateCards: params.has("approvedOnly") && !rate.isApproved ? [] : [rate],
      });
    if (pathname === "/api/office/overview") {
      const sampleOfficers = [
        {
          id: "demo-off-1",
          name: "Rajesh Kulkarni",
          email: "nodal@mahait.gov.in",
          designation: "Department Nodal Officer (IT)",
          phone: "+91 98201 11223",
          role: "DEPT_NODAL_OFFICER",
          isActive: true,
          departmentId: department.id,
          department,
          createdAt,
          metrics: {
            activeRequisitions: 4,
            pendingActions: 2,
            pendingRequisitionActions: 1,
            pendingInvoiceActions: 1,
            pendingInvoices: 1,
            activeProjects: 2,
            totalProjects: 2,
            issuedWorkOrders: 3,
          },
          workload: { score: 18, capacityPercent: 72, level: "HEAVY" },
          projects: [
            project,
            {
              id: "demo-proj-2",
              code: "DMS-02",
              name: "Document Management System",
              status: "APPROVED",
              sanctionedBudget: "800000",
              utilizedBudget: "240000",
              validUntil: new Date(Date.now() + 240 * 86400000).toISOString(),
            },
          ],
        },
        {
          id: "demo-off-2",
          name: "Sunita Deshmukh",
          email: "approving@mahait.gov.in",
          designation: "Joint Secretary (Approving Authority)",
          phone: "+91 98204 55678",
          role: "DEPT_APPROVING_AUTH",
          isActive: true,
          departmentId: department.id,
          department,
          createdAt,
          metrics: {
            activeRequisitions: 3,
            pendingActions: 4,
            pendingRequisitionActions: 2,
            pendingInvoiceActions: 2,
            pendingInvoices: 2,
            activeProjects: 2,
            totalProjects: 2,
            issuedWorkOrders: 5,
          },
          workload: { score: 24, capacityPercent: 96, level: "OVERLOADED" },
          projects: [
            project,
            {
              id: "demo-proj-2",
              code: "DMS-02",
              name: "Document Management System",
              status: "APPROVED",
              sanctionedBudget: "800000",
              utilizedBudget: "240000",
              validUntil: new Date(Date.now() + 240 * 86400000).toISOString(),
            },
          ],
        },
        {
          id: "demo-off-3",
          name: "Amit Joshi",
          email: "reviewer@mahait.gov.in",
          designation: "Senior Cloud Technical Reviewer",
          phone: "+91 98192 33445",
          role: "MAHAIT_REVIEWER",
          isActive: true,
          departmentId: null,
          department: null,
          createdAt,
          metrics: {
            activeRequisitions: 2,
            pendingActions: 2,
            pendingRequisitionActions: 1,
            pendingInvoiceActions: 1,
            pendingInvoices: 1,
            activeProjects: 2,
            totalProjects: 2,
            issuedWorkOrders: 4,
          },
          workload: { score: 14, capacityPercent: 56, level: "HEAVY" },
          projects: [project],
        },
        {
          id: "demo-off-4",
          name: "Priya Patil",
          email: "finance@mahait.gov.in",
          designation: "Accounts & Treasury Officer",
          phone: "+91 98210 77889",
          role: "MAHAIT_FINANCE",
          isActive: true,
          departmentId: null,
          department: null,
          createdAt,
          metrics: {
            activeRequisitions: 0,
            pendingActions: 1,
            pendingRequisitionActions: 0,
            pendingInvoiceActions: 1,
            pendingInvoices: 1,
            activeProjects: 1,
            totalProjects: 1,
            issuedWorkOrders: 3,
          },
          workload: { score: 6, capacityPercent: 24, level: "BALANCED" },
          projects: [project],
        },
        {
          id: "demo-off-5",
          name: "Vikram Shinde",
          email: "admin@mahait.gov.in",
          designation: "System Administrator (MahaIT)",
          phone: "+91 98222 99001",
          role: "MAHAIT_ADMIN",
          isActive: true,
          departmentId: null,
          department: null,
          createdAt,
          metrics: {
            activeRequisitions: 0,
            pendingActions: 0,
            pendingRequisitionActions: 0,
            pendingInvoiceActions: 0,
            pendingInvoices: 0,
            activeProjects: 2,
            totalProjects: 2,
            issuedWorkOrders: 0,
          },
          workload: { score: 2, capacityPercent: 8, level: "LIGHT" },
          projects: [project],
        },
      ];
      return ok({
        summary: {
          totalOfficers: sampleOfficers.length,
          activeOfficers: sampleOfficers.filter((o) => o.isActive).length,
          totalDepartments: 1,
          totalProjects: 2,
          activeProjects: 2,
          totalPendingActions: sampleOfficers.reduce(
            (sum, o) => sum + o.metrics.pendingActions,
            0,
          ),
          overloadedOfficers: sampleOfficers.filter(
            (o) => o.workload.level === "OVERLOADED",
          ).length,
          heavyOfficers: sampleOfficers.filter(
            (o) => o.workload.level === "HEAVY",
          ).length,
        },
        departments: [department],
        officers: sampleOfficers,
      });
    }
    if (pathname === "/api/analytics")
      return ok({
        rows: [
          {
            project: project.name,
            code: project.code,
            provider: cloudProvider.name,
            department: department.name,
            committed: workOrders.reduce(
              (v, o) => v + Number(o.totalContractValue),
              0,
            ),
            used: usage.reduce((v, o) => v + Number(o.amount), 0),
            billed: invoices.reduce((v, i) => v + Number(i.grossAmount), 0),
            paid: invoices.reduce(
              (v, i) => v + Number(i.mahaitDisbursedAmount ?? 0),
              0,
            ),
            pending: pendingInvoices.length,
            idle: usage.filter((r) => !r.amount).length,
          },
        ],
      });
    const lists = {
      usage,
      tickets,
      users,
      departments,
      projects,
      providers,
      requisitions,
      workOrders,
      invoices,
      auditLogs,
    };
    const key =
      resource === "work-orders"
        ? "workOrders"
        : resource === "audit-logs"
          ? "auditLogs"
          : resource;
    if (!Object.prototype.hasOwnProperty.call(lists, key)) return unavailable();
    const rows = lists[key as keyof typeof lists]
      .filter((row) => {
        if (
          params.has("status") &&
          (!("status" in row) || row.status !== params.get("status"))
        )
          return false;
        const text = JSON.stringify(row).toLowerCase();
        return ["q", "action", "entitySearch"].every((param) =>
          text.includes((params.get(param) ?? "").toLowerCase()),
        );
      })
      .map((row) => {
        if (key === "requisitions" && user.role === "CSP_PROVIDER") {
          const r = row as RequisitionRecord;
          return {
            ...r,
            quotations: (r.quotations ?? []).filter(
              (q) => q.cloudProviderId === user.cloudProviderId,
            ),
          };
        }
        return row;
      });
    const limit = Number(params.get("limit")) || rows.length || 1;
    const page = Number(params.get("page")) || 1;
    return ok({
      [key]: rows.slice((page - 1) * limit, page * limit),
      pagination: {
        totalPages: Math.ceil(rows.length / limit),
        hasMore: page * limit < rows.length,
      },
    });
  }
  return {
    get user() {
      return user;
    },
    respond,
    switchRole(next: Role) {
      role = next;
      user = { ...createSample(next).user };
      sessionStorage.setItem(storageKey, next);
      return user;
    },
  };
}
