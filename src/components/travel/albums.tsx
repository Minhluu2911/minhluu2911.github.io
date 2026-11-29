"use client";

import { lazy, Suspense, useSyncExternalStore } from "react";
import { AlbumList } from "@/components/travel/album-list";
import { subscribe, wantsAdmin } from "@/lib/owner";
import type { Album } from "@/lib/travel";

// The tools for adding and removing photos. Downloaded only by the owner's browser.
const Admin = lazy(() => import("@/components/travel/admin"));

/**
 * The Travel page's albums. Visitors get the list that was built into the site.
 * The owner, once signed in (see src/lib/owner.ts), gets the same page with tools on it.
 */
export function Albums({ initial }: { initial: Album[] }) {
  const admin = useSyncExternalStore(subscribe, wantsAdmin, () => false);
  if (!admin) return <AlbumList albums={initial} />;
  return (
    <Suspense fallback={<AlbumList albums={initial} />}>
      <Admin initial={initial} />
    </Suspense>
  );
}
