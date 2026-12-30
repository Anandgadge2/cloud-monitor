"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import Link from "next/link";
import { SessionQueries } from "@/components/dashboard/queries";
import { DashboardShellSkeleton } from "@/components/ui/Skeleton";
import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Briefcase,
  Users,
  Database,
  BarChart3,
  Building2,
  ChevronDown,
  Cloud,
  Compass,
  CreditCard,
  FileSpreadsheet,
  FolderKanban,
  HelpCircle,
  LayoutDashboard,
  LayoutGrid,
  LogOut,
  Menu,
  Pin,
  PinOff,
  ShieldAlert,
  ShieldCheck,
  UserCircle,
  X,
} from "lucide-react";
import { LanguageSwitcher } from "@/components/ui/LanguageSwitcher";
import { PortalHelpDrawer } from "@/components/ui/PortalHelpDrawer";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { Toaster } from "@/components/ui/ToastProvider";
import { useAppLocale } from "@/i18n/LocaleProvider";

import { cn } from "@/lib/utils";
import { apiFetch, takeLogin } from "@/lib/api";
import type { AuthUser, Role } from "@/types/portal";

interface DashboardContextValue {
  user: AuthUser;
  refreshUser: () => Promise<void>;
}

const DashboardUserContext = createContext<DashboardContextValue | null>(null);

export function useDashboardUser() {
  const ctx = useContext(DashboardUserContext);
  if (!ctx) {
    throw new Error("useDashboardUser must be used within DashboardShell");
  }
  return ctx;
}

type NavGroup = "WORK" | "FINANCE" | "ADMIN";

interface NavItem {
  href: string;
  labelKey: string;
  labelFallback?: string;
  group: NavGroup;
  icon: React.ComponentType<{ className?: string }>;
  roles: Role[];
  requiredPermission?: string;
}

const ALL_ROLES: Role[] = [
  "DEPT_NODAL_OFFICER",
  "DEPT_APPROVING_AUTH",
  "CSP_PROVIDER",
  "MAHAIT_REVIEWER",
  "MAHAIT_FINANCE",
  "MAHAIT_ADMIN",
  "AUDITOR",
];

const DEPT_ROLES: Role[] = ["DEPT_NODAL_OFFICER", "DEPT_APPROVING_AUTH"];

const NAV_ITEMS: NavItem[] = [
  // WORK
  {
    href: "/dashboard",
    labelKey: "overview",
    group: "WORK",
    icon: LayoutDashboard,
    roles: ALL_ROLES,
  },
  {
    href: "/dashboard/onboarding",
    labelKey: "onboarding",
    group: "WORK",
    icon: Building2,
    roles: ["MAHAIT_ADMIN", "MAHAIT_REVIEWER"],
  },
  {
    href: "/dashboard/onboarding/projects",
    labelKey: "projects",
    labelFallback: "Projects",
    group: "WORK",
    icon: FolderKanban,
    roles: DEPT_ROLES,
  },
  {
    href: "/dashboard/onboarding/verification",
    labelKey: "approvals",
    labelFallback: "Approvals Queue",
    group: "WORK",
    icon: ShieldCheck,
    roles: ["DEPT_APPROVING_AUTH"],
  },
  {
    href: "/dashboard/onboarding/rate-cards",
    labelKey: "rateCards",
    labelFallback: "Rate Cards",
    group: "WORK",
    icon: FileSpreadsheet,
    roles: [...DEPT_ROLES, "CSP_PROVIDER"],
  },
  {
    href: "/dashboard/requisitions",
    labelKey: "requisitions",
    group: "WORK",
    icon: FileSpreadsheet,
    roles: ALL_ROLES,
  },
  {
    href: "/dashboard/operations",
    labelKey: "operations",
    group: "WORK",
    icon: Database,
    roles: [
      "CSP_PROVIDER",
      "DEPT_APPROVING_AUTH",
      "MAHAIT_REVIEWER",
      "MAHAIT_ADMIN",
    ],
    requiredPermission: "usage:submit",
  },
  // FINANCE
  {
    href: "/dashboard/payments",
    labelKey: "payments",
    group: "FINANCE",
    icon: CreditCard,
    roles: ALL_ROLES,
  },
  {
    href: "/dashboard/analytics",
    labelKey: "analytics",
    group: "FINANCE",
    icon: BarChart3,
    roles: ["MAHAIT_FINANCE", "MAHAIT_ADMIN", "DEPT_APPROVING_AUTH", "AUDITOR"],
    requiredPermission: "reports:read",
  },
  // ADMIN & OVERSIGHT
  {
    href: "/dashboard/office",
    labelKey: "office",
    group: "ADMIN",
    icon: Briefcase,
    roles: ["MAHAIT_ADMIN", "DEPT_APPROVING_AUTH", "AUDITOR"],
    requiredPermission: "office:read",
  },
  {
    href: "/dashboard/mapping",
    labelKey: "mapping",
    labelFallback: "Project Mapping",
    group: "ADMIN",
    icon: FolderKanban,
    roles: ["MAHAIT_ADMIN", "DEPT_APPROVING_AUTH", "AUDITOR"],
  },
  {
    href: "/dashboard/audit",
    labelKey: "audit",
    group: "ADMIN",
    icon: ShieldAlert,
    roles: [
      "MAHAIT_ADMIN",
      "MAHAIT_FINANCE",
      "DEPT_APPROVING_AUTH",
      "AUDITOR",
      "MAHAIT_REVIEWER",
    ],
    requiredPermission: "audit:read",
  },
  {
    href: "/dashboard/users",
    labelKey: "users",
    group: "ADMIN",
    icon: Users,
    roles: ["MAHAIT_ADMIN", "DEPT_APPROVING_AUTH", "CSP_PROVIDER"],
  },
  {
    href: "/dashboard/rbac",
    labelKey: "rbac",
    group: "ADMIN",
    icon: ShieldCheck,
    roles: ["MAHAIT_ADMIN", "DEPT_APPROVING_AUTH", "CSP_PROVIDER", "AUDITOR"],
  },
];

