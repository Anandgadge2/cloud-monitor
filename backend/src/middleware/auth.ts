import { NextFunction, Request, RequestHandler, Response } from 'express';
import { Role } from '@prisma/client';
import { getSessionUser, SessionPayload } from '../lib/auth';
import { apiError } from '../lib/rbac';

declare global {
  namespace Express {
    interface Request {
      user?: SessionPayload;
    }
  }
}

export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const user = await getSessionUser(req).catch(next);
  if (user === undefined) return;
  if (!user) {
    apiError(res, 'Authentication required', 401);
    return;
  }
  if ((user.role.startsWith('DEPT_') && !user.departmentId) ||
      (user.role === Role.CSP_PROVIDER && !user.cloudProviderId)) {
    apiError(res, 'Missing organisation assignment', 403);
    return;
  }
  req.user = user;
  next();
}

export function hasPermission(user: Pick<SessionPayload, 'role' | 'permissions'>, ...keys: string[]): boolean {
  return user.role === Role.MAHAIT_ADMIN || keys.some(key => user.permissions?.includes(key));
}

// Always mount after requireAuth. Role labels never override revoked grants.
export function requireAnyPermission(...keys: string[]): RequestHandler {
  return (req, res, next) => {
    if (!req.user) return apiError(res, 'Authentication required', 401);
    if (!hasPermission(req.user, ...keys)) return apiError(res, 'Permission denied', 403);
    next();
  };
}

export function requirePermission(key: string): RequestHandler {
  return requireAnyPermission(key);
}
