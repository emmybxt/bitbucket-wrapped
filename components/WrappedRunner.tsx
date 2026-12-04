"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import type { WrappedEvent } from "@/app/api/wrapped/route";
import { Story } from "./Story";

type Result = Extract<WrappedEvent, { type: "result" }>;
type State =
  | { status: "loading"; log: string[] }
  | { status: "error"; message: string; signIn?: boolean }
  | { status: "ready"; result: Result };

export function WrappedRunner() {
  const params = useSearchParams();
  const source = params.get("source") ?? "oauth";
  const [state, setState] = useState<State>({ status: "loading", log: [] });
  const [run, setRun] = useState({ refresh: params.get("refresh") === "1", n: 0 });

  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams({
      source,
      tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
      ...(params.get("year") ? { year: params.get("year")! } : {}),
      ...(params.get("fetch") === "1" ? { fetch: "1" } : {}),
      ...(run.refresh ? { refresh: "1" } : {}),
    });

    (async () => {
      const res = await fetch(`/api/wrapped?${query}`, { signal: controller.signal });
      const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += value;
        const lines = buffer.split("\n");
        buffer = lines.pop()!;
        for (const line of lines.filter(Boolean)) {
          const event: WrappedEvent = JSON.parse(line);
          if (event.type === "progress") {
            setState((s) => (s.status === "loading" ? { status: "loading", log: [...s.log, event.message] } : s));
          } else if (event.type === "error") {
            setState({ status: "error", message: event.message, signIn: event.signIn });
          } else {
            setState({ status: "ready", result: event });
          }
        }
      }
    })().catch((e) => {
      if (!controller.signal.aborted) setState({ status: "error", message: String(e) });
    });

    return () => controller.abort();
  }, [source, params, run]);

  const refresh = useCallback(() => {
    setState({ status: "loading", log: [] });
    setRun((r) => ({ refresh: true, n: r.n + 1 }));
  }, []);

  if (state.status === "ready") {
    const { stats, share, cachedAt } = state.result;
    return (
      <Story
        stats={stats}
        mode="owner"
        share={share}
        isLocal={source === "local"}
        cachedAt={cachedAt}
        onRefresh={source === "demo" ? undefined : refresh}
      />
    );
  }

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-gradient-to-br from-[#061532] via-[#0747A6] to-[#061532] px-6 text-center">
      {state.status === "loading" ? (
        <>
          <div className="relative size-24">
            <div className="absolute inset-0 animate-ping rounded-3xl bg-[#2684FF]/40" />
            <div className="relative flex size-24 rotate-12 items-center justify-center rounded-3xl bg-gradient-to-br from-[#2684FF] to-[#0052CC] text-4xl font-black shadow-2xl">
              {"{ }"}
            </div>
          </div>
          <p className="mt-10 text-2xl font-bold">Unwrapping your year…</p>
          <p key={state.log.length} className="rise mt-3 h-6 max-w-md truncate text-white/70">
            {state.log.at(-1) ?? "Getting started"}
          </p>
          <p className="mt-8 max-w-sm text-sm text-white/45">
            {source === "local"
              ? "The first scan reads your clones and the Bitbucket API, which can take a couple of minutes. After that it's cached."
              : "Reading every repository can take a minute."}
          </p>
        </>
      ) : (
        <div className="max-w-md">
          <p className="text-2xl font-bold">Couldn&apos;t unwrap that</p>
          <p className="mt-3 text-white/75">{state.message}</p>
          <div className="mt-8 flex justify-center gap-4">
            {state.signIn ? (
              <a href="/api/auth/login" className="rounded-full bg-white px-6 py-3 font-bold text-[#0747A6]">
                Sign in with Bitbucket
              </a>
            ) : (
              <button onClick={refresh} className="rounded-full bg-white px-6 py-3 font-bold text-[#0747A6]">
                Try again
              </button>
            )}
            <Link href="/" className="rounded-full px-6 py-3 font-bold ring-1 ring-white/30">
              Home
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
