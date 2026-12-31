import { Prisma, PrismaClient, Role } from '@prisma/client';
import { Request } from 'express';

export type PrismaTx = Prisma.TransactionClient | PrismaClient;

type AuditActor = { role: Role; departmentId: string | null; cloudProviderId: string | null };

// Use the organisation at event time, not the actor's current assignment. Older
// records without a verified snapshot remain available to platform auditors only.
export function auditScope(user: AuditActor): Prisma.AuditLogWhereInput {
  if (user.role.startsWith('DEPT_') || user.role === Role.CSP_PROVIDER) {
    const tenant = auditTenant(user);
    return tenant ? { newState: { path: ['_auditTenant'], equals: tenant } } : { id: { in: [] } };
  }
  return {};
}

export function auditTenant(user?: AuditActor | null): string | undefined {
  if (user?.role.startsWith('DEPT_') && user.departmentId) return `department:${user.departmentId}`;
  if (user?.role === Role.CSP_PROVIDER && user.cloudProviderId) return `provider:${user.cloudProviderId}`;
}

export interface AuditLogInput {
  actorTenant?: string;
  actorId?: string | null;
  actorEmail?: string | null;
  actorRole?: Role | null;
  action: string;
  entityType: string;
  entityId: string;
  previousState?: Prisma.InputJsonValue | null;
  newState?: Prisma.InputJsonValue | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}

export function getRequestMetadata(req: Request): {
  actorTenant?: string;
  ipAddress: string;
  userAgent: string;
} {
  const forwarded = req.headers['x-forwarded-for'];
  const forwardedStr = Array.isArray(forwarded) ? forwarded[0] : forwarded;
  const realIp = req.headers['x-real-ip'];
  const realIpStr = Array.isArray(realIp) ? realIp[0] : realIp;
  const ipAddress =
    forwardedStr?.split(',')[0]?.trim() ||
    realIpStr ||
    req.ip ||
    '127.0.0.1';
  const ua = req.headers['user-agent'];
  const userAgent = (Array.isArray(ua) ? ua[0] : ua) || 'unknown';
  return { ipAddress, userAgent, actorTenant: auditTenant(req.user) };
}

export async function recordAuditLog(
  db: PrismaTx,
  input: AuditLogInput
): Promise<void> {
  const state = input.newState;
  const snapshot = input.actorTenant ? {
    ...(state && typeof state === 'object' && !Array.isArray(state) ? state : { value: state ?? null }),
    _auditTenant: input.actorTenant,
  } : state;
  await db.auditLog.create({
    data: {
      actorId: input.actorId ?? null,
      actorEmail: input.actorEmail ?? null,
      actorRole: input.actorRole ?? null,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      previousState:
        input.previousState === null || input.previousState === undefined
          ? Prisma.JsonNull
          : input.previousState,
      newState:
        snapshot ?? Prisma.JsonNull,
      ipAddress: input.ipAddress ?? null,
      userAgent: input.userAgent ?? null,
    },
  });
}
