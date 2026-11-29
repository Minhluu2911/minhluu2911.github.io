// The portrait on the home page is shown in 3D: every pixel of the photo, pushed towards the
// viewer by its depth. This script makes the depth map, with a depth model (Depth Anything V2
// Small) that runs on this computer or on GitHub's build machine. The photo is not sent anywhere.
//
//   npm run portrait                          make the depth map of the current photo, if it is missing
//   npm run portrait -- path/to/photo.jpg     use a new photo (cropped to 2:3 around its centre)
//
// The usual way to change the photo is on the home page, signed in as the owner. That saves the
// photo; the depth map is then made here when the site is rebuilt (see .github/workflows/deploy.yml).
//
// Files, all in public/images/portrait/ and named after the id in src/data/portrait.json:
//   <id>-still.jpg   800 x 1200   shown first, and kept if a browser cannot draw 3D
//   <id>-color.jpg   360 x 540    the colour of each point
//   <id>-depth.png   360 x 540    the depth of each point: red and green hold a 16-bit value
//                                 (65535 = nearest), blue = 255 marks a point to leave out
//   <id>-og.jpg      600 x 600    the picture shown when the site is shared in a chat or on social media
//
// The depth model needs one extra package that the site itself does not use:
//   npm install --no-save @huggingface/transformers

import { existsSync } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dataFile = path.join(root, "src/data/portrait.json");
const folder = path.join(root, "public/images/portrait");
const file = (id, kind) => path.join(folder, `${id}-${kind}.${kind === "depth" ? "png" : "jpg"}`);
const W = 360;
const H = 540;
const MODEL = "onnx-community/depth-anything-v2-small";

/** Estimates the depth of a picture and writes it as a W x H PNG in the format described above. */
async function makeDepth(picture, output) {
  let transformers;
  try {
    transformers = await import("@huggingface/transformers");
  } catch {
    throw new Error("The depth model needs one more package. Run:  npm install --no-save @huggingface/transformers");
  }
  const { pipeline, RawImage, env } = transformers;
  env.cacheDir = path.join(root, ".cache/models"); // the model (about 100 MB) is downloaded once and kept here

  const estimate = await pipeline("depth-estimation", MODEL, { dtype: "fp32" });
  const { predicted_depth: depth } = await estimate(await RawImage.read(picture)); // larger = nearer
  const [h0, w0] = depth.dims.slice(-2);
  const raw = depth.data;

  // Scale to 0..1, ignoring the most extreme half percent at each end.
  const sorted = Float32Array.from(raw).sort();
  const lo = sorted[Math.floor(sorted.length * 0.005)];
  const hi = sorted[Math.ceil(sorted.length * 0.995) - 1];
  const scaled = Float32Array.from(raw, (value) => Math.min(1, Math.max(0, (value - lo) / (hi - lo))));

  // Resize to W x H, blending the four nearest values.
  const near = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    const fy = Math.min(h0 - 1, Math.max(0, ((y + 0.5) * h0) / H - 0.5));
    const y0 = Math.floor(fy);
    const y1 = Math.min(h0 - 1, y0 + 1);
    for (let x = 0; x < W; x++) {
      const fx = Math.min(w0 - 1, Math.max(0, ((x + 0.5) * w0) / W - 0.5));
      const x0 = Math.floor(fx);
      const x1 = Math.min(w0 - 1, x0 + 1);
      const tx = fx - x0;
      const top = scaled[y0 * w0 + x0] * (1 - tx) + scaled[y0 * w0 + x1] * tx;
      const bottom = scaled[y1 * w0 + x0] * (1 - tx) + scaled[y1 * w0 + x1] * tx;
      near[y * W + x] = top * (1 - (fy - y0)) + bottom * (fy - y0);
    }
  }

  // Leave out "flying" points: ones lying strictly between a much nearer and a much farther
  // neighbour. Thin things such as fence wires are kept.
  const packed = Buffer.alloc(W * H * 3);
  let kept = 0;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let highest = -Infinity;
      let lowest = Infinity;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const value = near[Math.min(H - 1, Math.max(0, y + dy)) * W + Math.min(W - 1, Math.max(0, x + dx))];
          if (value > highest) highest = value;
          if (value < lowest) lowest = value;
        }
      }
      const here = near[y * W + x];
      const flying = highest - lowest > 0.22 && highest - here > 0.07 && here - lowest > 0.07;
      const value = Math.round(here * 65535);
      packed[(y * W + x) * 3] = value >> 8;
      packed[(y * W + x) * 3 + 1] = value & 255;
      packed[(y * W + x) * 3 + 2] = flying ? 255 : 0;
      if (!flying) kept++;
    }
  }
  await mkdir(path.dirname(output), { recursive: true });
  await sharp(packed, { raw: { width: W, height: H, channels: 3 } }).png({ compressionLevel: 9 }).toFile(output);
  return kept;
}

const args = process.argv.slice(2);
const current = JSON.parse(await readFile(dataFile, "utf8")).id;

if (args[0] === "--status") {
  // for the deploy workflow: which photo is current, and whether its depth map still has to be made
  console.log(`id=${current}`);
  console.log(`missing=${!existsSync(file(current, "depth"))}`);
} else if (args[0] === "--depth-of") {
  // any picture → a depth map at any path (for checking the model's output)
  console.log(`${await makeDepth(path.resolve(args[1]), path.resolve(args[2]))} points → ${args[2]}`);
} else if (args[0]) {
  // a new photo from this computer
  const now = new Date();
  const two = (n) => String(n).padStart(2, "0");
  const id = `${now.getFullYear()}${two(now.getMonth() + 1)}${two(now.getDate())}-${two(now.getHours())}${two(now.getMinutes())}${two(now.getSeconds())}`;
  await mkdir(folder, { recursive: true });
  const still = await sharp(path.resolve(args[0])).rotate().resize(800, 1200, { fit: "cover", position: "centre" }).toBuffer();
  await sharp(still).jpeg({ quality: 86, mozjpeg: true }).toFile(file(id, "still"));
  await sharp(still).resize(W, H).jpeg({ quality: 90, mozjpeg: true }).toFile(file(id, "color"));
  await sharp(still).extract({ left: 0, top: 0, width: 800, height: 800 }).resize(600, 600).jpeg({ quality: 84, mozjpeg: true }).toFile(file(id, "og"));
  const kept = await makeDepth(file(id, "still"), file(id, "depth"));
  await writeFile(dataFile, JSON.stringify({ id }, null, 2) + "\n");
  if (current !== id) for (const kind of ["still", "color", "depth", "og"]) await rm(file(current, kind), { force: true });
  console.log(`The portrait is now ${path.basename(args[0])} (${kept} points). Files: public/images/portrait/${id}-*.`);
} else if (existsSync(file(current, "depth"))) {
  console.log(`The depth map of the current photo (${current}) is already there.`);
} else {
  const kept = await makeDepth(file(current, "still"), file(current, "depth"));
  console.log(`Made the depth map of the current photo (${current}): ${kept} points.`);
}
