"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, Loader2, ShieldCheck } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { validateText } from "@/lib/validation";
import { CardFormSkeleton } from "@/components/ui/Skeleton";

async function apiJson<T>(input: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const res = await apiFetch(input, { ...init, headers });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.success) {
    throw new Error(json.error || `Request failed (${res.status})`);
  }
  return json.data as T;
}

interface VerifiedInvite {
  email: string;
  name: string;
  designation?: string | null;
  scope: string;
  organizationName: string;
  roles: Array<{ id: string; name: string; code: string; scope: string }>;
  expiresAt: string;
}

function AcceptInviteContent() {
  const params = useSearchParams();
  const token = params.get("token") ?? "";

  const [loading, setLoading] = useState(true);
  const [invite, setInvite] = useState<VerifiedInvite | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [mfaRequired, setMfaRequired] = useState(false);

  useEffect(() => {
    if (!token) {
      setError("Missing invitation token.");
      setLoading(false);
      return;
    }
    apiJson<{ invite: VerifiedInvite }>(
      `/api/invites/verify?token=${encodeURIComponent(token)}`
    )
      .then((res) => {
        setInvite(res.invite);
        setName(res.invite.name);
      })
      .catch((err) => {
        setError(
          err instanceof Error ? err.message : "Invalid or expired invitation."
        );
      })
      .finally(() => setLoading(false));
  }, [token]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const nameErr = validateText(name, {
      required: true,
      label: "Full name",
      minLen: 2,
      maxLen: 120,
    });
    if (nameErr) {
      setError(nameErr);
      return;
    }
    if (password.length < 14 || password.length > 64) {
      setError("Password must be between 14 and 64 characters.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    setSubmitting(true);
    try {
      const result = await apiJson<{ mfaRequired?: boolean }>("/api/invites/accept", {
        method: "POST",
        body: JSON.stringify({ token, password, name }),
      });
      setMfaRequired(Boolean(result?.mfaRequired));
      setDone(true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not activate account."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-100 px-4 py-12">
      <div className="w-full max-w-md rounded-[2px] border-t-[3px] border-t-[#b94700] bg-white border border-slate-300 shadow-xl overflow-hidden">
        <div className="bg-[#140b07] text-white px-6 py-5">
          <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-blue-100">
            <ShieldCheck className="w-4 h-4" />
            Government of Maharashtra • MahaIT
          </div>
          <h1 className="text-xl font-bold mt-1">Activate Portal Account</h1>
        </div>

        <div className="p-6">
          {loading ? (
            <div className="flex items-center justify-center py-8 gap-2 text-slate-600 text-sm">
              <Loader2 className="w-5 h-5 animate-spin" />
              Verifying invitation link...
            </div>
          ) : done ? (
            <div className="text-center space-y-4 py-4">
              <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
              <h2 className="text-lg font-bold text-slate-900">
                Account Activated
              </h2>
              <p className="text-sm text-slate-600">
                Your credentials and assigned roles for{" "}
                <strong>{invite?.organizationName}</strong> are ready.
              </p>
              {mfaRequired && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 text-left">
                  Two-factor authentication is mandatory on this portal. Contact
                  your portal administrator to complete authenticator enrolment
                  before your first sign-in.
                </div>
              )}
              <Link
                href="/login"
                className="inline-block rounded-lg bg-[#0f295c] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#17397d]"
              >
                Proceed to Sign In
              </Link>
            </div>
          ) : error && !invite ? (
            <div className="space-y-4">
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
                {error}
              </div>
              <Link
                href="/login"
                className="text-sm font-semibold text-[#0f295c] hover:underline"
              >
                Back to Sign In
              </Link>
            </div>
          ) : invite ? (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs space-y-1">
                <div>
                  <span className="text-slate-500">Organization:</span>{" "}
                  <strong className="text-slate-900">
                    {invite.organizationName}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500">Email:</span>{" "}
                  <strong className="text-slate-900">{invite.email}</strong>
                </div>
                <div className="pt-1 flex flex-wrap gap-1">
                  {invite.roles.map((r) => (
                    <span
                      key={r.id}
                      className="rounded bg-blue-50 border border-blue-200 px-2 py-0.5 text-[11px] font-semibold text-blue-900"
                    >
                      {r.name}
                    </span>
                  ))}
                </div>
              </div>

              {error && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                  {error}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Full Name
                </label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  New Password (min 14 characters)
                </label>
                <input
                  required
                  type="password"
                  minLength={14}
                  maxLength={64}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Confirm Password
                </label>
                <input
                  required
                  type="password"
                  minLength={14}
                  maxLength={64}
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-lg bg-[#0f295c] py-2.5 text-sm font-semibold text-white hover:bg-[#17397d] disabled:opacity-50 cursor-pointer"
              >
                {submitting ? "Activating..." : "Set Password & Activate"}
              </button>
            </form>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export default function AcceptInvitePage() {
  return (
    <Suspense fallback={<CardFormSkeleton />}>
      <AcceptInviteContent />
    </Suspense>
  );
}