const NAV_GROUP_LABELS: Record<NavGroup, { en: string; mr: string }> = {
  WORK: { en: "Work", mr: "कामकाज" },
  FINANCE: { en: "Finance", mr: "वित्त" },
  ADMIN: { en: "Admin", mr: "प्रशासन" },
};

interface SubNavItem {
  href: string;
  label: string;
  labelMr: string;
  icon: React.ComponentType<{ className?: string }>;
  visible: (role: Role) => boolean;
}

const ONBOARDING_SUB_ITEMS: SubNavItem[] = [
  {
    href: "/dashboard/onboarding",
    label: "Overview",
    labelMr: "आढावा",
    icon: LayoutGrid,
    visible: () => true,
  },
  {
    href: "/dashboard/onboarding/departments",
    label: "Departments",
    labelMr: "विभाग",
    icon: Building2,
    visible: (r) => r === "MAHAIT_ADMIN" || r === "MAHAIT_REVIEWER",
  },
  {
    href: "/dashboard/onboarding/projects",
    label: "Projects",
    labelMr: "प्रकल्प",
    icon: FolderKanban,
    visible: (r) => r !== "CSP_PROVIDER",
  },
  {
    href: "/dashboard/onboarding/csps",
    label: "Cloud Providers",
    labelMr: "क्लाउड प्रदाता",
    icon: Cloud,
    visible: (r) => r === "MAHAIT_ADMIN" || r === "MAHAIT_REVIEWER",
  },
  {
    href: "/dashboard/onboarding/rate-cards",
    label: "Rate Cards",
    labelMr: "दरपत्रके",
    icon: FileSpreadsheet,
    visible: () => true,
  },
  {
    href: "/dashboard/onboarding/verification",
    label: "Approvals",
    labelMr: "मंजुरी रांग",
    icon: ShieldCheck,
    visible: (r) =>
      r === "MAHAIT_ADMIN" ||
      r === "MAHAIT_REVIEWER" ||
      r === "DEPT_APPROVING_AUTH",
  },
];

