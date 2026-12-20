import * as React from "react";
import { LayoutGrid, ShoppingCart, UserRound, Palette } from "lucide-react";

import { Button } from "@/components/ui/button";
import { MusicButton } from "@/components/music";
import { seasonMessage, useSeason } from "@/lib/season";

import { InstagramIcon } from "@/components/icons";
import { FadeImage } from "@/components/fade-image";
import { Carousel, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious, type CarouselApi } from "@/components/ui/carousel";
import { DEFAULT_PAGES, type Work, igHandle, igUrl, isAuction, isVideo, photosOf, reduceMotion, text, workMedia } from "@/lib/shop";
import { cn } from "@/lib/utils";
import { useStore } from "@/store";

function CartButton({ className, label = false }: { className?: string; label?: boolean }) {
  const { cartEnabled, count, bump, openCart } = useStore();
  if (!cartEnabled) return null;
  return (
    <button
      type="button"
      onClick={() => openCart()}
      aria-label={count ? `Cart, ${count} item${count > 1 ? "s" : ""}` : "Cart"}
      className={cn("relative", className)}
    >
      <ShoppingCart key={bump} className={cn("size-5", bump > 0 && "bump")} strokeWidth={1.8} />
      {label && <span>Cart</span>}
      {count > 0 && (
        <span className="bg-primary text-primary-foreground absolute -top-1 -right-1 grid h-[18px] min-w-[18px] place-items-center rounded-full px-1 text-[11px] leading-none font-semibold">
          {count}
        </span>
      )}
    </button>
  );
}

export function SiteHeader() {
  const { shop } = useStore();
  const ig = igHandle(shop.artist);
  return (
    <header className="site-header sticky top-0 z-40 -mx-4 px-4 backdrop-blur-md sm:-mx-8 sm:px-8">
      <div className="mx-auto flex h-16 max-w-[1180px] items-center justify-between gap-2 sm:gap-4">
        <a href="#top" aria-label="Sruthi Arts, back to top" className="font-wordmark wordmark-strong text-foreground shrink-0 text-[0.9rem] tracking-[0.12em] no-underline min-[360px]:text-[1.05rem] min-[360px]:tracking-[0.2em] min-[400px]:text-lg sm:text-2xl sm:tracking-[0.28em]">
          <span aria-hidden="true"><span className="wm-spread">SRUTHI</span><span className="wordmark-dot wm-pop text-rose mx-1.5">·</span><span className="wm-spread wm-late">ARTS</span></span>
        </a>
        <nav aria-label="Main" className="flex items-center gap-1 text-sm sm:gap-2">
          <div className="hidden items-center gap-1 lg:flex">
            <Button asChild variant="ghost" size="sm"><a href="#about">About</a></Button>
            {(shop.pages?.works?.items || []).some((w) => w && (w.title || "").trim()) && <Button asChild variant="ghost" size="sm"><a href="#works">Works</a></Button>}
          </div>
          {/* Browse the shop + Follow on Instagram (moved up from the top section). Shorter labels on small screens. */}
          <Button asChild size="sm" className="h-8 rounded-full px-3 text-xs sm:h-9 sm:px-4 sm:text-sm">
            <a href="#gallery"><span className="sm:hidden">Shop</span><span className="hidden sm:inline">Browse the shop</span></a>
          </Button>
          {ig && (
            <Button asChild size="sm" variant="outline" className="size-8 rounded-full p-0 sm:h-9 sm:w-auto sm:px-4">
              <a href={igUrl(shop.artist)} target="_blank" rel="noopener" aria-label={`Follow @${ig} on Instagram`}><InstagramIcon /><span className="hidden sm:inline">Follow on Instagram</span></a>
            </Button>
          )}
          <MusicButton />
          <CartButton className="hover:bg-accent text-foreground grid size-10 place-items-center rounded-full transition" />
        </nav>
      </div>
    </header>
  );
}

