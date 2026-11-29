// A small client for the part of GitHub's API that the Travel page needs: read a file,
// and save a change (new files, removed files, edited files) as one commit.
//
// Saving a commit to the repository is what publishes a change: GitHub rebuilds the site
// after every commit (see .github/workflows/deploy.yml).

export type Repo = { owner: string; name: string; branch: string };

/** Where requests go. `npm run dev:admin` points this at a stand-in, so nothing is saved for real. */
const configured = process.env.NEXT_PUBLIC_GITHUB_API;
export const practice = Boolean(configured);
const api = () => {
  if (!configured) return "https://api.github.com";
  // ":4010" means "that port on whatever machine served this page"
  return configured.startsWith(":") ? `${window.location.protocol}//${window.location.hostname}${configured}` : configured;
};

export class GitHubError extends Error {
  constructor(
    message: string,
    readonly status: number,
    /** The branch moved while this change was being saved; read it again and retry. */
    readonly stale = false,
  ) {
    super(message);
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const encodePath = (path: string) => path.split("/").map(encodeURIComponent).join("/");

async function base64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

export type GitHub = ReturnType<typeof createGitHub>;

export function createGitHub(token: string, repo: Repo) {
  const root = `/repos/${repo.owner}/${repo.name}`;

  async function call(path: string, init: RequestInit = {}, accept = "application/vnd.github+json"): Promise<Response> {
    for (let attempt = 0; ; attempt++) {
      let response: Response;
      try {
        response = await fetch(api() + root + path, {
          ...init,
          headers: {
            Accept: accept,
            Authorization: `Bearer ${token}`,
            "X-GitHub-Api-Version": "2022-11-28",
            ...(init.body ? { "Content-Type": "application/json" } : {}),
          },
        });
      } catch {
        throw new GitHubError("Could not reach GitHub. Check the connection and try again.", 0);
      }
      if (response.ok) return response;

      // GitHub asks clients that send many requests in a row to pause; wait as told, then go on.
      const wait = Number(response.headers.get("retry-after"));
      if ((response.status === 403 || response.status === 429) && wait > 0 && wait <= 90 && attempt < 3) {
        await sleep(wait * 1000);
        continue;
      }

      let detail = "";
      try {
        detail = ((await response.json()) as { message?: string }).message ?? "";
      } catch {
        // no readable explanation
      }
      if (response.status === 401) {
        throw new GitHubError("GitHub does not accept this sign-in. It may have expired, or the token was mistyped or revoked.", 401);
      }
      if (response.status === 403 || response.status === 404) {
        throw new GitHubError(
          `This sign-in may not open or change ${repo.owner}/${repo.name}. It needs "Contents: Read and write" access to that repository (the GitHub App must be installed on it).`,
          response.status,
        );
      }
      throw new GitHubError(`GitHub answered with an error (${response.status}${detail ? `: ${detail}` : ""}).`, response.status);
    }
  }

  const post = (path: string, body: unknown, method = "POST") => call(path, { method, body: JSON.stringify(body) });

  return {
    /** Fails with a readable message if the token cannot see the repository. */
    async check(): Promise<void> {
      await call("");
    },

    /** The newest commit on the branch. */
    async head(): Promise<string> {
      // GitHub lets browsers reuse this answer for a minute, which would hide a commit made seconds ago.
      // A different address every time gets a fresh answer (GitHub ignores the extra part).
      const ref = (await (await call(`/git/ref/heads/${encodePath(repo.branch)}?at=${Date.now()}`)).json()) as { object: { sha: string } };
      return ref.object.sha;
    },

    /** A text file as it was at a given commit. */
    async text(path: string, commit: string): Promise<string> {
      return (await call(`/contents/${encodePath(path)}?ref=${commit}`, {}, "application/vnd.github.raw+json")).text();
    },

    /** Any file as it was at a given commit. */
    async blob(path: string, commit: string): Promise<Blob> {
      return (await call(`/contents/${encodePath(path)}?ref=${commit}`, {}, "application/vnd.github.raw+json")).blob();
    },

    /** Whether a file is there at a given commit. */
    async exists(path: string, commit: string): Promise<boolean> {
      const response = await fetch(`${api()}${root}/contents/${encodePath(path)}?ref=${commit}`, {
        method: "HEAD",
        headers: { Accept: "application/vnd.github+json", Authorization: `Bearer ${token}`, "X-GitHub-Api-Version": "2022-11-28" },
      }).catch(() => null);
      if (!response) throw new GitHubError("Could not reach GitHub. Check the connection and try again.", 0);
      return response.ok;
    },

    /** Uploads a file's content. It joins the repository only once a commit refers to it. */
    async upload(data: Blob): Promise<string> {
      const made = (await (await post("/git/blobs", { content: await base64(data), encoding: "base64" })).json()) as { sha: string };
      return made.sha;
    },

    /** Saves one commit on top of `parent`: uploaded files added, text files written, paths removed. */
    async commit(change: {
      parent: string;
      message: string;
      add?: { path: string; sha: string }[];
      write?: { path: string; content: string }[];
      remove?: string[];
    }): Promise<string> {
      const before = (await (await call(`/git/commits/${change.parent}`)).json()) as { tree: { sha: string } };
      const entry = { mode: "100644", type: "blob" };
      const tree = (await (
        await post("/git/trees", {
          base_tree: before.tree.sha,
          tree: [
            ...(change.add ?? []).map((file) => ({ ...entry, path: file.path, sha: file.sha })),
            ...(change.write ?? []).map((file) => ({ ...entry, path: file.path, content: file.content })),
            ...(change.remove ?? []).map((path) => ({ ...entry, path, sha: null })),
          ],
        })
      ).json()) as { sha: string };
      const commit = (await (
        await post("/git/commits", { message: change.message, tree: tree.sha, parents: [change.parent] })
      ).json()) as { sha: string };
      try {
        await post(`/git/refs/heads/${encodePath(repo.branch)}`, { sha: commit.sha }, "PATCH");
      } catch (error) {
        // 422 here means someone else saved a commit in the meantime
        if (error instanceof GitHubError && error.status === 422) throw new GitHubError(error.message, 422, true);
        throw error;
      }
      return commit.sha;
    },
  };
}
