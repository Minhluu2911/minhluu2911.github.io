import type { Metadata } from "next";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { news } from "@/data/news";

export const metadata: Metadata = {
  title: "News",
  description: "News and updates from Minh Luu.",
  alternates: { canonical: "/news" },
};

export default function NewsPage() {
  return (
    <>
      <SiteHeader active="news" />
      <main id="main">
        <div className="frame head">
          <h1>News</h1>
        </div>
        <section className="frame part">
          <ul className="entries">
            {news.map((item, i) => (
              <li key={i}>
                <time className="when">{item.date}</time>
                <div>{item.text}</div>
              </li>
            ))}
          </ul>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