// A small star slowly traces the headline one letter at a time: it fades in at the start of a letter, follows its
// shape once to the end with a soft gold trail, fades out, and moves on to the next letter, then loops. The letter shapes come from drawing the headline on a hidden
// canvas in the same font and following the outline of each letter. It pauses while the headline is off screen,
// and reduced-motion visitors see no star.
type Pt = { x: number; y: number };
function letterOutlines(mask: Uint8Array, W: number, H: number): Pt[][] {
  const seen = new Uint8Array(W * H);
  const at = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H && mask[y * W + x] === 1;
  const comps: { minX: number; start: number; size: number }[] = [];
  for (let i = 0; i < W * H; i++) {
    if (!mask[i] || seen[i]) continue;
    // Flood-fill one letter (or a letter part such as the dot of an i).
    let size = 0, minX = W, start = i;
    const stack = [i]; seen[i] = 1;
    while (stack.length) {
      const k = stack.pop() as number, x = k % W, y = (k / W) | 0;
      size++;
      if (x < minX) minX = x;
      if (y < ((start / W) | 0) || (y === ((start / W) | 0) && x < start % W)) start = k;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy, n = ny * W + nx;
        if (at(nx, ny) && !seen[n]) { seen[n] = 1; stack.push(n); }
      }
    }
    if (size > 6) comps.push({ minX, start, size });
  }
  comps.sort((a, b) => a.minX - b.minX);
  // Moore-neighbour tracing of each piece's outer edge, clockwise from its top-left pixel.
  const dirs = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
  return comps.map(({ start }) => {
    const sx = start % W, sy = (start / W) | 0;
    const out: Pt[] = [{ x: sx, y: sy }];
    let x = sx, y = sy, d = 6, guard = W * H;
    do {
      let moved = false;
      for (let t = 0; t < 8; t++) {
        const nd = (d + 6 + t) % 8, nx = x + dirs[nd][0], ny = y + dirs[nd][1];
        if (at(nx, ny)) { x = nx; y = ny; d = nd; moved = true; break; }
      }
      if (!moved) break;
      out.push({ x, y });
    } while ((x !== sx || y !== sy) && --guard > 0);
    // Keep every 2nd point and smooth the pixel steps.
    const thin = out.filter((_, k) => k % 2 === 0);
    return thin.map((_, k) => {
      let ax = 0, ay = 0, n = 0;
      for (let q = -2; q <= 2; q++) { const p = thin[(k + q + thin.length) % thin.length]; ax += p.x; ay += p.y; n++; }
      return { x: ax / n, y: ay / n };
    });
  }).filter((c) => c.length > 4);
}
function useStarTrace(h1: React.RefObject<HTMLHeadingElement | null>, key: string) {
  React.useEffect(() => {
    const el = h1.current;
    const host = el?.parentElement;
    if (!el || !host || reduceMotion()) return;
    let raf = 0, stop = false, visible = true;
    // One canvas over the headline draws the star and its soft fading trail.
    const cv = document.createElement("canvas");
    cv.className = "trace-canvas";
    cv.setAttribute("aria-hidden", "true");
    host.append(cv);
    const g = cv.getContext("2d");
    const MARGIN = 48;
    let letters: Pt[][] = [], fs = 40, dpr = 1;

    const build = () => {
      const cs = getComputedStyle(el);
      const range = document.createRange();
      range.selectNodeContents(el);
      const tops = new Set([...range.getClientRects()].map((r) => Math.round(r.top)));
      const tr = range.getBoundingClientRect(), hr = host.getBoundingClientRect();
      dpr = Math.min(2, window.devicePixelRatio || 1);
      // The canvas reaches MARGIN px past the headline on every side so the star's glow is never cut off.
      cv.width = Math.round((hr.width + MARGIN * 2) * dpr); cv.height = Math.round((hr.height + MARGIN * 2) * dpr);
      cv.style.width = `${hr.width + MARGIN * 2}px`; cv.style.height = `${hr.height + MARGIN * 2}px`;
      cv.style.left = `${-MARGIN}px`; cv.style.top = `${-MARGIN}px`;
      const W = Math.ceil(tr.width), H = Math.ceil(tr.height);
      letters = [];
      if (tops.size > 1 || W < 20 || H < 10) return; // wrapped headline: no star
      const off = document.createElement("canvas");
      off.width = W; off.height = H;
      const ctx = off.getContext("2d", { willReadFrequently: true });
      if (!ctx) return;
      const text = (el.textContent || "").replace(/\s+/g, " ").trim();
      ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      const m = ctx.measureText(text);
      const asc = m.fontBoundingBoxAscent || m.actualBoundingBoxAscent, desc = m.fontBoundingBoxDescent || m.actualBoundingBoxDescent;
      ctx.setTransform(W / Math.max(1, m.width), 0, 0, 1, 0, 0);
      ctx.fillText(text, 0, (H - (asc + desc)) / 2 + asc);
      const px = ctx.getImageData(0, 0, W, H).data, mask = new Uint8Array(W * H);
      for (let k = 0; k < W * H; k++) mask[k] = px[k * 4 + 3] > 110 ? 1 : 0;
      fs = parseFloat(cs.fontSize);
      const ox = tr.left - hr.left + MARGIN, oy = tr.top - hr.top + MARGIN;
      const minLen = fs * 0.6; // skip tiny pieces such as the dot on an i
      letters = letterOutlines(mask, W, H)
        .map((c) => c.map((p) => ({ x: p.x + ox, y: p.y + oy })))
        .filter((c) => c.length * 2 > minLen)
        .map((c) => {
          // Extra smoothing so the star glides rather than steps.
          return c.map((_, k) => {
            let ax = 0, ay = 0;
            for (let q = -4; q <= 4; q++) { const p = c[(k + q + c.length) % c.length]; ax += p.x; ay += p.y; }
            return { x: ax / 9, y: ay / 9 };
          });
        });
    };

    // Timeline: each letter fades in, is traced once from start to end, fades out, short pause, next letter.
    const FADE = 450, PAUSE = 350;
    let li = 0, t0 = 0, pathLen: number[] = [];
    const prep = () => {
      const c = letters[li];
      pathLen = [0];
      for (let k = 1; k < c.length; k++) pathLen.push(pathLen[k - 1] + Math.hypot(c[k].x - c[k - 1].x, c[k].y - c[k - 1].y));
    };
    const at = (c: Pt[], d: number) => {
      let lo = 0, hi = pathLen.length - 1;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (pathLen[mid] < d) lo = mid + 1; else hi = mid; }
      const k = Math.max(1, lo), a = c[k - 1], b = c[k], seg = pathLen[k] - pathLen[k - 1] || 1, t = (d - pathLen[k - 1]) / seg;
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    };
    const drawStar = (x: number, y: number, r: number, alpha: number, spin: number) => {
      if (!g) return;
      g.save();
      g.globalAlpha = alpha;
      const glow = g.createRadialGradient(x, y, 0, x, y, r * 3.2);
      glow.addColorStop(0, "rgba(255, 244, 214, .9)");
      glow.addColorStop(0.35, "rgba(240, 196, 110, .35)");
      glow.addColorStop(1, "rgba(240, 196, 110, 0)");
      g.fillStyle = glow;
      g.beginPath(); g.arc(x, y, r * 3.2, 0, Math.PI * 2); g.fill();
      g.translate(x, y); g.rotate(spin);
      g.fillStyle = "#fff8e6";
      g.beginPath();
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI) / 4, rr = k % 2 === 0 ? r : r * 0.28;
        g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      g.closePath(); g.fill();
      g.restore();
    };
    const frame = (now: number) => {
      if (stop) return;
      raf = requestAnimationFrame(frame);
      if (!g || !visible || !letters.length) { t0 = 0; return; }
      if (!t0) { t0 = now; prep(); }
      const c = letters[li % letters.length];
      const total = pathLen[pathLen.length - 1] || 1;
      const trace = Math.max(1800, Math.min(4200, (total / fs) * 520)); // slow and steady: ~2–4 s a letter
      const e = now - t0;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, cv.width, cv.height);
      if (e > trace + FADE * 2 + PAUSE) { li = (li + 1) % letters.length; t0 = now; prep(); return; }
      const u = Math.min(1, Math.max(0, (e - FADE * 0.5) / trace));
      const eased = 0.5 - Math.cos(u * Math.PI) / 2;
      const d = eased * total;
      const alpha = e < FADE ? e / FADE : e > trace + FADE ? Math.max(0, 1 - (e - trace - FADE) / FADE) : 1;
      // Fading gold trail behind the star along the letter.
      const tail = Math.min(d, fs * 1.6);
      if (tail > 1) {
        g.lineCap = "round"; g.lineJoin = "round";
        const N = 24;
        for (let k = 0; k < N; k++) {
          const a = at(c, d - tail + (tail * k) / N), b = at(c, d - tail + (tail * (k + 1)) / N);
          g.strokeStyle = `rgba(232, 184, 92, ${(alpha * 0.55 * (k + 1)) / N})`;
          g.lineWidth = Math.max(1.2, fs * 0.035) * (0.4 + (0.6 * (k + 1)) / N);
          g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
        }
      }
      const p = at(c, d);
      drawStar(p.x, p.y, Math.max(5, Math.min(11, fs * 0.13)), alpha, now / 1400);
    };
    const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting && !document.hidden; }, { threshold: 0 });
    io.observe(el);
    const onVis = () => { visible = !document.hidden; };
    document.addEventListener("visibilitychange", onVis);
    let rt: ReturnType<typeof setTimeout> | undefined;
    const ro = new ResizeObserver(() => { clearTimeout(rt); rt = setTimeout(() => { build(); t0 = 0; li = li % Math.max(1, letters.length); }, 150); });
    (async () => {
      try { await document.fonts?.ready; } catch { /* ignore */ }
      await new Promise((r) => setTimeout(r, 400)); // let the headline settle at its fitted size
      if (stop) return;
      build();
      ro.observe(host);
      raf = requestAnimationFrame(frame);
    })();
    return () => {
      stop = true; cancelAnimationFrame(raf); clearTimeout(rt); io.disconnect(); ro.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      cv.remove();
    };
  }, [h1, key]);
}

