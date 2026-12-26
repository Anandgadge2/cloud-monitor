import { z } from 'zod';
import { OnboardingStatus, PaymentLedgerStatus } from '@prisma/client';

const decimalStringSchema = z
  .union([z.string(), z.number()])
  .transform((val) => String(val).trim())
  .refine((val) => /^\d+(\.\d{1,2})?$/.test(val), {
    message:
      'Must be a valid non-negative monetary amount with up to 2 decimal places',
  });

const positiveDecimalStringSchema = decimalStringSchema.refine(
  (val) => parseFloat(val) > 0,
  { message: 'Amount must be greater than zero' }
);

export const loginSchema = z.object({
  email: z.string().trim().email('Valid email is required'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: z
      .string()
      .min(14, 'New password must be at least 14 characters')
      .max(64, 'New password must be at most 64 characters'),
  })
  .refine((d) => d.newPassword !== d.currentPassword, {
    message: 'New password must differ from current password',
    path: ['newPassword'],
  });

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const safeDocUrlSchema = z
  .string()
  .trim()
  .refine(
    (val) => {
      if (val.startsWith('/api/upload/')) {
        return UUID_REGEX.test(val.slice('/api/upload/'.length));
      }
      try {
        const parsed = new URL(val);
        return parsed.protocol === 'https:';
      } catch {
        return false;
      }
    },
    { message: 'Must be an uploaded document path or HTTPS URL' }
  );

const gstinSchema = z
  .string()
  .trim()
  .transform((v) => v.toUpperCase())
  .refine(
    (v) => /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(v),
    {
      message:
        'GSTIN must be 15 characters in valid format (e.g. 27ABCDE1234F1Z5)',
    }
  );

const tanSchema = z
  .string()
  .trim()
  .transform((v) => v.toUpperCase())
  .refine((v) => /^[A-Z]{4}[0-9]{5}[A-Z]$/.test(v), {
    message: 'TAN must be 10 characters in valid format (e.g. MUMD12345A)',
  });

const panSchema = z
  .string()
  .trim()
  .transform((v) => v.toUpperCase())
  .refine((v) => /^[A-Z]{5}[0-9]{4}[A-Z]$/.test(v), {
    message: 'PAN must be 10 characters in valid format (e.g. ABCDE1234F)',
  });

const phoneSchema = z
  .string()
  .trim()
  .refine(
    (v) => {
      const digits = v.replace(/\D/g, '');
      return (
        digits.length >= 10 &&
        digits.length <= 13 &&
        /^(?:\+91[\-\s]?)?[6-9]\d{9}$|^(?:\+91[\-\s]?|0)?\d{2,4}[\-\s]?\d{6,8}$/.test(
          v
        )
      );
    },
    { message: 'Enter a valid 10-digit mobile or Indian landline number' }
  );

// Departments
export const createDepartmentSchema = z.object({
  code: z.string().trim().min(2).max(50),
  name: z.string().trim().min(2).max(200),
  nameMr: z.string().trim().max(200).optional(),
  gstin: gstinSchema.optional(),
  tan: tanSchema.optional(),
  address: z.string().trim().max(500).optional(),
  nodalOfficerEmail: z.string().trim().email().optional(),
  kycDocUrl: safeDocUrlSchema.optional(),
  allocatedBudget: decimalStringSchema.optional().default('0.00'),
});

export const verifyOnboardingSchema = z.object({
  reviewedAt: z.string().datetime(),
  status: z.enum([
    OnboardingStatus.UNDER_REVIEW,
    OnboardingStatus.APPROVED,
    OnboardingStatus.REJECTED,
    OnboardingStatus.SUSPENDED,
  ]),
  remarks: z.string().trim().max(1000).optional(),
});

// Projects
export const createProjectSchema = z.object({
  code: z.string().trim().min(2).max(50),
  name: z.string().trim().min(2).max(200),
  nameMr: z.string().trim().max(200).optional(),
  description: z.string().trim().max(2000).optional(),
  ddoCode: z.string().trim().min(1).max(80),
  budgetHead: z.string().trim().min(1).max(120),
  legacyAccount: z.string().trim().max(120).optional(),
  validUntil: z
    .string()
    .date()
    .transform((d) => new Date(d + 'T23:59:59Z'))
    .refine((d) => d > new Date()),
  departmentId: z.string().trim().min(1),
  sanctionedBudget: positiveDecimalStringSchema,
});

// Cloud Providers
export const createProviderSchema = z.object({
  code: z.string().trim().min(2).max(50),
  name: z.string().trim().min(2).max(200),
  meityEmpanelmentNo: z.string().trim().min(2).max(100),
  gstin: gstinSchema.optional(),
  pan: panSchema.optional(),
  contactEmail: z.string().trim().email(),
  contactPhone: phoneSchema.optional(),
  meityCertUrl: safeDocUrlSchema.optional(),
  kycDocUrl: safeDocUrlSchema.optional(),
});

export const savedFile = z.string().startsWith('/api/upload/').length(48);
export const onboardProviderSchema = z.object({
  platform: z.string().trim().min(2).max(100),
  bankEvidence: savedFile,
  agreement: savedFile,
  securityCertificate: savedFile,
  residencyDeclaration: savedFile,
  agreementExpiry: z
    .string()
    .date()
    .transform((d) => new Date(d + 'T23:59:59Z'))
    .refine((d) => d > new Date()),
  code: z.string().trim().min(2).max(50).optional(),
  name: z.string().trim().min(2).max(200),
  meityEmpanelmentNo: z.string().trim().min(2).max(100),
  gstin: gstinSchema.optional(),
  pan: panSchema.optional(),
  contactEmail: z.string().trim().email(),
  contactPhone: phoneSchema.optional(),
  meityCertUrl: savedFile,
  kycDocUrl: savedFile,
});

// Rate Cards
export const rateCardItemSchema = z.object({
  skuCode: z.string().trim().min(1).max(100),
  serviceCategory: z.string().trim().min(1).max(100),
  serviceName: z.string().trim().min(1).max(300),
  unit: z.string().trim().min(1).max(50),
  unitRate: positiveDecimalStringSchema,
  currency: z.string().trim().min(3).max(5).optional().default('INR'),
  gstPercent: decimalStringSchema.optional().default('18.00'),
  effectiveFrom: z.string().datetime().optional(),
  effectiveTo: z.string().datetime().optional(),
});

export const bulkRateCardSchema = z.object({
  items: z
    .array(rateCardItemSchema)
    .min(1, 'At least one rate card item is required'),
});

export const verifyRateCardItemSchema = z.object({
  reviewedAt: z.string().datetime(),
  isApproved: z.boolean(),
});

// Requisitions
export const requisitionLineItemSchema = z.object({
  skuCode: z.string().trim().min(1),
  serviceName: z.string().trim().min(1),
  quantity: z.number().int().positive(),
  unitRate: positiveDecimalStringSchema,
});

export const createRequisitionSchema = z.object({
  departmentId: z.string().trim().min(1).optional(),
  projectId: z.string().trim().min(1),
  cloudProviderId: z.string().trim().min(1),
  title: z.string().trim().min(3).max(300),
  justification: z.string().trim().max(2000).optional(),
  lineItems: z
    .array(requisitionLineItemSchema)
    .min(1, 'At least one line item is required'),
  durationMonths: z.number().int().min(1).max(120),
  submitImmediately: z.boolean().optional().default(false),
});

export const mahaitReviewSchema = z.object({
  decision: z.enum(['TECH_APPROVED', 'TECH_CLARIFICATION', 'REJECTED']),
  scrutinyRemarks: z
    .string()
    .trim()
    .min(1, 'Scrutiny remarks are required')
    .max(2000),
});

export const sanctionRequisitionSchema = z.object({
  validFrom: z.string().datetime().optional(),
  validTo: z.string().datetime().optional(),
  remarks: z.string().trim().max(1000).optional(),
});

export const recommendCspSchema = z.object({
  cloudProviderIds: z
    .array(z.string().trim().min(1))
    .min(1, 'Select at least one approved CSP to recommend')
    .max(20),
  scrutinyRemarks: z.string().trim().max(2000).optional(),
});

export const submitQuotationSchema = z.object({
  quotationNo: z.string().trim().min(2).max(100).optional(),
  monthlyCost: positiveDecimalStringSchema,
  validUntil: z
    .string()
    .date()
    .transform((d) => new Date(d + 'T23:59:59Z'))
    .optional(),
  remarks: z.string().trim().max(2000).optional(),
  quotationDocUrl: z.string().trim().min(1).optional(),
});

export const quotationDecisionSchema = z.object({
  decision: z.enum(['ACCEPT', 'REJECT']),
  remarks: z.string().trim().max(1000).optional(),
});

// Invoices
export const createInvoiceSchema = z.object({
  invoiceNo: z.string().trim().min(2).max(100),
  workOrderId: z.string().trim().min(1),
  billingPeriodStart: z.string().min(1),
  billingPeriodEnd: z.string().min(1),
  baseAmount: positiveDecimalStringSchema,
  invoiceDocUrl: z.string().trim().min(1).optional(),
});

export const verifyInvoiceSchema = z.object({
  action: z.enum(['MATCH_RATES', 'APPROVE_DELIVERY', 'DISPUTE']),
  disputeReason: z.string().trim().max(1000).optional(),
});

export const leg1RemittanceSchema = z.object({
  deptPaymentRef: z.string().trim().min(2).max(100),
  deptPaidAmount: positiveDecimalStringSchema.optional(),
  deptPaidAt: z.string().optional(),
});

export const leg2DisbursementSchema = z.object({
  action: z
    .enum(['DISBURSE', 'DISPUTED_ON_HOLD'])
    .optional()
    .default('DISBURSE'),
  mahaitDisbursementRef: z.string().trim().min(2).max(100).optional(),
  mahaitDisbursedAmount: positiveDecimalStringSchema.optional(),
  mahaitDisbursedAt: z.string().optional(),
  disputeReason: z.string().trim().max(1000).optional(),
});

export const invoiceStatusQuerySchema = z
  .nativeEnum(PaymentLedgerStatus)
  .optional();

export function formatZodError(error: z.ZodError): Record<string, string[]> {
  const fieldErrors: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const key = issue.path.length > 0 ? issue.path.join('.') : '_root';
    if (!fieldErrors[key]) {
      fieldErrors[key] = [];
    }
    fieldErrors[key].push(issue.message);
  }
  return fieldErrors;
}
