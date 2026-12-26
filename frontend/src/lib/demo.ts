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
  const now = Date.now();
  const daysAgo = (d: number) => new Date(now - d * 86400000).toISOString();
  const daysAhead = (d: number) => new Date(now + d * 86400000).toISOString();
  const createdAt = daysAgo(45);

  const department = {
    id: "demo-dept",
    name: "Information Technology Department",
    nameMr: "माहिती तंत्रज्ञान विभाग",
    code: "DIT",
    gstin: "27AAAGM0001A1Z5",
    tan: "MUMM00123A",
    nodalOfficerEmail: "nodal.dit@maharashtra.gov.in",
    status: "APPROVED" as const,
    allocatedBudget: "15000000",
    createdAt: daysAgo(90),
    updatedAt: daysAgo(80),
  };
  const deptHealth = {
    id: "demo-dept-2",
    name: "Public Health & Family Welfare",
    nameMr: "सार्वजनिक आरोग्य व कुटुंब कल्याण विभाग",
    code: "PHFW",
    gstin: "27AAAGM0042B1Z2",
    tan: "MUMM04218C",
    nodalOfficerEmail: "nodal.health@maharashtra.gov.in",
    status: "APPROVED" as const,
    allocatedBudget: "12000000",
    createdAt: daysAgo(75),
    updatedAt: daysAgo(62),
  };
  const deptAgri = {
    id: "demo-dept-3",
    name: "Agriculture & Farmers Welfare",
    nameMr: "कृषी व शेतकरी कल्याण विभाग",
    code: "AGRI",
    gstin: "27AAAGM0088C1Z9",
    tan: "PUNE08812D",
    nodalOfficerEmail: "nodal.agri@maharashtra.gov.in",
    status: "PENDING" as const,
    allocatedBudget: "8500000",
    createdAt: daysAgo(6),
    updatedAt: daysAgo(6),
  };
  const deptUrban = {
    id: "demo-dept-4",
    name: "Urban Development Department",
    nameMr: "नगर विकास विभाग",
    code: "UDD",
    gstin: "27AAAGM0105D1Z4",
    tan: "MUMM10544E",
    nodalOfficerEmail: "nodal.udd@maharashtra.gov.in",
    status: "UNDER_REVIEW" as const,
    allocatedBudget: "9500000",
    createdAt: daysAgo(3),
    updatedAt: daysAgo(2),
  };

  const project = {
    id: "demo-project",
    name: "Aaple Sarkar Citizen Portal",
    nameMr: "आपले सरकार नागरिक पोर्टल",
    code: "ASCP-01",
    ddoCode: "DDO-1012",
    budgetHead: "2052-00-090-01",
    validUntil: daysAhead(320),
    department,
    departmentId: department.id,
    sanctionedBudget: "6000000",
    utilizedBudget: "2124000",
    status: "APPROVED" as const,
    createdAt: daysAgo(85),
    updatedAt: daysAgo(70),
  };
  const projHealth = {
    id: "demo-proj-2",
    name: "MahaArogya HMIS Cloud",
    nameMr: "महाआरोग्य रुग्णालय प्रणाली",
    code: "HMIS-02",
    ddoCode: "DDO-2045",
    budgetHead: "2210-01-110-04",
    validUntil: daysAhead(245),
    department: deptHealth,
    departmentId: deptHealth.id,
    sanctionedBudget: "4800000",
    utilizedBudget: "3936000",
    status: "APPROVED" as const,
    createdAt: daysAgo(68),
    updatedAt: daysAgo(55),
  };
  const projDms = {
    id: "demo-proj-3",
    name: "Mantralaya eOffice & DMS",
    nameMr: "मंत्रालय ई-ऑफिस व दस्तऐवज प्रणाली",
    code: "EOFF-03",
    ddoCode: "DDO-1019",
    budgetHead: "2052-00-090-08",
    validUntil: daysAhead(410),
    department,
    departmentId: department.id,
    sanctionedBudget: "3500000",
    utilizedBudget: "826000",
    status: "APPROVED" as const,
    createdAt: daysAgo(50),
    updatedAt: daysAgo(40),
  };
  const projAgri = {
    id: "demo-proj-4",
    name: "MahaKisan Crop Analytics",
    nameMr: "महाकिसान पीक विश्लेषण",
    code: "KISAN-04",
    ddoCode: "DDO-3081",
    budgetHead: "2401-00-101-02",
    validUntil: daysAhead(365),
    department: deptAgri,
    departmentId: deptAgri.id,
    sanctionedBudget: "2800000",
    utilizedBudget: "0",
    status: "PENDING" as const,
    createdAt: daysAgo(4),
    updatedAt: daysAgo(4),
  };

  const cloudProvider = {
    id: "demo-provider",
    code: "MEGH",
    name: "NIC MeghRaj Cloud",
    platform: "Sovereign NIC Cloud",
    meityEmpanelmentNo: "MEITY/CSP/2025/01",
    gstin: "07AAAGN1234F1Z2",
    pan: "AAAGN1234F",
    contactEmail: "billing@meghraj.gov.in",
    contactPhone: "+91 22 2202 1100",
    agreementExpiry: daysAhead(280),
    meityCertUrl: "/api/upload/demo-meity-1",
    kycDocUrl: "/api/upload/demo-kyc-1",
    agreement: "/api/upload/demo-msa-1",
    bankEvidence: "/api/upload/demo-bank-1",
    securityCertificate: "/api/upload/demo-sec-1",
    residencyDeclaration: "/api/upload/demo-res-1",
    status: "APPROVED" as const,
    createdAt: daysAgo(120),
    updatedAt: daysAgo(90),
  };
  const cloudProvider2 = {
    id: "demo-provider-2",
    code: "BSC",
    name: "Bharat Sovereign Cloud",
    platform: "MeitY Tier-IV Cloud",
    meityEmpanelmentNo: "MEITY/CSP/2025/07",
    gstin: "27AABCB5678G1Z8",
    pan: "AABCB5678G",
    contactEmail: "gov.billing@bharatcloud.in",
    contactPhone: "+91 22 6120 4400",
    agreementExpiry: daysAhead(18), // expiring within 30 days alert
    meityCertUrl: "/api/upload/demo-meity-2",
    kycDocUrl: "/api/upload/demo-kyc-2",
    agreement: "/api/upload/demo-msa-2",
    bankEvidence: "/api/upload/demo-bank-2",
    securityCertificate: "/api/upload/demo-sec-2",
    residencyDeclaration: "/api/upload/demo-res-2",
    status: "APPROVED" as const,
    createdAt: daysAgo(110),
    updatedAt: daysAgo(60),
  };
  const cloudProvider3 = {
    id: "demo-provider-3",
    code: "INDC",
    name: "IndraStack Cloud Services",
    platform: "AWS Gov Managed (MSP)",
    meityEmpanelmentNo: "MEITY/CSP/2026/12",
    gstin: "27AABCI9921H1Z1",
    pan: "AABCI9921H",
    contactEmail: "accounts@indrastack.in",
    contactPhone: "+91 20 6721 8890",
    agreementExpiry: daysAhead(365),
    meityCertUrl: "/api/upload/demo-meity-3",
    kycDocUrl: "/api/upload/demo-kyc-3",
    agreement: "/api/upload/demo-msa-3",
    bankEvidence: "/api/upload/demo-bank-3",
    securityCertificate: "/api/upload/demo-sec-3",
    residencyDeclaration: "/api/upload/demo-res-3",
    status: "UNDER_REVIEW" as const,
    createdAt: daysAgo(5),
    updatedAt: daysAgo(2),
  };
  const cloudProvider4 = {
    id: "demo-provider-4",
    code: "SHYC",
    name: "Sahyadri Edge Cloud",
    platform: "Azure India Sovereign",
    meityEmpanelmentNo: "MEITY/CSP/2026/19",
    gstin: "27AABCS4412J1Z7",
    pan: "AABCS4412J",
    contactEmail: "empanelment@sahyadricloud.in",
    contactPhone: "+91 22 4908 3311",
    agreementExpiry: daysAhead(420),
    meityCertUrl: "/api/upload/demo-meity-4",
    kycDocUrl: "/api/upload/demo-kyc-4",
    agreement: "/api/upload/demo-msa-4",
    bankEvidence: "/api/upload/demo-bank-4",
    securityCertificate: "/api/upload/demo-sec-4",
    residencyDeclaration: undefined,
    status: "PENDING" as const,
    createdAt: daysAgo(2),
    updatedAt: daysAgo(2),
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
    serviceName: "Standard VM (8 vCPU, 32 GB RAM)",
    skuCode: "VM-STD-8C32G",
    unit: "month",
    unitRate: "12000.00",
    currency: "INR",
    gstPercent: "18.00",
    isApproved: true,
    effectiveFrom: daysAgo(90),
    effectiveTo: daysAhead(275),
    createdAt: daysAgo(90),
    updatedAt: daysAgo(80),
  };
  const rateCards = [
    rate,
    {
      id: "demo-rate-2",
      cloudProviderId: cloudProvider.id,
      serviceCategory: "Database",
      serviceName: "Managed PostgreSQL HA (4 vCPU)",
      skuCode: "DB-PG-4C16G",
      unit: "month",
      unitRate: "18500.00",
      currency: "INR",
      gstPercent: "18.00",
      isApproved: true,
      effectiveFrom: daysAgo(90),
      effectiveTo: daysAhead(275),
      createdAt: daysAgo(90),
      updatedAt: daysAgo(78),
    },
    {
      id: "demo-rate-3",
      cloudProviderId: cloudProvider.id,
      serviceCategory: "Storage",
      serviceName: "Sovereign Object Storage (1 TB)",
      skuCode: "OBJ-STG-1TB",
      unit: "month",
      unitRate: "1800.00",
      currency: "INR",
      gstPercent: "18.00",
      isApproved: true,
      effectiveFrom: daysAgo(60),
      effectiveTo: daysAhead(305),
      createdAt: daysAgo(60),
      updatedAt: daysAgo(50),
    },
    {
      id: "demo-rate-4",
      cloudProviderId: cloudProvider.id,
      serviceCategory: "Security",
      serviceName: "WAF & DDoS Shield (Enterprise)",
      skuCode: "SEC-WAF-ENT",
      unit: "month",
      unitRate: "9500.00",
      currency: "INR",
      gstPercent: "18.00",
      isApproved: false,
      effectiveFrom: daysAgo(5),
      effectiveTo: daysAhead(360),
      createdAt: daysAgo(5),
      updatedAt: daysAgo(5),
    },
    {
      id: "demo-rate-5",
      cloudProviderId: cloudProvider2.id,
      serviceCategory: "Compute",
      serviceName: "High-Memory VM (16 vCPU, 64 GB RAM)",
      skuCode: "BSC-VM-16C64G",
      unit: "month",
      unitRate: "22000.00",
      currency: "INR",
      gstPercent: "18.00",
      isApproved: true,
      effectiveFrom: daysAgo(75),
      effectiveTo: daysAhead(290),
      createdAt: daysAgo(75),
      updatedAt: daysAgo(70),
    },
    {
      id: "demo-rate-6",
      cloudProviderId: cloudProvider2.id,
      serviceCategory: "Storage",
      serviceName: "NVMe Block Storage (500 GB)",
      skuCode: "BSC-BLK-500G",
      unit: "month",
      unitRate: "3200.00",
      currency: "INR",
      gstPercent: "18.00",
      isApproved: true,
      effectiveFrom: daysAgo(75),
      effectiveTo: daysAhead(290),
      createdAt: daysAgo(75),
      updatedAt: daysAgo(70),
    },
    {
      id: "demo-rate-7",
      cloudProviderId: cloudProvider2.id,
      serviceCategory: "Networking",
      serviceName: "MPLS Direct Connect (1 Gbps)",
      skuCode: "BSC-NET-1G",
      unit: "month",
      unitRate: "14500.00",
      currency: "INR",
      gstPercent: "18.00",
      isApproved: false,
      effectiveFrom: daysAgo(3),
      effectiveTo: daysAhead(362),
      createdAt: daysAgo(3),
      updatedAt: daysAgo(3),
    },
  ];

  const base = {
    department,
    departmentId: department.id,
    project,
    projectId: project.id,
    cloudProvider,
    cloudProviderId: cloudProvider.id,
    requestedById: "demo-nodal",
    title: "Aaple Sarkar Production Compute Cluster",
    durationMonths: 12,
    lineItems: [
      { ...rate, quantity: 4, monthlyCost: "48000.00" },
      { ...rateCards[1], quantity: 2, monthlyCost: "37000.00" },
      { ...rateCards[2], quantity: 5, monthlyCost: "9000.00" },
    ],
    estimatedMonthlyCost: "94000.00",
    totalEstimatedCost: "1128000.00",
    gstAmount: "203040.00",
    grandTotal: "1331040.00",
    createdAt,
  };
  const requisitions: RequisitionRecord[] = [
    {
      ...base,
      id: "demo-req-0",
      requisitionNo: "REQ-2026-101",
      title: "Aaple Sarkar Citizen Portal Scaling",
      status: "SUBMITTED_TO_APPROVING_AUTH",
      createdAt: daysAgo(4),
      quotations: [],
    },
    {
      ...base,
      id: "demo-req-1",
      requisitionNo: "REQ-2026-102",
      title: "MahaArogya DR Site Replication",
      department: deptHealth,
      departmentId: deptHealth.id,
      project: projHealth,
      projectId: projHealth.id,
      status: "RECOMMENDED_TO_CSP",
      createdAt: daysAgo(9),
      quotations: [
        {
          id: "demo-qt-req1-1",
          requisitionId: "demo-req-1",
          cloudProviderId: cloudProvider.id,
          cloudProvider,
          status: "REQUESTED",
          recommendedAt: daysAgo(7),
        },
        {
          id: "demo-qt-req1-2",
          requisitionId: "demo-req-1",
          cloudProviderId: cloudProvider2.id,
          cloudProvider: cloudProvider2,
          status: "REQUESTED",
          recommendedAt: daysAgo(7),
        },
      ],
    },
    {
      ...base,
      id: "demo-req-2",
      requisitionNo: "REQ-2026-103",
      title: "Mantralaya eOffice Archival Storage",
      project: projDms,
      projectId: projDms.id,
      status: "QUOTATION_SUBMITTED",
      createdAt: daysAgo(14),
      quotations: [
        {
          id: "demo-qt-req2-1",
          requisitionId: "demo-req-2",
          cloudProviderId: cloudProvider.id,
          cloudProvider,
          quotationNo: "QT-MEGH-401",
          status: "SUBMITTED",
          monthlyCost: "52000.00",
          totalCost: "624000.00",
          gstAmount: "112320.00",
          grandTotal: "736320.00",
          validUntil: daysAhead(30),
          remarks: "Includes 99.95% uptime SLA and automated daily backups.",
          recommendedAt: daysAgo(12),
          submittedAt: daysAgo(10),
        },
        {
          id: "demo-qt-req2-2",
          requisitionId: "demo-req-2",
          cloudProviderId: cloudProvider2.id,
          cloudProvider: cloudProvider2,
          quotationNo: "QT-BSC-512",
          status: "SUBMITTED",
          monthlyCost: "48500.00",
          totalCost: "582000.00",
          gstAmount: "104760.00",
          grandTotal: "686760.00",
          validUntil: daysAhead(25),
          remarks: "Tier-IV Navi Mumbai sovereign zone with free egress up to 2 TB.",
          recommendedAt: daysAgo(12),
          submittedAt: daysAgo(9),
        },
      ],
    },
    {
      ...base,
      id: "demo-req-3",
      requisitionNo: "REQ-2026-104",
      title: "Aaple Sarkar Production Hosting",
      status: "WORK_ORDER_ISSUED",
      createdAt: daysAgo(72),
      quotations: [],
    },
    {
      ...base,
      id: "demo-req-4",
      requisitionNo: "REQ-2026-105",
      title: "MahaArogya HMIS Core Database",
      department: deptHealth,
      departmentId: deptHealth.id,
      project: projHealth,
      projectId: projHealth.id,
      cloudProvider: cloudProvider2,
      cloudProviderId: cloudProvider2.id,
      lineItems: [
        { ...rateCards[4], quantity: 3, monthlyCost: "66000.00" },
        { ...rateCards[5], quantity: 4, monthlyCost: "12800.00" },
      ],
      estimatedMonthlyCost: "78800.00",
      totalEstimatedCost: "945600.00",
      gstAmount: "170208.00",
      grandTotal: "1115808.00",
      status: "WORK_ORDER_ISSUED",
      createdAt: daysAgo(58),
      quotations: [],
    },
    {
      ...base,
      id: "demo-req-5",
      requisitionNo: "REQ-2026-106",
      title: "Mantralaya eOffice Compute Nodes",
      project: projDms,
      projectId: projDms.id,
      lineItems: [
        { ...rate, quantity: 3, monthlyCost: "36000.00" },
        { ...rateCards[2], quantity: 4, monthlyCost: "7200.00" },
      ],
      estimatedMonthlyCost: "43200.00",
      totalEstimatedCost: "518400.00",
      gstAmount: "93312.00",
      grandTotal: "611712.00",
      status: "WORK_ORDER_ISSUED",
      createdAt: daysAgo(40),
      quotations: [],
    },
  ];
  const workOrders: WorkOrderRecord[] = [];
  function issue(req: RequisitionRecord) {
    const order = {
      id: "demo-wo-" + req.id,
      workOrderNo: "WO-MH-" + req.requisitionNo.replace("REQ-", ""),
      requisitionId: req.id,
      requisition: { ...req },
      cloudProvider: req.cloudProvider,
      cloudProviderId: req.cloudProviderId,
      sanctionedAmount: req.totalEstimatedCost,
      gstAmount: req.gstAmount,
      totalContractValue: req.grandTotal,
      validFrom: req.createdAt,
      validTo: daysAhead(300),
      issuedAt: req.createdAt,
    };
    workOrders.unshift(order);
    req.workOrder = order;
    req.status = "WORK_ORDER_ISSUED";
  }
  issue(requisitions[3]);
  issue(requisitions[4]);
  issue(requisitions[5]);

  const invoices: InvoiceRecord[] = [
    {
      id: "demo-inv-0",
      invoiceNo: "INV-MEGH-2026-011",
      workOrder: workOrders[2],
      workOrderId: workOrders[2].id,
      cloudProvider,
      cloudProviderId: cloudProvider.id,
      billingPeriodStart: daysAgo(30),
      billingPeriodEnd: daysAgo(1),
      createdAt: daysAgo(5),
      status: "INVOICE_SUBMITTED",
      ...computeInvoicePreview(94000),
    },
    {
      id: "demo-inv-1",
      invoiceNo: "INV-BSC-2026-008",
      workOrder: workOrders[1],
      workOrderId: workOrders[1].id,
      cloudProvider: cloudProvider2,
      cloudProviderId: cloudProvider2.id,
      billingPeriodStart: daysAgo(48),
      billingPeriodEnd: daysAgo(18),
      createdAt: daysAgo(12),
      status: "MATCHED",
      ...computeInvoicePreview(78800),
    },
    {
      id: "demo-inv-2",
      invoiceNo: "INV-MEGH-2026-009",
      workOrder: workOrders[0],
      workOrderId: workOrders[0].id,
      cloudProvider,
      cloudProviderId: cloudProvider.id,
      billingPeriodStart: daysAgo(52),
      billingPeriodEnd: daysAgo(22),
      createdAt: daysAgo(22),
      adviceNo: "ADV-MH-2026-009",
      status: "APPROVED_FOR_PAYMENT",
      ...computeInvoicePreview(43200),
    },
    {
      id: "demo-inv-3",
      invoiceNo: "INV-MEGH-2026-004",
      workOrder: workOrders[2],
      workOrderId: workOrders[2].id,
      cloudProvider,
      cloudProviderId: cloudProvider.id,
      billingPeriodStart: daysAgo(75),
      billingPeriodEnd: daysAgo(45),
      createdAt: daysAgo(44),
      adviceNo: "ADV-MH-2026-004",
      deptPaymentRef: "CHALLAN-DIT-88412",
      deptPaidAmount: computeInvoicePreview(88000).grossAmount,
      deptPaidAt: daysAgo(10),
      status: "DEPT_PAID_TO_MAHAIT",
      ...computeInvoicePreview(88000),
    },
    {
      id: "demo-inv-4",
      invoiceNo: "INV-BSC-2026-002",
      workOrder: workOrders[1],
      workOrderId: workOrders[1].id,
      cloudProvider: cloudProvider2,
      cloudProviderId: cloudProvider2.id,
      billingPeriodStart: daysAgo(100),
      billingPeriodEnd: daysAgo(70),
      createdAt: daysAgo(68),
      adviceNo: "ADV-MH-2026-002",
      deptPaymentRef: "CHALLAN-PHFW-44109",
      deptPaidAmount: computeInvoicePreview(75000).grossAmount,
      deptPaidAt: daysAgo(32),
      mahaitDisbursementRef: "NEFT-MHA-9981203",
      mahaitDisbursedAmount: computeInvoicePreview(75000).netPayableToCsp,
      mahaitDisbursedAt: daysAgo(18),
      status: "MAHAIT_DISBURSED_TO_CSP",
      ...computeInvoicePreview(75000),
    },
    {
      id: "demo-inv-5",
      invoiceNo: "INV-MEGH-2026-003",
      workOrder: workOrders[0],
      workOrderId: workOrders[0].id,
      cloudProvider,
      cloudProviderId: cloudProvider.id,
      billingPeriodStart: daysAgo(98),
      billingPeriodEnd: daysAgo(68),
      createdAt: daysAgo(65),
      disputeReason: "Storage usage mismatch against verified monthly report.",
      status: "DISPUTED",
      ...computeInvoicePreview(49500),
    },
  ];
  const projects = [project, projHealth, projDms, projAgri],
    departments = [department, deptHealth, deptAgri, deptUrban],
    providers = [cloudProvider, cloudProvider2, cloudProvider3, cloudProvider4];
  const auditLogs: AuditLogRecord[] = [
    {
      id: "demo-log-1",
      actorEmail: "admin@mahait.gov.in",
      actorRole: "MAHAIT_ADMIN",
      action: "CSP_SUBMITTED_FOR_REVIEW",
      entityType: "CloudProvider",
      entityId: cloudProvider3.id,
      ipAddress: "10.24.12.8",
      createdAt: daysAgo(2),
    },
    {
      id: "demo-log-2",
      actorEmail: "finance@mahait.gov.in",
      actorRole: "MAHAIT_FINANCE",
      action: "LEG2_DISBURSED",
      entityType: "Invoice",
      entityId: invoices[4].id,
      ipAddress: "10.24.18.14",
      createdAt: daysAgo(4),
    },
    {
      id: "demo-log-3",
      actorEmail: "approving@mahait.gov.in",
      actorRole: "DEPT_APPROVING_AUTH",
      action: "LEG1_REMITTED",
      entityType: "Invoice",
      entityId: invoices[3].id,
      ipAddress: "10.24.9.31",
      createdAt: daysAgo(10),
    },
    {
      id: "demo-log-4",
      actorEmail: "reviewer@mahait.gov.in",
      actorRole: "MAHAIT_REVIEWER",
      action: "QUOTATION_RECOMMENDED",
      entityType: "Requisition",
      entityId: requisitions[1].id,
      ipAddress: "10.24.15.22",
      createdAt: daysAgo(7),
    },
    {
      id: "demo-log-5",
      actorEmail: "csp@cloudpartner.in",
      actorRole: "CSP_PROVIDER",
      action: "INVOICE_SUBMITTED",
      entityType: "Invoice",
      entityId: invoices[0].id,
      ipAddress: "103.21.54.19",
      createdAt: daysAgo(5),
    },
    {
      id: "demo-log-6",
      actorEmail: "nodal@mahait.gov.in",
      actorRole: "DEPT_NODAL_OFFICER",
      action: "INVOICE_DISPUTED",
      entityType: "Invoice",
      entityId: invoices[5].id,
      ipAddress: "10.24.9.10",
      createdAt: daysAgo(14),
    },
    {
      id: "demo-log-7",
      actorEmail: "reviewer@mahait.gov.in",
      actorRole: "MAHAIT_REVIEWER",
      action: "RATE_CARD_APPROVED",
      entityType: "RateCardItem",
      entityId: rate.id,
      ipAddress: "10.24.15.22",
      createdAt: daysAgo(21),
    },
    {
      id: "demo-log-8",
      actorEmail: user.email,
      actorRole: role,
      action: "DEMO_STARTED",
      entityType: "Sample",
      entityId: user.id,
      ipAddress: "127.0.0.1",
      createdAt: new Date().toISOString(),
    },
  ];
  const tickets: Record<string, unknown>[] = [
    {
      id: "demo-tkt-1",
      workOrder: workOrders[2],
      workOrderId: workOrders[2].id,
      subject: "Intermittent latency spike on Citizen Portal API",
      description:
        "Response times exceeded 1.8s between 11:00 and 11:45 IST during peak certificate downloads. Please inspect ingress load balancer metrics.",
      createdAt: daysAgo(3),
    },
    {
      id: "demo-tkt-2",
      workOrder: workOrders[1],
      workOrderId: workOrders[1].id,
      subject: "Scheduled backup snapshot delayed by 4 hours",
      description:
        "Nightly PostgreSQL WAL snapshot for MahaArogya HMIS completed at 06:30 IST instead of the contracted 02:30 IST window.",
      createdAt: daysAgo(6),
    },
    {
      id: "demo-tkt-3",
      workOrder: workOrders[0],
      workOrderId: workOrders[0].id,
      subject: "SSL certificate renewal alert on eOffice gateway",
      description:
        "Automated TLS renewal flagged a DNS TXT mismatch on the document preview subdomain.",
      resolution:
        "Updated DNS validation record, renewed wildcard certificate, and verified HTTPS chain across all edge nodes.",
      createdAt: daysAgo(15),
    },
    {
      id: "demo-tkt-4",
      workOrder: workOrders[2],
      workOrderId: workOrders[2].id,
      subject: "Read-replica CPU saturation during batch sync",
      description:
        "Database read-replica spiked to 94% CPU during nightly MIS reporting export.",
      resolution:
        "Moved MIS batch export to a dedicated off-peak schedule and tuned connection pooling.",
      createdAt: daysAgo(24),
    },
  ];
  const usage: Record<string, unknown>[] = [
    {
      id: "demo-usage-1",
      workOrder: workOrders[2],
      workOrderId: workOrders[2].id,
      start: "2026-11-01",
      end: "2026-11-30",
      amount: "94000.00",
      items: [
        { skuCode: "VM-STD-8C32G", quantity: "4", amount: "48000.00" },
        { skuCode: "DB-PG-4C16G", quantity: "2", amount: "37000.00" },
        { skuCode: "OBJ-STG-1TB", quantity: "5", amount: "9000.00" },
      ],
      invoice: {
        invoiceNo: invoices[0].invoiceNo,
        status: invoices[0].status,
      },
      createdAt: daysAgo(6),
    },
    {
      id: "demo-usage-2",
      workOrder: workOrders[1],
      workOrderId: workOrders[1].id,
      start: "2026-11-01",
      end: "2026-11-30",
      amount: "78800.00",
      items: [
        { skuCode: "BSC-VM-16C64G", quantity: "3", amount: "66000.00" },
        { skuCode: "BSC-BLK-500G", quantity: "4", amount: "12800.00" },
      ],
      invoice: {
        invoiceNo: invoices[1].invoiceNo,
        status: invoices[1].status,
      },
      createdAt: daysAgo(13),
    },
    {
      id: "demo-usage-3",
      workOrder: workOrders[0],
      workOrderId: workOrders[0].id,
      start: "2026-11-01",
      end: "2026-11-30",
      amount: "43200.00",
      items: [
        { skuCode: "VM-STD-8C32G", quantity: "3", amount: "36000.00" },
        { skuCode: "OBJ-STG-1TB", quantity: "4", amount: "7200.00" },
      ],
      createdAt: daysAgo(19),
    },
    {
      id: "demo-usage-4",
      workOrder: workOrders[2],
      workOrderId: workOrders[2].id,
      start: "2026-10-01",
      end: "2026-10-31",
      amount: "88000.00",
      items: [
        { skuCode: "VM-STD-8C32G", quantity: "4", amount: "48000.00" },
        { skuCode: "DB-PG-4C16G", quantity: "2", amount: "37000.00" },
        { skuCode: "OBJ-STG-1TB", quantity: "1.67", amount: "3000.00" },
      ],
      invoice: {
        invoiceNo: invoices[3].invoiceNo,
        status: invoices[3].status,
      },
      createdAt: daysAgo(45),
    },
  ];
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
      if (
        pathname === "/api/upload" &&
        (init.method ?? "GET").toUpperCase() === "POST" &&
        typeof FormData !== "undefined" &&
        init.body instanceof FormData
      ) {
        const file = init.body.get("file");
        if (!(file instanceof File)) return unavailable();
        if (
          !["application/pdf", "image/jpeg", "image/png"].includes(file.type) ||
          file.size > 4 * 1024 * 1024
        ) {
          return Response.json(
            { success: false, error: "Use PDF, JPEG or PNG up to 4 MB." },
            { status: 400 },
          );
        }
        const uploadId = crypto.randomUUID();
        auditLogs.unshift({
          id: "demo-" + crypto.randomUUID(),
          actorEmail: user.email,
          actorRole: role,
          action: "DOCUMENT_UPLOADED",
          entityType: "Upload",
          entityId: uploadId,
          createdAt: new Date().toISOString(),
        });
        return Response.json(
          {
            success: true,
            data: {
              url: `/api/upload/${uploadId}`,
              fileName: file.name,
              demo: true,
            },
          },
          { status: 201 },
        );
      }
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
        const target = rateCards.find((r) => r.id === step || r.id === pathname.split("/")[5]);
        if (target) {
          target.isApproved = body.isApproved;
          target.updatedAt = new Date().toISOString();
        } else {
          rate.isApproved = body.isApproved;
          rate.updatedAt = new Date().toISOString();
        }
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
        requisitions: requisitions.slice(0, 6),
        budgetAlerts: projects.filter(
          (p) =>
            p.status === "APPROVED" &&
            Number(p.sanctionedBudget) > 0 &&
            Number(p.utilizedBudget) >= Number(p.sanctionedBudget) * 0.8,
        ).length,
        expiryAlerts: providers.filter(
          (p) =>
            p.agreementExpiry &&
            new Date(p.agreementExpiry).getTime() <= now + 30 * 86400000,
        ).length,
        disputes: invoices.filter((i) => i.status === "DISPUTED").length,
        overdue: pendingInvoices.filter(
          (i) => now - Date.parse(i.createdAt) > 30 * 86400000,
        ).length,
        totalSanctionedBudget: projects
          .filter((p) => p.status === "APPROVED")
          .reduce((s, p) => s + Number(p.sanctionedBudget), 0)
          .toFixed(2),
        utilizedBudget: projects
          .filter((p) => p.status === "APPROVED")
          .reduce((s, p) => s + Number(p.utilizedBudget), 0)
          .toFixed(2),
        activeRequisitions: requisitions.filter((r) => r.status !== "REJECTED")
          .length,
        issuedWorkOrders: workOrders.length,
        pendingLeg1Count: first.length,
        pendingLeg1Amount: first
          .reduce((s, i) => s + Number(i.grossAmount), 0)
          .toFixed(2),
        pendingLeg2Count: second.length,
        pendingLeg2Amount: second
          .reduce((s, i) => s + Number(i.netPayableToCsp), 0)
          .toFixed(2),
        totalDisbursed: invoices
          .reduce((s, i) => s + Number(i.mahaitDisbursedAmount ?? 0), 0)
          .toFixed(2),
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
    if (resource === "providers" && step === "rate-cards") {
      const providerId = id;
      const matches = rateCards.filter(
        (r) =>
          r.cloudProviderId === providerId &&
          (!params.has("approvedOnly") || r.isApproved),
      );
      return ok({
        rateCards: matches,
      });
    }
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
            projectId: project.id,
            providerId: cloudProvider.id,
            project: project.name,
            code: project.code,
            provider: cloudProvider.name,
            department: department.name,
            committed: "1331040.00",
            used: "182000.00",
            billed: "214760.00",
            paid: "110000.00",
            pending: 2,
            idle: 0,
            monthlyEstimate: "94000.00",
          },
          {
            projectId: projHealth.id,
            providerId: cloudProvider2.id,
            project: projHealth.name,
            code: projHealth.code,
            provider: cloudProvider2.name,
            department: deptHealth.name,
            committed: "1115808.00",
            used: "948000.00",
            billed: "996000.00",
            paid: "85500.00",
            pending: 1,
            idle: 0,
            monthlyEstimate: "78800.00",
          },
          {
            projectId: projDms.id,
            providerId: cloudProvider.id,
            project: projDms.name,
            code: projDms.code,
            provider: cloudProvider.name,
            department: department.name,
            committed: "611712.00",
            used: "43200.00",
            billed: "109386.00",
            paid: "0.00",
            pending: 2,
            idle: 1,
            monthlyEstimate: "43200.00",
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
