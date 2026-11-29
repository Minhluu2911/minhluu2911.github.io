// Whether this browser belongs to the site's owner, signed in to change things.
//
// Visitors never are. The owner opens /travel/?admin once per device and signs in with GitHub.
// What GitHub hands back (an access token for this site's repository) stays in this browser's
// storage, and from then on the owner tools appear by themselves: on the Travel page, and next
// to the portrait on the home page.
//
// Kept apart from the tools, so that visitors download only these few lines.

const TOKEN = "owner-token";
const CHANGED = "owner-changed";

/** The owner's access token, or null for a visitor. */
export function readToken(): string | null {
  try {
    return window.localStorage.getItem(TOKEN);
  } catch {
    return null; // storage is blocked (for example in a private window)
  }
}

export function saveToken(token: string) {
  try {
    window.localStorage.setItem(TOKEN, token);
  } catch {
    // storage is blocked: nothing to do
  }
  window.dispatchEvent(new Event(CHANGED));
}

function forget(keepAsking: boolean) {
  try {
    window.localStorage.removeItem(TOKEN);
  } catch {
    // nothing was stored
  }
  const url = new URL(window.location.href);
  url.searchParams.delete("code");
  url.searchParams.delete("state");
  if (keepAsking) url.searchParams.set("admin", "");
  else url.searchParams.delete("admin");
  window.history.replaceState(null, "", url);
  window.dispatchEvent(new Event(CHANGED));
}

/** Signs out. The page goes back to what visitors see. */
export const signOut = () => forget(false);

/** Drops a sign-in that GitHub no longer accepts, and shows the sign-in panel again. */
export const signInAgain = () => forget(true);

/** Tells the page that the address changed without a reload (see signin.ts). */
export const addressChanged = () => window.dispatchEvent(new Event(CHANGED));

/** True for the owner, for anyone who opened "?admin", and on the way back from GitHub's sign-in page. */
export function wantsAdmin(): boolean {
  const params = new URLSearchParams(window.location.search);
  return readToken() !== null || params.has("admin") || (params.has("code") && params.has("state"));
}

export function subscribe(listener: () => void) {
  window.addEventListener(CHANGED, listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener(CHANGED, listener);
    window.removeEventListener("storage", listener);
  };
}
