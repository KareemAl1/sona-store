import { useState } from 'react';
import { cutoutSize, finishName, finishes, money, productCutout } from './catalog';
import type { Finish, Product } from './catalog';
import { Spark, Sticker } from './Poster';

/**
 * The product on its own color: its name huge behind it, a price sticker and
 * every finish stacked in place. Choosing a finish spins the old one out and
 * bounces the new one in, all in CSS so shopping never waits on it.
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
    <Sticker ring={item.sticker} className="stage__sticker"><b>{money(item.price)}</b><small>concept</small></Sticker>
    <Spark className="stage__spark stage__spark--a" />
    <Spark className="stage__spark stage__spark--b" />
    <figcaption>{item.name} / {finishName(finish)}</figcaption>
  </figure>;
}
