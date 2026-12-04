"use client";

import Link from "next/link";
import { useState } from "react";

export function LocalStart() {
  const [fetchFirst, setFetchFirst] = useState(false);
  return (
    <div className="flex flex-col gap-3">
      <Link
        href={`/wrapped?source=local${fetchFirst ? "&fetch=1&refresh=1" : ""}`}
        className="inline-flex w-fit items-center gap-3 rounded-full bg-white px-7 py-4 text-lg font-bold text-[#0747A6] transition hover:bg-[#DEEBFF] active:scale-95"
      >
        Unwrap from this machine →
      </Link>
      <p className="max-w-xl text-sm text-white/60">
        Uses your local clones and the bitbucket.org login git already has. Nothing leaves this machine except calls to
        Bitbucket&apos;s API.
      </p>
      <label className="flex w-fit cursor-pointer items-center gap-2 text-sm text-white/75">
        <input
          type="checkbox"
          checked={fetchFirst}
          onChange={(e) => setFetchFirst(e.target.checked)}
          className="size-4 accent-[#57D9A3]"
        />
        Run <code className="font-mono">git fetch</code> on my clones first (slower, fresher line counts)
      </label>
    </div>
  );
}
