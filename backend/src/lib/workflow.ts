import { z } from 'zod';
import { Prisma, Role } from '@prisma/client';
import { Request, Response, RequestHandler } from 'express';
import { SessionPayload } from './auth';
import { prisma } from './prisma';
import { apiError } from './rbac';
import { getRequestMetadata, recordAuditLog, PrismaTx } from './audit';
import { requisitionLineItemSchema } from './validations';
import { round2 } from './finance';

export class Rule extends Error {
  constructor(
    message: string,
    public status = 409
  ) {
    super(message);
  }
}
export function check(ok: unknown, message: string, status = 409): asserts ok {
  if (!ok) throw new Rule(message, status);
}
export function endpoint(
  fn: (req: Request, res: Response) => Promise<void>
): RequestHandler {
  return (req, res, next) => {
    fn(req, res).catch((e) => {
      if (e instanceof Rule) return apiError(res, e.message, e.status);
      if (e instanceof z.ZodError)
        return apiError(
          res,
          e.issues
            .map((i) => i.path.join('.') + ' ' + i.message)
            .join(', ')
            .slice(0, 350),
          400
        );
      if (e.code === 'P2002' || e.code === 'P2034' || e.code === 'P2025')
        return apiError(
          res,
          'Duplicate or changed record. Refresh and review.',
          409
        );
      next(e);
    });
  };
}
export function scope(u: SessionPayload): Prisma.WorkOrderWhereInput {
  if (u.role === Role.CSP_PROVIDER)
    return { cloudProviderId: u.cloudProviderId! };
  if (u.role.startsWith('DEPT_'))
    return { requisition: { departmentId: u.departmentId! } };
  return {};
}
export function audit(
  tx: PrismaTx,
  req: Request,
  action: string,
  entityType: string,
  entityId: string,
  newState: Prisma.InputJsonValue,
  previousState?: Prisma.InputJsonValue
) {
  const u = req.user!;
  return recordAuditLog(tx, {
    actorId: u.sub,
    actorRole: u.role,
    actorEmail: u.email,
    action,
    entityType,
    entityId,
    newState,
    previousState,
    ...getRequestMetadata(req),
  });
}
export const serial = <T>(fn: (tx: Prisma.TransactionClient) => Promise<T>) =>
  prisma.$transaction(fn, { isolationLevel: 'Serializable', timeout: 20000 });
export const lines = z.array(requisitionLineItemSchema).min(1).max(500);
export async function approvedItems(
  tx: PrismaTx,
  provider: string,
  input: unknown
) {
  const items = lines.parse(input),
    now = new Date();
  const rates = await tx.rateCardItem.findMany({
    where: {
      cloudProviderId: provider,
      skuCode: { in: items.map((i) => i.skuCode) },
      currency: 'INR',
      isApproved: true,
      effectiveFrom: { lte: now },
      OR: [{ effectiveTo: null }, { effectiveTo: { gte: now } }],
    },
  });
  check(
    rates.length === items.length,
    'Each service must have a unique, active, approved INR rate.'
  );
  return items.map((item) => {
    const rate = rates.find((r) => r.skuCode === item.skuCode);
    check(
      rate && rate.gstPercent.equals(18) && rate.unitRate.equals(item.unitRate),
      'Rate changed or unsupported tax rate. Review the catalogue.'
    );
    return {
      ...item,
      serviceName: rate.serviceName,
      unitRate: rate.unitRate.toFixed(2),
    };
  });
}
export function usageCost(
  contract: unknown,
  rows: { skuCode: string; quantity: string }[]
) {
  const ordered = lines.parse(contract);
  const seen = new Set<string>();
  let total = round2(0);
  const items = rows.map((r) => {
    const line = ordered.find((l) => l.skuCode === r.skuCode);
    check(
      line && !seen.has(r.skuCode),
      'Unknown or duplicate SKU: ' + r.skuCode
    );
    seen.add(r.skuCode);
    check(
      /^\d{1,10}(\.\d{1,6})?$/.test(r.quantity) &&
        Number(r.quantity) <= line.quantity,
      'Invalid or excessive quantity for ' + r.skuCode
    );
    const amount = round2(round2(line.unitRate).times(r.quantity));
    total = total.add(amount);
    return { ...r, unitRate: line.unitRate, amount: amount.toFixed(2) };
  });
  check(
    seen.size === ordered.length,
    'Include every contracted SKU. Use zero for idle services.'
  );
  return { items, amount: total.toFixed(2) };
}
export const usageRow = z.object({
  skuCode: z.string().trim().min(1),
  quantity: z.string().trim(),
});

// Ownership alone does not survive a role change or transfer. A document
// without assignment metadata can still be read through an authorized record.
export function uploadContext(user: SessionPayload) {
  return JSON.stringify([user.role, user.departmentId, user.cloudProviderId]);
}
export async function ownsFiles(user: SessionPayload, urls: string[]) {
  const ids = urls.map((url) => url.slice('/api/upload/'.length));
  const files = await prisma.$queryRaw<{ id: string }[]>`
 SELECT f.id FROM "UploadedFile" f
 WHERE f.owner_id=${user.sub} AND f.id IN (${Prisma.join(ids)})
 AND EXISTS (SELECT 1 FROM "AuditLog" a WHERE a."entityType"='Upload'
 AND a."entityId"=f.id AND a.action='DOCUMENT_UPLOADED'
 AND a."actorId"=f.owner_id AND a."newState"->>'assignment'=${uploadContext(user)})`;
  return files.length === urls.length;
}

export function termEnd(start: Date, months: number) {
  const end = new Date(start);
  end.setUTCMonth(end.getUTCMonth() + months, 1);
  const lastDay = new Date(
    Date.UTC(end.getUTCFullYear(), end.getUTCMonth() + 1, 0)
  ).getUTCDate();
  end.setUTCDate(Math.min(start.getUTCDate(), lastDay));
  return end;
}
