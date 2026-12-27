"use client";
import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, ChevronDown, Menu, X } from "lucide-react";
import { useAppLocale } from "@/i18n/LocaleProvider";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
export function useCopy() {
  const { locale } = useAppLocale();
  return (en: string, mr: string) => (locale === "mr" ? mr : en);
}
export function Brand() {
  return (
    <Link className="brand" href="/">
      <i />
      MahaIT Cloud
    </Link>
  );
}
export function LandingNavbar() {
  const c = useCopy(),
    { toggleLocale } = useAppLocale(),
    pathname = usePathname();
  const [menu, setMenu] = useState(false),
    [drop, setDrop] = useState("");
  function close() {
    setMenu(false);
    setDrop("");
  }
  function item(url: string, name: string) {
    return (
      <Link
        href={url}
        key={url}
        aria-current={pathname === url ? "page" : undefined}
        onClick={close}
      >
        {name}
      </Link>
    );
  }
  function group(name: string, items: React.ReactNode) {
    return (
      <div
        className="group-nav"
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) setDrop("");
        }}
      >
        <button
          aria-expanded={drop === name}
          onClick={() => setDrop(drop === name ? "" : name)}
        >
          {name}
          <ChevronDown size={16} />
        </button>
        {drop === name && <div className="dropdown">{items}</div>}
      </div>
    );
  }
  return (
    <header
      className="mast wrap"
      onKeyDown={(e) => {
        if (e.key === "Escape") close();
      }}
    >
      <a href="#content" className="skip">
        {c("Skip to content", "मुख्य मजकुरावर जा")}
      </a>
      <Brand />
      <nav id="main-nav" className={menu ? "glass expanded" : "glass"}>
        {item("/", c("Home", "मुख्यपृष्ठ"))}
        {item("/about", c("About", "परिचय"))}
        {group(
          c("Services", "सेवा"),
          <>
            {item("/#services", c("All services", "सर्व सेवा"))}
            {item("/dashboard/onboarding", c("Onboarding", "नोंदणी"))}
            {item("/dashboard/requisitions", c("Requisitions", "मागण्या"))}
            {item("/dashboard/payments", c("Payments", "देयके"))}
          </>,
        )}
        {item("/workflow", c("Workflow", "कार्यपद्धती"))}
        {group(
          c("Resources", "संसाधने"),
          <>
            {item("/compliance", c("Access & compliance", "प्रवेश व अनुपालन"))}
            {item("/#faq", c("FAQs", "प्रश्नोत्तरे"))}
          </>,
        )}
        <button
          onClick={() => {
            toggleLocale();
            close();
          }}
        >
          {c("मराठी", "English")}
        </button>
      </nav>
      <div className="flex items-center gap-2 shrink-0">
        <ThemeToggle variant="dark" compact className="h-[46px] w-[46px]" />
        <Link href={pathname === "/login" ? "/" : "/login"} className="pill">
          {pathname === "/login" ? c("Home", "मुख्यपृष्ठ") : c("Sign in", "लॉगिन")}
          <ArrowRight size={21} />
        </Link>
      </div>
      <button
        className="mobile-menu"
        aria-controls="main-nav"
        aria-expanded={menu}
        aria-label={c("Menu", "मेनू")}
        onClick={() => setMenu(!menu)}
      >
        {menu ? <X /> : <Menu />}
      </button>
    </header>
  );
}
