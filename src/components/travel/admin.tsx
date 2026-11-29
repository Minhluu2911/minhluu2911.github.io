"use client";
/* eslint-disable @next/next/no-img-element -- previews of photos that were just picked */

// The tools the owner sees on the Travel page: add photos, start an album, rename or delete
// an album, remove photos. Visitors never download this file (see albums.tsx).
//
// Nothing here talks to a server of our own. A change is saved as a commit to the site's
// GitHub repository, and GitHub then rebuilds the public site, which takes a couple of minutes.
// Until then the owner's browser shows the new state straight from the repository.

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { explain, SaveState, SheetFrame } from "@/components/owner/sheet";
import { SignIn } from "@/components/owner/sign-in";
import { AlbumList } from "@/components/travel/album-list";
import { photoKey, TravelAdminContext, type TravelAdmin } from "@/components/travel/admin-session";
import { site } from "@/data/site";
import { createGitHub, GitHubError, practice } from "@/lib/github";
import { readToken, signInAgain, signOut, subscribe } from "@/lib/owner";
import { prepare, type Prepared } from "@/lib/photo";
import { signInHours } from "@/lib/signin";
import { albumTitle, DATA_FILE, folderName, largePath, thumbPath, type Album, type Photo } from "@/lib/travel";

/** Photos per post. GitHub slows down clients that send much more than this in a minute. */
const MAX_PER_POST = 40;
const repoName = `${site.repo.owner}/${site.repo.name}`;
const count = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export default function Admin({ initial }: { initial: Album[] }) {
  const token = useSyncExternalStore(subscribe, readToken, () => null);
  if (!token) {
    return (
      <>
        <SignIn />
        <AlbumList albums={initial} />
      </>
    );
  }
  return <Manager key={token} token={token} initial={initial} />;
}

/* ------------------------------------------------------------------ photos waiting to be posted */

type Pick = {
  id: number;
  /** The name the photo was picked with, for messages. */
  name: string;
  /** The name it gets on the site. Fixed here, so that saving a second time cannot add the photo twice. */
  file: string;
  state: "working" | "ready" | "failed";
  preview?: string;
  prepared?: Prepared;
  error?: string;
};

const two = (n: number) => String(n).padStart(2, "0");

/** The photos picked in the "add" sheet. Each one is shrunk in turn, as soon as it is picked. */
function usePicks() {
  const [items, setItems] = useState<Pick[]>([]);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const nextId = useRef(0);
  const round = useRef(0); // goes up when the sheet is emptied, so late results are dropped
  const previews = useRef<string[]>([]);

  const add = useCallback((files: File[]) => {
    const mine = round.current;
    // names sort by the moment of picking, then by the order in which the photos were picked
    const now = new Date();
    const stamp = `${now.getFullYear()}${two(now.getMonth() + 1)}${two(now.getDate())}-${two(now.getHours())}${two(now.getMinutes())}${two(now.getSeconds())}`;
    const tag = Math.random().toString(36).slice(2, 5).padEnd(3, "0");
    const batch = files.map((file, n) => ({ id: nextId.current++, file, as: `${stamp}-${two(n + 1)}-${tag}` }));
    setItems((list) => [...list, ...batch.map(({ id, file, as }) => ({ id, name: file.name, file: as, state: "working" as const }))]);
    queue.current = queue.current.then(async () => {
      for (const { id, file } of batch) {
        if (round.current !== mine) return;
        let result: Partial<Pick>;
        try {
          const prepared = await prepare(file);
          const preview = URL.createObjectURL(prepared.thumb);
          previews.current.push(preview);
          result = { state: "ready", prepared, preview };
        } catch (problem) {
          result = { state: "failed", error: explain(problem) };
        }
        if (round.current !== mine) return;
        setItems((list) => list.map((item) => (item.id === id ? { ...item, ...result } : item)));
      }
    });
  }, []);

  const remove = useCallback((id: number) => setItems((list) => list.filter((item) => item.id !== id)), []);

  const clear = useCallback(() => {
    round.current++;
    for (const url of previews.current) URL.revokeObjectURL(url);
    previews.current = [];
    setItems([]);
  }, []);

  return { items, add, remove, clear };
}

/* ------------------------------------------------------------------ the tools */

type Change = {
  /** The line that describes this change in the repository's history. */
  message: string;
  /** New files. */
  add?: { path: string; data: Blob }[];
  /** Works out the new album list, and the files to delete, from the list as it is on GitHub right now. */
  apply(current: Album[]): { albums: Album[]; remove?: string[] };
};

