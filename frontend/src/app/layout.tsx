import type { Metadata } from "next";
import "@fontsource-variable/inter-tight";
import "@fontsource-variable/mona-sans";
import "@fontsource-variable/noto-sans-devanagari";
import "./globals.css";
import "./portal.css";
import { LocaleProvider } from "@/i18n/LocaleProvider";
import { SmoothScrollProvider } from "@/components/providers/SmoothScrollProvider";
import { ThemeProvider } from "@/components/providers/ThemeProvider";
import { PortalRefreshLoader } from "@/components/ui/PortalLoader";

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('mahait_theme');if(t==='dark'){document.documentElement.classList.add('dark');document.documentElement.dataset.theme='dark';document.documentElement.style.colorScheme='dark';}}catch(e){}})();`;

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
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="antialiased">
        <ThemeProvider>
          <LocaleProvider>
            <PortalRefreshLoader />
            <SmoothScrollProvider>{children}</SmoothScrollProvider>
          </LocaleProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
