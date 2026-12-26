import { termEnd, approvedItems, ownsFiles, Rule, serial } from '../lib/workflow';
import { randomUUID } from 'node:crypto';
import { listWindow } from '../lib/pagination';
import { Router } from 'express';
import { Prisma, RequisitionStatus, Role } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { ALL_ROLES, apiError, apiSuccess } from '../lib/rbac';
import {
  createRequisitionSchema,
  formatZodError,
  mahaitReviewSchema,
  quotationDecisionSchema,
  recommendCspSchema,
  sanctionRequisitionSchema,
  submitQuotationSchema,
} from '../lib/validations';
import {
  calcAvailableBudget,
  calcRequisitionFinancials,
  round2,
  toDecimal,
} from '../lib/finance';
import { getRequestMetadata, recordAuditLog } from '../lib/audit';
import { requireAuth, requireRole } from '../middleware/auth';

const router = Router();

const transitionDeptSchema = z.object({
  action: z.enum(['SUBMIT', 'DEPT_APPROVE', 'REJECT']),
  remarks: z.string().trim().max(1000).optional(),
});

router.get('/', requireAuth, requireRole(ALL_ROLES), async (req, res) => {
  try {
    const user = req.user!;
    const statusParam = req.query.status as RequisitionStatus | undefined;

    const where: Record<string, unknown> = {};
    if (
      (user.role === Role.DEPT_NODAL_OFFICER ||
        user.role === Role.DEPT_APPROVING_AUTH) &&
      user.departmentId
    ) {
      where.departmentId = user.departmentId;
    } else if (user.role === Role.CSP_PROVIDER && user.cloudProviderId) {
      where.OR = [
        { cloudProviderId: user.cloudProviderId },
        { quotations: { some: { cloudProviderId: user.cloudProviderId } } },
      ];
    }

    if (statusParam && Object.values(RequisitionStatus).includes(statusParam)) {
      where.status = statusParam;
    }

    const { match, window, result } = listWindow(req);
    if (match) {
      where.AND = [
        {
          OR: [
            { requisitionNo: match },
            { title: match },
            { department: { name: match } },
          ],
        },
      ];
    }
    if (req.query.view === 'list' && window.take) {
      const rows = await prisma.requisition.findMany({
        where,
        ...window,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        select: {
          id: true,
          cloudProviderId: true,
          cloudProvider: { select: { id: true, code: true, name: true } },
          requisitionNo: true,
          title: true,
          status: true,
          durationMonths: true,
          grandTotal: true,
          justification: true,
          lineItems: true,
          scrutinyRemarks: true,
          project: { select: { id: true, code: true, name: true } },
          department: { select: { id: true, code: true, name: true } },
          quotations: {
            ...(user.role === Role.CSP_PROVIDER && user.cloudProviderId
              ? { where: { cloudProviderId: user.cloudProviderId } }
              : {}),
            select: {
              id: true,
              requisitionId: true,
              cloudProviderId: true,
              quotationNo: true,
              status: true,
              monthlyCost: true,
              totalCost: true,
              gstAmount: true,
              grandTotal: true,
              validUntil: true,
              remarks: true,
              quotationDocUrl: true,
              recommendedAt: true,
              submittedAt: true,
              decidedAt: true,
              decisionRemarks: true,
              cloudProvider: {
                select: {
                  id: true,
                  code: true,
                  name: true,
                  meityEmpanelmentNo: true,
                },
              },
            },
            orderBy: [{ createdAt: 'asc' }],
          },
          workOrder: {
            select: {
              id: true,
              workOrderNo: true,
              issuedAt: true,
              totalContractValue: true,
            },
          },
        },
      });
      apiSuccess(res, result('requisitions', rows));
      return;
    }
    const requisitions = await prisma.requisition.findMany({
      where,
      include: {
        department: {
          select: { id: true, code: true, name: true, nameMr: true },
        },
        project: {
          select: {
            id: true,
            code: true,
            name: true,
            sanctionedBudget: true,
            utilizedBudget: true,
          },
        },
        cloudProvider: {
          select: {
            id: true,
            code: true,
            name: true,
            meityEmpanelmentNo: true,
          },
        },
        requestedBy: { select: { id: true, name: true, email: true } },
        quotations: {
          ...(user.role === Role.CSP_PROVIDER && user.cloudProviderId
            ? { where: { cloudProviderId: user.cloudProviderId } }
            : {}),
          include: {
            cloudProvider: {
              select: {
                id: true,
                code: true,
                name: true,
                meityEmpanelmentNo: true,
              },
            },
          },
          orderBy: [{ createdAt: 'asc' }],
        },
        workOrder: {
          select: {
            id: true,
            workOrderNo: true,
            issuedAt: true,
            totalContractValue: true,
          },
        },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      ...window,
    });

    apiSuccess(res, result('requisitions', requisitions));
  } catch {
    apiError(res, 'Failed to fetch requisitions', 500);
  }
});

router.post(
  '/',
  requireAuth,
  requireRole([Role.DEPT_NODAL_OFFICER, Role.MAHAIT_ADMIN]),
  async (req, res) => {
    try {
      const user = req.user!;
      const parsed = createRequisitionSchema.safeParse(req.body);
      if (!parsed.success) {
        apiError(
          res,
          'Invalid requisition payload',
          400,
          formatZodError(parsed.error)
        );
        return;
      }

      const data = parsed.data;
      const project = await prisma.project.findUnique({
        where: { id: data.projectId },
        include: { department: true },
      });
      if (!project) {
        apiError(res, 'Project not found', 404);
        return;
      }

      const targetDepartmentId = data.departmentId || project.departmentId;
      if (targetDepartmentId !== project.departmentId) {
        apiError(
          res,
          'Project does not belong to the specified department',
          400
        );
        return;
      }

      if (
        user.role === Role.DEPT_NODAL_OFFICER &&
        user.departmentId &&
        user.departmentId !== project.departmentId
      ) {
        apiError(
          res,
          'Forbidden: cannot create requisition for another department',
          403
        );
        return;
      }

      const provider = await prisma.cloudProvider.findUnique({
        where: { id: data.cloudProviderId },
      });
      if (!provider) {
        apiError(res, 'Cloud provider not found', 404);
        return;
      }

      if (
        project.status !== 'APPROVED' ||
        project.department.status !== 'APPROVED' ||
        provider.status !== 'APPROVED' ||
        (project.validUntil && project.validUntil < new Date()) ||
        (provider.agreementExpiry && provider.agreementExpiry < new Date())
      ) {
        apiError(
          res,
          'Use an approved and current department, project and provider.',
          409
        );
        return;
      }
      const financials = calcRequisitionFinancials(
        await approvedItems(prisma, provider.id, data.lineItems),
        data.durationMonths
      );
      const availableBudget = calcAvailableBudget(
        project.sanctionedBudget.toString(),
        project.utilizedBudget.toString()
      );

      if (availableBudget.lt(toDecimal(financials.grandTotal))) {
        apiError(
          res,
          `Insufficient project budget: available INR ${availableBudget.toFixed(2)}, required INR ${financials.grandTotal}`,
          400
        );
        return;
      }

      const initialStatus = data.submitImmediately
        ? RequisitionStatus.SUBMITTED_TO_APPROVING_AUTH
        : RequisitionStatus.DRAFT;

      const meta = getRequestMetadata(req);

      const requisition = await prisma.$transaction(async (tx) => {
        const requisitionNo =
          'REQ-' + new Date().getFullYear() + '-' + randomUUID().slice(0, 12);

        const created = await tx.requisition.create({
          data: {
            requisitionNo,
            departmentId: project.departmentId,
            projectId: project.id,
            cloudProviderId: provider.id,
            requestedById: user.sub,
            title: data.title,
            justification: data.justification,
            lineItems: financials.lineItems as unknown as Prisma.InputJsonValue,
            estimatedMonthlyCost: financials.estimatedMonthlyCost,
            durationMonths: financials.durationMonths,
            totalEstimatedCost: financials.totalEstimatedCost,
            gstAmount: financials.gstAmount,
            grandTotal: financials.grandTotal,
            status: initialStatus,
          },
          include: {
            department: { select: { id: true, code: true, name: true } },
            project: { select: { id: true, code: true, name: true } },
            cloudProvider: { select: { id: true, code: true, name: true } },
          },
        });

        await recordAuditLog(tx, {
          actorId: user.sub,
          actorEmail: user.email,
          actorRole: user.role,
          action: data.submitImmediately
            ? 'REQUISITION_CREATED_AND_SUBMITTED'
            : 'REQUISITION_DRAFT_CREATED',
          entityType: 'Requisition',
          entityId: created.id,
          newState: {
            requisitionNo: created.requisitionNo,
            status: created.status,
            grandTotal: created.grandTotal.toString(),
          },
          ...meta,
        });

        return created;
      });

      apiSuccess(res, { requisition }, 201);
    } catch (error) {
      if (error instanceof Rule) {
        apiError(res, error.message, error.status);
        return;
      }
      if (['P2034', 'P2025'].includes((error as { code: string }).code)) {
        apiError(res, 'Record changed. Refresh and review.', 409);
        return;
      }
      apiError(res, 'Failed to create requisition', 500);
    }
  }
);

router.get('/:id', requireAuth, requireRole(ALL_ROLES), async (req, res) => {
  try {
    const user = req.user!;
    const id = String(req.params.id);
    const requisition = await prisma.requisition.findUnique({
      where: { id },
      include: {
        department: { select: { id: true, name: true, code: true } },
        project: { select: { id: true, name: true, code: true } },
        cloudProvider: { select: { id: true, code: true, name: true } },
        requestedBy: {
          select: { id: true, name: true, email: true, role: true },
        },
        quotations: {
          ...(user.role === Role.CSP_PROVIDER && user.cloudProviderId
            ? { where: { cloudProviderId: user.cloudProviderId } }
            : {}),
          include: {
            cloudProvider: {
              select: {
                id: true,
                code: true,
                name: true,
                meityEmpanelmentNo: true,
              },
            },
          },
          orderBy: [{ createdAt: 'asc' }],
        },
        workOrder: true,
      },
    });

    if (!requisition) {
      apiError(res, 'Requisition not found', 404);
      return;
    }

    if (
      (user.role === Role.DEPT_NODAL_OFFICER ||
        user.role === Role.DEPT_APPROVING_AUTH) &&
      user.departmentId &&
      requisition.departmentId !== user.departmentId
    ) {
      apiError(res, 'Forbidden', 403);
      return;
    }

    if (
      user.role === Role.CSP_PROVIDER &&
      user.cloudProviderId &&
      requisition.cloudProviderId !== user.cloudProviderId &&
      !requisition.quotations.some(
        (q) => q.cloudProviderId === user.cloudProviderId
      )
    ) {
      apiError(res, 'Forbidden', 403);
      return;
    }

    const auditLogs =
      user.role === 'CSP_PROVIDER'
        ? []
        : await prisma.auditLog.findMany({
            where: { entityType: 'Requisition', entityId: id },
            select: {
              id: true,
              action: true,
              actorRole: true,
              createdAt: true,
            },
            take: 100,
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          });

    apiSuccess(res, { requisition, auditLogs });
  } catch {
    apiError(res, 'Failed to fetch requisition', 500);
  }
});

router.patch(
  '/:id',
  requireAuth,
  requireRole([
    Role.DEPT_NODAL_OFFICER,
    Role.DEPT_APPROVING_AUTH,
    Role.MAHAIT_ADMIN,
  ]),
  async (req, res) => {
    try {
      const user = req.user!;
      const id = String(req.params.id);
      const parsed = transitionDeptSchema.safeParse(req.body);
      if (!parsed.success) {
        apiError(
          res,
          'Invalid transition payload',
          400,
          formatZodError(parsed.error)
        );
        return;
      }

      const existing = await prisma.requisition.findUnique({ where: { id } });
      if (!existing) {
        apiError(res, 'Requisition not found', 404);
        return;
      }

      if (
        (user.role === Role.DEPT_NODAL_OFFICER ||
          user.role === Role.DEPT_APPROVING_AUTH) &&
        user.departmentId &&
        existing.departmentId !== user.departmentId
      ) {
        apiError(
          res,
          'Forbidden: cannot modify another department requisition',
          403
        );
        return;
      }

      const { action, remarks } = parsed.data;
      if (action === 'DEPT_APPROVE' && existing.requestedById === user.sub) {
        apiError(res, 'Independent approval required', 403);
        return;
      }
      if (
        (action === 'REJECT' &&
          existing.status !== 'SUBMITTED_TO_APPROVING_AUTH') ||
        (action === 'SUBMIT' &&
          existing.status === 'MAHAIT_SCRUTINY' &&
          !remarks?.trim())
      ) {
        apiError(
          res,
          'Check the request status and enter a clarification response.',
          409
        );
        return;
      }
      let nextStatus: RequisitionStatus;

      if (action === 'SUBMIT') {
        if (
          user.role !== Role.DEPT_NODAL_OFFICER &&
          user.role !== Role.MAHAIT_ADMIN
        ) {
          apiError(
            res,
            'Only Department Nodal Officer can submit requisitions',
            403
          );
          return;
        }
        if (
          existing.status !== RequisitionStatus.DRAFT &&
          existing.status !== RequisitionStatus.MAHAIT_SCRUTINY
        ) {
          apiError(
            res,
            `Cannot submit requisition in status ${existing.status}`,
            400
          );
          return;
        }
        nextStatus = RequisitionStatus.SUBMITTED_TO_APPROVING_AUTH;
      } else if (action === 'DEPT_APPROVE') {
        if (
          user.role !== Role.DEPT_APPROVING_AUTH &&
          user.role !== Role.MAHAIT_ADMIN
        ) {
          apiError(
            res,
            'Only Department Approving Authority can approve requisitions',
            403
          );
          return;
        }
        if (existing.status !== RequisitionStatus.SUBMITTED_TO_APPROVING_AUTH) {
          apiError(
            res,
            `Requisition must be SUBMITTED_TO_APPROVING_AUTH (current: ${existing.status})`,
            400
          );
          return;
        }
        nextStatus = RequisitionStatus.DEPT_APPROVED;
      } else {
        if (
          user.role !== Role.DEPT_APPROVING_AUTH &&
          user.role !== Role.MAHAIT_ADMIN
        ) {
          apiError(res, 'Only Approving Authority or Admin can reject', 403);
          return;
        }
        nextStatus = RequisitionStatus.REJECTED;
      }

      const meta = getRequestMetadata(req);

      const updated = await prisma.$transaction(async (tx) => {
        const reqRecord = await tx.requisition.update({
          where: { id, status: existing.status, updatedAt: existing.updatedAt },
          data: {
            status: nextStatus,
            ...(action === 'DEPT_APPROVE'
              ? {
                  deptApprovedBy: user.sub,
                  deptApprovedAt: new Date(),
                }
              : {}),
            ...(remarks ? { scrutinyRemarks: remarks } : {}),
          },
        });

        await recordAuditLog(tx, {
          actorId: user.sub,
          actorEmail: user.email,
          actorRole: user.role,
          action: `REQUISITION_${action}`,
          entityType: 'Requisition',
          entityId: id,
          previousState: { status: existing.status },
          newState: { status: reqRecord.status, remarks: remarks ?? null },
          ...meta,
        });

        return reqRecord;
      });

      apiSuccess(res, { requisition: updated });
    } catch (error) {
      if (error instanceof Rule) {
        apiError(res, error.message, error.status);
        return;
      }
      if (['P2034', 'P2025'].includes((error as { code: string }).code)) {
        apiError(res, 'Record changed. Refresh and review.', 409);
        return;
      }
      apiError(res, 'Failed to transition requisition', 500);
    }
  }
);

router.patch(
  '/:id/mahait-review',
  requireAuth,
  requireRole([Role.MAHAIT_REVIEWER, Role.MAHAIT_ADMIN]),
  async (req, res) => {
    try {
      const user = req.user!;
      const id = String(req.params.id);
      const parsed = mahaitReviewSchema.safeParse(req.body);
      if (!parsed.success) {
        apiError(
          res,
          'Invalid review payload',
          400,
          formatZodError(parsed.error)
        );
        return;
      }

      const existing = await prisma.requisition.findUnique({ where: { id } });
      if (!existing) {
        apiError(res, 'Requisition not found', 404);
        return;
      }

      const allowedSourceStatuses: RequisitionStatus[] = [
        RequisitionStatus.DEPT_APPROVED,
        RequisitionStatus.FINANCE_SANCTIONED,
      ];
      if (!allowedSourceStatuses.includes(existing.status)) {
        apiError(
          res,
          `Requisition in status ${existing.status} is not eligible for MahaIT technical review`,
          400
        );
        return;
      }

      if (
        existing.requestedById === user.sub ||
        existing.deptApprovedBy === user.sub
      ) {
        apiError(res, 'Independent technical reviewer required', 403);
        return;
      }
      const { decision, scrutinyRemarks } = parsed.data;
      const nextStatus =
        decision === 'TECH_APPROVED'
          ? RequisitionStatus.TECH_APPROVED
          : decision === 'TECH_CLARIFICATION'
            ? RequisitionStatus.MAHAIT_SCRUTINY
            : RequisitionStatus.REJECTED;

      const meta = getRequestMetadata(req);

      const updated = await prisma.$transaction(async (tx) => {
        const requisition = await tx.requisition.update({
          where: { id, status: existing.status, updatedAt: existing.updatedAt },
          data: {
            status: nextStatus,
            scrutinyRemarks,
            reviewerId: user.sub,
            scrutinizedAt: new Date(),
          },
        });

        await recordAuditLog(tx, {
          actorId: user.sub,
          actorEmail: user.email,
          actorRole: user.role,
          action: `REQUISITION_${decision}`,
          entityType: 'Requisition',
          entityId: id,
          previousState: { status: existing.status },
          newState: {
            status: requisition.status,
            decision,
            scrutinyRemarks,
          },
          ...meta,
        });

        return requisition;
      });

      apiSuccess(res, { requisition: updated, decision });
    } catch (error) {
      if (error instanceof Rule) {
        apiError(res, error.message, error.status);
        return;
      }
      if (['P2034', 'P2025'].includes((error as { code: string }).code)) {
        apiError(res, 'Record changed. Refresh and review.', 409);
        return;
      }
      apiError(res, 'Failed to record MahaIT technical review', 500);
    }
  }
);

// MahaIT reviews a submitted/dept-approved requisition and recommends one or more approved CSPs for quotation
router.post(
  '/:id/recommend-csp',
  requireAuth,
  requireRole([Role.MAHAIT_REVIEWER, Role.MAHAIT_ADMIN]),
  async (req, res) => {
    try {
      const user = req.user!;
      const id = String(req.params.id);
      const parsed = recommendCspSchema.safeParse(req.body);
      if (!parsed.success) {
        apiError(
          res,
          'Invalid recommendation payload',
          400,
          formatZodError(parsed.error)
        );
        return;
      }

      const uniqueProviderIds = [...new Set(parsed.data.cloudProviderIds)];
      const existing = await prisma.requisition.findUnique({
        where: { id },
        include: { quotations: true },
      });
      if (!existing) {
        apiError(res, 'Requisition not found', 404);
        return;
      }

      const allowedSources: RequisitionStatus[] = [
        RequisitionStatus.DEPT_APPROVED,
        RequisitionStatus.TECH_APPROVED,
        RequisitionStatus.RECOMMENDED_TO_CSP,
        RequisitionStatus.QUOTATION_SUBMITTED,
      ];
      if (!allowedSources.includes(existing.status)) {
        apiError(
          res,
          `Requisition in status ${existing.status} cannot be recommended to CSPs`,
          400
        );
        return;
      }

      const now = new Date();
      const providers = await prisma.cloudProvider.findMany({
        where: {
          id: { in: uniqueProviderIds },
          status: 'APPROVED',
          OR: [
            { agreementExpiry: null },
            { agreementExpiry: { gt: now } },
          ],
        },
        select: { id: true, code: true, name: true, agreementExpiry: true },
      });
      if (providers.length !== uniqueProviderIds.length) {
        apiError(
          res,
          'All recommended CSPs must exist, have APPROVED status, and hold an unexpired agreement',
          400
        );
        return;
      }

      const meta = getRequestMetadata(req);
      const nextStatus =
        existing.status === RequisitionStatus.QUOTATION_SUBMITTED
          ? RequisitionStatus.QUOTATION_SUBMITTED
          : RequisitionStatus.RECOMMENDED_TO_CSP;

      const updated = await prisma.$transaction(async (tx) => {
        for (const p of providers) {
          await tx.cspQuotation.upsert({
            where: {
              requisitionId_cloudProviderId: {
                requisitionId: id,
                cloudProviderId: p.id,
              },
            },
            update: {},
            create: {
              requisitionId: id,
              cloudProviderId: p.id,
              status: 'REQUESTED',
              recommendedById: user.sub,
              recommendedAt: new Date(),
            },
          });
        }

        const reqRecord = await tx.requisition.update({
          where: { id },
          data: {
            status: nextStatus,
            reviewerId: user.sub,
            scrutinizedAt: new Date(),
            ...(parsed.data.scrutinyRemarks
              ? { scrutinyRemarks: parsed.data.scrutinyRemarks }
              : {}),
          },
          include: {
            quotations: {
              include: {
                cloudProvider: {
                  select: { id: true, code: true, name: true },
                },
              },
            },
          },
        });

        await recordAuditLog(tx, {
          actorId: user.sub,
          actorEmail: user.email,
          actorRole: user.role,
          action: 'REQUISITION_RECOMMENDED_TO_CSP',
          entityType: 'Requisition',
          entityId: id,
          previousState: { status: existing.status },
          newState: {
            status: reqRecord.status,
            recommendedProviders: providers.map((p) => p.code),
            remarks: parsed.data.scrutinyRemarks ?? null,
          },
          ...meta,
        });

        return reqRecord;
      });

      apiSuccess(res, { requisition: updated });
    } catch {
      apiError(res, 'Failed to recommend requisition to CSPs', 500);
    }
  }
);

// Recommended CSP submits a quotation against the requisition
router.post(
  '/:id/quotations',
  requireAuth,
  requireRole([Role.CSP_PROVIDER]),
  async (req, res) => {
    try {
      const user = req.user!;
      const id = String(req.params.id);
      if (!user.cloudProviderId) {
        apiError(res, 'CSP affiliation required', 403);
        return;
      }

      const parsed = submitQuotationSchema.safeParse(req.body);
      if (!parsed.success) {
        apiError(
          res,
          'Invalid quotation payload',
          400,
          formatZodError(parsed.error)
        );
        return;
      }

      const existing = await prisma.requisition.findUnique({
        where: { id },
        include: {
          quotations: { where: { cloudProviderId: user.cloudProviderId } },
        },
      });
      if (!existing) {
        apiError(res, 'Requisition not found', 404);
        return;
      }

      const invite = existing.quotations[0];
      if (!invite) {
        apiError(
          res,
          'Your CSP has not been recommended for this requisition',
          403
        );
        return;
      }

      if (
        existing.status !== RequisitionStatus.RECOMMENDED_TO_CSP &&
        existing.status !== RequisitionStatus.QUOTATION_SUBMITTED
      ) {
        apiError(
          res,
          `Quotations cannot be submitted when requisition is ${existing.status}`,
          409
        );
        return;
      }

      if (parsed.data.quotationDocUrl) {
        const ownsDoc = await ownsFiles(user, [parsed.data.quotationDocUrl]);
        if (!ownsDoc) {
          apiError(
            res,
            'Upload the quotation document using your CSP account before attaching it',
            400
          );
          return;
        }
      }

      const monthly = round2(parsed.data.monthlyCost);
      const total = round2(monthly.mul(existing.durationMonths));
      const gst = round2(total.mul('0.18'));
      const grandTotal = round2(total.add(gst));
      const quotationNo =
        parsed.data.quotationNo ||
        `QT-${new Date().getFullYear()}-${randomUUID().slice(0, 8).toUpperCase()}`;

      const meta = getRequestMetadata(req);

      const quotation = await prisma.$transaction(async (tx) => {
        const saved = await tx.cspQuotation.update({
          where: { id: invite.id },
          data: {
            quotationNo,
            status: 'SUBMITTED',
            monthlyCost: monthly.toFixed(2),
            totalCost: total.toFixed(2),
            gstAmount: gst.toFixed(2),
            grandTotal: grandTotal.toFixed(2),
            validUntil: parsed.data.validUntil ?? null,
            remarks: parsed.data.remarks ?? null,
            quotationDocUrl: parsed.data.quotationDocUrl ?? null,
            submittedAt: new Date(),
          },
          include: {
            cloudProvider: { select: { id: true, code: true, name: true } },
          },
        });

        await tx.requisition.update({
          where: { id },
          data: { status: RequisitionStatus.QUOTATION_SUBMITTED },
        });

        await recordAuditLog(tx, {
          actorId: user.sub,
          actorEmail: user.email,
          actorRole: user.role,
          action: 'QUOTATION_SUBMITTED',
          entityType: 'Requisition',
          entityId: id,
          previousState: { status: existing.status },
          newState: {
            status: RequisitionStatus.QUOTATION_SUBMITTED,
            quotationId: saved.id,
            quotationNo: saved.quotationNo,
            grandTotal: grandTotal.toFixed(2),
          },
          ...meta,
        });

        return saved;
      });

      apiSuccess(res, { quotation }, 201);
    } catch {
      apiError(res, 'Failed to submit quotation', 500);
    }
  }
);

// Department accepts or rejects a CSP quotation
router.patch(
  '/:id/quotations/:quotationId/decision',
  requireAuth,
  requireRole([
    Role.DEPT_APPROVING_AUTH,
    Role.DEPT_NODAL_OFFICER,
    Role.MAHAIT_ADMIN,
  ]),
  async (req, res) => {
    try {
      const user = req.user!;
      const id = String(req.params.id);
      const quotationId = String(req.params.quotationId);

      const parsed = quotationDecisionSchema.safeParse(req.body);
      if (!parsed.success) {
        apiError(
          res,
          'Invalid decision payload',
          400,
          formatZodError(parsed.error)
        );
        return;
      }

      const meta = getRequestMetadata(req);

      const outcome = await serial(async (tx) => {
        const requisition = await tx.requisition.findUnique({
          where: { id },
          include: { project: true, quotations: true },
        });
        if (!requisition) {
          return { error: 'Requisition not found', status: 404 as const };
        }

        if (
          (user.role === Role.DEPT_NODAL_OFFICER ||
            user.role === Role.DEPT_APPROVING_AUTH) &&
          user.departmentId &&
          requisition.departmentId !== user.departmentId
        ) {
          return {
            error: 'Forbidden: cannot decide on another department quotation',
            status: 403 as const,
          };
        }

        const quote = requisition.quotations.find((q) => q.id === quotationId);
        if (!quote) {
          return { error: 'Quotation not found', status: 404 as const };
        }
        if (quote.status !== 'SUBMITTED') {
          return {
            error: `Only SUBMITTED quotations can be reviewed (current: ${quote.status})`,
            status: 409 as const,
          };
        }

        const { decision, remarks } = parsed.data;
        const now = new Date();

        if (decision === 'ACCEPT') {
          if (
            user.role !== Role.DEPT_APPROVING_AUTH &&
            user.role !== Role.MAHAIT_ADMIN
          ) {
            return {
              error:
                'Only Department Approving Authority can accept a quotation',
              status: 403 as const,
            };
          }
          if (requisition.requestedById === user.sub) {
            return {
              error:
                'Maker-checker violation: requester cannot accept their own requisition quotation',
              status: 403 as const,
            };
          }
        }

        if (decision === 'REJECT') {
          const rejected = await tx.cspQuotation.update({
            where: { id: quotationId },
            data: {
              status: 'REJECTED',
              decidedById: user.sub,
              decidedAt: now,
              decisionRemarks: remarks ?? null,
            },
          });

          await recordAuditLog(tx, {
            actorId: user.sub,
            actorEmail: user.email,
            actorRole: user.role,
            action: 'QUOTATION_REJECTED',
            entityType: 'Requisition',
            entityId: id,
            newState: {
              quotationId,
              quotationNo: rejected.quotationNo,
              remarks: remarks ?? null,
            },
            ...meta,
          });

          return { quotation: rejected };
        }

        if (!quote.grandTotal || !quote.monthlyCost || !quote.totalCost || !quote.gstAmount) {
          return {
            error: 'Quotation amounts are incomplete',
            status: 400 as const,
          };
        }

        const availableBudget = calcAvailableBudget(
          requisition.project.sanctionedBudget.toString(),
          requisition.project.utilizedBudget.toString()
        );
        const quoteGrandTotal = round2(quote.grandTotal.toString());
        if (availableBudget.lt(quoteGrandTotal)) {
          return {
            error: `Insufficient project budget: available INR ${availableBudget.toFixed(2)}, quotation INR ${quoteGrandTotal.toFixed(2)}`,
            status: 400 as const,
          };
        }

        const accepted = await tx.cspQuotation.update({
          where: { id: quotationId },
          data: {
            status: 'ACCEPTED',
            decidedById: user.sub,
            decidedAt: now,
            decisionRemarks: remarks ?? null,
          },
        });

        // Reject other competing quotations
        await tx.cspQuotation.updateMany({
          where: {
            requisitionId: id,
            id: { not: quotationId },
            status: { in: ['REQUESTED', 'SUBMITTED'] },
          },
          data: {
            status: 'REJECTED',
            decidedById: user.sub,
            decidedAt: now,
            decisionRemarks: 'Another quotation was accepted.',
          },
        });

        const updatedReq = await tx.requisition.update({
          where: { id },
          data: {
            status: RequisitionStatus.QUOTATION_ACCEPTED,
            cloudProviderId: quote.cloudProviderId,
            estimatedMonthlyCost: quote.monthlyCost,
            totalEstimatedCost: quote.totalCost,
            gstAmount: quote.gstAmount,
            grandTotal: quote.grandTotal,
            deptApprovedBy: user.sub,
            deptApprovedAt: now,
            ...(remarks ? { scrutinyRemarks: remarks } : {}),
          },
        });

        await recordAuditLog(tx, {
          actorId: user.sub,
          actorEmail: user.email,
          actorRole: user.role,
          action: 'QUOTATION_ACCEPTED',
          entityType: 'Requisition',
          entityId: id,
          previousState: { status: requisition.status },
          newState: {
            status: updatedReq.status,
            quotationId,
            quotationNo: accepted.quotationNo,
            cloudProviderId: quote.cloudProviderId,
            grandTotal: quoteGrandTotal.toFixed(2),
          },
          ...meta,
        });

        return { requisition: updatedReq, quotation: accepted };
      });

      if ('error' in outcome) {
        apiError(res, outcome.error ?? 'Decision failed', outcome.status);
        return;
      }

      apiSuccess(res, outcome);
    } catch (error) {
      if (error instanceof Rule) {
        apiError(res, error.message, error.status);
        return;
      }
      apiError(res, 'Failed to record quotation decision', 500);
    }
  }
);

router.patch(
  '/:id/sanction',
  requireAuth,
  requireRole([Role.DEPT_APPROVING_AUTH, Role.MAHAIT_ADMIN]),
  async (req, res) => {
    try {
      const user = req.user!;
      const id = String(req.params.id);
      const parsed = sanctionRequisitionSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        apiError(
          res,
          'Invalid sanction payload',
          400,
          formatZodError(parsed.error)
        );
        return;
      }

      const meta = getRequestMetadata(req);

      const result = await serial(async (tx) => {
        const requisition = await tx.requisition.findUnique({
          where: { id },
          include: {
            project: true,
            workOrder: true,
            department: true,
            cloudProvider: true,
          },
        });

        if (!requisition) {
          return { error: 'Requisition not found', status: 404 as const };
        }

        if (
          user.role === Role.DEPT_APPROVING_AUTH &&
          user.departmentId &&
          requisition.departmentId !== user.departmentId
        ) {
          return {
            error: 'Forbidden: cannot sanction another department requisition',
            status: 403 as const,
          };
        }

        if (
          requisition.workOrder ||
          requisition.status === RequisitionStatus.WORK_ORDER_ISSUED
        ) {
          return {
            error: 'Work Order has already been issued for this requisition',
            status: 409 as const,
          };
        }

        const isQuotationFlow =
          requisition.status === RequisitionStatus.QUOTATION_ACCEPTED;

        if (
          (requisition.status !== RequisitionStatus.TECH_APPROVED &&
            !isQuotationFlow) ||
          !requisition.reviewerId ||
          !requisition.deptApprovedBy ||
          [requisition.requestedById, requisition.reviewerId].includes(user.sub)
        ) {
          return {
            error: `Requisition in status ${requisition.status} cannot be sanctioned (independent review and approval required)`,
            status: 400 as const,
          };
        }

        if (
          requisition.department.status !== 'APPROVED' ||
          requisition.project.status !== 'APPROVED' ||
          requisition.cloudProvider.status !== 'APPROVED'
        ) {
          return {
            error:
              'Department, project, and selected CSP must all be APPROVED.',
            status: 400 as const,
          };
        }

        let grandTotal = round2(requisition.grandTotal.toString());
        if (!isQuotationFlow) {
          const approved = await approvedItems(
            tx,
            requisition.cloudProviderId,
            requisition.lineItems
          );
          grandTotal = round2(
            calcRequisitionFinancials(approved, requisition.durationMonths)
              .grandTotal
          );
          if (!grandTotal.eq(requisition.grandTotal.toString()))
            throw new Rule('Estimate changed. Submit a new request.');
        }
        const availableBudget = calcAvailableBudget(
          requisition.project.sanctionedBudget.toString(),
          requisition.project.utilizedBudget.toString()
        );

        if (availableBudget.lt(grandTotal)) {
          return {
            error: `Insufficient project budget: available INR ${availableBudget.toFixed(2)}, required INR ${grandTotal.toFixed(2)}`,
            status: 400 as const,
          };
        }

        const newUtilizedBudget = round2(
          toDecimal(requisition.project.utilizedBudget.toString()).add(
            grandTotal
          )
        );

        await tx.project.update({
          where: { id: requisition.projectId },
          data: { utilizedBudget: newUtilizedBudget.toFixed(2) },
        });

        const now = new Date();
        const validFrom = parsed.data.validFrom
          ? new Date(parsed.data.validFrom)
          : now;
        const limit = termEnd(validFrom, requisition.durationMonths);
        const validTo = parsed.data.validTo
          ? new Date(parsed.data.validTo)
          : limit;
        if (
          validFrom.toISOString().slice(0, 10) <
            now.toISOString().slice(0, 10) ||
          validTo > limit
        )
          throw new Rule(
            'Order dates must start today or later and fit the approved duration.'
          );
        if (
          validTo <= validFrom ||
          validTo <= now ||
          (requisition.project.validUntil &&
            validTo > requisition.project.validUntil) ||
          (requisition.cloudProvider.agreementExpiry &&
            validTo > requisition.cloudProvider.agreementExpiry)
        )
          throw new Rule('Order exceeds project or agreement validity.');
        const workOrderNo =
          'WO-MH-' + now.getFullYear() + '-' + randomUUID().slice(0, 12);

        const updatedRequisition = await tx.requisition.update({
          where: { id },
          data: {
            status: RequisitionStatus.WORK_ORDER_ISSUED,
            sanctionedAmount: grandTotal.toFixed(2),
            sanctionedAt: now,
          },
        });

        const workOrder = await tx.workOrder.create({
          data: {
            workOrderNo,
            requisitionId: requisition.id,
            cloudProviderId: requisition.cloudProviderId,
            sanctionedAmount: round2(
              requisition.totalEstimatedCost.toString()
            ).toFixed(2),
            gstAmount: round2(requisition.gstAmount.toString()).toFixed(2),
            totalContractValue: grandTotal.toFixed(2),
            validFrom,
            validTo,
            workOrderPdfUrl: `/api/work-orders/${requisition.id}/pdf`,
            issuedById: user.sub,
            issuedAt: now,
          },
        });

        const finalWorkOrder = await tx.workOrder.update({
          where: { id: workOrder.id },
          data: { workOrderPdfUrl: `/api/work-orders/${workOrder.id}/pdf` },
        });

        await recordAuditLog(tx, {
          actorId: user.sub,
          actorEmail: user.email,
          actorRole: user.role,
          action: 'REQUISITION_SANCTIONED_AND_WO_ISSUED',
          entityType: 'Requisition',
          entityId: requisition.id,
          previousState: {
            status: requisition.status,
            projectUtilizedBudget:
              requisition.project.utilizedBudget.toString(),
          },
          newState: {
            status: updatedRequisition.status,
            sanctionedAmount: grandTotal.toFixed(2),
            projectUtilizedBudget: newUtilizedBudget.toFixed(2),
            workOrderId: finalWorkOrder.id,
            workOrderNo: finalWorkOrder.workOrderNo,
            remarks: parsed.data.remarks ?? null,
          },
          ...meta,
        });

        await recordAuditLog(tx, {
          actorId: user.sub,
          actorEmail: user.email,
          actorRole: user.role,
          action: 'WORK_ORDER_CREATED',
          entityType: 'WorkOrder',
          entityId: finalWorkOrder.id,
          newState: {
            workOrderNo: finalWorkOrder.workOrderNo,
            requisitionId: requisition.id,
            totalContractValue: finalWorkOrder.totalContractValue.toString(),
          },
          ...meta,
        });

        return {
          requisition: updatedRequisition,
          workOrder: finalWorkOrder,
        };
      });

      if ('error' in result) {
        apiError(res, result.error ?? 'Sanction failed', result.status);
        return;
      }

      apiSuccess(res, result);
    } catch (error) {
      if (error instanceof Rule) {
        apiError(res, error.message, error.status);
        return;
      }
      if (['P2034', 'P2025'].includes((error as { code: string }).code)) {
        apiError(res, 'Record changed. Refresh and review.', 409);
        return;
      }
      apiError(res, 'Failed to sanction requisition and issue Work Order', 500);
    }
  }
);

export default router;
