// "Magic move" when a post opens: the card's photo lifts off the grid and flies into place in the viewer while the
// viewer opens around it. The gallery records where the tapped photo was; the viewer's first photo flies from there.
import { reduceMotion } from "@/lib/shop";

type Launch = { rect: DOMRect; card: DOMRect; src: string; radius: number; at: number };
let launch: Launch | null = null;

export function recordLaunch(img: HTMLImageElement | null | undefined) {
  if (!img || reduceMotion()) { launch = null; return; }
  launch = { rect: img.getBoundingClientRect(), card: (img.closest(".frame") || img).getBoundingClientRect(), src: img.currentSrc || img.src, radius: parseFloat(getComputedStyle(img).borderRadius) || 2, at: performance.now() };
}

// Laptops: the whole post magnifies out of the tapped card (and shrinks back into it on close). Sets the start
// position as CSS variables on the dialog before its first paint; the keyframes in index.css read them.
let lastCard: DOMRect | null = null;
export function magnifyFrom(dialog: HTMLElement) {
  const l = launch;
  launch = null;
  const fresh = l && performance.now() - l.at < 700 && !reduceMotion();
  lastCard = fresh ? l.card : null;
  setStart(dialog, lastCard);
}
// Before closing: aim the shrink at the card again (or a small drop if there's none).
export function magnifyBack(dialog: HTMLElement | null) { if (dialog) setStart(dialog, lastCard); lastCard = null; }
function setStart(dialog: HTMLElement, card: DOMRect | null) {
  const w = dialog.offsetWidth || 1, h = dialog.offsetHeight || 1;
  if (!card) { dialog.style.setProperty("--zx", "0px"); dialog.style.setProperty("--zy", "28px"); dialog.style.setProperty("--zs", "0.94"); return; }
  const s = Math.max(0.15, Math.min(1, Math.min(card.width / w, card.height / h) * 1.15));
  dialog.style.setProperty("--zx", `${card.left + card.width / 2 - innerWidth / 2}px`);
  dialog.style.setProperty("--zy", `${card.top + card.height / 2 - innerHeight / 2}px`);
  dialog.style.setProperty("--zs", String(s));
}

// Where an object-contain image actually shows inside its box.
function shownRect(img: HTMLImageElement) {
  const r = img.getBoundingClientRect();
  const iw = img.naturalWidth, ih = img.naturalHeight;
  if (!iw || !ih) return r;
  const s = Math.min(r.width / iw, r.height / ih);
  const w = iw * s, h = ih * s;
  return new DOMRect(r.left + (r.width - w) / 2, r.top + (r.height - h) / 2, w, h);
}

const ease = (t: number) => 1 - Math.pow(1 - t, 3); // quick start, soft landing

// Called by the viewer's first photo once it's in the page. Follows the target every frame, so it lands exactly even
// while the phone sheet is still sliding up. Returns false when there's nothing to fly (no recent tap).
export function flyInto(target: HTMLImageElement, src: string): boolean {
  const l = launch;
  launch = null;
  if (!l || performance.now() - l.at > 700 || reduceMotion()) return false;
  if (!l.src.endsWith(src.replace(/^\.?\//, ""))) return false;
  const ghost = document.createElement("img");
  ghost.src = l.src;
  ghost.alt = "";
  ghost.setAttribute("aria-hidden", "true");
  Object.assign(ghost.style, {
    position: "fixed", zIndex: "60", pointerEvents: "none", objectFit: "cover", margin: "0",
    left: `${l.rect.left}px`, top: `${l.rect.top}px`, width: `${l.rect.width}px`, height: `${l.rect.height}px`,
    borderRadius: `${l.radius}px`, boxShadow: "0 30px 60px -20px rgb(60 20 40 / .45)", willChange: "left, top, width, height",
  });
  document.body.appendChild(ghost);
  target.style.opacity = "0";
  const start = performance.now(), dur = 620;
  const step = (now: number) => {
    const t = Math.min(1, (now - start) / dur), p = ease(t);
    const to = shownRect(target);
    const mix = (a: number, b: number) => a + (b - a) * p;
    ghost.style.left = `${mix(l.rect.left, to.left)}px`;
    ghost.style.top = `${mix(l.rect.top, to.top)}px`;
    ghost.style.width = `${mix(l.rect.width, to.width)}px`;
    ghost.style.height = `${mix(l.rect.height, to.height)}px`;
    ghost.style.borderRadius = `${mix(l.radius, 0)}px`;
    // a gentle lift in the middle of the flight
    ghost.style.transform = `scale(${1 + Math.sin(p * Math.PI) * 0.035})`;
    if (t < 1) { requestAnimationFrame(step); return; }
    target.style.opacity = "";
    ghost.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, easing: "ease-out" }).onfinish = () => ghost.remove();
  };
  requestAnimationFrame(step);
  return true;
}
