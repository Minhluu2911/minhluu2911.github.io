"use client";
/* eslint-disable @next/next/no-img-element -- images are prepared ahead of time; the site is a static export */

import { useState } from "react";
import { Authors } from "@/components/publication";
import { publicationLink, publications, topics, type Topic } from "@/data/publications";

/** The research list on the home page, with buttons that narrow it to one area. */
export function Research() {
  const [topic, setTopic] = useState<Topic | "All">("All");
  const shown = publications.filter((pub) => topic === "All" || pub.topic === topic);

  return (
    <>
      <div className="filters" role="group" aria-label="Filter research by area">
        {(["All", ...topics] as const).map((name) => (
          <button key={name} type="button" className="chip" aria-pressed={topic === name} onClick={() => setTopic(name)}>
            {name}
          </button>
        ))}
      </div>

      <ol className="works">
        {shown.map((pub) => {
          const link = publicationLink(pub);
          const fit = pub.image.fit === "cover" ? "cover" : undefined;
          return (
            <li className="work" key={pub.id} id={pub.id}>
              <a className="media" href={link} target="_blank" rel="noopener" tabIndex={-1} aria-hidden="true">
                <img
                  className={fit}
                  src={`/images/${pub.image.src}`}
                  alt=""
                  width={pub.image.width}
                  height={pub.image.height}
                  loading="lazy"
                  decoding="async"
                />
                {pub.animation && (
                  <img
                    className={fit ? `anim ${fit}` : "anim"}
                    src={`/images/${pub.animation}`}
                    alt=""
                    width={pub.image.width}
                    height={pub.image.height}
                    loading="lazy"
                    decoding="async"
                  />
                )}
              </a>
              <div>
                <p className="venue">
                  {pub.venue}
                  {pub.venueNote && <span> {pub.venueNote}</span>}
                </p>
                <h3>
                  <a href={link} target="_blank" rel="noopener">
                    {pub.title}
                  </a>
                </h3>
                <Authors pub={pub} />
                <p className="desc">{pub.description}</p>
                <p className="links">
                  {pub.projectPage && (
                    <a href={pub.projectPage} target="_blank" rel="noopener">
                      Project page
                    </a>
                  )}
                  <a href={`https://arxiv.org/abs/${pub.arxiv}`} target="_blank" rel="noopener">
                    arXiv
                  </a>
                </p>
              </div>
            </li>
          );
        })}
      </ol>
    </>
  );
}
