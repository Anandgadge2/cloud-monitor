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
  req.user = user;
  next();
}

export function requireRole(allowedRoles: Role[]): RequestHandler {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = req.user ?? (await getSessionUser(req));
      if (!user) {
        apiError(res, 'Authentication required', 401);
        return;
      }
      req.user = user;

      // A missing tenant must never turn a scoped list into an unfiltered read.
      const department =
        user.role === Role.DEPT_NODAL_OFFICER ||
        user.role === Role.DEPT_APPROVING_AUTH;
      if (
        (department && !user.departmentId) ||
        (user.role === Role.CSP_PROVIDER && !user.cloudProviderId)
      ) {
        apiError(res, 'Missing organisation assignment', 403);
        return;
      }

      if (allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
        apiError(
          res,
          `Forbidden: role ${user.role} is not permitted for this operation`,
          403
        );
        return;
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}

export function requirePermission(permissionKey: string): RequestHandler {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = req.user ?? (await getSessionUser(req));
      if (!user) {
        apiError(res, 'Authentication required', 401);
        return;
      }
      req.user = user;

      const department =
        user.role === Role.DEPT_NODAL_OFFICER ||
        user.role === Role.DEPT_APPROVING_AUTH;
      if (
        (department && !user.departmentId) ||
        (user.role === Role.CSP_PROVIDER && !user.cloudProviderId)
      ) {
        apiError(res, 'Missing organisation assignment', 403);
        return;
      }

      if (user.role === Role.MAHAIT_ADMIN) {
        next();
        return;
      }

      const perms = user.permissions ?? [];
      if (!perms.includes(permissionKey)) {
        apiError(
          res,
          `Forbidden: missing required permission "${permissionKey}"`,
          403
        );
        return;
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}

export function requireRoleOrPermission(
  allowedRoles: Role[],
  permissionKey: string
): RequestHandler {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = req.user ?? (await getSessionUser(req));
      if (!user) {
        apiError(res, 'Authentication required', 401);
        return;
      }
      req.user = user;

      const department =
        user.role === Role.DEPT_NODAL_OFFICER ||
        user.role === Role.DEPT_APPROVING_AUTH;
      if (
        (department && !user.departmentId) ||
        (user.role === Role.CSP_PROVIDER && !user.cloudProviderId)
      ) {
        apiError(res, 'Missing organisation assignment', 403);
        return;
      }

      if (user.role === Role.MAHAIT_ADMIN) {
        next();
        return;
      }

      const hasRole = allowedRoles.includes(user.role);
      const hasPerm = (user.permissions ?? []).includes(permissionKey);
      if (!hasRole && !hasPerm) {
        apiError(
          res,
          `Forbidden: requires role or permission "${permissionKey}"`,
          403
        );
        return;
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}
