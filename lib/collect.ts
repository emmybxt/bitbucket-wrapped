import "server-only";
import { basic, BitbucketError, createClient, mapLimit, type BitbucketClient } from "./bitbucket/client";
import { collectFromApi, fetchIdentity, type Progress } from "./bitbucket/collect";
import { demoActivity } from "./demo";
import {
  defaultScanRoots,
  fetchClone,
  findBitbucketClones,
  gitConfig,
  readGitCredential,
  scanClone,
  type LocalClone,
} from "./local/git";
import type { Activity, CommitRecord, Identity, RepoRecord } from "./types";

export type Source =
  | { kind: "oauth"; authorization: string }
  | { kind: "local"; fetch: boolean }
  | { kind: "demo" };

export class CollectError extends Error {}

export async function collectActivity(
  source: Source,
  year: number,
  progress: Progress,
): Promise<Activity> {
  switch (source.kind) {
    case "demo":
      progress("Unwrapping a demo year");
      return demoActivity(year);
    case "oauth":
      return collectOAuth(createClient(source.authorization), year, progress);
    case "local":
      return collectLocal(year, source.fetch, progress);
  }
}

async function collectOAuth(client: BitbucketClient, year: number, progress: Progress): Promise<Activity> {
  progress("Saying hello to Bitbucket");
  const me = await fetchIdentity(client);
  if (!me) throw new CollectError("This Bitbucket login can't read your account details.");
  const api = await collectFromApi(client, me, year, progress);
  return {
    year,
    me,
    repos: api.repos,
    commits: api.commits,
    pullRequests: api.pullRequests,
    hasPullRequests: api.hasPullRequests,
    sources: ["bitbucket-api"],
    notes: api.notes,
  };
}

/**
 * Finds a working API login from the credential git already uses for
 * bitbucket.org. Atlassian API tokens authenticate the REST API with your
 * account email, while git uses your Bitbucket username, so try both.
 */
async function localApiLogin(
  clones: LocalClone[],
  email: string | undefined,
): Promise<{ client: BitbucketClient; identity: Identity | null } | { error: string }> {
  const username = process.env.BITBUCKET_USERNAME ?? clones.find((c) => c.remoteUser)?.remoteUser;
  const secret = process.env.BITBUCKET_API_TOKEN ?? (await readGitCredential(username))?.password;
  if (!secret) return { error: "No bitbucket.org credential found in your git credential helper." };

  const logins = [process.env.BITBUCKET_EMAIL ?? email, username].filter((u): u is string => !!u);
  for (const login of [...new Set(logins)]) {
    const client = createClient(basic(login, secret));
    try {
      return { client, identity: await fetchIdentity(client) };
    } catch (e) {
      if (!(e instanceof BitbucketError && e.status === 401)) throw e;
    }
  }
  return { error: "Bitbucket rejected the credential stored in your git credential helper." };
}

async function collectLocal(year: number, refresh: boolean, progress: Progress): Promise<Activity> {
  const notes: string[] = [];
  const sources: string[] = [];

  progress("Looking for Bitbucket clones on this machine");
  const clones = await findBitbucketClones(defaultScanRoots());
  progress(`Found ${clones.length} local Bitbucket clones`);

  if (refresh && clones.length) {
    let fetched = 0;
    await mapLimit(clones, 4, async (clone) => {
      await fetchClone(clone);
      progress(`git fetch ${clone.repo} (${++fetched}/${clones.length})`);
    });
  }

  const gitEmail = (await gitConfig("user.email"))?.toLowerCase();
  const gitName = await gitConfig("user.name");

  progress("Signing in with your git credential for bitbucket.org");
  const login = await localApiLogin(clones, gitEmail);
  const apiIdentity = "client" in login ? login.identity : null;
  if ("error" in login) notes.push(`${login.error} Showing local git history only.`);
  else if (!apiIdentity) notes.push("Your token can't read your Bitbucket profile (read:user:bitbucket), so the API couldn't tell which commits and PRs are yours.");

  const extraEmails = (process.env.AUTHOR_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase());
  const emails = new Set([...(apiIdentity?.emails ?? []), gitEmail, ...extraEmails].filter((e): e is string => !!e));
  const me: Identity = {
    name: apiIdentity?.name ?? gitName ?? "You",
    nickname: apiIdentity?.nickname,
    avatar: apiIdentity?.avatar,
    uuid: apiIdentity?.uuid,
    accountId: apiIdentity?.accountId,
    emails: [...emails],
  };

  // Local clones: exact history with line counts.
  const commits: CommitRecord[] = [];
  const languageLines = new Map<string, Map<string, number>>();
  let scanned = 0;
  await mapLimit(clones, 4, async (clone) => {
    try {
      const scan = await scanClone(clone, year, emails);
      commits.push(...scan.commits);
      for (const [repo, langs] of scan.languageLines) {
        const merged = languageLines.get(repo) ?? new Map();
        for (const [lang, n] of langs) merged.set(lang, (merged.get(lang) ?? 0) + n);
        languageLines.set(repo, merged);
      }
    } catch {
      notes.push(`Couldn't read git history in ${clone.dir}.`);
    }
    progress(`Reading local history: ${clone.repo} (${++scanned}/${clones.length})`);
  });
  if (clones.length) sources.push("local-git");

  // Bitbucket API: PRs, reviews, and repos you haven't cloned.
  const cloned = new Set(clones.map((c) => c.repo));
  // A clone fetched today is authoritative; for older clones, also ask the API
  // so pushes made from other machines still count (duplicates are merged).
  const freshCutoff = Date.now() - 86_400_000;
  const fresh = new Set(
    clones.filter((c) => refresh || (c.lastFetched?.getTime() ?? 0) > freshCutoff).map((c) => c.repo),
  );
  let repos: RepoRecord[] = [];
  let pullRequests: Activity["pullRequests"] = [];
  let hasPullRequests = false;
  if ("client" in login && apiIdentity) {
    try {
      const api = await collectFromApi(login.client, me, year, progress, {
        workspaceHints: [...new Set(clones.map((c) => c.repo.split("/")[0]))],
        skipCommitsFor: fresh,
      });
      repos = api.repos;
      commits.push(...api.commits);
      pullRequests = api.pullRequests;
      hasPullRequests = api.hasPullRequests;
      notes.push(...api.notes);
      sources.push("bitbucket-api");
    } catch (e) {
      notes.push(`The Bitbucket API failed (${e instanceof Error ? e.message : e}); showing local git history only.`);
    }
  }

  // Fill in repos we only know from clones, and languages the API didn't set.
  const byName = new Map(repos.map((r) => [r.fullName, r]));
  for (const repo of cloned) {
    if (!byName.has(repo)) byName.set(repo, { fullName: repo, isPrivate: true });
  }
  for (const [repo, record] of byName) {
    if (record.language) continue;
    const langs = languageLines.get(repo);
    if (langs?.size) record.language = [...langs.entries()].sort((a, b) => b[1] - a[1])[0][0];
  }

  if (commits.length === 0 && !hasPullRequests) {
    throw new CollectError(
      `No ${year} activity found for ${[...emails].join(", ") || "your git email"}. Set AUTHOR_EMAILS or LOCAL_SCAN_DIRS in .env.local if your commits use another email or live elsewhere.`,
    );
  }

  return { year, me, repos: [...byName.values()], commits, pullRequests, hasPullRequests, sources, notes };
}
