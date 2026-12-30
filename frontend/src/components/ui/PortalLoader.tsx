"use client";

import React, { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

interface PortalLoaderProps {
  label?: string;
  size?: "sm" | "md" | "lg";
  fullScreen?: boolean;
  className?: string;
}

function BrandMark({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 36 36"
      aria-hidden="true"
      className={cn("shrink-0", className)}
    >
      <path
        fill="#fe6b02"
        fillRule="evenodd"
        d="M0 16Q0 0 16 0h8v12h12v8q0 16-16 16h-8V24H0zm10-6c0 10 6 16 16 16 0-10-6-16-16-16"
      />
    </svg>
  );
}

export function PortalLoader({
  label,
  size = "md",
  fullScreen = false,
  className,
}: PortalLoaderProps) {
  const t = useTranslations("common");

  const ringSizes = {
    sm: "w-6 h-6 border-2",
    md: "w-11 h-11 border-[2.5px]",
    lg: "w-14 h-14 border-[3px]",
  };

  const markSizes = {
    sm: "w-2.5 h-2.5",
    md: "w-5 h-5",
    lg: "w-6 h-6",
  };

  const content = (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "flex flex-col items-center justify-center gap-3.5 px-4",
        fullScreen ? "min-h-dvh w-full portal-loader-surface" : "py-12",
        className,
      )}
    >
      <div className="relative flex items-center justify-center shrink-0">
        <div
          aria-hidden="true"
          className={cn(
            "portal-refresh-ring rounded-full shrink-0",
            ringSizes[size],
          )}
        />
        <BrandMark
          className={cn("absolute portal-refresh-mark", markSizes[size])}
        />
      </div>
      <div className="flex flex-col items-center gap-1 text-center">
        {fullScreen && (
          <span className="portal-loader-title text-sm font-bold tracking-tight">
            MahaIT Cloud
          </span>
        )}
        <span className="portal-loader-label text-xs sm:text-sm font-medium">
          {label ?? t("loading")}
        </span>
      </div>
    </div>
  );

  return content;
}

type LoaderPhase = "loading" | "exiting" | "done";

const MIN_VISIBLE_MS = 380;
const MAX_WAIT_MS = 1800;
const FADE_OUT_MS = 280;

/**
 * Full-viewport loader displayed immediately on initial load and browser refresh.
 * Lives in RootLayout so it does not interrupt fast client-side route transitions.
 */
export function PortalRefreshLoader() {
  const t = useTranslations("common");
  const [phase, setPhase] = useState<LoaderPhase>("loading");

  useEffect(() => {
    let cancelled = false;
    let minTimer: number | undefined;
    let maxTimer: number | undefined;
    let exitTimer: number | undefined;

    const startTime = performance.now();

    const beginExit = () => {
      if (cancelled) return;
      cancelled = true;
      window.removeEventListener("load", onWindowLoad);
      if (minTimer !== undefined) window.clearTimeout(minTimer);
      if (maxTimer !== undefined) window.clearTimeout(maxTimer);
      setPhase("exiting");
      exitTimer = window.setTimeout(() => {
        setPhase("done");
      }, FADE_OUT_MS);
    };

    const scheduleExit = () => {
      const elapsed = performance.now() - startTime;
      const remaining = Math.max(0, MIN_VISIBLE_MS - elapsed);
      if (remaining === 0) {
        beginExit();
      } else {
        minTimer = window.setTimeout(beginExit, remaining);
      }
    };

    const onWindowLoad = () => scheduleExit();

    if (document.readyState === "complete") {
      scheduleExit();
    } else {
      window.addEventListener("load", onWindowLoad, { once: true });
      maxTimer = window.setTimeout(beginExit, MAX_WAIT_MS);
    }

    return () => {
      cancelled = true;
      window.removeEventListener("load", onWindowLoad);
      if (minTimer !== undefined) window.clearTimeout(minTimer);
      if (maxTimer !== undefined) window.clearTimeout(maxTimer);
      if (exitTimer !== undefined) window.clearTimeout(exitTimer);
    };
  }, []);

  if (phase === "done") return null;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-hidden={phase === "exiting"}
      data-state={phase}
      className="portal-refresh-loader"
    >
      <div className="portal-refresh-track" aria-hidden="true">
        <div className="portal-refresh-bar" />
      </div>

      <div className="flex flex-col items-center gap-4 px-6 text-center">
        <div className="relative flex h-16 w-16 shrink-0 items-center justify-center">
          <div
            aria-hidden="true"
            className="portal-refresh-ring absolute inset-0 rounded-full border-[3px]"
          />
          <BrandMark className="portal-refresh-mark relative h-7 w-7" />
        </div>

        <div className="space-y-1">
          <div className="portal-loader-title text-base font-bold tracking-tight">
            MahaIT Cloud
          </div>
          <div className="portal-loader-label text-xs font-medium">
            {t("govtOfMaharashtra")} · {t("loading")}
          </div>
        </div>
      </div>
    </div>
  );
}
