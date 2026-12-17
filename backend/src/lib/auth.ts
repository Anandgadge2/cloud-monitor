import bcrypt from 'bcryptjs';
import { Request, Response } from 'express';
import { Role } from '@prisma/client';

let josePromise: Promise<typeof import('jose')> | null = null;
function loadJose(): Promise<typeof import('jose')> {
  if (!josePromise) {
    josePromise = new Function("return import('jose')")() as Promise<
      typeof import('jose')
    >;
  }
  return josePromise;
}

export const SESSION_COOKIE_NAME = 'mahait_session';
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24; // 24 hours
const SESSION_MAX_AGE_MS = SESSION_MAX_AGE_SECONDS * 1000;

function getJwtSecret(): Uint8Array {
  const secret = process.env.JWT_SECRET || 'dev-mahait-secret-change-in-prod';
  return new TextEncoder().encode(secret);
}

export interface SessionPayload {
  sub: string;
  email: string;
  name: string;
  role: Role;
  departmentId: string | null;
  cloudProviderId: string | null;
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

export async function signSessionToken(payload: SessionPayload): Promise<string> {
  const { SignJWT } = await loadJose();
  return new SignJWT({
    email: payload.email,
    name: payload.name,
    role: payload.role,
    departmentId: payload.departmentId,
    cloudProviderId: payload.cloudProviderId,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(payload.sub)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE_SECONDS}s`)
    .sign(getJwtSecret());
}

export async function verifySessionToken(
  token: string
): Promise<SessionPayload | null> {
  try {
    const { jwtVerify } = await loadJose();
    const { payload } = await jwtVerify(token, getJwtSecret(), {
      algorithms: ['HS256'],
    });

    if (
      typeof payload.sub !== 'string' ||
      typeof payload.email !== 'string' ||
      typeof payload.name !== 'string' ||
      typeof payload.role !== 'string'
    ) {
      return null;
    }

    return {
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
  return verifySessionToken(token);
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
