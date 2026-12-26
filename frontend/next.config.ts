import type { NextConfig } from "next";
import path from "path";

function normalizeBackendUrl(rawInput: string | undefined): string | null {
  const raw = (rawInput || "http://localhost:5000")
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
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
};

export default nextConfig;
