import type { NextConfig } from "next";
import path from "path";

function normalizeBackendUrl(rawInput: string | undefined): string | null {
  const isProd = process.env.NODE_ENV === "production";
  const raw = (rawInput || (isProd ? "" : "http://localhost:5000"))
    .trim()
    .replace(/^["']|["']$/g, "")
    .replace(/\/+$/, "");

  if (!raw) return null;

  const withProtocol = /^https?:\/\//i.test(raw)
    ? raw
    : /^(localhost|127\.0\.0\.1)(:|\/|$)/i.test(raw)
      ? `http://${raw}`
      : `https://${raw}`;

  try {
    new URL(withProtocol);
    return withProtocol;
  } catch {
    return null;
  }
}

function buildCspHeader(): string {
  const connectOrigins = new Set<string>(["'self'"]);
  for (const candidate of [
    process.env.NEXT_PUBLIC_API_URL,
    process.env.BACKEND_URL,
  ]) {
    const normalized = normalizeBackendUrl(candidate);
    if (normalized) {
      try {
        connectOrigins.add(new URL(normalized).origin);
      } catch {
        // ignore invalid origin
      }
    }
  }
  return [
    "default-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "script-src 'self' 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self' data:",
    "img-src 'self' data: blob: https://res.cloudinary.com",
    `connect-src ${[...connectOrigins].join(" ")}`,
    "frame-src 'self' blob:",
  ].join("; ");
}

const nextConfig: NextConfig = {
  turbopack: {
    root: path.resolve(__dirname),
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "res.cloudinary.com",
      },
    ],
  },
  async rewrites() {
    const backendUrl = normalizeBackendUrl(
      process.env.BACKEND_URL || process.env.NEXT_PUBLIC_API_URL
    );
    if (!backendUrl) {
      return [];
    }
    return [
      {
        source: "/api/:path*",
        destination: `${backendUrl}/api/:path*`,
      },
    ];
  },
  async headers() {
    const securityHeaders = [
      { key: "X-Frame-Options", value: "DENY" },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      {
        key: "Permissions-Policy",
        value: "camera=(), microphone=(), geolocation=()",
      },
      { key: "Content-Security-Policy", value: buildCspHeader() },
    ];
    if (process.env.NODE_ENV === "production") {
      securityHeaders.push({
        key: "Strict-Transport-Security",
        value: "max-age=63072000; includeSubDomains; preload",
      });
    }
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;
