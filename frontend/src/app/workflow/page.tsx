"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  Building2,
  FileCheck2,
  Landmark,
  Layers,
} from "lucide-react";
import { LandingNavbar } from "@/components/layout/LandingNavbar";
import { PortalFooter } from "@/components/layout/PortalFooter";

export default function WorkflowPage() {
  const t = useTranslations();
  const [selectedStage, setSelectedStage] = useState(0);

  const stages = [
    {
      icon: Building2,
      title: t("landing.stage1Title"),
      desc: t("landing.stage1Desc"),
      actors: "DEPT_NODAL_OFFICER, CSP_PROVIDER, MAHAIT_ADMIN",
      details: [
        "Departments register DDO/TAN/GSTIN details and create project budgets.",
        "MeitY-empaneled CSPs upload empanelment certificates & KYC via Cloudinary.",
        "CSPs upload CSV/JSON SKU rate cards; MahaIT Admin verifies and approves SKUs.",
      ],
    },
    {
      icon: Layers,
      title: t("landing.stage2Title"),
      desc: t("landing.stage2Desc"),
      actors: "DEPT_NODAL_OFFICER, DEPT_APPROVING_AUTH, MAHAIT_REVIEWER",
      details: [
        "Nodal Officer builds BoQ requisitions from approved CSP rate cards with live budget checks.",
        "Department Approving Authority grants administrative & budgetary approval.",
        "MahaIT Technical Reviewer scrutinizes BoQ quantities and SKU pricing.",
      ],
    },
    {
      icon: FileCheck2,
      title: t("landing.stage3Title"),
      desc: t("landing.stage3Desc"),
      actors: "MAHAIT_FINANCE, MAHAIT_ADMIN",
      details: [
        "MahaIT Finance sanctions funds in an ACID Prisma transaction.",
        "Project utilizedBudget increments atomically; Work Order (WO-MH-...) is issued.",
        "Tamper-evident PDF Work Order is generated on-demand via pdf-lib.",
      ],
    },
    {
      icon: Landmark,
      title: t("landing.stage4Title"),
      desc: t("landing.stage4Desc"),
      actors: "CSP_PROVIDER, DEPT_APPROVING_AUTH, MAHAIT_FINANCE, AUDITOR",
      details: [
        "CSP submits invoice against an active Work Order; 18% GST, 2% IT TDS, and 2% GST TDS auto-compute.",
        "Leg 1: Department records treasury/challan UTR remittance to MahaIT.",
        "Leg 2: MahaIT Finance records net payable bank UTR disbursement to the CSP.",
      ],
    },
  ];

  const active = stages[selectedStage];
  const ActiveIcon = active.icon;

  return (
    <div className="min-h-screen flex flex-col bg-[#F3F6FA] text-[#043959] overflow-x-hidden">
      <LandingNavbar />

      <section className="bg-gradient-to-br from-[#043959] to-[#064E6B] text-white py-16 sm:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-4">
          <div className="text-xs font-bold uppercase tracking-wider text-[#00B388]">
            {t("landing.navWorkflow")}
          </div>
          <h1 className="text-3xl sm:text-5xl font-extrabold max-w-3xl leading-tight">
            {t("landing.lifecycleTitle")}
          </h1>
          <p className="text-sm sm:text-lg text-slate-200 max-w-2xl leading-relaxed">
            {t("landing.lifecycleSubtitle")}
          </p>
        </div>
      </section>

      <section className="py-16 sm:py-20 flex-1">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid lg:grid-cols-12 gap-8 items-start">
          {/* Interactive Stage Selector */}
          <div className="lg:col-span-5 space-y-3">
            {stages.map((st, idx) => {
              const Icon = st.icon;
              const isSelected = idx === selectedStage;
              return (
                <button
                  key={st.title}
                  type="button"
                  onClick={() => setSelectedStage(idx)}
                  className={`w-full text-left p-4 rounded-2xl border transition-all flex items-center gap-3.5 cursor-pointer ${
                    isSelected
                      ? "bg-[#043959] text-white border-[#043959] shadow-md"
                      : "bg-white text-[#043959] border-slate-200 hover:border-[#00B388]"
                  }`}
                >
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      isSelected ? "bg-[#00B388] text-white" : "bg-[#F3F6FA] text-[#043959]"
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold truncate">{st.title}</div>
                    <div
                      className={`text-xs truncate ${
                        isSelected ? "text-slate-300" : "text-slate-500"
                      }`}
                    >
                      {st.actors}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Stage Detail Panel */}
          <div className="lg:col-span-7">
            <AnimatePresence mode="wait">
              <motion.div
                key={selectedStage}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                className="rounded-2xl bg-white border border-slate-200 p-6 sm:p-8 shadow-sm space-y-5"
              >
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-xl bg-[#00B388] text-white flex items-center justify-center">
                    <ActiveIcon className="w-6 h-6" />
                  </div>
                  <div>
                    <h2 className="text-xl font-bold text-[#043959]">
                      {active.title}
                    </h2>
                    <p className="text-xs font-mono text-[#00B388] font-semibold">
                      {active.actors}
                    </p>
                  </div>
                </div>

                <p className="text-sm text-slate-600 leading-relaxed">
                  {active.desc}
                </p>

                <ul className="space-y-2.5 pt-2 border-t border-slate-100 text-sm text-slate-700">
                  {active.details.map((d) => (
                    <li key={d} className="flex items-start gap-2.5">
                      <span className="w-2 h-2 rounded-full bg-[#00B388] mt-2 shrink-0" />
                      <span>{d}</span>
                    </li>
                  ))}
                </ul>

                <div className="pt-3">
                  <Link
                    href="/login"
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#00B388] hover:bg-[#009973] text-white text-xs sm:text-sm font-bold transition-colors"
                  >
                    {t("landing.ctaLogin")}
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </section>

      <PortalFooter />
    </div>
  );
}
