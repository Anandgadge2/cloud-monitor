"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  Building2,
  Calculator,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Cloud,
  FileCheck2,
  Globe,
  Landmark,
  Layers,
  Server,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { CloudNetworkCanvas } from "@/components/three/CloudNetworkCanvas";
import { LandingNavbar } from "@/components/layout/LandingNavbar";
import { PortalFooter } from "@/components/layout/PortalFooter";
import { FadeInSection } from "@/components/motion/MotionPrimitives";
import { RoleBadge } from "@/components/ui/StatusBadge";
import type { Role } from "@/types/portal";

const RBAC_ROLES: Array<{ role: Role; color: string; scope: string }> = [
  {
    role: "DEPT_NODAL_OFFICER",
    color: "border-amber-200 bg-amber-50/60",
    scope: "Dept & Project Onboarding, BoQ Requisition Draft & Submission",
  },
  {
    role: "DEPT_APPROVING_AUTH",
    color: "border-orange-200 bg-orange-50/60",
    scope: "Administrative & Budget Approval, Leg 1 Dept Remittance",
  },
  {
    role: "CSP_PROVIDER",
    color: "border-emerald-200 bg-emerald-50/60",
    scope: "MeitY KYC, SKU Rate Cards, Monthly/Milestone Invoices",
  },
  {
    role: "MAHAIT_REVIEWER",
    color: "border-sky-200 bg-sky-50/60",
    scope: "Technical Scrutiny against Approved Rate Cards & BoQ Validation",
  },
  {
    role: "MAHAIT_FINANCE",
    color: "border-indigo-200 bg-indigo-50/60",
    scope: "Financial Sanction, PDF Work Orders, Leg 1 Receipt & Leg 2 TDS Disbursement",
  },
  {
    role: "MAHAIT_ADMIN",
    color: "border-purple-200 bg-purple-50/60",
    scope: "Dept/CSP Verification Queue, Rate Card SKU Approval, Platform Governance",
  },
  {
    role: "AUDITOR",
    color: "border-slate-200 bg-[#F3F6FA]",
    scope: "Read-Only Aging Reports, Two-Leg Ledger & Immutable AuditLog Exports",
  },
];

function CircularRing({
  percent,
  valueText,
  label,
}: {
  percent: number;
  valueText: string;
  label: string;
}) {
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (percent / 100) * circumference;

  return (
    <div className="flex flex-col items-center text-center p-5 rounded-2xl bg-white border border-slate-200 shadow-xs">
      <div className="relative w-24 h-24 flex items-center justify-center">
        <svg className="w-24 h-24 -rotate-90" viewBox="0 0 96 96">
          <circle
            cx="48"
            cy="48"
            r={radius}
            fill="none"
            stroke="#E2E8F0"
            strokeWidth="7"
          />
          <motion.circle
            cx="48"
            cy="48"
            r={radius}
            fill="none"
            stroke="#00B388"
            strokeWidth="7"
            strokeLinecap="round"
            strokeDasharray={circumference}
            initial={{ strokeDashoffset: circumference }}
            whileInView={{ strokeDashoffset: offset }}
            viewport={{ once: true }}
            transition={{ duration: 1.0, ease: [0.22, 1, 0.36, 1] }}
          />
        </svg>
        <span className="absolute text-sm font-extrabold text-[#043959]">
          {valueText}
        </span>
      </div>
      <span className="mt-3 text-xs font-bold text-[#043959]">{label}</span>
    </div>
  );
}

