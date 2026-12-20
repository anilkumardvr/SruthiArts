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

// A fairy-tale star "writes" the headline: it flies through the letters from the first S to the last s, and the
// text appears behind it, leaving a short trail of gold sparkles. The path follows the actual letters: the headline is
// drawn once on a hidden canvas in the same font, and for each column the star sits in the middle of the ink nearest
// to where it just was. Plays once per visit; reduced-motion visitors just see the text.
function useStarWrite(h1: React.RefObject<HTMLHeadingElement | null>, key: string) {
  React.useLayoutEffect(() => {
    const el = h1.current;
    const host = el?.parentElement;
    if (!el || !host || reduceMotion()) return;
    let raf = 0, stop = false;
    const made: HTMLElement[] = [];
    el.classList.add("star-writing");
    el.style.setProperty("--rx", "0px");
    const finish = () => { el.classList.remove("star-writing"); el.style.removeProperty("--rx"); };
    (async () => {
      try { await document.fonts?.ready; } catch { /* ignore */ }
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      if (stop) return;
      const cs = getComputedStyle(el);
      const range = document.createRange();
      range.selectNodeContents(el);
      const rects = range.getClientRects();
      if (rects.length !== 1 && new Set([...rects].map((r) => Math.round(r.top))).size > 1) { finish(); return; } // wrapped: skip
      const tr = range.getBoundingClientRect(), er = el.getBoundingClientRect(), hr = host.getBoundingClientRect();
      const W = Math.ceil(tr.width), H = Math.ceil(tr.height);
      if (W < 20 || H < 10) { finish(); return; }
      const text = (el.textContent || "").replace(/\s+/g, " ").trim();
      const cv = document.createElement("canvas");
      cv.width = W; cv.height = H;
      const ctx = cv.getContext("2d", { willReadFrequently: true });
      if (!ctx) { finish(); return; }
      ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      const m = ctx.measureText(text);
      const asc = m.fontBoundingBoxAscent || m.actualBoundingBoxAscent, desc = m.fontBoundingBoxDescent || m.actualBoundingBoxDescent;
      const scaleX = W / Math.max(1, m.width); // tiny width differences between canvas and page
      ctx.setTransform(scaleX, 0, 0, 1, 0, 0);
      ctx.fillText(text, 0, (H - (asc + desc)) / 2 + asc);
      const px = ctx.getImageData(0, 0, W, H).data;
      // One point per 2px column: the centre of the inked run nearest the previous point.
      const step = 2, pts: { x: number; y: number | null }[] = [];
      let prev = H * 0.55;
      for (let x = 0; x < W; x += step) {
        let best: number | null = null, run = -1;
        for (let y = 0; y <= H; y++) {
          const on = y < H && px[(y * W + x) * 4 + 3] > 90;
          if (on && run < 0) run = y;
          if (!on && run >= 0) { const c = (run + y - 1) / 2; if (best == null || Math.abs(c - prev) < Math.abs(best - prev)) best = c; run = -1; }
        }
        if (best != null) prev = best;
        pts.push({ x, y: best });
      }
      const first = pts.findIndex((p) => p.y != null);
      let last = pts.length - 1; while (last > 0 && pts[last].y == null) last--;
      if (first < 0) { finish(); return; }
      // Glide across the gaps between letters, then smooth the wobble.
      for (let i = first, j; i <= last; i++) {
        if (pts[i].y != null) continue;
        j = i; while (pts[j].y == null) j++;
        const a = pts[i - 1].y as number, b = pts[j].y as number;
        for (let k = i; k < j; k++) pts[k].y = a + ((b - a) * (k - i + 1)) / (j - i + 1) - Math.sin(((k - i + 1) / (j - i + 1)) * Math.PI) * H * 0.12;
        i = j;
      }
      const path = pts.slice(first, last + 1).map((p, i, arr) => {
        let sum = 0, n = 0;
        for (let k = Math.max(0, i - 2); k <= Math.min(arr.length - 1, i + 2); k++) { sum += arr[k].y as number; n++; }
        return { x: p.x, y: sum / n };
      });
      const ox = tr.left - hr.left, oy = tr.top - hr.top, mx = tr.left - er.left;
      const star = document.createElement("span");
      star.className = "write-star";
      star.setAttribute("aria-hidden", "true");
      star.innerHTML = '<svg viewBox="0 0 24 24" width="100%" height="100%"><path d="M12 0 L14.2 9.8 L24 12 L14.2 14.2 L12 24 L9.8 14.2 L0 12 L9.8 9.8 Z" fill="currentColor"/></svg>';
      star.style.setProperty("--sz", `${Math.max(18, Math.min(34, parseFloat(cs.fontSize) * 0.42))}px`);
      host.append(star); made.push(star);
      const D = Math.min(3600, Math.max(2000, W * 3));
      let t0 = 0, lastDust = 0;
      const frame = (now: number) => {
        if (stop) return;
        if (!t0) t0 = now;
        const t = Math.min(1, (now - t0) / D);
        const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; // ease in-out
        const p = path[Math.min(path.length - 1, Math.round(e * (path.length - 1)))];
        const sx = ox + p.x, sy = oy + p.y;
        star.style.transform = `translate(${sx}px, ${sy}px) translate(-50%, -50%) rotate(${e * 540}deg)`;
        el.style.setProperty("--rx", `${mx + p.x + 2}px`);
        if (now - lastDust > 45) {
          lastDust = now;
          const d = document.createElement("span");
          d.className = "write-dust";
          d.setAttribute("aria-hidden", "true");
          d.style.left = `${sx + (Math.random() - 0.5) * 8}px`;
          d.style.top = `${sy + (Math.random() - 0.5) * 8}px`;
          d.style.setProperty("--dx", `${(Math.random() - 0.5) * 24}px`);
          d.style.setProperty("--dy", `${8 + Math.random() * 18}px`);
          host.append(d); made.push(d);
          setTimeout(() => d.remove(), 1000);
        }
        if (t < 1) { raf = requestAnimationFrame(frame); return; }
        finish();
        star.classList.add("write-star-done"); // a last twinkle on the final letter, then it fades away
        setTimeout(() => star.remove(), 900);
      };
      raf = requestAnimationFrame(frame);
    })();
    return () => { stop = true; cancelAnimationFrame(raf); made.forEach((n) => n.remove()); finish(); };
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
  useStarWrite(fitTitle, `${title} ${accent}`);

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
