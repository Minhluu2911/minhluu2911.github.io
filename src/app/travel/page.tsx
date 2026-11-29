import type { Metadata } from "next";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { Albums } from "@/components/travel/albums";
import travel from "@/data/travel.json";
import { justifyGallery } from "@/lib/justify";
import type { Album } from "@/lib/travel";

export const metadata: Metadata = {
  title: "Travel",
  description: "Travel photos by Minh Luu.",
  alternates: { canonical: "/travel" },
};

// The album list. It changes when photos are added or removed on this page (signed in as the
// owner, see README "Travel photos"), or with `npm run travel` on the computer.
const albums: Album[] = travel;

// Arranges every collage as soon as its markup has arrived, before the first paint, so photos do
// not jump into place when the rest of the scripts start. It is the text of the same function the
// collage uses afterwards (src/lib/justify.ts).
const ARRANGE = `(function(){var arrange=${justifyGallery.toString()};try{document.querySelectorAll(".gallery").forEach(function(g){arrange(g,"first")})}catch(e){}})()`;

export default function TravelPage() {
  return (
    <>
      <SiteHeader active="travel" />
      <main id="main">
        <div className="frame head">
          <h1>Travel</h1>
        </div>
        <Albums initial={albums} />
        <script dangerouslySetInnerHTML={{ __html: ARRANGE }} />
      </main>
      <SiteFooter />
    </>
  );
}
