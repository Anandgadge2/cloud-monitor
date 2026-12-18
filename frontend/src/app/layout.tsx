import type { Metadata } from "next";
import {
  Plus_Jakarta_Sans,
  Inter,
  Cormorant_Garamond,
  Geist_Mono,
  Noto_Sans_Devanagari,
} from "next/font/google";
import "./globals.css";
import { LocaleProvider } from "@/i18n/LocaleProvider";
import { SmoothScrollProvider } from "@/components/providers/SmoothScrollProvider";

const plusJakartaSans = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const cormorantGaramond = Cormorant_Garamond({
  variable: "--font-cormorant",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const notoDevanagari = Noto_Sans_Devanagari({
  variable: "--font-devanagari",
  subsets: ["devanagari"],
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "MahaIT Sovereign Cloud & Two-Leg Payment Portal",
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
      <body
        className={`${plusJakartaSans.variable} ${inter.variable} ${cormorantGaramond.variable} ${geistMono.variable} ${notoDevanagari.variable} antialiased`}
      >
        <LocaleProvider>
          <SmoothScrollProvider>{children}</SmoothScrollProvider>
        </LocaleProvider>
      </body>
    </html>
  );
}
