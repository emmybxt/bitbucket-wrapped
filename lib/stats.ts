import type {
  Activity,
  CommitRecord,
  Persona,
  PullRequestRecord,
  Ranked,
  WrappedStats,
} from "./types";

const STOPWORDS = new Set(
  "the a an and or to of in on for with from into at by is are was be it this that as up not no use via when then than so".split(
    " ",
  ),
);

const LANGUAGE_NAMES: Record<string, string> = {
  javascript: "JavaScript", typescript: "TypeScript", nodejs: "Node.js", "c#": "C#",
  "c++": "C++", php: "PHP", html: "HTML", css: "CSS", sql: "SQL", objectivec: "Objective-C",
};

/** Bitbucket stores repo languages lowercase ("typescript"); local inference uses display names. */
export function prettyLanguage(language: string): string {
  const key = language.toLowerCase();
  return LANGUAGE_NAMES[key] ?? key.charAt(0).toUpperCase() + key.slice(1);
}

type LocalTime = { dateKey: string; year: number; weekday: number; hour: number };

/** Converts an ISO timestamp into calendar parts in the viewer's timezone. */
function makeLocalizer(timeZone: string) {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
    weekday: "short",
  });
  const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  return (iso: string): LocalTime => {
    const parts = Object.fromEntries(
      fmt.formatToParts(new Date(iso)).map((p) => [p.type, p.value]),
    );
    return {
      dateKey: `${parts.year}-${parts.month}-${parts.day}`,
      year: Number(parts.year),
      weekday: weekdays.indexOf(parts.weekday),
      hour: Number(parts.hour),
    };
  };
}

function dayOfYear(dateKey: string): number {
  const [y, m, d] = dateKey.split("-").map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 1)) / 86_400_000);
}

function dateKeyFromDayOfYear(year: number, index: number): string {
  return new Date(Date.UTC(year, 0, 1 + index)).toISOString().slice(0, 10);
}

function daysInYear(year: number): number {
  return dayOfYear(`${year}-12-31`) + 1;
}

function argmax(values: number[]): number {
  return values.reduce((best, v, i) => (v > values[best] ? i : best), 0);
}

function rank(counts: Map<string, number>, limit: number): Ranked[] {
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([name, count]) => ({ name, count }));
}

function increment(map: Map<string, number>, key: string, by = 1) {
  map.set(key, (map.get(key) ?? 0) + by);
}

/**
 * The same commit can arrive from several sources (API + local clone, or two
 * clones of one repo), and rebases rewrite hashes while keeping the author
 * date and subject. Dedupe on both.
 */
export function dedupeCommits(commits: CommitRecord[]): CommitRecord[] {
  const byHash = new Map<string, CommitRecord>();
  for (const c of commits) {
    const existing = byHash.get(c.hash);
    // Prefer the record that carries line stats.
    if (!existing || (existing.additions === undefined && c.additions !== undefined)) {
      byHash.set(c.hash, c);
    }
  }
  const byContent = new Map<string, CommitRecord>();
  for (const c of byHash.values()) {
    const key = `${new Date(c.date).getTime()}|${c.subject}`;
    const existing = byContent.get(key);
    if (!existing || (existing.additions === undefined && c.additions !== undefined)) {
      byContent.set(key, c);
    }
  }
  return [...byContent.values()];
}

function longestStreak(calendar: number[], year: number): WrappedStats["longestStreak"] {
  let best = { days: 0, startIndex: 0 };
  let run = 0;
  calendar.forEach((count, i) => {
    run = count > 0 ? run + 1 : 0;
    if (run > best.days) best = { days: run, startIndex: i - run + 1 };
  });
  if (best.days === 0) return { days: 0 };
  return {
    days: best.days,
    start: dateKeyFromDayOfYear(year, best.startIndex),
    end: dateKeyFromDayOfYear(year, best.startIndex + best.days - 1),
  };
}

