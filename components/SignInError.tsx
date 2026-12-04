"use client";

import { useSearchParams } from "next/navigation";

const MESSAGES: Record<string, string> = {
  "sign-in-failed": "Bitbucket sign-in didn't complete. Please try again.",
  "oauth-not-configured": "Bitbucket sign-in isn't configured on this server.",
};

export function SignInError() {
  const error = useSearchParams().get("error");
  if (!error) return null;
  return (
    <p className="mt-6 w-fit rounded-xl bg-[#FF5630]/20 px-4 py-3 text-sm text-[#FFBDAD] ring-1 ring-[#FF5630]/40">
      {MESSAGES[error] ?? "Something went wrong."}
    </p>
  );
}
