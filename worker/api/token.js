// Vercel's way in to the sign-in service. The work is done by ../src/index.js, the same code
// that runs as a Cloudflare Worker; on Vercel the settings come from the project's environment
// variables (OWNER, ALLOWED_ORIGINS, GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET).

import { handle } from "../src/index.js";

export const config = { runtime: "edge" };

export default function token(request) {
  return handle(request, process.env);
}
