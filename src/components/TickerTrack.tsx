'use client';

import { useEffect, useRef, type ReactNode } from 'react';

/** The loop's pace, in px a second. */
const SPEED = 120;

/**
 * Slides the ticker's track left one copy at a time, a frame at a time, and
 * holds it under the pointer or keyboard focus. Driven here rather than by a
 * CSS animation, because Safari pauses a compositor animation at its own
 * clock, not at the frame on screen, and the line jumped under the pointer.
 */
export function TickerTrack({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const track = ref.current!;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ticker = track.closest('.news-ticker')!;
    let hovered = false, focused = false, x = 0, last = performance.now(), frame = 0;
    const on = (type: string, fn: () => void) => ticker.addEventListener(type, fn);
    on('pointerenter', () => { hovered = true; });
    on('pointerleave', () => { hovered = false; });
    on('focusin', () => { focused = true; });
    on('focusout', () => { focused = ticker.contains(document.activeElement); });
    const step = (now: number) => {
      // A frame after a hidden tab counts as one, so the line never leaps on return.
      const dt = Math.min(now - last, 100);
      last = now;
      if (!hovered && !focused) {
        x = (x + (dt * SPEED) / 1000) % (track.firstElementChild as HTMLElement).offsetWidth;
        track.style.transform = `translateX(${-x}px)`;
      }
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, []);
  return <div ref={ref} className="news-ticker-track">{children}</div>;
}
