// What the Travel page's collage needs from the owner tools when the owner is signed in.
// (Whether someone is signed in at all is in src/lib/owner.ts.)

import { createContext, type ComponentType } from "react";
import type { Album } from "@/lib/travel";

export type TravelAdmin = {
  /** A change is being saved; controls wait. */
  busy: boolean;
  /** Photos ticked for removal, as "<folder>/<file>". */
  selected: ReadonlySet<string>;
  toggle(folder: string, file: string): void;
  /**
   * A photo that was added but is not on the public site yet (the site is rebuilt a couple of
   * minutes after each change): fetch it another way. Resolves to an address to show, or null.
   */
  recover(kind: "thumb" | "large", folder: string, file: string): Promise<string | null>;
  /** The buttons under an album's heading. */
  AlbumTools: ComponentType<{ album: Album }>;
};

/** Null for visitors. */
export const TravelAdminContext = createContext<TravelAdmin | null>(null);
export const photoKey = (folder: string, file: string) => `${folder}/${file}`;
