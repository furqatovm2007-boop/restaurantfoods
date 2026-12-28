import { Canvas } from '@react-three/fiber';
import { lowEndDevice } from '../shared/device';
import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type KeyboardEvent, type Ref } from 'react';
import { BookScene } from './BookScene';
import { resolveLabels } from './labels';
import { buildBook, pagesAtSpread, spreadForPage } from './layout';
import { ImageCache } from './page-canvas';
import { usePageSound } from './use-page-sound';
import type { BookLabels, BookPage, HotspotAction, MenuBookData, MenuDish } from './types';

export interface MenuBook3DProps {
  data: MenuBookData;
  lang?: string;
  labels?: Partial<BookLabels>;
  /** Called by the explicit "Add to cart" control only. Return false when the cart rejected it. */
  onAddToCart?: (dish: MenuDish, quantity: number) => boolean | void;
  /**
   * Cart mode: − / + on the page change the cart by one (no "Add to cart" button). `at` is the tapped
   * screen point for the flight animation. Return false when the cart rejected the change.
   */
  onCartChange?: (dish: MenuDish, delta: 1 | -1, at: { x: number; y: number } | null) => boolean | void;
  /** How many of a dish are in the cart now (cart mode). */
  cartQuantity?: (dishId: string) => number;
  soundSrc?: string;
  /** Open straight to the contents instead of showing the closed cover. */
  initiallyOpen?: boolean;
  ref?: Ref<MenuBook3DHandle>;
  className?: string;
  /** Fill the parent height (full-screen overlay) instead of using a fixed responsive height. */
  fill?: boolean;
  /** The dish the book will be opened on (its pages are prepared first); without it the contents. */
  firstDishId?: string;
  /** The book is drawn and opening it will not stall. */
  onReady?: () => void;
}

/** Imperative controls for hosts such as the AI assistant. */
export interface MenuBook3DHandle {
  /** Turns to the page listing the dish. Returns false when it is not in this menu. */
  reveal: (dishId: string) => boolean;
  open: () => void;
  close: () => void;
}

const MAX_QTY = 20;
const NARROW_BREAKPOINT = 640;

function useElementWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(el.getBoundingClientRect().width);
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(() => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const query = matchMedia('(prefers-reduced-motion: reduce)');
    const change = () => setReduced(query.matches);
    query.addEventListener('change', change);
    return () => query.removeEventListener('change', change);
  }, []);
  return reduced;
}

const isReadable = (page: BookPage | null) =>
  !!page && page.content.kind !== 'endpaper' && page.content.kind !== 'cover' && page.content.kind !== 'back-cover';

const ZOOMS = [1, 1.5, 2, 2.5, 3];

