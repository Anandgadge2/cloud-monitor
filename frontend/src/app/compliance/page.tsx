"use client";

import React from "react";
import { useTranslations } from "next-intl";
import {
  Calculator,
  FileCheck2,
  Globe,
  ShieldCheck,
} from "lucide-react";
import { LandingNavbar } from "@/components/layout/LandingNavbar";
import { PortalFooter } from "@/components/layout/PortalFooter";
import { RoleBadge } from "@/components/ui/StatusBadge";
import type { Role } from "@/types/portal";

const RBAC_ROWS: Array<{ role: Role; read: string; write: string }> = [
  {
    role: "DEPT_NODAL_OFFICER",
    read: "Own Dept Projects, Approved CSP Rate Cards, Own Requisitions & Invoices",
    write: "Create Dept/Project, Draft & Submit Requisitions",
  },
  {
    role: "DEPT_APPROVING_AUTH",
    read: "Own Dept Requisitions, Work Orders, Invoices & Pending Aging",
    write: "Approve/Reject Dept Requisitions, Approve Delivery, Record Leg 1 Remittance",
  },
  {
    role: "CSP_PROVIDER",
    read: "Own Profile, Own Rate Cards, Assigned Work Orders & Invoices",
    write: "Onboard CSP KYC, Upload Rate Cards, Submit Invoices",
  },
  {
    role: "MAHAIT_REVIEWER",
    read: "All Departments, Projects, CSP Rate Cards & Requisitions",
    write: "Technical Scrutiny (TECH_APPROVED / TECH_CLARIFICATION / REJECTED)",
  },
  {
    role: "MAHAIT_FINANCE",
    read: "All Requisitions, Work Orders, Invoices & Aging Reports",
    write: "Financial Sanction + Work Order PDF, Match Rates, Leg 1 & Leg 2 Disbursement",
  },
  {
    role: "MAHAIT_ADMIN",
    read: "Full Platform Governance & AuditLogs",
    write: "Verify Dept/Project/CSP Onboarding, Approve Rate Card SKUs",
  },
  {
    role: "AUDITOR",
    read: "Read-Only Access to All Dashboards, Aging Buckets, Two-Leg Ledger & AuditLogs",
    write: "None (Strictly Read-Only + Excel Export)",
  },
];

export default function CompliancePage() {
  const t = useTranslations();

  const controls = [
    {
      icon: ShieldCheck,
      title: t("landing.pillar1Title"),
      desc: t("landing.pillar1Desc"),
    },
    {
      icon: Globe,
      title: t("landing.pillar2Title"),
      desc: t("landing.pillar2Desc"),
    },
    {
      icon: Calculator,
      title: t("landing.pillar3Title"),
      desc: t("landing.pillar3Desc"),
    },
    {
      icon: FileCheck2,
      title: t("landing.pillar4Title"),
      desc: t("landing.pillar4Desc"),
    },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#F3F6FA] text-[#043959] overflow-x-hidden">
      <LandingNavbar />

      <section className="bg-gradient-to-br from-[#043959] to-[#064E6B] text-white py-16 sm:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-4">
          <div className="text-xs font-bold uppercase tracking-wider text-[#00B388]">
            {t("common.certInAligned")} · {t("footer.gigwBadge")}
          </div>
          <h1 className="text-3xl sm:text-5xl font-extrabold max-w-3xl leading-tight">
            {t("landing.rolesTitle")}
          </h1>
          <p className="text-sm sm:text-lg text-slate-200 max-w-2xl leading-relaxed">
            {t("landing.rolesSubtitle")}
          </p>
        </div>
      </section>

      <section className="py-16 sm:py-20 flex-1">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {controls.map((c) => {
              const Icon = c.icon;
              return (
                <div
                  key={c.title}
                  className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs space-y-2.5"
                >
                  <div className="w-10 h-10 rounded-xl bg-[#00B388]/15 text-[#00B388] flex items-center justify-center">
                    <Icon className="w-5 h-5" />
                  </div>
                  <h2 className="text-sm font-bold text-[#043959]">{c.title}</h2>
                  <p className="text-xs text-slate-600 leading-relaxed">{c.desc}</p>
                </div>
              );
            })}
          </div>

          <div className="rounded-2xl bg-white border border-slate-200 p-6 shadow-xs overflow-x-auto">
            <h2 className="text-lg font-bold text-[#043959] mb-4">
              7-Role RBAC Permissions Matrix
            </h2>
            <table className="w-full text-left text-xs">
              <thead className="text-slate-500 border-b border-slate-200 whitespace-nowrap">
                <tr>
                  <th className="py-2.5 pr-4">{t("audit.role")}</th>
                  <th className="py-2.5 pr-4">Read Scope</th>
                  <th className="py-2.5">Write / Action Scope</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {RBAC_ROWS.map((row) => (
                  <tr key={row.role}>
                    <td className="py-3 pr-4 whitespace-nowrap">
                      <RoleBadge role={row.role} light />
                    </td>
                    <td className="py-3 pr-4 text-slate-600">{row.read}</td>
                    <td className="py-3 text-[#043959] font-medium">{row.write}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <PortalFooter />
    </div>
  );
}
