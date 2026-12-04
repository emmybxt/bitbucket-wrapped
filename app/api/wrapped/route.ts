import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { readCachedActivity, writeCachedActivity } from "@/lib/cache";
import { collectActivity, CollectError, type Source } from "@/lib/collect";
import { isLoopbackRequest, localModeEnabled } from "@/lib/config";
import { openSession, SESSION_COOKIE } from "@/lib/session";
import { encodeShare, redact } from "@/lib/share";
import { computeStats } from "@/lib/stats";
import type { Activity, WrappedStats } from "@/lib/types";
import { parseYear } from "@/lib/year";

export type WrappedEvent =
  | { type: "progress"; message: string }
  | { type: "error"; message: string; signIn?: boolean }
  | {
      type: "result";
      stats: WrappedStats;
      share: { full: string; redacted: string };
      cachedAt?: string;
    };

function validTimeZone(tz: string | null): string {
  try {
    if (tz) {
      new Intl.DateTimeFormat("en", { timeZone: tz });
      return tz;
    }
  } catch {}
  return "UTC";
}

async function resolveSource(request: NextRequest): Promise<Source | WrappedEvent> {
  const params = request.nextUrl.searchParams;
  switch (params.get("source")) {
    case "demo":
      return { kind: "demo" };
    case "local":
      if (!localModeEnabled() || !isLoopbackRequest(request)) {
        return { type: "error", message: "Local mode is only available when you run `npm run local`." };
      }
      return { kind: "local", fetch: params.get("fetch") === "1" };
    default: {
      const session = openSession((await cookies()).get(SESSION_COOKIE)?.value);
      if (!session) return { type: "error", message: "Sign in with Bitbucket first.", signIn: true };
      return { kind: "oauth", authorization: `Bearer ${session.accessToken}` };
    }
  }
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const year = parseYear(params.get("year"));
  const timeZone = validTimeZone(params.get("tz"));
  const source = await resolveSource(request);

  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: WrappedEvent) =>
        controller.enqueue(new TextEncoder().encode(`${JSON.stringify(event)}\n`));
      try {
        if ("type" in source) {
          send(source);
          return;
        }
        let activity: Activity | undefined;
        let cachedAt: string | undefined;
        if (source.kind === "local" && params.get("refresh") !== "1") {
          const cached = await readCachedActivity(year);
          if (cached) ({ activity, savedAt: cachedAt } = cached);
        }
        if (!activity) {
          activity = await collectActivity(source, year, (message) => send({ type: "progress", message }));
          if (source.kind === "local") await writeCachedActivity(activity);
        }
        const stats = computeStats(activity, timeZone);
        send({
          type: "result",
          stats,
          share: { full: encodeShare(stats), redacted: encodeShare(redact(stats)) },
          cachedAt,
        });
      } catch (e) {
        console.error("wrapped failed", e);
        send({
          type: "error",
          message:
            e instanceof CollectError
              ? e.message
              : `Something went wrong while reading Bitbucket: ${e instanceof Error ? e.message : String(e)}`,
        });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" },
  });
}
