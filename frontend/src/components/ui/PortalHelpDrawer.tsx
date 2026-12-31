"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  BookOpen,
  Compass,
  HelpCircle,
  RotateCcw,
  ShieldCheck,
  X,
} from "lucide-react";
import { useAppLocale } from "@/i18n/LocaleProvider";
import {
  GLOSSARY_ITEMS,
  PORTAL_JOURNEY,
  ROLE_GUIDANCE,
  resetAllHelpTips,
} from "@/lib/portalGuidance";
import { canVisit } from "@/lib/access";
import type { AuthUser } from "@/types/portal";

type HelpTab = "steps" | "terms" | "role";

export function PortalHelpDrawer({
  open,
  onClose,
  user,
}: {
  open: boolean;
  onClose: () => void;
  user: AuthUser;
}) {
  const { role } = user;
  const t = useTranslations();
  const { locale } = useAppLocale();
  const pathname = usePathname();
  const mr = locale === "mr";

  const [tab, setTab] = useState<HelpTab>("steps");
  const [resetDone, setResetDone] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const roleInfo = ROLE_GUIDANCE[role];

  const handleReset = () => {
    resetAllHelpTips();
    setResetDone(true);
    window.setTimeout(() => setResetDone(false), 2500);
  };

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-[2px]"
          />
          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-label={mr ? "पोर्टल मदत व मार्गदर्शन" : "Portal Help & Guide"}
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="fixed inset-y-0 right-0 z-50 w-full max-w-md bg-white border-l-2 border-[#140b07] shadow-2xl flex flex-col"
          >
            {/* Header */}
            <div className="px-5 py-4 border-b border-slate-200/80 flex items-start justify-between gap-3 bg-[#faf9f7]">
              <div className="space-y-0.5">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#b94700]">
                  <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
                  {mr ? "मदत व मार्गदर्शन" : "Quick Help"}
                </div>
                <h2 className="text-base font-bold text-[#190e09]">
                  {mr ? "पोर्टल कसे वापरावे?" : "How this portal works"}
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label={mr ? "मदत बंद करा" : "Close help"}
                className="p-2 rounded-lg text-slate-500 hover:text-[#190e09] hover:bg-slate-200/60 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Tabs */}
            <div className="px-5 pt-3 pb-2 border-b border-slate-200/70 flex gap-1.5">
              {[
                { key: "steps" as HelpTab, label: mr ? "६ टप्पे" : "6 Steps", icon: Compass },
                { key: "role" as HelpTab, label: mr ? "तुमची भूमिका" : "Your Role", icon: ShieldCheck },
                { key: "terms" as HelpTab, label: mr ? "सोपे अर्थ" : "Key Terms", icon: BookOpen },
              ].map((item) => {
                const Icon = item.icon;
                const active = tab === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setTab(item.key)}
                    className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                      active
                        ? "bg-[#b94700] text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200/70 hover:text-[#190e09]"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
              {tab === "steps" && (
                <>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {mr
                      ? "प्रत्येक क्लाउड मागणी या ६ सोप्या टप्प्यांमधून जाते. तुमच्या भूमिकेचे टप्पे हायलाइट केले आहेत."
                      : "Every cloud request follows these 6 steps from setup to final bank payout. Steps where your role acts are highlighted."}
                  </p>
                  <ol className="space-y-2.5">
                    {PORTAL_JOURNEY.filter(step => canVisit(user, step.href)).map((step) => {
                      const isHere = step.matchPrefixes.some((p) =>
                        pathname.startsWith(p),
                      );
                      const isMine = canVisit(user, step.href);
                      return (
                        <li key={step.num}>
                          <Link
                            href={step.href}
                            onClick={onClose}
                            className={`group flex items-start gap-3 rounded-xl border p-3 transition-colors ${
                              isHere
                                ? "bg-orange-50 border-[#b94700]/60"
                                : "bg-white border-slate-200/80 hover:border-orange-300 hover:bg-[#fffaf6]"
                            }`}
                          >
                            <span
                              className={`w-7 h-7 rounded-lg text-xs font-bold flex items-center justify-center shrink-0 tabular-nums ${
                                isHere || isMine
                                  ? "bg-[#b94700] text-white"
                                  : "bg-slate-100 text-slate-600"
                              }`}
                            >
                              {step.num}
                            </span>
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-sm font-semibold text-[#190e09] group-hover:text-[#b94700] transition-colors">
                                  {mr ? step.titleMr : step.titleEn}
                                </span>
                                {isHere && (
                                  <span className="text-[10px] font-bold uppercase tracking-wider bg-orange-200/70 text-[#7c2d12] px-1.5 py-0.5 rounded">
                                    {mr ? "तुम्ही इथे आहात" : "You are here"}
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-slate-600 leading-relaxed">
                                {mr ? step.shortMr : step.shortEn}
                              </p>
                            </div>
                            <ArrowRight className="w-4 h-4 text-slate-300 group-hover:text-[#b94700] shrink-0 mt-1 transition-colors" />
                          </Link>
                        </li>
                      );
                    })}
                  </ol>
                </>
              )}

              {tab === "role" && (
                <div className="space-y-4">
                  <div className="rounded-xl border border-orange-200/80 bg-[#fffaf6] p-4 space-y-1.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-[#b94700]">
                      {t("dashboard.roleBadge")}
                    </div>
                    <div className="text-sm font-bold text-[#190e09]">
                      {t(`roles.${role}`)}
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {mr ? roleInfo.summaryMr : roleInfo.summaryEn}
                    </p>
                  </div>

                  <div className="space-y-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      {mr ? "तुमची मुख्य कामे" : "Your key steps"}
                    </h3>
                    {roleInfo.steps.filter(step => canVisit(user, step.href)).map((step, i) => (
                      <Link
                        key={step.labelEn}
                        href={step.href}
                        onClick={onClose}
                        className="group flex items-start gap-3 rounded-xl border border-slate-200/80 p-3 hover:border-orange-300 hover:bg-[#fffaf6] transition-colors"
                      >
                        <span className="w-5 h-5 rounded-none bg-[#140b07] text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                          {i + 1}
                        </span>
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="text-xs font-semibold text-[#190e09] group-hover:text-[#b94700]">
                            {mr ? step.labelMr : step.labelEn}
                          </div>
                          <p className="text-[11px] text-slate-600 leading-relaxed">
                            {mr ? step.descMr : step.descEn}
                          </p>
                        </div>
                        <ArrowRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-[#b94700] shrink-0 mt-1" />
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              {tab === "terms" && (
                <div className="space-y-2.5">
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {mr
                      ? "पोर्टलमध्ये वापरलेल्या प्रमुख शब्दांचे सोपे अर्थ."
                      : "Plain-language meanings of common portal terms."}
                  </p>
                  {GLOSSARY_ITEMS.map((item) => (
                    <div
                      key={item.term}
                      className="rounded-xl border border-slate-200/80 bg-[#faf9f7]/70 p-3 space-y-1"
                    >
                      <div className="flex flex-wrap items-baseline gap-2">
                        <span className="text-xs font-bold text-[#b94700]">
                          {item.term}
                        </span>
                        <span className="text-[11px] font-medium text-slate-500">
                          {mr ? item.fullMr : item.fullEn}
                        </span>
                      </div>
                      <p className="text-xs text-slate-700 leading-relaxed">
                        {mr ? item.descMr : item.descEn}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-5 py-3.5 border-t border-slate-200/80 bg-[#faf9f7] flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-[#190e09] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                {resetDone
                  ? mr
                    ? "सर्व सूचना पुन्हा दाखवल्या!"
                    : "All tips shown again!"
                  : mr
                    ? "सर्व मार्गदर्शन पुन्हा दाखवा"
                    : "Show all tips again"}
              </button>

              <Link
                href="/dashboard/guide"
                onClick={onClose}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#190e09] hover:bg-[#b94700] px-3 py-1.5 text-xs font-semibold text-white transition-colors"
              >
                {mr ? "पूर्ण मार्गदर्शक" : "Open Flow Guide"}
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
