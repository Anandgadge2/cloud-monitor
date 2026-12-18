"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  Eye,
  EyeOff,
  KeyRound,
  Landmark,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { LanguageSwitcher } from "@/components/ui/LanguageSwitcher";
import { apiFetch } from "@/lib/api";
import type { Role } from "@/types/portal";

const DEMO_USERS: Array<{ role: Role; email: string; accent: string }> = [
  { role: "DEPT_NODAL_OFFICER", email: "nodal@mahait.gov.in", accent: "border-l-amber-500" },
  { role: "DEPT_APPROVING_AUTH", email: "approving@mahait.gov.in", accent: "border-l-orange-500" },
  { role: "CSP_PROVIDER", email: "csp@cloudpartner.in", accent: "border-l-[#00A884]" },
  { role: "MAHAIT_REVIEWER", email: "reviewer@mahait.gov.in", accent: "border-l-sky-600" },
  { role: "MAHAIT_FINANCE", email: "finance@mahait.gov.in", accent: "border-l-indigo-600" },
  { role: "MAHAIT_ADMIN", email: "admin@mahait.gov.in", accent: "border-l-purple-600" },
  { role: "AUDITOR", email: "auditor@mahait.gov.in", accent: "border-l-slate-600" },
];

const DEMO_PASSWORD = "Password@123";