function topWords(commits: CommitRecord[]): Ranked[] {
  const counts = new Map<string, number>();
  for (const c of commits) {
    const words = c.subject
      .toLowerCase()
      .replace(/[A-Z]+-\d+/gi, " ") // Jira keys
      .split(/[^a-z]+/)
      .filter((w) => w.length >= 3 && !STOPWORDS.has(w));
    for (const w of new Set(words)) increment(counts, w);
  }
  return rank(counts, 5);
}

function median(values: number[]): number | undefined {
  if (values.length === 0) return undefined;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function pullRequestStats(prs: PullRequestRecord[]): NonNullable<WrappedStats["pullRequests"]> {
  const mine = prs.filter((p) => p.authoredByMe);
  const merged = mine.filter((p) => p.state === "MERGED");
  const hoursToMerge = merged.map(
    (p) => (new Date(p.updatedOn).getTime() - new Date(p.createdOn).getTime()) / 3_600_000,
  );
  const mostDiscussed = [...mine].sort((a, b) => b.commentCount - a.commentCount)[0];
  return {
    opened: mine.length,
    merged: merged.length,
    declined: mine.filter((p) => p.state === "DECLINED").length,
    open: mine.filter((p) => p.state === "OPEN").length,
    medianHoursToMerge: median(hoursToMerge),
    mostDiscussed:
      mostDiscussed && mostDiscussed.commentCount > 0
        ? {
            title: mostDiscussed.title,
            comments: mostDiscussed.commentCount,
            repo: mostDiscussed.repo,
          }
        : undefined,
  };
}

function crew(prs: PullRequestRecord[], myName: string) {
  const counts = new Map<string, { count: number; avatar?: string }>();
  const bump = (name: string, avatar?: string) => {
    if (!name || name === myName) return;
    const entry = counts.get(name) ?? { count: 0, avatar };
    entry.count += 1;
    entry.avatar ??= avatar;
    counts.set(name, entry);
  };
  for (const pr of prs) {
    if (pr.authoredByMe) pr.collaborators.forEach((c) => bump(c.name, c.avatar));
    else if (pr.approvedByMe) bump(pr.author.name, pr.author.avatar);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1].count - a[1].count)
    .slice(0, 5)
    .map(([name, v]) => ({ name, count: v.count, avatar: v.avatar }));
}

export function pickPersona(s: {
  commits: number;
  nightOwlPct: number;
  weekendPct: number;
  longestStreak: number;
  busiestHour: number;
  prsMerged: number;
  approvals: number;
  prsOpened: number;
}): Persona {
  if (s.commits === 0 && s.approvals > 0)
    return { key: "reviewer", title: "The Gatekeeper", blurb: "You didn't write the code. You decided whether it shipped." };
  if (s.approvals >= 20 && s.approvals > s.prsOpened * 1.5)
    return { key: "reviewer", title: "The Gatekeeper", blurb: "You reviewed more than you wrote. Nothing reached main without you." };
  if (s.nightOwlPct >= 0.25)
    return { key: "owl", title: "Night Owl", blurb: "Your best code happened after dark. The servers kept you company." };
  if (s.weekendPct >= 0.25)
    return { key: "weekend", title: "Weekend Warrior", blurb: "Saturdays were for shipping. Your repos never took a day off." };
  if (s.longestStreak >= 21)
    return { key: "marathon", title: "The Marathoner", blurb: "Day after day after day. Consistency was your superpower." };
  if (s.prsMerged >= 50)
    return { key: "merge", title: "Merge Machine", blurb: "Open, review, merge, repeat. You kept main moving." };
  if (s.busiestHour >= 5 && s.busiestHour <= 9)
    return { key: "lark", title: "Early Bird", blurb: "Commits before coffee. You shipped while everyone else was in standup." };
  return { key: "steady", title: "Steady Shipper", blurb: "Reliable, regular and always moving forward. The team's metronome." };
}