// The headline sits on one line and is sized to fill the width (phones, tablets and laptops), up to 88px.
// It measures the real text, so it still fits if the headline is changed in the Studio.
function useFitOneLine(key: string) {
  const box = React.useRef<HTMLDivElement>(null);
  const title = React.useRef<HTMLHeadingElement>(null);
  React.useLayoutEffect(() => {
    const b = box.current, h = title.current;
    if (!b || !h) return;
    const fit = () => {
      h.style.whiteSpace = "nowrap";
      h.style.fontSize = "100px";
      const per = h.scrollWidth / 100; // headline width per px of font size
      const size = Math.min(88, Math.max(20, (b.clientWidth * 0.98) / per));
      h.style.fontSize = `${size}px`;
      if (h.scrollWidth > b.clientWidth + 1) { h.style.whiteSpace = ""; } // a very long headline: let it wrap instead
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(b);
    document.fonts?.ready.then(fit).catch(() => {});
    return () => ro.disconnect();
  }, [key]);
  return { box, title };
}

export function Hero() {
  const { shop } = useStore();
  const hero = { ...DEFAULT_PAGES.hero, ...shop.pages?.hero };
  const title = text(hero.title, DEFAULT_PAGES.hero.title);
  const accent = text(hero.titleAccent, DEFAULT_PAGES.hero.titleAccent);
  const season = useSeason();
  const message = seasonMessage(shop.artist, season);
  const { box: fitBox, title: fitTitle } = useFitOneLine(`${title} ${accent}`);
  useStarTrace(fitTitle, `${title} ${accent}`);

  return (
    <section aria-labelledby="hero-title" className="relative mx-auto max-w-[1180px] pt-10 pb-6 text-center sm:pt-16 md:pb-8">
      <div ref={fitBox} className="relative mx-auto w-full">
        {message && <p className="season-message mb-4">{message}</p>}
        <h1 ref={fitTitle} id="hero-title" className="text-[clamp(2.4rem,6vw+.25rem,4.2rem)] leading-[1.05]">
          {title} <em className="text-primary not-italic">{accent}</em>
        </h1>
        <p className="text-muted-foreground mx-auto mt-4 max-w-none text-justify text-[1.05rem] leading-relaxed [text-align-last:center] sm:text-lg md:text-center md:[text-align-last:auto] md:text-xl lg:text-[1.3rem]">{text(hero.intro, DEFAULT_PAGES.hero.intro)}</p>
      </div>
    </section>
  );
}

// Sections fade up as they scroll into view.
function useReveal<T extends HTMLElement>() {
  const ref = React.useRef<T>(null);
  React.useEffect(() => {
    const node = ref.current;
    if (!node) return;
    if (!("IntersectionObserver" in window)) { node.classList.add("is-in"); return; }
    const io = new IntersectionObserver(([en]) => { if (en.isIntersecting) { node.classList.add("is-in"); io.disconnect(); } }, { rootMargin: "0px 0px -10% 0px" });
    io.observe(node);
    return () => io.disconnect();
  }, []);
  return ref;
}

const SectionTitle = ({ id, children }: { id: string; children: React.ReactNode }) => (
  <h2 id={id} className="text-[1.9rem] leading-tight sm:text-[2.2rem]">{children}</h2>
);

export function About() {
  const { shop } = useStore();
  const about = shop.pages?.about || {};
  const paras = text(about.text, DEFAULT_PAGES.about.text).split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  const ref = useReveal<HTMLElement>();
  return (
    <section ref={ref} id="about" aria-labelledby="about-title" className="reveal bg-card/70 mx-auto my-10 grid max-w-[1180px] gap-8 rounded-[2rem] border p-7 shadow-sm sm:p-12 md:grid-cols-[auto_1fr] md:items-center">
      <div className="flex items-center gap-5 md:flex-col md:items-start">
        {about.photo && (
          <img src={about.photo} alt={about.photoAlt || `Photo of ${shop.artist.name || "the artist"}`}
            className="ring-rosegold/50 size-24 shrink-0 rounded-full object-cover ring-2 ring-offset-4 ring-offset-[var(--card)] sm:size-36" />
        )}
        <SectionTitle id="about-title">{text(about.heading, DEFAULT_PAGES.about.heading)}</SectionTitle>
      </div>
      <div className="text-muted-foreground max-w-[60ch] space-y-4 text-[1.05rem] leading-relaxed">
        {paras.map((p, i) => <p key={i}>{p}</p>)}
      </div>
    </section>
  );
}

// The shop listens for this to switch its category filter (see Gallery).
export const SHOP_FILTER_EVENT = "sruthiarts:filter";
function showInShop(category: string) {
  dispatchEvent(new CustomEvent(SHOP_FILTER_EVENT, { detail: category }));
  document.getElementById("gallery")?.scrollIntoView({ behavior: reduceMotion() ? "auto" : "smooth", block: "start" });
}

// Photos and videos of one works card: swipe or use the arrows; a video pauses when you move off it.
function WorkMedia({ media, title }: { media: string[]; title: string }) {
  const [api, setApi] = React.useState<CarouselApi>();
  const [at, setAt] = React.useState(0);
  const box = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    if (!api) return;
    const on = () => {
      setAt(api.selectedScrollSnap());
      box.current?.querySelectorAll("video").forEach((v) => v.pause());
    };
    api.on("select", on);
    return () => { api.off("select", on); };
  }, [api]);
  if (!media.length) {
    return <div className="text-primary/60 grid size-full place-items-center" aria-hidden="true"><Palette className="size-14" strokeWidth={1.2} /></div>;
  }
  const multi = media.length > 1;
  const label = (k: number) => (multi ? `${title} (${k + 1} of ${media.length})` : title);
  return (
    <div ref={box} className="relative size-full">
      <Carousel setApi={setApi} opts={{ loop: false }} aria-label={`${title} photos and videos`} className="size-full [&>div]:size-full">
        <CarouselContent className="ml-0 h-full">
          {media.map((src, k) => (
            <CarouselItem key={`${src}-${k}`} className="h-full pl-0">
              {isVideo(src)
                ? <video src={`${src}#t=0.1`} controls muted playsInline loop preload="metadata" aria-label={label(k)} className="size-full bg-black object-contain" />
                : <FadeImage src={src} alt={label(k)} loading="lazy" draggable={false} className="size-full object-cover" />}
            </CarouselItem>
          ))}
        </CarouselContent>
        {multi && (
          <>
            <CarouselPrevious className="bg-card/90 top-1/2 left-2 size-8 -translate-y-1/2 shadow-md disabled:opacity-0" />
            <CarouselNext className="bg-card/90 top-1/2 right-2 size-8 -translate-y-1/2 shadow-md disabled:opacity-0" />
          </>
        )}
      </Carousel>
      {multi && (
        <span className="bg-card/90 text-foreground pointer-events-none absolute top-2.5 right-2.5 rounded-full px-2 py-0.5 text-xs font-medium tabular-nums shadow-sm" aria-hidden="true">
          {at + 1} / {media.length}
        </span>
      )}
    </div>
  );
}

