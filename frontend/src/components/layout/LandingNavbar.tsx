"use client";

import React, { useState } from "react";
import Link from "next/link";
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

export function LandingNavbar() {
  const t = useTranslations();
  const [openDropdown, setOpenDropdown] = useState<"modules" | "governance" | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);

  const moduleLinks = [
    { href: "/dashboard/onboarding", label: t("nav.onboarding") },
    { href: "/dashboard/requisitions", label: t("nav.requisitions") },
    { href: "/dashboard/payments", label: t("nav.payments") },
    { href: "/dashboard/audit", label: t("nav.audit") },
  ];

  const governanceLinks = [
    { href: "#pillars", label: t("landing.statsTitle") },
    { href: "#about", label: t("landing.aboutNav") },
    { href: "#roles", label: t("nav.rolesMatrix") },
  ];

  return (
    <div className="sticky top-0 z-40">
      {/* Subtle Tricolor Micro-Strip */}
      <div className="h-1 w-full bg-gradient-to-r from-[#FF9933] via-white to-[#138808]" />

      {/* Main Deep Marine Navbar */}
      <header className="bg-[#043959]/95 backdrop-blur-md border-b border-white/10 text-white shadow-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          {/* Brand */}
          <Link href="/" className="flex items-center gap-3 shrink-0">
            <div className="w-10 h-10 rounded-xl bg-[#00B388] flex items-center justify-center shadow-lg shadow-[#00B388]/25">
              <Landmark className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="text-sm sm:text-base font-bold tracking-tight text-white">
                {t("common.portalShort")}
              </div>
              <div className="text-[11px] text-[#38BDF8] hidden sm:block font-medium">
                {t("common.govtOfMaharashtra")} · MahaIT
              </div>
            </div>
          </Link>

          {/* Desktop Navigation with Dropdowns */}
          <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-slate-200">
            <Link href="/" className="hover:text-[#00B388] transition-colors">
              {t("footer.home")}
            </Link>

            {/* Modules Dropdown */}
            <div
              className="relative"
              onMouseEnter={() => setOpenDropdown("modules")}
              onMouseLeave={() => setOpenDropdown(null)}
            >
              <button
                type="button"
                onClick={() =>
                  setOpenDropdown(openDropdown === "modules" ? null : "modules")
                }
                className="inline-flex items-center gap-1 hover:text-[#00B388] transition-colors py-2 cursor-pointer"
              >
                <span>{t("landing.navModules")}</span>
                <ChevronDown className="w-3.5 h-3.5 opacity-80" />
              </button>
              <AnimatePresence>
                {openDropdown === "modules" && (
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
                          onClick={() => setOpenDropdown(null)}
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

            {/* Governance Dropdown */}
            <div
              className="relative"
              onMouseEnter={() => setOpenDropdown("governance")}
              onMouseLeave={() => setOpenDropdown(null)}
            >
              <button
                type="button"
                onClick={() =>
                  setOpenDropdown(
                    openDropdown === "governance" ? null : "governance"
                  )
                }
                className="inline-flex items-center gap-1 hover:text-[#00B388] transition-colors py-2 cursor-pointer"
              >
                <span>{t("landing.navGovernance")}</span>
                <ChevronDown className="w-3.5 h-3.5 opacity-80" />
              </button>
              <AnimatePresence>
                {openDropdown === "governance" && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 4 }}
                    transition={{ duration: 0.16 }}
                    className="absolute left-0 top-full pt-1 w-60"
                  >
                    <div className="rounded-xl bg-white text-slate-800 border border-slate-200 shadow-xl p-2 space-y-1">
                      {governanceLinks.map((g) => (
                        <a
                          key={g.href}
                          href={g.href}
                          onClick={() => setOpenDropdown(null)}
                          className="block px-3 py-2 rounded-lg text-xs font-semibold hover:bg-[#F3F6FA] hover:text-[#043959] transition-colors"
                        >
                          {g.label}
                        </a>
                      ))}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <a
              href="#lifecycle"
              className="hover:text-[#00B388] transition-colors"
            >
              {t("landing.navWorkflow")}
            </a>
          </nav>

          {/* Right Actions */}
          <div className="flex items-center gap-2.5 sm:gap-3">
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
              onClick={() => setMobileOpen(!mobileOpen)}
              className="lg:hidden p-2 rounded-lg text-slate-200 hover:bg-white/10 cursor-pointer"
              aria-label="Toggle menu"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        <AnimatePresence>
          {mobileOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="lg:hidden border-t border-white/10 bg-[#043959] px-4 py-4 space-y-3 overflow-hidden"
            >
              <div className="space-y-1">
                {moduleLinks.map((m) => (
                  <Link
                    key={m.href}
                    href={m.href}
                    onClick={() => setMobileOpen(false)}
                    className="block px-3 py-2 rounded-lg text-xs font-semibold text-slate-200 hover:bg-white/10"
                  >
                    {m.label}
                  </Link>
                ))}
                <a
                  href="#lifecycle"
                  onClick={() => setMobileOpen(false)}
                  className="block px-3 py-2 rounded-lg text-xs font-semibold text-slate-200 hover:bg-white/10"
                >
                  {t("landing.navWorkflow")}
                </a>
                <a
                  href="#roles"
                  onClick={() => setMobileOpen(false)}
                  className="block px-3 py-2 rounded-lg text-xs font-semibold text-slate-200 hover:bg-white/10"
                >
                  {t("nav.rolesMatrix")}
                </a>
              </div>
              <Link
                href="/login"
                onClick={() => setMobileOpen(false)}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-[#00B388] text-white text-xs font-semibold"
              >
                <Lock className="w-3.5 h-3.5" />
                {t("landing.navSignIn")}
              </Link>
            </motion.div>
          )}
        </AnimatePresence>
      </header>
    </div>
  );
}
