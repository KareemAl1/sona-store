import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useNavigationType, useSearchParams } from 'react-router';
import { arc, cutoutSize, finishName, finishes, MAX_QUANTITY, money, productCutout, productFromPath, productIds, products, productUrl, resolveFinish } from './catalog';
import type { Finish, ProductId } from './catalog';
import { useCart } from './cart/CartProvider';
import { useReducedMotion } from './useReducedMotion';
import { bagNote, pieces, subtotalLabel, variantKey } from './cart/model';
import type { CartLine } from './cart/model';
import { ProductGallery } from './ProductGallery';
import { useBagInspection } from './useBagInspection';
import { Collection, ComparisonPage, NextProduct } from './Collection';
import { useEditorialMotion } from './useEditorialMotion';
import { Marquee, usePointerDrift } from './Poster';

const UNDO_MS = 6000;
// A quiet line under Add to bag when this product is already in the bag, so a
// second click is a choice and not an accident. It steps aside while the
// "added" confirmation is showing so the two never say the same thing twice.
function BagNote({ text, hidden }: { text: string | null; hidden: boolean }) {
  if (!text || hidden) return null;
  return <p className="bag-note"><span className="bag-note__dot" aria-hidden="true" />{text}</p>;
}

const scrollPositions = new Map<string, number>();
const overlayKeys = new Set<string>();

// A small dot in the chosen finish arcs from the button into the bag, so the
// count changing has a cause you can see. Skipped with reduced motion.
function flyToBag(from: Element | null, color: string) {
  const bag = document.querySelector('.bag-toggle');
  if (!from || !bag || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const a = from.getBoundingClientRect(), b = bag.getBoundingClientRect();
  if (!b.width) return;
  const x0 = a.left + a.width / 2, y0 = a.top + a.height / 2;
  const x1 = b.left + b.width / 2, y1 = b.top + b.height / 2;
  // Swing out toward the bag first, then rise into it, staying on screen.
  const cx = x0 + (x1 - x0) * 0.85, cy = Math.max(24, y0 - (y0 - y1) * 0.15 - 60);
  const dot = document.createElement('span');
  dot.className = 'bag-flight';
  dot.style.background = color;
  document.body.appendChild(dot);
  const frames: Keyframe[] = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12, u = 1 - t;
    const x = u * u * x0 + 2 * u * t * cx + t * t * x1;
    const y = u * u * y0 + 2 * u * t * cy + t * t * y1;
    frames.push({ transform: `translate(${x - 9}px, ${y - 9}px) scale(${1 - t * 0.45})`, opacity: t > 0.92 ? 0 : 1 });
  }
  const flight = dot.animate(frames, { duration: 720, easing: "cubic-bezier(.33,0,.25,1)" });
  flight.onfinish = () => {
    dot.remove();
    bag.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.08)' }, { transform: 'scale(1)' }], { duration: 320, easing: 'cubic-bezier(.22,1,.36,1)' });
  };
}

