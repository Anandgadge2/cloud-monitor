"use client";

import React, { useEffect, useState } from "react";
import { LandingNavbar, useCopy } from "@/components/layout/LandingNavbar";
import { PortalFooter } from "@/components/layout/PortalFooter";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Eye, EyeOff, ArrowRight, ChevronDown } from "lucide-react";
import { apiFetch, rememberLogin } from "@/lib/api";
import { demoPassword, demoRole, startDemo } from "@/lib/demo";
import { PRIMARY_DEMO_ROLES } from "@/lib/demoRbac";
import { ROLE_GUIDANCE } from "@/lib/portalGuidance";
import type { AuthUser } from "@/types/portal";

function destination() {
  const next = new URLSearchParams(window.location.search).get("next");
  return next &&
    /^\/dashboard\/(guide|onboarding(\/(departments|projects|csps|rate-cards|verification)|\?tab=(departments|csps|projects|ratecards|verification))?|requisitions|payments|audit|analytics|operations|office|rbac|users|profile)$/.test(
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
  const [verify, setVerify] = useState(false);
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
      if (process.env.NEXT_PUBLIC_DISABLE_DEMO !== "true") {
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
      }
      const res = await apiFetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          password,
          ...(verify ? { otp } : {}),
        }),
      });

      let json: {
        details?: { code?: string };
        success?: boolean;
        error?: string;
        data?: { user?: AuthUser };
      } | null = null;
      const contentType = res.headers.get("content-type") || "";
      if (contentType.includes("application/json")) {
        json = await res.json().catch(() => null);
      }

      if (res.status === 401 && json?.details?.code === "MFA_REQUIRED") {
        setVerify(true);
        setShowPassword(false);
        setLoading(false);
        return;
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
          <h1>
            {verify
              ? c("Verify sign-in", "प्रवेश पडताळणी")
              : c("Sign in", "लॉगिन")}
          </h1>
          <p>
            {verify
              ? c(
                "Enter the six-digit code for " + email,
                email + " साठी सहा अंकी कोड भरा",
              )
              : demoEmail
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

          {!verify && (
            <fieldset disabled={loading}>
              {process.env.NEXT_PUBLIC_DISABLE_DEMO !== "true" && (
                <>
                  <label htmlFor="demo-role">
                    {c("Demo role", "डेमो भूमिका")}
                  </label>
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
                        {c(
                          "Choose a role to autofill",
                          "तपशील भरण्यासाठी भूमिका निवडा",
                        )}
                      </option>
                      {PRIMARY_DEMO_ROLES.map((item) => (
                        <option key={item.scope} value={item.email}>
                          {c(item.label, item.labelMr)}
                        </option>
                      ))}
                    </select>
                    <ChevronDown
                      aria-hidden="true"
                      className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2"
                      size={18}
                    />
                  </div>
                  {demoEmail && (() => {
                    const selected = PRIMARY_DEMO_ROLES.find(
                      (item) => item.email === demoEmail,
                    );
                    const info = selected ? ROLE_GUIDANCE[selected.role] : null;
                    return info ? (
                      <p className="mt-2 rounded-xl bg-black/25 border border-white/25 px-3 py-2 text-xs text-white/90 leading-relaxed">
                        {c(info.summaryEn, info.summaryMr)}
                      </p>
                    ) : null;
                  })()}
                </>
              )}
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
            </fieldset>
          )}
          {verify && (
            <>
              <label htmlFor="otp">
                {c("Verification code", "पडताळणी कोड")}
              </label>
              <input
                type="text"
                id="otp"
                required
                autoFocus
                pattern="[0-9]{6}"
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
          {verify && (
            <button
              className="mt-4 underline"
              type="button"
              disabled={loading}
              onClick={() => {
                setVerify(false);
                setPassword("");
                setOtp("");
                setError(null);
              }}
            >
              {c("Use another account", "दुसरे खाते वापरा")}
            </button>
          )}
          <div className="mt-2 mb-3 rounded-xl bg-black/25 border border-white/20 p-3.5 text-xs text-white/90 space-y-1.5">
            <div className="font-semibold text-white">
              {c("New here? 3 quick steps:", "नवीन आहात? ३ सोप्या पायऱ्या:")}
            </div>
            <ol className="list-decimal list-inside space-y-1 text-white/80 leading-relaxed">
              <li>
                {c(
                  "Sign in with your official email (or pick a Demo role above).",
                  "अधिकृत ईमेलने लॉगिन करा (किंवा वरील डेमो भूमिका निवडा).",
                )}
              </li>
              <li>
                {c(
                  "Follow the numbered checklist on your Dashboard home.",
                  "डॅशबोर्डवरील क्रमांकित चेकलिस्टनुसार पुढे जा.",
                )}
              </li>
              <li>
                {c(
                  "Click Help (?) in the top bar anytime for steps & terms.",
                  "पायऱ्या व शब्दांच्या अर्थासाठी कधीही वरच्या मदत (?) बटणावर क्लिक करा.",
                )}
              </li>
            </ol>
          </div>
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
