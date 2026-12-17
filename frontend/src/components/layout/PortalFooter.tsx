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

  const quickLinks = [
    { href: "/", label: t("footer.home") },
    { href: "/login", label: t("common.login") },
    { href: "/dashboard", label: t("common.dashboard") },
    { href: "/dashboard/onboarding", label: t("nav.onboarding") },
    { href: "/dashboard/requisitions", label: t("nav.requisitions") },
    { href: "/dashboard/payments", label: t("nav.payments") },
    { href: "/dashboard/audit", label: t("nav.audit") },
  ];

  const scrollToTop = () => {
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  return (
    <footer
      className={cn(
        "relative bg-[#043959] text-slate-200 border-t border-white/10",
        className
      )}
    >
      {/* Floating Emerald-Teal Scroll-to-Top Button (only when scrollY > 240) */}
      <AnimatePresence>
        {showTop && (
          <motion.button
            type="button"
            onClick={scrollToTop}
            aria-label="Scroll to top"
            initial={{ opacity: 0, scale: 0.8, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.8, y: 10 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="fixed bottom-6 right-6 z-30 w-11 h-11 rounded-full bg-[#00B388] hover:bg-[#009973] text-white shadow-lg shadow-[#00B388]/30 flex items-center justify-center transition-colors cursor-pointer"
          >
            <ArrowUp className="w-5 h-5" />
          </motion.button>
        )}
      </AnimatePresence>

      <div
        className={cn(
          "max-w-7xl mx-auto px-4 sm:px-6 lg:px-8",
          compact ? "py-7" : "py-12"
        )}
      >
        <div className="grid gap-8 md:grid-cols-12 items-start">
          {/* Column 1: MahaIT / Govt Branding */}
          <div className="md:col-span-5 space-y-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#00B388] flex items-center justify-center text-white shrink-0 shadow-md">
                <Landmark className="w-4 h-4" />
              </div>
              <div>
                <div className="text-sm font-bold text-white">
                  {t("common.portalShort")}
                </div>
                <div className="text-[11px] text-[#38BDF8]">
                  {t("common.govtOfMaharashtra")} · {t("common.mahaitFull")}
                </div>
              </div>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed max-w-md">
              {t("footer.tagline")}
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#00B388]/15 border border-[#00B388]/40 text-emerald-200 text-[11px] font-semibold">
                <ShieldCheck className="w-3 h-3" />
                {t("common.certInAligned")}
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/10 border border-white/20 text-sky-200 text-[11px] font-semibold">
                <Lock className="w-3 h-3" />
                {t("footer.gigwBadge")}
              </span>
            </div>
          </div>

          {/* Column 2: Quick Portal Navigation */}
          <div className="md:col-span-4">
            <div className="text-xs font-bold uppercase tracking-wider text-[#00B388] mb-3">
              {t("footer.quickLinks")}
            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
              {quickLinks.map((lnk) => (
                <Link
                  key={lnk.href}
                  href={lnk.href}
                  className="text-slate-300 hover:text-[#00B388] font-medium transition-colors truncate"
                >
                  {lnk.label}
                </Link>
              ))}
            </div>
          </div>

          {/* Column 3: Mantralaya & Engineering */}
          <div className="md:col-span-3 space-y-2.5 text-xs">
            <div className="text-xs font-bold uppercase tracking-wider text-[#00B388]">
              {t("footer.officeTitle")}
            </div>
            <div className="flex items-start gap-2 text-slate-300 leading-relaxed">
              <MapPin className="w-4 h-4 text-[#00B388] shrink-0 mt-0.5" />
              <span>{t("footer.officeAddress")}</span>
            </div>
            <div className="text-[11px] text-slate-400 pt-1">
              {t("footer.developedBy")}
            </div>
          </div>
        </div>

        <div className="mt-8 pt-5 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-slate-400">
          <span>{t("landing.footerCopy")}</span>
          <span className="text-[#00B388] font-semibold">
            Phase 1 MVP · Two-Leg Traceability
          </span>
        </div>
      </div>
    </footer>
  );
}
