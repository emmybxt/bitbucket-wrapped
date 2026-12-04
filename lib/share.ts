import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { deflateRawSync, inflateRawSync } from "node:zlib";
import { serverSecret } from "./config";
import type { WrappedStats } from "./types";

/**
 * Share links carry the stats themselves (compressed) plus an HMAC, so there
 * is no database and nobody can forge a wrapped for someone else.
 */

function sign(payload: string) {
  return createHmac("sha256", serverSecret("share")).update(payload).digest("base64url").slice(0, 22);
}

export function encodeShare(stats: WrappedStats): string {
  const payload = deflateRawSync(JSON.stringify(stats), { level: 9 }).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

export function decodeShare(id: string): WrappedStats | null {
  const [payload, signature] = decodeURIComponent(id).split(".");
  if (!payload || !signature) return null;
  const expected = Buffer.from(sign(payload));
  const actual = Buffer.from(signature);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
  try {
    return JSON.parse(inflateRawSync(Buffer.from(payload, "base64url")).toString());
  } catch {
    return null;
  }
}

/** Strips private repo names, commit subjects and PR titles before sharing. */
export function redact(stats: WrappedStats): WrappedStats {
  let n = 0;
  const label = new Map<string, string>();
  const hide = (repo: string) => {
    if (!label.has(repo)) label.set(repo, `Private repo ${String.fromCharCode(65 + n++)}`);
    return label.get(repo)!;
  };
  return {
    ...stats,
    topRepos: stats.topRepos.map((r) => (r.isPrivate === false ? r : { ...r, name: hide(r.name) })),
    firstCommit:
      stats.firstCommit && stats.firstCommit.isPrivate !== false
        ? { ...stats.firstCommit, subject: "", repo: hide(stats.firstCommit.repo) }
        : stats.firstCommit,
    pullRequests: stats.pullRequests && {
      ...stats.pullRequests,
      mostDiscussed:
        stats.pullRequests.mostDiscussed?.isPrivate === false
          ? stats.pullRequests.mostDiscussed
          : undefined,
    },
    notes: [],
  };
}