type Sheet = null | { kind: "add"; album: Album | null } | { kind: "rename"; album: Album } | { kind: "delete"; album: Album } | { kind: "remove" };

/** What the buttons under an album's heading need. */
const ToolsContext = createContext<{ locked: boolean; open(sheet: Sheet, pickNow?: boolean): void } | null>(null);

function AlbumTools({ album }: { album: Album }) {
  const tools = useContext(ToolsContext);
  if (!tools) return null;
  return (
    <div className="album-tools">
      <button type="button" className="chip solid" disabled={tools.locked} onClick={() => tools.open({ kind: "add", album }, true)}>
        Add photos
      </button>
      <button type="button" className="chip" disabled={tools.locked} onClick={() => tools.open({ kind: "rename", album })}>
        Rename
      </button>
      <button type="button" className="chip" disabled={tools.locked} onClick={() => tools.open({ kind: "delete", album })}>
        Delete album
      </button>
    </div>
  );
}

/** Whether the public site already shows the latest saved change. */
type Live = "unknown" | "behind" | "late" | "current";

function Manager({ token, initial }: { token: string; initial: Album[] }) {
  const github = useMemo(() => createGitHub(token, site.repo), [token]);
  const [albums, setAlbums] = useState(initial);
  const [head, setHead] = useState<string | null>(null); // the newest commit; null until GitHub has answered
  const latest = useRef<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null); // why the list could not be loaded
  const [refused, setRefused] = useState(false); // GitHub no longer accepts this sign-in
  const [tries, setTries] = useState(0);
  const [live, setLive] = useState<Live>("unknown");
  const [progress, setProgress] = useState<string | null>(null); // set while a change is being saved
  const [failure, setFailure] = useState<string | null>(null); // why the last save did not work
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set());
  const [sheet, setSheet] = useState<Sheet>(null);
  const [name, setName] = useState(""); // the text field of the "new album" and "rename" sheets
  const picks = usePicks();
  const picker = useRef<HTMLInputElement>(null);
  const added = useRef(new Map<string, string>()); // files added in this visit, by repository path
  const sent = useRef(new WeakMap<Blob, string>()); // uploads that already reached GitHub
  const saving = progress !== null;
  const locked = saving || head === null;
  const [hours] = useState(signInHours); // set if this sign-in is one that runs out

  // Read the album list as it is on GitHub now. The copy built into the page can be minutes old.
  useEffect(() => {
    let stopped = false;
    (async () => {
      try {
        const commit = await github.head();
        const list = JSON.parse(await github.text(DATA_FILE, commit)) as Album[];
        if (stopped) return;
        latest.current = commit;
        setHead(commit);
        setAlbums(list);
        setProblem(null);
      } catch (error) {
        if (stopped) return;
        setProblem(explain(error));
        setRefused(error instanceof GitHubError && error.status === 401);
      }
    })();
    return () => {
      stopped = true;
    };
  }, [github, tries]);

  // Watch for the public site to catch up. The build writes its commit to /version.txt.
  useEffect(() => {
    if (!head) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const started = Date.now();
    const look = async () => {
      let built = "";
      try {
        const response = await fetch(`/version.txt?at=${Date.now()}`, { cache: "no-store" });
        if (response.ok) built = (await response.text()).trim();
      } catch {
        // offline: leave the answer open
      }
      if (stopped) return;
      if (!/^[0-9a-f]{40}$/.test(built)) return setLive("unknown");
      if (built === head) return setLive("current");
      setLive(Date.now() - started > 8 * 60_000 ? "late" : "behind");
      timer = setTimeout(look, 8000);
    };
    look();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [head]);

  // Leaving in the middle of a save would lose it: ask first.
  useEffect(() => {
    if (!saving) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [saving]);

  const recover = useCallback<TravelAdmin["recover"]>(
    async (kind, folder, file) => {
      const path = kind === "thumb" ? thumbPath(folder, file) : largePath(folder, file);
      const known = added.current.get(path);
      if (known) return known;
      try {
        const commit = latest.current ?? (await github.head());
        const url = URL.createObjectURL(await github.blob(path, commit));
        added.current.set(path, url);
        return url;
      } catch {
        return null;
      }
    },
    [github],
  );

  /** Saves a change as one commit. Returns whether it worked; `failure` says why not. */
  async function save(change: Change): Promise<boolean> {
    setFailure(null);
    setProgress("Saving…");
    try {
      const files = change.add ?? [];
      const uploads: { path: string; sha: string }[] = [];
      let done = 0;
      const todo = [...files];
      // three uploads at a time
      await Promise.all(
        [0, 1, 2].map(async () => {
          for (let file = todo.shift(); file; file = todo.shift()) {
            let sha = sent.current.get(file.data);
            if (!sha) {
              sha = await github.upload(file.data);
              sent.current.set(file.data, sha);
            }
            uploads.push({ path: file.path, sha });
            setProgress(`Uploading… ${Math.round((++done / files.length) * 100)}%`);
          }
        }),
      );

      setProgress("Saving…");
      for (let attempt = 0; ; attempt++) {
        const parent = await github.head();
        const before = await github.text(DATA_FILE, parent);
        const next = change.apply(JSON.parse(before) as Album[]);
        const after = JSON.stringify(next.albums, null, 2) + "\n";
        const remove = next.remove ?? [];
        if (uploads.length === 0 && remove.length === 0 && after === before) {
          // nothing to change after all (for example, the photo was already removed from another device)
          latest.current = parent;
          setHead(parent);
          setAlbums(next.albums);
          return true;
        }
        try {
          const commit = await github.commit({ parent, message: change.message, add: uploads, write: [{ path: DATA_FILE, content: after }], remove });
          latest.current = commit;
          setHead(commit);
          setLive((now) => (now === "unknown" ? now : "behind"));
          setAlbums(next.albums);
          return true;
        } catch (error) {
          // someone saved in between (another device): read the list again and redo the change on top
          if (error instanceof GitHubError && error.stale && attempt < 3) continue;
          throw error;
        }
      }
    } catch (error) {
      setFailure(explain(error));
      if (error instanceof GitHubError && error.status === 401) {
        setProblem(explain(error));
        setRefused(true);
      }
      return false;
    } finally {
      setProgress(null);
    }
  }

  function open(next: Sheet, pickNow = false) {
    setFailure(null);
    setName(next?.kind === "rename" ? albumTitle(next.album) : "");
    setSheet(next);
    // The photo library has to be opened by the tap itself, not a moment later, or phones refuse.
    if (pickNow) picker.current?.click();
  }

  function close() {
    if (saving) return;
    picks.clear();
    setFailure(null);
    setSheet(null);
  }

  async function post(album: Album | null) {
    const ready = picks.items.filter((item) => item.prepared);
    const title = album ? albumTitle(album) : name.trim();
    const folder = album ? album.folder : folderName(title, albums.map((each) => each.folder));

    const photos: Photo[] = [];
    const add: { path: string; data: Blob }[] = [];
    for (const item of ready) {
      const prepared = item.prepared!;
      photos.push({ file: item.file, w: prepared.w, h: prepared.h });
      add.push({ path: largePath(folder, item.file), data: prepared.large }, { path: thumbPath(folder, item.file), data: prepared.thumb });
    }
    // Show the new photos from this device's memory until the public site has them.
    for (const file of add) added.current.set(file.path, URL.createObjectURL(file.data));

    const ok = await save({
      message: album ? `Travel: add ${count(photos.length, "photo")} to ${title}` : `Travel: new album ${title}`,
      add,
      apply(current) {
        const list = current.map((each) => ({ ...each, photos: [...each.photos] }));
        let target = list.find((each) => each.folder === folder);
        if (!target) {
          target = title === folder ? { folder, photos: [] } : { folder, title, photos: [] };
          list.unshift(target); // a new album goes first
        }
        const there = new Set(target.photos.map((photo) => photo.file));
        target.photos.push(...photos.filter((photo) => !there.has(photo.file)));
        return { albums: list };
      },
    });
    if (ok) {
      picks.clear();
      setSheet(null);
    }
  }

  async function rename(album: Album) {
    const title = name.trim();
    const ok = await save({
      message: `Travel: rename album ${albumTitle(album)} to ${title}`,
      apply: (current) => ({
        albums: current.map((each) =>
          each.folder !== album.folder ? each : title === each.folder ? { folder: each.folder, photos: each.photos } : { folder: each.folder, title, photos: each.photos },
        ),
      }),
    });
    if (ok) setSheet(null);
  }

  async function removeAlbum(album: Album) {
    const ok = await save({
      message: `Travel: delete album ${albumTitle(album)}`,
      apply(current) {
        const gone = current.find((each) => each.folder === album.folder);
        return {
          albums: current.filter((each) => each !== gone),
          remove: (gone?.photos ?? []).flatMap((photo) => [largePath(album.folder, photo.file), thumbPath(album.folder, photo.file)]),
        };
      },
    });
    if (ok) {
      setSelected((keys) => new Set([...keys].filter((key) => !album.photos.some((photo) => key === photoKey(album.folder, photo.file)))));
      setSheet(null);
    }
  }

  async function removeSelected() {
    const keys = selected;
    const ok = await save({
      message: `Travel: remove ${count(keys.size, "photo")}`,
      apply(current) {
        const remove: string[] = [];
        const list = current
          .map((each) => ({
            ...each,
            photos: each.photos.filter((photo) => {
              if (!keys.has(photoKey(each.folder, photo.file))) return true;
              remove.push(largePath(each.folder, photo.file), thumbPath(each.folder, photo.file));
              return false;
            }),
          }))
          .filter((each) => each.photos.length > 0); // an album with no photos left goes too
        return { albums: list, remove };
      },
    });
    if (ok) {
      setSelected(new Set());
      setSheet(null);
    }
  }

  const toggle = useCallback((folder: string, file: string) => {
    setSelected((keys) => {
      const next = new Set(keys);
      const key = photoKey(folder, file);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  }, []);

  const admin = useMemo<TravelAdmin>(() => ({ busy: locked, selected, toggle, recover, AlbumTools }), [locked, selected, toggle, recover]);
  const tools = { locked, open };

  let status: ReactNode;
  if (problem) {
    status = (
      <>
        {problem}{" "}
        <button type="button" className="link" onClick={refused ? signInAgain : () => setTries((n) => n + 1)}>
          {refused ? "Sign in again" : "Try again"}
        </button>
      </>
    );
  } else if (!head) status = "Connecting to GitHub…";
  else if (saving) status = progress;
  else if (live === "behind") status = "Saved. The public page is updating, which takes a couple of minutes.";
  else if (live === "late") {
    status = (
      <>
        Saved, but the public page has not updated yet.{" "}
        <a href={`https://github.com/${repoName}/actions`} target="_blank" rel="noopener">
          See the build on GitHub
        </a>
        .
      </>
    );
  } else if (live === "current") status = "Everything is live.";
  else status = "Changes reach the public page a couple of minutes after you save them.";

  const ready = picks.items.filter((item) => item.state === "ready").length;
  const working = picks.items.filter((item) => item.state === "working").length;
  const failed = picks.items.filter((item) => item.state === "failed");
  const emptied = sheet?.kind === "remove" && albums.some((each) => each.photos.every((photo) => selected.has(photoKey(each.folder, photo.file))));

  return (
    <TravelAdminContext value={admin}>
      <ToolsContext value={tools}>
        <div className="frame">
          <div className="admin-bar">
            <p className="status" role="status">
              {(saving || (!head && !problem) || live === "behind") && <span className="spin" aria-hidden="true" />}
              <span>
                {practice && <strong>Practice mode, nothing is saved. </strong>}
                {status}
              </span>
            </p>
            <div className="actions">
              <button type="button" className="chip solid" disabled={locked} onClick={() => open({ kind: "add", album: null })}>
                New album
              </button>
              <button type="button" className="chip" disabled={saving} onClick={signOut}>
                Sign out
              </button>
            </div>
          </div>
        </div>

        {hours && (
          <p className="frame hint admin-note">
            This sign-in lasts {hours} hours. To stay signed in, open the GitHub App&rsquo;s settings on GitHub, choose &ldquo;Optional features&rdquo;, and opt out of
            &ldquo;User-to-server token expiration&rdquo;.
          </p>
        )}

        <AlbumList albums={albums} />

        {/* the photo library / file chooser; opened by the buttons, never shown itself */}
        <input
          ref={picker}
          className="sr-only"
          type="file"
          accept="image/*"
          multiple
          tabIndex={-1}
          aria-hidden="true"
          onChange={(event) => {
            picks.add([...(event.target.files ?? [])]);
            event.target.value = ""; // so that picking the same photo again is noticed
          }}
        />

        {selected.size > 0 && !sheet && (
          <div className="select-bar" role="region" aria-label="Selected photos">
            <div className="frame">
              <span>{count(selected.size, "photo")} selected</span>
              <div className="actions">
                <button type="button" className="chip" onClick={() => setSelected(new Set())}>
                  Cancel
                </button>
                <button type="button" className="chip solid" disabled={locked} onClick={() => open({ kind: "remove" })}>
                  Remove
                </button>
              </div>
            </div>
          </div>
        )}

        {sheet?.kind === "add" && (
          <SheetFrame
            title={sheet.album ? `Add to ${albumTitle(sheet.album)}` : "New album"}
            onClose={close}
            footer={
              <>
                <button type="button" className="chip" disabled={saving} onClick={close}>
                  Cancel
                </button>
                <button
                  type="button"
                  className="chip solid"
                  disabled={saving || working > 0 || ready === 0 || ready > MAX_PER_POST || (!sheet.album && !name.trim())}
                  onClick={() => post(sheet.album)}
                >
                  {working > 0 ? "Preparing…" : ready > 0 ? `Post ${count(ready, "photo")}` : "Post"}
                </button>
              </>
            }
          >
            {!sheet.album && (
              <label className="field">
                <span>Album name</span>
                <input type="text" value={name} maxLength={60} autoComplete="off" disabled={saving} onChange={(event) => setName(event.target.value)} />
              </label>
            )}
            <ul className="picks">
              {picks.items.map((item) => (
                <li key={item.id} data-state={item.state}>
                  {item.preview ? <img src={item.preview} alt="" /> : item.state === "working" ? <span className="spin" role="img" aria-label="Preparing" /> : <span className="bad">Cannot add</span>}
                  <button type="button" className="drop" aria-label={`Leave out ${item.name}`} disabled={saving} onClick={() => picks.remove(item.id)} />
                </li>
              ))}
              <li>
                <button type="button" className="more" disabled={saving} onClick={() => picker.current?.click()}>
                  {picks.items.length > 0 ? "Add more" : "Choose photos"}
                </button>
              </li>
            </ul>
            {failed.map((item) => (
              <p className="hint" key={item.id}>
                {item.name}: {item.error}
              </p>
            ))}
            {ready > MAX_PER_POST && <p className="error">Post up to {MAX_PER_POST} photos at a time.</p>}
            <p className="hint">Photos are made smaller on this device first, and sent without their location data.</p>
            <SaveState progress={progress} failure={failure} />
          </SheetFrame>
        )}

        {sheet?.kind === "rename" && (
          <SheetFrame
            title="Rename album"
            onClose={close}
            onSubmit={() => rename(sheet.album)}
            footer={
              <>
                <button type="button" className="chip" disabled={saving} onClick={close}>
                  Cancel
                </button>
                <button type="submit" className="chip solid" disabled={saving || !name.trim() || name.trim() === albumTitle(sheet.album)}>
                  Save
                </button>
              </>
            }
          >
            <label className="field">
              <span>Album name</span>
              <input type="text" value={name} maxLength={60} autoComplete="off" disabled={saving} onChange={(event) => setName(event.target.value)} />
            </label>
            <SaveState progress={progress} failure={failure} />
          </SheetFrame>
        )}

        {sheet?.kind === "delete" && (
          <SheetFrame
            title={`Delete ${albumTitle(sheet.album)}?`}
            onClose={close}
            footer={
              <>
                <button type="button" className="chip" disabled={saving} onClick={close}>
                  Cancel
                </button>
                <button type="button" className="chip solid" disabled={saving} onClick={() => removeAlbum(sheet.album)}>
                  Delete album
                </button>
              </>
            }
          >
            <p>
              The album and its {count(sheet.album.photos.length, "photo")} will be taken off the site. The originals on your phone or computer are
              not touched.
            </p>
            <SaveState progress={progress} failure={failure} />
          </SheetFrame>
        )}

        {sheet?.kind === "remove" && (
          <SheetFrame
            title={`Remove ${count(selected.size, "photo")}?`}
            onClose={close}
            footer={
              <>
                <button type="button" className="chip" disabled={saving} onClick={close}>
                  Cancel
                </button>
                <button type="button" className="chip solid" disabled={saving} onClick={removeSelected}>
                  Remove
                </button>
              </>
            }
          >
            <p>
              {selected.size === 1 ? "It" : "They"} will be taken off the site. The originals on your phone or computer are not touched.
              {emptied && " An album left with no photos is removed too."}
            </p>
            <SaveState progress={progress} failure={failure} />
          </SheetFrame>
        )}
      </ToolsContext>
    </TravelAdminContext>
  );
}
