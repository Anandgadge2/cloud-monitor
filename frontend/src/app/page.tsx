"use client";

import React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  FileCheck2,
  Landmark,
  Layers,
  Lock,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { CloudNetworkCanvas } from "@/components/three/CloudNetworkCanvas";
import { LanguageSwitcher } from "@/components/ui/LanguageSwitcher";
import { FadeInSection } from "@/components/ui/MotionPrimitives";
import type { Role } from "@/types/portal";

const RBAC_ROLES: Array<{ role: Role; color: string; scope: string }> = [
  {
    role: "DEPT_NODAL_OFFICER",
    color: "border-amber-200 bg-amber-50/70",
    scope: "Dept & Project Onboarding, BoQ Requisition Draft & Submission",
  },
  {
    role: "DEPT_APPROVING_AUTH",
    color: "border-orange-200 bg-orange-50/70",
    scope: "Administrative & Budget Approval, Leg 1 Dept Remittance",
  },
  {
    role: "CSP_PROVIDER",
    color: "border-emerald-200 bg-emerald-50/70",
    scope: "MeitY KYC, SKU Rate Cards, Monthly/Milestone Invoices",
  },
  {
    role: "MAHAIT_REVIEWER",
    color: "border-sky-200 bg-sky-50/70",
    scope: "Technical Scrutiny against Approved Rate Cards & BoQ Validation",
  },
  {
    role: "MAHAIT_FINANCE",
    color: "border-indigo-200 bg-indigo-50/70",
    scope: "Financial Sanction, PDF Work Orders, Leg 1 Receipt & Leg 2 TDS Disbursement",
  },
  {
    role: "MAHAIT_ADMIN",
    color: "border-purple-200 bg-purple-50/70",
    scope: "Dept/CSP Verification Queue, Rate Card SKU Approval, Platform Governance",
  },
  {
    role: "AUDITOR",
    color: "border-slate-200 bg-slate-100/80",
    scope: "Read-Only Aging Reports, Two-Leg Ledger & Immutable AuditLog Exports",
  },
];

