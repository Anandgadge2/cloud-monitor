"use client";

import React, { useEffect, useState } from "react";
import { LandingNavbar, useCopy } from "@/components/layout/LandingNavbar";
import { PortalFooter } from "@/components/layout/PortalFooter";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Eye, EyeOff, ArrowRight } from "lucide-react";
import { apiFetch, rememberLogin } from "@/lib/api";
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

type Step = "login" | "verify" | "forgot-password" | "reset-password" | "first-password";

function normalizeIdentifier(value: string) {
  const input = value.trim();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input)) return input;
  return input.replace(/[\s()-]/g, "").match(/^(?:\+?91|0)?([6-9]\d{9})$/)?.[1];
}

export default function LoginPage() {
  const c = useCopy();
  const t = useTranslations();
  const router = useRouter();
  const interacting = React.useRef(false);
  const [step, setStep] = useState<Step>("login");
  const [changeToken, setChangeToken] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [notice, setNotice] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const changing = step === "reset-password" || step === "first-password";
  const signingIn = step === "login" || step === "verify";
  const coolingDown = step === "forgot-password" && cooldown > 0;

  useEffect(() => {
    if (!cooldown) return;
    const timer = window.setTimeout(() => setCooldown(cooldown - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);
  const [otp, setOtp] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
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

  function goTo(next: Step) {
    interacting.current = true;
    setStep(next);
    setNotice("");
    setError(null);
    setOtp("");
    setChangeToken("");
    setShowPassword(false);
    setConfirmation("");
    if (next !== "verify") setPassword("");
  }

  async function submit(action: Step) {
    if (loading || (action === "forgot-password" && cooldown > 0)) return;
    interacting.current = true;
    setError(null);
    setNotice("");
    const identifier = normalizeIdentifier(email);
    if (!identifier) {
      setError(c("Enter a valid email or 10-digit Indian mobile number.", "वैध ईमेल किंवा १० अंकी भारतीय मोबाईल क्रमांक भरा."));
      return;
    }
    if ((action === "first-password" || action === "reset-password") && password !== confirmation) {
      setError(c("The passwords do not match.", "पासवर्ड जुळत नाहीत."));
      return;
    }
    const payload = {
      login: { email: identifier, password },
      verify: { email: identifier, password, otp },
      "first-password": { changeToken, newPassword: password },
      "forgot-password": { email: identifier },
      "reset-password": { email: identifier, code: otp, newPassword: password },
    }[action];
    setLoading(true);
    try {
      const res = await apiFetch(`/api/auth/${action === "verify" ? "login" : action}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json: {
        details?: { code?: string };
        success?: boolean;
        data?: { user?: AuthUser; mustChangePassword?: boolean; changeToken?: string };
      } | null = await res.json().catch(() => null);

      if (res.status === 401 && action === "login" && json?.details?.code === "MFA_REQUIRED") {
        goTo("verify");
        return;
      }
      if (res.status === 429) {
        setError(c("Too many attempts. Please try again later.", "अनेक प्रयत्न झाले आहेत. कृपया नंतर पुन्हा प्रयत्न करा."));
        return;
      }
      if (!res.ok || !json?.success) {
        if (res.status >= 500 || !json) throw new Error();
        const messages = {
          login: c("Check your email or mobile number and password.", "ईमेल किंवा मोबाईल क्रमांक आणि पासवर्ड तपासा."),
          verify: c("Check your authenticator code and try again.", "प्रमाणीकरण कोड तपासून पुन्हा प्रयत्न करा."),
          "first-password": c("Choose a different password. If your session expired, sign in again.", "वेगळा पासवर्ड निवडा. सत्र संपले असल्यास पुन्हा लॉगिन करा."),
          "forgot-password": c("Unable to request a code. Please try again later.", "कोड मागवता आला नाही. कृपया नंतर पुन्हा प्रयत्न करा."),
          "reset-password": c("Check your code and choose a different password. Request a new code if it expired.", "कोड तपासा व वेगळा पासवर्ड निवडा. मुदत संपल्यास नवीन कोड मागवा."),
        };
        setError(messages[action]);
        return;
      }
      if (action === "forgot-password") {
        goTo("reset-password");
        setCooldown(60);
      } else if (action === "first-password" || action === "reset-password") {
        goTo("login");
        setNotice(c("Password updated. Sign in with your new password.", "पासवर्ड बदलला आहे. नवीन पासवर्ड वापरून लॉगिन करा."));
      } else if (json.data?.mustChangePassword) {
        if (!json.data.changeToken) throw new Error();
        goTo("first-password");
        setChangeToken(json.data.changeToken);
      } else {
        if (!json.data?.user) throw new Error();
        rememberLogin(json.data.user);
        router.replace(destination());
        return;
      }
    } catch {
      setError(c("Service temporarily unavailable. Please try again later.", "सेवा तात्पुरती अनुपलब्ध आहे. कृपया नंतर पुन्हा प्रयत्न करा."));
    } finally {
      setLoading(false);
    }
  }

  const [heading, description, button] = {
    login: [c("Sign in", "लॉगिन"), t("login.subtitle"), t("login.signInBtn")],
    verify: [c("Verify sign-in", "प्रवेश पडताळणी"), c("Enter the six-digit code from your authenticator app.", "प्रमाणीकरण अ‍ॅपमधील सहा अंकी कोड भरा."), t("login.signInBtn")],
    "forgot-password": [c("Forgot password?", "पासवर्ड विसरलात?"), c("Enter your registered email or mobile number to request a reset code.", "कोड मागवण्यासाठी नोंदणीकृत ईमेल किंवा मोबाईल क्रमांक भरा."), c("Send code", "कोड पाठवा")],
    "reset-password": [c("Reset password", "पासवर्ड रीसेट करा"), c("If the account exists, check your registered contact for a six-digit code.", "खाते असल्यास नोंदणीकृत संपर्कावर सहा अंकी कोड तपासा."), c("Reset password", "पासवर्ड रीसेट करा")],
    "first-password": [c("Set a new password", "नवीन पासवर्ड ठेवा"), c("Replace your temporary password before signing in.", "लॉगिन करण्यापूर्वी तात्पुरता पासवर्ड बदला."), c("Change password", "पासवर्ड बदला")],
  }[step];
  const retryIn = c(`Try again in ${cooldown}s`, `${cooldown} सेकंदांनी पुन्हा प्रयत्न करा`);

  return (
    <>
      <LandingNavbar />
      <main className="auth" id="content">
        <form
          className="glass"
          onSubmit={(event) => {
            event.preventDefault();
            void submit(step);
          }}
          onChange={() => {
            interacting.current = true;
          }}
        >
          <div className="mb-3 inline-flex items-center gap-2 border border-white/20 bg-black/30 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-white/85">
            <span className="h-1.5 w-1.5 bg-[#fe6b02]" aria-hidden="true" />
            {c("MahaIT Official Access", "महाआयटी अधिकृत प्रवेश")}
          </div>
          <h1>{heading}</h1>
          <p>{description}</p>
          {notice && <div role="status" className="mt-4 border border-green-400/50 bg-green-950/70 p-3 text-sm text-green-100">{notice}</div>}
          {error && (
            <div role="alert" className="mt-4 border border-red-400/50 bg-red-950/70 p-3 text-sm text-red-100">
              {error}
            </div>
          )}
          <fieldset key={step} disabled={loading}>
            {(step === "login" || step === "forgot-password") && (
              <>
                <label htmlFor="email">{c("Email or mobile number", "ईमेल किंवा मोबाईल क्रमांक")}</label>
                <input
                  type="text"
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  required
                  id="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={c("Official email or 10-digit mobile", "अधिकृत ईमेल किंवा १० अंकी मोबाईल")}
                />
              </>
            )}
            {(step === "verify" || step === "reset-password") && (
              <>
                <label htmlFor="otp">{c("Verification code (OTP)", "पडताळणी कोड (OTP)")}</label>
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
            {step === "reset-password" && (
              <button className="mt-2 text-sm underline disabled:opacity-70" type="button" disabled={cooldown > 0} onClick={() => void submit("forgot-password")}>
                {c("Resend code", "कोड पुन्हा पाठवा")}{cooldown > 0 && ` (${cooldown}s)`}
              </button>
            )}
            {(step === "login" || changing) && (
              <>
                <label htmlFor="password">{changing ? c("New password (6–64 characters)", "नवीन पासवर्ड (६–६४ अक्षरे)") : t("login.passwordLabel")}</label>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    id="password"
                    required
                    autoFocus={step === "first-password"}
                    minLength={changing ? 6 : undefined}
                    maxLength={changing ? 64 : undefined}
                    autoComplete={changing ? "new-password" : "current-password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={t("login.passwordPlaceholder")}
                  />
                  <button type="button" className="absolute right-0 inset-y-0 px-3" onClick={() => setShowPassword(!showPassword)} aria-label={t(showPassword ? "login.hidePassword" : "login.showPassword")}>
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </>
            )}
            {changing && (
              <>
                <label htmlFor="confirmation">{c("Confirm new password", "नवीन पासवर्ड पुन्हा भरा")}</label>
                <input type="password" id="confirmation" autoComplete="new-password" required minLength={6} maxLength={64} value={confirmation} onChange={(e) => setConfirmation(e.target.value)} />
              </>
            )}
            <button type="submit" disabled={loading || coolingDown} className="pill orange disabled:opacity-60">
              {loading ? (signingIn ? t("login.signingIn") : c("Please wait…", "कृपया थांबा…")) : coolingDown ? retryIn : button}
              <ArrowRight size={20} />
            </button>
            <button className="mb-4 text-sm underline" type="button" onClick={() => goTo(step === "login" ? "forgot-password" : "login")}>
              {step === "login" ? c("Forgot password?", "पासवर्ड विसरलात?") : c("Back to sign in", "लॉगिनवर परत जा")}
            </button>
          </fieldset>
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
