import type {
  CommitRecord,
  Identity,
  Person,
  PullRequestRecord,
  PullRequestState,
  RepoRecord,
} from "../types";
import { BitbucketError, mapLimit, type BitbucketClient } from "./client";

export type Progress = (message: string) => void;

const MAX_REPOS = 120;
const MAX_COMMIT_PAGES = 40; // 100 commits each
const MAX_PR_PAGES = 20; // 50 PRs each

type ApiUser = {
  uuid?: string;
  account_id?: string;
  display_name?: string;
  nickname?: string;
  links?: { avatar?: { href?: string } };
};

type ApiRepo = {
  full_name: string;
  language?: string;
  is_private: boolean;
  updated_on: string;
};

type ApiCommit = {
  hash: string;
  date: string;
  message: string;
  author: { raw?: string; user?: ApiUser };
  parents: { hash: string }[];
};

type ApiPullRequest = {
  id: number;
  title: string;
  state: PullRequestState;
  created_on: string;
  updated_on: string;
  comment_count?: number;
  author?: ApiUser;
  participants?: { user?: ApiUser; approved?: boolean; role?: string }[];
};

const isForbidden = (e: unknown) =>
  e instanceof BitbucketError && (e.status === 403 || e.status === 401);

function person(user?: ApiUser): Person {
  return { name: user?.display_name ?? "Someone", avatar: user?.links?.avatar?.href };
}

/** Returns the authenticated user, or null when the token can't read the account. */
export async function fetchIdentity(client: BitbucketClient): Promise<Identity | null> {
  try {
    const user = await client.get<ApiUser>("/user");
    const emails: string[] = [];
    try {
      for await (const page of client.pages<{ email: string }>("/user/emails")) {
        emails.push(...page.map((e) => e.email.toLowerCase()));
      }
    } catch {
      // The email scope is optional; we fall back to git config emails.
    }
    return {
      name: user.display_name ?? user.nickname ?? "You",
      nickname: user.nickname,
      avatar: user.links?.avatar?.href,
      uuid: user.uuid,
      accountId: user.account_id,
      emails,
    };
  } catch (e) {
    if (e instanceof BitbucketError && e.status === 403) return null;
    throw e;
  }
}

async function listWorkspaces(client: BitbucketClient): Promise<string[]> {
  // `/user/workspaces` replaces the deprecated `/user/permissions/workspaces`.
  for (const path of ["/user/workspaces", "/user/permissions/workspaces"]) {
    try {
      const slugs: string[] = [];
      for await (const page of client.pages<{ workspace?: { slug: string } }>(path, {
        pagelen: "100",
      })) {
        slugs.push(...page.flatMap((m) => (m.workspace?.slug ? [m.workspace.slug] : [])));
      }
      return slugs;
    } catch (e) {
      if (!(e instanceof BitbucketError) || e.status >= 500) throw e;
    }
  }
  return [];
}

async function listRepos(client: BitbucketClient, workspace: string, year: number) {
  const repos: ApiRepo[] = [];
  for await (const page of client.pages<ApiRepo>(`/repositories/${workspace}`, {
    role: "member",
    q: `updated_on >= ${year}-01-01T00:00:00+00:00`,
    sort: "-updated_on",
    pagelen: "100",
    fields: "next,values.full_name,values.language,values.is_private,values.updated_on",
  })) {
    repos.push(...page);
  }
  return repos;
}

function isMine(author: ApiCommit["author"], me: Identity): boolean {
  const user = author.user;
  if (user?.uuid && me.uuid && user.uuid === me.uuid) return true;
  if (user?.account_id && me.accountId && user.account_id === me.accountId) return true;
  const email = author.raw?.match(/<([^>]+)>/)?.[1]?.toLowerCase();
  return !!email && me.emails.includes(email);
}

async function repoCommits(
  client: BitbucketClient,
  repo: string,
  year: number,
  me: Identity,
): Promise<CommitRecord[]> {
  const start = Date.UTC(year, 0, 1) - 86_400_000; // 1-day margin for timezones
  const end = Date.UTC(year + 1, 0, 1) + 86_400_000;
  const commits: CommitRecord[] = [];
  for await (const page of client.pages<ApiCommit>(
    `/repositories/${repo}/commits`,
    {
      pagelen: "100",
      fields:
        "next,values.hash,values.date,values.message,values.author.raw,values.author.user.uuid,values.author.user.account_id,values.parents.hash",
    },
    MAX_COMMIT_PAGES,
  )) {
    let anyInRange = false;
    for (const c of page) {
      const t = new Date(c.date).getTime();
      if (t >= start) anyInRange = true;
      if (t < start || t >= end || c.parents.length > 1 || !isMine(c.author, me)) continue;
      commits.push({
        hash: c.hash,
        date: c.date,
        subject: c.message.split("\n")[0].trim(),
        repo,
      });
    }
    // Commits come back roughly newest-first; once a whole page predates the
    // year there is nothing left to find.
    if (!anyInRange) break;
  }
  return commits;
}

