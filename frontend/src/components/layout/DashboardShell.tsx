"use client";

import { currentDemo, demoAccounts } from "@/lib/demo";
import React, { createContext, useContext, useEffect, useState } from "react";
import Link from "next/link";
import {
  SessionQueries,
  RowsPlaceholder,
} from "@/components/dashboard/queries";
import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { AnimatePresence, motion } from "framer-motion";
import {
  Briefcase,
  Users,
  Database,
  BarChart3,
  Building2,
  CreditCard,
  FileSpreadsheet,
  LayoutDashboard,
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
import { RoleBadge } from "@/components/ui/StatusBadge";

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

interface NavItem {
  href: string;
  labelKey: string;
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

const NAV_ITEMS: NavItem[] = [
  {
    href: "/dashboard",
    labelKey: "overview",
    icon: LayoutDashboard,
    roles: ALL_ROLES,
  },
  {
    href: "/dashboard/onboarding",
    labelKey: "onboarding",
    icon: Building2,
    roles: ALL_ROLES,
  },
  {
    href: "/dashboard/requisitions",
    labelKey: "requisitions",
    icon: FileSpreadsheet,
    roles: [
      "DEPT_NODAL_OFFICER",
      "DEPT_APPROVING_AUTH",
      "CSP_PROVIDER",
      "MAHAIT_REVIEWER",
      "MAHAIT_FINANCE",
      "MAHAIT_ADMIN",
      "AUDITOR",
    ],
  },
  {
    href: "/dashboard/operations",
    labelKey: "operations",
    icon: Database,
    roles: ALL_ROLES,
  },
  {
    href: "/dashboard/payments",
    labelKey: "payments",
    icon: CreditCard,
    roles: ALL_ROLES,
  },
  {
    href: "/dashboard/audit",
    labelKey: "audit",
    icon: ShieldAlert,
    roles: ["MAHAIT_ADMIN", "MAHAIT_FINANCE", "AUDITOR", "MAHAIT_REVIEWER"],
  },
  {
    href: "/dashboard/analytics",
    labelKey: "analytics",
    icon: BarChart3,
    roles: ALL_ROLES,
  },
  {
    href: "/dashboard/office",
    labelKey: "office",
    icon: Briefcase,
    roles: [
      "MAHAIT_ADMIN",
      "MAHAIT_REVIEWER",
      "MAHAIT_FINANCE",
      "AUDITOR",
      "DEPT_APPROVING_AUTH",
      "DEPT_NODAL_OFFICER",
    ],
  },
  {
    href: "/dashboard/users",
    labelKey: "users",
    icon: Users,
    roles: ["MAHAIT_ADMIN"],
  },
  {
    href: "/dashboard/rbac",
    labelKey: "rbac",
    icon: ShieldCheck,
    roles: ["MAHAIT_ADMIN", "AUDITOR"],
    requiredPermission: "rbac:read",
  },
  {
    href: "/dashboard/profile",
    labelKey: "profile",
    icon: UserCircle,
    roles: ALL_ROLES,
  },
];

const SIDEBAR_PIN_KEY = "mahait_sidebar_pinned";

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const t = useTranslations();
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [logoutFailed, setLogoutFailed] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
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
  const [pinned, setPinned] = useState(false);
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const saved = window.localStorage.getItem(SIDEBAR_PIN_KEY);
      if (saved === "true") setPinned(true);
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
    return (
      <div className="h-screen flex items-center justify-center bg-[#f3f3f3]">
        <div className="w-full max-w-5xl px-6">
          <RowsPlaceholder rows={4} />
        </div>
      </div>
    );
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
        <div className="workspace h-dvh overflow-hidden flex flex-col bg-[#f3f3f3] text-[#190e09]">
          <header className="shrink-0 z-30 h-16 bg-[#190e09] border-b border-white/10 text-white px-3 sm:px-4 lg:px-6 flex items-center justify-between gap-2 shadow-sm">
            <div className="flex items-center gap-2 sm:gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileOpen(!mobileOpen)}
                className="lg:hidden p-2 rounded-lg text-slate-200 hover:bg-white/10 cursor-pointer"
                aria-label="Toggle navigation menu"
                aria-expanded={mobileOpen}
              >
                {mobileOpen ? (
                  <X className="w-5 h-5" />
                ) : (
                  <Menu className="w-5 h-5" />
                )}
              </button>

              <Link
                href="/dashboard"
                aria-label="MahaIT Cloud"
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-2.5 min-w-0"
              >
                <i className="brand-icon" />
                <div className="hidden sm:block min-w-0">
                  <div className="text-sm font-bold text-white leading-tight truncate">
                    MahaIT Cloud
                  </div>
                  <div className="text-[11px] text-[#ffb37b] truncate">
                    {t("common.govtOfMaharashtra")}
                  </div>
                </div>
              </Link>
            </div>

            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              <LanguageSwitcher variant="dark" />
              <Link
                href="/dashboard/profile"
                className="hidden md:flex flex-col items-end hover:opacity-85 transition-opacity"
                title={t("nav.profile")}
              >
                <span className="text-xs font-semibold text-white">
                  {user.name}
                </span>
                <span className="text-[11px] text-slate-300">{user.email}</span>
              </Link>
              <RoleBadge role={user.role} className="hidden sm:inline-flex" />
              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                aria-label={t("common.logout")}
                disabled={loggingOut}
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/20 hover:bg-rose-500 hover:border-rose-400 disabled:opacity-60 text-xs font-semibold text-white transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{t("common.logout")}</span>
              </motion.button>
            </div>
          </header>
          {logoutFailed && (
            <p role="alert" className="p-3 text-center bg-red-50 text-red-900">
              Sign-out failed. Please retry. / साइन आउट अयशस्वी. पुन्हा प्रयत्न करा.
            </p>
          )}

          {user.id.startsWith("demo-") && (
            <div className="bg-orange-100 text-orange-950 py-1 px-4 text-center text-sm">
              <select
                aria-label="Demo role"
                className="max-w-full p-1 font-semibold"
                value={user.role}
                onChange={(e) => {
                  const next = currentDemo()?.switchRole(
                    e.target.value as Role,
                  );
                  if (next) {
                    setMobileOpen(false);
                    setUser(next);
                    router.replace("/dashboard");
                  }
                }}
              >
                {Object.keys(demoAccounts).map((role) => (
                  <option key={role} value={role}>
                    {t("roles." + role)}
                  </option>
                ))}
              </select>{" "}
              {t("dashboard.demoNotice")}
            </div>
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
                  className="fixed inset-0 z-20 bg-slate-900/40 backdrop-blur-xs lg:hidden"
                />
              )}
            </AnimatePresence>

            {/* Desktop Liquid Glass Auto-Collapsible Sidebar (76px -> 260px on hover or pin) */}
            <motion.aside
              initial={false}
              animate={{ width: isExpanded ? 260 : 76 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              onMouseEnter={() => setHovered(true)}
              onMouseLeave={() => setHovered(false)}
              className="hidden lg:flex flex-col justify-between shrink-0 h-full bg-white/75 backdrop-blur-2xl border-r border-white/60 shadow-[4px_0_24px_rgba(4,57,89,0.06)] py-4 px-3 overflow-y-auto select-none z-20"
            >
              <div className="space-y-4">
                {/* Pin Toggle Row */}
                <div
                  className={cn(
                    "flex items-center",
                    isExpanded ? "justify-between px-2" : "justify-center",
                  )}
                >
                  {isExpanded && (
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 whitespace-nowrap">
                      {t("common.dashboard")}
                    </span>
                  )}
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
                      "p-1.5 rounded-lg transition-colors cursor-pointer",
                      pinned
                        ? "bg-[#b94700]/15 text-[#b94700]"
                        : "text-slate-400 hover:text-[#190e09] hover:bg-slate-100/80",
                    )}
                  >
                    {pinned ? (
                      <Pin className="w-4 h-4" />
                    ) : (
                      <PinOff className="w-4 h-4" />
                    )}
                  </button>
                </div>

                <nav className="space-y-1.5">
                  {visibleNav.map((item) => {
                    const Icon = item.icon;
                    const active =
                      item.href === "/dashboard"
                        ? pathname === "/dashboard"
                        : pathname.startsWith(item.href);
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        prefetch={true}
                        title={
                          !isExpanded ? t(`nav.${item.labelKey}`) : undefined
                        }
                        className={cn(
                          "relative flex min-h-11 items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap",
                          !isExpanded && "justify-center px-0",
                          active
                            ? "text-white"
                            : "text-slate-600 hover:bg-[#f3f3f3]/90 hover:text-[#190e09]",
                        )}
                      >
                        {active && (
                          <motion.span
                            layoutId="sidebarActivePill"
                            transition={{
                              duration: 0.25,
                              ease: [0.22, 1, 0.36, 1],
                            }}
                            className="absolute inset-0 rounded-xl bg-[#b64700] shadow-sm shadow-[#b94700]/25"
                          />
                        )}
                        <Icon className="w-4 h-4 shrink-0 relative z-10" />
                        {isExpanded && (
                          <span className="truncate relative z-10">
                            {t(`nav.${item.labelKey}`)}
                          </span>
                        )}
                      </Link>
                    );
                  })}
                </nav>
              </div>

              {/* Compact Bottom Role Badge */}
              <div
                className={cn(
                  "rounded-xl bg-[#190e09] text-white transition-all overflow-hidden",
                  isExpanded
                    ? "p-3.5 space-y-1"
                    : "p-2.5 flex items-center justify-center",
                )}
              >
                {isExpanded ? (
                  <>
                    <div className="text-[#ffb37b] uppercase tracking-wider text-[10px] font-bold">
                      {t("dashboard.roleBadge")}
                    </div>
                    <div className="font-bold text-xs text-white truncate">
                      {t(`roles.${user.role}`)}
                    </div>
                    {user.department && (
                      <div className="text-[#ffb37b] text-[11px] font-medium truncate">
                        {user.department.code} · {user.department.name}
                      </div>
                    )}
                    {user.cloudProvider && (
                      <div className="text-emerald-300 text-[11px] font-medium truncate">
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
            </motion.aside>

            {/* Mobile Slide-Over Liquid Glass Drawer */}
            <AnimatePresence>
              {mobileOpen && (
                <motion.aside
                  initial={{ x: "-100%" }}
                  animate={{ x: 0 }}
                  exit={{ x: "-100%" }}
                  transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                  className="fixed inset-y-0 left-0 z-20 w-80 max-w-[90vw] overflow-y-auto overscroll-contain gap-5 bg-white/95 backdrop-blur-2xl border-r border-slate-200 pt-20 pb-6 px-3 flex flex-col justify-between lg:hidden shadow-xl"
                >
                  <nav className="space-y-1.5">
                    {visibleNav.map((item) => {
                      const Icon = item.icon;
                      const active =
                        item.href === "/dashboard"
                          ? pathname === "/dashboard"
                          : pathname.startsWith(item.href);
                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          prefetch={true}
                          onClick={() => setMobileOpen(false)}
                          className={cn(
                            "flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors",
                            active
                              ? "bg-[#b64700] text-white shadow-sm"
                              : "text-slate-600 hover:bg-[#f3f3f3] hover:text-[#190e09]",
                          )}
                        >
                          <Icon className="w-4 h-4 shrink-0" />
                          <span>{t(`nav.${item.labelKey}`)}</span>
                        </Link>
                      );
                    })}
                  </nav>
                  <div className="rounded-xl bg-[#190e09] text-white p-3.5 text-xs space-y-1">
                    <div className="text-[#ffb37b] uppercase tracking-wider text-[10px] font-bold">
                      {t("dashboard.roleBadge")}
                    </div>
                    <div className="font-bold">{t(`roles.${user.role}`)}</div>
                  </div>
                </motion.aside>
              )}
            </AnimatePresence>

            {/* Independent Scrollable Main Content (NO Footer After Login) */}
            <main
              key={pathname}
              inert={mobileOpen}
              className="flex-1 min-w-0 overflow-y-auto p-4 sm:p-6 lg:p-8"
            >
              <div className="max-w-7xl mx-auto w-full">
                <div key={pathname}>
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
                </div>
              </div>
            </main>
          </div>
        </div>
      </DashboardUserContext.Provider>
    </SessionQueries>
  );
}
