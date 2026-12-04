# Bitbucket Wrapped

Your year on Bitbucket, replayed as a tap-through story (commits, streaks, rhythm, repos, languages, pull requests, reviews, your crew and a developer persona), ending in a card you can download or share.

Unofficial and not affiliated with Atlassian.

## Three ways to run it

### 1. Local mode: use the Bitbucket login already on your machine

```bash
npm install
npm run local      # http://127.0.0.1:3000 → "Unwrap from this machine"
```

Local mode combines two sources:

- **Your local clones.** It finds git repos with a `bitbucket.org` remote under the parent folder of this project and the usual code folders (`~/code`, `~/Projects`, …), and reads your commits with `git log`. This gives exact history, including lines added and removed.
- **The Bitbucket API**, using the credential git already uses for `bitbucket.org` (for example macOS Keychain via `git credential fill`). It's used for pull requests, reviews, repos you haven't cloned, and recent pushes your clones haven't fetched.

The credential is read when needed, kept in memory, and never logged, cached or sent to the browser. Local mode is only served on `127.0.0.1` and rejects requests for any other host name.

The first scan takes a minute or two. The result is cached in `.wrapped-cache/` (gitignored). Choose **Re-scan Bitbucket** on the last slide to refresh it.

**What your token needs.** Commits from your clones need no token at all. For the API side, an [Atlassian API token](https://id.atlassian.com/manage-profile/security/api-tokens) needs these scopes:

| Scope | Used for |
| --- | --- |
| `read:user:bitbucket` | knowing which commits and PRs are yours |
| `read:workspace:bitbucket` | listing your workspaces |
| `read:repository:bitbucket` | repos and commits |
| `read:pullrequest:bitbucket` | PR and review stats |

If a scope is missing, that section is skipped and the "About this data" note on the last slide says why.

**Optional overrides** in `.env.local`:

```bash
LOCAL_SCAN_DIRS=~/code:~/work  # where to look for clones
AUTHOR_EMAILS=me@old-job.com,me@personal.dev           # extra commit emails that are you
BITBUCKET_EMAIL=me@company.com                         # API login, if not your git user.email
BITBUCKET_USERNAME=myuser                              # if not in your https remotes
BITBUCKET_API_TOKEN=...                                # use this instead of the git credential helper
```

### 2. Hosted mode: "Sign in with Bitbucket"

1. In Bitbucket, go to **Workspace settings → OAuth consumers → Add consumer**.
   - Callback URL: `https://your-domain/api/auth/callback` (use `http://localhost:3000/api/auth/callback` for development).
   - Permissions: Account **Read**, Workspace membership **Read**, Repositories **Read**, Pull requests **Read**.
2. Create `.env.local`:

   ```bash
   BITBUCKET_CLIENT_ID=...
   BITBUCKET_CLIENT_SECRET=...
   SESSION_SECRET=$(openssl rand -hex 32)   # required in production
   SITE_URL=https://your-domain             # absolute URLs for share previews
   ```

3. Run `npm run dev`, or deploy it anywhere that runs Next.js.

The access token lives in an encrypted, httpOnly cookie for its 2-hour lifetime. Nothing is stored server-side.

### 3. Demo

Open `/wrapped?source=demo` to play a generated year without signing in.

## Sharing

Share links (`/w/<id>`) carry the stats themselves, compressed and HMAC-signed with `SESSION_SECRET`, so no database is needed and a link can't be forged. **Hide private repo names** is on by default and removes private repo names, commit messages and PR titles. The card image at `/api/card/<id>` is also the link's Open Graph preview.

In local mode the share buttons are hidden, because links would point at `127.0.0.1`. Use **Download card** instead.

## How the numbers are computed

- Commits are your non-merge commits, matched by Bitbucket account or commit email, and bucketed in your browser's timezone. The same commit found in several clones, or rewritten by a rebase (same author date and subject), is counted once.
- Line counts come from local clones only, and ignore lock files, `dist/` and `build/` output, minified files and `vendor/`.
- "Time to merge" uses the PR's last update as the merge time, because Bitbucket's PR list doesn't expose a merge timestamp.
- Languages come from the repo's Bitbucket language setting. For clone-only repos, they're inferred from the file extensions you changed.

## Development

```bash
npm test         # stats engine unit tests (vitest)
npm run lint
npm run build
```

Code map:

- `lib/stats.ts`: pure activity → stats, persona rules
- `lib/bitbucket/`: API client (pagination, retries) and collector
- `lib/local/git.ts`: credential helper, clone discovery, `git log --numstat`
- `lib/collect.ts`: orchestrates the local, OAuth and demo sources
- `components/Story.tsx`, `components/slides.tsx`: the story player and slides
- `lib/card.tsx`: the share card (Satori via `next/og`)
