// Adds photos from the computer to the Travel page:
//
//   npm run travel
//
// (The usual way to add or remove photos is on the Travel page itself, signed in as the owner.
// See README, "Travel photos". This script is the other way in, for photos that are on this computer.)
//
// How it works:
//   photos/<Album name>/<photo>                  your originals. Never published, and not in git.
//   public/images/travel/<album>/<photo>.jpg     large copies, shown when a photo is opened
//   public/images/travel-thumbs/<album>/...      small copies, shown in the collage
//   src/data/travel.json                         the list of albums and photos that the page shows
//
// Every photo in photos/ that is not on the page yet gets its two copies and a line in the list.
// The copies carry no camera data, so the place a photo was taken is not published.
// Nothing is ever removed here: albums and photos that are already on the page stay as they are.
//
// A file or folder whose name starts with "_" or "." is left out.

import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import sharp from "sharp";

const run = promisify(execFile);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const originalsDir = path.join(root, "photos");
const largeDir = path.join(root, "public/images/travel");
const thumbsDir = path.join(root, "public/images/travel-thumbs");
const output = path.join(root, "src/data/travel.json");

const isPhoto = (name) => /\.(jpe?g|png|webp|heic|heif)$/i.test(name);
const isHeic = (name) => /\.hei[cf]$/i.test(name);
const visible = (name) => !name.startsWith(".") && !name.startsWith("_");
const relative = (file) => path.relative(root, file);
const exists = (file) => stat(file).then(() => true, () => false);

/** A folder name in plain letters for a new album: "Đà Lạt 2026" becomes "da-lat-2026". Same rule as src/lib/travel.ts. */
function folderName(name, taken) {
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

let scratch; // temporary folder for converted iPhone photos
let converted = 0;

/** Opens an original. iPhone HEIC files go through macOS's own converter first, because sharp cannot read them. */
async function open(original) {
  if (!isHeic(original)) return sharp(original);
  if (process.platform !== "darwin") throw new Error("HEIC photos can only be converted on a Mac; export it as JPEG");
  scratch ??= await mkdtemp(path.join(os.tmpdir(), "travel-"));
  const jpeg = path.join(scratch, `${converted++}.jpg`);
  await run("/usr/bin/sips", ["-s", "format", "jpeg", "-s", "formatOptions", "95", original, "--out", jpeg]);
  return sharp(jpeg);
}

if (!(await exists(originalsDir))) {
  console.log("There is no photos/ folder, so nothing was changed.");
  console.log("Create photos/<Album name>/, put your photos in it, and run this again.");
  process.exit(0);
}

const albums = JSON.parse(await readFile(output, "utf8"));
const skipped = [];
let added = 0;

const names = (await readdir(originalsDir, { withFileTypes: true }))
  .filter((entry) => entry.isDirectory() && visible(entry.name))
  .map((entry) => entry.name.normalize("NFC")) // macOS stores accented names in a split form
  .sort();

for (const name of names) {
  // the album this folder belongs to: matched by its heading, or by its folder name
  let album = albums.find((each) => (each.title ?? each.folder) === name || each.folder === name);
  const files = (await readdir(path.join(originalsDir, name))).filter(visible).sort();
  let addedHere = 0;

  for (const file of files) {
    const original = path.join(originalsDir, name, file);
    if (!isPhoto(file)) {
      skipped.push(`${relative(original)} (not a JPEG, PNG, WebP or HEIC photo)`);
      continue;
    }
    if (album?.photos.some((photo) => photo.file === file)) continue; // already on the page

    const folder = album?.folder ?? folderName(name, albums.map((each) => each.folder));
    const large = path.join(largeDir, folder, `${file}.jpg`);
    const thumb = path.join(thumbsDir, folder, `${file}.jpg`);
    try {
      // rotate() applies the camera's orientation tag; writing a new JPEG leaves the camera
      // data, including the location, behind.
      const image = await open(original);
      await mkdir(path.dirname(large), { recursive: true });
      await mkdir(path.dirname(thumb), { recursive: true });
      await image.clone().rotate().resize(2400, 2400, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 84, mozjpeg: true }).toFile(large);
      await image.clone().rotate().resize(800, 800, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 78, mozjpeg: true }).toFile(thumb);
      const { width, height } = await sharp(thumb).metadata();

      if (!album) {
        album = folder === name ? { folder, photos: [] } : { folder, title: name, photos: [] };
        albums.unshift(album); // a new album goes first
      }
      album.photos.push({ file, w: width, h: height });
      addedHere++;
    } catch (error) {
      skipped.push(`${relative(original)} (${String(error.message).split("\n")[0]})`);
    }
  }

  if (addedHere > 0) console.log(`${name}: added ${addedHere} ${addedHere === 1 ? "photo" : "photos"}`);
  added += addedHere;
}

if (scratch) await rm(scratch, { recursive: true });
if (added > 0) await writeFile(output, JSON.stringify(albums, null, 2) + "\n");

console.log(added > 0 ? `Updated ${relative(output)}.` : "Nothing new in photos/: every photo there is already on the page.");
if (skipped.length > 0) {
  console.log("\nLeft out:");
  for (const line of skipped) console.log(`  ${line}`);
}
console.log("\nTo remove photos or albums, use the Travel page signed in as the owner (README, \"Travel photos\").");
