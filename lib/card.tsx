import type { WrappedStats } from "./types";

export const CARD_SIZE = { width: 1200, height: 630 };

const fmt = (n: number) => n.toLocaleString("en-US");

/** Loads the avatar up front so a slow or broken image can't fail the card. */
export async function avatarDataUrl(url?: string): Promise<string | undefined> {
  if (!url) return undefined;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(3000) });
    const type = res.headers.get("content-type") ?? "";
    if (!res.ok || !type.startsWith("image/") || type.includes("svg")) return undefined;
    return `data:${type};base64,${Buffer.from(await res.arrayBuffer()).toString("base64")}`;
  } catch {
    return undefined;
  }
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        flex: 1,
        padding: "18px 24px",
        borderRadius: 24,
        background: "rgba(255,255,255,0.08)",
        border: "1px solid rgba(255,255,255,0.12)",
      }}
    >
      <div style={{ fontSize: 18, color: "rgba(255,255,255,0.6)", textTransform: "uppercase", letterSpacing: 2, whiteSpace: "nowrap" }}>
        {label}
      </div>
      <div style={{ fontSize: 40, color: "white", marginTop: 6, fontWeight: 700 }}>{value}</div>
    </div>
  );
}

export function Card({ stats, avatar }: { stats: WrappedStats; avatar?: string }) {
  const max = Math.max(...stats.monthly, 1);
  const stats4: { label: string; value: string }[] = [];
  if (stats.pullRequests) stats4.push({ label: "PRs merged", value: fmt(stats.pullRequests.merged) });
  stats4.push({ label: "Longest streak", value: `${stats.longestStreak.days} days` });
  stats4.push({ label: "Active days", value: fmt(stats.activeDays) });
  if (stats.languages[0]) stats4.push({ label: "Top language", value: stats.languages[0].name });
  else if (stats.lines) stats4.push({ label: "Lines added", value: fmt(stats.lines.added) });

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        padding: "48px 56px",
        color: "white",
        background: "linear-gradient(135deg, #061532 0%, #0747A6 55%, #6554C0 100%)",
        fontFamily: "sans-serif",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", alignItems: "center" }}>
          {avatar ? (
            // eslint-disable-next-line @next/next/no-img-element -- rendered by Satori, not the browser
            <img alt="" src={avatar} width={72} height={72} style={{ borderRadius: 36, marginRight: 20 }} />
          ) : (
            <div
              style={{
                width: 72,
                height: 72,
                borderRadius: 36,
                marginRight: 20,
                background: "#2684FF",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 34,
              }}
            >
              {stats.user.name.charAt(0).toUpperCase()}
            </div>
          )}
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontSize: 36, fontWeight: 700 }}>{stats.user.name}</div>
            {stats.user.nickname ? (
              <div style={{ fontSize: 24, color: "rgba(255,255,255,0.65)" }}>{`@${stats.user.nickname}`}</div>
            ) : null}
          </div>
        </div>
        <div style={{ display: "flex", fontSize: 26, letterSpacing: 4, color: "rgba(255,255,255,0.75)" }}>
          {`BITBUCKET WRAPPED ${stats.year}`}
        </div>
      </div>

      <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", marginTop: 24 }}>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 132, fontWeight: 800, lineHeight: 1, letterSpacing: -4 }}>{fmt(stats.commits)}</div>
          <div style={{ fontSize: 34, color: "rgba(255,255,255,0.8)", marginTop: 8 }}>
            {`commits across ${stats.repoCount} ${stats.repoCount === 1 ? "repo" : "repos"}`}
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "flex-end", height: 140 }}>
          {stats.monthly.map((n, i) => (
            <div
              key={i}
              style={{
                width: 22,
                marginLeft: 8,
                height: Math.max(6, (n / max) * 140),
                borderRadius: 6,
                background: n === max ? "#57D9A3" : "rgba(255,255,255,0.35)",
              }}
            />
          ))}
        </div>
      </div>

      <div style={{ display: "flex", gap: 20, marginTop: 32 }}>
        {stats4.slice(0, 4).map((s) => (
          <Stat key={s.label} {...s} />
        ))}
      </div>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "auto" }}>
        <div
          style={{
            display: "flex",
            fontSize: 28,
            padding: "10px 24px",
            borderRadius: 999,
            background: "#57D9A3",
            color: "#061532",
            fontWeight: 700,
          }}
        >
          {stats.persona.title}
        </div>
        <div style={{ display: "flex", fontSize: 22, color: "rgba(255,255,255,0.6)" }}>
          Unofficial · not affiliated with Atlassian
        </div>
      </div>
    </div>
  );
}
