import { NextRequest, NextResponse } from 'next/server';
import { Role } from '@prisma/client';
import { getSessionUser, SessionPayload } from '@/lib/auth';

export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  details?: unknown;
}

export function apiSuccess<T>(data: T, status = 200): NextResponse<ApiResponse<T>> {
  return NextResponse.json({ success: true, data }, { status });
}

export function apiError(
  error: string,
  status = 400,
  details?: unknown
): NextResponse<ApiResponse<never>> {
  const body: ApiResponse<never> = { success: false, error };
  if (details !== undefined) {
    body.details = details;
  }
  return NextResponse.json(body, { status });
}

export type AuthGuardResult =
  | { authorized: true; user: SessionPayload }
  | { authorized: false; response: NextResponse<ApiResponse<never>> };

export async function requireAuth(
  req: NextRequest,
  allowedRoles?: Role[]
): Promise<AuthGuardResult> {
  const user = await getSessionUser(req);

  if (!user) {
    return {
      authorized: false,
      response: apiError('Authentication required', 401),
    };
  }

  if (allowedRoles && allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
    return {
      authorized: false,
      response: apiError(
        `Forbidden: role ${user.role} is not permitted for this operation`,
        403
      ),
    };
  }

  return { authorized: true, user };
}

export const ALL_ROLES: Role[] = [
  Role.DEPT_NODAL_OFFICER,
  Role.DEPT_APPROVING_AUTH,
  Role.CSP_PROVIDER,
  Role.MAHAIT_REVIEWER,
  Role.MAHAIT_FINANCE,
  Role.MAHAIT_ADMIN,
  Role.AUDITOR,
];