export function App() {
  useBagInspection();
  const location = useLocation();
  const navigationType = useNavigationType();
  const editorial = useEditorialMotion(location.pathname);
  const drift = usePointerDrift<HTMLElement>();
  const pdpDrift = usePointerDrift<HTMLElement>();
  const [heroFinish, setHeroFinish] = useState<Finish>('graphite');
  const navigate = useNavigate();
  const [search, setSearch] = useSearchParams();
  const product = productFromPath(location.pathname);
  const item = product ?? arc;
  const home = location.pathname === '/';
  const comparing = location.pathname === '/compare';
  const finish = product ? resolveFinish(search.get('finish')) : 'pearl';
  const bagOpen = search.get('cart') === 'open';
  const cart = useCart();
  const dialog = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const openerPath = useRef(location.pathname);
  const priorRoute = useRef<typeof location | null>(null);
  const backdropPressed = useRef(false);
  const [confirmation, setConfirmation] = useState<{ productId: ProductId; finish: Finish; full: boolean } | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  // Bumped on every successful add so the button can replay its confirmation.
  const [addedTick, setAddedTick] = useState(0);
  const [justAdded, setJustAdded] = useState(false);
  // The last line taken out of the bag, offered back for a few seconds.
  const [undo, setUndo] = useState<{ line: CartLine; index: number; id: number } | null>(null);

  useEffect(() => {
    if (!undo) return;
    const timer = window.setTimeout(() => setUndo(null), UNDO_MS);
    return () => window.clearTimeout(timer);
  }, [undo]);

  useEffect(() => { if (!bagOpen) setUndo(null); }, [bagOpen]);

  useEffect(() => {
    if (addedTick === 0) return;
    setJustAdded(true);
    const timer = window.setTimeout(() => setJustAdded(false), 1600);
    return () => window.clearTimeout(timer);
  }, [addedTick]);

  useEffect(() => {
    const previous = window.history.scrollRestoration;
    window.history.scrollRestoration = 'manual';
    return () => { window.history.scrollRestoration = previous; };
  }, []);

  // Explicit collection links target the section. History restores the visited
  // position instead; changing only a cart/finish query never retargets focus.
  useLayoutEffect(() => {
    const previous = priorRoute.current;
    priorRoute.current = location;
    const pathChanged = previous !== null && previous.pathname !== location.pathname;
    const hashChanged = previous !== null && previous.hash !== location.hash;
    const restoreHashPosition = hashChanged && navigationType === 'POP' && scrollPositions.has(location.key);
    const repeatedLink = previous !== null && previous.key !== location.key && previous.search === location.search;
    const collectionRequested = home && location.hash === '#collection'
      && (previous === null || (navigationType !== 'POP' && (pathChanged || hashChanged || repeatedLink)));
    let focusRequest: number | undefined;
    if (collectionRequested) {
      const collection = document.getElementById('collection');
      collection?.scrollIntoView({ behavior: 'instant' });
      if (!bagOpen) collection?.focus({ preventScroll: true });
    } else if (pathChanged || restoreHashPosition) {
      const top = navigationType === 'POP' ? scrollPositions.get(location.key) ?? 0 : 0;
      window.scrollTo({ top, behavior: 'instant' });
      // Let the modal close first; a heading behind an open dialog is inert.
      if (!bagOpen && (pathChanged || !location.hash)) focusRequest = requestAnimationFrame(() => heading.current?.focus({ preventScroll: true }));
    }
    if (pathChanged) {
      setConfirmation(null);
      setDetailsOpen(false);
    }
    // Record while this route is still on screen. Cleanup runs after React has
    // replaced its DOM, when a shorter destination may already clamp scrollY.
    const rememberPosition = () => { scrollPositions.set(location.key, window.scrollY); };
    rememberPosition();
    window.addEventListener('scroll', rememberPosition, { passive: true });
    return () => {
      if (focusRequest !== undefined) cancelAnimationFrame(focusRequest);
      window.removeEventListener('scroll', rememberPosition);
    };
  }, [location.key, location.pathname, location.hash, location.search, navigationType]);

  useEffect(() => {
    document.title = product ? `${product.name} in ${finishName(finish)} — Sona` : home ? 'Sona — The Listening Room' : comparing ? 'Compare the collection — Sona' : 'Page not found — Sona';
  }, [product, home, comparing, finish]);

  useEffect(() => { setConfirmation(current => current?.finish === finish && current.productId === product?.id ? current : null); }, [finish, product]);
  useEffect(() => { setJustAdded(false); }, [finish, product]);

  // A tab-local key makes Close history-safe even after reload or on a directly opened URL.
  useEffect(() => {
    if (bagOpen && location.state?.sonaCartOrigin && location.state.sonaCartOrigin === opener.current?.dataset.cartOrigin) overlayKeys.add(location.key);
  }, [bagOpen, location.key, location.state]);

  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (bagOpen) {
      if (!element.open) element.showModal();
      document.body.style.overflow = 'hidden';
      closeButton.current?.focus();
    } else if (!bagOpen && element.open) {
      element.close();
      document.body.style.overflow = '';
      if (opener.current?.isConnected && openerPath.current === location.pathname) opener.current.focus({ preventScroll: true });
      else heading.current?.focus({ preventScroll: true });
    }
    return () => { document.body.style.overflow = ''; };
  }, [bagOpen]);

  function openBag() {
    if (bagOpen) return;
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    openerPath.current = location.pathname;
    const params = new URLSearchParams(search);
    params.set('cart', 'open');
    if (opener.current) opener.current.dataset.cartOrigin = location.key;
    navigate({ pathname: location.pathname, search: params.toString(), hash: location.hash }, { state: { sonaCartOrigin: location.key } });
  }

  function closeBag() {
    if (overlayKeys.has(location.key)) navigate(-1);
    else {
      const params = new URLSearchParams(search);
      params.delete('cart');
      navigate({ pathname: location.pathname, search: params.toString(), hash: location.hash }, { replace: true, state: null });
    }
  }

  function chooseFinish(next: Finish) {
    const params = new URLSearchParams(window.location.search);
    if (next === resolveFinish(params.get('finish'))) return;
    params.set('finish', next);
    setConfirmation(null);
    setSearch(params); // One intentional history entry per selection; Back restores the prior finish.
  }

  function addToBag() {
    // History updates synchronously, even if a router render is still pending.
    const chosenProduct = productFromPath(window.location.pathname);
    if (!chosenProduct) return;
    const chosen = resolveFinish(new URLSearchParams(window.location.search).get('finish'));
    const full = cart.lines.some(line => line.productId === chosenProduct.id && line.finish === chosen && line.quantity === MAX_QUANTITY);
    cart.dispatch({ type: 'add', productId: chosenProduct.id, finish: chosen });
    setConfirmation({ productId: chosenProduct.id, finish: chosen, full });
    if (!full) {
      setAddedTick(tick => tick + 1);
      flyToBag(document.activeElement?.closest('button') ?? document.querySelector('.add-button'), finishes.find(f => f.id === chosen)?.color ?? '#dcdad2');
    }
  }

  function removeLine(productId: ProductId, target: Finish) {
    const index = cart.lines.findIndex(line => line.productId === productId && line.finish === target);
    const nextLine = cart.lines[index + 1] ?? cart.lines[index - 1];
    if (index >= 0) setUndo({ line: { ...cart.lines[index] }, index, id: Date.now() });
    cart.dispatch({ type: 'remove', productId, finish: target });
    requestAnimationFrame(() => {
      const next = nextLine ? dialog.current?.querySelector<HTMLButtonElement>(`[data-remove="${variantKey(nextLine.productId, nextLine.finish)}"]`) : dialog.current?.querySelector<HTMLButtonElement>('.empty-bag__action');
      (next ?? closeButton.current)?.focus();
    });
  }

  function undoRemove() {
    if (!undo) return;
    const { line, index } = undo;
    cart.dispatch({ type: 'restore', line, index });
    setUndo(null);
    // Land back on the line that just came back.
    requestAnimationFrame(() => dialog.current?.querySelector<HTMLButtonElement>(`[data-remove="${variantKey(line.productId, line.finish)}"]`)?.focus());
  }

  function containDialogFocus(event: React.KeyboardEvent<HTMLDialogElement>) {
    if (event.key !== 'Tab') return;
    const controls = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')).filter(control => control.offsetParent !== null);
    const first = controls[0], last = controls[controls.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
  }

  function isBackdrop(event: React.PointerEvent<HTMLDialogElement> | React.MouseEvent<HTMLDialogElement>) {
    if (event.target !== dialog.current || !dialog.current) return false;
    const rect = dialog.current.getBoundingClientRect();
    return event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom;
  }

  const notice = confirmation && <div className="add-confirmation"><span>{confirmation.full ? 'Maximum quantity reached.' : `${products[confirmation.productId].name} in ${finishName(confirmation.finish)} added.`}</span><button className="text-button" onClick={openBag}>View bag</button></div>;
  const tint = { ['--c' as string]: item.color, ['--on' as string]: item.on };

  return <>
    <div className="reading-progress" ref={editorial.progress} aria-hidden="true" />
    <a className="skip-link" href="#main">Skip to content</a>
    <header className="site-header"><div className="site-header__inner">
      <Link className="wordmark" to="/" aria-label="Sona home">Sona</Link>
      <nav aria-label="Main navigation"><Link className="shop-link" to="/#collection" aria-current={home ? 'page' : undefined}>Collection</Link><Link className="shop-link" to="/compare" aria-current={comparing ? 'page' : undefined}>Compare</Link><button className="bag-toggle" onClick={openBag} aria-label={`Open bag, ${pieces(cart.count)}`} aria-haspopup="dialog">Bag <span key={cart.count} aria-hidden="true">{cart.count}</span></button></nav>
    </div></header>

    {product && <div className="mobile-purchase" style={tint}><div><span>{item.name} / {finishName(finish)}</span><span>{money(item.price)} <span className="price-note">concept</span></span></div><div className="mobile-purchase__actions">{confirmation && <button className="text-button" onClick={openBag}>View bag</button>}<button className="button button--compact" onClick={addToBag}>{confirmation ? 'Add another' : 'Add to bag'}</button></div></div>}

    <main id="main" className="site-main" ref={editorial.surface} tabIndex={-1}>
      {home ? <>
        <section className="hero" ref={drift} aria-label="Introducing Arc">
          <div className="hero__col hero__col--l"><p className="label">Issue 03 / Listening</p><p>New sounds for quiet rooms. Three listening objects, cut from one idea.</p><p className="hero__links">{productIds.map((id, i) => <span key={id}><Link to={productUrl(id)}>{products[id].name}</Link>{i < 2 ? ', ' : ''}</span>)}</p></div>
          <div className="hero__col hero__col--r"><p className="label">Arc / {finishName(heroFinish)}</p><p>Over-ear headphones<br />{money(arc.price)} concept price</p>
            <div className="hero__try" role="group" aria-label="Try Arc in a finish">{finishes.map(f => <button key={f.id} type="button" aria-pressed={f.id === heroFinish} onClick={() => setHeroFinish(f.id)}><i style={{ background: f.color }} aria-hidden="true" />{f.name}</button>)}</div>
            <Link className="hero__cta" to={`/products/arc?finish=${heroFinish}`}>Shop the look <span aria-hidden="true">→</span></Link></div>
          <div className="hero__product">
            {finishes.map(f => <img key={f.id} className="hero__shot" data-active={f.id === heroFinish} src={productCutout('arc', f.id)} srcSet={`${productCutout('arc', f.id, 'small')} 450w, ${productCutout('arc', f.id)} 554w`} sizes="(max-width: 700px) 70vw, 34vw" width={cutoutSize.arc[0]} height={cutoutSize.arc[1]} alt={f.id === heroFinish ? `Sona Arc headphones in ${f.name}` : ''} aria-hidden={f.id !== heroFinish} fetchPriority={f.id === 'graphite' ? 'high' : 'low'} />)}
          </div>
          <h1 className="hero__word" ref={heading} tabIndex={-1}><span className="sr-only">Sona. Make room for listening.</span><span className="hero__letters" aria-hidden="true">{'SONA'.split('').map((letter, i) => <span key={i} style={{ ['--i' as string]: i }}>{letter}</span>)}</span></h1>
        </section>
        <div className="bands"><Marquee words={['Arc / Over-ear', 'Dot / In-ear', 'Room / At home', 'Pearl, Graphite, Fig', 'Issue 03']} className="marquee--line" /></div>
        <Collection />
      </> : product ? <>
        <section className="pdp" style={tint} ref={pdpDrift} aria-label={`Shop ${item.name}`}>
          <ProductGallery key={item.id} item={item} finish={finish} product />
          <div className="panel">
            <Link className="back-link" to="/#collection">← Back to the collection</Link>
            <nav className="product-navigation" aria-label="Products">{productIds.map(id => <Link key={id} to={productUrl(id)} aria-current={item.id === id ? 'page' : undefined} style={{ ['--c' as string]: products[id].color, ['--on' as string]: products[id].on }}>{products[id].name}</Link>)}</nav>
            <div className="product-title"><h1 ref={heading} tabIndex={-1}>{item.name}</h1><div className="product-price"><span>{money(item.price)}</span><span>Concept price</span></div></div>
            <p className="product-type">{item.type}</p>
            <p className="product-shout">{item.shout}</p>
            <p className="product-description">{item.description}</p>
            <fieldset className="finish-picker"><legend>Finish <strong>{finishName(finish)}</strong></legend><div className="finish-options">{finishes.map(f => <label className="finish-option" key={f.id}><input type="radio" name="finish" value={f.id} checked={finish === f.id} onChange={() => chooseFinish(f.id)} /><span className="finish-swatch" style={{ backgroundColor: f.color }} aria-hidden="true" /><span>{f.name}</span></label>)}</div></fieldset>
            <div className="purchase-block"><button className={`button button--wide add-button${justAdded ? ' add-button--added' : ''}`} onClick={addToBag}><span className="add-button__label"><span key={`${addedTick}-${justAdded}`} className={`add-button__text${addedTick ? ' add-button__text--animate' : ''}`}>{justAdded ? <><svg className="add-button__check" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3.2 3L13 4.5" /></svg>Added</> : 'Add to bag'}</span></span><span>{money(item.price)}</span></button><div className="confirmation-space">{notice}</div><BagNote text={bagNote(cart.lines, item.id, finish)} hidden={Boolean(confirmation)} /><StorageNotice status={cart.status} /></div>
            <Link className="compare-product" to={`/compare?items=${item.id}`}>Compare {item.name} with the others ↗</Link>
          </div>
        </section>
        <div className="bands"><Marquee words={[item.name, item.type, 'Pearl', 'Graphite', 'Fig']} className="marquee--ink" /></div>
      </> : null}
      {home || product ? <>
        <section className="closeup" aria-labelledby="material-heading" style={tint}>
          <figure data-reveal="image"><img src={`/images/${item.id}-detail.webp`} width="1100" height="786" loading="lazy" alt={item.detailAlt} /><figcaption>{item.name} / up close</figcaption></figure>
          <div className="closeup__copy" data-reveal="story"><p className="label">The details / {item.name}</p><h2 id="material-heading">{item.id === 'arc' ? <>A closer look at the everyday.</> : item.detailTitle}</h2><p>{item.detailCopy}</p><p className="secondary-note">Original fictional product study.</p></div>
        </section>
        {product && <section className="design-details"><button aria-expanded={detailsOpen} aria-controls="design-details-content" onClick={() => setDetailsOpen(!detailsOpen)}><span>Design details</span><span aria-hidden="true">{detailsOpen ? '−' : '+'}</span></button><div id="design-details-content" hidden={!detailsOpen}><p>{item.design} Choose Pearl, Graphite, or Fig; each finish shares the same original form.</p><p>This is a fictional design study. The price is illustrative; no audio performance, battery life, or manufacturing claims are made.</p></div></section>}
        {product && <NextProduct current={item.id} finish={finish} />}
      </> : comparing ? <ComparisonPage headingRef={heading} /> : <section className="not-found"><h1 ref={heading} tabIndex={-1}>Oops.</h1><p>This page went quiet. The collection is a good place to start.</p><Link className="button" to="/#collection">Back to the collection <span aria-hidden="true">↗</span></Link></section>}
    </main>
    <footer className="site-footer"><p className="site-footer__big" aria-hidden="true">Sona</p><div className="site-footer__row"><NowPlaying /><p>Fictional products. Portfolio concept. No payments.</p></div></footer>

    <dialog className="cart-dialog" ref={dialog} aria-labelledby="cart-heading" onKeyDown={containDialogFocus} onCancel={event => { event.preventDefault(); closeBag(); }} onPointerDown={event => { backdropPressed.current = event.button === 0 && isBackdrop(event); }} onPointerCancel={() => { backdropPressed.current = false; }} onClick={event => { const dismiss = backdropPressed.current && isBackdrop(event); backdropPressed.current = false; if (dismiss) closeBag(); }}>
      <div className="cart-header"><h2 id="cart-heading">Bag ({cart.count})</h2><button className="text-button cart-close" ref={closeButton} onClick={closeBag} aria-label="Close bag">Close <span aria-hidden="true">×</span></button></div>
      <div className="cart-content"><StorageNotice status={cart.status} />
        {undo && <div className="cart-undo" key={undo.id}><span>{products[undo.line.productId].name} in {finishName(undo.line.finish)} removed.</span><button className="text-button" onClick={undoRemove} aria-label={`Undo removing ${products[undo.line.productId].name} in ${finishName(undo.line.finish)}`}>Undo</button><i className="cart-undo__time" aria-hidden="true" /></div>}
        {cart.lines.length ? <><ul className="cart-lines">{cart.lines.map(line => <li className="cart-line" key={variantKey(line.productId, line.finish)} data-variant={variantKey(line.productId, line.finish)}>
          <Link className="cart-line__image" to={productUrl(line.productId, line.finish)} tabIndex={-1} aria-hidden="true"><img src={productCutout(line.productId, line.finish, 'small')} width={cutoutSize[line.productId][0]} height={cutoutSize[line.productId][1]} alt="" /></Link>
          <div className="cart-line__details"><div className="cart-line__title"><h3><Link className="cart-line__link" to={productUrl(line.productId, line.finish)} aria-label={`${products[line.productId].name} in ${finishName(line.finish)}, view product`}>{products[line.productId].name}</Link></h3><span>{money(products[line.productId].price * line.quantity)}</span></div><p>{finishName(line.finish)}{line.quantity > 1 && <span className="cart-line__each"> · {money(products[line.productId].price)} each</span>}</p><div className="quantity-controls"><div className="quantity-stepper"><button onClick={() => cart.dispatch({ type: 'decrease', productId: line.productId, finish: line.finish })} disabled={line.quantity === 1} aria-label={`Decrease ${products[line.productId].name} ${finishName(line.finish)} quantity`}>−</button><span className="quantity-value"><span className="sr-only">Quantity </span>{line.quantity}</span><button onClick={() => cart.dispatch({ type: 'increase', productId: line.productId, finish: line.finish })} disabled={line.quantity === MAX_QUANTITY} aria-label={`Increase ${products[line.productId].name} ${finishName(line.finish)} quantity`}>+</button></div><button className="text-button remove-item" data-remove={variantKey(line.productId, line.finish)} onClick={() => removeLine(line.productId, line.finish)} aria-label={`Remove ${products[line.productId].name} in ${finishName(line.finish)}`}>Remove</button></div>{line.quantity === MAX_QUANTITY && <p className="quantity-limit">Maximum {MAX_QUANTITY} per finish.</p>}</div>
        </li>)}</ul><div className="cart-summary"><div className="subtotal"><span>{subtotalLabel(cart.lines)}</span><strong>{money(cart.total)}</strong></div><p>Fictional products and prices.<br />This portfolio concept does not take orders or payments.</p><button className="button button--wide" onClick={closeBag}>Keep looking <span aria-hidden="true">↗</span></button></div></> : <div className="empty-bag"><h3>Nothing in<br />here yet.</h3><p>Your bag is empty.</p><button className="button button--wide empty-bag__action" onClick={() => { if (product) closeBag(); else navigate('/products/arc?finish=pearl'); }}>Shop {item.name} <span aria-hidden="true">↗</span></button><p className="secondary-note">Fictional products. No payments.</p></div>}
      </div>
      <p className="sr-only" aria-live="polite" aria-atomic="true">{cart.announcement}</p>
    </dialog>
    <p className="sr-only" role="status" aria-live={bagOpen ? 'off' : 'polite'} aria-atomic="true">{cart.announcement}</p>
  </>;
}

// The listening room always has something on: a small equalizer and a track
// title that changes every few seconds. Purely decorative, so it is hidden from
// screen readers and stays still with reduced motion.
const ROOM_TRACKS = ['Quiet Hours, side A', 'Fig Season', 'Low Tide (room mix)', 'Pearl, slowly', 'Room Tone No. 3'];

function NowPlaying() {
  const reduced = useReducedMotion();
  const [index, setIndex] = useState(0);
  // Resting the pointer on it holds the current track so you can read it.
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (reduced || held) return;
    const id = window.setInterval(() => setIndex(i => (i + 1) % ROOM_TRACKS.length), 6000);
    return () => window.clearInterval(id);
  }, [reduced, held]);
  return <p className={`now-playing${held ? ' is-held' : ''}`} aria-hidden="true" onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)}><span className="now-playing__bars"><i /><i /><i /><i /></span><span className="now-playing__label">Now playing in the listening room</span><span className="now-playing__track" key={index}>{ROOM_TRACKS[index]}</span></p>;
}

function StorageNotice({ status }: { status: 'available' | 'unavailable' | 'recovered' }) {
  if (status === 'available') return null;
  return <p className="storage-notice" role="status">{status === 'unavailable' ? 'Your bag works for this visit. This browser isn’t allowing it to be saved, so it may reset after a reload.' : 'Some saved bag data couldn’t be restored. Your available items are shown.'}</p>;
}
