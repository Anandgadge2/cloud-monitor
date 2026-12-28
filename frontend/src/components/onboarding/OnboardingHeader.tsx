"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft, ChevronRight } from "lucide-react";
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
    let message = json.error || `Request failed (${res.status})`;
    if (json.details && typeof json.details === "object") {
      const parts: string[] = [];
      for (const [key, val] of Object.entries(json.details)) {
        if (Array.isArray(val) && val.length > 0) {
          parts.push(
            key === "_root" ? val.join(", ") : `${key}: ${val.join(", ")}`,
          );
        }
      }
      if (parts.length > 0) {
        message = `${message} — ${parts.join(" | ")}`;
      }
    }
    throw new Error(message);
  }
  return json.data as T;
}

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
  const isHub = pathname === "/dashboard/onboarding";

  return (
    <div className="pb-4 border-b border-slate-200/80">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          {!isHub && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-slate-500 mb-2">
              <Link
                href="/dashboard/onboarding"
                className="inline-flex items-center gap-1 hover:text-[#b94700] transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Onboarding
              </Link>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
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
    </div>
  );
}
