// Shop data types and the rules the storefront applies to it. data/shop.json is built from content/ by
// scripts/build-data.mjs; edit content through /admin, not the JSON.

export type Painting = {
  id: string;
  title: string;
  category: string;
  description: string;
  medium?: string; // optional: stickers and keychains often have no canvas size
  width?: number;
  height?: number;
  price: number;
  status: "available" | "sold";
  quantity?: number;
  image: string;
  images?: string[];
  alt?: string;
  date?: string;
  paypalLink?: string;
  // Delivery cost for this item (set in the Studio). Empty = the shop's default for that country.
  shipping?: { CA?: number; US?: number; IN?: number };
  // Timed auction instead of a fixed price: bids go through the checkout server, not the cart.
  auction?: { start: number; increment: number; endsAt: string };
  // Colour options: items with the same "group" (the design's name) show as one post with colour swatches, like a
  // shirt in several colours. Each colour is still its own item with its own photos, stock and price.
  group?: string;
  variant?: string; // this one's colour name, e.g. "Mint"
  swatch?: string; // CSS colour for its swatch, e.g. "#bcdccf"
  // Painted to order: this colour has no count of its own and draws from the one kept by the item with this id.
  stockWith?: string;
  // "See it framed": frameImage is the painting alone, squared up, drawn into a frame in the viewer. Display only.
  framed?: boolean;
  frameImage?: string;
  parcel?: { weight?: number; l?: number; w?: number; h?: number; kind?: string }; // packed for shipping: grams, cm
  bestseller?: boolean; // shown first in the shop with a "Bestseller" tag
  // Choices the buyer makes for this piece (made to order), e.g. { name: "Numbers", choices: ["Roman", "Standard"] }.
  // They don't change the price or stock; the choice goes with the order.
  options?: ItemOption[];
};
export type ItemOption = { name: string; choices: string[] };
export const optionsOf = (p: Painting): ItemOption[] =>
  (Array.isArray(p.options) ? p.options : []).filter((o) => o && typeof o.name === "string" && o.name.trim() && Array.isArray(o.choices) && o.choices.length > 0);
// "Numbers: Roman · Number colour: Gold"
export const optsText = (opts?: Record<string, string>) => (opts ? Object.entries(opts).map(([k, v]) => `${k}: ${v}`).join(" · ") : "");

export type Tax = { enabled?: boolean; number?: string };
export type Shipping = { CA?: number | string; US?: number | string; intl?: number | string; pickup?: boolean; pickupNote?: string };

export type Artist = {
  name?: string;
  music?: { enabled?: boolean; file?: string };
  instagram?: string;
  email?: string;
  paypal?: string;
  season?: { theme?: string; message?: string };
  fonts?: { headings?: string; logo?: string };
  tax?: Tax;
  currency?: string;
  shipping?: Shipping;
  checkoutTest?: boolean;
  checkoutMode?: "paypal" | "paypalme";
  checkoutApi?: string;
  paypalClientId?: string;
  etransfer?: { enabled?: boolean; email?: string };
  square?: { enabled?: boolean; testOnly?: boolean };
  categories?: Category[];
  limits?: Record<string, number>; // most one customer can buy from a category ({ clocks: 2 })
};

export type Pages = {
  hero?: { eyebrow?: string; title?: string; titleAccent?: string; intro?: string };
  about?: { heading?: string; text?: string; photo?: string; photoAlt?: string };
  works?: { heading?: string; intro?: string; items?: Work[] };
  buy?: { heading?: string; steps?: { title?: string; text?: string }[] };
  contact?: { heading?: string; text?: string };
  footer?: { text?: string };
};

// One card in "Sruthi's works": a kind of piece she makes. "media" is its photos and videos, in order;
// "category" links it to that shop filter. With no media, the card borrows photos from the shop in that category.
export type Work = { title?: string; text?: string; media?: string[]; photo?: string; category?: string };
export const isVideo = (src: string) => /\.(mp4|webm|mov|m4v)$/i.test(src.split("?")[0]);
export const workMedia = (w: Work) => [...(Array.isArray(w.media) ? w.media : []), ...(w.photo ? [w.photo] : [])].filter((x): x is string => typeof x === "string" && Boolean(x.trim()));

export type Shop = { artist: Artist; pages: Pages | null; paintings: Painting[] };

