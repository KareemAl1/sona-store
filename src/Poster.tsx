import { useEffect, useRef } from 'react';

/** A thin line of words that never stops scrolling sideways. */
export function Marquee({ words, className = '' }: { words: string[]; className?: string }) {
  const run = <span className="marquee__run">{words.map((word, i) => <span key={i}>{word}<i>/</i></span>)}</span>;
  return <div className={`marquee ${className}`} aria-hidden="true"><div className="marquee__track">{run}{run}{run}{run}</div></div>;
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
