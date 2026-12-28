import { currentDemo } from "./demo";
import type { AuthUser } from "@/types/portal";
function normalizeApiBase(rawInput: string | undefined): string {
  const raw = (rawInput || "")
    .trim()
    .replace(/^["']|["']$/g, "")
    .replace(/\/+$/, "");

  if (!raw) return "";

  const withProtocol = /^https?:\/\//i.test(raw)
    ? raw
    : /^(localhost|127\.0\.0\.1)(:|\/|$)/i.test(raw)
      ? `http://${raw}`
      : `https://${raw}`;

  try {
    new URL(withProtocol);
    return withProtocol;
  } catch {
    return "";
  }
}

export const API_BASE = normalizeApiBase(process.env.NEXT_PUBLIC_API_URL);

export function apiUrl(path: string): string {
  const trimmed = path.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  const normalized = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  return API_BASE ? `${API_BASE}${normalized}` : normalized;
}

// Keep short-lived reads in this tab only. Session checks always go to the server.
const pending = new Map<string, Promise<Response>>();
const cache = new Map<string, { expires: number; body: string }>();
let revision = 0;
let arrival: { user: AuthUser; expires: number } | undefined;
// Reuse the authenticated response for the immediate route transition only.
export function rememberLogin(user: AuthUser) {
  clearReads();
  arrival = { user, expires: Date.now() + 5000 };
}
export function takeLogin() {
  const next = arrival;
  arrival = undefined;
  return next && next.expires > Date.now() ? next.user : null;
}

function clearReads() {
  arrival = undefined;
  revision++;
  pending.clear();
  cache.clear();
}
const writeListeners = new Set<(path: string) => void>();
export function subscribeToWrites(listener: (path: string) => void) {
  writeListeners.add(listener);
  return () => {
    writeListeners.delete(listener);
  };
}
function notifyWrite(path: string) {
  writeListeners.forEach((listener) => listener(path));
}
const changes =
  typeof window !== "undefined" && typeof BroadcastChannel !== "undefined"
    ? new BroadcastChannel("mahait-data")
    : null;
if (changes)
  changes.onmessage = ({ data }) => {
    clearReads();
    if (typeof data === "string" && data.startsWith("/api/") && !currentDemo())
      notifyWrite(data);
    if (data === "session" && location.pathname.startsWith("/dashboard"))
      location.reload();
  };

export async function apiFetch(
  input: string,
  init: RequestInit = {},
): Promise<Response> {
  const demo = currentDemo();
  if (demo) {
    const res = demo.respond(input, init);
    if (res.ok && (init.method ?? "GET") !== "GET") notifyWrite(input);
    return res;
  }
  const get = (init.method ?? "GET").toUpperCase() === "GET";
  const session = input.startsWith("/api/auth/");
  const request = () =>
    fetch(apiUrl(input), {
      ...init,
      credentials: "include",
      cache: "no-store",
    });
  if (!get) {
    clearReads();
    try {
      const result = await request();
      if (result.ok) notifyWrite(input);
      return result;
    } finally {
      clearReads();
      changes?.postMessage(session ? "session" : input);
    }
  }
  if (init.headers || init.signal || typeof window === "undefined")
    return request();
  if (session && !pending.has(input)) clearReads();
  const reuse =
    !session &&
    !init.cache &&
    /^\/api\/(dashboard\/summary|providers|projects|departments|invoices|requisitions|work-orders|office|rbac|invites|users|analytics|usage|reports|audit-logs)(?:[?\/]|$)/.test(
      input,
    );
  const hit = reuse && cache.get(input);
  if (hit && hit.expires > Date.now())
    return new Response(hit.body, {
      headers: { "Content-Type": "application/json" },
    });
  const inflight = pending.get(input);
  if (inflight) return (await inflight).clone();
  const generation = revision;
  const promise = request();
  pending.set(input, promise);
  try {
    const response = await promise;
    if (
      generation === revision &&
      (response.status === 401 || response.status === 403)
    )
      clearReads();
    if (
      reuse &&
      response.status === 200 &&
      response.headers.get("content-type")?.includes("application/json")
    ) {
      void response
        .clone()
        .text()
        .then((body) => {
          if (generation !== revision || body.length > 512000) return;
          if (cache.size >= 24) cache.delete(cache.keys().next().value!);
          cache.set(input, { expires: Date.now() + 10000, body });
        })
        .catch(() => {});
    }
    return response.clone();
  } finally {
    if (pending.get(input) === promise) pending.delete(input);
  }
}

export async function uploadEvidence(file: File) {
  const form = new FormData();
  form.append("file", file);
  const response = await apiFetch("/api/upload", {
    method: "POST",
    body: form,
  });
  const json = await response.json();
  if (!response.ok || !json.success) throw Error(json.error || "Upload failed");
  return String(json.data.url);
}

const PROTECTED_DOC_PATH =
  /^\/api\/(?:upload\/|invoices\/[^/]+\/advice-pdf|work-orders\/[^/]+\/pdf)/;

export function getProtectedApiPath(urlOrPath: string): string | null {
  const trimmed = urlOrPath.trim();
  if (!trimmed) return null;
  if (PROTECTED_DOC_PATH.test(trimmed)) return trimmed;
  if (API_BASE && trimmed.startsWith(`${API_BASE}/api/`)) {
    const rel = trimmed.slice(API_BASE.length);
    if (PROTECTED_DOC_PATH.test(rel)) return rel;
  }
  return null;
}

export async function openApiDocument(pathOrUrl: string): Promise<void> {
  const apiPath = getProtectedApiPath(pathOrUrl);
  if (!apiPath) {
    window.open(pathOrUrl, "_blank", "noopener,noreferrer");
    return;
  }

  // Open the tab synchronously inside the click handler so popup blockers allow it.
  const win = window.open("about:blank", "_blank");
  if (win) {
    try {
      win.document.title = "Opening document...";
      win.document.body.innerHTML =
        '<p style="font-family:system-ui,sans-serif;padding:24px;color:#334155">Loading document&hellip;</p>';
    } catch {
      // Ignore write issues
    }
  }

  try {
    const response = await apiFetch(apiPath);
    if (!response.ok) {
      let message = `Unable to open document (HTTP ${response.status}).`;
      try {
        const json = await response.json();
        if (json?.error) message = String(json.error);
      } catch {
        // Non-JSON error body
      }
      throw new Error(message);
    }

    const blob = await response.blob();
    const objectUrl = URL.createObjectURL(blob);
    if (win && !win.closed) {
      win.opener = null;
      win.location.replace(objectUrl);
    } else {
      window.open(objectUrl, "_blank", "noopener,noreferrer");
    }
    setTimeout(() => URL.revokeObjectURL(objectUrl), 5 * 60 * 1000);
  } catch (err) {
    if (win && !win.closed) win.close();
    throw err;
  }
}
