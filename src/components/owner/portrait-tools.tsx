"use client";
/* eslint-disable @next/next/no-img-element -- the photo that was just picked, shown from memory */

// The owner's button under the portrait on the home page: pick a photo, choose which part of it
// shows, save. Visitors never download this file (see portrait.tsx).
//
// Saving stores the photo in the site's GitHub repository. The 3D view needs a depth map of the
// photo; that is made when GitHub rebuilds the site (scripts/make-portrait-cloud.mjs), so the
// public page shows the new photo, in 3D, a few minutes later.

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { explain, SaveState, SheetFrame } from "@/components/owner/sheet";
import { site } from "@/data/site";
import { createGitHub, GitHubError } from "@/lib/github";
import { readToken } from "@/lib/owner";
import { preparePortrait, readPicture, type Picture } from "@/lib/photo";
import { cropRect, PORTRAIT_FILE, PORTRAIT_KINDS, portraitPath } from "@/lib/portrait";

const clamp = (value: number) => Math.min(1, Math.max(0, value));

export default function PortraitTools({ onSaved }: { onSaved(preview: string): void }) {
  const github = useMemo(() => createGitHub(readToken() ?? "", site.repo), []);
  const [picture, setPicture] = useState<(Picture & { url: string }) | null>(null);
  const [position, setPosition] = useState({ x: 0.5, y: 0.5 }); // which part of the photo shows
  const [progress, setProgress] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null); // under the button: the outcome of the last action
  const picker = useRef<HTMLInputElement>(null);
  const saving = progress !== null;

  // Leaving in the middle of a save would lose it: ask first.
  useEffect(() => {
    if (!saving) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [saving]);

  async function pick(file: File | undefined) {
    if (!file) return;
    setNote(null);
    try {
      const opened = await readPicture(file);
      setFailure(null);
      setPosition({ x: 0.5, y: 0.5 });
      setPicture({ ...opened, url: opened.image.src });
    } catch (problem) {
      setNote(explain(problem));
    }
  }

  function close() {
    if (saving) return;
    picture?.release();
    setPicture(null);
    setFailure(null);
  }

  async function save() {
    if (!picture) return;
    setFailure(null);
    setProgress("Preparing…");
    try {
      const files = await preparePortrait(picture.image, cropRect(picture.width, picture.height, position));
      const now = new Date();
      const two = (n: number) => String(n).padStart(2, "0");
      const id = `${now.getFullYear()}${two(now.getMonth() + 1)}${two(now.getDate())}-${two(now.getHours())}${two(now.getMinutes())}${two(now.getSeconds())}`;

      setProgress("Uploading…");
      const [still, color, og] = await Promise.all([github.upload(files.still), github.upload(files.color), github.upload(files.og)]);

      setProgress("Saving…");
      for (let attempt = 0; ; attempt++) {
        const parent = await github.head();
        const before = (JSON.parse(await github.text(PORTRAIT_FILE, parent)) as { id: string }).id;
        // The previous photo's files go. Its depth map is in the repository only for the very first photo, so look first.
        const old = before === id ? [] : PORTRAIT_KINDS.map((kind) => portraitPath(before, kind));
        const there = await Promise.all(old.map((path) => github.exists(path, parent)));
        try {
          await github.commit({
            parent,
            message: "Home: change the portrait photo",
            add: [
              { path: portraitPath(id, "still"), sha: still },
              { path: portraitPath(id, "color"), sha: color },
              { path: portraitPath(id, "og"), sha: og },
            ],
            write: [{ path: PORTRAIT_FILE, content: JSON.stringify({ id }, null, 2) + "\n" }],
            remove: old.filter((_, n) => there[n]),
          });
          break;
        } catch (problem) {
          // someone saved in between (another device): look again and redo the change on top
          if (problem instanceof GitHubError && problem.stale && attempt < 3) continue;
          throw problem;
        }
      }

      onSaved(URL.createObjectURL(files.still));
      picture.release();
      setPicture(null);
      setNote("Saved. The public page shows the new photo, in 3D, a few minutes from now.");
    } catch (problem) {
      setFailure(explain(problem));
    } finally {
      setProgress(null);
    }
  }

  return (
    <div className="portrait-tools">
      <button type="button" className="chip" onClick={() => picker.current?.click()}>
        Change photo
      </button>
      {note && <p role="status">{note}</p>}

      {/* the photo library / file chooser; opened by the button, never shown itself */}
      <input
        ref={picker}
        className="sr-only"
        type="file"
        accept="image/*"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => {
          pick(event.target.files?.[0]);
          event.target.value = ""; // so that picking the same photo again is noticed
        }}
      />

      {picture && (
        <SheetFrame
          title="Change the photo"
          onClose={close}
          footer={
            <>
              <button type="button" className="chip" disabled={saving} onClick={close}>
                Cancel
              </button>
              <button type="button" className="chip solid" disabled={saving} onClick={save}>
                Save photo
              </button>
            </>
          }
        >
          <Crop picture={picture} position={position} onChange={setPosition} disabled={saving} />
          <p className="hint">Drag the photo to choose the part that shows. It is made smaller on this device first, and sent without its location data.</p>
          <SaveState progress={progress} failure={failure} />
        </SheetFrame>
      )}
    </div>
  );
}

/** The picked photo inside the portrait's frame. Dragging it (or the arrow keys) chooses the part that shows. */
function Crop({
  picture,
  position,
  onChange,
  disabled,
}: {
  picture: Picture & { url: string };
  position: { x: number; y: number };
  onChange(next: { x: number; y: number }): void;
  disabled: boolean;
}) {
  const last = useRef<{ x: number; y: number } | null>(null);

  function move(event: PointerEvent<HTMLDivElement>) {
    if (!last.current || disabled) return;
    const box = event.currentTarget.getBoundingClientRect();
    // how far the photo, scaled to cover the frame, sticks out of it on each axis
    const scale = Math.max(box.width / picture.width, box.height / picture.height);
    const spareX = picture.width * scale - box.width;
    const spareY = picture.height * scale - box.height;
    const dx = event.clientX - last.current.x;
    const dy = event.clientY - last.current.y;
    last.current = { x: event.clientX, y: event.clientY };
    onChange({ x: spareX > 1 ? clamp(position.x - dx / spareX) : position.x, y: spareY > 1 ? clamp(position.y - dy / spareY) : position.y });
  }

  function nudge(event: KeyboardEvent<HTMLDivElement>) {
    const step = { ArrowLeft: [-0.05, 0], ArrowRight: [0.05, 0], ArrowUp: [0, -0.05], ArrowDown: [0, 0.05] }[event.key];
    if (!step || disabled) return;
    event.preventDefault();
    onChange({ x: clamp(position.x + step[0]), y: clamp(position.y + step[1]) });
  }

  return (
    <div
      className="crop"
      tabIndex={0}
      role="group"
      aria-label="The part of the photo that shows. Drag it, or use the arrow keys."
      onPointerDown={(event) => {
        try {
          event.currentTarget.setPointerCapture(event.pointerId); // keep following the finger outside the frame
        } catch {
          // not every pointer can be captured; dragging inside the frame still works
        }
        last.current = { x: event.clientX, y: event.clientY };
      }}
      onPointerMove={move}
      onPointerUp={() => (last.current = null)}
      onPointerCancel={() => (last.current = null)}
      onKeyDown={nudge}
    >
      <img src={picture.url} alt="" draggable={false} style={{ objectPosition: `${position.x * 100}% ${position.y * 100}%` }} />
    </div>
  );
}
