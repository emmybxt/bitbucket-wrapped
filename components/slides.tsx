"use client";

import type { CSSProperties, ReactNode } from "react";
import { firstName, fmt, formatDate, formatDuration, formatHour, MONTHS, pct, WEEKDAYS } from "@/lib/format";
import type { WrappedStats } from "@/lib/types";
import { Heatmap } from "./Heatmap";
import { ShareSlide } from "./ShareSlide";
import { useCountUp } from "./useCountUp";

export type StoryContext = {
  mode: "owner" | "shared";
  /** Signed share ids (owner mode). */
  share?: { full: string; redacted: string };
  /** The id this page was opened with (shared mode). */
  shareId?: string;
  isLocal?: boolean;
  cachedAt?: string;
  onRefresh?: () => void;
  onRestart?: () => void;
};

type Slide = { id: string; bg: string; render: () => ReactNode };

/** Staggered entrance: children with `rise` animate in order. */
const delay = (i: number): CSSProperties => ({ animationDelay: `${i * 140}ms` });

function Kicker({ children, i = 0 }: { children: ReactNode; i?: number }) {
  return (
    <p className="rise text-sm font-semibold uppercase tracking-[0.25em] text-white/70" style={delay(i)}>
      {children}
    </p>
  );
}

function Big({ value, suffix, i = 1 }: { value: number; suffix?: string; i?: number }) {
  const n = useCountUp(value);
  return (
    <p className="rise mt-3 font-black leading-[0.9] tracking-tighter text-[clamp(4.5rem,22vw,8.5rem)]" style={delay(i)}>
      {fmt(n)}
      {suffix ? <span className="ml-2 text-[0.35em] font-bold tracking-normal">{suffix}</span> : null}
    </p>
  );
}

function Line({ children, i = 2, className = "" }: { children: ReactNode; i?: number; className?: string }) {
  return (
    <p className={`rise mt-4 text-xl font-medium leading-snug text-white/90 ${className}`} style={delay(i)}>
      {children}
    </p>
  );
}

function Bars({ items, i = 2 }: { items: { label: string; value: number; hint?: string }[]; i?: number }) {
  const max = Math.max(...items.map((x) => x.value), 1);
  return (
    <ol className="mt-8 space-y-4">
      {items.map((item, k) => (
        <li key={item.label} className="rise" style={delay(i + k)}>
          <div className="flex items-baseline justify-between gap-3 text-lg font-semibold">
            <span className="truncate">
              <span className="mr-2 text-white/50">{k + 1}</span>
              {item.label}
            </span>
            <span className="shrink-0 tabular-nums text-white/80">{item.hint ?? fmt(item.value)}</span>
          </div>
          <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-white/15">
            <div className="grow-x h-full rounded-full bg-white" style={{ width: `${(item.value / max) * 100}%`, ...delay(i + k + 1) }} />
          </div>
        </li>
      ))}
    </ol>
  );
}

function Avatar({ src, name, size = 56 }: { src?: string; name: string; size?: number }) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" width={size} height={size} className="rounded-full ring-2 ring-white/40" style={{ width: size, height: size }} />
  ) : (
    <span
      className="inline-flex items-center justify-center rounded-full bg-white/20 font-bold ring-2 ring-white/40"
      style={{ width: size, height: size, fontSize: size * 0.42 }}
    >
      {name.charAt(0).toUpperCase()}
    </span>
  );
}

