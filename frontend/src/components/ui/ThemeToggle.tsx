"use client";

import React from "react";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "@/components/providers/ThemeProvider";
import { useAppLocale } from "@/i18n/LocaleProvider";
import { cn } from "@/lib/utils";

export function ThemeToggle({
  variant = "light",
  compact = false,
  className,
}: {
  variant?: "light" | "dark";
  compact?: boolean;
  className?: string;
}) {
  const { theme, toggleTheme } = useTheme();
  const { locale } = useAppLocale();
  const mr = locale === "mr";
  const isDark = theme === "dark";

  const label = isDark
    ? mr
      ? "लाइट मोड चालू करा"
      : "Switch to light theme"
    : mr
      ? "डार्क मोड चालू करा"
      : "Switch to dark theme";

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={label}
      aria-pressed={isDark}
      title={label}
      className={cn(
        "inline-flex items-center justify-center gap-1.5 rounded-[2px] border text-xs font-semibold transition-colors cursor-pointer shrink-0",
        compact ? "h-8 w-8 p-0" : "h-8 px-2.5",
        variant === "dark"
          ? "border-white/25 bg-white/10 text-white hover:bg-white/20"
          : "border-slate-300 bg-slate-100 text-slate-700 hover:border-[#b94700] hover:text-[#b94700]",
        className,
      )}
    >
      {isDark ? (
        <Sun className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      ) : (
        <Moon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      )}
      {!compact && (
        <span className="hidden sm:inline whitespace-nowrap">
          {isDark ? (mr ? "लाइट" : "Light") : mr ? "डार्क" : "Dark"}
        </span>
      )}
    </button>
  );
}
