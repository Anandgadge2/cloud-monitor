"use client";

import React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Landmark, Lock, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";

interface PortalFooterProps {
  className?: string;
  compact?: boolean;
}

export function PortalFooter({ className, compact = false }: PortalFooterProps) {
  const t = useTranslations();

  const quickLinks = [
    { href: "/", label: t("footer.home") },
    { href: "/login", label: t("common.login") },
    { href: "/dashboard", label: t("common.dashboard") },
    { href: "/dashboard/onboarding", label: t("nav.onboarding") },
    { href: "/dashboard/requisitions", label: t("nav.requisitions") },
    { href: "/dashboard/payments", label: t("nav.payments") },
    { href: "/dashboard/audit", label: t("nav.audit") },
  ];

  return (
    <footer
      className={cn(
        "border-t border-slate-200 bg-white text-slate-600",
        className
      )}
    >
      <div
        className={cn(
          "max-w-7xl mx-auto px-4 sm:px-6 lg:px-8",
          compact ? "py-6" : "py-10"
        )}
      >
        <div className="grid gap-8 md:grid-cols-12 items-start">
          {/* Branding */}
          <div className="md:col-span-5 space-y-2.5">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-700 to-indigo-700 flex items-center justify-center text-white shrink-0">
                <Landmark className="w-4 h-4" />
              </div>
              <div>
                <div className="text-sm font-bold text-slate-900">
                  {t("common.portalShort")}
                </div>
                <div className="text-[11px] text-slate-500">
                  {t("common.govtOfMaharashtra")} · {t("common.mahaitFull")}
                </div>
              </div>
            </div>
            <p className="text-xs text-slate-500 leading-relaxed max-w-md">
              {t("footer.tagline")}
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-semibold">
                <ShieldCheck className="w-3 h-3" />
                {t("common.certInAligned")}
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-blue-50 border border-blue-200 text-blue-800 text-[11px] font-semibold">
                <Lock className="w-3 h-3" />
                {t("footer.gigwBadge")}
              </span>
            </div>
          </div>

          {/* Quick Portal Navigation */}
          <div className="md:col-span-7">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
              {t("footer.quickLinks")}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-2 text-xs">
              {quickLinks.map((lnk) => (
                <Link
                  key={lnk.href}
                  href={lnk.href}
                  className="text-slate-600 hover:text-blue-700 font-medium transition-colors truncate"
                >
                  {lnk.label}
                </Link>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-6 pt-5 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-slate-500">
          <span>{t("landing.footerCopy")}</span>
          <span className="font-medium text-slate-600">
            {t("footer.developedBy")}
          </span>
        </div>
      </div>
    </footer>
  );
}
