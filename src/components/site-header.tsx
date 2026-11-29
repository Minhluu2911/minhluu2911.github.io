import Link from "next/link";
import { ThemeToggle } from "@/components/theme-toggle";
import { site } from "@/data/site";

export type PageId = "home" | "news" | "travel" | "cv";

const links: { id: PageId | "research"; href: string; label: string }[] = [
  { id: "research", href: "/#research", label: "Research" },
  { id: "news", href: "/news", label: "News" },
  { id: "travel", href: "/travel", label: "Travel" },
  { id: "cv", href: "/cv", label: "CV" },
];

/** The line at the top of every page: the name on the left; the pages and the light/dark button on the right. */
export function SiteHeader({ active }: { active: PageId }) {
  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className="top frame">
        <Link className="name" href="/">
          {site.name}
        </Link>
        <div className="side">
          <nav aria-label="Main">
            {links.map((link) => (
              <Link key={link.id} href={link.href} aria-current={active === link.id ? "page" : undefined}>
                {link.label}
              </Link>
            ))}
          </nav>
          <ThemeToggle />
        </div>
      </header>
    </>
  );
}
