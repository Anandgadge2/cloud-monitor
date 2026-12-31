import { PaymentLedgerStatus, Role } from '@prisma/client';
import { prisma } from './prisma';
import { sendNotificationEmail } from './mailer';

export type NotificationType = 'SECURITY' | 'APPROVAL' | 'FINANCE' | 'ALERT' | 'INFO';

export interface NotifyUserPayload {
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  link?: string;
  sendEmail?: boolean;
}

/**
 * Best-effort notification writer: records in-app Notification row(s) and
 * sends email only to users who have emailNotifications enabled.
 * Never throws into callers so primary workflows stay resilient.
 */
export async function notifyUsers(payloads: NotifyUserPayload[]): Promise<void> {
  if (payloads.length === 0) return;
  try {
    const userIds = [...new Set(payloads.map((p) => p.userId))];
    const users = await prisma.user.findMany({
      where: { id: { in: userIds }, isActive: true },
      select: { id: true, email: true, name: true, emailNotifications: true },
    });
    const userMap = new Map(users.map((u) => [u.id, u]));

    const valid = payloads.filter((p) => userMap.has(p.userId));
    if (valid.length === 0) return;

    await prisma.notification.createMany({
      data: valid.map((p) => ({
        userId: p.userId,
        type: p.type,
        title: p.title.slice(0, 160),
        message: p.message.slice(0, 1000),
        link: p.link ?? null,
      })),
    });

    const emailJobs = valid
      .filter((p) => p.sendEmail !== false && userMap.get(p.userId)?.emailNotifications)
      .map((p) => {
        const u = userMap.get(p.userId)!;
        return sendNotificationEmail({
          to: u.email,
          recipientName: u.name,
          title: p.title,
          message: p.message,
          actionUrl: p.link,
          category: p.type,
        }).catch(() => undefined);
      });

    await Promise.allSettled(emailJobs);
  } catch (err) {
    console.error('[notifications] failed:', err instanceof Error ? err.message : 'unknown');
  }
}

export async function notifyRoles(
  filter: {
    roles: Role[];
    departmentId?: string | null;
    cloudProviderId?: string | null;
    excludeUserId?: string;
  },
  content: Omit<NotifyUserPayload, 'userId'>
): Promise<void> {
  try {
    const recipients = await prisma.user.findMany({
      where: {
        isActive: true,
        role: { in: filter.roles },
        ...(filter.departmentId ? { departmentId: filter.departmentId } : {}),
        ...(filter.cloudProviderId ? { cloudProviderId: filter.cloudProviderId } : {}),
        ...(filter.excludeUserId ? { id: { not: filter.excludeUserId } } : {}),
      },
      select: { id: true },
    });
    if (recipients.length === 0) return;
    await notifyUsers(recipients.map((r) => ({ userId: r.id, ...content })));
  } catch (err) {
    console.error('[notifications/roles] failed:', err instanceof Error ? err.message : 'unknown');
  }
}

export interface AlertScanSummary {
  overdueInvoices: number;
  expiringProviders: number;
  budgetAlerts: number;
  notificationsCreated: number;
}

/**
 * Scans overdue invoices (>30d), CSP agreements expiring within 30 days,
 * and approved projects at >=80% budget utilization. Deduplicates alerts
 * created within the last 24 hours so repeated scans stay clean.
 */