export function computeStats(activity: Activity, timeZone: string): WrappedStats {
  const { year } = activity;
  const localize = makeLocalizer(timeZone);
  const repoByName = new Map(activity.repos.map((r) => [r.fullName, r]));

  const commits = dedupeCommits(activity.commits)
    .map((c) => ({ ...c, local: localize(c.date) }))
    .filter((c) => c.local.year === year)
    .sort((a, b) => a.date.localeCompare(b.date));

  const calendar = new Array(daysInYear(year)).fill(0);
  const weekdayHistogram = new Array(7).fill(0);
  const hourHistogram = new Array(24).fill(0);
  const monthly = new Array(12).fill(0);
  const repoCounts = new Map<string, number>();
  const languageCounts = new Map<string, number>();
  let added = 0;
  let removed = 0;
  let commitsWithLines = 0;

  for (const c of commits) {
    calendar[dayOfYear(c.local.dateKey)] += 1;
    weekdayHistogram[c.local.weekday] += 1;
    hourHistogram[c.local.hour] += 1;
    monthly[Number(c.local.dateKey.slice(5, 7)) - 1] += 1;
    increment(repoCounts, c.repo);
    const language = repoByName.get(c.repo)?.language;
    if (language) increment(languageCounts, prettyLanguage(language));
    if (c.additions !== undefined) {
      commitsWithLines += 1;
      added += c.additions;
      removed += c.deletions ?? 0;
    }
  }

  const total = commits.length;
  const busiestIndex = argmax(calendar);
  const nightCommits = hourHistogram.reduce((sum, n, h) => (h >= 22 || h < 5 ? sum + n : sum), 0);
  const weekendCommits = weekdayHistogram[5] + weekdayHistogram[6];

  const prsThisYear = activity.pullRequests.filter(
    (p) => localize(p.createdOn).year === year,
  );
  const prStats = activity.hasPullRequests ? pullRequestStats(prsThisYear) : undefined;
  if (prStats?.mostDiscussed) {
    prStats.mostDiscussed.isPrivate = repoByName.get(prStats.mostDiscussed.repo)?.isPrivate ?? true;
  }
  const reviews = activity.hasPullRequests
    ? {
        approved: prsThisYear.filter((p) => p.approvedByMe).length,
        participated: prsThisYear.filter((p) => !p.authoredByMe).length,
      }
    : undefined;

  const streak = longestStreak(calendar, year);
  const busiestHour = argmax(hourHistogram);
  const nightOwlPct = total ? nightCommits / total : 0;
  const weekendPct = total ? weekendCommits / total : 0;

  const activeRepos = new Set([...repoCounts.keys(), ...prsThisYear.map((p) => p.repo)]);
  const first = commits[0];

  return {
    year,
    user: {
      name: activity.me.name,
      nickname: activity.me.nickname,
      avatar: activity.me.avatar,
    },
    commits: total,
    activeDays: calendar.filter((n) => n > 0).length,
    calendar,
    longestStreak: streak,
    busiestDay: total
      ? { date: dateKeyFromDayOfYear(year, busiestIndex), commits: calendar[busiestIndex] }
      : undefined,
    weekdayHistogram,
    hourHistogram,
    monthly,
    busiestWeekday: argmax(weekdayHistogram),
    busiestHour,
    nightOwlPct,
    weekendPct,
    lines: commitsWithLines ? { added, removed, commits: commitsWithLines } : undefined,
    repoCount: activeRepos.size,
    topRepos: rank(repoCounts, 5).map((r) => ({
      ...r,
      isPrivate: repoByName.get(r.name)?.isPrivate ?? true,
    })),
    languages: rank(languageCounts, 5),
    firstCommit: first
      ? {
          date: first.local.dateKey,
          subject: first.subject,
          repo: first.repo,
          isPrivate: repoByName.get(first.repo)?.isPrivate ?? true,
        }
      : undefined,
    topWords: topWords(commits),
    pullRequests: prStats,
    reviews,
    crew: activity.hasPullRequests ? crew(prsThisYear, activity.me.name) : [],
    persona: pickPersona({
      commits: total,
      nightOwlPct,
      weekendPct,
      longestStreak: streak.days,
      busiestHour,
      prsMerged: prStats?.merged ?? 0,
      approvals: reviews?.approved ?? 0,
      prsOpened: prStats?.opened ?? 0,
    }),
    sources: activity.sources,
    notes: activity.notes,
  };
}
