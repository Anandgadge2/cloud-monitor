"use client";

import React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Building2,
  Calculator,
  CheckCircle2,
  FileCheck2,
  Globe,
  Landmark,
  Layers,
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

  return (
    <div className="min-h-screen flex flex-col bg-[#F3F6FA] text-[#043959]">
      <LandingNavbar />

      {/* Hero: Deep Marine #043959 -> #064E6B + Three.js Sovereign Cloud Network */}
      <section className="relative min-h-[620px] lg:min-h-[680px] flex items-center overflow-hidden bg-gradient-to-br from-[#043959] via-[#054566] to-[#064E6B] text-white">
        <div className="absolute inset-0 z-0">
          <CloudNetworkCanvas intensity="hero" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#043959]/92 via-[#043959]/68 to-transparent pointer-events-none" />
        </div>

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 w-full grid lg:grid-cols-12 gap-10 items-center">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55 }}
            className="lg:col-span-7 space-y-6"
          >
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#00B388]/15 border border-[#00B388]/40 text-emerald-200 text-xs font-semibold">
              <Sparkles className="w-3.5 h-3.5 text-[#00B388]" />
              {t("landing.badge")}
            </div>

            <h1 className="text-3xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-white leading-[1.12]">
              {t("landing.heroTitle")}
            </h1>

            <p className="text-base sm:text-lg text-slate-200 max-w-2xl leading-relaxed">
              {t("landing.heroSubtitle")}
            </p>

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <motion.div whileHover={{ y: -2 }} whileTap={{ scale: 0.97 }}>
                <Link
                  href="/login"
                  className="inline-flex items-center gap-2 px-7 py-3.5 rounded-full bg-[#00B388] hover:bg-[#009973] text-white font-semibold text-sm sm:text-base shadow-xl shadow-[#00B388]/30 transition-all"
                >
                  {t("landing.ctaLogin")}
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </motion.div>
              <motion.div whileHover={{ y: -2 }} whileTap={{ scale: 0.97 }}>
                <a
                  href="#lifecycle"
                  className="inline-flex items-center gap-2 px-7 py-3.5 rounded-full border border-white/25 bg-white/10 hover:bg-white/20 text-white font-semibold text-sm sm:text-base transition-all backdrop-blur-xs"
                >
                  {t("landing.ctaExplore")}
                </a>
              </motion.div>
            </div>
          </motion.div>

          {/* 3D Network Legend Card */}
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.55, delay: 0.15 }}
            whileHover={{ y: -3 }}
            className="lg:col-span-5 lg:justify-self-end w-full max-w-sm"
          >
            <div className="rounded-2xl border border-white/15 bg-[#043959]/80 backdrop-blur-md p-5 space-y-4 shadow-2xl">
              <div className="text-xs uppercase tracking-wider text-[#38BDF8] font-bold">
                {t("landing.networkLegendTitle")}
              </div>
              <div className="space-y-3 text-sm">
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
      <section className="py-14 bg-[#F3F6FA]">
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
      <section id="lifecycle" className="py-20 bg-white border-y border-slate-200">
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
      <section id="pillars" className="py-20 bg-[#043959] text-white">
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
      <section id="about" className="py-20 bg-[#F3F6FA]">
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

      {/* Section 5 (bg-white): 7 RBAC Roles & Permissions Grid */}
      <section id="roles" className="py-20 bg-white border-t border-slate-200">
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
