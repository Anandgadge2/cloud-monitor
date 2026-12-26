"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowRight,
  Building2,
  Cloud,
  FileSpreadsheet,
  FolderKanban,
  ShieldCheck,
} from "lucide-react";
import { useDashboardUser } from "@/components/layout/DashboardShell";
import {
  OnboardingHeader,
  apiJson,
} from "@/components/onboarding/OnboardingHeader";
import type {
  CloudProviderRecord,
  DepartmentRecord,
  ProjectRecord,
} from "@/types/portal";

function OnboardingHubContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useDashboardUser();

  const isAdmin =
    user.role === "MAHAIT_ADMIN" || user.role === "MAHAIT_REVIEWER";
  const canApproveProjects =
    isAdmin || user.role === "DEPT_APPROVING_AUTH";
  const isCsp = user.role === "CSP_PROVIDER";

  // Backward-compatible redirect for legacy ?tab=... links.
  useEffect(() => {
    const tab = searchParams.get("tab");
    if (tab === "departments") router.replace("/dashboard/onboarding/departments");
    else if (tab === "projects") router.replace("/dashboard/onboarding/projects");
    else if (tab === "csps" || tab === "providers")
      router.replace("/dashboard/onboarding/csps");
    else if (tab === "ratecards")
      router.replace("/dashboard/onboarding/rate-cards");
    else if (tab === "verification" && canApproveProjects)
      router.replace("/dashboard/onboarding/verification");
  }, [searchParams, router, canApproveProjects]);

  const [counts, setCounts] = useState({
    departments: 0,
    projects: 0,
    csps: 0,
    pendingApprovals: 0,
  });

  useEffect(() => {
    Promise.all([
      isCsp
        ? Promise.resolve({ departments: [] as DepartmentRecord[] })
        : apiJson<{ departments: DepartmentRecord[] }>("/api/departments").catch(
            () => ({ departments: [] as DepartmentRecord[] }),
          ),
      isCsp
        ? Promise.resolve({ projects: [] as ProjectRecord[] })
        : apiJson<{ projects: ProjectRecord[] }>("/api/projects").catch(() => ({
            projects: [] as ProjectRecord[],
          })),
      apiJson<{ providers: CloudProviderRecord[] }>("/api/providers").catch(
        () => ({ providers: [] as CloudProviderRecord[] }),
      ),
    ]).then(([dRes, pRes, cRes]) => {
      const depts = dRes.departments ?? [];
      const projs = pRes.projects ?? [];
      const csps = cRes.providers ?? [];
      const pending =
        (isAdmin ? depts.filter((x) => x.status === "PENDING" || x.status === "UNDER_REVIEW").length : 0) +
        projs.filter((x) => x.status === "PENDING" || x.status === "UNDER_REVIEW").length +
        (isAdmin ? csps.filter((x) => x.status === "PENDING" || x.status === "UNDER_REVIEW").length : 0);
      setCounts({
        departments: depts.length,
        projects: projs.length,
        csps: csps.length,
        pendingApprovals: pending,
      });
    });
  }, [isCsp, isAdmin]);

  const items = [
    {
      href: "/dashboard/onboarding/departments",
      title: "Departments",
      description:
        "Register a single department or upload multiple departments via CSV. Manage GSTIN, TAN, budgets, and nodal officer contacts.",
      count: `${counts.departments} registered`,
      cta: "Manage",
      icon: Building2,
      iconColor: "text-blue-600",
      visible: !isCsp,
    },
    {
      href: "/dashboard/onboarding/projects",
      title: "Projects",
      description:
        "Create IT and cloud projects linked to a department. Track sanctioned budgets, utilization bars, DDO codes, and validity dates.",
      count: `${counts.projects} registered`,
      cta: "Manage",
      icon: FolderKanban,
      iconColor: "text-emerald-600",
      visible: !isCsp,
    },
    {
      href: "/dashboard/onboarding/csps",
      title: "Cloud Service Providers (CSPs)",
      description:
        "Onboard MeitY-empanelled CSPs and MSPs through a simple 3-step wizard with compliance documents and KYC verification.",
      count: `${counts.csps} providers`,
      cta: "Manage",
      icon: Cloud,
      iconColor: "text-amber-600",
      visible: true,
    },
    {
      href: "/dashboard/onboarding/rate-cards",
      title: "Service Rate Cards",
      description:
        "Upload approved cloud SKU pricing sheets (CSV) per CSP and review GST rates before requisitions can be raised.",
      count: "Catalogue & SKUs",
      cta: "Manage",
      icon: FileSpreadsheet,
      iconColor: "text-purple-600",
      visible: true,
    },
    {
      href: "/dashboard/onboarding/verification",
      title: "Approvals Queue",
      description:
        "Review and approve or reject newly submitted departments, projects, and cloud service providers from one clean queue.",
      count: `${counts.pendingApprovals} pending`,
      cta: "Review",
      icon: ShieldCheck,
      iconColor: "text-rose-600",
      highlight: counts.pendingApprovals > 0,
      visible: canApproveProjects,
    },
  ].filter((c) => c.visible);

  return (
    <div className="w-full space-y-8">
      <OnboardingHeader
        title="Onboarding & Registry Hub"
        subtitle="Manage departments, projects, cloud providers, and rate cards from focused workflows."
      />

      {/* Open Directory List — hairline dividers, zero card boxes */}
      <section aria-label="Registry modules" className="divide-y divide-slate-200/80 border-b border-slate-200/80 -mt-4">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className="group py-5 flex flex-col sm:flex-row sm:items-center gap-4 hover:bg-orange-50/40 -mx-3 px-3 rounded-lg transition-colors"
            >
              <div className="flex items-start gap-4 flex-1 min-w-0">
                <Icon
                  className={`w-5 h-5 mt-0.5 shrink-0 ${item.iconColor}`}
                  aria-hidden="true"
                />
                <div className="min-w-0 space-y-1">
                  <h2 className="text-base font-semibold text-[#190e09] group-hover:text-[#b94700] transition-colors">
                    {item.title}
                  </h2>
                  <p className="text-sm text-slate-500 leading-relaxed max-w-4xl">
                    {item.description}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-6 pl-9 sm:pl-0 shrink-0">
                <span
                  className={`text-xs font-medium tabular-nums ${
                    item.highlight ? "text-[#b94700] font-semibold" : "text-slate-500"
                  }`}
                >
                  {item.count}
                </span>
                <span className="inline-flex items-center gap-1.5 text-sm font-medium text-[#190e09] group-hover:text-[#b94700] transition-colors w-20 justify-end">
                  {item.cta}
                  <ArrowRight
                    className="w-4 h-4 transition-transform group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </span>
              </div>
            </Link>
          );
        })}
      </section>

      {/* Open Horizontal Stepper — no outer box */}
      <section aria-label="Recommended onboarding order" className="space-y-5">
        <h3 className="text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">
          Recommended Onboarding Order
        </h3>
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4 relative">
          {[
            { step: "01", title: "Register Departments", desc: "Single form or bulk CSV upload" },
            { step: "02", title: "Add Projects", desc: "Link budget heads & DDO codes" },
            { step: "03", title: "Onboard CSPs", desc: "3-step MeitY & KYC wizard" },
            { step: "04", title: "Approve & Publish Rates", desc: "Verify records & activate SKUs" },
          ].map((s) => (
            <div key={s.step} className="space-y-1.5 border-t border-slate-200 pt-3">
              <span className="text-xs font-semibold tabular-nums text-[#b94700]">
                {s.step}
              </span>
              <div className="text-sm font-semibold text-[#190e09]">{s.title}</div>
              <p className="text-xs text-slate-500 leading-relaxed">{s.desc}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

export default function OnboardingPage() {
  return (
    <Suspense
      fallback={
        <div className="py-12 text-center text-sm text-slate-500">
          Loading onboarding hub...
        </div>
      }
    >
      <OnboardingHubContent />
    </Suspense>
  );
}
