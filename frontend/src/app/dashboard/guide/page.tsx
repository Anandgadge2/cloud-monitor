"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import Decimal from "decimal.js";
import {
  ArrowRight,
  Building2,
  Calculator,
  CheckCircle2,
  Cloud,
  Compass,
  CreditCard,
  Database,
  FileCheck2,
  FileSpreadsheet,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useDashboardUser } from "@/components/layout/DashboardShell";
import { useAppLocale } from "@/i18n/LocaleProvider";
import { apiFetch } from "@/lib/api";
import { computeInvoicePreview, formatINR } from "@/lib/utils";
import { sanitizeDecimal } from "@/lib/validation";
import type { Role } from "@/types/portal";

interface LiveCounts {
  departments: number | null;
  departmentsApproved: number | null;
  projects: number | null;
  projectsApproved: number | null;
  providers: number | null;
  providersApproved: number | null;
  requisitions: number | null;
  workOrdersIssued: number | null;
  invoices: number | null;
  invoicesSettled: number | null;
}

interface GuideStep {
  num: string;
  titleEn: string;
  titleMr: string;
  descEn: string;
  descMr: string;
  highlightsEn: string[];
  highlightsMr: string[];
  actionRoles: Role[];
  href: string;
  ctaEn: string;
  ctaMr: string;
  secondaryHref?: string;
  secondaryCtaEn?: string;
  secondaryCtaMr?: string;
  icon: React.ComponentType<{ className?: string }>;
  getBadge: (counts: LiveCounts, mr: boolean) => string | null;
}

