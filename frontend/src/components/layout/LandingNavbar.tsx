"use client";

import React, { useEffect, useState } from "react";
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

type DropdownKey = "services" | "governance" | "resources" | null;

export function LandingNavbar() {
  const t = useTranslations();
  const pathname = usePathname();
  const isHome = pathname === "/";
  const [scrolled, setScrolled] = useState(false);
  const [openDropdown, setOpenDropdown] = useState<DropdownKey>(null);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onScroll = () => {
      setScrolled(window.scrollY >= 40);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const isTransparent = isHome && !scrolled;

  const servicesLinks = [
    { href: "/dashboard/onboarding", label: t("nav.onboarding") },
    { href: "/dashboard/requisitions", label: t("nav.requisitions") },
    { href: "/dashboard/payments", label: t("nav.payments") },
    { href: "/dashboard/audit", label: t("nav.audit") },
  ];

  const governanceLinks = [
    { href: "/about", label: t("landing.aboutNav") },
    { href: "/workflow", label: t("landing.navWorkflow") },
    { href: "/compliance", label: t("landing.navCompliance") },
  ];

  const resourceLinks = [
    { href: "/#rate-comparison", label: t("landing.rateTableTitle") },
    { href: "/#how-it-works", label: t("landing.howItWorksTitle") },
    { href: "/#faq", label: t("landing.faqTitle") },
  ];

  return (
    <div
      className={cn(
        "z-40 transition-all duration-300",
        isHome ? "fixed top-0 left-0 right-0" : "sticky top-0"
      )}
    >
      {/* Subtle Tricolor Micro-Strip */}
      <div className="h-1 w-full bg-gradient-to-r from-[#FF9933] via-white to-[#138808]" />

      {/* Transparent-to-Solid Institutional Header */}
      <header
        className={cn(
          "transition-all duration-300 text-white",
          isTransparent
            ? "bg-transparent border-b border-white/15"
            : "bg-[#0B3B60]/95 backdrop-blur-xl border-b border-white/10 shadow-md"
        )}
      >
        <div className="max-w-[1240px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          {/* Brand */}
          <Link href="/" className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#00A884] flex items-center justify-center shadow-lg shadow-[#00A884]/25 shrink-0">
              <Landmark className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
            </div>
            <div className="min-w-0">
              <div className="text-xs sm:text-base font-bold tracking-tight text-white truncate">
                {t("common.portalShort")}
              </div>
              <div className="text-[11px] text-sky-200 hidden sm:block font-medium truncate">
                {t("common.govtOfMaharashtra")} · MahaIT
              </div>
            </div>
          </Link>

          {/* Desktop Navigation with Accessible Dropdowns */}
          <nav
            aria-label="Primary Navigation"
            className="hidden lg:flex items-center gap-6 text-sm font-medium text-white/90"
          >
            <Link
              href="/"
              className={cn(
                "transition-colors duration-180 hover:text-[#00A884]",
                pathname === "/" && "text-white font-semibold"
              )}
            >
              {t("footer.home")}
            </Link>

            {[
              { key: "services" as const, label: t("landing.navServices"), items: servicesLinks },
              { key: "governance" as const, label: t("landing.navGovernance"), items: governanceLinks },
              { key: "resources" as const, label: t("landing.navResources"), items: resourceLinks },
            ].map((menu) => {
              const isOpen = openDropdown === menu.key;
              return (
                <div
                  key={menu.key}
                  className="relative"
                  onMouseEnter={() => setOpenDropdown(menu.key)}
                  onMouseLeave={() => setOpenDropdown(null)}
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenDropdown(isOpen ? null : menu.key)}
                    className="inline-flex items-center gap-1 hover:text-[#00A884] transition-colors duration-180 py-2 cursor-pointer"
                  >
                    <span>{menu.label}</span>
                    <ChevronDown
                      className={cn(
                        "w-3.5 h-3.5 opacity-80 transition-transform duration-200",
                        isOpen && "rotate-180"
                      )}
                    />
                  </button>
                  <AnimatePresence>
                    {isOpen && (
                      <motion.div
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 4 }}
                        transition={{ duration: 0.25, ease: "easeInOut" }}
                        className="absolute left-0 top-full pt-1 w-64"
                      >
                        <div className="rounded-xl bg-white text-[#0F172A] border border-[#E2E8F0] shadow-xl p-2 space-y-1">
                          {menu.items.map((item) => (
                            <Link
                              key={item.href}
                              href={item.href}
                              onClick={() => setOpenDropdown(null)}
                              className="block px-3 py-2 rounded-lg text-xs font-semibold hover:bg-[#F6F8FB] hover:text-[#0B3B60] transition-colors"
                            >
                              {item.label}
                            </Link>
                          ))}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </nav>

          {/* Right Actions */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <span className="hidden xl:inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-300">
              <ShieldCheck className="w-3.5 h-3.5" />
              {t("common.certInAligned")}
            </span>
            <LanguageSwitcher variant="dark" />
            <Link
              href="/login"
              className={cn(
                "hidden sm:inline-flex items-center gap-2 px-5 py-2 text-xs font-bold uppercase tracking-wider transition-all duration-180",
                isTransparent
                  ? "border border-white/85 text-white hover:bg-white hover:text-[#0B3B60]"
                  : "rounded-full bg-[#00A884] hover:bg-[#009474] text-white shadow-md shadow-[#00A884]/25"
              )}
            >
              <Lock className="w-3.5 h-3.5" />
              {t("landing.navSignIn")}
            </Link>
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg text-white hover:bg-white/10 cursor-pointer"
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
              transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
              className="fixed inset-y-0 left-0 w-72 z-50 bg-[#0B3B60]/95 backdrop-blur-2xl border-r border-white/15 text-white p-5 flex flex-col justify-between shadow-2xl lg:hidden overflow-y-auto"
            >
              <div className="space-y-6">
                <div className="flex items-center justify-between gap-2 pb-4 border-b border-white/10">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-[#00A884] flex items-center justify-center shrink-0">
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

                <div className="space-y-1.5">
                  <div className="px-3 text-[10px] font-bold uppercase tracking-wider text-[#00A884]">
                    {t("landing.drawerNavTitle")}
                  </div>
                  <Link
                    href="/"
                    onClick={() => setMobileOpen(false)}
                    className={cn(
                      "block px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors",
                      pathname === "/"
                        ? "bg-[#00A884] text-white"
                        : "text-slate-200 hover:bg-white/10"
                    )}
                  >
                    {t("footer.home")}
                  </Link>
                  {governanceLinks.map((lnk) => (
                    <Link
                      key={lnk.href}
                      href={lnk.href}
                      onClick={() => setMobileOpen(false)}
                      className={cn(
                        "block px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors",
                        pathname === lnk.href
                          ? "bg-[#00A884] text-white"
                          : "text-slate-200 hover:bg-white/10"
                      )}
                    >
                      {lnk.label}
                    </Link>
                  ))}
                </div>

                <div className="space-y-1.5 pt-2 border-t border-white/10">
                  <div className="px-3 text-[10px] font-bold uppercase tracking-wider text-sky-300">
                    {t("landing.drawerModulesTitle")}
                  </div>
                  {servicesLinks.map((m) => (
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
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full bg-[#00A884] hover:bg-[#009474] text-white text-xs font-bold shadow-lg"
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
