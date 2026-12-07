import { useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { Link, useSearchParams } from 'react-router';
import { comparisonIds, cutoutSize, finishes, money, productCutout, productIds, products, productUrl } from './catalog';
import { useReducedMotion } from './useReducedMotion';
import type { Finish, ProductId } from './catalog';

/**
 * A cut out product that slowly turns through its finishes while it is on screen.
 * Passing `pick` holds it on one finish, which also stops the cycle.
 */
export function Cutout({ id, cycle = false, period = 3200, pick = null }: { id: ProductId; cycle?: boolean; period?: number; pick?: Finish | null }) {
  const [failed, setFailed] = useState(false);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const shown = (cycle && !reduced) || pick ? finishes : finishes.slice(0, 1);
  const [w, h] = cutoutSize[id];

  useEffect(() => {
    const element = box.current;
    if (!cycle || pick || reduced || paused || failed || !element || !('IntersectionObserver' in window)) return;
    let timer = 0;
    const observer = new IntersectionObserver(([entry]) => {
      window.clearInterval(timer);
      if (entry.isIntersecting) timer = window.setInterval(() => setIndex(i => (i + 1) % finishes.length), period);
    }, { threshold: .4 });
    observer.observe(element);
    return () => { observer.disconnect(); window.clearInterval(timer); };
  }, [cycle, pick, period, reduced, paused, failed]);

  const active = pick ? finishes.find(f => f.id === pick)! : shown[Math.min(index, shown.length - 1)];
  return <div className="cutout" ref={box} onPointerEnter={() => setPaused(true)} onPointerLeave={() => setPaused(false)}>{failed
    ? <p role="img" aria-label={`${products[id].name} preview unavailable`}>Preview unavailable.</p>
    : <>
      {shown.map(finish => {
        const on = finish.id === active.id;
        return <img key={finish.id} data-active={on} src={productCutout(id, finish.id)} srcSet={`${productCutout(id, finish.id, 'small')} 450w, ${productCutout(id, finish.id)} ${w}w`} sizes="(max-width: 700px) 70vw, 28vw" width={w} height={h} loading="lazy" alt={on ? `Sona ${products[id].name} in ${finish.name}` : ''} aria-hidden={on ? undefined : true} onError={() => setFailed(true)} />;
      })}
      {shown.length > 1 && !pick && <span className="finish-chip" aria-hidden="true"><i style={{ background: active.color }} /><span key={active.id}>{active.name}</span></span>}
    </>}</div>;
}

/** Three small finish dots on a card. Choosing one holds the card on that finish and sends the card's link there. */
function CardSwatches({ name, pick, onPick }: { name: string; pick: Finish | null; onPick: (finish: Finish | null) => void }) {
  return <div className="card__swatches" role="group" aria-label={`${name} finishes`}>{finishes.map(finish => {
    const on = pick === finish.id;
    return <button key={finish.id} type="button" className="card__swatch" style={{ ['--f' as string]: finish.color }} aria-pressed={on} aria-label={`${name} in ${finish.name}`}
      onClick={() => onPick(on ? null : finish.id)}><span aria-hidden="true" /></button>;
  })}</div>;
}

export function Collection() {
  // Which finish each card is held on. Nothing chosen lets the card keep cycling.
  const [picks, setPicks] = useState<Partial<Record<ProductId, Finish>>>({});
  return <section className="lineup" id="collection" aria-labelledby="collection-heading" tabIndex={-1}>
    <div className="lineup__head" data-reveal="story">
      <h2 id="collection-heading">The collection<sup>(03)</sup></h2>
      <p>Over-ear, in-ear and at home. Three forms, three finishes each, one point of view.</p>
    </div>
    <div className="lineup__grid">{productIds.map((id, i) => {
      const item = products[id];
      const pick = picks[id] ?? null;
      const to = productUrl(id, pick ?? 'pearl');
      return <article key={id} className={`card card--${id}`} style={{ ['--c' as string]: item.color, ['--on' as string]: item.on }} data-reveal="image">
        <Link className="card__link" to={to} aria-label={`Shop ${item.name}${pick ? ` in ${finishes.find(f => f.id === pick)!.name}` : ''}, ${item.type}, ${money(item.price)}`}>
          <span className="card__num" aria-hidden="true">{item.number}</span>
          <Cutout id={id} cycle period={[3600, 3200, 4300][i]} pick={pick} />
          <span className="card__price" aria-hidden="true">{money(item.price)}</span>
        </Link>
        <div className="card__foot"><h3><Link to={to}>{item.name}</Link></h3>
          <CardSwatches name={item.name} pick={pick} onPick={finish => setPicks(all => ({ ...all, [id]: finish ?? undefined }))} />
          <p className="card__type">{item.type}</p><p className="card__shout">{item.shout}</p></div>
      </article>;
    })}</div>
    <div className="cta-band" data-reveal="story"><p>Can’t pick? <span>Line them up.</span></p><Link to="/compare" className="button button--ink">Compare all three <span aria-hidden="true">↗</span></Link></div>
  </section>;
}

const comparisonRows = [
  { label: 'Form', key: 'form' },
  { label: 'Made for', key: 'setting' },
  { label: 'Portability', key: 'portability' },
] as const;

/**
 * Copies a link that opens this exact comparison, so a lineup can be sent to
 * someone else. Falls back to a hidden text field where the clipboard API is
 * unavailable, and says plainly if neither works.
 */
function CopyComparison({ ids }: { ids: ProductId[] }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  useEffect(() => setState('idle'), [ids.join(',')]);
  useEffect(() => {
    if (state === 'idle') return;
    const t = window.setTimeout(() => setState('idle'), 2400);
    return () => window.clearTimeout(t);
  }, [state]);
  async function copy() {
    const url = `${window.location.origin}/compare?items=${ids.join(',')}`;
    try {
      await navigator.clipboard.writeText(url);
      setState('copied');
    } catch {
      const field = document.createElement('textarea');
      field.value = url;
      field.setAttribute('readonly', '');
      field.style.position = 'fixed';
      field.style.opacity = '0';
      document.body.append(field);
      field.select();
      const ok = document.execCommand('copy');
      field.remove();
      setState(ok ? 'copied' : 'failed');
    }
  }
  const names = ids.map(id => products[id].name).join(' vs ');
  return <div className="compare__share">
    <button className="text-button" type="button" onClick={copy} aria-describedby="compare-share-status">{state === 'copied' ? 'Link copied' : 'Copy link to this comparison'} <span aria-hidden="true">{state === 'copied' ? '✓' : '↗'}</span></button>
    <span id="compare-share-status" className="sr-only" role="status">{state === 'copied' ? `Link to ${names} copied.` : state === 'failed' ? 'Copying is blocked here. Copy the address from the browser bar instead.' : ''}</span>
    {state === 'failed' && <span className="compare__share-note" aria-hidden="true">Copying is blocked here. Use the address bar.</span>}
  </div>;
}

export function ComparisonPage({ headingRef }: { headingRef: RefObject<HTMLHeadingElement | null> }) {
  const [search, setSearch] = useSearchParams();
  const selected = comparisonIds(search.get('items'));
  function toggle(id: ProductId) {
    // Read the live URL so rapid activations never start from an outdated selection.
    const params = new URLSearchParams(window.location.search);
    const current = comparisonIds(params.get('items'));
    const next = current.includes(id) ? current.filter(value => value !== id) : [...current, id];
    params.set('items', productIds.filter(value => next.includes(value)).join(','));
    setSearch(params);
  }
  return <section className="compare">
    <Link className="back-link" to="/#collection">← Back to the collection</Link>
    <div className="compare__intro"><h1 ref={headingRef} tabIndex={-1}>Side<br />by side.</h1><p>Line up the forms, where they live and their concept prices. All three are fictional design studies.</p></div>
    <fieldset className="compare__picker"><legend>Choose up to three products</legend><div>{productIds.map(id => <label key={id} style={{ ['--c' as string]: products[id].color, ['--on' as string]: products[id].on }}><input type="checkbox" checked={selected.includes(id)} onChange={() => toggle(id)} /><span>{products[id].name}</span></label>)}</div></fieldset>
    <div className="compare__bar">
      <p className="compare__status" role="status">{selected.length ? `${selected.length} ${selected.length === 1 ? 'product' : 'products'} selected.` : 'Choose a product above to begin comparing.'}</p>
      {selected.length > 1 && <CopyComparison ids={selected} />}
    </div>
    {selected.length ? <><p className="compare__hint">On smaller screens, scroll the table sideways to see each product.</p><div className="compare__scroll" role="region" aria-label="Product comparison table, horizontally scrollable" tabIndex={0}>
      <table className="compare__table" key={selected.join(',')} style={{ minWidth: `${150 + selected.length * 230}px` }}>
        <caption className="sr-only">Sona product forms, settings, portability, finishes, and concept prices</caption>
        <thead><tr><th scope="col"><span className="sr-only">Detail</span></th>{selected.map(id => <th scope="col" key={id} style={{ ['--c' as string]: products[id].color, ['--on' as string]: products[id].on }}><Cutout id={id} /><h2>{products[id].name}</h2></th>)}</tr></thead>
        <tbody>{comparisonRows.map(row => <tr key={row.key}><th scope="row">{row.label}</th>{selected.map(id => <td key={id}>{products[id][row.key]}</td>)}</tr>)}
          <tr><th scope="row">Finishes</th>{selected.map(id => <td key={id}>Pearl, Graphite, Fig</td>)}</tr>
          <tr><th scope="row">Concept price</th>{selected.map(id => <td key={id} className="compare__price">{money(products[id].price)}</td>)}</tr>
          <tr><th scope="row"><span className="sr-only">Explore a product</span></th>{selected.map(id => <td key={id}><Link className="button" to={productUrl(id)}>Shop {products[id].name} <span aria-hidden="true">↗</span></Link></td>)}</tr>
        </tbody>
      </table>
    </div></> : <div className="compare__empty"><h2>Nothing lined up yet.</h2><p>Pick Arc, Dot or Room above to see them side by side.</p></div>}
  </section>;
}

/**
 * The end of a product page: the next product in the lineup, set as one huge
 * word you can click, in the finish you were already looking at.
 */
export function NextProduct({ current, finish }: { current: ProductId; finish: Finish }) {
  const id = productIds[(productIds.indexOf(current) + 1) % productIds.length];
  const item = products[id];
  const [w, h] = cutoutSize[id];
  const finishLabel = finishes.find(f => f.id === finish)!.name;
  return <section className="next-product" aria-label="Next in the collection">
    <Link className="next-product__link" to={productUrl(id, finish)}>
      <span className="next-product__label">Next / {item.number} <span aria-hidden="true">→</span></span>
      <span className="next-product__name">{item.name}</span>
      <span className="next-product__meta">{item.type}, in {finishLabel}</span>
      <img className="next-product__shot" src={productCutout(id, finish, 'small')} width={w} height={h} loading="lazy" alt="" aria-hidden="true" />
    </Link>
  </section>;
}
