// The one piece of this site that does not run on GitHub Pages: a tiny service that finishes
// "Sign in with GitHub" for the owner tools (photos on the Travel page, the portrait). It runs on
// Vercel (through api/token.js) or as a Cloudflare Worker (through the default export below).
//
// Why it exists: after the owner approves the sign-in on github.com, GitHub hands the page a
// one-time code. Trading that code for an access token needs the GitHub App's client secret,
// and a secret cannot live in a public web page. So the page sends the code here, and this
// service, which holds the secret, makes the trade.
//
// It answers one request:  POST /token  { code, redirect_uri, code_verifier }
//   → 200 { token, login, expires_in? }   if GitHub accepts the code and the person is the site's owner
//   → 403 { error }          for anyone else (their new token is revoked at once)
//
// It stores nothing. Settings (see README.md in this folder):
//   OWNER                 the GitHub user who may sign in
//   ALLOWED_ORIGINS       the site's address(es), comma-separated; other sites are refused
//   GITHUB_CLIENT_ID      the GitHub App's client ID
//   GITHUB_CLIENT_SECRET  the GitHub App's client secret (a secret, never written in a file)

const AGENT = "site-sign-in-worker";

function reply(status, body, extra = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...extra },
  });
}

export async function handle(request, env) {
  // GITHUB_URL and GITHUB_API_URL exist only so the practice mode can point at a stand-in.
  const github = env.GITHUB_URL ?? "https://github.com";
  const api = env.GITHUB_API_URL ?? "https://api.github.com";

  const origin = request.headers.get("Origin") ?? "";
  const allowed = String(env.ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  const known = allowed.includes(origin);
  const cors = known ? { "Access-Control-Allow-Origin": origin, Vary: "Origin" } : {};

  if (request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: { ...cors, "Access-Control-Allow-Methods": "POST", "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Max-Age": "86400" },
    });
  }
  if (request.method !== "POST" || !/\/token$/.test(new URL(request.url).pathname)) return reply(404, { error: "not_found" }, cors);
  if (!known) return reply(403, { error: "origin_not_allowed" });

  let input;
  try {
    input = await request.json();
  } catch {
    return reply(400, { error: "bad_request" }, cors);
  }
  if (typeof input?.code !== "string" || !input.code) return reply(400, { error: "missing_code" }, cors);

  // 1. Trade the one-time code for an access token.
  const form = new URLSearchParams({ client_id: env.GITHUB_CLIENT_ID, client_secret: env.GITHUB_CLIENT_SECRET, code: input.code });
  if (typeof input.redirect_uri === "string") form.set("redirect_uri", input.redirect_uri);
  if (typeof input.code_verifier === "string") form.set("code_verifier", input.code_verifier);
  let grant;
  try {
    const answer = await fetch(`${github}/login/oauth/access_token`, {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded", "User-Agent": AGENT },
      body: form,
    });
    grant = await answer.json();
  } catch {
    return reply(502, { error: "github_unreachable" }, cors);
  }
  if (typeof grant?.access_token !== "string") return reply(401, { error: "github_refused", detail: grant?.error ?? null }, cors);

  // 2. Ask GitHub whose token this is. Only the owner gets it.
  let login = null;
  try {
    const who = await fetch(`${api}/user`, {
      headers: { Accept: "application/vnd.github+json", Authorization: `Bearer ${grant.access_token}`, "User-Agent": AGENT },
    });
    if (who.ok) login = (await who.json()).login ?? null;
  } catch {
    // treated as "not the owner" below
  }
  if (typeof login !== "string" || login.toLowerCase() !== String(env.OWNER ?? "").toLowerCase()) {
    // Someone else signed in. Their token is of no use here: take it back right away.
    try {
      await fetch(`${api}/applications/${env.GITHUB_CLIENT_ID}/token`, {
        method: "DELETE",
        headers: {
          Accept: "application/vnd.github+json",
          Authorization: `Basic ${btoa(`${env.GITHUB_CLIENT_ID}:${env.GITHUB_CLIENT_SECRET}`)}`,
          "Content-Type": "application/json",
          "User-Agent": AGENT,
        },
        body: JSON.stringify({ access_token: grant.access_token }),
      });
    } catch {
      // best effort
    }
    return reply(403, { error: "not_the_owner" }, cors);
  }

  // expires_in is there when the GitHub App's sign-ins run out (8 hours unless that is turned off in the app's settings)
  return reply(200, { token: grant.access_token, login, ...(grant.expires_in ? { expires_in: grant.expires_in } : {}) }, cors);
}

const worker = {
  fetch(request, env) {
    return handle(request, env);
  },
};

export default worker;
