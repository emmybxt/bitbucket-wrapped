import type { Activity, CommitRecord, PullRequestRecord, RepoRecord } from "./types";

/** Small deterministic PRNG so the demo looks the same on every load. */
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const REPOS: RepoRecord[] = [
  { fullName: "acme/payments-api", language: "typescript", isPrivate: false },
  { fullName: "acme/web-checkout", language: "typescript", isPrivate: false },
  { fullName: "acme/ledger", language: "go", isPrivate: false },
  { fullName: "acme/mobile-app", language: "dart", isPrivate: false },
  { fullName: "acme/infra", language: "terraform", isPrivate: false },
  { fullName: "acme/data-jobs", language: "python", isPrivate: false },
];

const SUBJECTS = [
  "fix: handle empty cart on checkout",
  "feat: add webhook retries",
  "refactor ledger reconciliation",
  "fix flaky payment test",
  "chore: bump dependencies",
  "feat: export statements as csv",
  "fix: timezone bug in settlement report",
  "add idempotency keys to transfers",
  "feat: dark mode for checkout",
  "fix typo in error message",
  "perf: cache exchange rates",
  "feat: card tokenization",
];

const PEOPLE = ["Amara Okafor", "Tunde Bello", "Grace Hopper", "Linus Ng", "Zainab Musa", "Kemi Adeyemi"];

export function demoActivity(year: number): Activity {
  const rand = mulberry32(year);
  const pick = <T,>(items: T[]) => items[Math.floor(rand() * items.length)];
  const commits: CommitRecord[] = [];

  for (let day = 0; day < 365; day++) {
    const date = new Date(Date.UTC(year, 0, 1 + day));
    const weekend = date.getUTCDay() === 0 || date.getUTCDay() === 6;
    const month = date.getUTCMonth();
    // A quiet August, a busy launch in October, lighter weekends.
    const intensity = (month === 7 ? 0.3 : month === 9 ? 1.8 : 1) * (weekend ? 0.25 : 1);
    if (rand() > 0.82 * Math.min(intensity, 1.1)) continue;
    const count = Math.max(1, Math.round(rand() * 7 * intensity));
    for (let i = 0; i < count; i++) {
      const hour = rand() < 0.28 ? 22 + Math.floor(rand() * 4) : 9 + Math.floor(rand() * 10);
      const at = new Date(date.getTime() + (hour % 24) * 3_600_000 + Math.floor(rand() * 3_600_000));
      if (hour >= 24) at.setUTCDate(at.getUTCDate() + 1);
      const repo = REPOS[Math.min(REPOS.length - 1, Math.floor(rand() ** 1.8 * REPOS.length))];
      const additions = Math.floor(rand() ** 3 * 400) + 1;
      commits.push({
        hash: `demo-${day}-${i}`,
        date: at.toISOString(),
        subject: pick(SUBJECTS),
        repo: repo.fullName,
        additions,
        deletions: Math.floor(additions * rand() * 0.8),
      });
    }
  }

  const pullRequests: PullRequestRecord[] = [];
  for (let id = 1; id <= 190; id++) {
    const created = new Date(Date.UTC(year, 0, 1) + rand() * 360 * 86_400_000);
    const authoredByMe = rand() < 0.62;
    const roll = rand();
    const state = roll < 0.86 ? "MERGED" : roll < 0.94 ? "DECLINED" : "OPEN";
    pullRequests.push({
      repo: pick(REPOS).fullName,
      id,
      title: authoredByMe ? pick(SUBJECTS).replace(/^\w+: /, "") : "Teammate change",
      state,
      createdOn: created.toISOString(),
      updatedOn: new Date(created.getTime() + rand() ** 2 * 72 * 3_600_000).toISOString(),
      commentCount: Math.floor(rand() ** 4 * 60),
      authoredByMe,
      approvedByMe: !authoredByMe && rand() < 0.85,
      collaborators: authoredByMe ? [{ name: PEOPLE[Math.floor(rand() ** 1.6 * PEOPLE.length)] }] : [],
      author: { name: authoredByMe ? "Demo Developer" : PEOPLE[Math.floor(rand() ** 1.6 * PEOPLE.length)] },
    });
  }

  return {
    year,
    me: { name: "Demo Developer", nickname: "demo", emails: [] },
    repos: REPOS,
    commits,
    pullRequests,
    hasPullRequests: true,
    sources: ["demo"],
    notes: [],
  };
}
