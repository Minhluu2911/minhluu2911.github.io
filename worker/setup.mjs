// One-time setup of "Sign in with GitHub", with as little clicking as possible.
//
//   node worker/setup.mjs
//
// Before running it, sign in to Cloudflare once:   npx wrangler login
//
// What it does:
//   1. Puts the Worker on Cloudflare a first time. This checks that Cloudflare is ready before
//      anything is created on GitHub.
//   2. Opens a page on this computer with one button. The button takes you to GitHub, which shows
//      a ready-filled "Create GitHub App" page (name, addresses and the one permission, "Contents:
//      Read and write", are already set). You press GitHub's green button.
//   3. GitHub sends the browser back here with a one-time code. This script trades the code for the
//      new app's Client ID and client secret.
//   4. It writes the Client ID into worker/wrangler.jsonc, updates the Worker, and stores the client
//      secret on Cloudflare. The secret goes straight from GitHub to Cloudflare: it is never shown,
//      and never written to a file.
//   5. It writes the Client ID and the Worker's address into src/data/site.ts.
//   6. The page then shows the two things only you can do on GitHub: install the app on the site's
//      repository, and (optional) turn off the 8-hour limit on sign-ins.
//
// Afterwards: commit and push src/data/site.ts and worker/wrangler.jsonc.

import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const port = Number(process.env.SETUP_PORT ?? 4599);
// These three exist only so the script can be rehearsed against stand-ins.
const github = process.env.SETUP_GITHUB ?? "https://github.com";
const api = process.env.SETUP_GITHUB_API ?? "https://api.github.com";
const wrangler = (process.env.SETUP_WRANGLER ?? "npx --yes wrangler").split(" ");

const siteFile = path.join(root, "src/data/site.ts");
const workerFile = path.join(here, "wrangler.jsonc");
const site = await readFile(siteFile, "utf8");
const owner = site.match(/repo: \{ owner: "([^"]+)", name: "([^"]+)"/);
const address = site.match(/\burl: "([^"]+)"/)?.[1];
if (!owner || !address) throw new Error("Could not read the site's address and repository from src/data/site.ts.");
const [, ownerName, repoName] = owner;

const state = randomBytes(16).toString("hex");
const manifest = {
  name: `${ownerName.toLowerCase()}-site-sign-in`.slice(0, 34),
  description: `Sign-in for the owner tools of ${new URL(address).host}.`,
  url: address,
  hook_attributes: { url: address, active: false }, // no webhook is used
  redirect_url: `http://localhost:${port}/created`,
  callback_urls: [`${address}/travel/`],
  public: false,
  default_permissions: { contents: "write" },
  default_events: [],
  request_oauth_on_install: false,
  setup_on_update: false,
};

/** Runs a command, optionally feeding it text, and returns what it printed. */
function run(command, args, input) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd: here, stdio: ["pipe", "pipe", "pipe"] });
    let output = "";
    child.stdout.on("data", (chunk) => (output += chunk));
    child.stderr.on("data", (chunk) => (output += chunk));
    child.on("error", reject);
    child.on("close", (code) => (code === 0 ? resolve(output) : reject(new Error(output.trim().split("\n").slice(-6).join("\n")))));
    child.stdin.end(input ?? "");
  });
}

const page = (title, body) => `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title>
<body style="font: 17px/1.55 system-ui, sans-serif; max-width: 36rem; margin: 10vh auto; padding: 0 1.25rem">
<h1 style="font-size: 1.5rem">${title}</h1>${body}</body>`;
const escape = (text) => String(text).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

// 1. Cloudflare first: if this fails, nothing has been created on GitHub yet.
console.log("Putting the Worker on Cloudflare…");
let workerUrl;
try {
  const deployed = await run(wrangler[0], [...wrangler.slice(1), "deploy"]);
  workerUrl = deployed.match(/https:\/\/[a-z0-9.-]+\.workers\.dev/i)?.[0];
  if (!workerUrl) throw new Error(`Cloudflare's answer did not contain the Worker's address:\n${deployed.trim().split("\n").slice(-8).join("\n")}`);
} catch (error) {
  console.log(`SETUP-FAILED Cloudflare: ${error.message}`);
  process.exit(1);
}
console.log(`Worker is at ${workerUrl}`);

