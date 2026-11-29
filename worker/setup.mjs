// One-time setup of "Sign in with GitHub", with as little clicking as possible.
//
//   node worker/setup.mjs https://<address of the sign-in service>
//
// Before running it, the sign-in service must be on Vercel once (see README.md in this folder):
//   npx vercel login
//   npx vercel deploy --prod --yes --project site-sign-in --create-if-missing      (in this folder)
// The second command prints the service's address, which this script needs.
//
// What it does:
//   1. Opens a page on this computer with one button. The button takes you to GitHub, which shows
//      a ready-filled "Create GitHub App" page (name, addresses and the one permission, "Contents:
//      Read and write", are already set). You press GitHub's green button.
//   2. GitHub sends the browser back here with a one-time code. This script trades the code for the
//      new app's Client ID and client secret.
//   3. It stores both, and the site's address, as settings of the service on Vercel, and puts the
//      service online again so that it uses them. The secret goes straight from GitHub to Vercel:
//      it is never shown, and never written to a file.
//   4. It writes the Client ID and the service's address into src/data/site.ts.
//   5. The page then shows the two things only you can do on GitHub: install the app on the site's
//      repository, and (optional) turn off the 8-hour limit on sign-ins.
//
// Afterwards: commit and push src/data/site.ts.

import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const port = Number(process.env.SETUP_PORT ?? 4599);
const project = process.env.SETUP_PROJECT ?? "site-sign-in";
// These three exist only so the script can be rehearsed against stand-ins.
const github = process.env.SETUP_GITHUB ?? "https://github.com";
const api = process.env.SETUP_GITHUB_API ?? "https://api.github.com";
const vercel = (process.env.SETUP_VERCEL ?? "npx --yes vercel").split(" ");

const service = (process.argv[2] ?? "").replace(/\/+$/, "");
if (!/^https:\/\/[a-z0-9.-]+$/i.test(service)) {
  console.log("Give the address of the sign-in service, for example:  node worker/setup.mjs https://site-sign-in.vercel.app");
  process.exit(1);
}

const siteFile = path.join(root, "src/data/site.ts");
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

/** Runs the Vercel tool in this folder, optionally feeding it text, and returns what it printed. */
function run(args, input) {
  return new Promise((resolve, reject) => {
    const child = spawn(vercel[0], [...vercel.slice(1), ...args], { cwd: here, stdio: ["pipe", "pipe", "pipe"] });
    let output = "";
    child.stdout.on("data", (chunk) => (output += chunk));
    child.stderr.on("data", (chunk) => (output += chunk));
    child.on("error", reject);
    child.on("close", (code) => (code === 0 ? resolve(output) : reject(new Error(`vercel ${args[0]} ${args[1] ?? ""} failed:\n${output.trim().split("\n").slice(-6).join("\n")}`))));
    child.stdin.end(input ?? "");
  });
}

/** Stores one setting of the service on Vercel. A secret is stored so that it cannot be read back. */
const setting = (name, value, secret = false) =>
  run(["env", "add", name, "--environment", "production", "--force", "--yes", secret ? "--sensitive" : "--no-sensitive", "--project", project], value);

const page = (title, body) => `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title>
<body style="font: 17px/1.55 system-ui, sans-serif; max-width: 36rem; margin: 10vh auto; padding: 0 1.25rem">
<h1 style="font-size: 1.5rem">${title}</h1>${body}</body>`;
const escape = (text) => String(text).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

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
      // 2. the one-time code → the new app's details (once; a reload of this page reuses them)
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

      // 3. the service's settings, then online again so that it uses them
      await setting("OWNER", ownerName);
      await setting("ALLOWED_ORIGINS", address);
      await setting("GITHUB_CLIENT_ID", app.client_id);
      await setting("GITHUB_CLIENT_SECRET", app.client_secret, true);
      console.log("Settings stored on Vercel. Putting the service online again…");
      await run(["deploy", "--prod", "--yes", "--project", project]);
      console.log("Service is online with the new settings.");

      // 4. the site
      const current = await readFile(siteFile, "utf8");
      const updated = current.replace(/signIn: \{ clientId: "[^"]*" as string, worker: "[^"]*" as string \}/, `signIn: { clientId: "${app.client_id}" as string, worker: "${service}" as string }`);
      if (updated === current && !current.includes(app.client_id)) throw new Error("Could not find the signIn line in src/data/site.ts to fill in.");
      await writeFile(siteFile, updated);
      console.log("src/data/site.ts updated.");

      finished = true;
      console.log(`SETUP-DONE ${JSON.stringify({ slug: app.slug, clientId: app.client_id, service, appUrl: app.html_url })}`);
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
