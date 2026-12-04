"use client";

import Link from "next/link";
import { useState } from "react";
import type { WrappedStats } from "@/lib/types";
import type { StoryContext } from "./slides";

const button =
  "inline-flex items-center justify-center gap-2 rounded-full px-5 py-3 text-sm font-bold transition active:scale-95";

export function ShareSlide({ stats, ctx }: { stats: WrappedStats; ctx: StoryContext }) {
  const [hidePrivate, setHidePrivate] = useState(true);
  const [copied, setCopied] = useState(false);
  const id = ctx.mode === "shared" ? ctx.shareId! : hidePrivate ? ctx.share!.redacted : ctx.share!.full;
  const shareUrl = typeof window === "undefined" ? "" : `${window.location.origin}/w/${id}`;
  const text = `My ${stats.year} on Bitbucket: ${stats.commits.toLocaleString("en-US")} commits${
    stats.pullRequests ? `, ${stats.pullRequests.merged} PRs merged` : ""
  }. I'm a ${stats.persona.title}.`;

  const copy = async () => {
    await navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="flex flex-col gap-5">
      <p className="rise text-sm font-semibold uppercase tracking-[0.25em] text-white/70">
        {ctx.mode === "shared" ? `${stats.user.name}'s ${stats.year}` : `That was ${stats.year}`}
      </p>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        data-card
        src={`/api/card/${id}`}
        alt={`Bitbucket Wrapped ${stats.year} card for ${stats.user.name}`}
        className="pop w-full rounded-2xl shadow-2xl ring-1 ring-white/20"
        style={{ aspectRatio: "1200 / 630" }}
      />

      {ctx.mode === "owner" ? (
        <label className="rise flex cursor-pointer items-center gap-3 text-sm text-white/85">
          <input
            type="checkbox"
            checked={hidePrivate}
            onChange={(e) => setHidePrivate(e.target.checked)}
            className="size-4 accent-[#57D9A3]"
          />
          Hide private repo names and commit messages
        </label>
      ) : null}

      <div className="rise flex flex-wrap gap-3">
        <a href={`/api/card/${id}?download=1`} className={`${button} bg-white text-[#0747A6]`}>
          Download card
        </a>
        {ctx.isLocal ? null : (
          <>
            <button onClick={copy} className={`${button} bg-white/15 ring-1 ring-white/30`}>
              {copied ? "Copied!" : "Copy link"}
            </button>
            <a
              href={`https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(shareUrl)}`}
              target="_blank"
              rel="noreferrer"
              className={`${button} bg-white/15 ring-1 ring-white/30`}
            >
              Post on X
            </a>
            <a
              href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(shareUrl)}`}
              target="_blank"
              rel="noreferrer"
              className={`${button} bg-white/15 ring-1 ring-white/30`}
            >
              LinkedIn
            </a>
          </>
        )}
      </div>

      <div className="rise flex flex-wrap gap-x-5 gap-y-2 text-sm font-semibold text-white/75">
        <button onClick={ctx.onRestart} className="underline-offset-4 hover:underline">
          ↺ Watch again
        </button>
        {ctx.onRefresh ? (
          <button onClick={ctx.onRefresh} className="underline-offset-4 hover:underline">
            ⟳ Re-scan Bitbucket
          </button>
        ) : null}
        {ctx.mode === "shared" ? (
          <Link href="/" className="underline-offset-4 hover:underline">
            Get your own wrapped →
          </Link>
        ) : null}
      </div>

      {ctx.mode === "owner" && (stats.notes.length || ctx.cachedAt || stats.lines) ? (
        <details className="rise text-xs leading-relaxed text-white/60">
          <summary className="cursor-pointer font-semibold">About this data</summary>
          <ul className="mt-2 list-disc space-y-1 pl-4">
            <li>Sources: {stats.sources.join(" + ")}.</li>
            {ctx.cachedAt ? <li>Cached from {new Date(ctx.cachedAt).toLocaleString()}. Re-scan for fresh numbers.</li> : null}
            {stats.lines && stats.lines.commits < stats.commits ? (
              <li>
                *Line counts cover the {stats.lines.commits.toLocaleString("en-US")} commits found in your local clones.
              </li>
            ) : null}
            {stats.notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}
