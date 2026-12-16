"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  KeyRound,
  Landmark,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { CloudNetworkCanvas } from "@/components/three/CloudNetworkCanvas";
import { LanguageSwitcher } from "@/components/ui/LanguageSwitcher";
import { apiFetch } from "@/lib/api";
import type { Role } from "@/types/portal";

const DEMO_USERS: Array<{ role: Role; email: string }> = [
  { role: "DEPT_NODAL_OFFICER", email: "nodal@mahait.gov.in" },
  { role: "DEPT_APPROVING_AUTH", email: "approving@mahait.gov.in" },
  { role: "CSP_PROVIDER", email: "csp@cloudpartner.in" },
  { role: "MAHAIT_REVIEWER", email: "reviewer@mahait.gov.in" },
  { role: "MAHAIT_FINANCE", email: "finance@mahait.gov.in" },
  { role: "MAHAIT_ADMIN", email: "admin@mahait.gov.in" },
  { role: "AUDITOR", email: "auditor@mahait.gov.in" },
];

const DEMO_PASSWORD = "Password@123";

export default function LoginPage() {
  const t = useTranslations();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.error || t("login.invalidCredentials"));
        setLoading(false);
        return;
      }
      router.push("/dashboard");
      router.refresh();
    } catch {
      setError(t("login.invalidCredentials"));
      setLoading(false);
    }
  };

  const quickFill = (demoEmail: string) => {
    setEmail(demoEmail);
    setPassword(DEMO_PASSWORD);
    setError(null);
  };

  return (
    <div className="min-h-screen relative flex flex-col bg-slate-950 text-slate-100 overflow-hidden">
      <div className="h-1.5 w-full bg-gradient-to-r from-[#FF9933] via-white to-[#138808] relative z-20" />

      {/* Subtle Ambient Three.js Backdrop */}
      <div className="absolute inset-0 z-0 opacity-65 pointer-events-none">
        <CloudNetworkCanvas intensity="ambient" />
        <div className="absolute inset-0 bg-slate-950/60" />
      </div>

      {/* Top Bar */}
      <div className="relative z-20 max-w-6xl mx-auto w-full px-4 sm:px-6 py-4 flex items-center justify-between">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-sm text-slate-300 hover:text-white transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          {t("login.backToHome")}
        </Link>
        <LanguageSwitcher variant="dark" />
      </div>

      {/* Main Content */}
      <div className="relative z-10 flex-1 flex items-center justify-center px-4 py-8">
        <div className="max-w-5xl w-full grid lg:grid-cols-12 gap-8 items-start">
          {/* Login Form Card */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="lg:col-span-6 rounded-2xl border border-slate-800 bg-slate-900/85 backdrop-blur-xl p-6 sm:p-8 shadow-2xl"
          >
            <div className="flex items-center gap-3 mb-6">
              <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-sky-500 to-indigo-600 flex items-center justify-center shadow-lg">
                <Landmark className="w-5 h-5 text-white" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-white">
                  {t("login.title")}
                </h1>
                <p className="text-xs text-slate-400">
                  {t("common.govtOfMaharashtra")} · {t("common.portalShort")}
                </p>
              </div>
            </div>

            <p className="text-sm text-slate-300 mb-6">{t("login.subtitle")}</p>

            {error && (
              <div className="mb-4 rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
                {error}
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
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
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-950/80 border border-slate-700 text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500 focus:border-transparent"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                  {t("login.passwordLabel")}
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={t("login.passwordPlaceholder")}
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-950/80 border border-slate-700 text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500 focus:border-transparent"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-600 hover:from-sky-400 hover:to-indigo-500 disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer shadow-lg shadow-sky-600/20"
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
              </button>
            </form>

            <div className="mt-6 pt-5 border-t border-slate-800 flex items-center gap-2 text-xs text-emerald-400">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>{t("common.certInAligned")}</span>
            </div>
          </motion.div>

          {/* Demo Role Quick-Fill Panel */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.1 }}
            className="lg:col-span-6 rounded-2xl border border-slate-800 bg-slate-900/75 backdrop-blur-xl p-6 shadow-2xl"
          >
            <div className="flex items-center gap-2 text-amber-400 text-sm font-bold mb-1">
              <UserCheck className="w-4 h-4" />
              {t("login.demoTitle")}
            </div>
            <p className="text-xs text-slate-400 mb-4">
              {t("login.demoSubtitle")}
            </p>

            <div className="grid sm:grid-cols-2 gap-2.5">
              {DEMO_USERS.map((u) => {
                const isSelected = email === u.email;
                return (
                  <button
                    key={u.role}
                    type="button"
                    onClick={() => quickFill(u.email)}
                    className={`text-left p-3 rounded-xl border transition-all cursor-pointer ${
                      isSelected
                        ? "border-sky-400 bg-sky-500/15 shadow-sm"
                        : "border-slate-800 bg-slate-950/60 hover:border-slate-700 hover:bg-slate-800/60"
                    }`}
                  >
                    <div className="text-xs font-semibold text-white truncate">
                      {t(`roles.${u.role}`)}
                    </div>
                    <div className="text-[11px] font-mono text-slate-400 mt-0.5 truncate">
                      {u.email}
                    </div>
                  </button>
                );
              })}
            </div>
          </motion.div>
        </div>
      </div>
    </div>
  );
}