// Shop categories, in menu order. The list comes from content/settings.json (Studio → Settings → Shop categories);
// these four are only the fallback. The "id" is what each item's "category" stores.
export type Category = { id: string; label: string };
export const DEFAULT_CATEGORIES: Category[] = [
  { id: "ludo-boards", label: "Ludo boards" },
  { id: "clocks", label: "Clocks" },
  { id: "originals", label: "Originals" },
  { id: "prints", label: "Prints" },
];
export function categoriesOf(a: Artist): Category[] {
  const list = (Array.isArray(a.categories) ? a.categories : []).filter((c) => c && typeof c.id === "string" && typeof c.label === "string" && c.label.trim());
  return list.length ? list : DEFAULT_CATEGORIES;
}

// Most one customer can buy from this category, all designs and colours together; Infinity without a limit. The
// checkout server checks it again and also counts the customer's earlier orders.
export function limitOf(a: Artist, category: string) {
  const n = Math.floor(Number(a.limits?.[category]));
  return n > 0 ? n : Infinity;
}
// "Clocks are limited to 2 per customer." or "" without a limit.
export function limitText(a: Artist, category: string) {
  const n = limitOf(a, category);
  return n === Infinity ? "" : `${categoriesOf(a).find((c) => c.id === category)?.label || "These"} are limited to ${n} per customer.`;
}

// Defaults shown when content/pages.json leaves a field empty (same text the old HTML carried).
export const DEFAULT_PAGES = {
  hero: {
    eyebrow: "Ludo boards · Clocks · Originals · Prints · Keychains · Stickers",
    title: "Small doors into",
    titleAccent: "quieter worlds",
    intro: "Fairy-tale inspired pieces painted by Sruthi in the hours after work, from one-of-a-kind originals to ludo boards, clocks and prints.",
  },
  about: {
    heading: "About the artist",
    text: "Hi, I’m Sruthi. I paint aesthetic, fairy-tale inspired pieces in my free time. My full-time work is software engineering, but painting is my calm space.\n\nI share and sell selected works here. If one of them speaks to you, I’d love for it to find a home with you.",
  },
  works: {
    heading: "Sruthi’s works",
    intro: "Beyond paintings, Sruthi hand-paints everyday games and keepsakes, each one made by hand and never repeated exactly.",
  },

  buy: {
    heading: "How to buy",
    steps: [
      { title: "Choose a piece", text: "Open anything marked Available to see its size, medium, price and how many are left." },
      { title: "Enter your delivery details", text: "Add your name, email and address. The delivery fee is shown before you pay." },
      { title: "Pay securely", text: "Pay by card, Apple Pay or Google Pay. Your order number appears as soon as the payment goes through." },
      { title: "Sruthi ships it", text: "Sruthi packs your order and lets you know when it ships." },
    ],
  },
  contact: { heading: "Questions or commissions", text: "For questions about a piece, custom commissions or delivery, message Sruthi directly." },
  footer: { text: "All artwork is Sruthi’s own; images may not be reproduced without permission." },
};

export const text = (v: unknown, fallback: string) => (typeof v === "string" && v.trim() ? v : fallback);

