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
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return API_BASE ? `${API_BASE}${normalized}` : normalized;
}

export function apiFetch(input: string, init: RequestInit = {}): Promise<Response> {
  return fetch(apiUrl(input), {
    ...init,
    credentials: "include",
  });
}
