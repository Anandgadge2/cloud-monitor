"use client";
import Link from "next/link";
import { Brand, useCopy } from "./LandingNavbar";
import { ArrowUp } from "lucide-react";
export function PortalFooter() {
  const c = useCopy();
  return (
    <footer className="foot">
      <div className="wrap">
        <div className="flex flex-wrap justify-between gap-9">
          <div>
            <Brand />
            <p>
              Maharashtra Information Technology Corporation
              <br />
              {c("Government of Maharashtra", "महाराष्ट्र शासन")}
            </p>
          </div>
          <div>
            <h3>{c("Quick links", "दुवे")}</h3>
            <Link href="/about">{c("About us", "परिचय")}</Link>
            <Link href="/#services">{c("Services", "सेवा")}</Link>
            <Link href="/login">{c("Sign in", "लॉगिन")}</Link>
          </div>
          <div>
            <h3>{c("Resources", "संसाधने")}</h3>
            <Link href="/workflow">{c("Workflow", "कार्यपद्धती")}</Link>
            <Link href="/compliance">{c("Compliance", "अनुपालन")}</Link>
            <Link href="/#faq">{c("FAQs", "प्रश्नोत्तरे")}</Link>
          </div>
          <a className="pill" href="#" aria-label={c("Back to top", "वर जा")}>
            <ArrowUp />
          </a>
        </div>
        <div className="mt-14 border-t border-white/20 pt-6 text-sm">
          {c("Developed by", "विकसक")} PugArch Technology Private Limited
        </div>
      </div>
    </footer>
  );
}
