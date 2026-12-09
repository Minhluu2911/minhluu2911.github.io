import type { Metadata } from "next";
import Link from "next/link";
import { Portrait } from "@/components/portrait";
import { Research } from "@/components/research";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { education, experience } from "@/data/experience";
import { news } from "@/data/news";
import portrait from "@/data/portrait.json";
import { site } from "@/data/site";
import { portraitUrl } from "@/lib/portrait";

export const metadata: Metadata = { alternates: { canonical: "/" } };

// Tells search engines who this page is about.
const jsonLd = {
  "@context": "https://schema.org",
  "@type": "Person",
  name: site.name,
  url: site.url,
  image: `${site.url}${portraitUrl(portrait.id, "og")}`,
  jobTitle: "M.S. student in Computer Science",
  affiliation: { "@type": "CollegeOrUniversity", name: "University of Illinois Urbana-Champaign" },
  sameAs: [site.scholar, site.github, site.x],
};

export default function Home() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <SiteHeader active="home" />

      <main id="main">
        {/* ===== Intro: the text, and the portrait as a point cloud ===== */}
        <section className="intro frame">
          <div>
            <h1>{site.name}</h1>
            <p className="role">
              M.S. student in Computer Science at{" "}
              <a href="https://siebelschool.illinois.edu/" target="_blank" rel="noopener">
                UIUC
              </a>
              , advised by{" "}
              <a href="https://www.fanlai.me/" target="_blank" rel="noopener">
                Prof.&nbsp;Fan&nbsp;Lai
              </a>
              .
            </p>

            <div className="bio">
              <p>
                Hi, I&rsquo;m currently a Master&rsquo;s student in Computer Science (MS CS) at the{" "}
                <a href="https://siebelschool.illinois.edu/admissions/graduate" target="_blank" rel="noopener">
                  University of Illinois Urbana-Champaign (UIUC)
                </a>
                , working on video world models and generative models. In Summer 2026, I was a Research Intern at{" "}
                <a href="https://www.apple.com/" target="_blank" rel="noopener">
                  Apple
                </a>
                , working on 3D building reconstruction for Apple Maps mentored by{" "}
                <a href="https://feedforward.github.io" target="_blank" rel="noopener">
                  Krishna Uppala
                </a>{" "}
                and{" "}
                <a href="https://martin-danelljan.github.io" target="_blank" rel="noopener">
                  Dr. Martin Danelljan
                </a>
                . Previously, I was an AI Research Resident at{" "}
                <a href="https://www.vinai.io/" target="_blank" rel="noopener">
                  VinAI Research (acquired by Qualcomm)
                </a>
                , working on 3D generative models and 3D scene understanding mentored by{" "}
                <a href="https://sonhua.github.io/" target="_blank" rel="noopener">
                  Prof. Binh-Son Hua
                </a>{" "}
                and{" "}
                <a href="https://www.khoinguyen.org/" target="_blank" rel="noopener">
                  Dr. Khoi Nguyen
                </a>
                . I earned my B.S. in Computer Science from{" "}
                <a href="https://hcmut.edu.vn/" target="_blank" rel="noopener">
                  Ho Chi Minh City University of Technology
                </a>{" "}
                in 2023.
              </p>
              <p>I&rsquo;m interested in world models, generative models, 3D vision, and embodied AI.</p>
              <p>
                Outside of research, I enjoy going to the gym, playing badminton, running, and traveling. I&rsquo;m
                currently planning to run my first half marathon at the{" "}
                <a
                  href="https://raceroster.com/events/2027/129866/christie-clinic-illinois-race-weekend-2027"
                  target="_blank"
                  rel="noopener"
                >
                  Christie Clinic Illinois Race Weekend 2027
                </a>
                , aiming for a sub-2 finish.
              </p>
            </div>

            <p className="contact">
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
              <Link href="/cv">CV</Link>
            </p>
          </div>

          <Portrait id={portrait.id} alt={`Portrait of ${site.name}`} />
        </section>

        {/* ===== News ===== */}
        <section className="frame part split">
          <h2>News</h2>
          <div>
            <ul className="entries">
              {news.slice(0, 5).map((item, i) => (
                <li key={i}>
                  <time className="when">{item.date}</time>
                  <div>{item.text}</div>
                </li>
              ))}
            </ul>
            <p className="after">
              <Link href="/news">All news</Link>
            </p>
          </div>
        </section>

        {/* ===== Experience ===== */}
        <section className="frame part split">
          <h2>Experience</h2>
          <ul className="entries">
            {experience.slice(0, 3).map((row) => (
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

        {/* ===== Education ===== */}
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

        {/* ===== Research ===== */}
        <section id="research" className="frame part">
          <h2>Research</h2>
          <Research />
          <p className="note">* Equal contribution.</p>
        </section>
      </main>

      <SiteFooter />
    </>
  );
}
