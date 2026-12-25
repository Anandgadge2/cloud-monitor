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
    else if (tab === "verification" && isAdmin)
      router.replace("/dashboard/onboarding/verification");
  }, [searchParams, router, isAdmin]);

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
        depts.filter((x) => x.status === "PENDING").length +
        projs.filter((x) => x.status === "PENDING").length +
        csps.filter((x) => x.status === "PENDING").length;
      setCounts({
        departments: depts.length,
        projects: projs.length,
        csps: csps.length,
        pendingApprovals: pending,
      });
    });
  }, [isCsp]);

  const cards = [
    {
      href: "/dashboard/onboarding/departments",
      title: "Departments",
      description:
        "Register a single department or upload multiple departments at once via CSV. Manage GSTIN, TAN, budgets, and nodal officer contacts.",
      count: `${counts.departments} registered`,
      cta: "Manage Departments",
      icon: Building2,
      accent: "bg-blue-50 text-blue-700 border-blue-100",
      visible: !isCsp,
    },
    {
      href: "/dashboard/onboarding/projects",
      title: "Projects",
      description:
        "Create IT and cloud projects linked to a department. Track sanctioned budgets, utilization bars, DDO codes, and validity dates.",
      count: `${counts.projects} registered`,
      cta: "Manage Projects",
      icon: FolderKanban,
      accent: "bg-emerald-50 text-emerald-700 border-emerald-100",
      visible: !isCsp,
    },
    {
      href: "/dashboard/onboarding/csps",
      title: "Cloud Service Providers (CSPs)",
      description:
        "Onboard MeitY-empanelled CSPs and MSPs through a simple 3-step wizard with compliance documents and KYC verification.",
      count: `${counts.csps} providers`,
      cta: "Manage CSPs",
      icon: Cloud,
      accent: "bg-amber-50 text-amber-800 border-amber-100",
      visible: true,
    },
    {
      href: "/dashboard/onboarding/rate-cards",
      title: "Service Rate Cards",
      description:
        "Upload approved cloud SKU pricing sheets (CSV) per CSP and review GST rates before requisitions can be raised.",
      count: "Catalogue & SKUs",
      cta: "Manage Rate Cards",
      icon: FileSpreadsheet,
      accent: "bg-purple-50 text-purple-700 border-purple-100",
      visible: true,
    },
    {
      href: "/dashboard/onboarding/verification",
      title: "Approvals Queue",
      description:
        "Review and approve or reject newly submitted departments, projects, and cloud service providers from one clean queue.",
      count: `${counts.pendingApprovals} pending`,
      cta: "Open Approvals Queue",
      icon: ShieldCheck,
      accent: "bg-rose-50 text-rose-700 border-rose-100",
      visible: isAdmin,
    },
  ].filter((c) => c.visible);

  return (
    <div className="space-y-6">
      <OnboardingHeader
        title="Onboarding & Registry Hub"
        subtitle="Each registration workflow now has its own focused page so departments, projects, cloud providers, and rate cards stay simple and easy to manage."
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.href}
              href={card.href}
              className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm hover:border-[#0f295c]/40 hover:shadow-md transition-all flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div
                    className={`w-10 h-10 rounded-xl border flex items-center justify-center ${card.accent}`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                    {card.count}
                  </span>
                </div>
                <h2 className="text-base font-bold text-slate-900 mt-4 group-hover:text-[#0f295c]">
                  {card.title}
                </h2>
                <p className="text-xs leading-relaxed text-slate-600 mt-1.5">
                  {card.description}
                </p>
              </div>
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0f295c]">
                {card.cta}
                <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
              </div>
            </Link>
          );
        })}
      </div>

      <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-3">
          Recommended Onboarding Order
        </h3>
        <div className="grid gap-3 sm:grid-cols-4 text-xs">
          {[
            { step: "1", title: "Register Departments", desc: "Single form or bulk CSV upload" },
            { step: "2", title: "Add Projects", desc: "Link budget heads & DDO codes" },
            { step: "3", title: "Onboard CSPs", desc: "3-step MeitY & KYC wizard" },
            { step: "4", title: "Approve & Publish Rates", desc: "Verify records & activate SKUs" },
          ].map((s) => (
            <div key={s.step} className="flex items-start gap-2.5">
              <span className="w-6 h-6 rounded-full bg-[#0f295c] text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                {s.step}
              </span>
              <div>
                <div className="font-semibold text-slate-900">{s.title}</div>
                <div className="text-slate-600">{s.desc}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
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
