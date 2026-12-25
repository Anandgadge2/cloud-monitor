"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Building2,
  ChevronRight,
  Cloud,
  FileSpreadsheet,
  FolderKanban,
  LayoutGrid,
  ShieldCheck,
} from "lucide-react";
import { useDashboardUser } from "@/components/layout/DashboardShell";
import { apiFetch } from "@/lib/api";

export async function apiJson<T>(
  input: string,
  init: RequestInit = {},
): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const res = await apiFetch(input, { ...init, headers });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.success) {
    throw new Error(json.error || `Request failed (${res.status})`);
  }
  return json.data as T;
}

interface SubNavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  visible: (role: string) => boolean;
}

const SUB_NAV: SubNavItem[] = [
  {
    href: "/dashboard/onboarding",
    label: "Overview",
    icon: LayoutGrid,
    visible: () => true,
  },
  {
    href: "/dashboard/onboarding/departments",
    label: "Departments",
    icon: Building2,
    visible: (r) => r !== "CSP_PROVIDER",
  },
  {
    href: "/dashboard/onboarding/projects",
    label: "Projects",
    icon: FolderKanban,
    visible: (r) => r !== "CSP_PROVIDER",
  },
  {
    href: "/dashboard/onboarding/csps",
    label: "Cloud Providers",
    icon: Cloud,
    visible: () => true,
  },
  {
    href: "/dashboard/onboarding/rate-cards",
    label: "Rate Cards",
    icon: FileSpreadsheet,
    visible: () => true,
  },
  {
    href: "/dashboard/onboarding/verification",
    label: "Approvals",
    icon: ShieldCheck,
    visible: (r) => r === "MAHAIT_ADMIN" || r === "MAHAIT_REVIEWER",
  },
];

export function OnboardingHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle: string;
  actions?: React.ReactNode;
}) {
  const pathname = usePathname();
  const { user } = useDashboardUser();
  const items = SUB_NAV.filter((i) => i.visible(user.role));
  const isHub = pathname === "/dashboard/onboarding";

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          {!isHub && (
            <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 mb-1.5">
              <Link
                href="/dashboard/onboarding"
                className="hover:text-[#0f295c] transition-colors"
              >
                Onboarding
              </Link>
              <ChevronRight className="w-3.5 h-3.5" />
              <span className="text-slate-800">{title}</span>
            </div>
          )}
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {title}
          </h1>
          <p className="text-sm text-slate-600 mt-1 max-w-2xl">{subtitle}</p>
        </div>
        {actions && <div className="flex flex-wrap gap-2 shrink-0">{actions}</div>}
      </div>

      <nav
        aria-label="Onboarding sections"
        className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-slate-200"
      >
        {items.map((item) => {
          const active = pathname === item.href;
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-t-lg px-3.5 py-2.5 text-xs font-semibold border-b-2 transition-colors ${
                active
                  ? "border-[#0f295c] text-[#0f295c] bg-white"
                  : "border-transparent text-slate-500 hover:text-slate-900 hover:bg-white/60"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {item.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
