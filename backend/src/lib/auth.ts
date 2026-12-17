import jwt, { JwtPayload } from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { Request, Response } from 'express';
import { Role } from '@prisma/client';

export const SESSION_COOKIE_NAME = 'mahait_session';
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24; // 24 hours
const SESSION_MAX_AGE_MS = SESSION_MAX_AGE_SECONDS * 1000;

function getJwtSecret(): string {
  return process.env.JWT_SECRET || 'dev-mahait-secret-change-in-prod';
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
  return jwt.sign(
    {
      email: payload.email,
      name: payload.name,
      role: payload.role,
      departmentId: payload.departmentId,
      cloudProviderId: payload.cloudProviderId,
    },
    getJwtSecret(),
    {
      algorithm: 'HS256',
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
