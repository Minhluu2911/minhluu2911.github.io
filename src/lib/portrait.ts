// The portrait on the home page: which photo is current, and where its files live.
//
// src/data/portrait.json names the current photo by an id. Its files are in public/images/portrait/:
//   <id>-still.jpg  800 x 1200  shown first, and kept if a browser cannot draw 3D
//   <id>-color.jpg  360 x 540   the colour of each point of the 3D view
//   <id>-depth.png  360 x 540   the depth of each point; made by `npm run portrait`, or when the site is built
//   <id>-og.jpg     600 x 600   the picture shown when the site is shared
// A new photo gets a new id, so a browser never pairs a new photo with the depth of an old one.

export type PortraitKind = "still" | "color" | "depth" | "og";
export const PORTRAIT_KINDS: PortraitKind[] = ["still", "color", "depth", "og"];

/** The file in the repository that names the current photo. */
export const PORTRAIT_FILE = "src/data/portrait.json";

const fileName = (id: string, kind: PortraitKind) => `${id}-${kind}.${kind === "depth" ? "png" : "jpg"}`;
export const portraitUrl = (id: string, kind: PortraitKind) => `/images/portrait/${fileName(id, kind)}`;
export const portraitPath = (id: string, kind: PortraitKind) => `public/images/portrait/${fileName(id, kind)}`;

/** Width divided by height of the portrait. */
export const PORTRAIT_SHAPE = 2 / 3;

/**
 * The part of a photo that fills the portrait's frame. `position` says which part when the photo
 * does not have the frame's shape: 0 is the left or top end, 1 the right or bottom end. This is the
 * same rule as the CSS that previews it (object-fit: cover with object-position).
 */
export function cropRect(width: number, height: number, position: { x: number; y: number }) {
  let w = width;
  let h = width / PORTRAIT_SHAPE;
  if (h > height) {
    h = height;
    w = height * PORTRAIT_SHAPE;
  }
  return { x: (width - w) * position.x, y: (height - h) * position.y, w, h };
}
