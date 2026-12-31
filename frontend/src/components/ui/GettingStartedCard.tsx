"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import {
  ArrowRight,
  CheckCircle2,
  Compass,
  Sparkles,
  X,
} from "lucide-react";
import { useAppLocale } from "@/i18n/LocaleProvider";
import {
  GETTING_STARTED_KEY,
  HELP_RESET_EVENT,
  ROLE_GUIDANCE,
  type RoleActionStep,
} from "@/lib/portalGuidance";
import { canVisit } from "@/lib/access";
import type { AuthUser } from "@/types/portal";

export interface GettingStartedProgress {
  hasDepartments?: boolean;
  hasProjects?: boolean;
  hasProviders?: boolean;
  hasRequisitions?: boolean;
  hasWorkOrders?: boolean;
  hasInvoices?: boolean;
  hasDisbursed?: boolean;
}

export function GettingStartedCard({
  user,
  progress,
}: {
  user: AuthUser;
  progress: GettingStartedProgress;
}) {
  const { role } = user;
  const t = useTranslations();
  const { locale } = useAppLocale();
  const mr = locale === "mr";
  const guidance = { ...ROLE_GUIDANCE[role], steps: ROLE_GUIDANCE[role].steps.filter(step => canVisit(user, step.href)) };

  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    try {
      if (window.localStorage.getItem(GETTING_STARTED_KEY) === "false") {
        setDismissed(false);
      }
    } catch {
      // ignore
    }

    const onReset = () => setDismissed(false);
    window.addEventListener(HELP_RESET_EVENT, onReset);
    return () => window.removeEventListener(HELP_RESET_EVENT, onReset);
  }, []);

  const hide = () => {
    setDismissed(true);
    try {
      window.localStorage.setItem(GETTING_STARTED_KEY, "true");
    } catch {
      // ignore
    }
  };

  const show = () => {
    setDismissed(false);
    try {
      window.localStorage.setItem(GETTING_STARTED_KEY, "false");
    } catch {
      // ignore
    }
  };

  if (!guidance.steps.length) return null;
  if (dismissed) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-[#faf9f7] px-4 py-2.5 text-xs">
        <div className="flex items-center gap-2 text-slate-600">
          <Compass className="w-4 h-4 text-[#b94700] shrink-0" aria-hidden="true" />
          <span>
            {mr
              ? "नवीन आहात का? तुमच्या भूमिकेनुसार टप्प्याटप्प्याने मार्गदर्शन पुन्हा उघडा."
              : "Need a refresher? Re-open the step-by-step quick start for your role."}
          </span>
        </div>
        <button
          type="button"
          onClick={show}
          className="font-semibold text-[#b94700] hover:text-[#8f3800] cursor-pointer whitespace-nowrap shrink-0"
        >
          {mr ? "मार्गदर्शन दाखवा" : "Show guide"}
        </button>
      </div>
    );
  }

  const isDone = (step: RoleActionStep) =>
    step.doneKey ? Boolean(progress[step.doneKey]) : false;

  const firstPendingIdx = guidance.steps.findIndex((s) => !isDone(s));

  return (
    <section
      aria-label={mr ? "सुरुवात कशी करावी" : "Getting started guide"}
      className="rounded-[2px] border border-slate-300 border-t-[3px] border-t-[#b94700] bg-white p-5 space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="space-y-1 max-w-3xl">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#b94700]">
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            {mr
              ? "नवीन वापरकर्ता मार्गदर्शन · तुमच्या भूमिकेनुसार"
              : "Start here · Quick steps for your role"}
          </div>
          <h2 className="text-base sm:text-lg font-bold text-[#190e09]">
            {mr
              ? `तुमची भूमिका: ${t(`roles.${role}`)}`
              : `What you do as ${t(`roles.${role}`)}`}
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            {mr ? guidance.summaryMr : guidance.summaryEn}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Link
            href="/dashboard/guide"
            className="inline-flex items-center gap-1.5 rounded-lg border border-orange-200 bg-white hover:bg-orange-50 px-3 py-1.5 text-xs font-semibold text-[#b94700] transition-colors whitespace-nowrap"
          >
            <Compass className="w-3.5 h-3.5" aria-hidden="true" />
            {mr ? "संपूर्ण ६ टप्पे पहा" : "Full 6-step guide"}
          </Link>
          <button
            type="button"
            onClick={hide}
            aria-label={mr ? "मार्गदर्शन लपवा" : "Dismiss getting started guide"}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
            title={mr ? "लपवा" : "Hide"}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div
        className={`grid gap-3 ${
          guidance.steps.length === 4 ? "sm:grid-cols-2 xl:grid-cols-4" : "sm:grid-cols-3"
        }`}
      >
        {guidance.steps.map((step, idx) => {
          const done = isDone(step);
          const isNext = !done && idx === firstPendingIdx;
          return (
            <Link
              key={step.labelEn}
              href={step.href}
              className={`group flex flex-col justify-between gap-3 rounded-xl border p-3.5 transition-all ${
                done
                  ? "bg-emerald-50/40 border-emerald-200/80 hover:border-emerald-300"
                  : isNext
                    ? "bg-white border-[#b94700]/50 shadow-xs ring-1 ring-orange-100 hover:border-[#b94700]"
                    : "bg-white/90 border-slate-200/80 hover:border-orange-300"
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`w-6 h-6 rounded-none text-xs font-bold flex items-center justify-center shrink-0 tabular-nums ${
                      done
                        ? "bg-emerald-700 text-white"
                        : isNext
                          ? "bg-[#b94700] text-white"
                          : "bg-slate-200 text-slate-800"
                    }`}
                  >
                    {done ? <CheckCircle2 className="w-3.5 h-3.5" /> : idx + 1}
                  </span>
                  {done ? (
                    <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                      {mr ? "सक्रिय" : "Started"}
                    </span>
                  ) : isNext ? (
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#b94700]">
                      {mr ? "पुढचे पाऊल" : "Next step"}
                    </span>
                  ) : null}
                </div>
                <div className="space-y-1">
                  <h3 className="text-sm font-semibold text-[#190e09] group-hover:text-[#b94700] transition-colors leading-snug">
                    {mr ? step.labelMr : step.labelEn}
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {mr ? step.descMr : step.descEn}
                  </p>
                </div>
              </div>

              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#b94700] group-hover:translate-x-0.5 transition-transform">
                {mr ? step.ctaMr : step.ctaEn}
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
