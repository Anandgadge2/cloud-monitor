"use client";

import React, { useEffect, useState } from "react";
import { ChevronDown, ChevronUp, Info, Lightbulb, Sparkles } from "lucide-react";
import { useAppLocale } from "@/i18n/LocaleProvider";
import {
  HELP_RESET_EVENT,
  PAGE_HELP,
  PAGE_HELP_KEY_PREFIX,
  type HelpPageKey,
} from "@/lib/portalGuidance";

export function PageHelpBanner({ pageKey }: { pageKey: HelpPageKey }) {
  const { locale } = useAppLocale();
  const mr = locale === "mr";
  const config = PAGE_HELP[pageKey];
  const storageKey = `${PAGE_HELP_KEY_PREFIX}${pageKey}`;

  const [collapsed, setCollapsed] = useState(true);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(storageKey);
      if (saved === "false") setCollapsed(false);
    } catch {
      // ignore storage errors
    }

    const onReset = () => setCollapsed(false);
    window.addEventListener(HELP_RESET_EVENT, onReset);
    return () => window.removeEventListener(HELP_RESET_EVENT, onReset);
  }, [storageKey]);

  const toggle = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(storageKey, String(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  if (!config) return null;

  if (collapsed) {
    return (
      <div className="flex items-center justify-between gap-2 rounded-[2px] border border-slate-300 bg-[#faf9f7] px-3.5 py-2 text-xs">
        <div className="flex items-center gap-2 text-slate-600 min-w-0">
          <Lightbulb className="w-3.5 h-3.5 text-[#b94700] shrink-0" aria-hidden="true" />
          <span className="truncate font-medium">
            {config.stepNum && (
              <span className="text-[#b94700] font-semibold mr-1.5 tabular-nums">
                {mr ? `टप्पा ${config.stepNum}/०६` : `Step ${config.stepNum}/06`}
              </span>
            )}
            {mr ? config.titleMr : config.titleEn}
          </span>
        </div>
        <button
          type="button"
          onClick={toggle}
          className="inline-flex items-center gap-1 shrink-0 font-semibold text-[#b94700] hover:text-[#8f3800] cursor-pointer whitespace-nowrap"
        >
          {mr ? "पायऱ्या पहा" : "Show steps"}
          <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>
    );
  }

  return (
    <section
      aria-label={mr ? config.titleMr : config.titleEn}
      className="rounded-[2px] border border-slate-300 border-l-[3px] border-l-[#b94700] bg-[#fffaf6] p-4 space-y-3"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-0.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            {config.stepNum && (
              <span className="inline-flex items-center gap-1 rounded-[2px] bg-[#b94700] px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.06em] text-white tabular-nums">
                <Sparkles className="w-2.5 h-2.5" aria-hidden="true" />
                {mr ? `टप्पा ${config.stepNum} पैकी ०६` : `Step ${config.stepNum} of 06`}
              </span>
            )}
            <h2 className="text-sm font-bold text-[#190e09]">
              {mr ? config.titleMr : config.titleEn}
            </h2>
          </div>
          <p className="text-[11px] text-slate-600">
            {mr ? config.whoActsMr : config.whoActsEn}
          </p>
        </div>

        <button
          type="button"
          onClick={toggle}
          className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-orange-100/70 hover:text-[#190e09] transition-colors cursor-pointer shrink-0"
        >
          {mr ? "लपवा" : "Hide guide"}
          <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>

      <ol className="grid gap-2.5 sm:grid-cols-3">
        {config.steps.map((step, idx) => (
          <li
            key={step.titleEn}
            className="flex items-start gap-2.5 rounded-lg bg-white/90 border border-orange-100 px-3 py-2.5"
          >
            <span className="w-5 h-5 rounded-none bg-[#140b07] text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
              {idx + 1}
            </span>
            <div className="min-w-0 space-y-0.5">
              <div className="text-xs font-semibold text-[#190e09]">
                {mr ? step.titleMr : step.titleEn}
              </div>
              <p className="text-[11px] text-slate-600 leading-relaxed">
                {mr ? step.descMr : step.descEn}
              </p>
            </div>
          </li>
        ))}
      </ol>

      {(config.tipEn || config.tipMr) && (
        <div className="flex items-start gap-2 text-[11px] text-[#7c2d12] bg-orange-100/60 rounded-lg px-3 py-2">
          <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#b94700]" aria-hidden="true" />
          <span>{mr ? config.tipMr : config.tipEn}</span>
        </div>
      )}
    </section>
  );
}
