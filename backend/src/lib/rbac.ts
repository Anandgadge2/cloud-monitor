import { Response } from 'express';
import { Role } from '@prisma/client';

export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  details?: unknown;
}

export function apiSuccess<T>(res: Response, data: T, status = 200): void {
  res.status(status).json({ success: true, data } satisfies ApiResponse<T>);
}

export function apiError(
  res: Response,
  error: string,
  status = 400,
  details?: unknown
): void {
  const body: ApiResponse<never> = { success: false, error };
  if (details !== undefined) {
    body.details = details;
  }
  res.status(status).json(body);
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
