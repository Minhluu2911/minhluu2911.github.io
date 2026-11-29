import { Fragment } from "react";
import { people, type Publication } from "@/data/publications";

/** The author line: my name in bold, co-authors linked to their pages, * for equal contribution. */
export function Authors({ pub }: { pub: Publication }) {
  return (
    <p className="authors">
      {pub.authors.map((author, i) => {
        const person: { name: string; website?: string; me?: boolean } = people[author.id];
        const mark = author.equal ? "*" : "";
        return (
          <Fragment key={author.id}>
            {i > 0 && ", "}
            {person.me ? (
              <span className="me">{person.name}</span>
            ) : person.website ? (
              <a href={person.website} target="_blank" rel="noopener">
                {person.name}
              </a>
            ) : (
              person.name
            )}
            {mark}
          </Fragment>
        );
      })}
    </p>
  );
}
