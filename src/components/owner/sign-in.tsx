"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { explain } from "@/components/owner/sheet";
import { site } from "@/data/site";
import { createGitHub, practice } from "@/lib/github";
import { saveToken, signOut } from "@/lib/owner";
import { begin, finish, returned, signInReady } from "@/lib/signin";

const repoName = `${site.repo.owner}/${site.repo.name}`;

/**
 * The panel a visitor to "?admin" sees. The owner signs in with GitHub. An access token pasted by
 * hand also works; that is the only way until the sign-in service is set up (worker/README.md).
 */
export function SignIn() {
  // On the way back from GitHub's sign-in page, the address carries a one-time code.
  const [back] = useState(returned);
  const [working, setWorking] = useState(back !== null);
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (!back || started.current) return;
    started.current = true;
    // Take the code out of the address first: it works once, and a reload must not try it again.
    const url = new URL(window.location.href);
    url.searchParams.delete("code");
    url.searchParams.delete("state");
    url.searchParams.set("admin", "");
    window.history.replaceState(null, "", url);
    finish(back.code, back.state).then(saveToken, (problem) => {
      setError(explain(problem));
      setWorking(false);
    });
  }, [back]);

  return (
    <section className="frame">
      <div className="signin">
        <h2>Sign in to manage this site</h2>
        {working ? (
          <p className="progress" role="status">
            <span className="spin" aria-hidden="true" />
            Signing in…
          </p>
        ) : signInReady ? (
          <>
            <p>
              {practice
                ? "Practice mode: the next page stands in for GitHub, and nothing you do here is saved."
                : "Only the owner of this site can sign in. GitHub asks for the password on its own page; this site never sees it."}
            </p>
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            <div className="row">
              <button
                type="button"
                className="chip solid"
                onClick={() => {
                  setError(null);
                  begin().catch((problem) => setError(explain(problem)));
                }}
              >
                Sign in with GitHub
              </button>
              <button type="button" className="chip" onClick={signOut}>
                Cancel
              </button>
            </div>
            <details>
              <summary>Use an access token instead</summary>
              <TokenForm />
            </details>
          </>
        ) : (
          <>
            <p>
              Paste a GitHub access token that may change <code>{repoName}</code>. It is kept in this browser and sent only to GitHub.
            </p>
            <TokenForm cancel />
            <details>
              <summary>How to get a token</summary>
              <ol>
                <li>
                  On GitHub, open{" "}
                  <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">
                    Settings, Developer settings, Fine-grained tokens, Generate new token
                  </a>
                  .
                </li>
                <li>
                  Under Repository access, choose &ldquo;Only select repositories&rdquo; and pick <code>{site.repo.name}</code>.
                </li>
                <li>Under Permissions, set Contents to &ldquo;Read and write&rdquo;.</li>
                <li>Generate the token, copy it, and paste it here.</li>
              </ol>
            </details>
          </>
        )}
      </div>
    </section>
  );
}

function TokenForm({ cancel = false }: { cancel?: boolean }) {
  const [value, setValue] = useState("");
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const token = value.trim();
    if (!token) return;
    setChecking(true);
    setError(null);
    try {
      await createGitHub(token, site.repo).check();
      saveToken(token);
    } catch (problem) {
      setError(explain(problem));
      setChecking(false);
    }
  }

  return (
    <form className="token" onSubmit={submit}>
      {/* a name next to the token, so a password manager can store the pair and fill it in later */}
      <input className="sr-only" type="text" name="username" autoComplete="username" value={`${repoName} photos`} readOnly tabIndex={-1} aria-hidden="true" />
      <label className="field">
        <span>Access token</span>
        <input
          type="password"
          name="password"
          autoComplete="current-password"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          required
          value={value}
          onChange={(event) => setValue(event.target.value)}
        />
      </label>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="row">
        <button type="submit" className="chip solid" disabled={checking}>
          {checking ? "Checking…" : "Sign in with this token"}
        </button>
        {cancel && (
          <button type="button" className="chip" onClick={signOut}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}
