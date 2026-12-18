"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  BellRing,
  Building2,
  Calculator,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Cloud,
  FileCheck2,
  Globe,
  Headphones,
  Layers,
  MapPin,
  ShieldCheck,
  Users,
} from "lucide-react";
import { LandingNavbar } from "@/components/layout/LandingNavbar";
import { PortalFooter } from "@/components/layout/PortalFooter";
import { FadeInSection, StaggerCard } from "@/components/motion/MotionPrimitives";

export default function LandingPage() {
  const t = useTranslations();

  const [heroIndex, setHeroIndex] = useState(0);
  const [heroPaused, setHeroPaused] = useState(false);
  const [activeQuarter, setActiveQuarter] = useState(3);
  const [alertContact, setAlertContact] = useState("");
  const [alertSubmitted, setAlertSubmitted] = useState<string | null>(null);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const heroSlides = [
    {
      badge: t("landing.badge"),
      title: t("landing.heroTitle"),
      subtitle: t("landing.heroSubtitle"),
      image: "/images/gov-command-center.jpg",
    },
    {
      badge: t("landing.slide2Badge"),
      title: t("landing.slide2Title"),
      subtitle: t("landing.slide2Subtitle"),
      image: "/images/cloud-datacenter.jpg",
    },
    {
      badge: t("landing.slide3Badge"),
      title: t("landing.slide3Title"),
      subtitle: t("landing.slide3Subtitle"),
      image: "/images/two-leg-ledger.jpg",
    },
  ];

  useEffect(() => {
    if (heroPaused) return;
    const timer = setInterval(() => {
      setHeroIndex((prev) => (prev + 1) % heroSlides.length);
    }, 6000);
    return () => clearInterval(timer);
  }, [heroPaused, heroSlides.length]);

  const popularServices = [
    {
      icon: Building2,
      title: "Department & Project Onboarding",
      desc: "Register DDO codes, TAN/GSTIN, and sanctioned project budgets with live utilization tracking.",
      sla: t("landing.slaSameDay"),
      tag: "Onboarding",
      href: "/dashboard/onboarding?tab=departments",
    },
    {
      icon: Cloud,
      title: "CSP MeitY Empanelment & KYC",
      desc: "Upload MeitY certificates, bank mandates, and SKU rate cards for MahaIT Admin verification.",
      sla: t("landing.sla2Days"),
      tag: "CSP Portal",
      href: "/dashboard/onboarding?tab=csps",
    },
    {
      icon: Layers,
      title: "BoQ Cloud Requisition Builder",
      desc: "Compose compute, DB, and storage BoQs from approved CSP rate cards with budget validation.",
      sla: t("landing.slaInstant"),
      tag: "Procurement",
      href: "/dashboard/requisitions",
    },
    {
      icon: FileCheck2,
      title: "Technical Scrutiny & Work Orders",
      desc: "MahaIT technical review followed by ACID financial sanction and pdf-lib Work Order PDF.",
      sla: t("landing.sla5Days"),
      tag: "Work Order",
      href: "/dashboard/requisitions",
    },
    {
      icon: Calculator,
      title: "Two-Leg Payment & TDS Ledger",
      desc: "Track Leg 1 Department remittance and Leg 2 CSP UTR disbursement with 2% IT + 2% GST TDS.",
      sla: t("landing.sla2Days"),
      tag: "Finance",
      href: "/dashboard/payments",
    },
    {
      icon: ShieldCheck,
      title: "Aging Reports & Immutable AuditLog",
      desc: "Read-only CAG/statutory audit workbench with aging buckets and one-click Excel (.xlsx) export.",
      sla: t("landing.slaInstant"),
      tag: "Audit",
      href: "/dashboard/audit",
    },
  ];

  const channels = [
    {
      icon: Globe,
      title: "Online GovPortal 24×7",
      desc: "Submit BoQ requisitions, upload signed invoices, and download PDF Work Orders anytime.",
    },
    {
      icon: Headphones,
      title: "MahaIT Technical Desk",
      desc: "Dedicated technical reviewers validate SKU sizing, MeitY compliance, and rate card parity.",
    },
    {
      icon: MapPin,
      title: "Mantralaya / SDC In-Person",
      desc: "Coordinated treasury challan reconciliation and quarterly review at MahaIT Mumbai HQ.",
    },
  ];

  const audiences = [
    {
      icon: Building2,
      title: "Government Departments",
      desc: "Nodal Officers & Approving Authorities manage project budgets, requisitions, and Leg 1 remittances.",
      href: "/dashboard/onboarding",
    },
    {
      icon: Cloud,
      title: "Empanelled CSPs",
      desc: "MeitY-empaneled providers publish SKU rate cards, receive Work Orders, and track Leg 2 UTRs.",
      href: "/dashboard/payments",
    },
    {
      icon: Users,
      title: "Reviewers & Auditors",
      desc: "MahaIT Reviewers, Finance Officers, and CAG Auditors enforce scrutiny, TDS, and audit trails.",
      href: "/dashboard/audit",
    },
  ];

  const rateRows = [
    {
      feature: "Compute & Managed Kubernetes",
      standard: "MeitY Empanelled SKU Rate Card",
      sdc: "Maharashtra SDC Concession (-12%)",
      rule: "18% GST Included in Sanction",
    },
    {
      feature: "Managed PostgreSQL & Storage",
      standard: "Monthly Per-vCPU / GB-Month",
      sdc: "Reserved Annual Gov Tier (-15%)",
      rule: "Budget Locked on Work Order",
    },
    {
      feature: "Leg 1: Dept → MahaIT Remittance",
      standard: "Gross Invoice (Base + 18% GST)",
      sdc: "Treasury / Challan / Voucher Ref",
      rule: "Mandatory Before Leg 2",
    },
    {
      feature: "Leg 2: MahaIT → CSP Disbursement",
      standard: "Net Payable = Gross - 4% TDS",
      sdc: "Bank UTR + Timestamp Recorded",
      rule: "2% IT TDS + 2% GST TDS",
    },
  ];

  const quarterData = [
    { q: "Q1 FY26", leg1: 18.4, leg2: 17.66, tds: 0.74 },
    { q: "Q2 FY26", leg1: 24.8, leg2: 23.81, tds: 0.99 },
    { q: "Q3 FY26", leg1: 31.2, leg2: 29.95, tds: 1.25 },
    { q: "Q4 FY26", leg1: 38.6, leg2: 37.06, tds: 1.54 },
  ];

  const spendSegments = [
    { label: "Compute & Kubernetes", pct: 44, color: "#0B3B60" },
    { label: "Managed PostgreSQL", pct: 28, color: "#00A884" },
    { label: "Object & Block Storage", pct: 16, color: "#F59E0B" },
    { label: "Security, WAF & KMS", pct: 12, color: "#4F46E5" },
  ];

  const howItWorks = [
    {
      step: "01",
      title: "Onboard & Verify",
      desc: "Departments register project budgets; CSPs upload MeitY KYC & SKU rate cards for MahaIT Admin approval.",
    },
    {
      step: "02",
      title: "Requisition & Work Order",
      desc: "Nodal Officer builds BoQ -> Approving Auth & MahaIT Review -> Finance issues PDF Work Order.",
    },
    {
      step: "03",
      title: "Two-Leg Payment Settlement",
      desc: "Leg 1 records Dept remittance to MahaIT; Leg 2 deducts 2% IT + 2% GST TDS and disburses CSP UTR.",
    },
  ];

  const testimonials = [
    {
      quote:
        "Real-time project budget checks and automated PDF Work Orders cut our cloud procurement cycle from weeks to days.",
      name: "Rajesh Kulkarni",
      role: "Department Nodal Officer",
      dept: "Directorate of Information Technology (DIT)",
    },
    {
      quote:
        "Leg 1 to Leg 2 traceability with automatic 2% IT and 2% GST TDS calculation gives our finance desk 100% reconciliation clarity.",
      name: "Sneha Deshmukh",
      role: "Finance Controller",
      dept: "MahaIT Finance Division",
    },
    {
      quote:
        "Every state transition writes an immutable AuditLog with actor, role, and timestamp — statutory inspection is effortless.",
      name: "Vikram Joshi",
      role: "Statutory / CAG Auditor",
      dept: "Audit & Governance Wing",
    },
  ];

  const faqs = [
    {
      q: "How does the Two-Leg Payment Traceability Ledger work?",
      a: "Leg 1 records the Department's treasury/challan remittance of the gross invoice amount (Base + 18% GST) to MahaIT. Only after Leg 1 is confirmed can MahaIT Finance execute Leg 2, automatically deducting 2% Income Tax TDS and 2% GST TDS and recording the bank UTR paid to the CSP.",
    },
    {
      q: "How is financial precision guaranteed without floating-point errors?",
      a: "All monetary columns use PostgreSQL Decimal(14,2) (and Decimal(12,2) for SKU unit rates), and all calculations are performed with decimal.js using ROUND_HALF_UP.",
    },
    {
      q: "Can Departments exceed their sanctioned project budget?",
      a: "No. Both the Requisition Builder UI and the server-side ACID transaction validate grandTotal against remaining project budget before issuing a Work Order.",
    },
    {
      q: "Does the portal support Marathi (मराठी) and GIGW 3.0 accessibility?",
      a: "Yes. Every label, status badge, form, and report supports instant EN / मराठी switching persisted in cookies/localStorage, alongside reduced-motion and keyboard accessibility.",
    },
  ];

  const handleAlertSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!alertContact.trim()) return;
    setAlertSubmitted(alertContact.trim());
    setAlertContact("");
  };

  const activeSlide = heroSlides[heroIndex];

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F8FB] text-[#0F172A] overflow-x-hidden">
      {/* 1. Sticky Navbar */}
      <LandingNavbar />

      <main>
        {/* 2. NORTHBAY Editorial Full-Bleed Hero Image Carousel */}
        <section
          onMouseEnter={() => setHeroPaused(true)}
          onMouseLeave={() => setHeroPaused(false)}
          className="relative min-h-[620px] sm:min-h-[700px] flex items-center overflow-hidden bg-[#072A46] text-white pt-16"
        >
          <div className="absolute inset-0 z-0">
            <AnimatePresence mode="sync">
              <motion.img
                key={activeSlide.image}
                src={activeSlide.image}
                alt={activeSlide.title}
                initial={{ opacity: 0, scale: 1.06 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
                className="absolute inset-0 w-full h-full object-cover"
              />
            </AnimatePresence>
            <div className="absolute inset-0 bg-gradient-to-r from-[#041E34]/92 via-[#0B3B60]/72 to-[#0B3B60]/35 pointer-events-none" />
          </div>

          <div className="relative z-10 max-w-[1240px] mx-auto px-4 sm:px-6 py-20 sm:py-28 w-full">
            <div className="max-w-3xl space-y-6">
              <AnimatePresence mode="wait">
                <motion.div
                  key={heroIndex}
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                  className="space-y-5"
                >
                  {/* Thin Hairline Eyebrow */}
                  <div className="flex items-center gap-3 text-[11px] sm:text-xs font-semibold uppercase tracking-[0.22em] text-emerald-300">
                    <span className="w-8 h-[1px] bg-emerald-300/80" />
                    <span>{t("landing.northbayEyebrow")}</span>
                  </div>

                  {/* Editorial Serif Display Headline */}
                  <h1 className="font-serif text-4xl sm:text-5xl lg:text-6xl font-semibold tracking-tight text-white leading-[1.08]">
                    {activeSlide.title}
                  </h1>

                  {/* Thin Horizontal Rule */}
                  <div className="w-20 h-[1px] bg-white/55" />

                  <p className="text-sm sm:text-base text-slate-200 max-w-xl leading-relaxed line-clamp-2">
                    {activeSlide.subtitle}
                  </p>
                </motion.div>
              </AnimatePresence>

              {/* Sharp Rectangular Editorial CTAs */}
              <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 sm:gap-4 pt-2">
                <Link
                  href="/login"
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-7 py-3.5 bg-white text-[#0B3B60] hover:bg-slate-100 font-bold text-xs uppercase tracking-[0.16em] transition-colors duration-180 shadow-lg"
                >
                  {t("landing.accessPortal")}
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <a
                  href="#popular-services"
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3.5 border border-white/75 text-white hover:bg-white/10 font-bold text-xs uppercase tracking-[0.16em] transition-colors duration-180 backdrop-blur-xs"
                >
                  {t("landing.exploreWorkflow")}
                </a>
              </div>

              {/* Subtle Slide Controls */}
              <div className="flex items-center gap-4 pt-4">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setHeroIndex(
                        (prev) => (prev - 1 + heroSlides.length) % heroSlides.length
                      )
                    }
                    aria-label="Previous slide"
                    className="w-8 h-8 border border-white/30 bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors cursor-pointer backdrop-blur-xs"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setHeroIndex((prev) => (prev + 1) % heroSlides.length)
                    }
                    aria-label="Next slide"
                    className="w-8 h-8 border border-white/30 bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors cursor-pointer backdrop-blur-xs"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  {heroSlides.map((s, i) => (
                    <button
                      key={s.badge}
                      type="button"
                      onClick={() => setHeroIndex(i)}
                      aria-label={`Slide ${i + 1}`}
                      className="relative h-2.5 px-0.5 flex items-center cursor-pointer"
                    >
                      <span
                        className={`block h-[3px] transition-all ${
                          i === heroIndex
                            ? "w-8 bg-[#00A884]"
                            : "w-3 bg-white/40 hover:bg-white/75"
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 3. Popular Services Grid (3-col, 6 core MahaIT cloud services) */}
        <section id="popular-services" className="py-16 sm:py-20 bg-white border-b border-[#E2E8F0]">
          <div className="max-w-[1240px] mx-auto px-4 sm:px-6 space-y-10">
            <FadeInSection className="max-w-2xl space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-[#00A884]">
                {t("landing.navServices")}
              </div>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-[#0F172A]">
                {t("landing.servicesTitle")}
              </h2>
              <p className="text-sm sm:text-base text-[#475569]">
                {t("landing.servicesSubtitle")}
              </p>
            </FadeInSection>

            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
              {popularServices.map((svc, idx) => {
                const Icon = svc.icon;
                return (
                  <StaggerCard key={svc.title} index={idx}>
                    <article className="group h-full rounded-2xl border border-[#E2E8F0] bg-[#F6F8FB]/70 hover:bg-white p-6 flex flex-col justify-between transition-all duration-200 hover:border-[#00A884] hover:shadow-md">
                      <div className="space-y-3.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="w-11 h-11 rounded-xl bg-[#0B3B60] text-white flex items-center justify-center">
                            <Icon className="w-5 h-5" />
                          </div>
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-semibold">
                            <Clock className="w-3 h-3 text-[#00A884]" />
                            {svc.sla}
                          </span>
                        </div>
                        <div>
                          <span className="text-[11px] font-bold uppercase tracking-wider text-[#00A884]">
                            {svc.tag}
                          </span>
                          <h3 className="text-base font-bold text-[#0F172A] mt-0.5">
                            {svc.title}
                          </h3>
                        </div>
                        <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">
                          {svc.desc}
                        </p>
                      </div>
                      <div className="mt-5 pt-3 border-t border-[#E2E8F0]">
                        <Link
                          href={svc.href}
                          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0B3B60] group-hover:text-[#00A884] transition-colors"
                        >
                          {t("landing.viewService")}
                          <ArrowRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-1" />
                        </Link>
                      </div>
                    </article>
                  </StaggerCard>
                );
              })}
            </div>
          </div>
        </section>

        {/* 4. Multi-Channel Access & Audience Split */}
        <section className="py-16 sm:py-20 bg-[#F6F8FB]">
          <div className="max-w-[1240px] mx-auto px-4 sm:px-6 space-y-12">
            <FadeInSection className="max-w-2xl space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-[#00A884]">
                {t("common.govtOfMaharashtra")}
              </div>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-[#0F172A]">
                {t("landing.channelsTitle")}
              </h2>
              <p className="text-sm sm:text-base text-[#475569]">
                {t("landing.channelsSubtitle")}
              </p>
            </FadeInSection>

            {/* 3-col Interaction Channels */}
            <div className="grid md:grid-cols-3 gap-6">
              {channels.map((ch, idx) => {
                const Icon = ch.icon;
                return (
                  <StaggerCard key={ch.title} index={idx}>
                    <div className="h-full rounded-2xl bg-white border border-[#E2E8F0] p-6 shadow-xs space-y-3">
                      <div className="w-10 h-10 rounded-xl bg-[#00A884]/15 text-[#00A884] flex items-center justify-center">
                        <Icon className="w-5 h-5" />
                      </div>
                      <h3 className="text-base font-bold text-[#0F172A]">
                        {ch.title}
                      </h3>
                      <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">
                        {ch.desc}
                      </p>
                    </div>
                  </StaggerCard>
                );
              })}
            </div>

            {/* 3-col Audience Segment Cards */}
            <div className="grid md:grid-cols-3 gap-6">
              {audiences.map((aud, idx) => {
                const Icon = aud.icon;
                return (
                  <StaggerCard key={aud.title} index={idx}>
                    <Link
                      href={aud.href}
                      className="group block h-full rounded-2xl bg-[#0B3B60] text-white p-6 shadow-sm hover:bg-[#072A46] transition-colors space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <div className="w-10 h-10 rounded-xl bg-[#00A884] text-white flex items-center justify-center">
                          <Icon className="w-5 h-5" />
                        </div>
                        <ArrowRight className="w-4 h-4 text-[#00A884] transition-transform duration-200 group-hover:translate-x-1" />
                      </div>
                      <h3 className="text-base font-bold">{aud.title}</h3>
                      <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                        {aud.desc}
                      </p>
                    </Link>
                  </StaggerCard>
                );
              })}
            </div>
          </div>
        </section>

        {/* 5. Transparent Rate Card & Two-Leg Fee Comparison Table */}
        <section id="rate-comparison" className="py-16 sm:py-20 bg-white border-y border-[#E2E8F0]">
          <div className="max-w-[1240px] mx-auto px-4 sm:px-6 space-y-8">
            <FadeInSection className="max-w-2xl space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-[#00A884]">
                Decimal(14,2) · TDS & GST
              </div>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-[#0F172A]">
                {t("landing.rateTableTitle")}
              </h2>
              <p className="text-sm sm:text-base text-[#475569]">
                {t("landing.rateTableSubtitle")}
              </p>
            </FadeInSection>

            <div className="rounded-2xl border border-[#E2E8F0] overflow-x-auto shadow-xs">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-[#0B3B60] text-white whitespace-nowrap">
                  <tr>
                    <th className="py-3.5 px-4 font-semibold">Service / Settlement Leg</th>
                    <th className="py-3.5 px-4 font-semibold">Standard MeitY SKU Tier</th>
                    <th className="py-3.5 px-4 font-semibold">State Data Centre / Concession</th>
                    <th className="py-3.5 px-4 font-semibold">Two-Leg TDS / GST Rule</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] bg-white">
                  {rateRows.map((row) => (
                    <tr key={row.feature} className="hover:bg-[#F6F8FB]">
                      <td className="py-3.5 px-4 font-bold text-[#0F172A]">{row.feature}</td>
                      <td className="py-3.5 px-4 text-[#475569]">{row.standard}</td>
                      <td className="py-3.5 px-4 text-[#0B3B60] font-medium">{row.sdc}</td>
                      <td className="py-3.5 px-4">
                        <span className="inline-flex px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
                          {row.rule}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* 6. Alert / Action Capture Strip */}
        <section className="py-12 bg-[#0B3B60] text-white">
          <div className="max-w-[1240px] mx-auto px-4 sm:px-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-1.5 max-w-xl">
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#00A884]">
                <BellRing className="w-4 h-4" />
                GovPortal Notifications
              </div>
              <h2 className="text-xl sm:text-2xl font-extrabold">
                {t("landing.alertStripTitle")}
              </h2>
              <p className="text-xs sm:text-sm text-slate-300">
                {t("landing.alertStripSubtitle")}
              </p>
            </div>

            <form
              onSubmit={handleAlertSubmit}
              className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full lg:w-auto"
            >
              <input
                type="email"
                required
                value={alertContact}
                onChange={(e) => setAlertContact(e.target.value)}
                placeholder={t("landing.alertPlaceholder")}
                className="h-11 px-4 rounded-full bg-white text-[#0F172A] placeholder-slate-400 text-xs sm:text-sm min-w-[240px] focus:outline-none focus:ring-2 focus:ring-[#00A884]"
              />
              <button
                type="submit"
                className="h-11 px-6 rounded-full bg-[#00A884] hover:bg-[#009474] text-white text-xs sm:text-sm font-bold transition-colors duration-180 cursor-pointer whitespace-nowrap"
              >
                {t("landing.alertSubmit")}
              </button>
            </form>
          </div>
          {alertSubmitted && (
            <div className="max-w-[1240px] mx-auto px-4 sm:px-6 mt-3 text-xs text-emerald-300 font-semibold">
              ✓ {t("landing.alertConfirmed")} {alertSubmitted}
            </div>
          )}
        </section>

        {/* 7. Trust & Social Proof (Analytics + 3-Step Process + 3 Testimonials) */}
        <section id="how-it-works" className="py-16 sm:py-20 bg-[#F6F8FB]">
          <div className="max-w-[1240px] mx-auto px-4 sm:px-6 space-y-14">
            {/* Stat Counters & Animated SVG Analytics */}
            <div className="grid lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 rounded-2xl border border-[#E2E8F0] bg-white p-6 space-y-5 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-[#0F172A]">
                    {t("landing.analyticsVelocityTitle")}
                  </h3>
                  <div className="flex items-center gap-3 text-[11px] font-semibold">
                    <span className="inline-flex items-center gap-1.5 text-[#0B3B60]">
                      <span className="w-2.5 h-2.5 rounded-sm bg-[#0B3B60]" />
                      {t("landing.analyticsLeg1Label")}
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-[#00A884]">
                      <span className="w-2.5 h-2.5 rounded-sm bg-[#00A884]" />
                      {t("landing.analyticsLeg2Label")}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-3 sm:gap-5 items-end h-44 pt-4 border-b border-[#E2E8F0] pb-2">
                  {quarterData.map((qd, idx) => {
                    const h1 = Math.round((qd.leg1 / 42) * 100);
                    const h2 = Math.round((qd.leg2 / 42) * 100);
                    const isActive = activeQuarter === idx;
                    return (
                      <button
                        key={qd.q}
                        type="button"
                        onClick={() => setActiveQuarter(idx)}
                        onMouseEnter={() => setActiveQuarter(idx)}
                        className={`flex flex-col items-center gap-2 h-full justify-end rounded-xl p-1.5 transition-colors cursor-pointer ${
                          isActive ? "bg-[#F6F8FB] ring-1 ring-[#00A884]/50" : ""
                        }`}
                      >
                        <div className="flex items-end gap-1.5 sm:gap-2 w-full justify-center h-32">
                          <motion.div
                            initial={{ height: 0 }}
                            whileInView={{ height: `${h1}%` }}
                            viewport={{ once: true }}
                            transition={{ duration: 0.5, delay: idx * 0.08, ease: [0.22, 1, 0.36, 1] }}
                            className="w-4 sm:w-6 rounded-t-md bg-[#0B3B60]"
                          />
                          <motion.div
                            initial={{ height: 0 }}
                            whileInView={{ height: `${h2}%` }}
                            viewport={{ once: true }}
                            transition={{ duration: 0.5, delay: idx * 0.08 + 0.08, ease: [0.22, 1, 0.36, 1] }}
                            className="w-4 sm:w-6 rounded-t-md bg-[#00A884]"
                          />
                        </div>
                        <span className="text-[11px] font-bold text-[#0F172A]">{qd.q}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs bg-[#F6F8FB] rounded-xl border border-[#E2E8F0] px-4 py-2.5">
                  <span className="font-bold text-[#0B3B60]">{quarterData[activeQuarter].q}</span>
                  <span className="font-mono">Leg 1: <strong>₹{quarterData[activeQuarter].leg1} Cr</strong></span>
                  <span className="font-mono text-[#00A884]">Leg 2: <strong>₹{quarterData[activeQuarter].leg2} Cr</strong></span>
                  <span className="font-mono text-amber-700">TDS: <strong>₹{quarterData[activeQuarter].tds} Cr</strong></span>
                </div>
              </div>

              <div className="lg:col-span-5 rounded-2xl border border-[#E2E8F0] bg-white p-6 flex flex-col justify-between shadow-xs">
                <h3 className="text-sm font-bold text-[#0F172A]">
                  {t("landing.analyticsDonutTitle")}
                </h3>
                <div className="flex flex-col sm:flex-row items-center gap-6 my-4">
                  <div className="relative w-32 h-32 shrink-0 flex items-center justify-center">
                    <svg className="w-32 h-32 -rotate-90" viewBox="0 0 120 120">
                      {(() => {
                        const r = 46;
                        const circ = 2 * Math.PI * r;
                        let acc = 0;
                        return spendSegments.map((seg) => {
                          const dash = (seg.pct / 100) * circ;
                          const offset = -acc;
                          acc += dash;
                          return (
                            <circle
                              key={seg.label}
                              cx="60"
                              cy="60"
                              r={r}
                              fill="none"
                              stroke={seg.color}
                              strokeWidth="14"
                              strokeDasharray={`${dash} ${circ - dash}`}
                              strokeDashoffset={offset}
                            />
                          );
                        });
                      })()}
                    </svg>
                    <div className="absolute text-center">
                      <div className="text-sm font-extrabold text-[#0B3B60]">100%</div>
                      <div className="text-[10px] text-[#475569]">MeitY</div>
                    </div>
                  </div>
                  <div className="space-y-2 w-full">
                    {spendSegments.map((seg) => (
                      <div
                        key={seg.label}
                        className="flex items-center justify-between gap-2 text-xs bg-[#F6F8FB] rounded-lg px-3 py-1.5 border border-[#E2E8F0]"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: seg.color }} />
                          <span className="font-medium text-[#0F172A] truncate">{seg.label}</span>
                        </div>
                        <span className="font-mono font-bold text-[#0B3B60]">{seg.pct}%</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Numbered 3-Step Process Strip ("How It Works") */}
            <div className="space-y-6">
              <h2 className="text-2xl sm:text-3xl font-extrabold text-[#0F172A]">
                {t("landing.howItWorksTitle")}
              </h2>
              <div className="grid md:grid-cols-3 gap-6">
                {howItWorks.map((st, idx) => (
                  <StaggerCard key={st.step} index={idx}>
                    <div className="h-full rounded-2xl bg-white border border-[#E2E8F0] p-6 space-y-3 shadow-xs">
                      <span className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-[#0B3B60] text-[#00A884] font-mono text-sm font-extrabold">
                        {st.step}
                      </span>
                      <h3 className="text-base font-bold text-[#0F172A]">{st.title}</h3>
                      <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">{st.desc}</p>
                    </div>
                  </StaggerCard>
                ))}
              </div>
            </div>

            {/* 3 Testimonial Cards */}
            <div className="space-y-6">
              <h2 className="text-2xl sm:text-3xl font-extrabold text-[#0F172A]">
                {t("landing.testimonialsTitle")}
              </h2>
              <div className="grid md:grid-cols-3 gap-6">
                {testimonials.map((tm, idx) => (
                  <StaggerCard key={tm.name} index={idx}>
                    <article className="h-full rounded-2xl bg-white border border-[#E2E8F0] p-6 flex flex-col justify-between shadow-xs space-y-4">
                      <p className="text-xs sm:text-sm text-[#475569] leading-relaxed italic">
                        “{tm.quote}”
                      </p>
                      <div className="pt-3 border-t border-[#E2E8F0]">
                        <div className="text-sm font-bold text-[#0F172A]">{tm.name}</div>
                        <div className="text-xs font-semibold text-[#00A884]">{tm.role}</div>
                        <div className="text-[11px] text-[#475569] mt-0.5">{tm.dept}</div>
                      </div>
                    </article>
                  </StaggerCard>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* 8. Interactive FAQ Accordion + Helper Card */}
        <section id="faq" className="py-16 sm:py-20 bg-white border-t border-[#E2E8F0]">
          <div className="max-w-[1240px] mx-auto px-4 sm:px-6 grid lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-8 space-y-4">
              <h2 className="text-2xl sm:text-3xl font-extrabold text-[#0F172A] mb-6">
                {t("landing.faqTitle")}
              </h2>
              {faqs.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div
                    key={item.q}
                    className="rounded-2xl border border-[#E2E8F0] bg-[#F6F8FB]/60 overflow-hidden"
                  >
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      className="w-full px-5 py-4 text-left flex items-center justify-between gap-4 font-bold text-sm text-[#0F172A] cursor-pointer"
                    >
                      <span>{item.q}</span>
                      <ChevronDown
                        className={`w-4 h-4 text-[#0B3B60] shrink-0 transition-transform duration-250 ease-in-out ${
                          isOpen ? "rotate-180" : ""
                        }`}
                      />
                    </button>
                    <AnimatePresence initial={false}>
                      {isOpen && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: "auto", opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.25, ease: "easeInOut" }}
                          className="overflow-hidden"
                        >
                          <div className="px-5 pb-4 text-xs sm:text-sm text-[#475569] leading-relaxed border-t border-[#E2E8F0]/60 pt-3 bg-white">
                            {item.a}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>

            <aside className="lg:col-span-4 rounded-2xl bg-[#0B3B60] text-white p-6 space-y-4 shadow-md">
              <div className="w-11 h-11 rounded-xl bg-[#00A884] text-white flex items-center justify-center">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold">{t("landing.faqHelperTitle")}</h3>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                {t("landing.faqHelperDesc")}
              </p>
              <Link
                href="/login"
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full bg-[#00A884] hover:bg-[#009474] text-white text-xs sm:text-sm font-bold transition-colors duration-180"
              >
                {t("landing.faqHelperBtn")}
                <ArrowRight className="w-4 h-4" />
              </Link>
            </aside>
          </div>
        </section>
      </main>

      {/* 9. Multi-Column Footer */}
      <PortalFooter />
    </div>
  );
}
