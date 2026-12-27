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
        "inline-flex items-center gap-0.5 rounded-[2px] p-0.5 text-xs font-semibold border transition-colors",
        variant === "dark"
          ? "bg-white/10 border-white/25 text-white"
          : "bg-slate-100 border-slate-300 text-slate-700",
        className
      )}
    >
      <Globe className="w-3.5 h-3.5 ml-1.5 mr-1 opacity-80" />
      <motion.button
        type="button"
        whileTap={{ scale: 0.96 }}
        onClick={() => setLocale("en")}
        className={cn(
          "px-2.5 py-1 rounded-[1px] transition-all cursor-pointer",
          locale === "en"
            ? "bg-[#b94700] text-white"
            : variant === "dark"
              ? "text-slate-200 hover:text-white"
              : "text-slate-600 hover:text-slate-900"
        )}
      >
        EN
      </motion.button>
      <motion.button
        type="button"
        whileTap={{ scale: 0.96 }}
        onClick={() => setLocale("mr")}
        className={cn(
          "px-2.5 py-1 rounded-[1px] transition-all cursor-pointer",
          locale === "mr"
            ? "bg-[#140b07] text-white"
            : variant === "dark"
              ? "text-slate-200 hover:text-white"
              : "text-slate-600 hover:text-slate-900"
        )}
      >
        मराठी
      </motion.button>
    </div>
  );
}
