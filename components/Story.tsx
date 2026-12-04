"use client";

import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";
import type { WrappedStats } from "@/lib/types";
import { buildSlides, type StoryContext } from "./slides";

const SLIDE_MS = 7000;
const HOLD_MS = 220;

export function Story(props: StoryContext & { stats: WrappedStats }) {
  const [requested, setIndex] = useState(0);
  const [progress, setProgress] = useState(0);
  const [paused, setPaused] = useState(false);
  /** Time spent on the current slide, kept across pauses. */
  const elapsed = useRef({ index: 0, ms: 0 });
  const pressedAt = useRef<number | null>(null);

  const goTo = useCallback((next: number) => {
    setProgress(0);
    setIndex(Math.max(0, next));
  }, []);
  const restart = useCallback(() => goTo(0), [goTo]);

  const slides = buildSlides(props.stats, { ...props, onRestart: restart });
  const last = slides.length - 1;
  const index = Math.min(requested, last);
  const slide = slides[index];

  // Auto-advance, except on the final slide which holds the share actions.
  useEffect(() => {
    if (paused || index >= last) return;
    if (elapsed.current.index !== index) elapsed.current = { index, ms: 0 };
    let frame: number;
    let previous: number | undefined;
    const tick = (now: number) => {
      elapsed.current.ms += previous === undefined ? 0 : now - previous;
      previous = now;
      if (elapsed.current.ms >= SLIDE_MS) {
        goTo(index + 1);
        return;
      }
      setProgress(elapsed.current.ms / SLIDE_MS);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [index, last, paused, goTo]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === " ") {
        e.preventDefault();
        goTo(index + 1);
      } else if (e.key === "ArrowLeft") {
        goTo(index - 1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, goTo]);

  const isControl = (e: PointerEvent) => !!(e.target as HTMLElement).closest("a,button,input,label,img[data-card]");

  const onPointerDown = (e: PointerEvent) => {
    if (isControl(e)) return;
    pressedAt.current = performance.now();
    setPaused(true);
  };

  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    if (pressedAt.current === null) return;
    const held = performance.now() - pressedAt.current;
    pressedAt.current = null;
    setPaused(false);
    if (held > HOLD_MS || index === last) return;
    const { left, width } = e.currentTarget.getBoundingClientRect();
    goTo((e.clientX - left) / width < 0.3 ? index - 1 : index + 1);
  };

  return (
    <div className={`fixed inset-0 flex items-center justify-center overflow-hidden ${slide.bg}`}>
      {/* Soft, blurred echo of the slide on wide screens */}
      <div className={`absolute inset-0 scale-110 opacity-60 blur-3xl ${slide.bg}`} aria-hidden />
      <div
        className={`relative flex h-dvh w-full select-none flex-col overflow-hidden sm:h-[min(92dvh,860px)] sm:w-auto sm:aspect-[9/16] sm:rounded-[2rem] sm:shadow-2xl sm:ring-1 sm:ring-white/15 ${slide.bg}`}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerLeave={() => {
          pressedAt.current = null;
          setPaused(false);
        }}
      >
        <div className="noise pointer-events-none absolute inset-0" aria-hidden />
        <div className="relative z-10 flex gap-1 px-4 pt-4">
          {slides.map((s, i) => (
            <div key={s.id} className="h-1 flex-1 overflow-hidden rounded-full bg-white/25">
              <div
                className="h-full rounded-full bg-white"
                style={{ width: i < index || index === last ? "100%" : i === index ? `${progress * 100}%` : "0%" }}
              />
            </div>
          ))}
        </div>
        <div className="relative z-10 flex items-center justify-between px-5 pt-3 text-xs font-semibold uppercase tracking-[0.2em] text-white/70">
          <span>Bitbucket Wrapped {props.stats.year}</span>
          {paused && index < last ? <span>Paused</span> : null}
        </div>
        <main key={slide.id} className="relative z-10 flex flex-1 flex-col justify-center px-7 pb-10 text-white">
          {slide.render()}
        </main>
        {index < last ? (
          <div className="relative z-10 pb-5 text-center text-[11px] uppercase tracking-[0.25em] text-white/50">
            Tap to continue · hold to pause
          </div>
        ) : null}
      </div>
    </div>
  );
}