export function buildSlides(s: WrappedStats, ctx: StoryContext): Slide[] {
  const name = firstName(s.user.name);
  const shared = ctx.mode === "shared";
  const you = shared ? name : "You";
  const your = shared ? `${name}'s` : "Your";
  const slides: Slide[] = [];

  slides.push({
    id: "intro",
    bg: "bg-gradient-to-br from-[#061532] via-[#0747A6] to-[#2684FF]",
    render: () => (
      <div>
        <div className="rise" style={delay(0)}>
          <Avatar src={s.user.avatar} name={s.user.name} size={72} />
        </div>
        <p className="rise mt-8 text-2xl font-semibold" style={delay(1)}>
          {shared ? `This is ${name}'s` : `Hey ${name}.`}
        </p>
        <p className="rise outline-text mt-2 font-black leading-none tracking-tighter text-[clamp(6rem,30vw,11rem)]" style={delay(2)}>
          {s.year}
        </p>
        <Line i={3}>{shared ? "year in code on Bitbucket." : "Let's unwrap your year in code on Bitbucket."}</Line>
      </div>
    ),
  });

  if (s.commits > 0) {
    const perDay = s.activeDays ? s.commits / s.activeDays : 0;
    slides.push({
      id: "commits",
      bg: "bg-gradient-to-br from-[#0747A6] via-[#403294] to-[#6554C0]",
      render: () => (
        <div>
          <Kicker>{shared ? `${name} made` : "You made"}</Kicker>
          <Big value={s.commits} />
          <Line>commits in {s.year}, across {s.repoCount} {s.repoCount === 1 ? "repository" : "repositories"}.</Line>
          <Line i={3} className="text-white/70">
            That&apos;s about {perDay.toFixed(1)} commits on every day {shared ? "they" : "you"} showed up.
          </Line>
          {s.lines ? (
            <div className="rise mt-8 flex gap-6 text-2xl font-bold tabular-nums" style={delay(4)}>
              <span className="text-[#57D9A3]">+{fmt(s.lines.added)}</span>
              <span className="text-[#FF8F73]">−{fmt(s.lines.removed)}</span>
              <span className="self-end text-sm font-medium text-white/60">lines{s.lines.commits < s.commits ? "*" : ""}</span>
            </div>
          ) : null}
        </div>
      ),
    });

    slides.push({
      id: "calendar",
      bg: "bg-gradient-to-br from-[#091E42] via-[#0B3B2E] to-[#006644]",
      render: () => (
        <div>
          <Kicker>{you} showed up on</Kicker>
          <Big value={s.activeDays} suffix="days" />
          <div className="rise mt-8" style={delay(2)}>
            <Heatmap calendar={s.calendar} year={s.year} />
          </div>
          {s.longestStreak.days > 1 && s.longestStreak.start && s.longestStreak.end ? (
            <Line i={3}>
              Longest streak: <strong>{s.longestStreak.days} days</strong> in a row, {formatDate(s.longestStreak.start)} to{" "}
              {formatDate(s.longestStreak.end)}.
            </Line>
          ) : null}
        </div>
      ),
    });
  }

  if (s.busiestDay && s.busiestDay.commits > 2) {
    const day = s.busiestDay;
    slides.push({
      id: "busiest-day",
      bg: "bg-gradient-to-br from-[#BF2600] via-[#FF5630] to-[#FF991F]",
      render: () => (
        <div>
          <Kicker>{your} biggest day was</Kicker>
          <p className="rise mt-4 font-black leading-[0.95] tracking-tight text-[clamp(3rem,13vw,5rem)]" style={delay(1)}>
            {formatDate(day.date, { weekday: "long", month: "long", day: "numeric" })}
          </p>
          <Line>
            <strong>{day.commits} commits</strong> in a single day.
          </Line>
          <Line i={3} className="text-white/75">
            Whatever shipped that day, it was clearly urgent.
          </Line>
        </div>
      ),
    });
  }

  if (s.commits > 0) {
    const maxWeekday = Math.max(...s.weekdayHistogram, 1);
    slides.push({
      id: "rhythm",
      bg: "bg-gradient-to-br from-[#403294] via-[#8777D9] to-[#E774BB]",
      render: () => (
        <div>
          <Kicker>{your} rhythm</Kicker>
          <p className="rise mt-4 text-[clamp(2.4rem,10vw,3.6rem)] font-black leading-[1] tracking-tight" style={delay(1)}>
            {WEEKDAYS[s.busiestWeekday]}s around {formatHour(s.busiestHour)}
          </p>
          <div className="rise mt-8 flex h-36 items-end gap-2" style={delay(2)}>
            {s.weekdayHistogram.map((n, i) => (
              <div key={i} className="flex flex-1 flex-col items-center gap-2">
                <div
                  className={`grow-y w-full rounded-t-lg ${i === s.busiestWeekday ? "bg-white" : "bg-white/35"}`}
                  style={{ height: `${Math.max(4, (n / maxWeekday) * 100)}%`, ...delay(3 + i * 0.4) }}
                />
                <span className="text-xs font-semibold text-white/70">{WEEKDAYS[i].slice(0, 2)}</span>
              </div>
            ))}
          </div>
          <Line i={4}>
            {pct(s.nightOwlPct)} of commits landed after 10pm, and {pct(s.weekendPct)} on weekends.
          </Line>
        </div>
      ),
    });
  }

  if (s.topRepos.length) {
    slides.push({
      id: "repos",
      bg: "bg-gradient-to-br from-[#006644] via-[#00875A] to-[#00B8D9]",
      render: () => (
        <div>
          <Kicker>{your} home base</Kicker>
          <p className="rise mt-4 break-words text-[clamp(2rem,9vw,3.2rem)] font-black leading-[1.02] tracking-tight" style={delay(1)}>
            {s.topRepos[0].name.split("/").pop()}
          </p>
          <Bars items={s.topRepos.map((r) => ({ label: r.name.split("/").pop()!, value: r.count }))} />
        </div>
      ),
    });
  }

  if (s.languages.length) {
    const total = s.languages.reduce((sum, l) => sum + l.count, 0);
    slides.push({
      id: "languages",
      bg: "bg-gradient-to-br from-[#172B4D] via-[#0052CC] to-[#00B8D9]",
      render: () => (
        <div>
          <Kicker>{you} spoke mostly</Kicker>
          <p className="rise mt-4 text-[clamp(3rem,14vw,5.5rem)] font-black leading-none tracking-tighter" style={delay(1)}>
            {s.languages[0].name}
          </p>
          <Bars items={s.languages.map((l) => ({ label: l.name, value: l.count, hint: pct(l.count / total) }))} />
        </div>
      ),
    });
  }

  if (s.topWords.length) {
    slides.push({
      id: "words",
      bg: "bg-gradient-to-br from-[#5243AA] via-[#C054BE] to-[#FF7452]",
      render: () => (
        <div>
          <Kicker>{your} year in commit messages</Kicker>
          <div className="mt-6 flex flex-wrap gap-3">
            {s.topWords.map((w, i) => (
              <span
                key={w.name}
                className="pop rounded-full bg-white/15 px-5 py-2 font-black ring-1 ring-white/25"
                style={{ fontSize: `${Math.max(1.2, 2.8 - i * 0.35)}rem`, ...delay(1 + i) }}
              >
                {w.name} <span className="text-base font-semibold text-white/60">×{fmt(w.count)}</span>
              </span>
            ))}
          </div>
          {s.firstCommit ? (
            <div className="rise mt-10 rounded-2xl bg-black/20 p-5 ring-1 ring-white/15" style={delay(6)}>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-white/60">
                First commit · {formatDate(s.firstCommit.date)}
              </p>
              {s.firstCommit.subject ? (
                <p className="mt-2 font-mono text-lg leading-snug">“{s.firstCommit.subject}”</p>
              ) : null}
              <p className="mt-1 text-sm text-white/60">{s.firstCommit.repo.split("/").pop()}</p>
            </div>
          ) : null}
        </div>
      ),
    });
  }

  const prs = s.pullRequests;
  if (prs && prs.opened > 0) {
    slides.push({
      id: "pull-requests",
      bg: "bg-gradient-to-br from-[#00875A] via-[#36B37E] to-[#79F2C0]",
      render: () => (
        <div className="[text-shadow:0_1px_12px_rgba(0,0,0,0.15)]">
          <Kicker>{you} opened</Kicker>
          <Big value={prs.opened} suffix="pull requests" />
          <div className="rise mt-8 grid grid-cols-3 gap-3 text-center" style={delay(2)}>
            {[
              ["merged", prs.merged],
              ["declined", prs.declined],
              ["still open", prs.open],
            ].map(([label, value]) => (
              <div key={label} className="rounded-2xl bg-black/15 py-4 ring-1 ring-white/20">
                <p className="text-3xl font-black tabular-nums">{fmt(value as number)}</p>
                <p className="text-xs font-semibold uppercase tracking-wider text-white/75">{label}</p>
              </div>
            ))}
          </div>
          {prs.medianHoursToMerge !== undefined ? (
            <Line i={3}>
              Median time from open to merge: <strong>{formatDuration(prs.medianHoursToMerge)}</strong>.
              {prs.medianHoursToMerge < 0.1 ? " No waiting around." : ""}
            </Line>
          ) : null}
          {prs.mostDiscussed ? (
            <Line i={4} className="text-base text-white/80">
              Most discussed: “{prs.mostDiscussed.title}” with {prs.mostDiscussed.comments} comments.
            </Line>
          ) : null}
        </div>
      ),
    });
  }

  if ((s.reviews && s.reviews.approved > 0) || s.crew.length) {
    slides.push({
      id: "crew",
      bg: "bg-gradient-to-br from-[#FF8B00] via-[#FFAB00] to-[#FFE380] text-[#172B4D]",
      render: () => (
        <div className="text-[#172B4D]">
          <p className="rise text-sm font-semibold uppercase tracking-[0.25em] text-[#172B4D]/70" style={delay(0)}>
            Code review
          </p>
          {s.reviews && s.reviews.approved > 0 ? (
            <>
              <p className="rise mt-3 text-2xl font-semibold" style={delay(1)}>
                {you} approved
              </p>
              <Big value={s.reviews.approved} suffix={s.reviews.approved === 1 ? "PR" : "PRs"} i={1} />
              <p className="rise mt-2 text-lg font-medium" style={delay(2)}>
                for teammates, across {s.reviews.participated} reviews.
              </p>
            </>
          ) : null}
          {s.crew.length ? (
            <div className="rise mt-10" style={delay(3)}>
              <p className="text-sm font-semibold uppercase tracking-[0.2em] text-[#172B4D]/70">{your} crew</p>
              <ul className="mt-4 space-y-3">
                {s.crew.map((c, i) => (
                  <li key={c.name} className="rise flex items-center gap-3" style={delay(4 + i)}>
                    <Avatar src={c.avatar} name={c.name} size={40} />
                    <span className="flex-1 truncate text-lg font-bold capitalize">{c.name}</span>
                    <span className="text-sm font-semibold tabular-nums text-[#172B4D]/70">{c.count} PRs together</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ),
    });
  }

  slides.push({
    id: "persona",
    bg: "bg-gradient-to-br from-[#061532] via-[#403294] to-[#C054BE] animate-hue",
    render: () => (
      <div className="text-center">
        <Kicker>{shared ? `${name}'s` : "Your"} {s.year} developer persona</Kicker>
        <p className="pop mt-8 font-black leading-[0.95] tracking-tighter text-[clamp(3.2rem,15vw,6rem)]" style={delay(2)}>
          {s.persona.title}
        </p>
        <Line i={4} className="mx-auto max-w-sm">
          {shared ? s.persona.blurb.replace(/\bYour\b/g, "Their").replace(/\byour\b/g, "their").replace(/\bYou\b/g, "They").replace(/\byou\b/g, "they") : s.persona.blurb}
        </Line>
        <div className="rise mt-10 flex justify-center gap-2 text-sm font-semibold text-white/70" style={delay(6)}>
          {MONTHS.map((m, i) => (
            <span key={m} className={s.monthly[i] === Math.max(...s.monthly) ? "text-white" : ""}>
              {m.charAt(0)}
            </span>
          ))}
        </div>
      </div>
    ),
  });

  slides.push({
    id: "share",
    bg: "bg-gradient-to-br from-[#061532] via-[#0747A6] to-[#2684FF]",
    render: () => <ShareSlide stats={s} ctx={ctx} />,
  });

  return slides;
}
