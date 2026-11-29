// "Sign in with GitHub", for the site's owner.
//
// 1. begin():  the browser goes to github.com, where the owner approves (GitHub asks for the
//              password or passkey there; this site never sees it).
// 2. GitHub sends the browser back to /travel/ with a one-time code in the address.
// 3. finish(): the page passes the code to the sign-in Worker (see worker/), which trades it for
//              an access token and returns the token only if the person is the owner.
//
// Two safeguards travel with the request. "state" proves that the answer belongs to a sign-in
// started in this browser. The "verifier" (PKCE) proves that whoever redeems the code is the one
// who asked for it: GitHub gets its fingerprint at step 1 and the verifier itself at step 3.

import { site } from "@/data/site";

const PENDING = "owner-signin";
const SHORT = "owner-signin-hours";

/** How many hours the sign-in just made will last, if it is one that runs out. Null otherwise. */
export function signInHours(): number | null {
  try {
    const hours = Number(window.sessionStorage.getItem(SHORT));
    return hours > 0 ? hours : null;
  } catch {
    return null;
  }
}
const practiceGitHub = process.env.NEXT_PUBLIC_GITHUB_API; // set by `npm run dev:admin`
const practiceWorker = process.env.NEXT_PUBLIC_SIGNIN;
const onThisMachine = (port: string) => `${window.location.protocol}//${window.location.hostname}${port}`;

/** False until the one-time setup in worker/README.md is done; the tools then ask for an access token instead. */
export const signInReady = Boolean(practiceWorker || (site.signIn.clientId && site.signIn.worker));

function settings() {
  if (practiceWorker && practiceGitHub) {
    return { clientId: "practice", worker: onThisMachine(practiceWorker), authorize: `${onThisMachine(practiceGitHub)}/login/oauth/authorize` };
  }
  return { clientId: site.signIn.clientId, worker: site.signIn.worker.replace(/\/+$/, ""), authorize: "https://github.com/login/oauth/authorize" };
}

// GitHub sends the browser back to exactly this address; it is registered with the GitHub App.
const returnAddress = () => `${window.location.origin}/travel/`;

function base64url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}
const random = (bytes: number) => base64url(window.crypto.getRandomValues(new Uint8Array(bytes)));

/** Leaves for GitHub's sign-in page. */
export async function begin() {
  const { clientId, authorize } = settings();
  const state = random(16);
  const verifier = random(48);
  window.localStorage.setItem(PENDING, JSON.stringify({ state, verifier, at: Date.now() }));

  const url = new URL(authorize);
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", returnAddress());
  url.searchParams.set("state", state);
  // The fingerprint needs a secure page (https, or localhost). Without one the sign-in still works, minus this safeguard.
  if (window.crypto.subtle) {
    const digest = await window.crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
    url.searchParams.set("code_challenge", base64url(new Uint8Array(digest)));
    url.searchParams.set("code_challenge_method", "S256");
  }
  window.location.assign(url);
}

/** The one-time code GitHub put in the address, if this page load is the way back from its sign-in page. */
export function returned(): { code: string; state: string } | null {
  const params = new URLSearchParams(window.location.search);
  const code = params.get("code");
  const state = params.get("state");
  return code && state ? { code, state } : null;
}

/** Trades the code for an access token. Throws an Error with a message for the owner if that does not work. */
export async function finish(code: string, state: string): Promise<string> {
  let pending: { state?: string; verifier?: string; at?: number } = {};
  try {
    pending = JSON.parse(window.localStorage.getItem(PENDING) ?? "{}");
    window.localStorage.removeItem(PENDING);
  } catch {
    // unreadable: refused below
  }
  if (pending.state !== state || !pending.at || Date.now() - pending.at > 15 * 60_000) {
    throw new Error("This sign-in could not be matched to a request from this browser. Please try again.");
  }

  let response: Response;
  try {
    response = await fetch(`${settings().worker}/token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, redirect_uri: returnAddress(), ...(window.crypto.subtle ? { code_verifier: pending.verifier } : {}) }),
    });
  } catch {
    throw new Error("Could not reach the sign-in service. Check the connection and try again.");
  }
  const answer = (await response.json().catch(() => ({}))) as { token?: string; error?: string; expires_in?: number };
  if (response.ok && answer.token) {
    // GitHub Apps hand out sign-ins that last 8 hours unless that is turned off in the app's settings. Remember to say so once.
    try {
      if (answer.expires_in) window.sessionStorage.setItem(SHORT, String(Math.round(answer.expires_in / 3600)));
      else window.sessionStorage.removeItem(SHORT);
    } catch {
      // storage is blocked: the note is skipped
    }
    return answer.token;
  }
  if (answer.error === "not_the_owner") throw new Error("Only the owner of this site can sign in here.");
  if (answer.error === "github_refused") throw new Error("GitHub did not complete the sign-in. Please try again.");
  throw new Error(`The sign-in service answered with an error (${response.status}${answer.error ? `: ${answer.error}` : ""}).`);
}
