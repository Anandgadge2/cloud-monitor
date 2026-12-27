"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import type {
  OnboardingStatus,
  PaymentLedgerStatus,
  RequisitionStatus,
  Role,
} from "@/types/portal";

type AnyStatus = OnboardingStatus | RequisitionStatus | PaymentLedgerStatus;

const STATUS_STYLES: Record<AnyStatus, string> = {
  PENDING: "bg-amber-50 text-amber-800 border-amber-200",
  UNDER_REVIEW: "bg-sky-50 text-sky-800 border-sky-200",
  APPROVED: "bg-emerald-50 text-emerald-800 border-emerald-200",
  REJECTED: "bg-rose-50 text-rose-800 border-rose-200",
  SUSPENDED: "bg-slate-100 text-slate-700 border-slate-300",
  DRAFT: "bg-slate-100 text-slate-700 border-slate-300",
  SUBMITTED_TO_APPROVING_AUTH: "bg-indigo-50 text-indigo-800 border-indigo-200",
  DEPT_APPROVED: "bg-cyan-50 text-cyan-800 border-cyan-200",
  MAHAIT_SCRUTINY: "bg-amber-50 text-amber-800 border-amber-200",
  RECOMMENDED_TO_CSP: "bg-sky-50 text-sky-800 border-sky-200",
  QUOTATION_SUBMITTED: "bg-violet-50 text-violet-800 border-violet-200",
  QUOTATION_ACCEPTED: "bg-teal-50 text-teal-800 border-teal-200",
  FINANCE_SANCTIONED: "bg-teal-50 text-teal-800 border-teal-200",
  WORK_ORDER_ISSUED: "bg-emerald-50 text-emerald-800 border-emerald-200",
  INVOICE_SUBMITTED: "bg-slate-100 text-slate-800 border-slate-300",
  TECH_APPROVED: "bg-teal-50 text-teal-800 border-teal-200",
  DELIVERY_CONFIRMED: "bg-amber-50 text-amber-800 border-amber-200",
  MATCHED: "bg-sky-50 text-sky-800 border-sky-200",
  APPROVED_FOR_PAYMENT: "bg-indigo-50 text-indigo-800 border-indigo-200",
  DEPT_PAID_TO_MAHAIT: "bg-amber-50 text-amber-800 border-amber-300",
  MAHAIT_DISBURSED_TO_CSP: "bg-emerald-50 text-emerald-800 border-emerald-300",
  DISPUTED: "bg-rose-50 text-rose-800 border-rose-300",
};

export function StatusBadge({
  status,
  className,
}: {
  status: AnyStatus;
  className?: string;
}) {
  const t = useTranslations("statuses");
  return (
    <span
      className={cn(
        "inline-flex items-center px-2 py-0.5 rounded-[2px] text-[11px] font-semibold uppercase tracking-[0.03em] border whitespace-nowrap",
        STATUS_STYLES[status] ?? "bg-slate-100 text-slate-700 border-slate-200",
        className,
      )}
    >
      {t(status)}
    </span>
  );
}

const ROLE_STYLES: Record<Role, string> = {
  DEPT_NODAL_OFFICER: "bg-amber-500/15 text-amber-200 border-amber-400/30",
  DEPT_APPROVING_AUTH: "bg-orange-500/15 text-orange-200 border-orange-400/30",
  CSP_PROVIDER: "bg-emerald-500/15 text-emerald-200 border-emerald-400/30",
  MAHAIT_REVIEWER: "bg-sky-500/15 text-sky-200 border-sky-400/30",
  MAHAIT_FINANCE: "bg-indigo-500/15 text-indigo-200 border-indigo-400/30",
  MAHAIT_ADMIN: "bg-purple-500/15 text-purple-200 border-purple-400/30",
  AUDITOR: "bg-slate-500/20 text-slate-200 border-slate-400/30",
};

export function RoleBadge({
  role,
  light = false,
  className,
}: {
  role: Role;
  light?: boolean;
  className?: string;
}) {
  const t = useTranslations("roles");
  return (
    <span
      className={cn(
        "inline-flex items-center px-2 py-0.5 rounded-[2px] text-[11px] font-semibold uppercase tracking-[0.03em] border whitespace-nowrap",
        light
          ? "bg-slate-100 text-slate-800 border-slate-300"
          : ROLE_STYLES[role],
        className,
      )}
    >
      {t(role)}
    </span>
  );
}