const STEPS: GuideStep[] = [
  {
    num: "01",
    titleEn: "Department & Project Setup",
    titleMr: "विभाग व प्रकल्प नोंदणी",
    descEn:
      "Register government departments (code, budget, GSTIN, TAN) and projects (DDO code, budget head, validity dates) with strict maker-checker approval.",
    descMr:
      "शासकीय विभाग (कोड, बजेट, GSTIN, TAN) आणि प्रकल्प (DDO कोड, अर्थसंकल्प शीर्ष, वैधता दिनांक) यांची नोंदणी व maker-checker मंजुरी.",
    highlightsEn: [
      "Maker creates department & project records",
      "A different officer (checker) MUST approve each record",
      "Approved department is required before creating projects",
    ],
    highlightsMr: [
      "Maker विभाग व प्रकल्प नोंदणी करतो",
      "दुसऱ्या अधिकाऱ्याने (Checker) प्रत्येक नोंद मंजूर करणे बंधनकारक",
      "प्रकल्प तयार करण्यापूर्वी विभाग मंजूर असणे आवश्यक",
    ],
    actionRoles: ["MAHAIT_ADMIN", "DEPT_NODAL_OFFICER", "DEPT_APPROVING_AUTH"],
    href: "/dashboard/onboarding/departments",
    ctaEn: "Open Departments",
    ctaMr: "विभाग उघडा",
    secondaryHref: "/dashboard/onboarding/projects",
    secondaryCtaEn: "Open Projects",
    secondaryCtaMr: "प्रकल्प उघडा",
    icon: Building2,
    getBadge: (c, mr) =>
      c.departments !== null && c.projects !== null
        ? mr
          ? `${c.departmentsApproved ?? 0}/${c.departments} विभाग · ${c.projectsApproved ?? 0}/${c.projects} प्रकल्प मंजूर`
          : `${c.departmentsApproved ?? 0}/${c.departments} Depts · ${c.projectsApproved ?? 0}/${c.projects} Projects Approved`
        : null,
  },
  {
    num: "02",
    titleEn: "CSP Onboarding & 6-Document Review",
    titleMr: "CSP नोंदणी व ६ दस्तऐवज पडताळणी",
    descEn:
      "Cloud Service Providers submit PAN, GSTIN, MeitY empanelment number, and all 6 mandatory compliance documents for independent verification.",
    descMr:
      "CSP प्रदाता PAN, GSTIN, MeitY क्रमांक आणि ६ अनिवार्य अनुपालन दस्तऐवज स्वतंत्र पडताळणीसाठी सादर करतात.",
    highlightsEn: [
      "6 Mandatory docs: MeitY cert, KYC, Agreement (+expiry), Bank Mandate, Security cert, Data Residency",
      "Independent reviewer inspects every document before approval",
      "Incomplete or expired agreements cannot be approved",
    ],
    highlightsMr: [
      "६ अनिवार्य दस्तऐवज: MeitY प्रमाणपत्र, KYC, करारनामा, बँक मँडेट, सुरक्षा प्रमाणपत्र, डेटा रेसिडेन्सी",
      "स्वतंत्र परीक्षक मंजुरीपूर्वी सर्व दस्तऐवज तपासतो",
      "अपूर्ण किंवा कालबाह्य करार मंजूर होत नाहीत",
    ],
    actionRoles: ["CSP_PROVIDER", "MAHAIT_REVIEWER", "MAHAIT_ADMIN"],
    href: "/dashboard/onboarding/csps",
    ctaEn: "Open CSP Onboarding",
    ctaMr: "CSP नोंदणी उघडा",
    secondaryHref: "/dashboard/onboarding/verification",
    secondaryCtaEn: "Verification Queue",
    secondaryCtaMr: "पडताळणी रांग",
    icon: Cloud,
    getBadge: (c, mr) =>
      c.providers !== null
        ? mr
          ? `${c.providersApproved ?? 0}/${c.providers} CSP मंजूर`
          : `${c.providersApproved ?? 0}/${c.providers} CSPs Approved`
        : null,
  },
  {
    num: "03",
    titleEn: "Service Catalogue & Rate Approval",
    titleMr: "सेवा सूची व दरपत्रक मंजुरी",
    descEn:
      "Upload SKU rate cards in INR with GST shown separately. A second officer must approve each rate before orders can reference it.",
    descMr:
      "GST स्वतंत्र दर्शवून INR मध्ये SKU दरपत्रक अपलोड करा. दुसऱ्या अधिकाऱ्याने दर मंजूर केल्याशिवाय मागणी करता येत नाही.",
    highlightsEn: [
      "Rates in INR with GST (18%) clearly separated",
      "Second-officer maker-checker approval on every SKU rate",
      "Orders blocked until setup approvals & budget checks pass",
    ],
    highlightsMr: [
      "INR दर व GST (१८%) स्वतंत्र दर्शविलेले",
      "प्रत्येक SKU दरासाठी दुसऱ्या अधिकाऱ्याची मंजुरी",
      "मंजुरी व बजेट तपासणीशिवाय मागणी रोखली जाते",
    ],
    actionRoles: ["CSP_PROVIDER", "MAHAIT_REVIEWER", "MAHAIT_ADMIN"],
    href: "/dashboard/onboarding/rate-cards",
    ctaEn: "Open Rate Cards",
    ctaMr: "दरपत्रक उघडा",
    icon: FileSpreadsheet,
    getBadge: (c, mr) =>
      c.providersApproved !== null
        ? mr
          ? `${c.providersApproved} मंजूर CSP दरपत्रके`
          : `${c.providersApproved} Approved CSP Catalogues`
        : null,
  },
  {
    num: "04",
    titleEn: "Requisition, Scrutiny & Work Order Issuance",
    titleMr: "मागणी, छाननी व कार्यादेश जारी करणे",
    descEn:
      "Sequential governance routing from Nodal Officer BoQ creation through approval and budget-locking Work Order PDF issuance.",
    descMr:
      "नोडल अधिकाऱ्याच्या BoQ मागणीपासून मंजुरी आणि बजेट लॉक करणाऱ्या PDF कार्यादेशापर्यंत अनुक्रमिक प्रक्रिया.",
    highlightsEn: [
      "Dept Review → MahaIT Tech & Rate Check → Dept Sanction → Work Order PDF",
      "Clarification queries return to Department for resubmission",
      "Issuing Work Order PDF atomically locks project budget (Base + 18% GST)",
    ],
    highlightsMr: [
      "विभागीय पुनरावलोकन → MahaIT तांत्रिक व दर तपासणी → विभागीय मंजुरी → कार्यादेश PDF",
      "स्पष्टीकरण प्रश्न पुन्हा सादरीकरणासाठी विभागाकडे परत येतात",
      "कार्यादेश जारी झाल्यावर प्रकल्प बजेट आपोआप लॉक होते",
    ],
    actionRoles: [
      "DEPT_NODAL_OFFICER",
      "DEPT_APPROVING_AUTH",
      "MAHAIT_REVIEWER",
      "CSP_PROVIDER",
      "MAHAIT_ADMIN",
    ],
    href: "/dashboard/requisitions",
    ctaEn: "Open Requisitions",
    ctaMr: "मागणीपत्रे उघडा",
    icon: FileCheck2,
    getBadge: (c, mr) =>
      c.requisitions !== null
        ? mr
          ? `${c.requisitions} मागणीपत्रे · ${c.workOrdersIssued ?? 0} कार्यादेश`
          : `${c.requisitions} Requisitions · ${c.workOrdersIssued ?? 0} WOs Issued`
        : null,
  },
  {
    num: "05",
    titleEn: "Monthly Usage & Invoice Verification",
    titleMr: "मासिक वापर व देयक पडताळणी",
    descEn:
      "CSP submits monthly usage CSV covering all contracted services (including zero usage) before uploading the signed invoice PDF for multi-step verification.",
    descMr:
      "स्वाक्षरीकृत देयक PDF अपलोड करण्यापूर्वी CSP ने सर्व करारबद्ध सेवांचा (शून्य वापरासह) मासिक वापर CSV सादर करणे अनिवार्य आहे.",
    highlightsEn: [
      "Usage CSV (incl. zero usage) → Invoice PDF → Nodal Receipt Confirmation",
      "MahaIT checks usage & rates → Dept Approving Auth issues Payment Advice PDF",
      "Disputed invoices return to CSP for correction & resubmission",
    ],
    highlightsMr: [
      "वापर CSV (शून्य वापरासह) → देयक PDF → नोडल सेवा प्राप्ती पुष्टी",
      "MahaIT दर व वापर तपासते → विभाग पेमेंट सूचना PDF जारी करते",
      "आक्षेप नोंदवलेली देयके दुरुस्तीसाठी CSP कडे परत जातात",
    ],
    actionRoles: [
      "CSP_PROVIDER",
      "DEPT_NODAL_OFFICER",
      "MAHAIT_REVIEWER",
      "DEPT_APPROVING_AUTH",
    ],
    href: "/dashboard/operations",
    ctaEn: "Open Usage & Support",
    ctaMr: "वापर व सहाय्य उघडा",
    secondaryHref: "/dashboard/payments",
    secondaryCtaEn: "Open Invoice Ledger",
    secondaryCtaMr: "देयक खातेवही उघडा",
    icon: Database,
    getBadge: (c, mr) =>
      c.invoices !== null
        ? mr
          ? `${c.invoices} देयके नोंदणीकृत`
          : `${c.invoices} Invoices Tracked`
        : null,
  },
  {
    num: "06",
    titleEn: "Two-Leg Payment Gateway & Reconciliation",
    titleMr: "द्वि-टप्पा पेमेंट गेटवे व जुळणी",
    descEn:
      "Process both settlement legs with sandbox HMAC-SHA256 gateway webhooks (or manual UTR fallback) and exact Decimal statutory TDS reconciliation.",
    descMr:
      "सँडबॉक्स HMAC-SHA256 गेटवे वेबहूक (किंवा मॅन्युअल UTR पर्याय) आणि अचूक Decimal वैधानिक TDS गणनेसह दोन्ही टप्पे पूर्ण करा.",
    highlightsEn: [
      "Leg 1 (Dept → MahaIT): Gross Amount (Base + 18% GST)",
      "Statutory TDS: 2% IT TDS + 2% GST TDS (on base amount)",
      "Leg 2 (MahaIT → CSP): Net Payable after deductions, linked to invoice UTR",
    ],
    highlightsMr: [
      "टप्पा १ (विभाग → MahaIT): एकूण रक्कम (मूळ + १८% GST)",
      "वैधानिक TDS: २% आयकर TDS + २% GST TDS (मूळ रकमेवर)",
      "टप्पा २ (MahaIT → CSP): वजावटानंतर निव्वळ देय, थेट देयकाशी संलग्न",
    ],
    actionRoles: ["DEPT_APPROVING_AUTH", "MAHAIT_FINANCE", "MAHAIT_ADMIN", "AUDITOR"],
    href: "/dashboard/payments",
    ctaEn: "Open Payment Ledger",
    ctaMr: "पेमेंट खातेवही उघडा",
    icon: CreditCard,
    getBadge: (c, mr) =>
      c.invoicesSettled !== null && c.invoices !== null
        ? mr
          ? `${c.invoicesSettled}/${c.invoices} सेटल`
          : `${c.invoicesSettled}/${c.invoices} Settled`
        : null,
  },
];

