// `npm run dev:admin`: the local preview, with the owner tools in practice mode.
// Starts three things together:
//   - a stand-in for GitHub (scripts/fake-github.mjs), which keeps every change in memory
//   - the sign-in Worker, run locally (scripts/local-worker.mjs)
//   - the preview server
// Open http://localhost:3000/travel/?admin and sign in. Nothing is saved for real.

import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const flag = args.findIndex((arg) => arg === "-p" || arg === "--port");
const sitePort = flag >= 0 ? args[flag + 1] : "3000";
const githubPort = process.env.FAKE_GITHUB_PORT ?? "4010";
const signInPort = process.env.SIGNIN_PORT ?? "4011";

const run = (command, list, env) => spawn(command, list, { stdio: "inherit", cwd: path.resolve(here, ".."), env: { ...process.env, ...env } });

const parts = [
  run(process.execPath, [path.join(here, "fake-github.mjs")], { FAKE_GITHUB_PORT: githubPort }),
  run(process.execPath, [path.join(here, "local-worker.mjs")], {
    SIGNIN_PORT: signInPort,
    ALLOWED_ORIGINS: `http://localhost:${sitePort}`,
    GITHUB_URL: `http://localhost:${githubPort}`,
    GITHUB_API_URL: `http://localhost:${githubPort}`,
  }),
  // ":4010" means "that port on whichever machine serves the page"
  run("npx", ["next", "dev", ...args], { NEXT_TELEMETRY_DISABLED: "1", NEXT_PUBLIC_GITHUB_API: `:${githubPort}`, NEXT_PUBLIC_SIGNIN: `:${signInPort}` }),
];

let stopping = false;
const stop = (code = 0) => {
  if (stopping) return;
  stopping = true;
  for (const part of parts) part.kill();
  process.exit(code);
};
process.on("SIGINT", () => stop());
process.on("SIGTERM", () => stop());
for (const part of parts) part.on("exit", (code) => stop(code ?? 0));
