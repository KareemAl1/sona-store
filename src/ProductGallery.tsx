import { useState } from 'react';
import { cutoutSize, finishName, finishes, productCutout } from './catalog';
import type { Finish, Product } from './catalog';

/**
 * The product in front of its own name, set huge like a magazine cover, with
 * every finish stacked in place. Choosing a finish crossfades in CSS so
 * shopping never waits on it.
 */
export function ProductGallery({ item, finish, product }: { item: Product; finish: Finish; product: boolean }) {
  const [failed, setFailed] = useState<Finish[]>([]);
  const [w, h] = cutoutSize[item.id];
  return <figure className={`stage stage--${item.id}${product ? ' stage--detail' : ''}`}>
    <span className="stage__name" aria-hidden="true">{item.name}</span>
    <div className="stage__float">
      {finishes.map(f => {
        const on = f.id === finish;
        return failed.includes(f.id) && on
          ? <p key={f.id} className="stage__missing" role="status">{finishName(f.id)} preview unavailable. You can still choose this finish.</p>
          : <img key={f.id} className="stage__shot" data-active={on} src={productCutout(item.id, f.id)} srcSet={`${productCutout(item.id, f.id, 'small')} 450w, ${productCutout(item.id, f.id)} ${w}w`} sizes="(max-width: 700px) 80vw, 40vw" width={w} height={h}
            alt={on ? `Sona ${item.name} in ${f.name}` : ''} aria-hidden={on ? undefined : true} fetchPriority={f.id === 'pearl' ? 'high' : 'low'}
            onError={() => setFailed(current => current.includes(f.id) ? current : [...current, f.id])} />;
      })}
    </div>
    <figcaption>{item.name} / {finishName(finish)}</figcaption>
  </figure>;
}
