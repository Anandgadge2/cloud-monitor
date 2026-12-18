"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUp, Landmark, Lock, MapPin, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";

interface PortalFooterProps {
  className?: string;
  compact?: boolean;
}

export function PortalFooter({ className, compact = false }: PortalFooterProps) {
  const t = useTranslations();
  const [showTop, setShowTop] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onScroll = () => {
      setShowTop(window.scrollY > 240);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const col1Links = [
    { href: "/dashboard/onboarding", label: t("nav.onboarding") },
    { href: "/dashboard/requisitions", label: t("nav.requisitions") },
    { href: "/dashboard/payments", label: t("nav.payments") },
    { href: "/dashboard/audit", label: t("nav.audit") },
  ];

  const col2Links = [
    { href: "/", label: t("footer.home") },
    { href: "/about", label: t("landing.aboutNav") },
    { href: "/workflow", label: t("landing.navWorkflow") },
    { href: "/compliance", label: t("landing.navCompliance") },
  ];

  const scrollToTop = () => {
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  return (
    <footer
      className={cn(
        "relative bg-[#0B3B60] text-slate-200 border-t border-white/10",
        className
      )}
    >
      {/* Floating Emerald-Teal Scroll-to-Top Button */}
      <AnimatePresence>
        {showTop && (
          <motion.button
            type="button"
            onClick={scrollToTop}
            aria-label="Scroll to top"
            initial={{ opacity: 0, scale: 0.85, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.85, y: 10 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="fixed bottom-6 right-6 z-30 w-11 h-11 rounded-full bg-[#00A884] hover:bg-[#009474] text-white shadow-lg shadow-[#00A884]/30 flex items-center justify-center transition-colors cursor-pointer"
          >
            <ArrowUp className="w-5 h-5" />
          </motion.button>
        )}
      </AnimatePresence>

      <div
        className={cn(
          "max-w-[1240px] mx-auto px-4 sm:px-6",
          compact ? "py-8" : "py-14"
        )}
      >
        <div className="grid gap-8 md:grid-cols-12 items-start">
          {/* Brand Summary */}
          <div className="md:col-span-4 space-y-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#00A884] flex items-center justify-center text-white shrink-0 shadow-md">
                <Landmark className="w-4 h-4" />
              </div>
              <div>
                <div className="text-sm font-bold text-white">
                  {t("common.portalShort")}
                </div>
                <div className="text-[11px] text-sky-300">
                  {t("common.govtOfMaharashtra")} · {t("common.mahaitFull")}
                </div>
              </div>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed max-w-sm">
              {t("footer.tagline")}
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#00A884]/15 border border-[#00A884]/40 text-emerald-200 text-[11px] font-semibold">
                <ShieldCheck className="w-3 h-3" />
                {t("common.certInAligned")}
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/10 border border-white/20 text-sky-200 text-[11px] font-semibold">
                <Lock className="w-3 h-3" />
                {t("footer.gigwBadge")}
              </span>
            </div>
          </div>

          {/* Navigation Column 1: Portal Services */}
          <div className="md:col-span-3 space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-wider text-[#00A884]">
              {t("landing.navServices")}
            </div>
            <ul className="space-y-2 text-xs">
              {col1Links.map((lnk) => (
                <li key={lnk.href}>
                  <Link
                    href={lnk.href}
                    className="text-slate-300 hover:text-[#00A884] font-medium transition-colors"
                  >
                    {lnk.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Navigation Column 2: Governance & Policy */}
          <div className="md:col-span-2 space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-wider text-[#00A884]">
              {t("landing.navGovernance")}
            </div>
            <ul className="space-y-2 text-xs">
              {col2Links.map((lnk) => (
                <li key={lnk.href}>
                  <Link
                    href={lnk.href}
                    className="text-slate-300 hover:text-[#00A884] font-medium transition-colors"
                  >
                    {lnk.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Navigation Column 3: MahaIT Headquarters */}
          <div className="md:col-span-3 space-y-2.5 text-xs">
            <div className="text-xs font-bold uppercase tracking-wider text-[#00A884]">
              {t("footer.officeTitle")}
            </div>
            <div className="flex items-start gap-2 text-slate-300 leading-relaxed">
              <MapPin className="w-4 h-4 text-[#00A884] shrink-0 mt-0.5" />
              <span>{t("footer.officeAddress")}</span>
            </div>
            <div className="pt-1">
              <Link
                href="/login"
                className="inline-flex items-center gap-1.5 text-[#00A884] hover:text-emerald-300 font-semibold"
              >
                {t("common.login")} →
              </Link>
            </div>
            <div className="text-[11px] text-slate-400">
              {t("footer.developedBy")}
            </div>
          </div>
        </div>

        <div className="mt-10 pt-5 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-slate-400">
          <span>{t("landing.footerCopy")}</span>
          <span className="text-[#00A884] font-semibold">
            GIGW 3.0 · CERT-In · Two-Leg Traceability
          </span>
        </div>
      </div>
    </footer>
  );
}
