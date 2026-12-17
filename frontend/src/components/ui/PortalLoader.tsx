"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

interface PortalLoaderProps {
  label?: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}

export function PortalLoader({
  label,
  size = "md",
  className,
}: PortalLoaderProps) {
  const t = useTranslations("common");

  const ringSizes = {
    sm: "w-5 h-5 border-2",
    md: "w-8 h-8 border-[3px]",
    lg: "w-11 h-11 border-4",
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "flex flex-col items-center justify-center py-12 px-4 gap-3 text-slate-600",
        className
      )}
    >
      <div className="relative flex items-center justify-center">
        <div
          className={cn(
            "rounded-full border-slate-200 border-t-blue-700 border-r-indigo-600 animate-spin",
            ringSizes[size]
          )}
        />
      </div>
      <span className="text-xs sm:text-sm font-medium text-slate-600">
        {label ?? t("loading")}
      </span>
    </div>
  );
}