function countList(json: unknown, key: string): Record<string, unknown>[] | null {
  if (!json || typeof json !== "object") return null;
  const data = (json as { data?: Record<string, unknown> }).data;
  const list = data?.[key];
  return Array.isArray(list) ? (list as Record<string, unknown>[]) : null;
}

export default function GuidePage() {
  const t = useTranslations();
  const { locale } = useAppLocale();
  const { user } = useDashboardUser();
  const mr = locale === "mr";

  const [calcBase, setCalcBase] = useState("100000");
  const [counts, setCounts] = useState<LiveCounts>({
    departments: null,
    departmentsApproved: null,
    projects: null,
    projectsApproved: null,
    providers: null,
    providersApproved: null,
    requisitions: null,
    workOrdersIssued: null,
    invoices: null,
    invoicesSettled: null,
  });

  const calc = useMemo(() => computeInvoicePreview(calcBase), [calcBase]);
  const totalTds = useMemo(() => {
    try {
      return new Decimal(calc.itTdsAmount)
        .plus(calc.gstTdsAmount)
        .toFixed(2);
    } catch {
      return "0.00";
    }
  }, [calc.itTdsAmount, calc.gstTdsAmount]);

  useEffect(() => {
    let active = true;
    async function loadCounts() {
      const safeFetch = async (url: string) => {
        try {
          const res = await apiFetch(url);
          if (!res.ok) return null;
          return await res.json();
        } catch {
          return null;
        }
      };

      const [deptJson, projJson, provJson, reqJson, invJson] =
        await Promise.all([
          safeFetch("/api/departments?limit=100"),
          safeFetch("/api/projects?limit=100"),
          safeFetch("/api/providers?limit=100"),
          safeFetch("/api/requisitions?limit=100"),
          safeFetch("/api/invoices?limit=100"),
        ]);

      if (!active) return;

      const depts = countList(deptJson, "departments");
      const projs = countList(projJson, "projects");
      const provs = countList(provJson, "providers");
      const reqs = countList(reqJson, "requisitions");
      const invs = countList(invJson, "invoices");

      setCounts({
        departments: depts ? depts.length : null,
        departmentsApproved: depts
          ? depts.filter((d) => d.status === "APPROVED").length
          : null,
        projects: projs ? projs.length : null,
        projectsApproved: projs
          ? projs.filter((p) => p.status === "APPROVED").length
          : null,
        providers: provs ? provs.length : null,
        providersApproved: provs
          ? provs.filter((p) => p.status === "APPROVED").length
          : null,
        requisitions: reqs ? reqs.length : null,
        workOrdersIssued: reqs
          ? reqs.filter((r) => r.status === "WORK_ORDER_ISSUED").length
          : null,
        invoices: invs ? invs.length : null,
        invoicesSettled: invs
          ? invs.filter((i) => i.status === "MAHAIT_DISBURSED_TO_CSP").length
          : null,
      });
    }
    void loadCounts();
    return () => {
      active = false;
    };
  }, [user.id, user.role]);

  const myActionCount = STEPS.filter((s) =>
    s.actionRoles.includes(user.role),
  ).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-[2px] bg-white border border-slate-300 border-t-[3px] border-t-[#b94700] p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-[#b94700]">
            <Compass className="w-4 h-4" />
            {mr
              ? "संपूर्ण क्लाउड खरेदी व पेमेंट प्रक्रिया"
              : "End-to-End Procurement & Payment Flow Guide"}
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#190e09]">
            {mr
              ? "वितरण ०१ ते ०६ — कार्यप्रणाली मार्गदर्शक"
              : "Deliverables 01–06 Interactive Guide"}
          </h1>
          <p className="text-sm text-slate-600 max-w-2xl">
            {mr
              ? "तुमच्या भूमिकेसाठी सक्रिय असलेल्या पायऱ्या हायलाइट केल्या आहेत. प्रत्येक पायरीवरून थेट संबंधित विभागात जाता येईल."
              : "Steps where your role actively participates are highlighted below. Jump straight into any module or simulate two-leg TDS math live."}
          </p>
        </div>

        <div className="rounded-xl bg-white border border-orange-200 px-4 py-3 text-xs space-y-1 shrink-0 shadow-xs">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[#b94700]" />
            {t("dashboard.roleBadge")}
          </div>
          <div className="text-sm font-bold text-[#190e09]">
            {t(`roles.${user.role}`)}
          </div>
          <div className="text-[11px] text-[#b94700] font-semibold flex items-center gap-1">
            <Sparkles className="w-3 h-3" />
            {mr
              ? `${myActionCount} पैकी ६ पायऱ्यांवर तुमची कृती आवश्यक`
              : `Active in ${myActionCount} of 6 deliverables`}
          </div>
        </div>
      </div>

      {/* Sequential 01-06 Cards */}
      <div className="grid md:grid-cols-2 gap-4">
        {STEPS.map((step) => {
          const Icon = step.icon;
          const isMyTurn = step.actionRoles.includes(user.role);
          const badge = step.getBadge(counts, mr);
          return (
            <div
              key={step.num}
              className={`rounded-2xl border p-5 flex flex-col justify-between gap-4 transition-all ${
                isMyTurn
                  ? "bg-white border-[#b94700]/45 shadow-sm ring-1 ring-orange-100"
                  : "bg-slate-50/60 border-slate-200"
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center font-mono text-sm font-extrabold shrink-0 ${
                        isMyTurn
                          ? "bg-[#b94700] text-white"
                          : "bg-slate-200 text-slate-700"
                      }`}
                    >
                      {step.num}
                    </div>
                    <div>
                      <h2 className="text-sm sm:text-base font-bold text-[#190e09] flex items-center gap-2">
                        <Icon className="w-4 h-4 text-[#b94700] shrink-0" />
                        <span>{mr ? step.titleMr : step.titleEn}</span>
                      </h2>
                      <div className="flex flex-wrap items-center gap-1.5 mt-1">
                        {isMyTurn ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[2px] bg-[#b94700] text-white text-[10px] font-bold uppercase tracking-[0.04em]">
                            {mr ? "तुमची कृती पायरी" : "Your Action Step"}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[2px] bg-slate-200 text-slate-700 text-[10px] font-semibold uppercase tracking-[0.04em]">
                            {mr ? "केवळ पहा / मागोवा" : "View / Track"}
                          </span>
                        )}
                        {badge && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[2px] bg-emerald-50 border border-emerald-300 text-emerald-800 text-[10px] font-semibold">
                            <CheckCircle2 className="w-3 h-3" />
                            {badge}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                <p className="text-xs text-slate-600 leading-relaxed">
                  {mr ? step.descMr : step.descEn}
                </p>

                <ul className="space-y-1.5 text-xs text-slate-700">
                  {(mr ? step.highlightsMr : step.highlightsEn).map((h) => (
                    <li key={h} className="flex items-start gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100">
                <Link
                  href={step.href}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-[2px] text-xs font-semibold transition-colors ${
                    isMyTurn
                      ? "bg-[#b94700] hover:bg-[#8f3800] text-white"
                      : "bg-[#140b07] hover:bg-[#b94700] text-white"
                  }`}
                >
                  {mr ? step.ctaMr : step.ctaEn}
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
                {step.secondaryHref && (
                  <Link
                    href={step.secondaryHref}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[2px] border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-xs font-semibold transition-colors"
                  >
                    {mr ? step.secondaryCtaMr : step.secondaryCtaEn}
                  </Link>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Deliverable 06 Interactive Live Calculator */}
      <div className="rounded-2xl bg-gradient-to-br from-blue-50 via-white to-indigo-50 border border-blue-200 p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-blue-700">
              <Calculator className="w-4 h-4" />
              {mr
                ? "वितरण ०६ — थेट द्वि-टप्पा पेमेंट व TDS कॅल्क्युलेटर"
                : "Deliverable 06 — Live Two-Leg Payment & TDS Calculator"}
            </div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 mt-0.5">
              {mr
                ? "अचूक Decimal गणना (GST १८%, आयकर TDS २%, GST TDS २%)"
                : "Exact Decimal Calculation (GST 18%, IT TDS 2%, GST TDS 2%)"}
            </h2>
          </div>
          <span className="inline-flex items-center rounded-[2px] bg-amber-50 border border-amber-300 px-3 py-1 text-[11px] font-semibold text-amber-900">
            {mr
              ? "दर MahaIT च्या अंतिम पुष्टीच्या अधीन"
              : "Rates subject to MahaIT confirmation"}
          </span>
        </div>

        <div className="grid lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-4 space-y-2">
            <label
              htmlFor="guide-calc-base"
              className="block text-xs font-semibold text-slate-700"
            >
              {mr
                ? "मूळ वापर रक्कम (INR, GST वगळून)"
                : "Base Usage Amount (INR, Excl. GST)"}
            </label>
            <input
              id="guide-calc-base"
              type="text"
              inputMode="decimal"
              value={calcBase}
              onChange={(e) => setCalcBase(sanitizeDecimal(e.target.value))}
              className="w-full px-3.5 py-2.5 rounded-xl border border-blue-200 bg-white text-base font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#b94700]"
            />
            <div className="flex flex-wrap gap-1.5 pt-1">
              {["100000", "250000", "500000", "1000000"].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setCalcBase(preset)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-semibold border cursor-pointer transition-colors ${
                    calcBase === preset
                      ? "bg-[#b94700] text-white border-[#b94700]"
                      : "bg-white text-slate-600 border-slate-200 hover:border-slate-300"
                  }`}
                >
                  {formatINR(preset).replace(".00", "")}
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-8 grid sm:grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl bg-amber-50/80 border border-amber-200 p-4 space-y-1.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-amber-900">
                {mr
                  ? "टप्पा १: विभाग → MahaIT"
                  : "Leg 1: Department → MahaIT"}
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">
                  {mr ? "मूळ वापर रक्कम" : "Base Usage Amount"}
                </span>
                <span className="font-mono font-semibold">
                  {formatINR(calc.baseAmount)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">GST (18%)</span>
                <span className="font-mono font-semibold">
                  + {formatINR(calc.gstAmount)}
                </span>
              </div>
              <div className="flex justify-between border-t border-amber-200 pt-1.5 text-sm font-bold text-amber-900">
                <span>{mr ? "एकूण (टप्पा १)" : "Gross (Leg 1)"}</span>
                <span className="font-mono">
                  {formatINR(calc.grossAmount)}
                </span>
              </div>
            </div>

            <div className="rounded-xl bg-emerald-50/80 border border-emerald-200 p-4 space-y-1.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-900">
                {mr ? "टप्पा २: MahaIT → CSP" : "Leg 2: MahaIT → CSP"}
              </div>
              <div className="flex justify-between text-rose-700">
                <span>
                  {mr ? "वजा: आयकर TDS (२%)" : "Less: IT TDS (2% of base)"}
                </span>
                <span className="font-mono">
                  - {formatINR(calc.itTdsAmount)}
                </span>
              </div>
              <div className="flex justify-between text-rose-700">
                <span>
                  {mr ? "वजा: GST TDS (२%)" : "Less: GST TDS (2% of base)"}
                </span>
                <span className="font-mono">
                  - {formatINR(calc.gstTdsAmount)}
                </span>
              </div>
              <div className="flex justify-between text-[11px] text-slate-600">
                <span>{mr ? "एकूण TDS वजावट" : "Total Statutory TDS"}</span>
                <span className="font-mono">- {formatINR(totalTds)}</span>
              </div>
              <div className="flex justify-between border-t border-emerald-200 pt-1.5 text-sm font-bold text-emerald-800">
                <span>{mr ? "निव्वळ देय (टप्पा २)" : "Net Payable (Leg 2)"}</span>
                <span className="font-mono">
                  {formatINR(calc.netPayableToCsp)}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