// "Sruthi's works": the kinds of pieces she makes (ludo boards, snakes & ladders, clocks…), edited in Studio → Page.
export function Works() {
  const { shop } = useStore();
  const works = shop.pages?.works || {};
  const items = (Array.isArray(works.items) ? works.items : []).filter((w): w is Work => Boolean(w && (w.title || "").trim()));
  const ref = useReveal<HTMLElement>();
  if (!items.length) return null;
  const forSale = shop.paintings.filter((p) => !isAuction(p));
  const inCategory = (c?: string) => (c ? forSale.filter((p) => p.category === c) : []);
  return (
    <section ref={ref} id="works" aria-labelledby="works-title" className="reveal mx-auto my-10 max-w-[1180px] scroll-mt-16">
      <div className="mb-7 max-w-[60ch]">
        <SectionTitle id="works-title">{text(works.heading, DEFAULT_PAGES.works.heading)}</SectionTitle>
        <p className="text-muted-foreground mt-3 text-[1.05rem] leading-relaxed">{text(works.intro, DEFAULT_PAGES.works.intro)}</p>
      </div>
      <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((w, i) => {
          const pieces = inCategory(w.category);
          // Her own photos and videos first; with none, a photo from each shop piece in that category.
          const own = workMedia(w);
          const media = own.length ? own : pieces.map((p) => photosOf(p)[0]).filter(Boolean).slice(0, 6);
          return (
            <li key={i} className="bg-card/70 flex flex-col overflow-hidden rounded-[1.6rem] border shadow-sm">
              <div className="bg-secondary/70 aspect-[4/3] overflow-hidden">
                <WorkMedia media={media} title={w.title || ""} />
              </div>
              <div className="flex flex-1 flex-col gap-2 p-5 sm:p-6">
                <h3 className="text-[1.35rem] leading-snug">{w.title}</h3>
                {w.text && <p className="text-muted-foreground flex-1 leading-relaxed">{w.text}</p>}
                {pieces.length > 0 && (
                  <div className="mt-3">
                    <Button size="sm" onClick={() => showInShop(w.category!)}>See them in the shop</Button>
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// Opens a new message to the shop in Gmail (in a new tab; signed-in visitors land straight in compose).
const gmailCompose = (to: string, subject: string) =>
  `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(to)}&su=${encodeURIComponent(subject)}`;

// On phones, open a new message in the Gmail app instead of the browser.
// Android: an intent that targets the Gmail app, falling back to Gmail in the browser if it isn't installed.
// iPhone/iPad: Gmail's app link; if nothing opens within a moment (Gmail not installed), the phone's mail app opens instead.
// Computers keep the link's normal behaviour (Gmail in a new tab).
function openGmailApp(e: React.MouseEvent<HTMLAnchorElement>, to: string, subject: string) {
  const ua = navigator.userAgent;
  const android = /Android/i.test(ua);
  const ios = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
  if (!android && !ios) return;
  e.preventDefault();
  const su = encodeURIComponent(subject);
  if (android) {
    location.href = `intent:${to}?subject=${su}#Intent;scheme=mailto;package=com.google.android.gm;S.browser_fallback_url=${encodeURIComponent(gmailCompose(to, subject))};end`;
    return;
  }
  const opened = () => document.visibilityState === "hidden";
  location.href = `googlegmail:///co?to=${encodeURIComponent(to)}&subject=${su}`;
  setTimeout(() => { if (!opened()) location.href = `mailto:${to}?subject=${su}`; }, 1500);
}

export function Contact() {
  const { shop } = useStore();
  const a = shop.artist;
  const ig = igHandle(a);
  const contact = shop.pages?.contact || {};
  const ref = useReveal<HTMLElement>();
  return (
    <section ref={ref} id="contact" aria-labelledby="contact-title" className="reveal from-secondary/80 mx-auto mb-2 max-w-[1180px] rounded-[2rem] bg-gradient-to-b to-transparent px-6 pt-14 pb-6 text-center">
      <SectionTitle id="contact-title">{text(contact.heading, DEFAULT_PAGES.contact.heading)}</SectionTitle>
      <p className="text-muted-foreground mx-auto mt-3 max-w-[48ch]">{text(contact.text, DEFAULT_PAGES.contact.text)}</p>
      {(ig || a.email) && (
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {ig && <Button asChild size="lg"><a href={igUrl(a)} target="_blank" rel="noopener"><InstagramIcon /> Message @{ig}</a></Button>}
          {a.email && <Button asChild size="lg" variant="outline"><a href={gmailCompose(a.email, "Enquiry for SruthiArts")} target="_blank" rel="noopener" onClick={(e) => openGmailApp(e, a.email!, "Enquiry for SruthiArts")}>Contact Team SruthiArts</a></Button>}
        </div>
      )}
      {!a.email && !ig && <p className="text-muted-foreground mt-4">Contact details are on their way. Check back soon.</p>}
    </section>
  );
}

export function SiteFooter() {
  const { shop } = useStore();
  const ig = igHandle(shop.artist);
  return (
    <footer className="text-muted-foreground mx-auto max-w-[1180px] border-t py-8 text-center text-sm">
      <p className="text-foreground font-medium">SruthiArts</p>
      <p className="mt-1 italic">Art made with passion.</p>
      <p className="mt-3">© {new Date().getFullYear()} SruthiArts. All rights reserved.</p>
      <p className="mt-1">{text(shop.pages?.footer?.text, DEFAULT_PAGES.footer.text)}</p>
      <p className="mt-1 text-xs">SruthiArts is a registered operating name of 17222980 Canada Inc.</p>
      <p className="mt-3">
        {ig && <><a className="text-primary underline-offset-4 hover:underline" href={igUrl(shop.artist)} target="_blank" rel="noopener">Instagram</a> · </>}
        <a className="text-primary underline-offset-4 hover:underline" href="admin/">Admin</a>
      </p>
    </footer>
  );
}

// Phone navigation: thumb-reachable tab bar that highlights the section in view.
export function TabBar() {
  const { shop } = useStore();
  const ig = igHandle(shop.artist);
  const [active, setActive] = React.useState("");
  React.useEffect(() => {
    if (!("IntersectionObserver" in window)) return;
    const io = new IntersectionObserver((entries) => entries.forEach((en) => { if (en.isIntersecting) setActive(en.target.id); }), { rootMargin: "-45% 0px -50% 0px" });
    ["gallery", "about"].forEach((id) => { const s = document.getElementById(id); if (s) io.observe(s); });
    return () => io.disconnect();
  }, []);
  const item = "flex min-w-0 flex-1 flex-col items-center gap-0.5 py-2 text-[11px] font-medium text-muted-foreground transition [&_svg]:size-[22px] data-[active=true]:text-primary";
  return (
    <nav aria-label="Quick links" className="bg-card/90 fixed inset-x-0 bottom-0 z-40 flex border-t px-2 pb-[env(safe-area-inset-bottom)] backdrop-blur-md sm:hidden">
      <a href="#gallery" className={item} data-active={active === "gallery"}><LayoutGrid strokeWidth={1.6} /><span>Shop</span></a>
      <a href="#about" className={item} data-active={active === "about"}><UserRound strokeWidth={1.6} /><span>About</span></a>
      <CartButton label className={cn(item, "[&>span:last-child]:top-0.5 [&>span:last-child]:right-[calc(50%-22px)]")} />
      {ig && <a href={igUrl(shop.artist)} target="_blank" rel="noopener" className={item}><InstagramIcon strokeWidth={1.6} /><span>Instagram</span></a>}
    </nav>
  );
}
