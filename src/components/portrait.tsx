"use client";
/* eslint-disable @next/next/no-img-element -- a photo the owner has just saved, shown from memory */

import { lazy, Suspense, useState, useSyncExternalStore } from "react";
import { PointCloud } from "@/components/point-cloud";
import { readToken, subscribe } from "@/lib/owner";
import { portraitUrl } from "@/lib/portrait";

// The "Change photo" button and its panel. Downloaded only by the owner's browser.
const PortraitTools = lazy(() => import("@/components/owner/portrait-tools"));

/**
 * The portrait on the home page, in 3D. `id` names the current photo (src/data/portrait.json).
 * The owner, signed in, also gets a button to change it.
 */
export function Portrait({ id, alt }: { id: string; alt: string }) {
  const owner = useSyncExternalStore(
    subscribe,
    () => readToken() !== null,
    () => false,
  );
  // A photo saved during this visit. The public site shows it, in 3D, once it has been rebuilt.
  const [saved, setSaved] = useState<string | null>(null);

  return (
    <figure>
      {saved ? (
        <div className="cloud">
          <img src={saved} alt={alt} width={800} height={1200} />
        </div>
      ) : (
        <PointCloud color={portraitUrl(id, "color")} depth={portraitUrl(id, "depth")} fallback={portraitUrl(id, "still")} alt={alt} />
      )}
      {owner && (
        <Suspense fallback={null}>
          <PortraitTools onSaved={setSaved} />
        </Suspense>
      )}
    </figure>
  );
}