export default function LandingPage() {
  const t = useTranslations();

  const [heroIndex, setHeroIndex] = useState(0);
  const [heroPaused, setHeroPaused] = useState(false);
  const [ecoStart, setEcoStart] = useState(0);
  const [activeQuarter, setActiveQuarter] = useState(3);

  const quarterData = [
    { q: "Q1 FY26", leg1: 18.4, leg2: 17.66, tds: 0.74 },
    { q: "Q2 FY26", leg1: 24.8, leg2: 23.81, tds: 0.99 },
    { q: "Q3 FY26", leg1: 31.2, leg2: 29.95, tds: 1.25 },
    { q: "Q4 FY26", leg1: 38.6, leg2: 37.06, tds: 1.54 },
  ];

  const spendSegments = [
    { label: "Compute & Kubernetes", pct: 44, color: "#043959" },
    { label: "Managed PostgreSQL", pct: 28, color: "#00B388" },
    { label: "Object & Block Storage", pct: 16, color: "#F59E0B" },
    { label: "Security, WAF & KMS", pct: 12, color: "#4F46E5" },
  ];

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
      image: "/images/two-leg-ledger.jpg",
    },
    {
      badge: t("landing.slide3Badge"),
      title: t("landing.slide3Title"),
      subtitle: t("landing.slide3Subtitle"),
      image: "/images/cloud-datacenter.jpg",
    },
  ];

  useEffect(() => {
    if (heroPaused) return;
    const timer = setInterval(() => {
      setHeroIndex((prev) => (prev + 1) % heroSlides.length);
    }, 6000);
    return () => clearInterval(timer);
  }, [heroPaused, heroSlides.length]);

  const ecosystemItems = [
    {
      icon: Server,
      title: t("landing.eco1Title"),
      tag: t("landing.eco1Tag"),
      desc: t("landing.eco1Desc"),
      metric: t("landing.eco1Metric"),
      accent: "bg-amber-500",
      image: "/images/cloud-datacenter.jpg",
    },
    {
      icon: Globe,
      title: t("landing.eco2Title"),
      tag: t("landing.eco2Tag"),
      desc: t("landing.eco2Desc"),
      metric: t("landing.eco2Metric"),
      accent: "bg-[#043959]",
      image: "/images/gov-command-center.jpg",
    },
    {
      icon: Landmark,
      title: t("landing.eco3Title"),
      tag: t("landing.eco3Tag"),
      desc: t("landing.eco3Desc"),
      metric: t("landing.eco3Metric"),
      accent: "bg-indigo-600",
      image: "/images/cloud-datacenter.jpg",
    },
    {
      icon: Cloud,
      title: t("landing.eco4Title"),
      tag: t("landing.eco4Tag"),
      desc: t("landing.eco4Desc"),
      metric: t("landing.eco4Metric"),
      accent: "bg-[#00B388]",
      image: "/images/two-leg-ledger.jpg",
    },
  ];

  const orderedEcosystem = [
    ...ecosystemItems.slice(ecoStart),
    ...ecosystemItems.slice(0, ecoStart),
  ];

  const metrics = [
    {
      value: t("landing.metric1Value"),
      label: t("landing.metric1Label"),
      accent: "border-t-4 border-t-[#043959]",
    },
    {
      value: t("landing.metric2Value"),
      label: t("landing.metric2Label"),
      accent: "border-t-4 border-t-[#00B388]",
    },
    {
      value: t("landing.metric3Value"),
      label: t("landing.metric3Label"),
      accent: "border-t-4 border-t-amber-500",
    },
  ];

  const modules = [
    {
      icon: Building2,
      title: t("landing.stage1Title"),
      desc: t("landing.stage1Desc"),
      accent: "bg-amber-500",
      href: "/dashboard/onboarding",
    },
    {
      icon: Layers,
      title: t("landing.stage2Title"),
      desc: t("landing.stage2Desc"),
      accent: "bg-[#043959]",
      href: "/dashboard/requisitions",
    },
    {
      icon: FileCheck2,
      title: t("landing.stage3Title"),
      desc: t("landing.stage3Desc"),
      accent: "bg-indigo-600",
      href: "/dashboard/requisitions",
    },
    {
      icon: Landmark,
      title: t("landing.stage4Title"),
      desc: t("landing.stage4Desc"),
      accent: "bg-[#00B388]",
      href: "/dashboard/payments",
    },
  ];

  const pillars = [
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
      icon: CheckCircle2,
      title: t("landing.pillar4Title"),
      desc: t("landing.pillar4Desc"),
    },
  ];

  const activeSlide = heroSlides[heroIndex];

  return (
    <div className="min-h-screen flex flex-col bg-[#F3F6FA] text-[#043959] overflow-x-hidden">
      <LandingNavbar />

      {/* Hero: 3-Slide Interactive Carousel over Three.js Sovereign Cloud Network */}
      <section
        onMouseEnter={() => setHeroPaused(true)}
        onMouseLeave={() => setHeroPaused(false)}
        className="relative min-h-[580px] lg:min-h-[670px] flex items-center overflow-hidden bg-gradient-to-br from-[#043959] via-[#054566] to-[#064E6B] text-white"
      >
        <div className="absolute inset-0 z-0">
          <CloudNetworkCanvas intensity="hero" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#043959]/92 via-[#043959]/68 to-transparent pointer-events-none" />
        </div>

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-20 w-full grid lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          <div className="lg:col-span-7 space-y-5 sm:space-y-6">
            <AnimatePresence mode="wait">
              <motion.div
                key={heroIndex}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                className="space-y-4 sm:space-y-5"
              >
                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#00B388]/15 border border-[#00B388]/40 text-emerald-200 text-[11px] sm:text-xs font-semibold">
                  <Sparkles className="w-3.5 h-3.5 text-[#00B388] shrink-0" />
                  <span>{activeSlide.badge}</span>
                </div>

                <h1 className="text-2xl sm:text-4xl lg:text-[3.25rem] font-extrabold tracking-tight text-white leading-tight">
                  {activeSlide.title}
                </h1>

                <p className="text-sm sm:text-lg text-slate-200 max-w-2xl leading-relaxed">
                  {activeSlide.subtitle}
                </p>
              </motion.div>
            </AnimatePresence>

            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 sm:gap-4 pt-1">
              <motion.div whileHover={{ y: -2 }} whileTap={{ scale: 0.97 }} className="w-full sm:w-auto">
                <Link
                  href="/login"
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-full bg-[#00B388] hover:bg-[#009973] text-white font-semibold text-sm sm:text-base shadow-xl shadow-[#00B388]/30 transition-all"
                >
                  {t("landing.ctaLogin")}
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </motion.div>
              <motion.div whileHover={{ y: -2 }} whileTap={{ scale: 0.97 }} className="w-full sm:w-auto">
                <a
                  href="#lifecycle"
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-full border border-white/25 bg-white/10 hover:bg-white/20 text-white font-semibold text-sm sm:text-base transition-all backdrop-blur-xs"
                >
                  {t("landing.ctaExplore")}
                </a>
              </motion.div>
            </div>

            {/* Carousel Controls & Indicator Pills */}
            <div className="flex items-center gap-4 pt-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setHeroIndex(
                      (prev) => (prev - 1 + heroSlides.length) % heroSlides.length
                    )
                  }
                  aria-label="Previous slide"
                  className="w-8 h-8 rounded-full border border-white/25 bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setHeroIndex((prev) => (prev + 1) % heroSlides.length)
                  }
                  aria-label="Next slide"
                  className="w-8 h-8 rounded-full border border-white/25 bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors cursor-pointer"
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
                    className="relative h-2.5 px-1 flex items-center cursor-pointer"
                  >
                    <span
                      className={`block h-2 rounded-full transition-all ${
                        i === heroIndex
                          ? "w-8 bg-[#00B388]"
                          : "w-2 bg-white/35 hover:bg-white/60"
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 3D Network Legend & Visual Preview Card */}
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.55, delay: 0.15 }}
            whileHover={{ y: -3 }}
            className="lg:col-span-5 lg:justify-self-end w-full max-w-sm"
          >
            <div className="rounded-2xl border border-white/15 bg-[#043959]/85 backdrop-blur-md overflow-hidden shadow-2xl">
              <div className="relative aspect-[16/10] w-full overflow-hidden border-b border-white/10">
                <AnimatePresence mode="wait">
                  <motion.img
                    key={activeSlide.image}
                    src={activeSlide.image}
                    alt={activeSlide.title}
                    initial={{ opacity: 0.4, scale: 1.04 }}
                    animate={{ opacity: 0.9, scale: 1 }}
                    exit={{ opacity: 0.4 }}
                    transition={{ duration: 0.45 }}
                    className="w-full h-full object-cover"
                  />
                </AnimatePresence>
                <div className="absolute inset-0 bg-gradient-to-t from-[#043959] via-[#043959]/35 to-transparent" />
                <div className="absolute bottom-2.5 left-4 right-4 text-xs uppercase tracking-wider text-[#38BDF8] font-bold">
                  {t("landing.networkLegendTitle")}
                </div>
              </div>
              <div className="p-5 space-y-3 text-sm">
                <div className="flex items-center justify-between p-2.5 rounded-xl bg-amber-500/15 border border-amber-400/30">
                  <div className="flex items-center gap-2.5">
                    <span className="w-3 h-3 rounded-full bg-[#F59E0B] shadow-[0_0_10px_#F59E0B]" />
                    <span className="font-semibold text-amber-100">
                      {t("landing.networkLegendDept")}
                    </span>
                  </div>
                  <span className="text-xs text-amber-300 font-mono font-bold">Leg 1</span>
                </div>
                <div className="flex items-center justify-between p-2.5 rounded-xl bg-sky-500/15 border border-sky-400/30">
                  <div className="flex items-center gap-2.5">
                    <span className="w-3 h-3 rounded-full bg-[#38BDF8] shadow-[0_0_10px_#38BDF8]" />
                    <span className="font-semibold text-sky-100">
                      {t("landing.networkLegendHub")}
                    </span>
                  </div>
                  <span className="text-xs text-sky-300 font-mono font-bold">Core</span>
                </div>
                <div className="flex items-center justify-between p-2.5 rounded-xl bg-[#00B388]/20 border border-[#00B388]/40">
                  <div className="flex items-center gap-2.5">
                    <span className="w-3 h-3 rounded-full bg-[#00B388] shadow-[0_0_10px_#00B388]" />
                    <span className="font-semibold text-emerald-100">
                      {t("landing.networkLegendCsp")}
                    </span>
                  </div>
                  <span className="text-xs text-emerald-300 font-mono font-bold">Leg 2</span>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Section 1 (bg-[#F3F6FA]): 3-Column Key Portal Metrics */}
      <section className="py-16 bg-[#F3F6FA]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid md:grid-cols-3 gap-6">
            {metrics.map((m, idx) => (
              <FadeInSection key={m.label} delay={idx * 0.06}>
                <motion.div
                  whileHover={{ y: -3 }}
                  className={`rounded-2xl bg-white border border-slate-200 p-6 shadow-xs ${m.accent}`}
                >
                  <div className="text-3xl sm:text-4xl font-extrabold text-[#043959]">
                    {m.value}
                  </div>
                  <div className="mt-2 text-sm font-medium text-slate-600">
                    {m.label}
                  </div>
                </motion.div>
              </FadeInSection>
            ))}
          </div>
        </div>
      </section>

      {/* Section 2 (bg-white): 4-Column Colorful Module Cards */}
      <section id="lifecycle" className="py-16 sm:py-20 bg-white border-y border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <FadeInSection className="max-w-3xl mb-12">
            <div className="text-xs font-bold uppercase tracking-wider text-[#00B388] mb-2">
              {t("landing.navWorkflow")}
            </div>
            <h2 className="text-2xl sm:text-4xl font-extrabold text-[#043959]">
              {t("landing.modulesTitle")}
            </h2>
            <p className="mt-3 text-slate-600 text-base sm:text-lg">
              {t("landing.modulesSubtitle")}
            </p>
          </FadeInSection>

          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            {modules.map((mod, idx) => {
              const Icon = mod.icon;
              return (
                <FadeInSection key={mod.title} delay={idx * 0.07}>
                  <motion.div
                    whileHover={{ y: -4 }}
                    className="h-full rounded-2xl border border-slate-200 bg-[#F3F6FA]/60 hover:bg-white p-6 hover:border-[#00B388] hover:shadow-md transition-all flex flex-col"
                  >
                    <div
                      className={`w-12 h-12 rounded-xl ${mod.accent} flex items-center justify-center text-white mb-5 shadow-md`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <h3 className="text-base font-bold text-[#043959] mb-2">
                      {mod.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed flex-1">
                      {mod.desc}
                    </p>
                    <Link
                      href={mod.href}
                      className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-[#00B388] hover:text-[#009973]"
                    >
                      {t("common.viewDetails")}
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </motion.div>
                </FadeInSection>
              );
            })}
          </div>
        </div>
      </section>

      {/* Section 3 (bg-[#043959] text-white): 4-Column Teal-Icon Governance Pillars */}
      <section id="pillars" className="py-16 sm:py-20 bg-[#043959] text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <FadeInSection className="max-w-3xl mb-12">
            <div className="text-xs font-bold uppercase tracking-wider text-[#00B388] mb-2">
              {t("landing.navGovernance")}
            </div>
            <h2 className="text-2xl sm:text-4xl font-extrabold text-white">
              {t("landing.statsTitle")}
            </h2>
          </FadeInSection>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {pillars.map((p, idx) => {
              const Icon = p.icon;
              return (
                <FadeInSection key={p.title} delay={idx * 0.07}>
                  <div className="h-full rounded-2xl border border-white/10 bg-white/5 p-6 space-y-3 hover:bg-white/10 transition-colors">
                    <div className="w-11 h-11 rounded-xl bg-[#00B388]/20 border border-[#00B388]/40 flex items-center justify-center text-[#00B388]">
                      <Icon className="w-5 h-5" />
                    </div>
                    <h3 className="text-base font-bold text-white">{p.title}</h3>
                    <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                      {p.desc}
                    </p>
                  </div>
                </FadeInSection>
              );
            })}
          </div>
        </div>
      </section>

      {/* Section 4 (bg-[#F3F6FA]): About MahaIT Governance + 3 SVG Circular Rings */}
      <section id="about" className="py-16 sm:py-20 bg-[#F3F6FA]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid lg:grid-cols-12 gap-10 items-center">
          <FadeInSection className="lg:col-span-6 space-y-5">
            <div className="text-xs font-bold uppercase tracking-wider text-[#00B388]">
              {t("landing.aboutNav")}
            </div>
            <h2 className="text-2xl sm:text-4xl font-extrabold text-[#043959]">
              {t("landing.aboutTitle")}
            </h2>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
              {t("landing.aboutSubtitle")}
            </p>
            <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-2.5 shadow-xs text-xs">
              <div className="font-bold text-[#043959] uppercase tracking-wider">
                {t("landing.networkLegendTitle")}
              </div>
              <div className="flex flex-wrap items-center gap-2 font-mono">
                <span className="px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 font-semibold">
                  1. Dept Challan / UTR
                </span>
                <span className="text-slate-400">→</span>
                <span className="px-3 py-1 rounded-full bg-sky-50 border border-sky-200 text-[#043959] font-semibold">
                  MahaIT Core Hub
                </span>
                <span className="text-slate-400">→</span>
                <span className="px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold">
                  2. CSP UTR (-4% TDS)
                </span>
              </div>
            </div>
          </FadeInSection>

          <div className="lg:col-span-6 grid sm:grid-cols-3 gap-4">
            <CircularRing
              percent={100}
              valueText="100%"
              label={t("landing.ring1Label")}
            />
            <CircularRing
              percent={100}
              valueText="2-Leg"
              label={t("landing.ring2Label")}
            />
            <CircularRing
              percent={100}
              valueText="24x7"
              label={t("landing.ring3Label")}
            />
          </div>
        </div>
      </section>

      {/* Section 4B (bg-white): Cloud Spend & Two-Leg Payment Analytics (Animated SVG Graphics) */}
      <section className="py-16 sm:py-20 bg-white border-t border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <FadeInSection className="max-w-3xl">
            <div className="text-xs font-bold uppercase tracking-wider text-[#00B388] mb-2">
              {t("landing.analyticsEyebrow")}
            </div>
            <h2 className="text-2xl sm:text-4xl font-extrabold text-[#043959]">
              {t("landing.analyticsTitle")}
            </h2>
            <p className="mt-3 text-sm sm:text-base text-slate-600 leading-relaxed">
              {t("landing.analyticsSubtitle")}
            </p>
          </FadeInSection>

          <div className="grid lg:grid-cols-12 gap-6">
            {/* Animated Bar Velocity Chart */}
            <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-[#F3F6FA]/70 p-5 sm:p-6 space-y-5 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[#043959]">
                  {t("landing.analyticsVelocityTitle")}
                </h3>
                <div className="flex items-center gap-3 text-[11px] font-semibold">
                  <span className="inline-flex items-center gap-1.5 text-[#043959]">
                    <span className="w-2.5 h-2.5 rounded-sm bg-[#043959]" />
                    {t("landing.analyticsLeg1Label")}
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[#00B388]">
                    <span className="w-2.5 h-2.5 rounded-sm bg-[#00B388]" />
                    {t("landing.analyticsLeg2Label")}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-3 sm:gap-5 items-end h-48 pt-4 border-b border-slate-200 pb-2">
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
                        isActive ? "bg-white shadow-xs ring-1 ring-[#00B388]/40" : ""
                      }`}
                    >
                      <div className="flex items-end gap-1.5 sm:gap-2 w-full justify-center h-36">
                        <motion.div
                          initial={{ height: 0 }}
                          whileInView={{ height: `${h1}%` }}
                          viewport={{ once: true }}
                          transition={{ duration: 0.6, delay: idx * 0.08, ease: [0.22, 1, 0.36, 1] }}
                          className="w-4 sm:w-6 rounded-t-md bg-[#043959]"
                        />
                        <motion.div
                          initial={{ height: 0 }}
                          whileInView={{ height: `${h2}%` }}
                          viewport={{ once: true }}
                          transition={{ duration: 0.6, delay: idx * 0.08 + 0.1, ease: [0.22, 1, 0.36, 1] }}
                          className="w-4 sm:w-6 rounded-t-md bg-[#00B388]"
                        />
                      </div>
                      <span className="text-[11px] font-bold text-[#043959]">
                        {qd.q}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs bg-white rounded-xl border border-slate-200 px-4 py-2.5">
                <span className="font-bold text-[#043959]">
                  {quarterData[activeQuarter].q}
                </span>
                <span className="font-mono text-[#043959]">
                  Leg 1: <strong>₹{quarterData[activeQuarter].leg1} Cr</strong>
                </span>
                <span className="font-mono text-[#00B388]">
                  Leg 2: <strong>₹{quarterData[activeQuarter].leg2} Cr</strong>
                </span>
                <span className="font-mono text-amber-700">
                  TDS (4%): <strong>₹{quarterData[activeQuarter].tds} Cr</strong>
                </span>
              </div>
            </div>

            {/* Animated SVG Spend Breakdown Donut */}
            <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-[#F3F6FA]/70 p-5 sm:p-6 flex flex-col justify-between shadow-xs">
              <h3 className="text-sm font-bold text-[#043959]">
                {t("landing.analyticsDonutTitle")}
              </h3>

              <div className="flex flex-col sm:flex-row items-center gap-6 my-4">
                <div className="relative w-36 h-36 shrink-0 flex items-center justify-center">
                  <svg className="w-36 h-36 -rotate-90" viewBox="0 0 120 120">
                    {(() => {
                      const r = 46;
                      const circ = 2 * Math.PI * r;
                      let acc = 0;
                      return spendSegments.map((seg) => {
                        const dash = (seg.pct / 100) * circ;
                        const offset = -acc;
                        acc += dash;
                        return (
                          <motion.circle
                            key={seg.label}
                            cx="60"
                            cy="60"
                            r={r}
                            fill="none"
                            stroke={seg.color}
                            strokeWidth="14"
                            strokeDasharray={`${dash} ${circ - dash}`}
                            strokeDashoffset={offset}
                            initial={{ opacity: 0 }}
                            whileInView={{ opacity: 1 }}
                            viewport={{ once: true }}
                            transition={{ duration: 0.6 }}
                          />
                        );
                      });
                    })()}
                  </svg>
                  <div className="absolute text-center">
                    <div className="text-base font-extrabold text-[#043959]">
                      100%
                    </div>
                    <div className="text-[10px] font-semibold text-slate-500">
                      MeitY SKUs
                    </div>
                  </div>
                </div>

                <div className="space-y-2.5 w-full">
                  {spendSegments.map((seg) => (
                    <div
                      key={seg.label}
                      className="flex items-center justify-between gap-2 text-xs bg-white rounded-lg px-3 py-2 border border-slate-200"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: seg.color }}
                        />
                        <span className="font-medium text-slate-700 truncate">
                          {seg.label}
                        </span>
                      </div>
                      <span className="font-mono font-bold text-[#043959]">
                        {seg.pct}%
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Animated Two-Leg Conduit SVG Graphic */}
          <div className="rounded-2xl border border-slate-200 bg-gradient-to-r from-[#043959] to-[#064E6B] text-white p-5 sm:p-6 shadow-sm">
            <div className="text-xs font-bold uppercase tracking-wider text-[#00B388] mb-4">
              {t("landing.analyticsConduitTitle")}
            </div>
            <div className="grid md:grid-cols-5 gap-4 items-center text-xs">
              <div className="rounded-xl bg-amber-500/15 border border-amber-400/35 p-3.5 text-center">
                <div className="font-bold text-amber-200">Dept Treasury</div>
                <div className="text-[11px] text-amber-100/80 mt-0.5">
                  Challan / Voucher
                </div>
              </div>

              <div className="hidden md:flex items-center justify-center">
                <svg className="w-full h-6" viewBox="0 0 120 24">
                  <line x1="4" y1="12" x2="116" y2="12" stroke="#F59E0B" strokeWidth="2" strokeDasharray="5 4" />
                  <motion.circle
                    cx="12"
                    cy="12"
                    r="4"
                    fill="#FCD34D"
                    animate={{ cx: [12, 108] }}
                    transition={{ duration: 1.8, repeat: Infinity, ease: "linear" }}
                  />
                </svg>
              </div>

              <div className="rounded-xl bg-sky-500/15 border border-sky-400/35 p-3.5 text-center">
                <div className="font-bold text-sky-200">MahaIT Hub & TDS</div>
                <div className="text-[11px] text-sky-100/80 mt-0.5">
                  18% GST · -2% IT · -2% GST
                </div>
              </div>

              <div className="hidden md:flex items-center justify-center">
                <svg className="w-full h-6" viewBox="0 0 120 24">
                  <line x1="4" y1="12" x2="116" y2="12" stroke="#00B388" strokeWidth="2" strokeDasharray="5 4" />
                  <motion.circle
                    cx="12"
                    cy="12"
                    r="4"
                    fill="#00B388"
                    animate={{ cx: [12, 108] }}
                    transition={{ duration: 1.8, repeat: Infinity, ease: "linear", delay: 0.6 }}
                  />
                </svg>
              </div>

              <div className="rounded-xl bg-[#00B388]/20 border border-[#00B388]/45 p-3.5 text-center">
                <div className="font-bold text-emerald-200">Empanelled CSP</div>
                <div className="text-[11px] text-emerald-100/80 mt-0.5">
                  Net Bank UTR + AuditLog
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 4C (bg-[#F3F6FA]): State Cloud Initiatives & Empanelled Ecosystem Carousel */}
      <section className="py-16 sm:py-20 bg-[#F3F6FA] border-t border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4 mb-10">
            <div className="max-w-2xl">
              <div className="text-xs font-bold uppercase tracking-wider text-[#00B388] mb-2">
                {t("common.govtOfMaharashtra")} · MahaIT
              </div>
              <h2 className="text-2xl sm:text-4xl font-extrabold text-[#043959]">
                {t("landing.ecosystemTitle")}
              </h2>
              <p className="mt-2 text-sm sm:text-base text-slate-600">
                {t("landing.ecosystemSubtitle")}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setEcoStart(
                    (prev) =>
                      (prev - 1 + ecosystemItems.length) % ecosystemItems.length
                  )
                }
                aria-label="Previous ecosystem card"
                className="w-9 h-9 rounded-full border border-slate-200 bg-[#F3F6FA] hover:bg-[#043959] hover:text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() =>
                  setEcoStart((prev) => (prev + 1) % ecosystemItems.length)
                }
                aria-label="Next ecosystem card"
                className="w-9 h-9 rounded-full border border-slate-200 bg-[#F3F6FA] hover:bg-[#043959] hover:text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {orderedEcosystem.map((item) => {
              const Icon = item.icon;
              return (
                <motion.div
                  key={item.title}
                  layout
                  whileHover={{ y: -3 }}
                  className="rounded-2xl border border-slate-200 bg-[#F3F6FA]/70 hover:bg-white overflow-hidden flex flex-col justify-between shadow-xs transition-colors"
                >
                  <div>
                    <div className="relative h-32 w-full overflow-hidden border-b border-slate-200">
                      <img
                        src={item.image}
                        alt={item.title}
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#043959]/70 via-transparent to-transparent" />
                      <span className="absolute bottom-2.5 left-3 text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-white/95 text-[#043959] shadow-xs">
                        {item.tag}
                      </span>
                    </div>
                    <div className="p-5 space-y-2.5">
                      <div className="flex items-center gap-2.5">
                        <div
                          className={`w-8 h-8 rounded-lg ${item.accent} flex items-center justify-center text-white shadow-xs shrink-0`}
                        >
                          <Icon className="w-4 h-4" />
                        </div>
                        <h3 className="text-sm font-bold text-[#043959]">
                          {item.title}
                        </h3>
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        {item.desc}
                      </p>
                    </div>
                  </div>
                  <div className="mx-5 mb-4 pt-3 border-t border-slate-200 text-xs font-bold text-[#00B388]">
                    {item.metric}
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Section 5 (bg-[#F3F6FA]): 7 RBAC Roles & Permissions Grid */}
      <section id="roles" className="py-16 sm:py-20 bg-[#F3F6FA] border-t border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <FadeInSection className="max-w-3xl mb-12">
            <div className="inline-flex items-center gap-2 text-[#00B388] text-xs font-bold uppercase tracking-wider mb-2">
              <Users className="w-4 h-4" />
              RBAC
            </div>
            <h2 className="text-2xl sm:text-4xl font-extrabold text-[#043959]">
              {t("landing.rolesTitle")}
            </h2>
            <p className="mt-3 text-slate-600 text-base sm:text-lg">
              {t("landing.rolesSubtitle")}
            </p>
          </FadeInSection>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {RBAC_ROLES.map((item, idx) => (
              <FadeInSection key={item.role} delay={idx * 0.05}>
                <motion.div
                  whileHover={{ y: -3 }}
                  className={`rounded-2xl border p-5 h-full flex flex-col justify-between shadow-xs ${item.color}`}
                >
                  <div className="space-y-2.5">
                    <RoleBadge role={item.role} light />
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {item.scope}
                    </p>
                  </div>
                  <div className="mt-4 pt-3 border-t border-slate-200/80 text-[11px] font-mono text-slate-500">
                    {item.role}
                  </div>
                </motion.div>
              </FadeInSection>
            ))}
          </div>
        </div>
      </section>

      {/* Section 6 (bg-[#00B388] text-white): Vibrant Teal CTA Banner */}
      <section className="py-16 bg-[#00B388] text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col lg:flex-row items-center justify-between gap-6">
          <div className="space-y-2 text-center lg:text-left">
            <h2 className="text-2xl sm:text-3xl font-extrabold">
              {t("landing.ctaBannerTitle")}
            </h2>
            <p className="text-sm sm:text-base text-emerald-50 max-w-2xl">
              {t("landing.ctaBannerSubtitle")}
            </p>
          </div>
          <motion.div whileHover={{ y: -2 }} whileTap={{ scale: 0.97 }}>
            <Link
              href="/login"
              className="inline-flex items-center gap-2 px-7 py-3.5 rounded-full bg-[#043959] hover:bg-[#064E6B] text-white font-bold text-sm sm:text-base shadow-xl transition-all shrink-0"
            >
              {t("landing.ctaBannerBtn")}
              <ArrowRight className="w-4 h-4" />
            </Link>
          </motion.div>
        </div>
      </section>

      <PortalFooter />
    </div>
  );
}
