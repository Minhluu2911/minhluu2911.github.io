// The Travel page's data: what an album is, and where its files live.
//
// The list of albums is src/data/travel.json. Every photo has two JPEG copies under public/:
// a small one for the collage and a large one for the viewer. Both are named "<file>.jpg".

export type Photo = { file: string; w: number; h: number };
export type Album = { folder: string; title?: string; photos: Photo[] };

/** The heading shown for an album. The folder name is used until the album is renamed. */
export const albumTitle = (album: Album) => album.title ?? album.folder;

/** The file in the repository that lists the albums. */
export const DATA_FILE = "src/data/travel.json";

// Addresses on the site …
export const thumbUrl = (folder: string, file: string) =>
  `/images/travel-thumbs/${encodeURIComponent(folder)}/${encodeURIComponent(file)}.jpg`;
export const largeUrl = (folder: string, file: string) =>
  `/images/travel/${encodeURIComponent(folder)}/${encodeURIComponent(file)}.jpg`;

// … and the same files in the repository.
export const thumbPath = (folder: string, file: string) => `public/images/travel-thumbs/${folder}/${file}.jpg`;
export const largePath = (folder: string, file: string) => `public/images/travel/${folder}/${file}.jpg`;

/** A folder name made from an album name, in plain letters: "Đà Lạt 2026" becomes "da-lat-2026". */
export function folderName(name: string, taken: string[]): string {
  const plain = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const base = plain || "album";
  let folder = base;
  for (let n = 2; taken.includes(folder); n++) folder = `${base}-${n}`;
  return folder;
}
