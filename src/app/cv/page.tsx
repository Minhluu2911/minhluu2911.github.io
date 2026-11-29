import type { Metadata } from "next";
import { PrintButton } from "@/components/print-button";
import { Authors } from "@/components/publication";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { education, experience } from "@/data/experience";
import { publicationLink, publications } from "@/data/publications";
import { site } from "@/data/site";

export const metadata: Metadata = { title: "CV", alternates: { canonical: "/cv" } };

export default function CvPage() {
  return (
    <>
      <SiteHeader active="cv" />
      <main id="main">
        <div className="frame head">
          <h1>{site.name}</h1>
          <p className="role">{site.position}</p>
          <p className="contact">
            <span className="no-print">
              <PrintButton />
            </span>
            <a href={`mailto:${site.email}`}>{site.email}</a>
            <a href={site.scholar} target="_blank" rel="noopener">
              Google Scholar
            </a>
          </p>
        </div>

        <section className="frame part split">
          <h2>Education</h2>
          <ul className="entries">
            {education.map((row) => (
              <li key={row.org}>
                <div className="when">{row.dates}</div>
                <div>
                  <h3>{row.org}</h3>
                  <div className="what">{row.role}</div>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="frame part split">
          <h2>Experience</h2>
          <ul className="entries">
            {experience.map((row) => (
              <li key={row.org}>
                <div className="when">
                  {row.dates}
                  <br />
                  {row.location}
                </div>
                <div>
                  <h3>{row.org}</h3>
                  <div className="what">{row.role}</div>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="frame part split">
          <h2>Publications</h2>
          <div>
            <ol className="entries">
              {publications.map((pub) => (
                <li key={pub.id}>
                  <div className="when">{pub.venue}</div>
                  <div>
                    <h3>
                      <a href={publicationLink(pub)} target="_blank" rel="noopener">
                        {pub.title}
                      </a>
                    </h3>
                    <Authors pub={pub} />
                  </div>
                </li>
              ))}
            </ol>
            <p className="note">* Equal contribution.</p>
          </div>
        </section>

        <section className="frame part split">
          <h2>Service</h2>
          <p className="plain">Reviewer for NeurIPS, CVPR, ICCV and ECCV.</p>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
