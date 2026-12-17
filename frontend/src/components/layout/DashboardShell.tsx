"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { AnimatePresence, motion } from "framer-motion";
import {
  Building2,
  CreditCard,
  FileSpreadsheet,
  Landmark,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  ShieldAlert,
  X,
} from "lucide-react";
import { LanguageSwitcher } from "@/components/ui/LanguageSwitcher";
import { RoleBadge } from "@/components/ui/StatusBadge";
import { PortalLoader } from "@/components/ui/PortalLoader";
import { PortalFooter } from "@/components/layout/PortalFooter";
import { cn } from "@/lib/utils";
import { apiFetch } from "@/lib/api";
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
    roles: [
      "DEPT_NODAL_OFFICER",
      "DEPT_APPROVING_AUTH",
      "CSP_PROVIDER",
      "MAHAIT_ADMIN",
      "MAHAIT_REVIEWER",
      "AUDITOR",
    ],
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
    href: "/dashboard/payments",
    labelKey: "payments",
    icon: CreditCard,
    roles: [
      "DEPT_NODAL_OFFICER",
      "DEPT_APPROVING_AUTH",
      "CSP_PROVIDER",
      "MAHAIT_FINANCE",
      "MAHAIT_ADMIN",
      "AUDITOR",
    ],
  },
  {
    href: "/dashboard/audit",
    labelKey: "audit",
    icon: ShieldAlert,
    roles: [
      "MAHAIT_ADMIN",
      "MAHAIT_FINANCE",
      "AUDITOR",
      "DEPT_APPROVING_AUTH",
    ],
  },
];

const SIDEBAR_STORAGE_KEY = "mahait_sidebar_collapsed";

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const t = useTranslations();
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [loggingOut, setLoggingOut] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const saved = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
      if (saved === "true") setCollapsed(true);
    }
  }, []);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      if (typeof window !== "undefined") {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
      }
      return next;
    });
  };

  const fetchUser = async () => {
    try {
      const res = await apiFetch("/api/auth/me", { cache: "no-store" });
      if (!res.ok) {
        router.replace("/login");
        return;
      }
      const json = await res.json();
      if (!json.success || !json.data?.user) {
        router.replace("/login");
        return;
      }
      setUser(json.data.user);
    } catch {
      router.replace("/login");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUser();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleLogout = async () => {
    setLoggingOut(true);
    await apiFetch("/api/auth/logout", { method: "POST" }).catch(() => null);
    router.replace("/login");
    router.refresh();
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F3F6FA]">
        <PortalLoader size="lg" label={t("common.verifyingSession")} />
      </div>
    );
  }

  if (!user) return null;

  const visibleNav = NAV_ITEMS.filter((item) => item.roles.includes(user.role));

  return (
    <DashboardUserContext.Provider value={{ user, refreshUser: fetchUser }}>
      <div className="min-h-screen flex flex-col bg-[#F3F6FA] text-[#043959] overflow-x-hidden">
        {/* GIGW Tricolor Accent */}
        <div className="h-1 w-full bg-gradient-to-r from-[#FF9933] via-white to-[#138808]" />

        {/* Deep Marine #043959 Top Header */}
        <header className="sticky top-0 z-30 h-16 bg-[#043959] border-b border-white/10 text-white px-3 sm:px-4 lg:px-6 flex items-center justify-between gap-2 shadow-sm">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(!mobileOpen)}
              className="lg:hidden p-2 rounded-lg text-slate-200 hover:bg-white/10 cursor-pointer"
              aria-label="Toggle navigation menu"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>

            <button
              type="button"
              onClick={toggleCollapsed}
              className="hidden lg:inline-flex p-2 rounded-lg text-slate-200 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              aria-label={collapsed ? t("common.expandSidebar") : t("common.collapseSidebar")}
              title={collapsed ? t("common.expandSidebar") : t("common.collapseSidebar")}
            >
              {collapsed ? (
                <PanelLeftOpen className="w-4 h-4" />
              ) : (
                <PanelLeftClose className="w-4 h-4" />
              )}
            </button>

            <Link href="/dashboard" className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#00B388] flex items-center justify-center text-white shadow-sm shrink-0">
                <Landmark className="w-5 h-5" />
              </div>
              <div className="hidden sm:block min-w-0">
                <div className="text-sm font-bold text-white leading-tight truncate">
                  {t("common.portalShort")}
                </div>
                <div className="text-[11px] text-[#38BDF8] truncate">
                  {t("common.govtOfMaharashtra")}
                </div>
              </div>
            </Link>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <LanguageSwitcher variant="dark" />
            <div className="hidden md:flex flex-col items-end">
              <span className="text-xs font-semibold text-white">
                {user.name}
              </span>
              <span className="text-[11px] text-slate-300">{user.email}</span>
            </div>
            <RoleBadge role={user.role} className="hidden sm:inline-flex" />
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              disabled={loggingOut}
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/20 hover:bg-rose-500 hover:border-rose-400 disabled:opacity-60 text-xs font-semibold text-white transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t("common.logout")}</span>
            </motion.button>
          </div>
        </header>

        <div className="flex-1 flex relative min-w-0">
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

          {/* Collapsible Sidebar (#043959 / #00B388 active states) */}
          <aside
            className={cn(
              "fixed inset-y-0 left-0 z-20 bg-white border-r border-slate-200 text-[#043959] pt-20 lg:pt-5 pb-6 px-3 flex flex-col justify-between transition-all duration-200 ease-out lg:static lg:translate-x-0 shadow-sm lg:shadow-none shrink-0",
              collapsed ? "lg:w-20" : "w-64",
              mobileOpen ? "translate-x-0 w-64" : "-translate-x-full"
            )}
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
                    onClick={() => setMobileOpen(false)}
                    title={collapsed ? t(`nav.${item.labelKey}`) : undefined}
                    className={cn(
                      "flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition-all",
                      collapsed && "lg:justify-center lg:px-2",
                      active
                        ? "bg-[#00B388] text-white shadow-sm shadow-[#00B388]/25"
                        : "text-slate-600 hover:bg-[#F3F6FA] hover:text-[#043959]"
                    )}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className={cn("truncate", collapsed && "lg:hidden")}>
                      {t(`nav.${item.labelKey}`)}
                    </span>
                  </Link>
                );
              })}
            </nav>

            {!collapsed && (
              <div className="mt-6 rounded-xl bg-[#043959] text-white p-3.5 text-xs space-y-1.5 shadow-sm">
                <div className="text-[#00B388] uppercase tracking-wider text-[10px] font-bold">
                  {t("dashboard.roleBadge")}
                </div>
                <div className="font-bold text-white">
                  {t(`roles.${user.role}`)}
                </div>
                {user.department && (
                  <div className="text-[#38BDF8] font-medium truncate">
                    {user.department.code} · {user.department.name}
                  </div>
                )}
                {user.cloudProvider && (
                  <div className="text-emerald-300 font-medium truncate">
                    {user.cloudProvider.code} · {user.cloudProvider.name}
                  </div>
                )}
              </div>
            )}
          </aside>

          {/* Main Content + Footer */}
          <div className="flex-1 min-w-0 flex flex-col">
            <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full">
              <AnimatePresence mode="wait">
                <motion.div
                  key={pathname}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                >
                  {children}
                </motion.div>
              </AnimatePresence>
            </main>
            <PortalFooter compact />
          </div>
        </div>
      </div>
    </DashboardUserContext.Provider>
  );
}
