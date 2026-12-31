"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Bell,
  CheckCheck,
  CreditCard,
  Info,
  Loader2,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useAppLocale } from "@/i18n/LocaleProvider";
import type { Role } from "@/types/portal";

interface NotificationItem {
  id: string;
  type: string;
  title: string;
  message: string;
  link?: string | null;
  isRead: boolean;
  createdAt: string;
}

function relativeTime(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return "Just now";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

function TypeIcon({ type }: { type: string }) {
  switch (type) {
    case "SECURITY":
      return <ShieldAlert className="w-4 h-4 text-rose-500 shrink-0" />;
    case "ALERT":
      return <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />;
    case "FINANCE":
      return <CreditCard className="w-4 h-4 text-emerald-500 shrink-0" />;
    case "APPROVAL":
      return <ShieldCheck className="w-4 h-4 text-[#b94700] shrink-0" />;
    default:
      return <Info className="w-4 h-4 text-slate-400 shrink-0" />;
  }
}

export function NotificationBell({ role }: { role: Role }) {
  const { locale } = useAppLocale();
  const mr = locale === "mr";
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scanMsg, setScanMsg] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const canScan =
    role === "MAHAIT_ADMIN" ||
    role === "MAHAIT_FINANCE" ||
    role === "MAHAIT_REVIEWER";

  const fetchNotifications = useCallback(async () => {
    try {
      const res = await apiFetch("/api/notifications?limit=20", { cache: "no-store" });
      if (!res.ok) return;
      const json = await res.json().catch(() => null);
      if (json?.success && json?.data) {
        setItems(json.data.notifications ?? []);
        setUnreadCount(Number(json.data.unreadCount ?? 0));
      }
    } catch {
      // silent background refresh
    }
  }, []);

  useEffect(() => {
    void fetchNotifications();
    const timer = window.setInterval(() => {
      if (!document.hidden) void fetchNotifications();
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [fetchNotifications]);

  useEffect(() => {
    if (!open) return;
    void fetchNotifications();
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, fetchNotifications]);

  const markRead = async (id: string) => {
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
    setUnreadCount((c) => Math.max(0, c - 1));
    await apiFetch(`/api/notifications/${encodeURIComponent(id)}/read`, {
      method: "PATCH",
    }).catch(() => undefined);
  };

  const markAllRead = async () => {
    setLoading(true);
    try {
      const res = await apiFetch("/api/notifications/read-all", { method: "POST" });
      if (res.ok) {
        setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
        setUnreadCount(0);
      }
    } finally {
      setLoading(false);
    }
  };

  const runAlertScan = async () => {
    setScanning(true);
    setScanMsg(null);
    try {
      const res = await apiFetch("/api/notifications/scan-alerts", { method: "POST" });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.success && json?.data) {
        setScanMsg(
          `Found ${json.data.overdueInvoices} overdue, ${json.data.expiringProviders} expiring CSP, ${json.data.budgetAlerts} budget alerts.`
        );
        await fetchNotifications();
      } else {
        setScanMsg(json?.error || "Scan failed");
      }
    } finally {
      setScanning(false);
    }
  };

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={mr ? "सूचना" : "Notifications"}
        aria-expanded={open}
        className="relative inline-flex items-center justify-center w-9 h-9 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#b94700] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl z-50 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800">
            <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {mr ? "सूचना" : "Notifications"}
              {unreadCount > 0 && (
                <span className="ml-2 text-[11px] font-medium text-[#b94700]">
                  {unreadCount} {mr ? "नवीन" : "unread"}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              {canScan && (
                <button
                  type="button"
                  onClick={runAlertScan}
                  disabled={scanning}
                  title="Scan overdue invoices, expiring agreements & budget alerts"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                >
                  {scanning ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <RefreshCw className="w-3 h-3" />
                  )}
                  Scan
                </button>
              )}
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={markAllRead}
                  disabled={loading}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-[#b94700] hover:bg-orange-50 dark:hover:bg-orange-950/30 cursor-pointer disabled:opacity-50"
                >
                  <CheckCheck className="w-3 h-3" />
                  {mr ? "सर्व वाचले" : "Mark all"}
                </button>
              )}
            </div>
          </div>

          {scanMsg && (
            <div className="px-4 py-2 text-[11px] bg-orange-50 dark:bg-orange-950/30 text-orange-900 dark:text-orange-200 border-b border-orange-200/70 dark:border-orange-900/50">
              {scanMsg}
            </div>
          )}

          <div className="max-h-96 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
            {items.length === 0 ? (
              <div className="px-4 py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                {mr ? "कोणत्याही सूचना नाहीत." : "You're all caught up — no notifications yet."}
              </div>
            ) : (
              items.map((n) => {
                const body = (
                  <div
                    className={`flex items-start gap-3 px-4 py-3 text-left transition-colors ${
                      n.isRead
                        ? "bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/70"
                        : "bg-orange-50/50 dark:bg-orange-950/20 hover:bg-orange-50 dark:hover:bg-orange-950/35"
                    }`}
                  >
                    <div className="mt-0.5">
                      <TypeIcon type={n.type} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                          {n.title}
                        </p>
                        <span className="text-[10px] text-slate-400 shrink-0 tabular-nums">
                          {relativeTime(n.createdAt)}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 line-clamp-2">
                        {n.message}
                      </p>
                    </div>
                    {!n.isRead && (
                      <span className="w-2 h-2 rounded-full bg-[#b94700] shrink-0 mt-1.5" />
                    )}
                  </div>
                );
                return n.link ? (
                  <Link
                    key={n.id}
                    href={n.link}
                    onClick={() => {
                      if (!n.isRead) void markRead(n.id);
                      setOpen(false);
                    }}
                    className="block"
                  >
                    {body}
                  </Link>
                ) : (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => {
                      if (!n.isRead) void markRead(n.id);
                    }}
                    className="block w-full cursor-pointer"
                  >
                    {body}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
