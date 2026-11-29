import { site } from "@/data/site";

// Worked out once, when the site is built.
const built = new Date();
const year = built.getFullYear();
const updated = new Intl.DateTimeFormat("en", { month: "long", year: "numeric" }).format(built);

export function SiteFooter() {
  return (
    <footer className="bottom frame">
      <p>
        &copy; {year} {site.name}. Last updated {updated}.
      </p>
      <nav aria-label="Profiles">
        <a href={`mailto:${site.email}`}>Email</a>
        <a href={site.scholar} target="_blank" rel="noopener">
          Google Scholar
        </a>
        <a href={site.github} target="_blank" rel="noopener">
          GitHub
        </a>
        <a href={site.x} target="_blank" rel="noopener">
          X
        </a>
      </nav>
    </footer>
  );
}
