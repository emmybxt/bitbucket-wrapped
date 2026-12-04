import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { oauthEnabled } from "@/lib/config";
import { STATE_COOKIE } from "@/lib/session";

export async function GET() {
  await connection(); // a fresh state per request; never prerender this
  if (!oauthEnabled()) redirect("/?error=oauth-not-configured");
  const state = randomBytes(16).toString("hex");
  (await cookies()).set(STATE_COOKIE, state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 600,
    path: "/",
  });
  const url = new URL("https://bitbucket.org/site/oauth2/authorize");
  url.searchParams.set("client_id", process.env.BITBUCKET_CLIENT_ID!);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("state", state);
  redirect(url.toString());
}
