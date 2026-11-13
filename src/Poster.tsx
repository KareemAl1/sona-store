import { useEffect, useId, useRef } from 'react';
import type { ReactNode } from 'react';

/** A round sticker whose text runs around the edge and slowly spins. */
export function Sticker({ ring, children, className = '' }: { ring: string; children: ReactNode; className?: string }) {
  const text = `${ring} ✺ `.repeat(3);
  const id = useId();
  return <span className={`sticker ${className}`} aria-hidden="true">
    <svg viewBox="0 0 120 120" className="sticker__ring">
      <defs><path id={id} d="M60 60 m-46 0 a46 46 0 1 1 92 0 a46 46 0 1 1 -92 0" /></defs>
      <text><textPath href={`#${CSS.escape(id)}`} textLength="289">{text}</textPath></text>
    </svg>
    <span className="sticker__core">{children}</span>
  </span>;
}

/** A tilted band of words that never stops scrolling sideways. */
export function Marquee({ words, className = '' }: { words: string[]; className?: string }) {
  const run = <span className="marquee__run">{words.map((word, i) => <span key={i}>{word}<i>✺</i></span>)}</span>;
  return <div className={`marquee ${className}`} aria-hidden="true"><div className="marquee__track">{run}{run}{run}{run}</div></div>;
}

/** A four point sparkle that twinkles. */
export function Spark({ className = '', style }: { className?: string; style?: React.CSSProperties }) {
  return <svg className={`spark ${className}`} style={style} viewBox="0 0 40 40" aria-hidden="true"><path d="M20 0c1.6 11.6 6.4 16.6 20 20-13.6 3.4-18.4 8.4-20 20-1.6-11.6-6.4-16.6-20-20C13.6 16.6 18.4 11.6 20 0z" /></svg>;
}

/** A hand drawn arrow for the scribbled notes. */
export function Squiggle({ className = '' }: { className?: string }) {
  return <svg className={`squiggle ${className}`} viewBox="0 0 120 70" aria-hidden="true" fill="none"><path d="M4 8c22 2 52 6 66 22s10 30 30 30" /><path d="M86 48l15 12-18 4" /></svg>;
}

/**
 * Hands the pointer position to CSS as --px and --py (from -1 to 1), so layers
 * can drift against each other. Mouse only, and nothing moves with reduced motion.
 */
export function usePointerDrift<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !matchMedia('(hover: hover) and (pointer: fine)').matches || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let frame = 0, x = 0, y = 0, tx = 0, ty = 0;
    const tick = () => {
      x += (tx - x) * .08; y += (ty - y) * .08;
      el.style.setProperty('--px', x.toFixed(4));
      el.style.setProperty('--py', y.toFixed(4));
      frame = Math.abs(tx - x) + Math.abs(ty - y) > .001 ? requestAnimationFrame(tick) : 0;
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const r = el.getBoundingClientRect();
      tx = ((e.clientX - r.left) / r.width - .5) * 2;
      ty = ((e.clientY - r.top) / r.height - .5) * 2;
      if (!frame) frame = requestAnimationFrame(tick);
    };
    const leave = () => { tx = 0; ty = 0; if (!frame) frame = requestAnimationFrame(tick); };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerleave', leave);
    return () => { cancelAnimationFrame(frame); el.removeEventListener('pointermove', move); el.removeEventListener('pointerleave', leave); };
  }, []);
  return ref;
}