// Sizes are saved in centimetres and shown in inches: quarter inches exactly (11.75), anything else to 0.1.
export const inches = (cm: number) => { const v = cm / 2.54, q = Math.round(v * 4) / 4; return Math.abs(v - q) < 0.015 && q > 0 ? q : Math.round(v * 10) / 10; };
// "Acrylic on canvas · 16 × 20 in", "Vinyl · 3 in", or "" — only what's filled in.
export function spec(p: Painting) {
  const w = Number(p.width) > 0 ? Number(p.width) : 0, h = Number(p.height) > 0 ? Number(p.height) : 0;
  const size = w && h ? `${inches(w)} × ${inches(h)} in` : w || h ? `${inches(w || h)} in` : "";
  return [String(p.medium || "").trim(), size].filter(Boolean).join(" · ");
}
export const stockOf = (p: Painting) => (p.status === "sold" ? 0 : Number.isFinite(Number(p.quantity)) ? Math.max(0, Number(p.quantity)) : 1);
// Items with the same stock id draw from one shared count (blank pieces painted in the colour the buyer picks).
export const stockId = (p: Painting) => p.stockWith || p.id;
export const sharesStock = (ps: Painting[], p: Painting) => ps.some((x) => x !== p && stockId(x) === stockId(p));
// Without a packed weight and size there is no live delivery price, which orders to the USA need.
export const hasParcel = (p: Painting) => Boolean(p.parcel && Number(p.parcel.weight) > 0 && Number(p.parcel.l) > 0 && Number(p.parcel.w) > 0);
export const isFramed = (p: Painting) => p.framed === true && Boolean(p.frameImage);
export const isSold = (p: Painting) => stockOf(p) === 0;
export const isAuction = (p: Painting) => Boolean(p.auction && typeof p.auction === "object");
export const stockLabel = (p: Painting) => { const n = stockOf(p); return n === 0 ? "Sold out" : `${n} available`; };
// Colour options. groupKey is "" for an item that stands alone.
export const groupKey = (p?: Painting | null) => (p && typeof p.group === "string" ? p.group.trim().toLowerCase() : "");
export const siblingsOf = (ps: Painting[], p: Painting) => { const k = groupKey(p); return k ? ps.filter((x) => groupKey(x) === k) : [p]; };
// The member a group's card shows: the first one still for sale (shop order), else the first.
export const leadOf = (members: Painting[]) => members.find((m) => !isSold(m)) || members[0];
// One entry per card: lone items, and one lead per colour group (at the position of the group's first member).
export function cardsOf(ps: Painting[]) {
  const seen = new Set<string>();
  const out: Painting[] = [];
  for (const p of ps) {
    const k = groupKey(p);
    if (!k) { out.push(p); continue; }
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(leadOf(ps.filter((x) => groupKey(x) === k)));
  }
  return out;
}
// Bestsellers go first; a colour group counts if any of its colours is marked.
export const isBestseller = (ps: Painting[], p: Painting) => siblingsOf(ps, p).some((m) => m.bestseller === true);
export const swatchOf = (p: Painting) => (typeof p.swatch === "string" && /^#[0-9a-f]{3,8}$/i.test(p.swatch.trim()) ? p.swatch.trim() : "#ddd");
export const photosOf = (p?: Painting | null) => (p && p.images && p.images.length ? p.images : [p && p.image].filter((x): x is string => Boolean(x)));

export function makeMoney(currency = "CAD") {
  // Whole amounts stay short ($229); anything with cents always shows two digits ($13.20, not $13.2).
  const whole = new Intl.NumberFormat("en-CA", { style: "currency", currency, maximumFractionDigits: 0 });
  const cents = new Intl.NumberFormat("en-CA", { style: "currency", currency, minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return (n: number) => (Math.abs(Math.round(n * 100) % 100) === 0 ? whole : cents).format(n);
}

export const igHandle = (a: Artist) => (a.instagram || "").replace(/^@/, "").trim();
export const igUrl = (a: Artist) => `https://www.instagram.com/${igHandle(a)}/`;
export const mailto = (a: Artist, subject: string) => `mailto:${a.email}?subject=${encodeURIComponent(subject)}`;

const cleanPaypalUser = (v?: string) => (v || "").replace(/^https?:\/\/(www\.)?paypal\.me\//i, "").replace(/^paypal\.me\//i, "").trim().replace(/^@/, "").replace(/[/?#].*$/, "");

// Fallback when checkout isn't set up: PayPal.me link with the price filled in, or a per-item PayPal link.
export function paypalUrl(a: Artist, p: Painting) {
  if (p.paypalLink) return p.paypalLink;
  const user = cleanPaypalUser(a.paypal);
  return user ? `https://www.paypal.me/${user}/${p.price}${a.currency || "CAD"}` : "";
}

// Two ways to take payment: "paypalme" (customer pays the total on Sruthi's PayPal.me link, she confirms it in
// the studio) or "paypal" (automatic PayPal/card checkout; needs a PayPal Business app).
// Interac e-Transfer: switched on in the studio, Canadian dollars, and only for Canadian addresses or local pickup.
export const etransferEmail = (a: Artist) => {
  const e = a.etransfer || {};
  const email = String(e.email || "").trim();
  return e.enabled === true && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ? email : "";
};
export const etransferFor = (a: Artist, b: Buyer) => Boolean(etransferEmail(a)) && (a.currency || "CAD") === "CAD" && (b.method === "pickup" || b.country === "CA");
// e-Transfer security answer: the order number without the dash (banks allow letters and digits only).
export const etransferAnswer = (number?: string) => String(number || "").replace(/[^A-Z0-9]/gi, "");

// Square card checkout (cards, Apple Pay, Google Pay): switched on in the studio, for every country and pickup.
// testOnly (Square sandbox): only people who opened the site with ?test see it, so real buyers never reach test payments.
export const squareFor = (a: Artist, b: Buyer) => Boolean(a.square && a.square.enabled === true) && (!a.square?.testOnly || cartTest) && ["CAD", "USD"].includes(a.currency || "CAD") && (b.method === "pickup" || Boolean(b.country));

export const payMode = (a: Artist) => (a.checkoutMode === "paypal" ? "paypal" : "paypalme");
// The checkout server (Cloudflare Worker) address, when one is set and looks right.
export const validCheckoutApi = (a: Artist) => { const url = a.checkoutApi || ""; return /^https:\/\//.test(url) && !/paypal\.(me|com)/i.test(url); };
export function checkoutReady(a: Artist) {
  if (!validCheckoutApi(a)) return false;
  // Square on its own is enough; PayPal is optional.
  if (a.square?.enabled === true && (!a.square.testOnly || cartTest) && ["CAD", "USD"].includes(a.currency || "CAD")) return true;
  return payMode(a) === "paypal" ? /^[A-Za-z0-9_-]{40,}$/.test(a.paypalClientId || "") : Boolean(cleanPaypalUser(a.paypal));
}
export const api = (a: Artist, path: string) => (a.checkoutApi || "").replace(/\/+$/, "") + path;

// Live stock from the checkout server (GET /api/stock), so Studio changes to stock, sold/available and price show
// within seconds instead of after the next deploy. Returns null on any problem; the shop.json values then stay.
export type LiveStock = Record<string, { quantity: number; status: "available" | "sold"; price: number }>;
export async function fetchStock(a: Artist, timeoutMs = 2500): Promise<LiveStock | null> {
  if (!validCheckoutApi(a)) return null;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    // "no-cache" skips the browser copy, so the only delay is the server's 10-second edge cache.
    const res = await fetch(api(a, "/api/stock"), { signal: ctl.signal, cache: "no-cache" });
    if (!res.ok) return null;
    const body = await res.json();
    return body && typeof body.items === "object" && body.items ? (body.items as LiveStock) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
// Items only in the live data (posted since the last deploy) are skipped until the next deploy brings their photos and text.
export function mergeStock(ps: Painting[], live: LiveStock): Painting[] {
  let changed = false;
  const next = ps.map((p) => {
    const s = live[p.id];
    if (!s || typeof s !== "object") return p;
    const quantity = Number.isFinite(Number(s.quantity)) ? Math.max(0, Math.floor(Number(s.quantity))) : p.quantity;
    const status = quantity === 0 || s.status === "sold" ? "sold" : "available";
    const price = Number.isFinite(Number(s.price)) && Number(s.price) >= 0 ? Number(s.price) : p.price;
    if (quantity === p.quantity && status === p.status && price === p.price) return p;
    changed = true;
    return { ...p, quantity: status === "sold" ? 0 : quantity, status, price } as Painting;
  });
  return changed ? next : ps;
}

// In test mode (Studio → Settings) the cart only appears for people who open the site with ?test.
const testParam = /[?&]test\b/.test(location.search);
export const cartTest = (() => {
  try {
    if (testParam) sessionStorage.setItem("sruthiarts.test", "1");
    return sessionStorage.getItem("sruthiarts.test") === "1";
  } catch {
    return testParam;
  }
})();
export const cartOn = (a: Artist) => checkoutReady(a) && (!a.checkoutTest || cartTest);

// Delivery fees (Studio → Settings → Delivery). The checkout server uses the same rule.
export function shipCfg(a: Artist) {
  const s = a.shipping || {};
  const fee = (v: unknown, d: number) => (Number.isFinite(Number(v)) && Number(v) >= 0 && v !== "" ? Number(v) : d);
  return { CA: fee(s.CA, 15), US: fee(s.US, 25), intl: fee(s.intl, 40), pickup: s.pickup !== false, pickupNote: s.pickupNote || "" };
}

export type Buyer = {
  method: "ship" | "pickup";
  name: string; email: string; phone: string;
  country: string; line1: string; line2: string; city: string; region: string; postal: string;
  note: string;
};
export const emptyBuyer = (): Buyer => ({ method: "ship", name: "", email: "", phone: "", country: "CA", line1: "", line2: "", city: "", region: "", postal: "", note: "" });

// Returning buyers: name, contact and address are kept in this browser only (never the note), like a saved
// address on a big shop. The checkout server still checks everything, so nothing here decides what anyone pays.
const BUYER_KEY = "sruthiarts.buyer";
export function loadSavedBuyer(): Buyer | null {
  try {
    const raw = JSON.parse(localStorage.getItem(BUYER_KEY) || "null");
    if (!raw || typeof raw !== "object") return null;
    const s = (v: unknown) => (typeof v === "string" ? v.slice(0, 300) : "");
    const b: Buyer = {
      method: raw.method === "pickup" ? "pickup" : "ship",
      name: s(raw.name), email: s(raw.email), phone: s(raw.phone),
      country: ["CA", "US", "IN"].includes(s(raw.country)) ? s(raw.country) : "CA",
      line1: s(raw.line1), line2: s(raw.line2), city: s(raw.city), region: s(raw.region), postal: s(raw.postal), note: "",
    };
    return b.name || b.email ? b : null;
  } catch {
    return null;
  }
}
export function saveBuyer(b: Buyer) {
  try { localStorage.setItem(BUYER_KEY, JSON.stringify({ ...b, note: undefined })); } catch { /* private mode */ }
}
export function forgetBuyer() {
  try { localStorage.removeItem(BUYER_KEY); } catch { /* private mode */ }
}

// Delivery: each item can have its own cost per country (set in the Studio); the cart pays the highest one.
// Items without their own cost use the shop's default for that country. The server works this out the same way.
export const itemShipFee = (a: Artist, p: Painting, country: string) => {
  const own = p.shipping && p.shipping[country as "CA" | "US" | "IN"];
  if (own !== undefined && own !== null && String(own) !== "" && Number(own) >= 0) return Number(own);
  const c = shipCfg(a);
  return country === "CA" ? c.CA : country === "US" ? c.US : c.intl;
};
export const feeFor = (a: Artist, b: Buyer, items: Painting[] = []) => {
  if (b.method === "pickup") return 0;
  if (!items.length) { const c = shipCfg(a); return b.country === "CA" ? c.CA : b.country === "US" ? c.US : c.intl; }
  return Math.max(...items.map((p) => itemShipFee(a, p, b.country)));
};

// GST/HST for Canadian orders (on the items and the delivery), by province. Orders shipped to the US or India
// are exports, so no Canadian tax. Switched on in the Studio with the business's GST/HST number.
export const HST: Record<string, number> = { ON: 13, NB: 15, NL: 15, PE: 15, NS: 14 };
export const taxFor = (a: Artist, b: Buyer, base: number) => {
  const none = { rate: 0, amount: 0, label: "" };
  if (!(a.tax && a.tax.enabled)) return none;
  if (b.method !== "pickup" && b.country !== "CA") return none;
  const prov = b.method === "pickup" ? "ON" : b.region;
  const hst = HST[prov];
  const rate = hst || 5;
  return { rate, amount: Math.round(base * rate) / 100, label: `${hst ? "HST" : "GST"} (${rate}%)` };
};

const COUNTRY_CODES = "AD AE AF AG AI AL AM AO AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BW BY BZ CA CD CF CG CH CI CK CL CM CN CO CR CV CW CY CZ DE DJ DK DM DO DZ EC EE EG ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GT GU GW GY HK HN HR HT HU ID IE IL IM IN IS IT JE JM JO JP KE KG KH KI KM KN KR KW KY KZ LA LB LC LI LK LR LS LT LU LV MA MC MD ME MF MG MH MK ML MN MO MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RW SA SB SC SE SG SH SI SK SL SM SN SO SR ST SV SX SZ TC TD TG TH TJ TL TM TN TO TR TT TV TW TZ UA UG US UY UZ VA VC VE VG VI VN VU WF WS YT ZA ZM ZW".split(" ");
export const countryName = (() => {
  let dn: Intl.DisplayNames | null = null;
  try { dn = new Intl.DisplayNames(["en"], { type: "region" }); } catch { /* old browser: show the code */ }
  return (c: string) => (dn && dn.of(c)) || c;
})();
// We ship to Canada, the USA and India only.
export const COUNTRIES = ["CA", "US", "IN"];
void COUNTRY_CODES;
export const DIAL: Record<string, string> = { CA: "+1", US: "+1", IN: "+91" };
export const PROVINCES: Record<string, string> = { AB: "Alberta", BC: "British Columbia", MB: "Manitoba", NB: "New Brunswick", NL: "Newfoundland and Labrador", NS: "Nova Scotia", NT: "Northwest Territories", NU: "Nunavut", ON: "Ontario", PE: "Prince Edward Island", QC: "Quebec", SK: "Saskatchewan", YT: "Yukon" };
export const IN_STATES: Record<string, string> = { AN: "Andaman and Nicobar Islands", AP: "Andhra Pradesh", AR: "Arunachal Pradesh", AS: "Assam", BR: "Bihar", CH: "Chandigarh", CT: "Chhattisgarh", DH: "Dadra and Nagar Haveli and Daman and Diu", DL: "Delhi", GA: "Goa", GJ: "Gujarat", HR: "Haryana", HP: "Himachal Pradesh", JK: "Jammu and Kashmir", JH: "Jharkhand", KA: "Karnataka", KL: "Kerala", LA: "Ladakh", LD: "Lakshadweep", MP: "Madhya Pradesh", MH: "Maharashtra", MN: "Manipur", ML: "Meghalaya", MZ: "Mizoram", NL: "Nagaland", OR: "Odisha", PY: "Puducherry", PB: "Punjab", RJ: "Rajasthan", SK: "Sikkim", TN: "Tamil Nadu", TG: "Telangana", TR: "Tripura", UP: "Uttar Pradesh", UT: "Uttarakhand", WB: "West Bengal" };
export const regionsFor = (country: string) => (country === "CA" ? PROVINCES : country === "US" ? STATES : country === "IN" ? IN_STATES : null);
export const STATES: Record<string, string> = { AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California", CO: "Colorado", CT: "Connecticut", DE: "Delaware", DC: "District of Columbia", FL: "Florida", GA: "Georgia", HI: "Hawaii", ID: "Idaho", IL: "Illinois", IN: "Indiana", IA: "Iowa", KS: "Kansas", KY: "Kentucky", LA: "Louisiana", ME: "Maine", MD: "Maryland", MA: "Massachusetts", MI: "Michigan", MN: "Minnesota", MS: "Mississippi", MO: "Missouri", MT: "Montana", NE: "Nebraska", NV: "Nevada", NH: "New Hampshire", NJ: "New Jersey", NM: "New Mexico", NY: "New York", NC: "North Carolina", ND: "North Dakota", OH: "Ohio", OK: "Oklahoma", OR: "Oregon", PA: "Pennsylvania", RI: "Rhode Island", SC: "South Carolina", SD: "South Dakota", TN: "Tennessee", TX: "Texas", UT: "Utah", VT: "Vermont", VA: "Virginia", WA: "Washington", WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming", PR: "Puerto Rico" };

export function validateBuyer(b: Buyer): [keyof Buyer, string] | null {
  if (b.name.trim().length < 2) return ["name", "Please enter your full name."];
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(b.email.trim())) return ["email", "Please enter a valid email address. Your receipt goes there."];
  if (b.phone.trim() && !/^\+?[\d\s().-]{6,20}$/.test(b.phone.trim())) return ["phone", "Please enter your phone number using digits only (the country code is added for you)."];
  if (b.method === "pickup") return b.phone.trim() ? null : ["phone", "Please add a phone number so Sruthi can arrange the pickup."];
  if (!COUNTRIES.includes(b.country)) return ["country", "We deliver to Canada, the USA and India. Please choose one."];
  if (!b.line1.trim()) return ["line1", "Please enter your street address."];
  if (!b.line2.trim()) return ["line2", "Please enter your apartment, suite or unit number."];
  if (!b.city.trim()) return ["city", "Please enter your city."];
  if (!b.region) return ["region", b.country === "CA" ? "Please choose your province." : "Please choose your state."];
  if (b.country === "CA" && !/^[A-Z]\d[A-Z] ?\d[A-Z]\d$/i.test(b.postal.trim())) return ["postal", "Please enter a valid postal code, like M5V 2T6."];
  if (b.country === "US" && !/^\d{5}(-\d{4})?$/.test(b.postal.trim())) return ["postal", "Please enter a valid ZIP code, like 10001."];
  if (b.country === "IN" && !/^\d{3} ?\d{3}$/.test(b.postal.trim())) return ["postal", "Please enter a valid 6-digit PIN code, like 500001."];
  return null;
}

// Phone with its country code, e.g. "+1 416 555 0199" or "+91 98765 43210". Numbers in Canada, the USA and India have
// 10 digits, so a country code the buyer typed (or autofilled) in front of those is dropped instead of doubled.
export const fullPhone = (b: Buyer) => {
  const dial = DIAL[b.method === "pickup" ? "CA" : b.country] || "";
  let n = b.phone.trim();
  const digits = n.replace(/\D/g, "");
  const extra = digits.length - 10;
  if (extra > 0 && [dial.slice(1), `00${dial.slice(1)}`, "0"].includes(digits.slice(0, extra))) {
    let drop = extra, i = 0;
    for (; drop > 0; i++) if (/\d/.test(n[i])) drop--;
    n = n.slice(i);
    n = n.replace(/^[\s).-]+/, "");
  }
  if (n.startsWith("+")) return n; // another country's number, already complete
  return n ? `${dial} ${n}`.trim() : "";
};
export const deliveryPayload = (b: Buyer) => ({
  method: b.method, name: b.name.trim(), email: b.email.trim(), phone: fullPhone(b), note: b.note.trim(),
  ...(b.method === "ship"
    ? { address: { line1: b.line1.trim(), line2: b.line2.trim(), city: b.city.trim(), region: b.region.trim(), postal: b.postal.trim().toUpperCase(), country: b.country } }
    : {}),
});

export const addressLines = (a: Artist, b: Buyer) =>
  b.method === "pickup"
    ? ["Pickup", shipCfg(a).pickupNote].filter(Boolean)
    : [b.name, b.line1, b.line2, [b.city, b.region, b.postal.toUpperCase()].filter(Boolean).join(" "), countryName(b.country)].filter(Boolean);

export class ApiError extends Error {
  data: Record<string, unknown>;
  constructor(message: string, data: Record<string, unknown>) { super(message); this.data = data; }
}
export async function postJson<T = Record<string, unknown>>(url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body || {}) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(typeof data.error === "string" ? data.error : "Something went wrong on our side. If you were paying, check your email for a confirmation before trying again.", data);
  return data as T;
}

// Response from /api/requests (PayPal.me mode) and /api/orders/:id/capture (PayPal SDK mode).
export type OrderResult = {
  number?: string;
  total?: number | string;
  currency?: string;
  method?: "ship" | "pickup";
  payUrl?: string;
  payment?: "paypalme" | "etransfer" | "paypal" | "square";
  paid?: boolean; // Square: confirmed with Square
  payTo?: string; // e-Transfer email
  items?: { title: string; qty: number }[];
  stock?: { id: string; left: number }[];
  emailed?: boolean; // the server sends the buyer an order email
};

export const reduceMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// ---------- Auctions ----------
export type AuctionState = {
  id: string;
  status: "live" | "won" | "ended";
  endsAt: string;
  now: string;
  start: number;
  increment: number;
  high: number | null;
  count: number;
  leader: string | null;
  minNext: number;
  reserve: "none" | "met" | "not_met";
  bids: { name: string; amount: number; at: string }[];
};

// The verified bidder, kept in this browser for the 30 days the server's token is valid.
const BIDDER_KEY = "sruthiarts.bidder";
export type Bidder = { token: string; name: string; email: string; expires: string };
export function loadBidder(): Bidder | null {
  try {
    const b = JSON.parse(localStorage.getItem(BIDDER_KEY) || "null");
    return b && b.token && Date.parse(b.expires) > Date.now() ? b : null;
  } catch {
    return null;
  }
}
export function saveBidder(b: Bidder | null) {
  try { if (b) localStorage.setItem(BIDDER_KEY, JSON.stringify(b)); else localStorage.removeItem(BIDDER_KEY); } catch { /* private mode: asks again next visit */ }
}

export async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { cache: "no-cache" });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(typeof data.error === "string" ? data.error : "Something went wrong. Please try again.", data);
  return data as T;
}
export async function postAuth<T = Record<string, unknown>>(url: string, body: unknown, token: string): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(typeof data.error === "string" ? data.error : "Something went wrong. Please try again.", data);
  return data as T;
}
