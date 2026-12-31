import { createHash, createHmac, randomUUID } from 'node:crypto';
import { prisma } from './prisma';
import jwt, { JwtPayload } from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { Request, Response } from 'express';
import { Prisma, Role } from '@prisma/client';
import { DynamicRoleSummary, resolveUserAccess } from './permissions';

// Apply at login, password recovery and every live session check.
export const approvedAccount: Prisma.UserWhereInput = {
  isActive: true,
  OR: [
    {
      role: { in: ['DEPT_NODAL_OFFICER', 'DEPT_APPROVING_AUTH'] },
      department: {
        status: 'APPROVED'
      }
    },
    {
      role: 'CSP_PROVIDER',
      cloudProvider: {
        status: 'APPROVED'
      }
    },
    {
      role: { in: ['MAHAIT_ADMIN', 'MAHAIT_REVIEWER', 'MAHAIT_FINANCE', 'AUDITOR'] }
    },
  ],
};

export const SESSION_COOKIE_NAME = 'mahait_session';
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24; // 24 hours
const SESSION_MAX_AGE_MS = SESSION_MAX_AGE_SECONDS * 1000;

function getJwtSecret(): string {
  if (!process.env.JWT_SECRET) throw new Error('Missing JWT_SECRET');
  return process.env.JWT_SECRET;
}

export interface SessionPayload {
  factor?: string;
  sessionId?: string;
  version?: number;
  sub: string;
  email: string;
  name: string;
  role: Role;
  departmentId: string | null;
  cloudProviderId: string | null;
  permissions?: string[];
  dynamicRoles?: DynamicRoleSummary[];
}

let cachedTotpRaw: string | undefined;
let cachedTotpMap: Record<string, unknown> = {};

function getTotpKeys(): Record<string, unknown> {
  const raw = process.env.PORTAL_TOTP_KEYS || '{}';
  if (raw !== cachedTotpRaw) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new Error('Invalid account verification configuration');
    }
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      throw new Error('Invalid account verification configuration');
    }
    cachedTotpRaw = raw;
    cachedTotpMap = parsed as Record<string, unknown>;
  }
  return cachedTotpMap;
}

export function enrolment(id: string) {
  const keys = getTotpKeys();
  const secret = Object.prototype.hasOwnProperty.call(keys, id)
    ? keys[id]
    : undefined;
  if (secret !== undefined && (typeof secret !== 'string' || !secret.trim()))
    throw Error('Invalid account verification configuration');
  return {
    secret: secret as string | undefined,
    factor: secret
      ? createHmac('sha256', getJwtSecret())
          .update(JSON.stringify([id, secret]))
          .digest('hex')
      : undefined,
  };
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(
  password: string,
  passwordHash: string
): Promise<boolean> {
  return bcrypt.compare(password, passwordHash);
}

// This grant cannot be presented as a session, even before the database check.
function firstPasswordKey() {
  return createHmac('sha256', getJwtSecret()).update('first-password:v1').digest();
}

export function signFirstPasswordToken(id: string, version: number, factor?: string): string {
  return jwt.sign({ version, factor }, firstPasswordKey(), {
    algorithm: 'HS256', subject: id, audience: 'first-password', expiresIn: '10m',
  });
}

export function verifyFirstPasswordToken(token: string) {
  try {
    const grant = jwt.verify(token, firstPasswordKey(), {
      algorithms: ['HS256'], audience: 'first-password',
    });
    if (typeof grant === 'string' || typeof grant.sub !== 'string' ||
        !Number.isSafeInteger(grant.version)) return null;
    const { factor } = enrolment(grant.sub);
    if (factor !== grant.factor || (!factor && process.env.PORTAL_REQUIRE_MFA === 'true')) return null;
    return { id: grant.sub, sessionVersion: grant.version as number };
  } catch {
    return null;
  }
}

export function resetCodeDigest(
  user: { id: string; email: string; sessionVersion: number }, expiresAt: Date, code: string
): string {
  return createHmac('sha256', getJwtSecret())
    .update(JSON.stringify(['reset:v1', user.id, user.email, user.sessionVersion, expiresAt.getTime(), code]))
    .digest('hex');
}

export async function signSessionToken(
  payload: SessionPayload
): Promise<string> {
  return jwt.sign(
    {
      factor: payload.factor,
      version: payload.version ?? 0,
      email: payload.email,
      name: payload.name,
      role: payload.role,
      departmentId: payload.departmentId,
      cloudProviderId: payload.cloudProviderId,
    },
    getJwtSecret(),
    {
      algorithm: 'HS256',
      jwtid: randomUUID(),
      subject: payload.sub,
      expiresIn: SESSION_MAX_AGE_SECONDS,
    }
  );
}

export async function verifySessionToken(
  token: string
): Promise<SessionPayload | null> {
  try {
    const decoded = jwt.verify(token, getJwtSecret(), {
      algorithms: ['HS256'],
    });

    if (typeof decoded === 'string' || !decoded) {
      return null;
    }

    const payload = decoded as JwtPayload;

    if (
      typeof payload.sub !== 'string' ||
      typeof payload.email !== 'string' ||
      typeof payload.name !== 'string' ||
      typeof payload.role !== 'string'
    ) {
      return null;
    }

    const { factor } = enrolment(payload.sub);
    if (
      (!factor && process.env.PORTAL_REQUIRE_MFA === 'true') ||
      factor !== payload.factor
    )
      return null;
    return {
      sessionId: createHash('sha256').update(token).digest('hex'),
      version: Number(payload.version ?? 0),
      sub: payload.sub,
      email: payload.email,
      name: payload.name,
      role: payload.role as Role,
      departmentId:
        typeof payload.departmentId === 'string' ? payload.departmentId : null,
      cloudProviderId:
        typeof payload.cloudProviderId === 'string'
          ? payload.cloudProviderId
          : null,
    };
  } catch {
    return null;
  }
}

export async function getSessionUser(
  req: Request
): Promise<SessionPayload | null> {
  const token = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  if (!token) {
    return null;
  }
  const session = await verifySessionToken(token);
  if (!session) return null;
  const live = await prisma.user.findUnique({
    where: {
      id: session.sub,
      temporaryPasswordExpiresAt: null,
      AND: [approvedAccount],
      auditLogs: {
        none: {
          entityType: 'Session',
          entityId: session.sessionId,
          action: 'LOGOUT',
        },
      },
    },
    select: {
      isActive: true,
      sessionVersion: true,
      role: true,
      departmentId: true,
      cloudProviderId: true,
    },
  });
  if (
    !live?.isActive ||
    live.sessionVersion !== session.version ||
    live.role !== session.role ||
    live.departmentId !== session.departmentId ||
    live.cloudProviderId !== session.cloudProviderId
  )
    return null;
  const access = await resolveUserAccess(
    session.sub,
    live.role,
    live
  );
  return {
    ...session,
    permissions: access.permissions,
    dynamicRoles: access.dynamicRoles,
  };
}

export function attachSessionCookie(res: Response, token: string): void {
  const isProd = process.env.NODE_ENV === 'production';
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: isProd ? 'none' : 'lax',
    secure: isProd,
    path: '/',
    maxAge: SESSION_MAX_AGE_MS,
  });
}

export function clearSessionCookie(res: Response): void {
  const isProd = process.env.NODE_ENV === 'production';
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    sameSite: isProd ? 'none' : 'lax',
    secure: isProd,
    path: '/',
  });
}