export default function LandingPage() {
  const t = useTranslations();

  const stages = [
    {
      icon: Building2,
      title: t("landing.stage1Title"),
      desc: t("landing.stage1Desc"),
      accent: "from-amber-500 to-orange-600",
    },
    {
      icon: Layers,
      title: t("landing.stage2Title"),
      desc: t("landing.stage2Desc"),
      accent: "from-blue-600 to-sky-600",
    },
    {
      icon: FileCheck2,
      title: t("landing.stage3Title"),
      desc: t("landing.stage3Desc"),
      accent: "from-indigo-600 to-violet-600",
    },
    {
      icon: Landmark,
      title: t("landing.stage4Title"),
      desc: t("landing.stage4Desc"),
      accent: "from-emerald-600 to-teal-600",
    },
  ];

  const stats = [
    { label: t("landing.stat1Label"), value: t("landing.stat1Value") },
    { label: t("landing.stat2Label"), value: t("landing.stat2Value") },
    { label: t("landing.stat3Label"), value: t("landing.stat3Value") },
    { label: t("landing.stat4Label"), value: t("landing.stat4Value") },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* GIGW Tricolor Top Strip */}
      <div className="h-1.5 w-full bg-gradient-to-r from-[#FF9933] via-white to-[#138808]" />

      {/* Government Utility Bar */}
      <div className="border-b border-slate-200 bg-white text-xs text-slate-600">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-9 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="font-bold text-[#0a2540]">
              {t("common.govtOfMaharashtra")}
            </span>
            <span className="hidden sm:inline text-slate-300">|</span>
            <span className="hidden sm:inline text-slate-500">
              {t("common.mahaitFull")}
            </span>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden md:inline-flex items-center gap-1 text-emerald-700 font-semibold">
              <ShieldCheck className="w-3.5 h-3.5" />
              {t("common.certInAligned")}
            </span>
          </div>
        </div>
      </div>

      {/* Main Header */}
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/90 backdrop-blur-md shadow-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-700 to-indigo-700 flex items-center justify-center shadow-md shadow-blue-700/20">
              <Landmark className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="text-sm sm:text-base font-bold tracking-tight text-slate-900">
                {t("common.portalShort")}
              </div>
              <div className="text-[11px] text-slate-500 hidden sm:block">
                {t("common.portalName")}
              </div>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a href="#lifecycle" className="hover:text-blue-700 transition-colors">
              {t("nav.architecture")}
            </a>
            <a href="#roles" className="hover:text-blue-700 transition-colors">
              {t("nav.rolesMatrix")}
            </a>
          </nav>

          <div className="flex items-center gap-3">
            <LanguageSwitcher variant="light" />
            <motion.div whileHover={{ y: -1 }} whileTap={{ scale: 0.98 }}>
              <Link
                href="/login"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-600 text-white text-sm font-semibold transition-all shadow-sm shadow-blue-700/20"
              >
                <Lock className="w-3.5 h-3.5" />
                {t("common.login")}
              </Link>
            </motion.div>
          </div>
        </div>
      </header>

      {/* Hero with Interactive Three.js 3D Sovereign Cloud Network */}
      <section className="relative min-h-[640px] lg:min-h-[680px] flex items-center overflow-hidden border-b border-slate-200 bg-gradient-to-br from-slate-50 via-sky-50/70 to-indigo-50/60">
        <div className="absolute inset-0 z-0">
          <CloudNetworkCanvas intensity="hero" />
          <div className="absolute inset-0 bg-gradient-to-r from-white/90 via-white/70 to-white/30 pointer-events-none" />
        </div>

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 w-full grid lg:grid-cols-12 gap-10 items-center">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55 }}
            className="lg:col-span-7 space-y-6"
          >
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-blue-50 border border-blue-200 text-blue-800 text-xs font-semibold shadow-xs">
              <Sparkles className="w-3.5 h-3.5 text-blue-600" />
              {t("landing.badge")}
            </div>

            <h1 className="text-3xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-slate-900 leading-[1.12]">
              {t("landing.heroTitle")}
            </h1>

            <p className="text-base sm:text-lg text-slate-600 max-w-2xl leading-relaxed">
              {t("landing.heroSubtitle")}
            </p>

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <motion.div whileHover={{ y: -2 }} whileTap={{ scale: 0.98 }}>
                <Link
                  href="/login"
                  className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-gradient-to-r from-blue-700 to-indigo-700 hover:from-blue-600 hover:to-indigo-600 text-white font-semibold text-sm sm:text-base shadow-lg shadow-blue-700/20 transition-all"
                >
                  {t("landing.ctaLogin")}
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </motion.div>
              <motion.div whileHover={{ y: -2 }} whileTap={{ scale: 0.98 }}>
                <a
                  href="#lifecycle"
                  className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl border border-slate-300 bg-white/90 hover:bg-white text-slate-800 font-semibold text-sm sm:text-base transition-all shadow-xs"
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
            <div className="rounded-2xl border border-slate-200 bg-white/90 backdrop-blur-md p-5 space-y-4 shadow-xl shadow-slate-200/60">
              <div className="text-xs uppercase tracking-wider text-slate-500 font-bold">
                {t("landing.networkLegendTitle")}
              </div>
              <div className="space-y-3 text-sm">
                <div className="flex items-center justify-between p-2.5 rounded-xl bg-amber-50 border border-amber-200">
                  <div className="flex items-center gap-2.5">
                    <span className="w-3 h-3 rounded-full bg-amber-500 shadow-[0_0_8px_rgba(217,119,6,0.6)]" />
                    <span className="font-semibold text-amber-900">
                      {t("landing.networkLegendDept")}
                    </span>
                  </div>
                  <span className="text-xs text-amber-700 font-mono font-semibold">Leg 1</span>
                </div>
                <div className="flex items-center justify-between p-2.5 rounded-xl bg-blue-50 border border-blue-200">
                  <div className="flex items-center gap-2.5">
                    <span className="w-3 h-3 rounded-full bg-blue-600 shadow-[0_0_8px_rgba(29,78,216,0.6)]" />
                    <span className="font-semibold text-blue-900">
                      {t("landing.networkLegendHub")}
                    </span>
                  </div>
                  <span className="text-xs text-blue-700 font-mono font-semibold">Core</span>
                </div>
                <div className="flex items-center justify-between p-2.5 rounded-xl bg-emerald-50 border border-emerald-200">
                  <div className="flex items-center gap-2.5">
                    <span className="w-3 h-3 rounded-full bg-emerald-600 shadow-[0_0_8px_rgba(5,150,105,0.6)]" />
                    <span className="font-semibold text-emerald-900">
                      {t("landing.networkLegendCsp")}
                    </span>
                  </div>
                  <span className="text-xs text-emerald-700 font-mono font-semibold">Leg 2</span>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Governance Pillars Strip */}
      <section className="border-b border-slate-200 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
            {stats.map((s, idx) => (
              <FadeInSection key={s.label} delay={idx * 0.06}>
                <motion.div
                  whileHover={{ y: -3 }}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-5 shadow-xs"
                >
                  <div className="text-xs text-slate-500 font-semibold">
                    {s.label}
                  </div>
                  <div className="mt-1.5 text-xl sm:text-2xl font-bold text-slate-900">
                    {s.value}
                  </div>
                </motion.div>
              </FadeInSection>
            ))}
          </div>
        </div>
      </section>

      {/* 4-Stage Lifecycle Section */}
      <section id="lifecycle" className="py-20 bg-slate-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <FadeInSection className="max-w-3xl mb-12">
            <h2 className="text-2xl sm:text-4xl font-bold text-slate-900">
              {t("landing.lifecycleTitle")}
            </h2>
            <p className="mt-3 text-slate-600 text-base sm:text-lg">
              {t("landing.lifecycleSubtitle")}
            </p>
          </FadeInSection>

          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            {stages.map((stage, idx) => {
              const Icon = stage.icon;
              return (
                <FadeInSection key={stage.title} delay={idx * 0.08}>
                  <motion.div
                    whileHover={{ y: -4 }}
                    className="h-full rounded-2xl border border-slate-200 bg-white p-6 hover:border-blue-300 hover:shadow-md transition-all flex flex-col shadow-xs"
                  >
                    <div
                      className={`w-11 h-11 rounded-xl bg-gradient-to-br ${stage.accent} flex items-center justify-center text-white mb-5 shadow-md`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <h3 className="text-lg font-bold text-slate-900 mb-2">
                      {stage.title}
                    </h3>
                    <p className="text-sm text-slate-600 leading-relaxed flex-1">
                      {stage.desc}
                    </p>
                  </motion.div>
                </FadeInSection>
              );
            })}
          </div>
        </div>
      </section>

      {/* 7-Persona RBAC Matrix Section */}
      <section id="roles" className="py-20 bg-white border-t border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <FadeInSection className="max-w-3xl mb-12">
            <div className="inline-flex items-center gap-2 text-blue-700 text-xs font-bold uppercase tracking-wider mb-2">
              <Users className="w-4 h-4" />
              RBAC
            </div>
            <h2 className="text-2xl sm:text-4xl font-bold text-slate-900">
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
                  className={`rounded-xl border p-5 h-full flex flex-col justify-between shadow-xs ${item.color}`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="text-sm font-bold text-slate-900">
                        {t(`roles.${item.role}`)}
                      </span>
                      <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" />
                    </div>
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

      {/* Footer */}
      <footer className="mt-auto border-t border-slate-200 bg-slate-100 py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-600">
          <span>{t("landing.footerCopy")}</span>
          <Link
            href="/login"
            className="text-blue-700 hover:text-blue-800 font-semibold"
          >
            {t("landing.ctaLogin")} →
          </Link>
        </div>
      </footer>
    </div>
  );
}
