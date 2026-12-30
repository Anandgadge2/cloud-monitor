"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  X,
  XCircle,
} from "lucide-react";

export type ToastType = "success" | "error" | "warning" | "info";

export interface ToastItem {
  id: number;
  type: ToastType;
  text: string;
}

type Listener = (items: ToastItem[]) => void;

let nextId = 1;
let items: ToastItem[] = [];
const listeners = new Set<Listener>();

function emit() {
  const snapshot = [...items];
  listeners.forEach((fn) => fn(snapshot));
}

export function dismissToast(id: number) {
  items = items.filter((t) => t.id !== id);
  emit();
}

export function toast(input: {
  type?: ToastType;
  text: string;
  durationMs?: number;
}) {
  const id = nextId++;
  const type = input.type ?? "info";
  const duration = input.durationMs ?? (type === "error" ? 5500 : 4000);
  items = [...items.slice(-4), { id, type, text: input.text }];
  emit();
  if (typeof window !== "undefined" && duration > 0) {
    window.setTimeout(() => dismissToast(id), duration);
  }
  return id;
}

const STYLES: Record<
  ToastType,
  { wrap: string; icon: React.ComponentType<{ className?: string }>; iconColor: string }
> = {
  success: {
    wrap: "portal-toast-success border-emerald-200 bg-emerald-50 text-emerald-900",
    icon: CheckCircle2,
    iconColor: "text-emerald-600",
  },
  error: {
    wrap: "portal-toast-error border-rose-200 bg-rose-50 text-rose-900",
    icon: XCircle,
    iconColor: "text-rose-600",
  },
  warning: {
    wrap: "portal-toast-warning border-amber-200 bg-amber-50 text-amber-950",
    icon: AlertTriangle,
    iconColor: "text-amber-600",
  },
  info: {
    wrap: "portal-toast-info border-slate-200 bg-white text-slate-900",
    icon: Info,
    iconColor: "text-blue-600",
  },
};

export function useToastFeedback(): readonly [
  { type: ToastType; text: string } | null,
  (next: { type: ToastType; text: string } | null) => void,
] {
  const setFeedback = useCallback(
    (next: { type: ToastType; text: string } | null) => {
      if (next?.text) toast({ type: next.type, text: next.text });
    },
    [],
  );
  return [null, setFeedback];
}

export function Toaster() {
  const [list, setList] = useState<ToastItem[]>(items);

  useEffect(() => {
    listeners.add(setList);
    return () => {
      listeners.delete(setList);
    };
  }, []);

  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      className="fixed top-20 right-4 z-[100] flex flex-col gap-2.5 w-[min(380px,calc(100vw-2rem))] pointer-events-none"
    >
      <AnimatePresence initial={false}>
        {list.map((t) => {
          const style = STYLES[t.type];
          const Icon = style.icon;
          return (
            <motion.div
              key={t.id}
              role="status"
              initial={{ opacity: 0, x: 24, scale: 0.96 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 24, scale: 0.96 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className={`pointer-events-auto flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm font-medium shadow-lg ${style.wrap}`}
            >
              <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${style.iconColor}`} />
              <span className="flex-1 leading-snug break-words">{t.text}</span>
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => dismissToast(t.id)}
                className="rounded p-0.5 opacity-60 hover:opacity-100 hover:bg-black/5 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