export default function LoginPage() {
  const t = useTranslations();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    apiFetch("/api/auth/me", { cache: "no-store" })
      .then(async (res) => {
        if (!active || !res.ok) return;
        const json = await res.json().catch(() => null);
        if (active && json?.success && json.data?.user) {
          router.replace("/dashboard");
        }
      })
      .catch(() => null);
    return () => {
      active = false;
    };
  }, [router]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      });

      let json: { success?: boolean; error?: string } | null = null;
      const contentType = res.headers.get("content-type") || "";
      if (contentType.includes("application/json")) {
        json = await res.json().catch(() => null);
      }

      if (res.status === 400 || res.status === 401) {
        setError(json?.error || t("login.invalidCredentials"));
        setLoading(false);
        return;
      }

      if (!res.ok || !json?.success) {
        setError(json?.error || t("login.backendUnavailable"));
        setLoading(false);
        return;
      }

      router.push("/dashboard");
      router.refresh();
    } catch {
      setError(t("login.backendUnavailable"));
      setLoading(false);
    }
  };

  const quickFill = (demoEmail: string) => {
    setEmail(demoEmail);
    setPassword(DEMO_PASSWORD);
    setError(null);
  };

  return (
    <div className="min-h-screen relative flex flex-col bg-[#F4F7FA] text-[#043959] overflow-hidden">
      <div className="h-1 w-full bg-gradient-to-r from-[#FF9933] via-white to-[#138808] relative z-20" />
      <div className="h-1.5 w-full bg-gradient-to-r from-[#043959] via-[#064E6B] to-[#00B388] relative z-20" />

      {/* Subtle Institutional Image Backdrop */}
      <div className="absolute inset-0 z-0 pointer-events-none">
        <img
          src="/images/gov-command-center.jpg"
          alt=""
          aria-hidden="true"
          className="w-full h-full object-cover opacity-[0.07]"
        />
      </div>

      {/* Top Bar */}
      <div className="relative z-20 max-w-6xl mx-auto w-full px-4 sm:px-6 py-4 flex items-center justify-between">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-sm font-semibold text-[#043959] hover:text-[#00B388] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          {t("login.backToHome")}
        </Link>
        <LanguageSwitcher variant="light" />
      </div>

      {/* Main Content */}
      <div className="relative z-10 flex-1 flex items-center justify-center px-4 py-8">
        <div className="max-w-5xl w-full grid lg:grid-cols-12 gap-8 items-start">
          {/* Login Form Card */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="lg:col-span-6 rounded-2xl border border-white/20 bg-white text-[#043959] p-6 sm:p-8 shadow-2xl"
          >
            <div className="flex items-center gap-3 mb-6">
              <div className="w-11 h-11 rounded-xl bg-[#00B388] flex items-center justify-center shadow-md shadow-[#00B388]/25">
                <Landmark className="w-5 h-5 text-white" />
              </div>
              <div>
                <h1 className="font-serif text-2xl sm:text-3xl font-bold text-[#0B3B60]">
                  {t("login.title")}
                </h1>
                <p className="text-xs text-slate-500">
                  {t("common.govtOfMaharashtra")} · {t("common.portalShort")}
                </p>
              </div>
            </div>

            <p className="text-sm text-slate-600 mb-6">{t("login.subtitle")}</p>

            <AnimatePresence mode="wait">
              {error && (
                <motion.div
                  key="login-error"
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 font-medium"
                >
                  {error}
                </motion.div>
              )}
            </AnimatePresence>

            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                  {t("login.emailLabel")}
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={t("login.emailPlaceholder")}
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#F3F6FA] border border-slate-200 text-[#043959] placeholder-slate-400 text-sm focus:outline-none focus:ring-2 focus:ring-[#00B388] focus:border-transparent focus:bg-white transition-colors"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                  {t("login.passwordLabel")}
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={t("login.passwordPlaceholder")}
                    className="w-full pl-10 pr-11 py-2.5 rounded-xl bg-[#F3F6FA] border border-slate-200 text-[#043959] placeholder-slate-400 text-sm focus:outline-none focus:ring-2 focus:ring-[#00B388] focus:border-transparent focus:bg-white transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={
                      showPassword
                        ? t("login.hidePassword")
                        : t("login.showPassword")
                    }
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-400 hover:text-[#043959] hover:bg-slate-200/60 transition-colors cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <motion.button
                type="submit"
                disabled={loading}
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.985 }}
                className="w-full py-3 rounded-full bg-[#00B388] hover:bg-[#009973] disabled:opacity-60 text-white font-bold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer shadow-lg shadow-[#00B388]/25"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    {t("login.signingIn")}
                  </>
                ) : (
                  <>
                    <KeyRound className="w-4 h-4" />
                    {t("login.signInBtn")}
                  </>
                )}
              </motion.button>
            </form>

            <div className="mt-6 pt-5 border-t border-slate-200 flex items-center gap-2 text-xs text-emerald-700 font-semibold">
              <ShieldCheck className="w-4 h-4 shrink-0 text-[#00B388]" />
              <span>{t("common.certInAligned")}</span>
            </div>
          </motion.div>

          {/* Demo Role Quick-Fill Panel */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.1 }}
            className="lg:col-span-6 rounded-2xl border border-white/20 bg-white/95 backdrop-blur-xl text-[#043959] p-6 shadow-2xl"
          >
            <div className="flex items-center gap-2 text-[#043959] text-sm font-bold mb-1">
              <UserCheck className="w-4 h-4 text-[#00B388]" />
              {t("login.demoTitle")}
            </div>
            <p className="text-xs text-slate-500 mb-4">
              {t("login.demoSubtitle")}
            </p>

            <div className="grid sm:grid-cols-2 gap-2.5">
              {DEMO_USERS.map((u) => {
                const isSelected = email.trim().toLowerCase() === u.email;
                return (
                  <motion.button
                    key={u.role}
                    type="button"
                    whileHover={{ y: -2 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => quickFill(u.email)}
                    className={`text-left p-3 rounded-xl border border-l-4 transition-all cursor-pointer ${u.accent} ${
                      isSelected
                        ? "border-[#00A884] bg-emerald-50/70 shadow-xs"
                        : "border-slate-200 bg-[#F6F8FB] hover:border-slate-300 hover:bg-white"
                    }`}
                  >
                    <div className="text-xs font-bold text-[#043959] truncate">
                      {t(`roles.${u.role}`)}
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 mt-0.5 truncate">
                      {u.email}
                    </div>
                  </motion.button>
                );
              })}
            </div>
          </motion.div>
        </div>
      </div>
    </div>
  );
}
