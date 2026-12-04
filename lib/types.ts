/**
 * Source-agnostic activity model. Every collector (Bitbucket API, local git
 * clones, demo data) produces an `Activity`; `computeStats` turns it into the
 * `WrappedStats` the story renders.
 */

export type Person = {
  name: string;
  avatar?: string;
};

export type Identity = Person & {
  nickname?: string;
  uuid?: string;
  accountId?: string;
  emails: string[];
};

export type RepoRecord = {
  /** "workspace/slug" */
  fullName: string;
  language?: string;
  isPrivate: boolean;
};

export type CommitRecord = {
  hash: string;
  /** Author date, ISO 8601 with offset. */
  date: string;
  /** First line of the commit message. */
  subject: string;
  /** "workspace/slug" */
  repo: string;
  /** Present only when the source has diff stats (local git). */
  additions?: number;
  deletions?: number;
};

export type PullRequestState = "OPEN" | "MERGED" | "DECLINED" | "SUPERSEDED";

export type PullRequestRecord = {
  repo: string;
  id: number;
  title: string;
  state: PullRequestState;
  createdOn: string;
  /** For merged PRs, used as an approximation of merge time. */
  updatedOn: string;
  commentCount: number;
  authoredByMe: boolean;
  /** True when I approved someone else's PR. */
  approvedByMe: boolean;
  /** Other people who approved or commented, for "your crew". */
  collaborators: Person[];
  author: Person;
};

export type Activity = {
  year: number;
  me: Identity;
  repos: RepoRecord[];
  commits: CommitRecord[];
  pullRequests: PullRequestRecord[];
  /** Which sources contributed, e.g. ["bitbucket-api", "local-git"]. */
  sources: string[];
  /** Human-readable caveats, e.g. "PR stats skipped: token lacks read:pullrequest". */
  notes: string[];
  /** Whether PR data was available at all (false means "unknown", not zero). */
  hasPullRequests: boolean;
};

export type Ranked = { name: string; count: number; isPrivate?: boolean };

export type Persona = { key: string; title: string; blurb: string };

export type WrappedStats = {
  year: number;
  user: { name: string; nickname?: string; avatar?: string };
  commits: number;
  activeDays: number;
  /** Count of commits per day of the year, index 0 = Jan 1. */
  calendar: number[];
  longestStreak: { days: number; start?: string; end?: string };
  busiestDay?: { date: string; commits: number };
  weekdayHistogram: number[]; // 0 = Monday
  hourHistogram: number[]; // 0..23, in the viewer's timezone
  monthly: number[]; // 12
  busiestWeekday: number; // 0 = Monday
  busiestHour: number;
  nightOwlPct: number; // commits 22:00-04:59
  weekendPct: number;
  /** `commits` is how many commits had line stats (local clones only). */
  lines?: { added: number; removed: number; commits: number };
  repoCount: number;
  topRepos: Ranked[];
  languages: Ranked[];
  firstCommit?: { date: string; subject: string; repo: string; isPrivate?: boolean };
  topWords: Ranked[];
  pullRequests?: {
    opened: number;
    merged: number;
    declined: number;
    open: number;
    medianHoursToMerge?: number;
    mostDiscussed?: { title: string; comments: number; repo: string; isPrivate?: boolean };
  };
  reviews?: { approved: number; participated: number };
  crew: (Ranked & { avatar?: string })[];
  persona: Persona;
  sources: string[];
  notes: string[];
};
