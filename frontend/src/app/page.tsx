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
    color: "border-amber-500/40 bg-amber-500/5",
    scope: "Dept & Project Onboarding, BoQ Requisition Draft & Submission",
  },
  {
    role: "DEPT_APPROVING_AUTH",
    color: "border-orange-500/40 bg-orange-500/5",
    scope: "Administrative & Budget Approval, Leg 1 Dept Remittance",
  },
  {
    role: "CSP_PROVIDER",
    color: "border-emerald-500/40 bg-emerald-500/5",
    scope: "MeitY KYC, SKU Rate Cards, Monthly/Milestone Invoices",
  },
  {
    role: "MAHAIT_REVIEWER",
    color: "border-sky-500/40 bg-sky-500/5",
    scope: "Technical Scrutiny against Approved Rate Cards & BoQ Validation",
  },
  {
    role: "MAHAIT_FINANCE",
    color: "border-indigo-500/40 bg-indigo-500/5",
    scope: "Financial Sanction, PDF Work Orders, Leg 1 Receipt & Leg 2 TDS Disbursement",
  },
  {
    role: "MAHAIT_ADMIN",
    color: "border-purple-500/40 bg-purple-500/5",
    scope: "Dept/CSP Verification Queue, Rate Card SKU Approval, Platform Governance",
  },
  {
    role: "AUDITOR",
    color: "border-slate-400/40 bg-slate-500/5",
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
      accent: "from-sky-500 to-blue-600",
    },
    {
      icon: FileCheck2,
      title: t("landing.stage3Title"),
      desc: t("landing.stage3Desc"),
      accent: "from-indigo-500 to-violet-600",
    },
    {
      icon: Landmark,
      title: t("landing.stage4Title"),
      desc: t("landing.stage4Desc"),
      accent: "from-emerald-500 to-teal-600",
    },
  ];

  const stats = [
    { label: t("landing.stat1Label"), value: t("landing.stat1Value") },
    { label: t("landing.stat2Label"), value: t("landing.stat2Value") },
    { label: t("landing.stat3Label"), value: t("landing.stat3Value") },
    { label: t("landing.stat4Label"), value: t("landing.stat4Value") },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-slate-950 text-slate-100">
      {/* GIGW Tricolor Top Strip */}
      <div className="h-1.5 w-full bg-gradient-to-r from-[#FF9933] via-white to-[#138808]" />

      {/* Government Utility Bar */}
      <div className="border-b border-slate-800/80 bg-slate-950/90 text-xs text-slate-300">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-9 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="font-semibold text-amber-400">
              {t("common.govtOfMaharashtra")}
            </span>
            <span className="hidden sm:inline text-slate-600">|</span>
            <span className="hidden sm:inline text-slate-400">
              {t("common.mahaitFull")}
            </span>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden md:inline-flex items-center gap-1 text-emerald-400 font-medium">
              <ShieldCheck className="w-3.5 h-3.5" />
              {t("common.certInAligned")}
            </span>
          </div>
        </div>
      </div>

      {/* Main Header */}
      <header className="sticky top-0 z-40 border-b border-slate-800/70 bg-slate-950/80 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-sky-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-sky-500/20">
              <Landmark className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="text-sm sm:text-base font-bold tracking-tight text-white">
                {t("common.portalShort")}
              </div>
              <div className="text-[11px] text-slate-400 hidden sm:block">
                {t("common.portalName")}
              </div>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-300">
            <a href="#lifecycle" className="hover:text-white transition-colors">
              {t("nav.architecture")}
            </a>
            <a href="#roles" className="hover:text-white transition-colors">
              {t("nav.rolesMatrix")}
            </a>
          </nav>

          <div className="flex items-center gap-3">
            <LanguageSwitcher variant="dark" />
            <Link
              href="/login"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-sm font-semibold transition-all shadow-md shadow-sky-600/20"
            >
              <Lock className="w-3.5 h-3.5" />
              {t("common.login")}
            </Link>
          </div>
        </div>
      </header>

      {/* Hero with Interactive Three.js 3D Sovereign Cloud Network */}
      <section className="relative min-h-[640px] lg:min-h-[700px] flex items-center overflow-hidden border-b border-slate-800/70">
        <div className="absolute inset-0 z-0">
          <CloudNetworkCanvas intensity="hero" />
          <div className="absolute inset-0 bg-gradient-to-r from-slate-950/90 via-slate-950/65 to-slate-950/40 pointer-events-none" />
        </div>

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 w-full grid lg:grid-cols-12 gap-10 items-center">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55 }}
            className="lg:col-span-7 space-y-6"
          >
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-sky-500/10 border border-sky-400/30 text-sky-300 text-xs font-semibold">
              <Sparkles className="w-3.5 h-3.5" />
              {t("landing.badge")}
            </div>

            <h1 className="text-3xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-white leading-[1.12]">
              {t("landing.heroTitle")}
            </h1>

            <p className="text-base sm:text-lg text-slate-300 max-w-2xl leading-relaxed">
              {t("landing.heroSubtitle")}
            </p>

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <Link
                href="/login"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-600 hover:from-sky-400 hover:to-indigo-500 text-white font-semibold text-sm sm:text-base shadow-xl shadow-sky-600/25 transition-all"
              >
                {t("landing.ctaLogin")}
                <ArrowRight className="w-4 h-4" />
              </Link>
              <a
                href="#lifecycle"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl border border-slate-700 bg-slate-900/70 hover:bg-slate-800 text-slate-200 font-semibold text-sm sm:text-base transition-all"
              >
                {t("landing.ctaExplore")}
              </a>
            </div>
          </motion.div>

          {/* 3D Network Legend Card */}
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.55, delay: 0.15 }}
            className="lg:col-span-5 lg:justify-self-end w-full max-w-sm"
          >
            <div className="rounded-2xl border border-slate-700/70 bg-slate-900/75 backdrop-blur-md p-5 space-y-4 shadow-2xl">
              <div className="text-xs uppercase tracking-wider text-slate-400 font-semibold">
                {t("landing.networkLegendTitle")}
              </div>
              <div className="space-y-3 text-sm">
                <div className="flex items-center justify-between p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/25">
                  <div className="flex items-center gap-2.5">
                    <span className="w-3 h-3 rounded-full bg-amber-400 shadow-[0_0_10px_#fbbf24]" />
                    <span className="font-medium text-amber-200">
                      {t("landing.networkLegendDept")}
                    </span>
                  </div>
                  <span className="text-xs text-amber-300 font-mono">Leg 1</span>
                </div>
                <div className="flex items-center justify-between p-2.5 rounded-lg bg-sky-500/10 border border-sky-500/25">
                  <div className="flex items-center gap-2.5">
                    <span className="w-3 h-3 rounded-full bg-sky-400 shadow-[0_0_10px_#38bdf8]" />
                    <span className="font-medium text-sky-200">
                      {t("landing.networkLegendHub")}
                    </span>
                  </div>
                  <span className="text-xs text-sky-300 font-mono">Core</span>
                </div>
                <div className="flex items-center justify-between p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/25">
                  <div className="flex items-center gap-2.5">
                    <span className="w-3 h-3 rounded-full bg-emerald-400 shadow-[0_0_10px_#34d399]" />
                    <span className="font-medium text-emerald-200">
                      {t("landing.networkLegendCsp")}
                    </span>
                  </div>
                  <span className="text-xs text-emerald-300 font-mono">Leg 2</span>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Governance Pillars Strip */}
      <section className="border-b border-slate-800/70 bg-slate-900/40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
            {stats.map((s, idx) => (
              <FadeInSection key={s.label} delay={idx * 0.06}>
                <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
                  <div className="text-xs text-slate-400 font-medium">
                    {s.label}
                  </div>
                  <div className="mt-1.5 text-xl sm:text-2xl font-bold text-white">
                    {s.value}
                  </div>
                </div>
              </FadeInSection>
            ))}
          </div>
        </div>
      </section>

      {/* 4-Stage Lifecycle Section */}
      <section id="lifecycle" className="py-20 bg-slate-950">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <FadeInSection className="max-w-3xl mb-12">
            <h2 className="text-2xl sm:text-4xl font-bold text-white">
              {t("landing.lifecycleTitle")}
            </h2>
            <p className="mt-3 text-slate-400 text-base sm:text-lg">
              {t("landing.lifecycleSubtitle")}
            </p>
          </FadeInSection>

          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            {stages.map((stage, idx) => {
              const Icon = stage.icon;
              return (
                <FadeInSection key={stage.title} delay={idx * 0.08}>
                  <div className="h-full rounded-2xl border border-slate-800 bg-slate-900/60 p-6 hover:border-slate-700 transition-colors flex flex-col">
                    <div
                      className={`w-11 h-11 rounded-xl bg-gradient-to-br ${stage.accent} flex items-center justify-center text-white mb-5 shadow-lg`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <h3 className="text-lg font-bold text-white mb-2">
                      {stage.title}
                    </h3>
                    <p className="text-sm text-slate-400 leading-relaxed flex-1">
                      {stage.desc}
                    </p>
                  </div>
                </FadeInSection>
              );
            })}
          </div>
        </div>
      </section>

      {/* 7-Persona RBAC Matrix Section */}
      <section id="roles" className="py-20 bg-slate-900/30 border-t border-slate-800/70">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <FadeInSection className="max-w-3xl mb-12">
            <div className="inline-flex items-center gap-2 text-sky-400 text-xs font-semibold uppercase tracking-wider mb-2">
              <Users className="w-4 h-4" />
              RBAC
            </div>
            <h2 className="text-2xl sm:text-4xl font-bold text-white">
              {t("landing.rolesTitle")}
            </h2>
            <p className="mt-3 text-slate-400 text-base sm:text-lg">
              {t("landing.rolesSubtitle")}
            </p>
          </FadeInSection>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {RBAC_ROLES.map((item, idx) => (
              <FadeInSection key={item.role} delay={idx * 0.05}>
                <div
                  className={`rounded-xl border p-5 h-full flex flex-col justify-between ${item.color}`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="text-sm font-bold text-white">
                        {t(`roles.${item.role}`)}
                      </span>
                      <CheckCircle2 className="w-4 h-4 text-sky-400 shrink-0" />
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      {item.scope}
                    </p>
                  </div>
                  <div className="mt-4 pt-3 border-t border-slate-800/80 text-[11px] font-mono text-slate-400">
                    {item.role}
                  </div>
                </div>
              </FadeInSection>
            ))}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="mt-auto border-t border-slate-800 bg-slate-950 py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-400">
          <span>{t("landing.footerCopy")}</span>
          <Link
            href="/login"
            className="text-sky-400 hover:text-sky-300 font-medium"
          >
            {t("landing.ctaLogin")} →
          </Link>
        </div>
      </footer>
    </div>
  );
}
