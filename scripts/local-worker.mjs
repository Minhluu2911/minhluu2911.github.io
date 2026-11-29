// Runs the sign-in Worker (worker/src/index.js) on this computer, for practice mode.
// Cloudflare is not involved: the same code is wrapped in a plain local server.

import http from "node:http";
import { handle } from "../worker/src/index.js";

const port = Number(process.env.SIGNIN_PORT ?? 4011);
const env = {
  OWNER: process.env.OWNER ?? "Minhluu2911",
  ALLOWED_ORIGINS: process.env.ALLOWED_ORIGINS ?? "http://localhost:3000",
  GITHUB_CLIENT_ID: "practice",
  GITHUB_CLIENT_SECRET: "practice-secret",
  GITHUB_URL: process.env.GITHUB_URL ?? "http://localhost:4010",
  GITHUB_API_URL: process.env.GITHUB_API_URL ?? "http://localhost:4010",
};

http
  .createServer(async (request, response) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const answer = await handle(
      new Request(`http://localhost:${port}${request.url}`, {
        method: request.method,
        headers: request.headers,
        body: chunks.length ? Buffer.concat(chunks) : undefined,
      }),
      env,
    );
    response.writeHead(answer.status, Object.fromEntries(answer.headers));
    response.end(Buffer.from(await answer.arrayBuffer()));
  })
  .listen(port, () => console.log(`Practice sign-in service is listening on port ${port}.`));
