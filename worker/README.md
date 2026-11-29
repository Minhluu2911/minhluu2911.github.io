# Sign in with GitHub: one-time setup

The owner tools of the site (photos on the Travel page, the portrait on the home page) are opened with "Sign in with GitHub". Two things make that work, and each is set up once:

- a **GitHub App**, which is what GitHub shows on its approval page and what limits the sign-in to this one repository;
- this **sign-in service**, a few lines of code (`src/index.js`) running on Vercel's free plan. After you approve on GitHub, GitHub hands the page a one-time code. Trading that code for access needs the app's client secret, and a secret cannot live in a public web page, so the service holds it and makes the trade. It lets only the owner through and stores nothing.

You need the site to be published at `https://minhluu2911.github.io`, and a Vercel account (free; you can sign in to Vercel with your GitHub account).

## The quick way

In a terminal, in this `worker` folder:

```
npx vercel login                                                               # once: sign in, for example with GitHub
npx vercel deploy --prod --yes --project site-sign-in --create-if-missing     # prints the service's address
node setup.mjs https://<the service's address>                                 # then open http://localhost:4599 on this computer
```

The page that opens has one button. It leads to GitHub with everything filled in; you press GitHub's green "Create GitHub App" button. The script then does the rest: it takes the new app's Client ID and client secret from GitHub, stores them as settings of the service on Vercel (the secret is never shown and never written to a file), puts the service online again, and fills in `src/data/site.ts`. The last page lists the two things only you can do on GitHub: install the app on the site's repository, and, if you want to stay signed in, turn off the 8-hour limit.

Then commit and push `src/data/site.ts`.

## The same by hand

### 1. Create the GitHub App

On GitHub: your picture (top right), Settings, Developer settings, GitHub Apps, **New GitHub App**.

| Field | Value |
| --- | --- |
| GitHub App name | anything not taken, for example `minhluu2911-site-sign-in` |
| Homepage URL | `https://minhluu2911.github.io` |
| Callback URL | `https://minhluu2911.github.io/travel/` (exactly this, with the last `/`) |
| Expire user authorization tokens | untick, to stay signed in. Ticked, you press "Sign in with GitHub" again every 8 hours |
| Request user authorization (OAuth) during installation | leave unticked |
| Webhook, Active | untick |
| Permissions, Repository permissions, **Contents** | **Read and write** |
| Where can this GitHub App be installed? | Only on this account |

Press **Create GitHub App**. On the page that follows:

1. Copy the **Client ID**.
2. Press **Generate a new client secret** and copy the secret. It is shown once.
3. In the left column, **Install App**, then Install next to your account. Choose **Only select repositories**, pick `minhluu2911.github.io`, and install.

If "Expire user authorization tokens" was not on the form: open the app's settings afterwards, Optional features, "User-to-server token expiration", Opt-out.

### 2. Give the service its settings

On Vercel (in this folder, after `npx vercel login` and a first `npx vercel deploy --prod --yes --project site-sign-in --create-if-missing`):

```
npx vercel env add OWNER --environment production --project site-sign-in                 # value: Minhluu2911
npx vercel env add ALLOWED_ORIGINS --environment production --project site-sign-in       # value: https://minhluu2911.github.io
npx vercel env add GITHUB_CLIENT_ID --environment production --project site-sign-in      # value: the Client ID
npx vercel env add GITHUB_CLIENT_SECRET --environment production --sensitive --project site-sign-in   # value: the client secret
npx vercel deploy --prod --yes --project site-sign-in                                    # online again, with the settings
```

The same code also runs as a Cloudflare Worker, if you prefer Cloudflare: put the Client ID into `wrangler.jsonc`, then `npx wrangler login`, `npx wrangler deploy`, and `npx wrangler secret put GITHUB_CLIENT_SECRET`.

### 3. Tell the site

In `src/data/site.ts`:

```ts
signIn: { clientId: "<the Client ID>", worker: "https://<the service's address>" },
```

Commit and push. When the site has rebuilt, open `https://minhluu2911.github.io/travel/?admin` and press "Sign in with GitHub".

## Good to know

- The Client ID and the service's address are not secrets. Only the client secret is, and it is stored on Vercel, never in a file.
- Someone else pressing "Sign in with GitHub" is turned away, and the access they just approved is revoked at once. The owner is the `OWNER` setting.
- The sign-in can do one thing: read and change the contents of the one repository the app is installed on.
- To end every sign-in on every device: on GitHub, Settings, Applications, Authorized GitHub Apps, Revoke.
- To try the whole flow without GitHub or Vercel: `npm run dev:admin` in the site's folder (see the main README).
