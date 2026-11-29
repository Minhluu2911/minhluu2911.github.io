// A stand-in for GitHub, for trying the Travel page's owner tools without changing anything.
// Started by `npm run dev:admin`. It answers the few requests the page makes (see src/lib/github.ts)
// from memory: it starts from the files in this folder, keeps every "commit" in memory, and forgets
// them when it stops. No file on disk is written or deleted.
//
// Any text works as the token, except "bad", which is refused (to see the error message).
//
// It also plays GitHub's part in "Sign in with GitHub": a page that asks who to continue as,
// the exchange of the one-time code for a token, and "whose token is this".

import { createHash, randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const port = Number(process.env.FAKE_GITHUB_PORT ?? 4010);
const id = (seed = randomBytes(20)) => createHash("sha1").update(seed).digest("hex");

// A tree is the folder on disk plus what the commits changed: files written (path → content) and paths deleted.
const blobs = new Map(); // sha → Buffer
const trees = new Map([["start", { written: new Map(), deleted: new Set() }]]);
const commits = new Map(); // sha → { tree, parent, message }
let head = id("start");
commits.set(head, { tree: "start", parent: null, message: "start" });

// switches for tests
let failures = 0; // how many of the next requests to refuse
let failStatus = 500;
let delay = 120; // ms per upload, so progress is visible
let race = false; // let "another device" save just before the next save lands

// "Sign in with GitHub": one-time codes that were handed out, and tokens that were taken back
const codes = new Map(); // code → { login, challenge }
const revoked = new Set();
const OWNER = process.env.OWNER ?? "Minhluu2911";
const loginOf = (token) => (token === "practice-other" ? "someone-else" : OWNER);

function page(response, html) {
  response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
  response.end(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Practice GitHub</title>
<body style="font: 17px/1.5 system-ui, sans-serif; max-width: 30rem; margin: 12vh auto; padding: 0 1.25rem">${html}</body>`);
}

async function form(request) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  const text = Buffer.concat(chunks).toString();
  try {
    return JSON.parse(text);
  } catch {
    return Object.fromEntries(new URLSearchParams(text));
  }
}

/** A change saved from "another device": renames the first album. */
function elsewhere(title = "Renamed elsewhere") {
  const now = commits.get(head);
  const list = JSON.parse(lookUp(now.tree, "src/data/travel.json").toString());
  list[0].title = title;
  const before = trees.get(now.tree);
  const tree = id();
  trees.set(tree, { written: new Map(before.written).set("src/data/travel.json", Buffer.from(JSON.stringify(list, null, 2) + "\n")), deleted: new Set(before.deleted) });
  const commit = id();
  commits.set(commit, { tree, parent: head, message: "elsewhere" });
  head = commit;
}

function lookUp(treeId, file) {
  const tree = trees.get(treeId);
  if (tree.deleted.has(file)) return null;
  if (tree.written.has(file)) return tree.written.get(file);
  const onDisk = path.join(root, file);
  return existsSync(onDisk) ? readFileSync(onDisk) : null;
}

function send(response, status, body, headers = {}) {
  const data = Buffer.isBuffer(body) ? body : Buffer.from(typeof body === "string" ? body : JSON.stringify(body));
  response.writeHead(status, {
    "access-control-allow-origin": "*",
    "access-control-allow-headers": "authorization, content-type, accept, x-github-api-version",
    "access-control-allow-methods": "GET, HEAD, POST, PATCH, DELETE, OPTIONS",
    "access-control-expose-headers": "retry-after",
    "content-type": Buffer.isBuffer(body) || typeof body === "string" ? "application/octet-stream" : "application/json",
    ...headers,
  });
  response.end(data);
}

async function body(request) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  return chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : {};
}

const server = http.createServer(async (request, response) => {
  try {
    const url = new URL(request.url, "http://localhost");
    if (request.method === "OPTIONS") return send(response, 204, "");

    // ----- "Sign in with GitHub" -----
    if (request.method === "GET" && url.pathname === "/login/oauth/authorize") {
      const back = url.searchParams.get("redirect_uri");
      const state = url.searchParams.get("state") ?? "";
      const link = (who) => {
        const code = `${who}-${randomBytes(8).toString("hex")}`;
        codes.set(code, { login: who === "owner" ? OWNER : "someone-else", challenge: url.searchParams.get("code_challenge") });
        const target = new URL(back);
        target.searchParams.set("code", code);
        target.searchParams.set("state", state);
        return target.href;
      };
      return page(
        response,
        `<h1 style="font-size: 1.4rem">Practice GitHub</h1>
<p>This stands in for GitHub's sign-in page. Nothing here is real.</p>
<p><a id="owner" href="${link("owner")}">Continue as ${OWNER} (the owner)</a></p>
<p><a id="other" href="${link("other")}">Continue as someone-else</a></p>`,
      );
    }
    if (request.method === "POST" && url.pathname === "/login/oauth/access_token") {
      const input = await form(request);
      const issued = codes.get(input.code);
      codes.delete(input.code); // a code works once
      const fail = (error) => send(response, 200, { error, error_description: "practice" });
      if (!issued) return fail("bad_verification_code");
      if (input.client_id !== "practice" || input.client_secret !== "practice-secret") return fail("incorrect_client_credentials");
      if (issued.challenge) {
        // PKCE: the sender must show the secret whose fingerprint came with the first request
        const shown = createHash("sha256").update(String(input.code_verifier ?? "")).digest("base64url");
        if (shown !== issued.challenge) return fail("bad_verification_code");
      }
      return send(response, 200, { access_token: issued.login === OWNER ? "practice-owner" : "practice-other", token_type: "bearer", scope: "" });
    }
    if (request.method === "GET" && url.pathname === "/user") {
      const token = (request.headers.authorization ?? "").replace(/^Bearer\s+/i, "");
      if (!token || token === "bad" || revoked.has(token)) return send(response, 401, { message: "Bad credentials" });
      return send(response, 200, { login: loginOf(token) });
    }
    if (request.method === "DELETE" && /^\/applications\/[^/]+\/token$/.test(url.pathname)) {
      revoked.add((await form(request)).access_token);
      return send(response, 204, "");
    }
    if (url.pathname === "/__test/signin") return send(response, 200, { revoked: [...revoked], pendingCodes: codes.size });

    // ----- test switches -----
    if (url.pathname === "/__test/state") {
      const log = [];
      for (let at = head; at; at = commits.get(at).parent) log.push(commits.get(at).message);
      const tree = trees.get(commits.get(head).tree);
      return send(response, 200, {
        head,
        log,
        written: [...tree.written.keys()].sort(),
        deleted: [...tree.deleted].sort(),
        travel: JSON.parse(lookUp(commits.get(head).tree, "src/data/travel.json").toString()),
        sizes: Object.fromEntries([...tree.written].map(([file, data]) => [file, data.length])),
      });
    }
    if (url.pathname === "/__test/file") {
      const data = lookUp(commits.get(head).tree, url.searchParams.get("path"));
      return data ? send(response, 200, data) : send(response, 404, { message: "Not Found" });
    }
    if (url.pathname === "/__test/fail") {
      failures = Number(url.searchParams.get("times") ?? 1);
      failStatus = Number(url.searchParams.get("status") ?? 500);
      return send(response, 200, { failures, failStatus });
    }
    if (url.pathname === "/__test/delay") {
      delay = Number(url.searchParams.get("ms") ?? 120);
      return send(response, 200, { delay });
    }
    if (url.pathname === "/__test/elsewhere") {
      elsewhere(url.searchParams.get("title") ?? undefined);
      return send(response, 200, { head });
    }
    if (url.pathname === "/__test/reset") {
      head = id("start");
      failures = 0;
      race = false;
      revoked.clear();
      return send(response, 200, { head });
    }
    if (url.pathname === "/__test/race") {
      race = true;
      return send(response, 200, { race });
    }

    // ----- the API -----
    const match = url.pathname.match(/^\/repos\/[^/]+\/[^/]+(\/.*)?$/);
    if (!match) return send(response, 404, { message: "Not Found" });
    const rest = match[1] ?? "";
    const token = (request.headers.authorization ?? "").replace(/^Bearer\s+/i, "");
    if (!token || token === "bad" || revoked.has(token)) return send(response, 401, { message: "Bad credentials" });
    // a signed-in stranger sees the public repository but may not change it
    if (loginOf(token) !== OWNER && request.method !== "GET") return send(response, 403, { message: "Resource not accessible by integration" });
    if (failures > 0) {
      failures--;
      return send(response, failStatus, { message: "Simulated failure" });
    }

    if (request.method === "GET" && rest === "") return send(response, 200, { full_name: "practice/practice", permissions: { push: true } });

    if (request.method === "GET" && rest.startsWith("/git/ref/heads/")) return send(response, 200, { ref: "refs/" + rest.slice(9), object: { sha: head, type: "commit" } });

    if (request.method === "GET" && rest.startsWith("/git/commits/")) {
      const commit = commits.get(rest.slice(13));
      return commit ? send(response, 200, { sha: rest.slice(13), tree: { sha: commit.tree } }) : send(response, 404, { message: "Not Found" });
    }

    if ((request.method === "GET" || request.method === "HEAD") && rest.startsWith("/contents/")) {
      const file = decodeURIComponent(rest.slice(10));
      const ref = url.searchParams.get("ref");
      const commit = commits.get(ref) ?? commits.get(head);
      const data = lookUp(commit.tree, file);
      return data ? send(response, 200, data) : send(response, 404, { message: "Not Found" });
    }

    if (request.method === "POST" && rest === "/git/blobs") {
      const { content, encoding } = await body(request);
      const data = Buffer.from(content, encoding === "base64" ? "base64" : "utf8");
      const sha = id(data);
      blobs.set(sha, data);
      await new Promise((resolve) => setTimeout(resolve, delay));
      return send(response, 201, { sha });
    }

    if (request.method === "POST" && rest === "/git/trees") {
      const { base_tree, tree } = await body(request);
      const before = trees.get(base_tree);
      if (!before) return send(response, 404, { message: "Not Found" });
      const next = { written: new Map(before.written), deleted: new Set(before.deleted) };
      for (const entry of tree) {
        if (entry.sha === null) {
          // like GitHub, refuse to delete a path that is not there
          if (lookUp(base_tree, entry.path) === null) return send(response, 422, { message: "GitRPC::BadObjectState" });
          next.written.delete(entry.path);
          next.deleted.add(entry.path);
        } else {
          const data = entry.content !== undefined ? Buffer.from(entry.content) : blobs.get(entry.sha);
          if (!data) return send(response, 422, { message: "tree.sha " + entry.sha + " is not a valid blob" });
          next.deleted.delete(entry.path);
          next.written.set(entry.path, data);
        }
      }
      const sha = id();
      trees.set(sha, next);
      return send(response, 201, { sha });
    }

    if (request.method === "POST" && rest === "/git/commits") {
      const { message, tree, parents } = await body(request);
      if (!trees.has(tree) || !commits.has(parents?.[0])) return send(response, 422, { message: "Invalid commit" });
      const sha = id();
      commits.set(sha, { tree, parent: parents[0], message });
      return send(response, 201, { sha });
    }

    if (request.method === "PATCH" && rest.startsWith("/git/refs/heads/")) {
      const { sha } = await body(request);
      const commit = commits.get(sha);
      if (!commit) return send(response, 422, { message: "Object does not exist" });
      if (race) {
        race = false;
        elsewhere();
      }
      if (commit.parent !== head) return send(response, 422, { message: "Update is not a fast forward" });
      head = sha;
      console.log(`saved: ${commit.message}`);
      return send(response, 200, { ref: "refs/" + rest.slice(10), object: { sha } });
    }

    return send(response, 404, { message: "Not Found" });
  } catch (error) {
    send(response, 500, { message: String(error) });
  }
});

server.listen(port, () => console.log(`Practice GitHub is listening on port ${port}. Nothing here is saved.`));
