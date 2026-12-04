import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Story } from "@/components/Story";
import { decodeShare } from "@/lib/share";

export async function generateMetadata({ params }: PageProps<"/w/[id]">): Promise<Metadata> {
  const { id } = await params;
  const stats = decodeShare(id);
  if (!stats) return { title: "Bitbucket Wrapped" };
  const title = `${stats.user.name}'s Bitbucket Wrapped ${stats.year}`;
  const description = `${stats.commits.toLocaleString("en-US")} commits, ${stats.longestStreak.days}-day streak. ${stats.persona.title}.`;
  const images = [{ url: `/api/card/${id}`, width: 1200, height: 630 }];
  return {
    title,
    description,
    openGraph: { title, description, images },
    twitter: { card: "summary_large_image", title, description, images },
  };
}

async function SharedStory({ params }: { params: PageProps<"/w/[id]">["params"] }) {
  const { id } = await params;
  const stats = decodeShare(id);
  if (!stats) notFound();
  return <Story stats={stats} mode="shared" shareId={id} />;
}

export default function SharedPage({ params }: PageProps<"/w/[id]">) {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-[#061532]" />}>
      <SharedStory params={params} />
    </Suspense>
  );
}
