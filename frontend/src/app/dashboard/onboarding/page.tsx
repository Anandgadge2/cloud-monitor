"use client";

import React, { Suspense, useEffect } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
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

  const deptQuery = useResource<{ departments: DepartmentRecord[] }>(
    isCsp ? null : "/api/departments",
  );
  const projQuery = useResource<{ projects: ProjectRecord[] }>(
    isCsp ? null : "/api/projects",
  );
  const cspQuery = useResource<{ providers: CloudProviderRecord[] }>(
    "/api/providers",
  );

  const depts = deptQuery.data?.departments ?? [];
  const projs = projQuery.data?.projects ?? [];
  const csps = cspQuery.data?.providers ?? [];
  const counts = {
    departments: depts.length,
    projects: projs.length,
    csps: csps.length,
    pendingApprovals:
      (isAdmin
        ? depts.filter(
            (x) => x.status === "PENDING" || x.status === "UNDER_REVIEW",
          ).length
        : 0) +
      projs.filter(
        (x) => x.status === "PENDING" || x.status === "UNDER_REVIEW",
      ).length +
      (isAdmin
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
      visible: !isCsp,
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
      visible: !isCsp,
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
      visible: true,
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
      visible: true,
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
      visible: canApproveProjects,
    },
  ].filter((c) => c.visible);

  const orderedSteps = [
    {
      step: "01",
      title: mr ? "विभाग नोंदवा" : "Register Departments",
      desc: mr ? "एक फॉर्म किंवा CSV आयात" : "Single form or bulk CSV upload",
      href: "/dashboard/onboarding/departments",
      done: counts.departments > 0,
      visible: !isCsp,
    },
    {
      step: "02",
      title: mr ? "प्रकल्प जोडा" : "Add Projects",
      desc: mr ? "बजेट शीर्ष व DDO कोड जोडा" : "Link budget heads & DDO codes",
      href: "/dashboard/onboarding/projects",
      done: counts.projects > 0,
      visible: !isCsp,
    },
    {
      step: "03",
      title: mr ? "CSP नोंदणी करा" : "Onboard CSPs",
      desc: mr ? "६ दस्तऐवज व KYC विझार्ड" : "3-step MeitY & KYC wizard",
      href: "/dashboard/onboarding/csps",
      done: counts.csps > 0,
      visible: true,
    },
    {
      step: "04",
      title: mr ? "दरपत्रक व मंजुरी" : "Approve & Publish Rates",
      desc: mr ? "नोंदी पडताळा व SKU सक्रिय करा" : "Verify records & activate SKUs",
      href: canApproveProjects
        ? "/dashboard/onboarding/verification"
        : "/dashboard/onboarding/rate-cards",
      done: counts.csps > 0 && counts.pendingApprovals === 0 && !isCsp,
      visible: true,
    },
  ].filter((s) => s.visible);

  const firstPendingStepIdx = orderedSteps.findIndex((s) => !s.done);

  return (
    <div className="w-full space-y-8">
      <OnboardingHeader
        title={mr ? "नोंदणी व सूची केंद्र" : "Onboarding & Registry Hub"}
        subtitle={
          mr
            ? "नवीन आहात? खालील क्रमानुसार पायऱ्या पूर्ण करा — विभाग, प्रकल्प, CSP आणि दरपत्रके."
            : "New here? Follow the numbered steps in order to set up departments, projects, cloud providers, and rate cards."
        }
      />

      {/* Interactive Clickable Stepper */}
      <section aria-label={mr ? "शिफारस केलेला नोंदणी क्रम" : "Recommended onboarding order"} className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-[0.08em] text-[#b94700]">
            {mr ? "शिफारस केलेला क्रम — पुढे जाण्यासाठी क्लिक करा" : "Start Here — Follow These Steps in Order"}
          </h3>
        </div>
        <div
          className={`grid gap-3 sm:grid-cols-2 ${
            orderedSteps.length === 4 ? "lg:grid-cols-4" : "lg:grid-cols-2"
          }`}
        >
          {orderedSteps.map((s, idx) => {
            const isNext = !s.done && idx === firstPendingStepIdx;
            return (
              <Link
                key={s.step}
                href={s.href}
                className={`group rounded-xl border p-4 space-y-1.5 transition-all ${
                  s.done
                    ? "bg-emerald-50/40 border-emerald-200/80 hover:border-emerald-300"
                    : isNext
                      ? "bg-[#fffaf6] border-[#b94700]/60 shadow-xs ring-1 ring-orange-100 hover:border-[#b94700]"
                      : "bg-white border-slate-200/80 hover:border-orange-300"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1 text-xs font-bold tabular-nums ${
                      s.done ? "text-emerald-700" : "text-[#b94700]"
                    }`}
                  >
                    {s.done && <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />}
                    {s.step}
                  </span>
                  {s.done ? (
                    <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                      {mr ? "सक्रिय" : "Started"}
                    </span>
                  ) : isNext ? (
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#b94700]">
                      {mr ? "पुढचे पाऊल" : "Next step"}
                    </span>
                  ) : null}
                </div>
                <div className="text-sm font-semibold text-[#190e09] group-hover:text-[#b94700] transition-colors flex items-center justify-between gap-2">
                  <span>{s.title}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-[#b94700] shrink-0 transition-transform group-hover:translate-x-0.5" />
                </div>
                <p className="text-xs text-slate-500 leading-relaxed">{s.desc}</p>
              </Link>
            );
          })}
        </div>
      </section>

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
