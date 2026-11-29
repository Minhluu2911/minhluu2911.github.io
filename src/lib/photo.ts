// Turns a photo picked on a phone or computer into the JPEG copies the site uses: two for the
// Travel page, three for the portrait on the home page.
// This runs in the browser, before anything is sent: the copies are drawn afresh, so the camera
// data stored inside the original (including the place it was taken) never leaves the device.

export type Prepared = {
  /** For the viewer: at most 2400 px on the long side. */
  large: Blob;
  /** For the collage: at most 800 px on the long side. */
  thumb: Blob;
  /** Size of the small copy; the page uses it to know the photo's shape. */
  w: number;
  h: number;
};

const LARGE = 2400;
const THUMB = 800;
/** Phones refuse to create a drawing surface bigger than this many pixels. */
const MAX_AREA = 16_000_000;

function surface(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser could not prepare the photo.");
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  return { canvas, context };
}

type Region = { x: number; y: number; w: number; h: number };

/** Draws a region of a picture at a smaller size. */
function resample(source: CanvasImageSource, region: Region, width: number, height: number): HTMLCanvasElement {
  // Halve step by step: one big reduction in a single step loses fine detail unevenly.
  let current = { source, ...region };
  const scraps: HTMLCanvasElement[] = [];
  while (current.w / 2 > width) {
    let w = Math.ceil(current.w / 2);
    let h = Math.ceil(current.h / 2);
    while (w * h > MAX_AREA && w / 2 > width) {
      w = Math.ceil(w / 2);
      h = Math.ceil(h / 2);
    }
    const step = surface(w, h);
    step.context.drawImage(current.source, current.x, current.y, current.w, current.h, 0, 0, w, h);
    scraps.push(step.canvas);
    current = { source: step.canvas, x: 0, y: 0, w, h };
  }

  const out = surface(width, height);
  out.context.fillStyle = "#fff"; // JPEG has no transparency
  out.context.fillRect(0, 0, width, height);
  out.context.drawImage(current.source, current.x, current.y, current.w, current.h, 0, 0, width, height);
  for (const scrap of scraps) scrap.width = scrap.height = 0; // give the memory back now, not later
  return out.canvas;
}

function jpeg(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("This browser could not prepare the photo."))), "image/jpeg", quality);
  });
}

export type Picture = { image: HTMLImageElement; width: number; height: number; release(): void };

/** Opens a picked file as a picture. Throws, with a message for the owner, if the browser cannot read it as one. */
export async function readPicture(file: File): Promise<Picture> {
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.decoding = "async";
  const release = () => {
    image.src = "";
    URL.revokeObjectURL(url);
  };
  try {
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("unreadable"));
      image.src = url;
    });
    // The browser has already turned the picture upright, following the camera's orientation mark.
    if (!image.naturalWidth || !image.naturalHeight) throw new Error("unreadable");
    return { image, width: image.naturalWidth, height: image.naturalHeight, release };
  } catch {
    release();
    const heic = /\.hei[cf]$/i.test(file.name) || /hei[cf]/i.test(file.type);
    throw new Error(
      heic
        ? "This browser cannot read HEIC photos. Use Safari, or export the photo as JPEG."
        : file.type.startsWith("video/")
          ? "Videos cannot be added, only photos."
          : "This file could not be read as a photo.",
    );
  }
}

/** Reads a picked file and makes its two copies for the Travel page. */
export async function prepare(file: File): Promise<Prepared> {
  const picture = await readPicture(file);
  try {
    const ratio = Math.min(1, LARGE / Math.max(picture.width, picture.height));
    const whole = { x: 0, y: 0, w: picture.width, h: picture.height };
    const largeCanvas = resample(picture.image, whole, Math.max(1, Math.round(picture.width * ratio)), Math.max(1, Math.round(picture.height * ratio)));
    const small = Math.min(1, THUMB / Math.max(largeCanvas.width, largeCanvas.height));
    const thumbCanvas = resample(
      largeCanvas,
      { x: 0, y: 0, w: largeCanvas.width, h: largeCanvas.height },
      Math.max(1, Math.round(largeCanvas.width * small)),
      Math.max(1, Math.round(largeCanvas.height * small)),
    );
    const prepared: Prepared = {
      large: await jpeg(largeCanvas, 0.84),
      thumb: await jpeg(thumbCanvas, 0.8),
      w: thumbCanvas.width,
      h: thumbCanvas.height,
    };
    largeCanvas.width = largeCanvas.height = 0;
    thumbCanvas.width = thumbCanvas.height = 0;
    return prepared;
  } finally {
    picture.release();
  }
}

/**
 * The home page's portrait, from a region of a picture (see cropRect in portrait.ts): the still
 * photo, the small copy that colours the 3D view, and the square picture used when the site is shared.
 */
export async function preparePortrait(image: HTMLImageElement, region: Region): Promise<{ still: Blob; color: Blob; og: Blob }> {
  const still = resample(image, region, 800, 1200);
  const color = resample(still, { x: 0, y: 0, w: 800, h: 1200 }, 360, 540);
  const og = resample(still, { x: 0, y: 0, w: 800, h: 800 }, 600, 600); // the top square: the face
  const files = { still: await jpeg(still, 0.86), color: await jpeg(color, 0.9), og: await jpeg(og, 0.84) };
  still.width = still.height = color.width = color.height = og.width = og.height = 0;
  return files;
}
