import {
  PrismaClient,
  Role,
  OnboardingStatus,
  RequisitionStatus,
  PaymentLedgerStatus,
} from '@prisma/client';
import bcrypt from 'bcryptjs';
import Decimal from 'decimal.js';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding MahaIT Cloud Portal database...');

  const url=new URL(process.env.DATABASE_URL!);
  if (!['localhost','127.0.0.1'].includes(url.hostname) || process.env.NODE_ENV==='production')throw Error('Pilot fixtures require local PostgreSQL');
  const credentials=JSON.parse(process.env.PILOT_PASSWORDS||'{}');
  const passwords=Object.values(Role).map(role=>credentials[role]);
  if(passwords.some(p=>typeof p!=='string'||p.length<14)||new Set(passwords).size!==passwords.length) throw Error('PILOT_PASSWORDS must provide distinct 14+ character passwords for every role');

  // 1. Sample Department
  const department = await prisma.department.upsert({
    where: { code: 'DEPT-DIT-MH' },
    update: {},
    create: {
      code: 'DEPT-DIT-MH',
      name: 'Directorate of Information Technology (Maharashtra)',
      nameMr: 'माहिती तंत्रज्ञान संचालनालय (महाराष्ट्र)',
      gstin: '27AAAGM0001A1Z5',
      tan: 'MUMD01234A',
      address: '7th Floor, Mantralaya, Mumbai 400032',
      nodalOfficerEmail: 'nodal@mahait.gov.in',
      kycDocUrl: 'https://res.cloudinary.com/demo/image/upload/dit_kyc_sample.pdf',
      status: OnboardingStatus.APPROVED,
      allocatedBudget: new Decimal('50000000.00').toFixed(2),
    },
  });

  // 2. Sample Project
  const project = await prisma.project.upsert({
    where: { code: 'PROJ-MAHADBT-2026' },
    update: {},
    create: {
      code: 'PROJ-MAHADBT-2026',
      name: 'MahaDBT Direct Benefit Transfer Cloud Infrastructure',
      nameMr: 'महाडीबीटी थेट लाभ हस्तांतरण क्लाउड पायाभूत सुविधा',
      description:
        'High-availability MeitY-compliant cloud hosting for Maharashtra State scholarship and welfare DBT portal.',
      departmentId: department.id,
      sanctionedBudget: new Decimal('15000000.00').toFixed(2),
      utilizedBudget: new Decimal('1180000.00').toFixed(2),
      status: OnboardingStatus.APPROVED,
    },
  });

  // 3. Sample Cloud Service Provider (MeitY Empanelled)
  const csp = await prisma.cloudProvider.upsert({
    where: { code: 'CSP-ESDS-MH' },
    update: {},
    create: {
      code: 'CSP-ESDS-MH',
      name: 'ESDS Software Solution Ltd. (MeitY Empanelled)',
      meityEmpanelmentNo: 'MEITY-CSP-2024-019',
      gstin: '27AABCE1234F1Z2',
      pan: 'AABCE1234F',
      contactEmail: 'csp@cloudpartner.in',
      contactPhone: '+91-253-6636500',
      meityCertUrl: 'https://res.cloudinary.com/demo/image/upload/meity_cert_sample.pdf',
      kycDocUrl: 'https://res.cloudinary.com/demo/image/upload/csp_kyc_sample.pdf',
      status: OnboardingStatus.APPROVED,
    },
  });

  // 4. Approved Rate Card Items for the CSP
  const rateCardSeeds = [
    {
      skuCode: 'VM-GEN-8VCPU-32GB',
      serviceCategory: 'Compute',
      serviceName: 'eNlight Enterprise VM (8 vCPU, 32 GB RAM, Linux)',
      unit: 'per month',
      unitRate: new Decimal('14500.00').toFixed(2),
      gstPercent: new Decimal('18.00').toFixed(2),
      isApproved: true,
    },
    {
      skuCode: 'DB-PG-HA-16VCPU',
      serviceCategory: 'Database',
      serviceName: 'Managed PostgreSQL HA Cluster (16 vCPU, 64 GB RAM)',
      unit: 'per month',
      unitRate: new Decimal('42000.00').toFixed(2),
      gstPercent: new Decimal('18.00').toFixed(2),
      isApproved: true,
    },
    {
      skuCode: 'STG-SSD-1TB',
      serviceCategory: 'Storage',
      serviceName: 'Enterprise NVMe Block Storage (1 TB)',
      unit: 'per TB/month',
      unitRate: new Decimal('5500.00').toFixed(2),
      gstPercent: new Decimal('18.00').toFixed(2),
      isApproved: true,
    },
    {
      skuCode: 'NET-WAF-GOV',
      serviceCategory: 'Security & Network',
      serviceName: 'CERT-In Compliant Managed WAF & DDoS Protection',
      unit: 'per month',
      unitRate: new Decimal('18000.00').toFixed(2),
      gstPercent: new Decimal('18.00').toFixed(2),
      isApproved: true,
    },
  ];

  for (const item of rateCardSeeds) {
    await prisma.rateCardItem.upsert({
      where: {
        cloudProviderId_skuCode: {
          cloudProviderId: csp.id,
          skuCode: item.skuCode,
        },
      },
      update: {},
      create: {
        cloudProviderId: csp.id,
        ...item,
      },
    });
  }

  // 5. Seed 1 Demo User for each of the 7 Roles
  const demoUsers = [
    {
      email: 'nodal@mahait.gov.in',
      name: 'Rajesh Deshmukh',
      designation: 'Nodal Officer, DIT Maharashtra',
      phone: '+91-9820010001',
      role: Role.DEPT_NODAL_OFFICER,
      departmentId: department.id,
      cloudProviderId: null,
    },
    {
      email: 'approving@mahait.gov.in',
      name: 'Sunita Kulkarni',
      designation: 'Joint Secretary (Approving Authority)',
      phone: '+91-9820010002',
      role: Role.DEPT_APPROVING_AUTH,
      departmentId: department.id,
      cloudProviderId: null,
    },
    {
      email: 'csp@cloudpartner.in',
      name: 'Vikram Joshi',
      designation: 'Government Account Director, ESDS',
      phone: '+91-9820010003',
      role: Role.CSP_PROVIDER,
      departmentId: null,
      cloudProviderId: csp.id,
    },
    {
      email: 'reviewer@mahait.gov.in',
      name: 'Ananya Patil',
      designation: 'Senior Cloud Architect, MahaIT',
      phone: '+91-9820010004',
      role: Role.MAHAIT_REVIEWER,
      departmentId: null,
      cloudProviderId: null,
    },
    {
      email: 'finance@mahait.gov.in',
      name: 'Prashant Gokhale',
      designation: 'Chief Finance Officer, MahaIT',
      phone: '+91-9820010005',
      role: Role.MAHAIT_FINANCE,
      departmentId: null,
      cloudProviderId: null,
    },
    {
      email: 'admin@mahait.gov.in',
      name: 'Meera Sawant',
      designation: 'Portal Administrator, MahaIT',
      phone: '+91-9820010006',
      role: Role.MAHAIT_ADMIN,
      departmentId: null,
      cloudProviderId: null,
    },
    {
      email: 'auditor@mahait.gov.in',
      name: 'CA Arvind Bhosale',
      designation: 'Empanelled Statutory Auditor (CAG/CERT-In)',
      phone: '+91-9820010007',
      role: Role.AUDITOR,
      departmentId: null,
      cloudProviderId: null,
    },
  ];

  const userMap: Record<string, string> = {};
  for (const u of demoUsers) {
    const user = await prisma.user.upsert({
      where: { email: u.email },
      update: {},
      create: {
        email: u.email,
        passwordHash:await bcrypt.hash(credentials[u.role],12),
        name: u.name,
        designation: u.designation,
        phone: u.phone,
        role: u.role,
        departmentId: u.departmentId,
        cloudProviderId: u.cloudProviderId,
      },
    });
    userMap[u.role] = user.id;
  }

  // 6. Sample Requisition -> WorkOrder -> Invoice (with exact Decimal math)
  const monthlyCost = new Decimal('100000.00'); // 4x VM (58,000) + 1x DB (42,000) = 100,000/mo
  const durationMonths = 12;
  const totalEstimated = monthlyCost.mul(durationMonths); // 1,200,000.00
  const gstAmount = totalEstimated.mul('0.18'); // 216,000.00
  const grandTotal = totalEstimated.add(gstAmount); // 1,416,000.00

  const requisition = await prisma.requisition.upsert({
    where: { requisitionNo: 'REQ-2026-0001' },
    update: {},
    create: {
      requisitionNo: 'REQ-2026-0001',
      departmentId: department.id,
      projectId: project.id,
      cloudProviderId: csp.id,
      requestedById: userMap[Role.DEPT_NODAL_OFFICER],
      title: 'MahaDBT Production Compute & HA Database Cluster (FY 2026-27)',
      justification:
        'Annual cloud capacity requisition for MahaDBT portal peak scholarship disbursement window.',
      lineItems: [
        {
          skuCode: 'VM-GEN-8VCPU-32GB',
          serviceName: 'eNlight Enterprise VM (8 vCPU, 32 GB RAM, Linux)',
          quantity: 4,
          unitRate: '14500.00',
          monthlySubtotal: '58000.00',
        },
        {
          skuCode: 'DB-PG-HA-16VCPU',
          serviceName: 'Managed PostgreSQL HA Cluster (16 vCPU, 64 GB RAM)',
          quantity: 1,
          unitRate: '42000.00',
          monthlySubtotal: '42000.00',
        },
      ],
      estimatedMonthlyCost: monthlyCost.toFixed(2),
      durationMonths,
      totalEstimatedCost: totalEstimated.toFixed(2),
      gstAmount: gstAmount.toFixed(2),
      grandTotal: grandTotal.toFixed(2),
      status: RequisitionStatus.WORK_ORDER_ISSUED,
      deptApprovedBy: userMap[Role.DEPT_APPROVING_AUTH],
      deptApprovedAt: new Date('2026-04-02T10:30:00Z'),
      scrutinyRemarks: 'Technical sizing verified against MahaDBT peak load benchmarks.',
      scrutinizedAt: new Date('2026-04-04T14:15:00Z'),
      sanctionedAmount: grandTotal.toFixed(2),
      sanctionedAt: new Date('2026-04-05T11:00:00Z'),
    },
  });

  const workOrder = await prisma.workOrder.upsert({
    where: { workOrderNo: 'WO-MAHAIT-2026-0001' },
    update: {},
    create: {
      workOrderNo: 'WO-MAHAIT-2026-0001',
      requisitionId: requisition.id,
      cloudProviderId: csp.id,
      sanctionedAmount: totalEstimated.toFixed(2),
      gstAmount: gstAmount.toFixed(2),
      totalContractValue: grandTotal.toFixed(2),
      validFrom: new Date('2026-04-01T00:00:00Z'),
      validTo: new Date('2027-03-31T23:59:59Z'),
      workOrderPdfUrl: 'https://res.cloudinary.com/demo/image/upload/wo_mahait_2026_0001.pdf',
      issuedById: userMap[Role.MAHAIT_FINANCE],
      issuedAt: new Date('2026-04-06T09:00:00Z'),
    },
  });

  // Monthly Invoice: Base 100,000.00, GST 18% = 18,000.00, Gross = 118,000.00
  // IT TDS (2% on base) = 2,000.00, GST TDS (2% on base) = 2,000.00
  // Net Payable to CSP = 118,000 - 2,000 - 2,000 = 114,000.00
  const baseAmt = new Decimal('100000.00');
  const invGst = baseAmt.mul('0.18');
  const grossAmt = baseAmt.add(invGst);
  const itTds = baseAmt.mul('0.02');
  const gstTds = baseAmt.mul('0.02');
  const netPayable = grossAmt.sub(itTds).sub(gstTds);

  const invoice = await prisma.invoice.upsert({
    where: { invoiceNo: 'INV-ESDS-2026-0401' },
    update: {},
    create: {
      invoiceNo: 'INV-ESDS-2026-0401',
      workOrderId: workOrder.id,
      cloudProviderId: csp.id,
      billingPeriodStart: new Date('2026-04-01T00:00:00Z'),
      billingPeriodEnd: new Date('2026-04-30T23:59:59Z'),
      baseAmount: baseAmt.toFixed(2),
      gstAmount: invGst.toFixed(2),
      grossAmount: grossAmt.toFixed(2),
      itTdsAmount: itTds.toFixed(2),
      gstTdsAmount: gstTds.toFixed(2),
      netPayableToCsp: netPayable.toFixed(2),
      invoiceDocUrl: 'https://res.cloudinary.com/demo/image/upload/inv_esds_2026_0401.pdf',
      status: PaymentLedgerStatus.DEPT_PAID_TO_MAHAIT,
      deptPaymentRef: 'GRAS-MH-2026-884210',
      deptPaidAmount: grossAmt.toFixed(2),
      deptPaidAt: new Date('2026-05-05T15:20:00Z'),
    },
  });

  // 7. Initial Audit Log entry
  const existingAudit = await prisma.auditLog.findFirst({
    where: { entityId: invoice.id, action: 'SEED_INITIAL_LEDGER' },
  });
  if (!existingAudit) {
    await prisma.auditLog.create({
      data: {
        actorId: userMap[Role.MAHAIT_ADMIN],
        actorEmail: 'admin@mahait.gov.in',
        actorRole: Role.MAHAIT_ADMIN,
        action: 'SEED_INITIAL_LEDGER',
        entityType: 'Invoice',
        entityId: invoice.id,
        newState: {
          invoiceNo: invoice.invoiceNo,
          status: invoice.status,
          grossAmount: grossAmt.toFixed(2),
          netPayableToCsp: netPayable.toFixed(2),
        },
        ipAddress: '127.0.0.1',
        userAgent: 'prisma-seed-script',
      },
    });
  }

  console.log('Seed completed successfully:', {
    department: department.code,
    project: project.code,
    csp: csp.code,
    usersSeeded: demoUsers.length,
    requisition: requisition.requisitionNo,
    workOrder: workOrder.workOrderNo,
    invoice: invoice.invoiceNo,
  });
}

main()
  .catch((e) => {
    console.error('Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
