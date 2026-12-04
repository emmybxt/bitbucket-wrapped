import { ImageResponse } from "next/og";
import type { NextRequest } from "next/server";
import { avatarDataUrl, Card, CARD_SIZE } from "@/lib/card";
import { decodeShare } from "@/lib/share";

export async function GET(request: NextRequest, ctx: RouteContext<"/api/card/[id]">) {
  const stats = decodeShare((await ctx.params).id);
  if (!stats) return new Response("Not found", { status: 404 });

  const image = new ImageResponse(<Card stats={stats} avatar={await avatarDataUrl(stats.user.avatar)} />, {
    ...CARD_SIZE,
    headers: { "Cache-Control": "public, max-age=31536000, immutable" },
  });
  if (request.nextUrl.searchParams.get("download") === "1") {
    image.headers.set(
      "Content-Disposition",
      `attachment; filename="bitbucket-wrapped-${stats.year}.png"`,
    );
  }
  return image;
}
