import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { basic } from "@/lib/bitbucket/client";
import { sealSession, SESSION_COOKIE, STATE_COOKIE } from "@/lib/session";

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const jar = await cookies();
  const expectedState = jar.get(STATE_COOKIE)?.value;
  jar.delete(STATE_COOKIE);

  const code = params.get("code");
  if (!code || !expectedState || params.get("state") !== expectedState) {
    redirect("/?error=sign-in-failed");
  }

  const res = await fetch("https://bitbucket.org/site/oauth2/access_token", {
    method: "POST",
    headers: {
      Authorization: basic(process.env.BITBUCKET_CLIENT_ID!, process.env.BITBUCKET_CLIENT_SECRET!),
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({ grant_type: "authorization_code", code }),
    cache: "no-store",
  });
  if (!res.ok) redirect("/?error=sign-in-failed");
  const token: { access_token: string; expires_in: number } = await res.json();

  jar.set(SESSION_COOKIE, sealSession({ accessToken: token.access_token, expiresAt: Date.now() + token.expires_in * 1000 }), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: token.expires_in,
    path: "/",
  });
  redirect("/wrapped?source=oauth");
}
