import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { LandingNavbar } from "./LandingNavbar";
import { PortalFooter } from "./PortalFooter";
export function Guide({
  title,
  description,
  items,
  href,
  action,
}: {
  title: string;
  description: string;
  items: string[][];
  href: string;
  action: string;
}) {
  return (
    <>
      <LandingNavbar />
      <main id="content">
        <div className="inside">
          <div className="wrap">
            <h1>{title}</h1>
            <p>{description}</p>
          </div>
        </div>
        <section className="wrap block-section">
          <div className="guide">
            {items.map(([heading, text], i) => (
              <article key={heading}>
                <span className="tag">0{i + 1}</span>
                <h2>{heading}</h2>
                <p>{text}</p>
              </article>
            ))}
          </div>
          <Link className="pill orange mt-10" href={href}>
            {action}
            <ArrowRight />
          </Link>
        </section>
      </main>
      <PortalFooter />
    </>
  );
}
