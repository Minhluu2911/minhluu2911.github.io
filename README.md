# minhluu2911.github.io

Minh Luu's personal site. Built with Next.js, React, Tailwind CSS and shadcn/ui, and exported as static files for GitHub Pages.

## Run it

```
npm install        # once
npm run dev        # preview at http://localhost:3000 (use localhost, not 127.0.0.1); reloads as you edit
npm run build      # writes the finished site to out/
npm run dev:admin  # the preview, with the owner tools in practice mode (see "The owner tools")
```

Stop the preview before running `npm run build`. Both use the same working folder (`.next`).

## Where things are

| To change | Edit |
| --- | --- |
| Name, email, profile links | `src/data/site.ts` |
| Bio on the home page | `src/app/page.tsx` |
| News | `src/data/news.tsx` |
| Publications and co-authors | `src/data/publications.ts` |
| Experience and education | `src/data/experience.ts` |
| Research areas used by the filter | the `topic` of each paper in `src/data/publications.ts` |
| Colours, fonts, layout | `src/app/globals.css` |
| Travel photos, the portrait on the home page | on the site itself, signed in as the owner (see below) |
| Heading and text of the Travel page | `src/app/travel/page.tsx` |

Everything under `public/` is published exactly as it is.

## The owner tools

Signed in, the owner can change photos on the site itself, from a phone or a computer. Visitors see none of this and do not download the code for it.

### Signing in

1. Open `https://minhluu2911.github.io/travel/?admin`. This is needed once per device.
2. Press "Sign in with GitHub" and approve on GitHub's page. GitHub asks for the password there; this site never sees it. Only the owner's account is let in.
3. The tools now appear by themselves on this device: on the Travel page, and under the portrait on the home page. "Sign out" on the Travel page hides them again.

"Sign in with GitHub" needs a one-time setup, described in `worker/README.md`. Until that is done, the sign-in panel asks for a GitHub access token instead (it explains how to create one). A token keeps working afterwards as a fallback.

### Travel photos

| To | Do this on the Travel page |
| --- | --- |
| Start an album | "New album", type its name, choose photos, "Post" |
| Add photos to an album | "Add photos" under the album's name |
| Rename an album | "Rename" |
| Remove photos | tick the circle on each photo, then "Remove" in the bar at the bottom |
| Remove an album | "Delete album" |

### The portrait on the home page

"Change photo" under the portrait: pick a photo, drag it to choose the part that shows, "Save photo". The portrait is shown in 3D, which needs a depth map of the photo. That is made by GitHub when it rebuilds the site, so the public page shows the new photo, in 3D, a few minutes later. Until then your own browser shows the new photo flat.

### Good to know

- Each change is saved as one commit to this repository, and GitHub rebuilds the site. On the Travel page, the line at the top says when the public page has caught up, usually after a couple of minutes.
- Photos are made smaller in the browser before they are sent, and the copies carry no camera data. The place a photo was taken is not published.
- Up to 40 photos per post. Videos cannot be added.
- HEIC photos work in Safari. Other browsers cannot read them; export as JPEG first.
- New albums go first. Photos keep the order in which they were added.
- After changing photos on the phone, run `git pull` on the computer before editing the site there.
- If a device is lost: on GitHub, open Settings, Applications, Authorized GitHub Apps, and revoke the app. Every device then has to sign in again.

### Trying the tools without saving anything

```
npm run dev:admin
```

Then open `http://localhost:3000/travel/?admin` and sign in. This is the normal preview plus two stand-ins that run on this computer: one for GitHub (`scripts/fake-github.mjs`), which keeps changes in memory and forgets them when stopped, and one for the sign-in service (`scripts/local-worker.mjs`). No file is written or deleted.

### The same from the computer

Travel photos: put originals in `photos/<Album name>/` and run

```
npm run travel
```

Every photo there that is not on the page yet gets its two copies in `public/images/` and a line in the list. JPEG, PNG, WebP and HEIC are read. The script only adds; to remove a photo or an album, use the page. Names starting with `_` or `.` are skipped. `photos/` is neither published nor committed (it is in `.gitignore`), because originals hold camera data. Keep your own backup of them. Do not put photos straight into `public/images/travel/`: files there go online as they are.

The portrait:

```
npm install --no-save @huggingface/transformers   # once: the depth model's runtime, which the site itself does not need
npm run portrait -- path/to/photo.jpg             # crops to 2:3 around the centre and makes all four files
npm run portrait                                  # only makes the depth map of the current photo, if it is missing
```

The depth model (Depth Anything V2 Small, about 100 MB, kept in `.cache/`) runs on this computer. After pulling a photo that was changed on the site, run `npm run portrait` to see it in 3D in the local preview.

### How it is stored

| | |
| --- | --- |
| `src/data/travel.json` | the albums and their photos, in the order shown |
| `public/images/travel/<album>/<photo>.jpg` | large copies, shown when a photo is opened |
| `public/images/travel-thumbs/<album>/<photo>.jpg` | small copies, shown in the collage |
| `src/data/portrait.json` | the id of the current portrait |
| `public/images/portrait/<id>-still.jpg`, `-color.jpg`, `-og.jpg` | the portrait, the colours of the 3D view, the picture used when the site is shared |
| `public/images/portrait/<id>-depth.png` | the depth map. In the repository for the first photo; for later ones it is made when the site is built |
| `src/components/owner/`, `src/components/travel/`, `src/lib/` | the tools, the GitHub client, the sign-in, and the photo shrinking |
| `worker/` | the sign-in service (a Cloudflare Worker) and its setup guide |

## The design

A gallery wall: the page is black, white and grey, and the only colour comes from the work and the photographs. One type family, Archivo, is set narrow and heavy for headings and at normal width for text.

Light and dark: the site follows the visitor's system setting until they press the button in the top bar. Their choice is then remembered in that browser; choosing the mode the system is already in means "follow the system again". The colours of both modes are at the top of `src/app/globals.css`.

The portrait on the home page is a point cloud: every pixel of the photo, pushed towards the viewer by its estimated depth (`src/components/point-cloud.tsx`). Moving the pointer over it, or dragging across it on a phone, turns it.

## Adding components

shadcn/ui is set up and uses the site's colours:

```
npx shadcn@latest add tooltip
```

Components land in `src/components/ui/`.

## Publishing

`.github/workflows/deploy.yml` builds the site and deploys it to GitHub Pages on every push to `master`, including the commits made by the owner tools. The repository's Pages source must be set to "GitHub Actions".