let finished = false;
let app = null; // the new GitHub App's details, kept in memory so a failed later step can be tried again
const server = http.createServer(async (request, response) => {
  const url = new URL(request.url, `http://localhost:${port}`);
  const send = (status, html) => {
    response.writeHead(status, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
    response.end(html);
  };

  if (url.pathname === "/") {
    return send(
      200,
      page(
        "Set up “Sign in with GitHub”",
        `<p>The next page is GitHub's. Everything is filled in: an app called <b>${escape(manifest.name)}</b> that may read and change
<b>${escape(ownerName)}/${escape(repoName)}</b> and nothing else. Press GitHub's green button there.</p>
<form action="${github}/settings/apps/new?state=${state}" method="post">
  <input type="hidden" name="manifest" value="${escape(JSON.stringify(manifest))}">
  <button style="font: inherit; padding: .6rem 1.2rem; cursor: pointer">Continue to GitHub</button>
</form>`,
      ),
    );
  }

  if (url.pathname === "/created") {
    if (finished) return send(200, page("Already done", "<p>This step has been completed. You can close this tab.</p>"));
    try {
      // 3. the one-time code → the new app's details (once; a reload of this page reuses them)
      if (!app) {
        if (url.searchParams.get("state") !== state || !url.searchParams.get("code")) {
          return send(400, page("That did not work", "<p>The answer from GitHub does not belong to this setup. Start again from the first page.</p>"));
        }
        const answer = await fetch(`${api}/app-manifests/${encodeURIComponent(url.searchParams.get("code"))}/conversions`, {
          method: "POST",
          headers: { Accept: "application/vnd.github+json", "User-Agent": "site-sign-in-setup" },
        });
        const made = await answer.json();
        if (!answer.ok || !made.client_id || !made.client_secret) throw new Error(`GitHub did not hand over the new app's details (${answer.status}: ${made.message ?? "no explanation"}).`);
        app = made;
        console.log(`GitHub App created: ${app.slug} (client ID ${app.client_id})`);
      }

      // 4. the Worker: its client ID, the update, the secret
      const settings = await readFile(workerFile, "utf8");
      await writeFile(workerFile, settings.replace(/("GITHUB_CLIENT_ID":\s*")[^"]*(")/, `$1${app.client_id}$2`));
      await run(wrangler[0], [...wrangler.slice(1), "deploy"]);
      await run(wrangler[0], [...wrangler.slice(1), "secret", "put", "GITHUB_CLIENT_SECRET"], app.client_secret);
      console.log("Worker updated, client secret stored on Cloudflare.");

      // 5. the site
      const current = await readFile(siteFile, "utf8");
      const updated = current.replace(/signIn: \{ clientId: "[^"]*" as string, worker: "[^"]*" as string \}/, `signIn: { clientId: "${app.client_id}" as string, worker: "${workerUrl}" as string }`);
      if (updated === current && !current.includes(app.client_id)) throw new Error("Could not find the signIn line in src/data/site.ts to fill in.");
      await writeFile(siteFile, updated);
      console.log("src/data/site.ts updated.");

      finished = true;
      console.log(`SETUP-DONE ${JSON.stringify({ slug: app.slug, clientId: app.client_id, worker: workerUrl, appUrl: app.html_url })}`);
      send(
        200,
        page(
          "Almost done: two things on GitHub",
          `<p>The app exists and the sign-in service is running.</p>
<ol>
  <li><b>Install the app on the site's repository.</b> <a href="${escape(app.html_url)}/installations/new" target="_blank">Open the install page</a>, choose
  “Only select repositories”, pick <b>${escape(repoName)}</b>, and press Install. Without this the sign-in can see nothing.</li>
  <li><b>Optional: stay signed in.</b> In the <a href="${github}/settings/apps/${escape(app.slug)}" target="_blank">app's settings</a>, open “Optional features” in the left column and
  press Opt-out next to “User-to-server token expiration”. Otherwise you press “Sign in with GitHub” again every 8 hours.</li>
</ol>
<p>Then go back to Claude. You can close this tab.</p>`,
        ),
      );
      setTimeout(() => server.close(), 500);
    } catch (error) {
      console.log(`SETUP-FAILED ${error.message}`);
      send(500, page("That did not work", `<p>${escape(error.message)}</p><p>Nothing is lost. Reload this page to try that step again, or tell Claude what this page says.</p>`));
    }
    return;
  }
  send(404, page("Not found", ""));
});

server.listen(port, "127.0.0.1", () => console.log(`Open http://localhost:${port} in a browser on this computer.`));
