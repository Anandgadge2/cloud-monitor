"use client";

import React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Cloud,
  Landmark,
  ShieldCheck,
} from "lucide-react";
import { LandingNavbar } from "@/components/layout/LandingNavbar";
import { PortalFooter } from "@/components/layout/PortalFooter";
import { FadeInSection } from "@/components/motion/MotionPrimitives";

export default function AboutPage() {
  const t = useTranslations();

  const highlights = [
    {
      icon: Landmark,
      title: "MahaIT Nodal Governance",
      desc: "Maharashtra Information Technology Corporation (MahaIT) serves as the state's centralized procurement, technical scrutiny, and billing governance agency for sovereign cloud infrastructure.",
      accent: "bg-[#043959]",
    },
    {
      icon: Cloud,
      title: "MeitY Empanelled CSP Ecosystem",
      desc: "Every Cloud Service Provider (CSP) is onboarded with verified MeitY empanelment certificates, PAN/GSTIN KYC, and MahaIT-approved SKU rate cards before receiving Work Orders.",
      accent: "bg-[#00B388]",
    },
    {
      icon: Building2,
      title: "Department Budget Controls",
      desc: "Departments register with DDO/Budget codes and sanctioned project budgets. Requisitions validate remaining project budget in real time using exact Decimal(14,2) math.",
      accent: "bg-amber-500",
    },
    {
      icon: ShieldCheck,
      title: "Phase 1 MVP Scope",
      desc: "End-to-end coverage from onboarding and BoQ requisitioning through pdf-lib Work Order generation, Two-Leg Payment Traceability, and immutable AuditLog reporting.",
      accent: "bg-indigo-600",
    },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#F3F6FA] text-[#043959] overflow-x-hidden">
      <LandingNavbar />

      {/* Header Band */}
      <section className="bg-gradient-to-br from-[#043959] to-[#064E6B] text-white py-16 sm:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-4">
          <div className="text-xs font-bold uppercase tracking-wider text-[#00B388]">
            {t("common.govtOfMaharashtra")} · {t("common.mahaitFull")}
          </div>
          <h1 className="text-3xl sm:text-5xl font-extrabold max-w-3xl leading-tight">
            {t("landing.aboutTitle")}
          </h1>
          <p className="text-sm sm:text-lg text-slate-200 max-w-2xl leading-relaxed">
            {t("landing.aboutSubtitle")}
          </p>
        </div>
      </section>

      {/* Content Band */}
      <section className="py-16 sm:py-20 flex-1">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          <div className="grid md:grid-cols-2 gap-6">
            {highlights.map((item, idx) => {
              const Icon = item.icon;
              return (
                <FadeInSection key={item.title} delay={idx * 0.06}>
                  <motion.div
                    whileHover={{ y: -3 }}
                    className="h-full rounded-2xl bg-white border border-slate-200 p-6 shadow-xs space-y-3"
                  >
                    <div
                      className={`w-11 h-11 rounded-xl ${item.accent} text-white flex items-center justify-center shadow-sm`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <h2 className="text-lg font-bold text-[#043959]">
                      {item.title}
                    </h2>
                    <p className="text-sm text-slate-600 leading-relaxed">
                      {item.desc}
                    </p>
                  </motion.div>
                </FadeInSection>
              );
            })}
          </div>

          {/* Policy Commitments */}
          <div className="rounded-2xl bg-white border border-slate-200 p-6 sm:p-8 shadow-xs space-y-4">
            <h2 className="text-xl font-bold text-[#043959]">
              Maharashtra State Cloud Policy Alignment
            </h2>
            <div className="grid sm:grid-cols-2 gap-3 text-sm text-slate-700">
              {[
                "Data residency strictly within India MeitY-empaneled data centers",
                "Zero floating-point currency math — Decimal(14,2) via decimal.js",
                "Automated statutory 2% IT TDS + 2% GST TDS calculation",
                "100% immutable AuditLog for CAG & statutory inspection",
              ].map((pt) => (
                <div key={pt} className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#00B388] shrink-0 mt-0.5" />
                  <span>{pt}</span>
                </div>
              ))}
            </div>
            <div className="pt-2">
              <Link
                href="/workflow"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#00B388] hover:bg-[#009973] text-white text-xs sm:text-sm font-bold transition-colors"
              >
                {t("landing.ctaExplore")}
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      <PortalFooter />
    </div>
  );
}
