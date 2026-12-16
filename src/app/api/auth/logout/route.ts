import { NextRequest } from 'next/server';
import { clearSessionCookie, getSessionUser } from '@/lib/auth';
import { apiSuccess } from '@/lib/rbac';
import { prisma } from '@/lib/prisma';
import { getRequestMetadata, recordAuditLog } from '@/lib/audit';

export async function POST(req: NextRequest) {
  const user = await getSessionUser(req);

  if (user) {
    const meta = getRequestMetadata(req);
    await recordAuditLog(prisma, {
      actorId: user.sub,
      actorEmail: user.email,
      actorRole: user.role,
      action: 'LOGOUT',
      entityType: 'User',
      entityId: user.sub,
      ...meta,
    }).catch(() => {});
  }

  const response = apiSuccess({ loggedOut: true });
  clearSessionCookie(response);
  return response;
}
