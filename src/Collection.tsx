import { useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { Link, useSearchParams } from 'react-router';
import { comparisonIds, cutoutSize, finishes, money, productCutout, productIds, products, productUrl } from './catalog';
import { useReducedMotion } from './useReducedMotion';
import { Spark } from './Poster';
import type { ProductId } from './catalog';

/** A cut out product that slowly turns through its finishes while it is on screen. */
export function Cutout({ id, cycle = false, period = 3200 }: { id: ProductId; cycle?: boolean; period?: number }) {
  const [failed, setFailed] = useState(false);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const shown = cycle && !reduced ? finishes : finishes.slice(0, 1);
  const [w, h] = cutoutSize[id];

  useEffect(() => {
    const element = box.current;
    if (!cycle || reduced || paused || failed || !element || !('IntersectionObserver' in window)) return;
    let timer = 0;
    const observer = new IntersectionObserver(([entry]) => {
      window.clearInterval(timer);
      if (entry.isIntersecting) timer = window.setInterval(() => setIndex(i => (i + 1) % finishes.length), period);
    }, { threshold: .4 });
    observer.observe(element);
    return () => { observer.disconnect(); window.clearInterval(timer); };
  }, [cycle, period, reduced, paused, failed]);

  const active = shown[Math.min(index, shown.length - 1)];
  return <div className="cutout" ref={box} onPointerEnter={() => setPaused(true)} onPointerLeave={() => setPaused(false)}>{failed
    ? <p role="img" aria-label={`${products[id].name} preview unavailable`}>Preview unavailable.</p>
    : <>
      {shown.map(finish => {
        const on = finish.id === active.id;
        return <img key={finish.id} data-active={on} src={productCutout(id, finish.id)} srcSet={`${productCutout(id, finish.id, 'small')} 450w, ${productCutout(id, finish.id)} ${w}w`} sizes="(max-width: 700px) 70vw, 28vw" width={w} height={h} loading="lazy" alt={on ? `Sona ${products[id].name} in ${finish.name}` : ''} aria-hidden={on ? undefined : true} onError={() => setFailed(true)} />;
      })}
      {shown.length > 1 && <span className="finish-chip" aria-hidden="true"><i style={{ background: active.color }} /><span key={active.id}>{active.name}</span></span>}
    </>}</div>;
}

export function Collection() {
  return <section className="lineup" id="collection" aria-labelledby="collection-heading" tabIndex={-1}>
    <div className="lineup__head" data-reveal="story">
      <h2 id="collection-heading">Pick your<br /><span>noise.</span></h2>
      <p>Over-ear, in-ear and at home. Three loud colors, three finishes each, zero beige.</p>
    </div>
    <div className="lineup__grid">{productIds.map((id, i) => {
      const item = products[id];
      return <article key={id} className={`card card--${id}`} style={{ ['--c' as string]: item.color, ['--on' as string]: item.on }} data-reveal="image">
        <Link className="card__link" to={productUrl(id)} aria-label={`Shop ${item.name}, ${item.type}, ${money(item.price)}`}>
          <span className="card__num" aria-hidden="true">{item.number}</span>
          <Cutout id={id} cycle period={[3600, 3200, 4300][i]} />
          <span className="card__price" aria-hidden="true">{money(item.price)}</span>
          <Spark className="card__spark" />
        </Link>
        <div className="card__foot"><h3><Link to={productUrl(id)}>{item.name}</Link></h3><p className="card__type">{item.type}</p><p className="card__shout">{item.shout}</p></div>
      </article>;
    })}</div>
    <div className="cta-band" data-reveal="story"><p>Can’t pick?<br /><span>Line them up.</span></p><Link to="/compare" className="button button--ink">Compare all three <span aria-hidden="true">↗</span></Link></div>
  </section>;
}

const comparisonRows = [
  { label: 'Form', key: 'form' },
  { label: 'Made for', key: 'setting' },
  { label: 'Portability', key: 'portability' },
] as const;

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
    <p className="compare__status" role="status">{selected.length ? `${selected.length} ${selected.length === 1 ? 'product' : 'products'} selected.` : 'Choose a product above to begin comparing.'}</p>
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
