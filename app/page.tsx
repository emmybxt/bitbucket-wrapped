import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { LocalStart } from "@/components/LocalStart";
import { SignInError } from "@/components/SignInError";
import { localModeEnabled, oauthEnabled } from "@/lib/config";
import { defaultYear } from "@/lib/year";

const FEATURES = [
  ["Commits & streaks", "Every commit you authored, your longest streak and your biggest day."],
  ["Pull requests & reviews", "PRs opened and merged, time to merge, approvals and your review crew."],
  ["Rhythm & persona", "When you code, what you code in, and the developer you turned out to be."],
];

export default function Home() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-[#061532]" />}>
      <Landing />
    </Suspense>
  );
}

/** Rendered per request: the year and enabled sign-in modes depend on the clock and env. */
async function Landing() {
  await connection();
  const year = defaultYear();
  const local = localModeEnabled();
  const oauth = oauthEnabled();

  return (
    <div className="relative min-h-dvh overflow-hidden bg-[#061532]">
      <div className="pointer-events-none absolute -left-40 -top-40 size-[36rem] rounded-full bg-[#0052CC] opacity-50 blur-[120px]" />
      <div className="pointer-events-none absolute -bottom-40 -right-20 size-[32rem] rounded-full bg-[#6554C0] opacity-40 blur-[120px]" />

      <main className="relative mx-auto flex max-w-3xl flex-col px-6 py-16 sm:py-24">
        <p className="rise text-sm font-semibold uppercase tracking-[0.3em] text-[#4C9AFF]">Bitbucket Wrapped {year}</p>
        <h1 className="rise mt-5 text-[clamp(3rem,10vw,6rem)] font-black leading-[0.92] tracking-tighter" style={{ animationDelay: "100ms" }}>
          Your year in code.
          <br />
          <span className="bg-gradient-to-r from-[#4C9AFF] via-[#998DD9] to-[#79F2C0] bg-clip-text text-transparent">
            Unwrapped.
          </span>
        </h1>
        <p className="rise mt-6 max-w-xl text-lg leading-relaxed text-white/75" style={{ animationDelay: "200ms" }}>
          We replay your {year} on Bitbucket as a story: commits, streaks, pull requests, reviews and the people you
          shipped with. Then you get a card to share.
        </p>

        <Suspense>
          <SignInError />
        </Suspense>

        <div className="rise mt-10 flex flex-col gap-4" style={{ animationDelay: "300ms" }}>
          {local ? <LocalStart /> : null}
          {oauth ? (
            <a
              href="/api/auth/login"
              className={`inline-flex w-fit items-center gap-3 rounded-full px-7 py-4 text-lg font-bold transition active:scale-95 ${
                local ? "bg-white/10 ring-1 ring-white/25 hover:bg-white/15" : "bg-white text-[#0747A6] hover:bg-[#DEEBFF]"
              }`}
            >
              Sign in with Bitbucket →
            </a>
          ) : null}
          {!local && !oauth ? (
            <p className="max-w-xl rounded-2xl bg-white/5 p-5 text-sm leading-relaxed text-white/75 ring-1 ring-white/10">
              Run <code className="font-mono text-white">npm run local</code> to unwrap with the Bitbucket login already on
              this machine, or set <code className="font-mono text-white">BITBUCKET_CLIENT_ID</code> and{" "}
              <code className="font-mono text-white">BITBUCKET_CLIENT_SECRET</code> to enable sign-in. See the README.
            </p>
          ) : null}
          <Link href="/wrapped?source=demo" className="w-fit text-base font-semibold text-[#4C9AFF] hover:text-white">
            Watch a demo →
          </Link>
        </div>

        <ul className="mt-20 grid gap-4 sm:grid-cols-3">
          {FEATURES.map(([title, body], i) => (
            <li
              key={title}
              className="rise rounded-3xl bg-white/[0.06] p-6 ring-1 ring-white/10"
              style={{ animationDelay: `${400 + i * 100}ms` }}
            >
              <p className="font-bold">{title}</p>
              <p className="mt-2 text-sm leading-relaxed text-white/65">{body}</p>
            </li>
          ))}
        </ul>

        <p className="mt-16 text-xs leading-relaxed text-white/45">
          Unofficial and not affiliated with Atlassian. Your activity is read with your own Bitbucket login and is never
          stored on a server; share links carry only the summary on your card.
        </p>
      </main>
    </div>
  );
}