const SIDEBAR_PIN_KEY = "mahait_sidebar_pinned";

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const t = useTranslations();
  const { locale } = useAppLocale();
  const mr = locale === "mr";
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [logoutFailed, setLogoutFailed] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const profileMenuRef = React.useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!profileMenuOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (
        profileMenuRef.current &&
        !profileMenuRef.current.contains(event.target as Node)
      ) {
        setProfileMenuOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setProfileMenuOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [profileMenuOpen]);

  useEffect(() => {
    setProfileMenuOpen(false);
  }, [pathname]);
  useEffect(() => {
    if (!mobileOpen) return;
    const wide = window.matchMedia("(min-width: 1024px)");
    const close = () => setMobileOpen(false);
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    wide.addEventListener("change", close);
    document.addEventListener("keydown", escape);
    return () => {
      wide.removeEventListener("change", close);
      document.removeEventListener("keydown", escape);
    };
  }, [mobileOpen]);
  const [pinned, setPinned] = useState(true);
  const [hovered, setHovered] = useState(false);
  const hoverTimerRef = React.useRef<number | null>(null);
  const clearHoverTimer = () => {
    if (hoverTimerRef.current !== null) {
      window.clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
  };
  const handleSidebarEnter = () => {
    if (pinned) return;
    clearHoverTimer();
    hoverTimerRef.current = window.setTimeout(() => {
      setHovered(true);
    }, 110);
  };
  const handleSidebarLeave = () => {
    clearHoverTimer();
    hoverTimerRef.current = window.setTimeout(() => {
      setHovered(false);
    }, 200);
  };
  useEffect(() => () => clearHoverTimer(), []);
  const reduced = useReducedMotion();
  const mainRef = React.useRef<HTMLElement>(null);
  const [onboardingOpen, setOnboardingOpen] = useState(() =>
    pathname.startsWith("/dashboard/onboarding"),
  );

  useEffect(() => {
    if (pathname.startsWith("/dashboard/onboarding")) {
      setOnboardingOpen(true);
    }
    mainRef.current?.scrollTo({ top: 0 });
  }, [pathname]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const saved = window.localStorage.getItem(SIDEBAR_PIN_KEY);
      if (saved === "false") setPinned(false);
      else if (saved === "true") setPinned(true);
    }
  }, []);

  const togglePinned = () => {
    setPinned((prev) => {
      const next = !prev;
      if (typeof window !== "undefined") {
        window.localStorage.setItem(SIDEBAR_PIN_KEY, String(next));
      }
      return next;
    });
  };

  const isExpanded = pinned || hovered;

  const fetchUser = async () => {
    const signIn =
      "/login?next=" +
      encodeURIComponent(window.location.pathname + window.location.search);
    try {
      const res = await apiFetch("/api/auth/me", { cache: "no-store" });
      if (!res.ok) {
        router.replace(signIn);
        return;
      }
      const json = await res.json();
      if (!json.success || !json.data?.user) {
        router.replace(signIn);
        return;
      }
      setUser(json.data.user);
    } catch {
      router.replace(signIn);
    } finally {
      setLoading(false);
    }
  };

  const sessionStarted = React.useRef(false);
  useEffect(() => {
    if (sessionStarted.current) return;
    sessionStarted.current = true;
    const initial = takeLogin();
    if (initial) {
      setUser(initial);
      setLoading(false);
    } else void fetchUser();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleLogout = async () => {
    setLoggingOut(true);
    const result = await apiFetch("/api/auth/logout", { method: "POST" }).catch(
      () => null,
    );
    if (!result?.ok) {
      setLogoutFailed(true);
      setLoggingOut(false);
      return;
    }
    router.replace("/login");
  };

  if (loading) {
    return <DashboardShellSkeleton />;
  }

  if (!user) return null;

  const visibleNav = NAV_ITEMS.filter(
    (item) =>
      item.roles.includes(user.role) ||
      (item.requiredPermission &&
        (user.permissions ?? []).includes(item.requiredPermission))
  );
  const allowed = visibleNav.some(
    (item) =>
      item.href === pathname ||
      (item.href !== "/dashboard" && pathname.startsWith(`${item.href}/`))
  );

  return (
    <SessionQueries
      key={JSON.stringify([
        user.id,
        user.role,
        user.departmentId,
        user.cloudProviderId,
      ])}
      user={user}
      paths={visibleNav.map((n) => n.href)}
    >
      <DashboardUserContext.Provider value={{ user, refreshUser: fetchUser }}>
        <div className="workspace h-dvh overflow-hidden flex flex-col bg-white text-[#190e09]">
          <header className="shrink-0 z-30 h-15 bg-white border-b border-slate-300 text-[#140b07] px-3 sm:px-5 lg:px-8 flex items-center justify-between gap-2 sm:gap-3">
            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              {/* Mobile: merged brand icon + hamburger button to open sidebar */}
              <button
                type="button"
                onClick={() => {
                  setProfileMenuOpen(false);
                  setMobileOpen(!mobileOpen);
                }}
                className="lg:hidden inline-flex items-center gap-1.5 rounded-lg px-1.5 py-1.5 text-slate-700 hover:bg-slate-100 active:bg-slate-200/70 transition-colors cursor-pointer"
                aria-label="Toggle navigation menu"
                aria-expanded={mobileOpen}
              >
                {mobileOpen ? (
                  <X className="w-4 h-4 shrink-0" aria-hidden="true" />
                ) : (
                  <Menu className="w-4 h-4 shrink-0" aria-hidden="true" />
                )}
                <i className="brand-icon shrink-0" />
              </button>

              {/* Desktop: brand logo link */}
              <Link
                href="/dashboard"
                aria-label="MahaIT Cloud"
                onClick={() => setMobileOpen(false)}
                className="hidden lg:flex items-center gap-2.5 shrink-0"
              >
                <i className="brand-icon shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-bold text-[#190e09] leading-tight whitespace-nowrap">
                    MahaIT Cloud
                  </div>
                  <div className="text-[11px] font-medium text-[#b94700] leading-tight whitespace-nowrap">
                    {t("common.govtOfMaharashtra")}
                  </div>
                </div>
              </Link>
            </div>

            <div className="flex items-center justify-end gap-2 sm:gap-3 min-w-0 flex-1">
              <span className="hidden xl:inline-flex items-center text-xs font-medium text-slate-500 pr-2 border-r border-slate-200 whitespace-nowrap">
                {t(`roles.${user.role}`)}
              </span>

              {/* Unified Profile Tray (Desktop & Mobile): Profile, Guide, Help, Theme, Language & Logout */}
              <div ref={profileMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setProfileMenuOpen((v) => !v)}
                  aria-expanded={profileMenuOpen}
                  aria-haspopup="menu"
                  aria-label={mr ? "प्रोफाइल मेनू उघडा" : "Open profile menu"}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-2.5 py-1.5 min-h-[38px] max-w-[260px] transition-colors cursor-pointer"
                >
                  <UserCircle className="w-5 h-5 shrink-0 text-[#b94700]" aria-hidden="true" />
                  <span className="flex flex-col items-start min-w-0 text-left">
                    <span className="text-xs font-semibold text-[#190e09] leading-snug whitespace-nowrap max-w-[130px] sm:max-w-[180px] overflow-hidden text-ellipsis">
                      {user.name}
                    </span>
                    <span className="hidden sm:block text-[11px] text-slate-500 leading-tight whitespace-nowrap max-w-[180px] overflow-hidden text-ellipsis">
                      {user.email}
                    </span>
                  </span>
                  <ChevronDown
                    className={cn(
                      "w-3.5 h-3.5 shrink-0 text-slate-500 transition-transform",
                      profileMenuOpen && "rotate-180",
                    )}
                    aria-hidden="true"
                  />
                </button>

                <AnimatePresence>
                  {profileMenuOpen && (
                    <motion.div
                      role="menu"
                      initial={{ opacity: 0, y: -6, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -6, scale: 0.98 }}
                      transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                      className="absolute right-0 mt-2 w-72 max-w-[calc(100vw-1.5rem)] rounded-xl border border-slate-200 bg-white shadow-xl z-50 overflow-hidden"
                    >
                      <div className="px-3.5 py-3 bg-[#faf9f7] border-b border-slate-200/80 space-y-0.5">
                        <div className="text-xs font-bold text-[#190e09] leading-snug break-words">
                          {user.name}
                        </div>
                        <div className="text-[11px] text-slate-500 leading-snug break-all">
                          {user.email}
                        </div>
                        <div className="pt-1 text-[10px] font-bold uppercase tracking-wider text-[#b94700] leading-snug break-words">
                          {t(`roles.${user.role}`)}
                        </div>
                      </div>

                      <div className="p-1.5 space-y-0.5">
                        <Link
                          href="/dashboard/profile"
                          role="menuitem"
                          onClick={() => setProfileMenuOpen(false)}
                          className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-semibold text-[#190e09] hover:bg-slate-100 transition-colors"
                        >
                          <UserCircle className="w-4 h-4 shrink-0 text-slate-500" aria-hidden="true" />
                          <span>{t("nav.profile")}</span>
                        </Link>
                        <Link
                          href="/dashboard/guide"
                          role="menuitem"
                          onClick={() => setProfileMenuOpen(false)}
                          className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-semibold text-[#190e09] hover:bg-slate-100 transition-colors"
                        >
                          <Compass className="w-4 h-4 shrink-0 text-[#b94700]" aria-hidden="true" />
                          <span>{mr ? "मार्गदर्शक" : "Guide"}</span>
                        </Link>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setProfileMenuOpen(false);
                            setHelpOpen(true);
                          }}
                          className="w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-semibold text-[#190e09] hover:bg-slate-100 transition-colors cursor-pointer text-left"
                        >
                          <HelpCircle className="w-4 h-4 shrink-0 text-[#b94700]" aria-hidden="true" />
                          <span>{mr ? "सूचना व मदत" : "Instructions & Help"}</span>
                        </button>
                      </div>

                      <div className="px-3.5 py-2.5 border-t border-slate-200/80 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-slate-600">
                            {mr ? "थीम" : "Theme"}
                          </span>
                          <ThemeToggle />
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-slate-600">
                            {mr ? "भाषा" : "Language"}
                          </span>
                          <LanguageSwitcher variant="light" />
                        </div>
                      </div>

                      <div className="p-1.5 border-t border-slate-200/80">
                        <button
                          type="button"
                          role="menuitem"
                          disabled={loggingOut}
                          onClick={() => {
                            setProfileMenuOpen(false);
                            void handleLogout();
                          }}
                          className="w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-60 transition-colors cursor-pointer text-left"
                        >
                          <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span>{t("common.logout")}</span>
                        </button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </header>
          {logoutFailed && (
            <p role="alert" className="p-3 text-center bg-red-50 text-red-900">
              Sign-out failed. Please retry. / साइन आउट अयशस्वी. पुन्हा प्रयत्न करा.
            </p>
          )}
          {/* Body: Fixed Liquid Glass Sidebar + Independent Scrollable Main */}
          <div className="flex-1 min-h-0 flex relative overflow-hidden">
            {/* Mobile Backdrop */}
            <AnimatePresence>
              {mobileOpen && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  onClick={() => setMobileOpen(false)}
                  className="fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-xs lg:hidden"
                />
              )}
            </AnimatePresence>

            {/* Desktop Smooth Auto-Collapsible Sidebar (68px -> 272px on hover or pin) */}
            <motion.aside
              initial={false}
              animate={{ width: isExpanded ? 272 : 68 }}
              transition={{ duration: 0.36, ease: [0.25, 0.1, 0.25, 1] }}
              onMouseEnter={handleSidebarEnter}
              onMouseLeave={handleSidebarLeave}
              className="hidden lg:flex flex-col justify-between shrink-0 h-full bg-[#faf9f7] border-r border-slate-200 py-3 px-2.5 overflow-y-auto overflow-x-hidden select-none z-20"
            >
              <div className="space-y-3">
                {/* Pin Toggle Row */}
                <div className="flex h-8 items-center justify-between px-2">
                  <span
                    className={cn(
                      "text-[10px] font-bold uppercase tracking-wider text-slate-400 whitespace-nowrap transition-opacity duration-200",
                      isExpanded ? "opacity-100" : "opacity-0 pointer-events-none",
                    )}
                  >
                    {t("common.dashboard")}
                  </span>
                  <button
                    type="button"
                    onClick={togglePinned}
                    title={
                      pinned
                        ? t("common.collapseSidebar")
                        : t("common.expandSidebar")
                    }
                    aria-label={
                      pinned
                        ? t("common.collapseSidebar")
                        : t("common.expandSidebar")
                    }
                    className={cn(
                      "p-1.5 rounded-lg transition-colors cursor-pointer shrink-0",
                      pinned
                        ? "bg-[#b94700]/15 text-[#b94700]"
                        : "text-slate-400 hover:text-[#190e09] hover:bg-slate-200/60",
                    )}
                  >
                    {pinned ? (
                      <Pin className="w-4 h-4" />
                    ) : (
                      <PinOff className="w-4 h-4" />
                    )}
                  </button>
                </div>

                <nav className="space-y-0.5">
                  {visibleNav.map((item, idx) => {
                    const prevGroup = idx > 0 ? visibleNav[idx - 1].group : null;
                    const isNewGroup = item.group !== prevGroup;
                    const Icon = item.icon;
                    const isOnboarding = item.href === "/dashboard/onboarding";
                    const itemLabel = item.labelFallback ?? t(`nav.${item.labelKey}`);
                    const active =
                      item.href === "/dashboard"
                        ? pathname === "/dashboard"
                        : pathname.startsWith(item.href);
                    const subItems = isOnboarding
                      ? ONBOARDING_SUB_ITEMS.filter((s) => s.visible(user.role))
                      : [];
                    return (
                      <div key={item.href} className="space-y-0.5">
                        {isNewGroup && (
                          <div
                            className={cn(
                              "flex h-6 items-end px-3 pb-1 whitespace-nowrap",
                              idx > 0 && "mt-2 border-t border-slate-200/70 pt-2",
                            )}
                          >
                            <span
                              className={cn(
                                "text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400 transition-opacity duration-200",
                                isExpanded ? "opacity-100" : "opacity-0",
                              )}
                            >
                              {mr
                                ? NAV_GROUP_LABELS[item.group].mr
                                : NAV_GROUP_LABELS[item.group].en}
                            </span>
                          </div>
                        )}
                        <div
                          className={cn(
                            "relative flex h-10 items-center rounded-lg transition-colors overflow-hidden",
                            active
                              ? "text-white"
                              : "text-slate-700 hover:bg-slate-200/70 hover:text-[#140b07]",
                          )}
                        >
                          {active && (
                            <motion.span
                              layoutId="sidebarActivePill"
                              transition={{
                                duration: 0.22,
                                ease: [0.22, 1, 0.36, 1],
                              }}
                              className="absolute inset-0 rounded-lg bg-[#140b07] border-l-[3px] border-l-[#fe6b02]"
                            />
                          )}
                          <Link
                            href={item.href}
                            prefetch={true}
                            title={!isExpanded ? itemLabel : undefined}
                            className="relative z-10 flex-1 flex h-10 items-center gap-3 pl-3.5 pr-2 text-sm font-medium min-w-0 whitespace-nowrap overflow-hidden"
                          >
                            <Icon className="w-[18px] h-[18px] shrink-0" />
                            <span
                              className={cn(
                                "truncate transition-opacity duration-200",
                                isExpanded ? "opacity-100" : "opacity-0",
                              )}
                            >
                              {itemLabel}
                            </span>
                          </Link>
                          {isOnboarding && (
                            <button
                              type="button"
                              aria-label="Toggle onboarding submenu"
                              aria-expanded={onboardingOpen}
                              onClick={() => setOnboardingOpen((v) => !v)}
                              className={cn(
                                "relative z-10 mr-1.5 p-1 rounded-md hover:bg-black/10 cursor-pointer shrink-0 transition-opacity duration-200",
                                isExpanded
                                  ? "opacity-100"
                                  : "opacity-0 pointer-events-none",
                              )}
                            >
                              <ChevronDown
                                className={cn(
                                  "w-3.5 h-3.5 transition-transform duration-200",
                                  onboardingOpen && "rotate-180",
                                )}
                              />
                            </button>
                          )}
                        </div>
                        {isOnboarding && isExpanded && onboardingOpen && (
                          <div className="ml-5 pl-3 border-l border-slate-200 space-y-0.5 py-0.5 overflow-hidden">
                            {subItems.map((sub) => {
                              const SubIcon = sub.icon;
                              const subActive = pathname === sub.href;
                              return (
                                <Link
                                  key={sub.href}
                                  href={sub.href}
                                  prefetch={true}
                                  className={cn(
                                    "flex h-8 items-center gap-2.5 px-2.5 rounded-md text-xs font-medium whitespace-nowrap overflow-hidden transition-colors",
                                    subActive
                                      ? "bg-orange-50 text-[#b94700] font-semibold"
                                      : "text-slate-600 hover:bg-slate-200/50 hover:text-[#190e09]",
                                  )}
                                >
                                  <SubIcon className="w-3.5 h-3.5 shrink-0" />
                                  <span className="truncate">
                                    {mr ? sub.labelMr : sub.label}
                                  </span>
                                </Link>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </nav>
              </div>

              {/* Compact Bottom Role Badge & Sign Out */}
              <div className="space-y-2 pt-3 border-t border-slate-200/70">
                <div
                  className={cn(
                    "rounded-xl bg-slate-100 border border-slate-200/80 text-[#190e09] transition-all overflow-hidden",
                    isExpanded
                      ? "p-3 space-y-1"
                      : "p-2 flex items-center justify-center",
                  )}
                >
                  {isExpanded ? (
                    <>
                      <div className="text-[#b94700] uppercase tracking-wider text-[10px] font-bold">
                        {t("dashboard.roleBadge")}
                      </div>
                      <div className="font-bold text-xs text-[#190e09] leading-snug break-words">
                        {t(`roles.${user.role}`)}
                      </div>
                      {user.department && (
                        <div className="text-slate-600 text-[11px] font-medium leading-snug break-words">
                          {user.department.code} · {user.department.name}
                        </div>
                      )}
                      {user.cloudProvider && (
                        <div className="text-emerald-700 text-[11px] font-medium leading-snug break-words">
                          {user.cloudProvider.code} · {user.cloudProvider.name}
                        </div>
                      )}
                    </>
                  ) : (
                    <span
                      title={t(`roles.${user.role}`)}
                      className="text-[10px] font-extrabold tracking-tight text-[#b94700]"
                    >
                      {user.role.slice(0, 3)}
                    </span>
                  )}
                </div>

                <motion.button
                  type="button"
                  whileTap={{ scale: 0.98 }}
                  aria-label={t("common.logout")}
                  title={!isExpanded ? t("common.logout") : undefined}
                  disabled={loggingOut}
                  onClick={handleLogout}
                  className={cn(
                    "w-full flex min-h-11 items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold text-rose-700 bg-rose-50/70 border border-rose-200/70 hover:bg-rose-600 hover:border-rose-600 hover:text-white disabled:opacity-60 transition-colors cursor-pointer",
                    !isExpanded && "justify-center px-0",
                  )}
                >
                  <LogOut className="w-4 h-4 shrink-0" />
                  {isExpanded && (
                    <span className="leading-snug break-words">{t("common.logout")}</span>
                  )}
                </motion.button>
              </div>
            </motion.aside>

            {/* Mobile Slide-Over Liquid Glass Drawer */}
            <AnimatePresence>
              {mobileOpen && (
                <motion.aside
                  initial={{ x: "-100%" }}
                  animate={{ x: 0 }}
                  exit={{ x: "-100%" }}
                  transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                  className="fixed inset-y-0 left-0 z-50 w-80 max-w-[90vw] overflow-y-auto overscroll-contain gap-4 bg-white/95 backdrop-blur-2xl border-r border-slate-200 py-4 px-3 flex flex-col justify-between lg:hidden shadow-xl"
                >
                  <div className="space-y-4">
                    <div className="flex items-center justify-between px-1 pb-3 border-b border-slate-200/80">
                      <Link
                        href="/dashboard"
                        onClick={() => setMobileOpen(false)}
                        className="flex items-center gap-2.5 min-w-0"
                      >
                        <i className="brand-icon shrink-0" />
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-[#190e09] leading-tight">
                            MahaIT Cloud
                          </div>
                          <div className="text-[11px] font-medium text-[#b94700] leading-tight">
                            {t("common.govtOfMaharashtra")}
                          </div>
                        </div>
                      </Link>
                      <button
                        type="button"
                        onClick={() => setMobileOpen(false)}
                        className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer min-w-[44px] min-h-[44px] flex items-center justify-center"
                        aria-label="Close navigation menu"
                      >
                        <X className="w-5 h-5" />
                      </button>
                    </div>
                    <nav className="space-y-1.5">
                      {visibleNav.map((item) => {
                        const Icon = item.icon;
                        const isOnboarding =
                          item.href === "/dashboard/onboarding";
                        const active =
                          item.href === "/dashboard"
                            ? pathname === "/dashboard"
                            : pathname.startsWith(item.href);
                        const subItems = isOnboarding
                          ? ONBOARDING_SUB_ITEMS.filter((s) =>
                              s.visible(user.role),
                            )
                          : [];
                        return (
                          <div key={item.href} className="space-y-1">
                            <div
                              className={cn(
                                "flex items-center rounded-[2px] transition-colors",
                                active
                                  ? "bg-[#140b07] border-l-[3px] border-l-[#fe6b02] text-white"
                                  : "text-slate-700 hover:bg-slate-200/70 hover:text-[#140b07]",
                              )}
                            >
                              <Link
                                href={item.href}
                                prefetch={true}
                                onClick={() => setMobileOpen(false)}
                                className="flex-1 flex min-h-11 items-center gap-3 px-3 py-2.5 text-sm font-semibold min-w-0"
                              >
                                <Icon className="w-4 h-4 shrink-0" />
                                <span className="leading-snug break-words min-w-0">
                                  {t(`nav.${item.labelKey}`)}
                                </span>
                              </Link>
                              {isOnboarding && (
                                <button
                                  type="button"
                                  aria-label="Toggle onboarding submenu"
                                  aria-expanded={onboardingOpen}
                                  onClick={() => setOnboardingOpen((v) => !v)}
                                  className="mr-1.5 p-2 rounded-lg hover:bg-black/10 cursor-pointer shrink-0 min-w-[40px] min-h-[40px] flex items-center justify-center"
                                >
                                  <ChevronDown
                                    className={cn(
                                      "w-4 h-4 transition-transform",
                                      onboardingOpen && "rotate-180",
                                    )}
                                  />
                                </button>
                              )}
                            </div>
                            {isOnboarding && onboardingOpen && (
                              <div className="ml-4 pl-3 border-l border-slate-200 space-y-0.5 py-0.5">
                                {subItems.map((sub) => {
                                  const SubIcon = sub.icon;
                                  const subActive = pathname === sub.href;
                                  return (
                                    <Link
                                      key={sub.href}
                                      href={sub.href}
                                      prefetch={true}
                                      onClick={() => setMobileOpen(false)}
                                      className={cn(
                                        "flex min-h-10 items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors",
                                        subActive
                                          ? "bg-orange-50 text-[#b94700] font-semibold"
                                          : "text-slate-600 hover:bg-slate-100 hover:text-[#190e09]",
                                      )}
                                    >
                                      <SubIcon className="w-3.5 h-3.5 shrink-0" />
                                      <span>{mr ? sub.labelMr : sub.label}</span>
                                    </Link>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </nav>
                  </div>
                  <div className="space-y-2.5 pt-3 border-t border-slate-200/80">
                    <div className="rounded-xl bg-slate-100 border border-slate-200/80 text-[#190e09] p-3.5 text-xs space-y-1">
                      <div className="text-[#b94700] uppercase tracking-wider text-[10px] font-bold">
                        {t("dashboard.roleBadge")}
                      </div>
                      <div className="font-bold leading-snug break-words">
                        {t(`roles.${user.role}`)}
                      </div>
                      {user.department && (
                        <div className="text-slate-600 text-[11px] font-medium leading-snug break-words">
                          {user.department.code} · {user.department.name}
                        </div>
                      )}
                      {user.cloudProvider && (
                        <div className="text-emerald-700 text-[11px] font-medium leading-snug break-words">
                          {user.cloudProvider.code} · {user.cloudProvider.name}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      aria-label={t("common.logout")}
                      disabled={loggingOut}
                      onClick={() => {
                        setMobileOpen(false);
                        void handleLogout();
                      }}
                      className="w-full flex min-h-11 items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-sm font-semibold text-rose-700 bg-rose-50 border border-rose-200 hover:bg-rose-600 hover:border-rose-600 hover:text-white disabled:opacity-60 transition-colors cursor-pointer"
                    >
                      <LogOut className="w-4 h-4 shrink-0" />
                      <span>{t("common.logout")}</span>
                    </button>
                  </div>
                </motion.aside>
              )}
            </AnimatePresence>

            {/* Independent Scrollable Main Content (NO Footer After Login) */}
            <main
              ref={mainRef}
              inert={mobileOpen}
              className="flex-1 min-w-0 overflow-y-auto px-4 sm:px-5 lg:px-6 py-4 sm:py-5"
            >
              <div className="w-full">
                <motion.div
                  key={pathname}
                  initial={reduced ? false : { opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{
                    duration: reduced ? 0 : 0.18,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                >
                  {allowed ? (
                    children
                  ) : (
                    <div className="p-8">
                      <h1 className="text-2xl">{t("common.portalShort")}</h1>
                      <p className="my-4">{t("dashboard.roleRestricted")}</p>
                      <Link className="pill orange" href="/dashboard">
                        {t("common.dashboard")}
                      </Link>
                    </div>
                  )}
                </motion.div>
              </div>
            </main>
          </div>
          <PortalHelpDrawer
            open={helpOpen}
            onClose={() => setHelpOpen(false)}
            role={user.role}
          />
          <Toaster />
        </div>
      </DashboardUserContext.Provider>
    </SessionQueries>
  );
}
