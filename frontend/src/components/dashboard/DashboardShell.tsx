"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  Building2,
  CreditCard,
  FileSpreadsheet,
  Landmark,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  ShieldAlert,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { LanguageSwitcher } from "@/components/ui/LanguageSwitcher";
import { RoleBadge } from "@/components/ui/StatusBadge";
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

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const t = useTranslations();
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);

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
    await apiFetch("/api/auth/logout", { method: "POST" }).catch(() => null);
    router.replace("/login");
    router.refresh();
  };

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 text-slate-600 gap-3">
        <Loader2 className="w-7 h-7 animate-spin text-sky-600" />
        <span className="text-sm font-medium">{t("common.loading")}</span>
      </div>
    );
  }

  if (!user) return null;

  const visibleNav = NAV_ITEMS.filter((item) => item.roles.includes(user.role));

  return (
    <DashboardUserContext.Provider value={{ user, refreshUser: fetchUser }}>
      <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
        {/* GIGW Tricolor Accent */}
        <div className="h-1 w-full bg-gradient-to-r from-[#FF9933] via-white to-[#138808]" />

        {/* Top Header */}
        <header className="sticky top-0 z-30 h-16 bg-white border-b border-slate-200 px-4 lg:px-6 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(!mobileOpen)}
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
              aria-label="Toggle menu"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
            <Link href="/dashboard" className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-700 to-indigo-700 flex items-center justify-center text-white shadow-sm">
                <Landmark className="w-5 h-5" />
              </div>
              <div className="hidden sm:block">
                <div className="text-sm font-bold text-slate-900 leading-tight">
                  {t("common.portalShort")}
                </div>
                <div className="text-[11px] text-slate-500">
                  {t("common.govtOfMaharashtra")}
                </div>
              </div>
            </Link>
          </div>

          <div className="flex items-center gap-3">
            <LanguageSwitcher variant="light" />
            <div className="hidden md:flex flex-col items-end">
              <span className="text-xs font-semibold text-slate-900">
                {user.name}
              </span>
              <span className="text-[11px] text-slate-500">{user.email}</span>
            </div>
            <RoleBadge role={user.role} light />
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 text-xs font-semibold text-slate-700 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t("common.logout")}</span>
            </button>
          </div>
        </header>

        <div className="flex-1 flex relative">
          {/* Sidebar (Light Government Theme) */}
          <aside
            className={cn(
              "fixed inset-y-0 left-0 z-20 w-64 bg-white border-r border-slate-200 text-slate-700 pt-20 lg:pt-6 pb-6 px-3 flex flex-col justify-between transition-transform lg:static lg:translate-x-0 shadow-xs",
              mobileOpen ? "translate-x-0" : "-translate-x-full"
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
                    className={cn(
                      "flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-all",
                      active
                        ? "bg-blue-700 text-white shadow-sm shadow-blue-700/20"
                        : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                    )}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{t(`nav.${item.labelKey}`)}</span>
                  </Link>
                );
              })}
            </nav>

            <div className="mt-6 rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-xs space-y-1.5">
              <div className="text-slate-400 uppercase tracking-wider text-[10px] font-bold">
                {t("dashboard.roleBadge")}
              </div>
              <div className="font-bold text-slate-900">
                {t(`roles.${user.role}`)}
              </div>
              {user.department && (
                <div className="text-blue-700 font-medium truncate">
                  {user.department.code} · {user.department.name}
                </div>
              )}
              {user.cloudProvider && (
                <div className="text-emerald-700 font-medium truncate">
                  {user.cloudProvider.code} · {user.cloudProvider.name}
                </div>
              )}
            </div>
          </aside>

          {/* Main Content */}
          <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full">
            <AnimatePresence mode="wait">
              <motion.div
                key={pathname}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              >
                {children}
              </motion.div>
            </AnimatePresence>
          </main>
        </div>
      </div>
    </DashboardUserContext.Provider>
  );
}
