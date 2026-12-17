"use client";

import React from "react";
import { Globe } from "lucide-react";
import { motion } from "framer-motion";
import { useAppLocale } from "@/i18n/LocaleProvider";
import { cn } from "@/lib/utils";

interface LanguageSwitcherProps {
  variant?: "dark" | "light";
  className?: string;
}

export function LanguageSwitcher({
  variant = "light",
  className,
}: LanguageSwitcherProps) {
  const { locale, setLocale } = useAppLocale();

  return (
    <div
      role="group"
      aria-label="Language Switcher"
      className={cn(
        "inline-flex items-center gap-1 rounded-full p-1 text-xs font-semibold border transition-colors",
        variant === "dark"
          ? "bg-slate-900/70 border-slate-700 text-slate-200"
          : "bg-slate-100 border-slate-200 text-slate-700",
        className
      )}
    >
      <Globe className="w-3.5 h-3.5 ml-1.5 opacity-70" />
      <motion.button
        type="button"
        whileTap={{ scale: 0.95 }}
        onClick={() => setLocale("en")}
        className={cn(
          "px-2.5 py-1 rounded-full transition-all cursor-pointer",
          locale === "en"
            ? "bg-blue-700 text-white shadow-sm"
            : variant === "dark"
              ? "text-slate-300 hover:text-white"
              : "text-slate-600 hover:text-slate-900"
        )}
      >
        EN
      </motion.button>
      <motion.button
        type="button"
        whileTap={{ scale: 0.95 }}
        onClick={() => setLocale("mr")}
        className={cn(
          "px-2.5 py-1 rounded-full transition-all cursor-pointer",
          locale === "mr"
            ? "bg-amber-600 text-white shadow-sm"
            : variant === "dark"
              ? "text-slate-300 hover:text-white"
              : "text-slate-600 hover:text-slate-900"
        )}
      >
        मराठी
      </motion.button>
    </div>
  );
}