export function MenuBook3D({ data, lang, labels: labelOverrides, onAddToCart, onCartChange, cartQuantity, soundSrc, initiallyOpen = false, className = '', fill = false, firstDishId, onReady, ref }: MenuBook3DProps) {
  const labels = useMemo(() => resolveLabels(lang, labelOverrides), [lang, labelOverrides]);
  const { pages, sheets, toc } = useMemo(() => buildBook(data), [data]);
  const dishes = useMemo(() => new Map(data.chapters.flatMap((c) => c.dishes.map((d) => [d.id, d] as const))), [data]);
  const folioOf = useCallback((page: number) => pages[page]?.folio ?? null, [pages]);

  const [container, width] = useElementWidth<HTMLDivElement>();
  const narrow = width > 0 && width < NARROW_BREAKPOINT;
  const reducedMotion = useReducedMotion();
  // Phones: lower pixel ratio and no real-time shadows, so page turns stay at 60 fps.
  const [lite] = useState(lowEndDevice);
  const [touch] = useState(() => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches);
  const sound = usePageSound(soundSrc);

  const [spread, setSpread] = useState(initiallyOpen ? 1 : 0);
  const [focus, setFocus] = useState<'left' | 'right'>('right');
  // The chapter picked last: with two chapters on the open spread its button is the lit one.
  const [chosen, setChosen] = useState<string | null>(null);
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const cartMode = !!onCartChange;
  // Cart mode shows what is in the cart; re-read after every change (the cart can also change elsewhere).
  const readCartQty = useCallback(() => Object.fromEntries([...dishes.keys()].map((id) => [id, cartQuantity?.(id) ?? 0])), [dishes, cartQuantity]);
  const [cartQty, setCartQty] = useState<Record<string, number>>(readCartQty);
  const [zoom, setZoom] = useState(1);
  const zoomBy = useCallback((step: number) => setZoom((z) => ZOOMS[Math.max(0, Math.min(ZOOMS.length - 1, ZOOMS.indexOf(z) + step))] ?? 1), []);
  const [flashed, setFlashed] = useState<ReadonlySet<string>>(() => new Set());
  const [assetsVersion, setAssetsVersion] = useState(0);
  const [imageTick, setImageTick] = useState(0);
  const images = useMemo(() => new ImageCache(), []);
  const last = sheets.length;
  const open = spread > 0 && spread < last;
  const { left, right } = pagesAtSpread(spread, sheets);

  const [assetsReady, setAssetsReady] = useState(false);
  const firstSpread = useMemo(() => {
    const page = firstDishId ? pages.find((p) => p.content.kind === 'dishes' && p.content.dishes.some((d) => d.id === firstDishId)) : null;
    return page ? spreadForPage(page.index) : 1;
  }, [pages, firstDishId]);

  // The book font and the photos of the first pages are awaited before anything is painted, but not for long:
  // whatever comes later repaints its own pages.
  useEffect(() => {
    let alive = true;
    // Photos arrive in a burst: repaint once for the whole burst, not once per photo.
    let timer = 0;
    let painted = false;
    const unsubscribe = images.subscribe(() => {
      if (!painted) return;
      clearTimeout(timer);
      timer = window.setTimeout(() => alive && setImageTick((v) => v + 1), 250);
    });
    const start = () => {
      if (!alive || painted) return;
      painted = true;
      setAssetsReady(true);
      // The other photos are asked for at once, so they arrive as one burst (not page by page while turning).
      for (const c of data.chapters) for (const d of c.dishes) images.get(d.image);
    };
    const near = [sheets[firstSpread - 1]?.back, sheets[firstSpread]?.front, sheets[firstSpread]?.back].flatMap((p) => (p?.content.kind === 'dishes' ? p.content.dishes.map((d) => d.image) : []));
    const fonts = Promise.all([document.fonts?.load('400 32px RFBook'), document.fonts?.load('italic 32px RFBook')]).then(
      () => alive && painted && setAssetsVersion((v) => v + 1),
      () => {},
    );
    Promise.all([fonts, images.settle(near)]).then(start, start);
    const limit = window.setTimeout(start, 1500);
    return () => {
      alive = false;
      clearTimeout(timer);
      clearTimeout(limit);
      unsubscribe();
    };
  }, [images, data, sheets, firstSpread]);

  /** Moves to a spread and decides which half a phone should look at. */
  const turnTo = useCallback(
    (target: number, preferred?: 'left' | 'right') => {
      const next = Math.max(0, Math.min(last, target));
      const view = pagesAtSpread(next, sheets);
      if (next === spread) {
        // Already open here: a phone shows one page of the two, so look at the asked one.
        if (preferred && isReadable(view[preferred])) setFocus(preferred);
        return;
      }
      setFocus(preferred && (preferred === 'left' ? isReadable(view.left) : isReadable(view.right)) ? preferred : isReadable(view.left) && next > spread ? 'left' : 'right');
      setSpread(next);
      sound.play();
    },
    [last, spread, sheets, sound],
  );

  const goToPage = useCallback(
    (page: number) => {
      const target = pages[page]?.content;
      setChosen(target?.kind === 'dishes' ? target.chapter.key : null);
      turnTo(spreadForPage(page), page % 2 === 0 ? 'right' : 'left');
    },
    [turnTo, pages],
  );

  const next = useCallback(() => {
    if (narrow && open && focus === 'left' && isReadable(right)) return setFocus('right');
    turnTo(spread + 1);
  }, [narrow, open, focus, right, spread, turnTo]);

  const prev = useCallback(() => {
    if (narrow && open && focus === 'right' && isReadable(left)) return setFocus('left');
    turnTo(spread - 1, 'right');
  }, [narrow, open, focus, left, spread, turnTo]);

  // Tap zones: a short tap on the right half turns forward, on the left half back, at any
  // height. Drags (page curl), long presses and taps on menu buttons are left alone.
  const zoneTap = useRef<{ x: number; y: number; t: number; id: number } | null>(null);
  const hotspotAt = useRef(0);
  const markHotspot = useCallback(() => {
    hotspotAt.current = performance.now();
  }, []);
  const onZoneDown = (e: React.PointerEvent) => {
    zoneTap.current = e.isPrimary ? { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId } : null;
  };
  const onZoneUp = (e: React.PointerEvent) => {
    const tap = zoneTap.current;
    zoneTap.current = null;
    if (!tap || tap.id !== e.pointerId || Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 10 || performance.now() - tap.t > 450) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const forward = e.clientX > rect.left + rect.width / 2;
    // Zoomed in, a tap only presses buttons; drags pan the view.
    if (zoom > 1) return;
    // The scene's own pointerup (hotspots) runs after this one; decide once it has.
    window.setTimeout(() => {
      if (performance.now() - hotspotAt.current < 300) return;
      if (forward) next();
      else prev();
    }, 0);
  };

  const close = useCallback(() => {
    sound.stop();
    if (spread !== 0) {
      setSpread(0);
      sound.play();
    }
  }, [spread, sound]);

  const changeQty = useCallback((id: string, delta: number) => {
    setQuantities((q) => ({ ...q, [id]: Math.max(1, Math.min(MAX_QTY, (q[id] ?? 1) + delta)) }));
  }, []);

  const flashTimers = useRef(new Map<string, number>());
  useEffect(() => () => flashTimers.current.forEach((t) => clearTimeout(t)), []);
  const add = useCallback(
    (id: string) => {
      const dish = dishes.get(id);
      if (!dish?.available) return;
      if (onAddToCart?.(dish, quantities[id] ?? 1) === false) return;
      setFlashed((s) => new Set(s).add(id));
      clearTimeout(flashTimers.current.get(id));
      flashTimers.current.set(
        id,
        window.setTimeout(() => setFlashed((s) => {
          const copy = new Set(s);
          copy.delete(id);
          return copy;
        }), 1400),
      );
    },
    [dishes, onAddToCart, quantities],
  );

  useImperativeHandle(
    ref,
    () => ({
      reveal(dishId) {
        const page = pages.find((p) => p.content.kind === 'dishes' && p.content.dishes.some((d) => d.id === dishId));
        if (page) goToPage(page.index);
        return !!page;
      },
      open: () => turnTo(1, 'right'),
      close,
    }),
    [pages, goToPage, turnTo, close],
  );

  const cartStep = useCallback(
    (id: string, delta: 1 | -1, at: { x: number; y: number } | null) => {
      const dish = dishes.get(id);
      if (!dish?.available || !onCartChange) return;
      // Read the cart itself, not the last render: quick taps arrive before React re-renders.
      if (delta < 0 && !(cartQuantity?.(id) ?? 0)) return;
      if (onCartChange(dish, delta, at) === false) return;
      setCartQty(readCartQty());
    },
    [dishes, onCartChange, cartQuantity, readCartQty],
  );

  const onAction = useCallback(
    (action: HotspotAction, at?: { x: number; y: number }) => {
      if (action.type === 'open') turnTo(spread === last ? last - 1 : 1, 'right');
      else if (action.type === 'goto') goToPage(action.page);
      else if (action.type === 'qty' && cartMode) cartStep(action.dishId, action.delta, at ?? null);
      else if (action.type === 'qty') changeQty(action.dishId, action.delta);
      else add(action.dishId);
    },
    [turnTo, spread, last, goToPage, changeQty, add, cartMode, cartStep],
  );

  // Pinch with two fingers or Ctrl + wheel / trackpad pinch zooms the book.
  const pinch = useRef(new Map<number, { x: number; y: number }>());
  const pinchStart = useRef<{ distance: number; zoom: number } | null>(null);
  const trackPinch = (e: React.PointerEvent, phase: 'down' | 'move' | 'up') => {
    const points = pinch.current;
    if (phase === 'up') {
      points.delete(e.pointerId);
      if (points.size < 2) pinchStart.current = null;
      return;
    }
    if (phase === 'down' || points.has(e.pointerId)) points.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (points.size !== 2) return;
    const [a, b] = [...points.values()];
    const distance = Math.hypot(a.x - b.x, a.y - b.y);
    if (!pinchStart.current) pinchStart.current = { distance, zoom };
    else {
      const wanted = pinchStart.current.zoom * (distance / Math.max(1, pinchStart.current.distance));
      setZoom(Math.max(1, Math.min(3, Math.round(wanted * 4) / 4)));
    }
  };
  useEffect(() => {
    const el = container.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      setZoom((z) => Math.max(1, Math.min(3, Math.round((z - e.deltaY * 0.01) * 4) / 4)));
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, [container]);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.altKey || e.ctrlKey || e.metaKey || (e.target as HTMLElement).closest('button,input,select,textarea,a')) return;
    const keys: Record<string, () => void> = {
      ArrowRight: next,
      PageDown: next,
      ArrowLeft: prev,
      PageUp: prev,
      Home: () => turnTo(1, 'right'),
      End: () => turnTo(last - 1),
      Escape: close,
    };
    const action = keys[e.key];
    if (!action) return;
    e.preventDefault();
    action();
  };

  const visible = (narrow && open ? [focus === 'left' ? left : right] : [left, right]).filter(isReadable) as BookPage[];
  const folios = visible.map((p) => p.folio).filter((f): f is number => f !== null);
  const totalFolios = pages.filter((p) => p.folio !== null).length;
  const status = !open ? labels.hint : folios.length ? `${labels.page} ${folios.join('–')} ${labels.of} ${totalFolios}` : '';
  const inView = visible.flatMap((p) => (p.content.kind === 'dishes' ? [p.content.chapter.key] : []));
  const activeChapter = chosen && inView.includes(chosen) ? chosen : inView[0];
  // The lit button stays in sight while the pages are turned.
  const chips = useRef<HTMLElement>(null);
  useEffect(() => {
    const nav = chips.current;
    const chip = nav?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (nav && chip) nav.scrollTo({ left: chip.offsetLeft - (nav.clientWidth - chip.offsetWidth) / 2, behavior: reducedMotion ? 'auto' : 'smooth' });
  }, [activeChapter, spread, reducedMotion]);
  const visibleDishes = visible.flatMap((p) => (p.content.kind === 'dishes' ? p.content.dishes : []));

  const chip =
    'rf:shrink-0 rf:rounded-full rf:border rf:px-3.5 rf:py-1.5 rf:text-xs rf:font-medium rf:transition rf:focus-visible:outline-2 rf:focus-visible:outline-offset-2 rf:focus-visible:outline-blue';
  const control =
    'rf:inline-flex rf:min-h-11 rf:items-center rf:justify-center rf:gap-2 rf:rounded-xl rf:border rf:border-line rf:bg-panel/80 rf:px-4 rf:text-sm rf:text-text rf:backdrop-blur rf:transition rf:hover:border-teal/60 rf:hover:text-teal rf:disabled:pointer-events-none rf:disabled:opacity-35 rf:focus-visible:outline-2 rf:focus-visible:outline-offset-2 rf:focus-visible:outline-blue';

  return (
    <section
      className={`rf:relative rf:w-full rf:select-none rf:overflow-hidden rf:bg-[radial-gradient(ellipse_at_50%_0%,#1C1C1F_0%,#0B0B0C_70%)] rf:text-text ${fill ? 'rf:flex rf:h-full rf:flex-col' : 'rf:rounded-3xl rf:border rf:border-line'} ${className}`}
      aria-roledescription="3D menu book"
      aria-label={`${data.restaurantName} — ${labels.menu}`}
    >
      <nav ref={chips} className={`rf:relative rf:flex rf:items-center rf:gap-2 rf:overflow-x-auto rf:px-4 rf:pt-4 rf:pb-1 rf:[scrollbar-width:none] ${fill ? 'rf:mr-32' : ''}`} aria-label={labels.contents}>
        <button type="button" aria-pressed={spread === 1} className={`${chip} ${spread === 1 ? 'rf:border-teal rf:bg-teal rf:text-night' : 'rf:border-line rf:bg-transparent rf:text-text/80 rf:hover:border-teal/60'}`} onClick={() => turnTo(1, 'right')}>
          {labels.contents}
        </button>
        {toc.map((entry) => (
          <button
            key={entry.chapterKey}
            type="button"
            aria-pressed={activeChapter === entry.chapterKey}
            className={`${chip} ${activeChapter === entry.chapterKey ? 'rf:border-gold rf:bg-gold rf:text-night' : 'rf:border-line rf:bg-transparent rf:text-text/80 rf:hover:border-gold/60'}`}
            onClick={() => goToPage(entry.page)}
          >
            {entry.title} <span className="rf:opacity-60">{entry.count}</span>
          </button>
        ))}
      </nav>

      <div
        ref={container}
        tabIndex={0}
        onKeyDown={onKeyDown}
        onPointerDown={(e) => {
          trackPinch(e, 'down');
          onZoneDown(e);
        }}
        onPointerMove={(e) => trackPinch(e, 'move')}
        onPointerUp={(e) => {
          trackPinch(e, 'up');
          onZoneUp(e);
        }}
        onPointerCancel={(e) => trackPinch(e, 'up')}
        onContextMenu={(e) => e.preventDefault()}
        className={`rf-book-surface rf:relative rf:w-full ${fill ? 'rf:touch-none rf:min-h-0 rf:flex-1' : 'rf:touch-pan-y rf:h-[min(78vh,calc(100vw*1.45))] rf:sm:h-[min(78vh,620px)] rf:lg:h-[min(76vh,680px)]'} rf:outline-none rf:focus-visible:ring-2 rf:focus-visible:ring-inset rf:focus-visible:ring-blue/40`}
      >
        {width > 0 && (
          <Canvas
            // Measure the layout size: the overlay opens with a scale animation, and a measured
            // (transformed) size would leave the canvas smaller than its box for good.
            resize={{ offsetSize: true }}
            flat
            shadows={lite || touch ? false : 'percentage'}
            // Phones: a lighter canvas (lower pixel ratio, no MSAA) so turning pages stays smooth.
            dpr={touch ? [1, 1.25] : [1, 2]}
            frameloop="demand"
            camera={{ fov: 32, position: [0, 0, 4], near: 0.1, far: 20 }}
            gl={{ antialias: !touch, alpha: true, powerPreference: 'high-performance' }}
            aria-hidden="true"
            // Reading a shader's log back makes the browser finish compiling it on the spot.
            onCreated={({ gl }) => {
              gl.debug.checkShaderErrors = false;
            }}
          >
            <BookScene
              sheets={sheets}
              spread={spread}
              narrow={narrow}
              focus={focus}
              reducedMotion={reducedMotion}
              restaurantName={data.restaurantName}
              labels={labels}
              quantities={cartMode ? cartQty : quantities}
              cartMode={cartMode}
              zoom={zoom}
              flashed={flashed}
              images={images}
              assetsVersion={assetsVersion}
              imageTick={imageTick}
              folioOf={folioOf}
              assetsReady={assetsReady}
              firstSpread={firstSpread}
              onReady={onReady}
              onSpreadChange={(s) => turnTo(s, s < spread ? 'right' : undefined)}
              onAction={onAction}
              onHotspot={markHotspot}
            />
          </Canvas>
        )}
      </div>

      <div className="rf:flex rf:flex-wrap rf:items-center rf:justify-between rf:gap-2 rf:px-4 rf:pt-1 rf:pb-4">
        <button type="button" className={control} onClick={prev} disabled={spread === 0} aria-label={labels.prev}>
          <span aria-hidden="true">←</span>
          <span className="rf:hidden rf:sm:inline">{labels.prev}</span>
        </button>
        <p className="rf:order-first rf:m-0 rf:w-full rf:text-center rf:text-xs rf:tracking-wide rf:text-text/70 rf:sm:order-none rf:sm:w-auto" role="status" aria-live="polite">
          {status}
        </p>
        <div className="rf:flex rf:gap-2">
          <button type="button" className={control} onClick={() => zoomBy(-1)} disabled={zoom <= 1} aria-label={labels.zoomOut} title={labels.zoomOut}>
            <span aria-hidden="true">－</span>
          </button>
          <span className="rf:hidden rf:min-w-12 rf:items-center rf:justify-center rf:text-xs rf:text-text/70 rf:sm:inline-flex" aria-live="polite">
            {Math.round(zoom * 100)}%
          </span>
          <button type="button" className={control} onClick={() => zoomBy(1)} disabled={zoom >= 3} aria-label={labels.zoomIn} title={labels.zoomIn}>
            <span aria-hidden="true">＋</span>
          </button>
          <button type="button" className={control} onClick={sound.toggle} aria-pressed={sound.enabled} title={sound.enabled ? labels.soundOn : labels.soundOff}>
            <span aria-hidden="true">{sound.enabled ? '♫' : '♩'}</span>
            <span className="rf:sr-only">{sound.enabled ? labels.soundOn : labels.soundOff}</span>
          </button>
          {spread !== 0 && (
            <button type="button" className={`${control} rf:max-sm:hidden`} onClick={close}>
              {labels.close}
            </button>
          )}
        </div>
        <button type="button" className={control} onClick={spread === 0 ? () => turnTo(1, 'right') : next} disabled={spread === last} aria-label={spread === 0 ? labels.open : labels.next}>
          <span className="rf:hidden rf:sm:inline">{spread === 0 ? labels.open : labels.next}</span>
          <span aria-hidden="true">→</span>
        </button>
      </div>

      {/* Screen-reader mirror of the pages in view; the WebGL canvas itself is decorative. */}
      <div className="rf:sr-only">
        {visibleDishes.map((dish) => (
          <article key={dish.id} aria-label={dish.name}>
            <h4>{dish.name}</h4>
            <p>{dish.price}</p>
            {dish.description && <p>{dish.description}</p>}
            {dish.available && cartMode ? (
              <>
                <button type="button" onClick={(e) => cartStep(dish.id, -1, { x: e.clientX, y: e.clientY })}>−</button>
                <span>{cartQty[dish.id] ?? 0}</span>
                <button type="button" onClick={(e) => cartStep(dish.id, 1, { x: e.clientX, y: e.clientY })}>+</button>
              </>
            ) : dish.available ? (
              <>
                <button type="button" onClick={() => changeQty(dish.id, -1)}>−</button>
                <span>{quantities[dish.id] ?? 1}</span>
                <button type="button" onClick={() => changeQty(dish.id, 1)}>+</button>
                <button type="button" onClick={() => add(dish.id)}>{labels.add}</button>
              </>
            ) : (
              <p>{labels.unavailable}</p>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}

export default MenuBook3D;
