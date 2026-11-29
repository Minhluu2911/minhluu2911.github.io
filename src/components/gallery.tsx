"use client";
/* eslint-disable @next/next/no-img-element -- the images are sized ahead of time, by the script or by the page's own tools */

import { Dialog } from "@base-ui/react/dialog";
import { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ImgHTMLAttributes } from "react";
import { photoKey, TravelAdminContext } from "@/components/travel/admin-session";
import { forgetGallery, justifyGallery } from "@/lib/justify";
import { albumTitle, largeUrl, thumbUrl, type Album } from "@/lib/travel";

type PictureProps = ImgHTMLAttributes<HTMLImageElement> & { kind: "thumb" | "large"; folder: string; file: string };

/**
 * One photo. For the signed-in owner, a photo that the public site does not have yet
 * (it was just added) is fetched another way instead of showing as broken.
 */
function Picture({ kind, folder, file, ...rest }: PictureProps) {
  const admin = useContext(TravelAdminContext);
  const [recovered, setRecovered] = useState<string | null>(null);
  const tried = useRef(false);
  const address = kind === "thumb" ? thumbUrl(folder, file) : largeUrl(folder, file);
  return (
    <img
      {...rest}
      alt={rest.alt ?? ""}
      src={recovered ?? address}
      draggable={false}
      onContextMenu={(event) => event.preventDefault()}
      onError={() => {
        if (!admin || tried.current) return;
        tried.current = true;
        admin.recover(kind, folder, file).then((found) => found && setRecovered(found));
      }}
    />
  );
}

/**
 * One album on the Travel page: a collage of thumbnails arranged to fill every row from edge to
 * edge (see src/lib/justify.ts), and a full-screen viewer that opens when a photo is clicked.
 * Arrow keys move through the album; Esc closes.
 */
export function Gallery({ album }: { album: Album }) {
  const admin = useContext(TravelAdminContext);
  const { folder, photos } = album;
  const title = albumTitle(album);
  const [index, setIndex] = useState<number | null>(null);
  // the photo being viewed; none if it was removed while the viewer was open
  const shown = index !== null && index < photos.length ? index : null;
  const open = shown !== null;
  // the thumbnail that opened the viewer, so keyboard focus can return to it on close
  const opener = useRef<HTMLButtonElement | null>(null);

  // Arrange the collage for the width it has, again whenever that width or the photos change.
  // (On a first visit the page has already done this once before React started; see travel/page.tsx.)
  const collage = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = collage.current;
    if (!element) return;
    justifyGallery(element);
    let width = element.clientWidth;
    const observer = new ResizeObserver(() => {
      if (element.clientWidth === width) return;
      width = element.clientWidth;
      justifyGallery(element);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [photos]);
  useEffect(() => () => forgetGallery(folder), [folder]);

  const step = useCallback(
    (by: number) => setIndex((i) => (i === null ? i : (i + by + photos.length) % photos.length)),
    [photos.length],
  );

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft") step(-1);
      if (event.key === "ArrowRight") step(1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, step]);

  return (
    <>
      <div className="gallery" data-album={folder} ref={collage}>
        {photos.map((photo, i) => {
          const picked = admin?.selected.has(photoKey(folder, photo.file)) ?? false;
          return (
            <div
              className="cell"
              key={photo.file}
              data-picked={picked || undefined}
              style={{ "--ar": (photo.w / photo.h).toFixed(4) } as CSSProperties}
            >
              <button
                type="button"
                className="open"
                aria-label={`Open photo ${i + 1} of ${photos.length} from ${title}`}
                onClick={(event) => {
                  opener.current = event.currentTarget;
                  setIndex(i);
                }}
              >
                <Picture kind="thumb" folder={folder} file={photo.file} width={photo.w} height={photo.h} loading="lazy" decoding="async" />
              </button>
              {admin && (
                <button
                  type="button"
                  className="pick"
                  role="checkbox"
                  aria-checked={picked}
                  aria-label={`Select photo ${i + 1} of ${photos.length} from ${title}`}
                  disabled={admin.busy}
                  onClick={() => admin.toggle(folder, photo.file)}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <circle cx="12" cy="12" r="10.5" />
                    {picked && <path d="M7.5 12.5l3 3 6-6.5" />}
                  </svg>
                </button>
              )}
            </div>
          );
        })}
      </div>

      <Dialog.Root open={open} onOpenChange={(next) => !next && setIndex(null)}>
        <Dialog.Portal>
          <Dialog.Backdrop className="lightbox-backdrop" />
          <Dialog.Popup
            className="lightbox"
            finalFocus={opener}
            onClick={(event) => event.target === event.currentTarget && setIndex(null)}
          >
            <Dialog.Title className="sr-only">Photos from {title}</Dialog.Title>
            {shown !== null && (
              <>
                <Picture
                  key={photos[shown].file}
                  kind="large"
                  folder={folder}
                  file={photos[shown].file}
                  alt={`Photo ${shown + 1} of ${photos.length} from ${title}`}
                />
                <p className="count" aria-live="polite">
                  {title}, {shown + 1} of {photos.length}
                </p>
              </>
            )}
            <Dialog.Close className="close" aria-label="Close">
              &times;
            </Dialog.Close>
            <button type="button" className="prev" aria-label="Previous photo" onClick={() => step(-1)}>
              &#8249;
            </button>
            <button type="button" className="next" aria-label="Next photo" onClick={() => step(1)}>
              &#8250;
            </button>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