export async function scanOperationalAlerts(): Promise<AlertScanSummary> {
  const now = new Date();
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 86400000);
  const thirtyDaysAhead = new Date(now.getTime() + 30 * 86400000);
  const oneDayAgo = new Date(now.getTime() - 86400000);

  const [overdueInvoices, expiringProviders, projects, admins, recentTitles] =
    await Promise.all([
      prisma.invoice.findMany({
        where: {
          status: { not: PaymentLedgerStatus.MAHAIT_DISBURSED_TO_CSP },
          createdAt: { lt: thirtyDaysAgo },
        },
        select: {
          id: true,
          invoiceNo: true,
          createdAt: true,
          workOrder: {
            select: {
              requisition: { select: { departmentId: true } },
            },
          },
        },
        take: 100,
      }),
      prisma.cloudProvider.findMany({
        where: {
          status: 'APPROVED',
          agreementExpiry: { lte: thirtyDaysAhead },
        },
        select: { id: true, name: true, code: true, agreementExpiry: true },
        take: 50,
      }),
      prisma.project.findMany({
        where: { status: 'APPROVED', sanctionedBudget: { gt: 0 } },
        select: {
          id: true,
          code: true,
          name: true,
          departmentId: true,
          sanctionedBudget: true,
          utilizedBudget: true,
        },
        take: 200,
      }),
      prisma.user.findMany({
        where: {
          isActive: true,
          role: { in: [Role.MAHAIT_ADMIN, Role.MAHAIT_FINANCE, Role.MAHAIT_REVIEWER] },
        },
        select: { id: true },
      }),
      prisma.notification.findMany({
        where: { createdAt: { gte: oneDayAgo } },
        select: { userId: true, title: true },
      }),
    ]);

  const seen = new Set(recentTitles.map((n) => `${n.userId}::${n.title}`));
  const queue: NotifyUserPayload[] = [];
  const pushUnique = (payload: NotifyUserPayload) => {
    const key = `${payload.userId}::${payload.title}`;
    if (seen.has(key)) return;
    seen.add(key);
    queue.push(payload);
  };

  for (const inv of overdueInvoices) {
    const ageDays = Math.floor((now.getTime() - inv.createdAt.getTime()) / 86400000);
    const title = `Overdue Invoice: ${inv.invoiceNo}`;
    const message = `Invoice ${inv.invoiceNo} has been pending for ${ageDays} days. Please review and process settlement.`;
    for (const a of admins) {
      pushUnique({
        userId: a.id,
        type: 'ALERT',
        title,
        message,
        link: `/dashboard/payments/${inv.id}`,
        sendEmail: ageDays >= 30,
      });
    }
  }

  for (const csp of expiringProviders) {
    const expStr = csp.agreementExpiry
      ? csp.agreementExpiry.toISOString().slice(0, 10)
      : 'soon';
    const title = `Agreement Expiry Alert: ${csp.code}`;
    const message = `CSP ${csp.name} (${csp.code}) empanelment agreement expires on ${expStr}.`;
    for (const a of admins) {
      pushUnique({
        userId: a.id,
        type: 'ALERT',
        title,
        message,
        link: '/dashboard/onboarding/csps',
      });
    }
  }

  let budgetAlertCount = 0;
  for (const proj of projects) {
    const sanctioned = Number(proj.sanctionedBudget);
    const utilized = Number(proj.utilizedBudget);
    if (sanctioned <= 0) continue;
    const pct = (utilized / sanctioned) * 100;
    if (pct < 80) continue;
    budgetAlertCount++;
    const title = `Budget Alert (${Math.round(pct)}%): ${proj.code}`;
    const message = `Project ${proj.name} (${proj.code}) has utilized ${pct.toFixed(1)}% of its sanctioned budget.`;
    const deptAdmins = await prisma.user.findMany({
      where: {
        isActive: true,
        departmentId: proj.departmentId,
        role: { in: [Role.DEPT_APPROVING_AUTH, Role.DEPT_NODAL_OFFICER] },
      },
      select: { id: true },
    });
    for (const recipient of [...admins, ...deptAdmins]) {
      pushUnique({
        userId: recipient.id,
        type: 'ALERT',
        title,
        message,
        link: '/dashboard/onboarding/projects',
      });
    }
  }

  if (queue.length > 0) {
    await notifyUsers(queue);
  }

  return {
    overdueInvoices: overdueInvoices.length,
    expiringProviders: expiringProviders.length,
    budgetAlerts: budgetAlertCount,
    notificationsCreated: queue.length,
  };
}
