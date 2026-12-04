import { describe, expect, it } from "vitest";
import { computeStats, dedupeCommits } from "./stats";
import type { Activity, CommitRecord, PullRequestRecord } from "./types";

const me = { name: "Ada", emails: ["ada@example.com"] };

function commit(date: string, overrides: Partial<CommitRecord> = {}): CommitRecord {
  return { hash: date, date, subject: "fix: thing", repo: "ws/api", ...overrides };
}

function activity(overrides: Partial<Activity> = {}): Activity {
  return {
    year: 2026,
    me,
    repos: [{ fullName: "ws/api", language: "typescript", isPrivate: true }],
    commits: [],
    pullRequests: [],
    sources: ["test"],
    notes: [],
    hasPullRequests: false,
    ...overrides,
  };
}

describe("computeStats", () => {
  it("buckets commits by the viewer's timezone, including the year boundary", () => {
    // 2025-12-31 23:30 UTC is 2026-01-01 00:30 in Lagos (UTC+1).
    const stats = computeStats(
      activity({ commits: [commit("2025-12-31T23:30:00+00:00")] }),
      "Africa/Lagos",
    );
    expect(stats.commits).toBe(1);
    expect(stats.calendar[0]).toBe(1);
    expect(stats.hourHistogram[0]).toBe(1);
    expect(stats.firstCommit?.date).toBe("2026-01-01");

    const utc = computeStats(
      activity({ commits: [commit("2025-12-31T23:30:00+00:00")] }),
      "UTC",
    );
    expect(utc.commits).toBe(0);
  });

  it("finds the longest streak and busiest day", () => {
    const commits = [
      commit("2026-03-01T10:00:00Z"),
      commit("2026-03-02T10:00:00Z"),
      commit("2026-03-03T10:00:00Z"),
      commit("2026-03-03T11:00:00Z", { hash: "b" }),
      commit("2026-03-10T10:00:00Z"),
    ];
    const stats = computeStats(activity({ commits }), "UTC");
    expect(stats.longestStreak).toEqual({ days: 3, start: "2026-03-01", end: "2026-03-03" });
    expect(stats.busiestDay).toEqual({ date: "2026-03-03", commits: 2 });
    expect(stats.activeDays).toBe(4);
    expect(stats.monthly[2]).toBe(5);
    expect(stats.languages).toEqual([{ name: "TypeScript", count: 5 }]);
  });

  it("only reports line stats when a source provided them", () => {
    const without = computeStats(activity({ commits: [commit("2026-05-01T10:00:00Z")] }), "UTC");
    expect(without.lines).toBeUndefined();

    const withLines = computeStats(
      activity({ commits: [commit("2026-05-01T10:00:00Z", { additions: 10, deletions: 4 })] }),
      "UTC",
    );
    expect(withLines.lines).toEqual({ added: 10, removed: 4, commits: 1 });
  });

  it("treats missing PR data as unknown, not zero", () => {
    expect(computeStats(activity(), "UTC").pullRequests).toBeUndefined();
  });

  it("summarises authored and reviewed pull requests", () => {
    const pr = (o: Partial<PullRequestRecord>): PullRequestRecord => ({
      repo: "ws/api",
      id: 1,
      title: "PR",
      state: "MERGED",
      createdOn: "2026-04-01T10:00:00Z",
      updatedOn: "2026-04-01T14:00:00Z",
      commentCount: 0,
      authoredByMe: true,
      approvedByMe: false,
      collaborators: [{ name: "Grace" }],
      author: { name: "Ada" },
      ...o,
    });
    const stats = computeStats(
      activity({
        hasPullRequests: true,
        pullRequests: [
          pr({ id: 1 }),
          pr({ id: 2, updatedOn: "2026-04-02T10:00:00Z", commentCount: 7, title: "Big one" }),
          pr({ id: 3, state: "DECLINED" }),
          pr({ id: 4, authoredByMe: false, approvedByMe: true, author: { name: "Grace" } }),
          pr({ id: 5, createdOn: "2025-06-01T10:00:00Z" }),
        ],
      }),
      "UTC",
    );
    expect(stats.pullRequests).toMatchObject({
      opened: 3,
      merged: 2,
      declined: 1,
      medianHoursToMerge: 14,
      mostDiscussed: { title: "Big one", comments: 7 },
    });
    expect(stats.reviews).toEqual({ approved: 1, participated: 1 });
    expect(stats.crew[0]).toMatchObject({ name: "Grace", count: 4 });
  });
});

describe("dedupeCommits", () => {
  it("merges the same commit from two sources, keeping line stats", () => {
    const result = dedupeCommits([
      commit("2026-01-05T10:00:00Z", { hash: "x" }),
      commit("2026-01-05T10:00:00Z", { hash: "x", additions: 3, deletions: 1 }),
    ]);
    expect(result).toHaveLength(1);
    expect(result[0].additions).toBe(3);
  });

  it("collapses rebased copies with the same author date and subject", () => {
    const result = dedupeCommits([
      commit("2026-01-05T10:00:00+01:00", { hash: "a" }),
      commit("2026-01-05T09:00:00Z", { hash: "b" }),
    ]);
    expect(result).toHaveLength(1);
  });
});
