"use client";
import { useEffect } from "react";
import { MotionConfig, useReducedMotion } from "framer-motion";
import { usePathname } from "next/navigation";
import Lenis from "lenis";

export function SmoothScrollProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const reduced = useReducedMotion();
  const dashboard = usePathname().startsWith("/dashboard");
  useEffect(() => {
    if (dashboard || reduced) return;
    const scroll = new Lenis({
      duration: 1.05,
      autoRaf: true,
      anchors: true,
      allowNestedScroll: true,
    });
    return () => scroll.destroy();
  }, [dashboard, reduced]);
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