async function repoPullRequests(
  client: BitbucketClient,
  repo: string,
  year: number,
  me: Identity,
): Promise<PullRequestRecord[]> {
  const prs: PullRequestRecord[] = [];
  const sameUser = (u?: ApiUser) =>
    !!u && ((!!me.uuid && u.uuid === me.uuid) || (!!me.accountId && u.account_id === me.accountId));

  for await (const page of client.pages<ApiPullRequest>(
    `/repositories/${repo}/pullrequests`,
    {
      state: ["OPEN", "MERGED", "DECLINED", "SUPERSEDED"],
      q: `created_on >= ${year - 1}-12-31T00:00:00+00:00`,
      sort: "-created_on",
      pagelen: "50",
      fields: "+values.participants",
    },
    MAX_PR_PAGES,
  )) {
    for (const pr of page) {
      const participants = pr.participants ?? [];
      const authoredByMe = sameUser(pr.author);
      const myParticipation = participants.find((p) => sameUser(p.user));
      if (!authoredByMe && !myParticipation) continue;
      prs.push({
        repo,
        id: pr.id,
        title: pr.title,
        state: pr.state,
        createdOn: pr.created_on,
        updatedOn: pr.updated_on,
        commentCount: pr.comment_count ?? 0,
        authoredByMe,
        approvedByMe: !authoredByMe && !!myParticipation?.approved,
        collaborators: participants
          .filter((p) => !sameUser(p.user) && (p.approved || p.role === "REVIEWER"))
          .map((p) => person(p.user)),
        author: person(pr.author),
      });
    }
  }
  return prs;
}

export type ApiCollection = {
  repos: RepoRecord[];
  commits: CommitRecord[];
  pullRequests: PullRequestRecord[];
  hasPullRequests: boolean;
  notes: string[];
  requests: number;
};

export async function collectFromApi(
  client: BitbucketClient,
  me: Identity,
  year: number,
  progress: Progress,
  options: {
    /** Extra workspaces to scan (e.g. from local clone remotes). */
    workspaceHints?: string[];
    /** Repos whose commits come from another source (local clones). */
    skipCommitsFor?: Set<string>;
  } = {},
): Promise<ApiCollection> {
  const notes: string[] = [];

  progress("Finding your workspaces");
  const workspaces = [...new Set([...(await listWorkspaces(client)), ...(options.workspaceHints ?? [])])];
  if (workspaces.length === 0) notes.push("No Bitbucket workspaces were visible to this login.");

  const apiRepos: ApiRepo[] = [];
  for (const ws of workspaces) {
    progress(`Listing repositories in ${ws}`);
    try {
      apiRepos.push(...(await listRepos(client, ws, year)));
    } catch (e) {
      if (!isForbidden(e)) throw e;
      notes.push(`Skipped workspace ${ws}: no permission to list its repositories.`);
    }
  }
  apiRepos.sort((a, b) => b.updated_on.localeCompare(a.updated_on));
  if (apiRepos.length > MAX_REPOS) {
    notes.push(`Only the ${MAX_REPOS} most recently updated repositories were scanned.`);
  }
  const repos = apiRepos.slice(0, MAX_REPOS);
  progress(`Found ${repos.length} repositories updated in ${year}`);

  const canReadPrs = !!(me.uuid || me.accountId);
  let prsForbidden = !canReadPrs;
  if (!canReadPrs) notes.push("Pull request stats need a login that can read your Bitbucket account.");

  const commits: CommitRecord[] = [];
  const pullRequests: PullRequestRecord[] = [];
  let done = 0;

  await mapLimit(repos, 6, async (repo) => {
    const name = repo.full_name.toLowerCase();
    if (!options.skipCommitsFor?.has(name)) {
      try {
        commits.push(...(await repoCommits(client, name, year, me)));
      } catch (e) {
        if (!isForbidden(e) && !(e instanceof BitbucketError && e.status === 404)) throw e;
      }
    }
    if (!prsForbidden) {
      try {
        pullRequests.push(...(await repoPullRequests(client, name, year, me)));
      } catch (e) {
        if (!isForbidden(e)) throw e;
        if (!prsForbidden) {
          prsForbidden = true;
          notes.push(
            "Pull request stats were skipped: this login lacks the pull request read permission (read:pullrequest:bitbucket).",
          );
        }
      }
    }
    done += 1;
    progress(`Reading ${name} (${done}/${repos.length})`);
  });

  return {
    repos: repos.map((r) => ({
      fullName: r.full_name.toLowerCase(),
      language: r.language || undefined,
      isPrivate: r.is_private,
    })),
    commits,
    pullRequests,
    hasPullRequests: !prsForbidden,
    notes,
    requests: client.requestCount(),
  };
}
