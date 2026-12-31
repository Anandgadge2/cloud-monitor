"use client";

import { can, canVisit } from "@/lib/access";

import React, { Suspense, useEffect } from "react";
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
import { useResource } from "@/components/dashboard/queries";
import { OnboardingHeader } from "@/components/onboarding/OnboardingHeader";
import { useAppLocale } from "@/i18n/LocaleProvider";
import type {
  CloudProviderRecord,
  DepartmentRecord,
  ProjectRecord,
} from "@/types/portal";

function OnboardingHubContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useDashboardUser();
  const { locale } = useAppLocale();
  const mr = locale === "mr";

  const showDepartments = canVisit(user, "/dashboard/onboarding/departments");
  const showProjects = canVisit(user, "/dashboard/onboarding/projects");
  const showProviders = canVisit(user, "/dashboard/onboarding/csps");
  const showRates = canVisit(user, "/dashboard/onboarding/rate-cards");
  const showQueue = canVisit(user, "/dashboard/onboarding/verification");

  // Preserve legacy links without redirecting users to a denied module.
  useEffect(() => {
    const tab = searchParams.get("tab");
    const page = tab === "providers" ? "csps" : tab === "ratecards" ? "rate-cards" : tab;
    if (!page || !["departments", "projects", "csps", "rate-cards", "verification"].includes(page)) return;
    const href = `/dashboard/onboarding/${page}`;
    if (canVisit(user, href)) router.replace(href);
  }, [searchParams, router, user]);

  const deptQuery = useResource<{ departments: DepartmentRecord[] }>(
    showDepartments ? "/api/departments" : null,
  );
  const projQuery = useResource<{ projects: ProjectRecord[] }>(
    showProjects ? "/api/projects" : null,
  );
  const cspQuery = useResource<{ providers: CloudProviderRecord[] }>(
    showProviders ? "/api/providers" : null,
  );

  const depts = deptQuery.data?.departments ?? [];
  const projs = projQuery.data?.projects ?? [];
  const csps = cspQuery.data?.providers ?? [];
  const counts = {
    departments: depts.length,
    projects: projs.length,
    csps: csps.length,
    pendingApprovals:
      (can(user, "departments:approve")
        ? depts.filter(
            (x) => x.status === "PENDING" || x.status === "UNDER_REVIEW",
          ).length
        : 0) +
      (can(user, "projects:approve") ? projs.filter(
        (x) => x.status === "PENDING" || x.status === "UNDER_REVIEW",
      ).length : 0) +
      (can(user, "providers:approve")
        ? csps.filter(
            (x) => x.status === "PENDING" || x.status === "UNDER_REVIEW",
          ).length
        : 0),
  };

  const items = [
    {
      href: "/dashboard/onboarding/departments",
      title: mr ? "विभाग" : "Departments",
      description: mr
        ? "एक विभाग नोंदवा किंवा CSV ने अनेक विभाग अपलोड करा. GSTIN, TAN, बजेट व नोडल संपर्क व्यवस्थापित करा."
        : "Register a single department or upload multiple departments via CSV. Manage GSTIN, TAN, budgets, and nodal officer contacts.",
      count: mr ? `${counts.departments} नोंदणीकृत` : `${counts.departments} registered`,
      cta: mr ? "उघडा" : "Manage",
      icon: Building2,
      iconColor: "text-blue-600",
      visible: showDepartments,
    },
    {
      href: "/dashboard/onboarding/projects",
      title: mr ? "प्रकल्प" : "Projects",
      description: mr
        ? "विभागाशी जोडलेले IT व क्लाउड प्रकल्प तयार करा. मंजूर बजेट, वापर, DDO कोड व वैधता दिनांक पहा."
        : "Create IT and cloud projects linked to a department. Track sanctioned budgets, utilization bars, DDO codes, and validity dates.",
      count: mr ? `${counts.projects} नोंदणीकृत` : `${counts.projects} registered`,
      cta: mr ? "उघडा" : "Manage",
      icon: FolderKanban,
      iconColor: "text-emerald-600",
      visible: showProjects,
    },
    {
      href: "/dashboard/onboarding/csps",
      title: mr ? "क्लाउड सेवा प्रदाता (CSP)" : "Cloud Service Providers (CSPs)",
      description: mr
        ? "अनुपालन दस्तऐवज आणि KYC पडताळणीसह सोप्या ३-टप्प्यात MeitY-नोंदणीकृत CSP जोडा."
        : "Onboard MeitY-empanelled CSPs and MSPs through a simple 3-step wizard with compliance documents and KYC verification.",
      count: mr ? `${counts.csps} प्रदाता` : `${counts.csps} providers`,
      cta: mr ? "उघडा" : "Manage",
      icon: Cloud,
      iconColor: "text-amber-600",
      visible: showProviders,
    },
    {
      href: "/dashboard/onboarding/rate-cards",
      title: mr ? "सेवा दरपत्रके" : "Service Rate Cards",
      description: mr
        ? "मागण्या तयार करण्यापूर्वी प्रति CSP मंजूर क्लाउड SKU दरपत्रक (CSV) अपलोड करून GST दर तपासा."
        : "Upload approved cloud SKU pricing sheets (CSV) per CSP and review GST rates before requisitions can be raised.",
      count: mr ? "सूची व SKU दर" : "Catalogue & SKUs",
      cta: mr ? "उघडा" : "Manage",
      icon: FileSpreadsheet,
      iconColor: "text-purple-600",
      visible: showRates,
    },
    {
      href: "/dashboard/onboarding/verification",
      title: mr ? "मंजुरी रांग" : "Approvals Queue",
      description: mr
        ? "नवीन सादर केलेले विभाग, प्रकल्प आणि क्लाउड प्रदाता एकाच रांगेतून मंजूर किंवा नाकारा."
        : "Review and approve or reject newly submitted departments, projects, and cloud service providers from one clean queue.",
      count: mr ? `${counts.pendingApprovals} प्रलंबित` : `${counts.pendingApprovals} pending`,
      cta: mr ? "तपासा" : "Review",
      icon: ShieldCheck,
      iconColor: "text-rose-600",
      highlight: counts.pendingApprovals > 0,
      visible: showQueue,
    },
  ].filter((c) => c.visible);

  return (
    <div className="w-full space-y-8">
      <OnboardingHeader
        title={mr ? "नोंदणी व सूची केंद्र" : "Onboarding & Registry Hub"}
        subtitle={
          mr
            ? "तुमच्या भूमिकेसाठी आवश्यक विभाग, प्रकल्प, CSP आणि दरपत्रके व्यवस्थापित करा."
            : "Manage the departments, projects, cloud providers, and rate cards assigned to your role."
        }
      />

      {/* Open Directory List — hairline dividers, zero card boxes */}
      <section aria-label="Registry modules" className="divide-y divide-slate-200/80 border-t border-b border-slate-200/80">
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
