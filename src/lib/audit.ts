import { Prisma, PrismaClient, Role } from '@prisma/client';
import { NextRequest } from 'next/server';

export type PrismaTx = Prisma.TransactionClient | PrismaClient;

export interface AuditLogInput {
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

export function getRequestMetadata(req: NextRequest): {
  ipAddress: string;
  userAgent: string;
} {
  const forwarded = req.headers.get('x-forwarded-for');
  const realIp = req.headers.get('x-real-ip');
  const ipAddress = forwarded?.split(',')[0]?.trim() || realIp || '127.0.0.1';
  const userAgent = req.headers.get('user-agent') || 'unknown';
  return { ipAddress, userAgent };
}

export async function recordAuditLog(
  db: PrismaTx,
  input: AuditLogInput
): Promise<void> {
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
        input.newState === null || input.newState === undefined
          ? Prisma.JsonNull
          : input.newState,
      ipAddress: input.ipAddress ?? null,
      userAgent: input.userAgent ?? null,
    },
  });
}
