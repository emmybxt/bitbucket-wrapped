"use client";

const LEVELS = ["bg-white/10", "bg-[#57D9A3]/40", "bg-[#57D9A3]/65", "bg-[#57D9A3]/85", "bg-[#ABF5D1]"];

/** GitHub-style contribution grid: one column per week, Monday at the top. */
export function Heatmap({ calendar, year }: { calendar: number[]; year: number }) {
  const offset = (new Date(Date.UTC(year, 0, 1)).getUTCDay() + 6) % 7;
  const max = Math.max(...calendar, 1);
  const level = (n: number) => (n === 0 ? 0 : Math.min(4, Math.ceil((n / max) * 4)));
  const cells = [...new Array(offset).fill(-1), ...calendar];

  return (
    <div
      className="grid w-full gap-[2px]"
      style={{ gridTemplateRows: "repeat(7, 1fr)", gridAutoFlow: "column", gridAutoColumns: "1fr" }}
      role="img"
      aria-label={`Activity calendar for ${year}`}
    >
      {cells.map((n, i) => (
        <div
          key={i}
          className={`pop aspect-square rounded-[2px] ${n < 0 ? "" : LEVELS[level(n)]}`}
          style={{ animationDelay: `${300 + Math.floor(i / 7) * 18}ms` }}
        />
      ))}
    </div>
  );
}
