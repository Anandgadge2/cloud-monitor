"use client";

import React, { useEffect, useState } from "react";
import { LandingNavbar, useCopy } from "@/components/layout/LandingNavbar";
import { PortalFooter } from "@/components/layout/PortalFooter";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Eye, EyeOff, ArrowRight, ChevronDown } from "lucide-react";
import { apiFetch, rememberLogin } from "@/lib/api";
import { demoAccounts, demoPassword, demoRole, startDemo } from "@/lib/demo";
import type { AuthUser } from "@/types/portal";

function destination() {
  const next = new URLSearchParams(window.location.search).get("next");
  return next &&
    /^\/dashboard\/(onboarding(\?tab=(departments|csps))?|requisitions|payments|audit|analytics|profile)$/.test(
      next,
    )
    ? next
    : "/dashboard";
}
export default function LoginPage() {
  const c = useCopy();
  const t = useTranslations();
  const router = useRouter();
  const interacting = React.useRef(false);
  const [otp, setOtp] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [demoEmail, setDemoEmail] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    router.prefetch(destination());
    apiFetch("/api/auth/me", { cache: "no-store" })
      .then(async (res) => {
        if (!active || !res.ok) return;
        const json = await res.json().catch(() => null);
        if (
          active &&
          !interacting.current &&
          json?.success &&
          json.data?.user
        ) {
          rememberLogin(json.data.user);
          router.replace(destination());
        }
      })
      .catch(() => null);
    return () => {
      active = false;
    };
  }, [router]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    interacting.current = true;
    setError(null);
    setLoading(true);
    try {
      const role = demoRole(email.trim());
      if (role && password === demoPassword) {
        startDemo(role);
        router.replace(destination());
        return;
      }
      if (demoEmail) {
        setError(t("login.invalidCredentials"));
        setLoading(false);
        return;
      }
      const res = await apiFetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password, otp }),
      });

      let json: {
        success?: boolean;
        error?: string;
        data?: { user?: AuthUser };
      } | null = null;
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

      if (json.data?.user) rememberLogin(json.data.user);
      router.replace(destination());
    } catch {
      setError(t("login.backendUnavailable"));
      setLoading(false);
    }
  };

  return (
    <>
      <LandingNavbar />
      <main className="auth" id="content">
        <form
          className="glass"
          onSubmit={handleLogin}
          onChange={() => {
            interacting.current = true;
          }}
        >
          <h1>{c("Sign in", "लॉगिन")}</h1>
          <p>
            {demoEmail
              ? c(
                  "Demo uses sample data in this tab. Changes reset on refresh or sign-out.",
                  "डेमोमध्ये नमुना माहिती वापरली जाते. रिफ्रेश किंवा लॉगआउट केल्यावर बदल हटवले जातील.",
                )
              : t("login.subtitle")}
          </p>
          {error && (
            <div
              role="alert"
              className="mt-4 bg-red-50 text-red-800 p-3 rounded-lg"
            >
              {error}
            </div>
          )}

          <label htmlFor="demo-role">{c("Demo role", "डेमो भूमिका")}</label>
          <div className="relative">
            <select
              id="demo-role"
              autoComplete="off"
              disabled={loading}
              value={demoEmail}
              onChange={(event) => {
                const account = event.target.value;
                setDemoEmail(account);
                setEmail(account);
                setPassword(account ? demoPassword : "");
                setShowPassword(false);
                setError(null);
              }}
            >
              <option value="">
                {c("Choose a role to autofill", "तपशील भरण्यासाठी भूमिका निवडा")}
              </option>
              {Object.entries(demoAccounts).map(([role, account]) => (
                <option key={role} value={account}>
                  {t(`roles.${role}`)}
                </option>
              ))}
            </select>
            <ChevronDown
              aria-hidden="true"
              className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2"
              size={18}
            />
          </div>

          <label htmlFor="email">{t("login.emailLabel")}</label>
          <input
            type="email"
            autoComplete="username"
            required
            id="email"
            value={email}
            onChange={(e) => {
              if (demoEmail) setPassword("");
              setDemoEmail("");
              setEmail(e.target.value);
            }}
            placeholder={t("login.emailPlaceholder")}
          />
          <label htmlFor="password">{t("login.passwordLabel")}</label>
          <div className="relative">
            <input
              type={showPassword ? "text" : "password"}
              id="password"
              required
              autoComplete={demoEmail ? "off" : "current-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={t("login.passwordPlaceholder")}
            />
            <button
              type="button"
              className="absolute right-0 inset-y-0 px-3"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={t(
                showPassword ? "login.hidePassword" : "login.showPassword",
              )}
            >
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
          {!demoEmail && (
            <>
              <label htmlFor="otp">
                {c(
                  "Authenticator code (if enrolled)",
                  "प्रमाणीकरण कोड (नोंदणी असल्यास)",
                )}
              </label>
              <input
                type="text"
                id="otp"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
              />
            </>
          )}
          <button
            disabled={loading}
            className="pill orange disabled:opacity-60"
          >
            {t(loading ? "login.signingIn" : "login.signInBtn")}
            <ArrowRight size={20} />
          </button>
          <p className="text-sm">
            {c(
              "For help with access, contact your portal administrator.",
              "मदतीसाठी आपल्या पोर्टल प्रशासकाशी संपर्क साधा.",
            )}
          </p>
        </form>
      </main>
      <PortalFooter />
    </>
  );
}
