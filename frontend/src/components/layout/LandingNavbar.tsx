"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { AnimatePresence, motion } from "framer-motion";
import {
  ChevronDown,
  Landmark,
  Lock,
  Menu,
  ShieldCheck,
  X,
} from "lucide-react";
import { LanguageSwitcher } from "@/components/ui/LanguageSwitcher";
import { cn } from "@/lib/utils";

export function LandingNavbar() {
  const t = useTranslations();
  const pathname = usePathname();
  const [openDropdown, setOpenDropdown] = useState<boolean>(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const moduleLinks = [
    { href: "/dashboard/onboarding", label: t("nav.onboarding") },
    { href: "/dashboard/requisitions", label: t("nav.requisitions") },
    { href: "/dashboard/payments", label: t("nav.payments") },
    { href: "/dashboard/audit", label: t("nav.audit") },
  ];

  const topLinks = [
    { href: "/", label: t("footer.home") },
    { href: "/about", label: t("landing.aboutNav") },
    { href: "/workflow", label: t("landing.navWorkflow") },
    { href: "/compliance", label: t("landing.navCompliance") },
  ];

  return (
    <div className="sticky top-0 z-40">
      {/* Subtle Tricolor Micro-Strip */}
      <div className="h-1 w-full bg-gradient-to-r from-[#FF9933] via-white to-[#138808]" />

      {/* Main Deep Marine Navbar */}
      <header className="bg-[#043959]/95 backdrop-blur-md border-b border-white/10 text-white shadow-md">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2 sm:gap-4">
          {/* Brand */}
          <Link href="/" className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#00B388] flex items-center justify-center shadow-lg shadow-[#00B388]/25 shrink-0">
              <Landmark className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
            </div>
            <div className="min-w-0">
              <div className="text-xs sm:text-base font-bold tracking-tight text-white truncate">
                {t("common.portalShort")}
              </div>
              <div className="text-[11px] text-[#38BDF8] hidden sm:block font-medium truncate">
                {t("common.govtOfMaharashtra")} · MahaIT
              </div>
            </div>
          </Link>

          {/* Desktop Navigation */}
          <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-slate-200">
            {topLinks.map((lnk) => (
              <Link
                key={lnk.href}
                href={lnk.href}
                className={cn(
                  "transition-colors hover:text-[#00B388]",
                  pathname === lnk.href && "text-[#00B388] font-semibold"
                )}
              >
                {lnk.label}
              </Link>
            ))}

            {/* Modules Dropdown */}
            <div
              className="relative"
              onMouseEnter={() => setOpenDropdown(true)}
              onMouseLeave={() => setOpenDropdown(false)}
            >
              <button
                type="button"
                onClick={() => setOpenDropdown((p) => !p)}
                className="inline-flex items-center gap-1 hover:text-[#00B388] transition-colors py-2 cursor-pointer"
              >
                <span>{t("landing.navModules")}</span>
                <ChevronDown className="w-3.5 h-3.5 opacity-80" />
              </button>
              <AnimatePresence>
                {openDropdown && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 4 }}
                    transition={{ duration: 0.16 }}
                    className="absolute left-0 top-full pt-1 w-64"
                  >
                    <div className="rounded-xl bg-white text-slate-800 border border-slate-200 shadow-xl p-2 space-y-1">
                      {moduleLinks.map((m) => (
                        <Link
                          key={m.href}
                          href={m.href}
                          onClick={() => setOpenDropdown(false)}
                          className="block px-3 py-2 rounded-lg text-xs font-semibold hover:bg-[#F3F6FA] hover:text-[#043959] transition-colors"
                        >
                          {m.label}
                        </Link>
                      ))}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </nav>

          {/* Right Actions */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <span className="hidden xl:inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-300">
              <ShieldCheck className="w-3.5 h-3.5" />
              {t("common.certInAligned")}
            </span>
            <LanguageSwitcher variant="dark" />
            <motion.div whileHover={{ y: -1 }} whileTap={{ scale: 0.97 }}>
              <Link
                href="/login"
                className="hidden sm:inline-flex items-center gap-2 px-5 py-2 rounded-full bg-[#00B388] hover:bg-[#009973] text-white text-xs sm:text-sm font-semibold transition-all shadow-md shadow-[#00B388]/25"
              >
                <Lock className="w-3.5 h-3.5" />
                {t("landing.navSignIn")}
              </Link>
            </motion.div>
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-200 hover:bg-white/10 cursor-pointer"
              aria-label="Open navigation drawer"
            >
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      {/* Fixed Slide-In Mobile Sidebar Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => setMobileOpen(false)}
              className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-sm lg:hidden"
            />
            <motion.aside
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
              className="fixed inset-y-0 left-0 w-72 z-50 bg-[#043959]/95 backdrop-blur-2xl border-r border-white/15 text-white p-5 flex flex-col justify-between shadow-2xl lg:hidden overflow-y-auto"
            >
              <div className="space-y-6">
                <div className="flex items-center justify-between gap-2 pb-4 border-b border-white/10">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-[#00B388] flex items-center justify-center shrink-0">
                      <Landmark className="w-4 h-4 text-white" />
                    </div>
                    <span className="text-sm font-bold truncate">
                      {t("common.portalShort")}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMobileOpen(false)}
                    className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
                    aria-label="Close navigation drawer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Section 1: Navigation */}
                <div className="space-y-1.5">
                  <div className="px-3 text-[10px] font-bold uppercase tracking-wider text-[#00B388]">
                    {t("landing.drawerNavTitle")}
                  </div>
                  {topLinks.map((lnk) => (
                    <Link
                      key={lnk.href}
                      href={lnk.href}
                      onClick={() => setMobileOpen(false)}
                      className={cn(
                        "block px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors",
                        pathname === lnk.href
                          ? "bg-[#00B388] text-white"
                          : "text-slate-200 hover:bg-white/10"
                      )}
                    >
                      {lnk.label}
                    </Link>
                  ))}
                </div>

                {/* Section 2: Portal Modules */}
                <div className="space-y-1.5 pt-2 border-t border-white/10">
                  <div className="px-3 text-[10px] font-bold uppercase tracking-wider text-[#38BDF8]">
                    {t("landing.drawerModulesTitle")}
                  </div>
                  {moduleLinks.map((m) => (
                    <Link
                      key={m.href}
                      href={m.href}
                      onClick={() => setMobileOpen(false)}
                      className="block px-3 py-2 rounded-xl text-xs font-medium text-slate-200 hover:bg-white/10 transition-colors"
                    >
                      {m.label}
                    </Link>
                  ))}
                </div>
              </div>

              <div className="pt-6 border-t border-white/10 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-300">EN / मराठी</span>
                  <LanguageSwitcher variant="dark" />
                </div>
                <Link
                  href="/login"
                  onClick={() => setMobileOpen(false)}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full bg-[#00B388] hover:bg-[#009973] text-white text-xs font-bold shadow-lg"
                >
                  <Lock className="w-3.5 h-3.5" />
                  {t("landing.navSignIn")}
                </Link>
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
