import type { Metadata } from "next";
import "@fontsource-variable/inter-tight";
import "@fontsource-variable/mona-sans";
import "@fontsource-variable/noto-sans-devanagari";
import "./globals.css";
import "./portal.css";
import { LocaleProvider } from "@/i18n/LocaleProvider";
import { SmoothScrollProvider } from "@/components/providers/SmoothScrollProvider";

export const metadata: Metadata = {
  title: "MahaIT Cloud Services",
  description:
    "Unified Cloud Services Management, Technical Scrutiny, Work Order Issuance, and Two-Leg Payment Traceability Portal for Government of Maharashtra (MahaIT).",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="antialiased">
        <LocaleProvider>
          <SmoothScrollProvider>{children}</SmoothScrollProvider>
        </LocaleProvider>
      </body>
    </html>
  );
}
