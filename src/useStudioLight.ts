import { useEffect } from 'react';

// The product photos are lit like a small studio. Moving a mouse over one
// sweeps a soft light across it and shifts the picture a few pixels the other
// way, so the object feels like it has depth. Touch and reduced motion skip it.
export function useStudioLight() {
  useEffect(() => {
    const fine = window.matchMedia('(hover: hover) and (pointer: fine)');
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    let lit: HTMLElement | null = null;
    let frame = 0;
    let last: PointerEvent | null = null;

    const clear = () => {
      lit?.classList.remove('is-lit');
      lit = null;
    };
    const apply = () => {
      frame = 0;
      const event = last;
      if (!event || !fine.matches || reduced.matches) return clear();
      const target = (event.target as Element | null)?.closest<HTMLElement>('.product-gallery, .collection-image');
      if (target !== lit) clear();
      if (!target) return;
      const rect = target.getBoundingClientRect();
      const x = (event.clientX - rect.left) / rect.width;
      const y = (event.clientY - rect.top) / rect.height;
      target.style.setProperty('--light-x', `${(x * 100).toFixed(1)}%`);
      target.style.setProperty('--light-y', `${(y * 100).toFixed(1)}%`);
      target.style.setProperty('--shift-x', `${((0.5 - x) * 14).toFixed(1)}px`);
      target.style.setProperty('--shift-y', `${((0.5 - y) * 10).toFixed(1)}px`);
      target.classList.add('is-lit');
      lit = target;
    };
    const onMove = (event: PointerEvent) => {
      last = event;
      if (!frame) frame = requestAnimationFrame(apply);
    };
    const onLeave = () => {
      last = null;
      clear();
    };
    document.addEventListener('pointermove', onMove, { passive: true });
    document.documentElement.addEventListener('pointerleave', onLeave);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('pointermove', onMove);
      document.documentElement.removeEventListener('pointerleave', onLeave);
      clear();
    };
  }, []);
}
