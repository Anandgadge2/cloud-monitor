"use client";
import { useEffect, useRef, useState } from "react";
import { animate, useInView, useReducedMotion } from "framer-motion";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Building2,
  Cloud,
  FileCheck2,
  Wallet,
  ShieldCheck,
  Plus,
  Headset,
  ClipboardList,
} from "lucide-react";
import { LandingNavbar, useCopy } from "@/components/layout/LandingNavbar";
import { PortalFooter } from "@/components/layout/PortalFooter";

function Counter({ value }: { value: number }) {
  const ref = useRef<HTMLElement>(null);
  const visible = useInView(ref, { once: true });
  const reduced = useReducedMotion();
  useEffect(() => {
    if (!visible || reduced) return;
    const animation = animate(0, value, {
      duration: 0.85,
      onUpdate: (n) => {
        if (ref.current) ref.current.textContent = String(Math.round(n));
      },
    });
    return () => animation.stop();
  }, [visible, value, reduced]);
  return <strong ref={ref}>{value}</strong>;
}
export default function LandingPage() {
  const c = useCopy();
  const rail = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  function moveCards(direction: number) {
    const strip = rail.current;
    if (!strip) return;
    const step =
      strip.children[1].getBoundingClientRect().left -
      strip.children[0].getBoundingClientRect().left;
    const max = strip.scrollWidth - strip.clientWidth;
    const current = strip.scrollLeft;
    const left =
      direction === 1 && current >= max - 1
        ? 0
        : direction === -1 && current <= 1
          ? max
          : current + direction * step;
    strip.scrollTo({ left, behavior: reduced ? "instant" : "smooth" });
  }
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("");
  const services = [
    [
      Cloud,
      c("Cloud requisitions", "क्लाउड मागण्या"),
      c(
        "Select compute, storage and database services from approved rate cards and submit a bill of quantities.",
        "मंजूर दरपत्रकातून संगणन, संचयन आणि डेटाबेस सेवा निवडा आणि परिमाणपत्र सादर करा.",
      ),
      "requisitions",
      "cloud-datacenter.jpg",
      "request boq compute cloud",
    ],
    [
      FileCheck2,
      c("Work orders", "कार्यादेश"),
      c(
        "Follow departmental approval, technical review and financial sanction. Download the work order once issued.",
        "विभागीय मंजुरी, तांत्रिक छाननी आणि वित्तीय मंजुरीचा मागोवा घ्या. जारी केलेला कार्यादेश डाउनलोड करा.",
      ),
      "requisitions",
      "contract.webp",
      "approval pdf sanction work order",
    ],
    [
      Wallet,
      c("Payments", "देयके"),
      c(
        "Submit invoices and track transfers from the department to MahaIT and from MahaIT to the provider.",
        "चलने सादर करा आणि विभागाकडून महाआयटीला व महाआयटीकडून प्रदात्याला झालेली देयके तपासा.",
      ),
      "payments",
      "finance.webp",
      "invoice payment utr billing",
    ],
    [
      Building2,
      c("Department registration", "विभाग नोंदणी"),
      c(
        "Register a department, add projects and record sanctioned budgets.",
        "विभागाची नोंदणी करा, प्रकल्प जोडा आणि मंजूर निधी नोंदवा.",
      ),
      "onboarding?tab=departments",
      "team.webp",
      "onboarding project budget department",
    ],
    [
      ClipboardList,
      c("Provider onboarding", "प्रदाता नोंदणी"),
      c(
        "Submit empanelment documents, bank details and service rate cards for verification.",
        "पडताळणीसाठी नोंदणी कागदपत्रे, बँक तपशील आणि दरपत्रके सादर करा.",
      ),
      "onboarding?tab=csps",
      "gov-command-center.jpg",
      "csp kyc supplier provider",
    ],
    [
      ShieldCheck,
      c("Audit records", "लेखापरीक्षण"),
      c(
        "Review recorded actions and export reports for audit.",
        "नोंदवलेल्या कृती तपासा आणि लेखापरीक्षणासाठी अहवाल निर्यात करा.",
      ),
      "audit",
      "meeting.webp",
      "audit logs excel",
    ],
  ] as const;
  const matches = services.filter(([, title, desc, , , keys]) =>
    filter
      .toLowerCase()
      .split(/\s+/)
      .every((word) =>
        (title + " " + desc + " " + keys).toLowerCase().includes(word),
      ),
  );
  const faqs = [
    [
      c("Who can sign in?", "कोण लॉगिन करू शकते?"),
      c(
        "Department officers, providers, MahaIT staff and auditors with an assigned account can sign in. Contact your organisation’s portal administrator to request access.",
        "नियुक्त खाते असलेले विभागीय अधिकारी, सेवा प्रदाते, महाआयटी कर्मचारी आणि लेखापरीक्षक लॉगिन करू शकतात. प्रवेशासाठी संस्थेच्या पोर्टल प्रशासकाशी संपर्क साधा.",
      ),
    ],
    [
      c(
        "What do I need to request cloud services?",
        "क्लाउड मागणीसाठी काय आवश्यक आहे?",
      ),
      c(
        "Start with a registered project and a sanctioned budget. Choose an approved provider, then specify service quantities and duration.",
        "नोंदणीकृत प्रकल्प आणि मंजूर निधी आवश्यक आहे. मंजूर प्रदाता निवडा, सेवा, प्रमाण व कालावधी नोंदवा.",
      ),
    ],
    [
      c("Where can I find a work order?", "कार्यादेश कुठे मिळेल?"),
      c(
        "Open Requisitions and locate the approved request. A work order becomes available after financial sanction.",
        "मागण्या विभागात मंजूर मागणी शोधा. वित्तीय मंजुरीनंतर कार्यादेश उपलब्ध होतो.",
      ),
    ],
    [
      c("How do I track an invoice?", "चलनाचा मागोवा कसा घ्यावा?"),
      c(
        "Open Payments and find the invoice for your work order. Check both the departmental remittance and the provider payment.",
        "देयके विभागात कार्यादेशानुसार चलन शोधा. विभागाने जमा केलेली रक्कम आणि प्रदात्याचे देयक तपासा.",
      ),
    ],
    [
      c("Why can’t I access a service?", "मला सेवा का उपलब्ध नाही?"),
      c(
        "Your role determines which records and actions are available. Ask your administrator to check your assigned role and organisation.",
        "उपलब्ध नोंदी आणि कृती तुमच्या भूमिकेवर अवलंबून असतात. प्रशासकाकडून भूमिका आणि संस्था तपासून घ्या.",
      ),
    ],
  ];
  return (
    <>
      <LandingNavbar />
      <main id="content">
        <section className="hero">
          <div className="wrap hero-grid">
            <div className="hero-copy space-y-5">
              <div className="inline-flex items-center gap-2 border border-white/25 bg-black/35 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-white/90">
                <span className="h-1.5 w-1.5 bg-[#fe6b02]" aria-hidden="true" />
                {c("Government of Maharashtra · MahaIT", "महाराष्ट्र शासन · महाआयटी")}
              </div>
              <h1>
                {c("Cloud services,", "क्लाउड सेवा,")}
                <br />
                {c("all in one place.", "एकाच ठिकाणी.")}
              </h1>
              <form
                className="glass search"
                role="search"
                onSubmit={(e) => {
                  e.preventDefault();
                  setFilter(query.trim());
                  const results = document.getElementById("services");
                  results?.focus({ preventScroll: true });
                  results?.scrollIntoView({
                    behavior: window.matchMedia(
                      "(prefers-reduced-motion: reduce)",
                    ).matches
                      ? "instant"
                      : "smooth",
                  });
                }}
              >
                <input
                  type="search"
                  aria-label={c("Search services", "सेवा शोधा")}
                  placeholder={c("Search services", "सेवा शोधा")}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
                <button className="pill">{c("Search", "शोधा")}</button>
              </form>
            </div>
            <Link className="glass feature" href="/about">
              <div className="photo mumbai" />
              <div>
                <span className="tag">{c("About Us", "परिचय")}</span>
                <ArrowUpRight size={39} />
                <h2>
                  {c("Cloud for", "महाराष्ट्रासाठी")}
                  <br />
                  {c("Maharashtra.", "क्लाउड सेवा.")}
                </h2>
              </div>
            </Link>
            <p>
              {c(
                "Request cloud services, download work orders and track payments for Maharashtra’s departments with MahaIT.",
                "महाआयटीसह महाराष्ट्रातील विभागांसाठी क्लाउड सेवा मागवा, कार्यादेश डाउनलोड करा आणि देयकांचा मागोवा घ्या.",
              )}
            </p>
            <div className="chips">
              {services.slice(0, 5).map(([, title, , url]) => (
                <Link className="glass" key={title} href={"/dashboard/" + url}>
                  {title}
                </Link>
              ))}
            </div>
          </div>
        </section>
        <section className="wrap block-section about">
          <Link href="/about" className="tag">
            {c("About Us", "परिचय")}
          </Link>
          <p>
            {c(
              "MahaIT brings departments and cloud providers together. Start with a project budget, choose services from approved rate cards and follow each request through review, work order and payment.",
              "महाआयटी विभाग आणि क्लाउड सेवा प्रदात्यांना एकत्र आणते. प्रकल्पाच्या अंदाजपत्रकानुसार मंजूर दरपत्रकातून सेवा निवडा. मागणीपासून छाननी, कार्यादेश आणि देयकापर्यंत प्रत्येक टप्पा तपासा.",
            )}
          </p>
          <div className="stats">
            <Link href="/workflow">{c("How it works", "कार्यपद्धती")} ↗</Link>
            {[
              [4, c("Workflow stages", "कार्यप्रवाहाचे टप्पे")],
              [7, c("User roles", "वापरकर्ता भूमिका")],
              [2, c("Payment stages", "देयकाचे टप्पे")],
            ].map(([n, label]) => (
              <div key={label}>
                <Counter value={Number(n)} />
                {label}
              </div>
            ))}
          </div>
          <div className="pair">
            <div className="photo team" />
            <div className="photo office" />
          </div>
        </section>
        <section className="block-section haze" id="quick">
          <span className="tag">{c("I want to", "मला करायचे आहे")}</span>
          <h2>{c("Get it done online", "ऑनलाइन सेवा")}</h2>
          <div className="rail" ref={rail}>
            {services.map(([Icon, title, , url, img]) => (
              <Link key={title} href={"/dashboard/" + url}>
                <div
                  className="photo"
                  style={{ backgroundImage: "url(/images/" + img + ")" }}
                />
                <div className="caption">
                  <ArrowUpRight />
                  <Icon size={27} />
                  {title}
                </div>
              </Link>
            ))}
          </div>
          <div className="flex justify-center gap-2 mt-6">
            <button
              className="pill"
              aria-label={c("Previous services", "मागील सेवा")}
              onClick={() => moveCards(-1)}
            >
              <ArrowRight className="rotate-180" size={18} />
            </button>
            <button
              className="pill"
              aria-label={c("Next services", "पुढील सेवा")}
              onClick={() => moveCards(1)}
            >
              <ArrowRight size={18} />
            </button>
          </div>
        </section>
        <section className="block-section dark" id="services" tabIndex={-1}>
          <div className="wrap">
            <span className="tag">{c("Service directory", "सेवा सूची")}</span>
            <h2 aria-live="polite">
              {filter
                ? matches.length
                  ? c("Search results", "शोध परिणाम")
                  : c("No services found", "सेवा आढळल्या नाहीत")
                : c("Explore cloud services", "क्लाउड सेवा पहा")}
            </h2>
            {filter && (
              <button
                className="pill mb-8"
                onClick={() => {
                  setFilter("");
                  setQuery("");
                }}
              >
                {c("Show all services", "सर्व सेवा पहा")}
              </button>
            )}
            {matches.map(([Icon, title, body, url, img], index) => (
              <Link className="service" href={"/dashboard/" + url} key={title}>
                <div>
                  <div className="flex items-center gap-3 text-white/45 text-xs font-mono tracking-widest">
                    <span>{String(index + 1).padStart(2, "0")}</span>
                    <span className="h-px w-6 bg-white/25" aria-hidden="true" />
                    <Icon size={18} className="text-[#fe6b02]" />
                  </div>
                  <h3>{title}</h3>
                  <span>
                    {c("Open service", "सेवा उघडा")} <ArrowUpRight size={17} />
                  </span>
                </div>
                <p>{body}</p>
                <div
                  className="photo"
                  style={{ backgroundImage: "url(/images/" + img + ")" }}
                />
              </Link>
            ))}
          </div>
        </section>
        <section className="wrap block-section" id="faq">
          <span className="tag">{c("Common Questions", "प्रश्नोत्तरे")}</span>
          <h2>{c("Frequently Asked Questions", "वारंवार विचारले जाणारे प्रश्न")}</h2>
          <div className="questions">
            <aside>
              <Headset />
              <h3>{c("Need help signing in?", "लॉगिनसाठी मदत हवी आहे?")}</h3>
              <p>
                {c(
                  "Contact your portal administrator to check your account and assigned role.",
                  "खाते आणि भूमिका तपासण्यासाठी पोर्टल प्रशासकाशी संपर्क साधा.",
                )}
              </p>
              <Link className="pill orange" href="/compliance">
                {c("View roles", "भूमिका पहा")}
                <ArrowRight />
              </Link>
            </aside>
            <div>
              {faqs.map(([q, a]) => (
                <details key={q}>
                  <summary>
                    {q}
                    <Plus size={20} />
                  </summary>
                  <p>{a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
        <section className="block-section orange closing">
          <div className="wrap">
            <div className="photo office" />
            <div>
              <span className="tag">MahaIT Cloud</span>
              <h2>{c("Ready to get started?", "सुरुवात करूया?")}</h2>
              <Link href="/login" className="pill">
                {c("Sign in to your account", "खात्यात लॉगिन करा")}
                <ArrowRight />
              </Link>
            </div>
            <div className="photo team" />
          </div>
          <div className="ticker" aria-hidden="true">
            <div>
              {[0, 1, 2, 3].map((n) => (
                <span key={n}>
                  {services.map((s) => s[1]).join("　✦　")}　✦
                </span>
              ))}
            </div>
          </div>
        </section>
      </main>
      <PortalFooter />
    </>
  );
}
