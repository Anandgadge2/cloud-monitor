"use client";

import React from "react";
import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

const TAB_SPRING = {
  type: "spring" as const,
  stiffness: 520,
  damping: 40,
  mass: 0.7,
};

const PANEL_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export interface SmoothTabItem<T extends string> {
  key: T;
  label: React.ReactNode;
  icon?: React.ComponentType<{ className?: string }>;
  title?: string;
}

export function SmoothTabs<T extends string>({
  tabs,
  activeKey,
  onChange,
  layoutId,
  variant = "pill",
  className,
}: {
  tabs: ReadonlyArray<SmoothTabItem<T>>;
  activeKey: T;
  onChange: (key: T) => void;
  layoutId: string;
  variant?: "pill" | "underline" | "segmented" | "tray";
  className?: string;
}) {
  const reduced = useReducedMotion();

  if (variant === "underline") {
    return (
      <div
        role="tablist"
        className={cn("flex border-b border-slate-200 gap-6", className)}
      >
        {tabs.map((tab) => {
          const isActive = tab.key === activeKey;
          const Icon = tab.icon;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              title={tab.title}
              onClick={() => onChange(tab.key)}
              className={cn(
                "relative inline-flex items-center gap-2 pb-3 text-sm font-semibold transition-colors duration-200 cursor-pointer",
                isActive
                  ? "text-[#0f295c]"
                  : "text-slate-500 hover:text-slate-800",
              )}
            >
              {Icon && <Icon className="w-4 h-4" aria-hidden="true" />}
              <span>{tab.label}</span>
              {isActive && (
                <motion.span
                  layoutId={layoutId}
                  transition={reduced ? { duration: 0 } : TAB_SPRING}
                  className="absolute left-0 right-0 -bottom-px h-0.5 rounded-full bg-[#0f295c]"
                />
              )}
            </button>
          );
        })}
      </div>
    );
  }

  if (variant === "segmented") {
    return (
      <div
        role="tablist"
        className={cn(
          "inline-flex rounded-xl border border-slate-200 p-0.5 bg-slate-50",
          className,
        )}
      >
        {tabs.map((tab) => {
          const isActive = tab.key === activeKey;
          const Icon = tab.icon;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              title={tab.title}
              onClick={() => onChange(tab.key)}
              className={cn(
                "relative inline-flex items-center justify-center p-1.5 rounded-lg transition-colors duration-200 cursor-pointer",
                isActive
                  ? "text-[#190e09]"
                  : "text-slate-500 hover:text-slate-800",
              )}
            >
              {isActive && (
                <motion.span
                  layoutId={layoutId}
                  transition={reduced ? { duration: 0 } : TAB_SPRING}
                  className="absolute inset-0 rounded-lg bg-white shadow-xs"
                />
              )}
              <span className="relative z-10 inline-flex items-center gap-1.5">
                {Icon && <Icon className="w-4 h-4" aria-hidden="true" />}
                {tab.label && <span>{tab.label}</span>}
              </span>
            </button>
          );
        })}
      </div>
    );
  }

  if (variant === "tray") {
    return (
      <div
        role="tablist"
        className={cn(
          "inline-flex flex-wrap items-center gap-1 rounded-xl border border-slate-200/90 bg-slate-100/90 p-1",
          className,
        )}
      >
        {tabs.map((tab) => {
          const isActive = tab.key === activeKey;
          const Icon = tab.icon;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              title={tab.title}
              onClick={() => onChange(tab.key)}
              className={cn(
                "relative inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b94700]",
                isActive
                  ? "text-white"
                  : "text-slate-600 hover:text-[#190e09]",
              )}
            >
              {isActive && (
                <motion.span
                  layoutId={layoutId}
                  transition={reduced ? { duration: 0 } : TAB_SPRING}
                  className="absolute inset-0 rounded-lg bg-[#190e09] shadow-xs"
                />
              )}
              <span className="relative z-10 inline-flex items-center gap-2">
                {Icon && (
                  <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                )}
                <span>{tab.label}</span>
              </span>
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div
      role="tablist"
      className={cn(
        "flex flex-wrap gap-2 border-b border-slate-200 pb-3",
        className,
      )}
    >
      {tabs.map((tab) => {
        const isActive = tab.key === activeKey;
        const Icon = tab.icon;
        return (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={isActive}
            title={tab.title}
            onClick={() => onChange(tab.key)}
            className={cn(
              "relative inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-colors duration-200 cursor-pointer border",
              isActive
                ? "text-white border-transparent"
                : "bg-white border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900",
            )}
          >
            {isActive && (
              <motion.span
                layoutId={layoutId}
                transition={reduced ? { duration: 0 } : TAB_SPRING}
                className="absolute -inset-px rounded-xl bg-[#190e09] shadow-sm"
              />
            )}
            <span className="relative z-10 inline-flex items-center gap-2">
              {Icon && <Icon className="w-4 h-4" aria-hidden="true" />}
              <span>{tab.label}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function SmoothTabPanel({
  panelKey,
  children,
  className,
}: {
  panelKey: string;
  children: React.ReactNode;
  className?: string;
}) {
  const reduced = useReducedMotion();

  return (
    <motion.div
      key={panelKey}
      role="tabpanel"
      initial={reduced ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reduced ? 0 : 0.18, ease: PANEL_EASE }}
      className={cn("will-change-[opacity,transform]", className)}
    >
      {children}
    </motion.div>
  );
}
