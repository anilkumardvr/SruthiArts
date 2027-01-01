import * as React from "react";
import { track } from "@/lib/track";

import { type DisplayCurrency, useVisitorCurrency } from "@/lib/currency";
import { type Buyer, type Painting, type Shop, api, cartOn as cartOnFor, deliveryPayload, emptyBuyer, fetchStock, forgetBuyer, isAuction, limitOf, limitText, loadSavedBuyer, makeMoney, mergeStock, saveBuyer, sharesStock, stockId, stockOf, validateBuyer } from "@/lib/shop";

// The cart lives in this browser only (localStorage). Prices, stock and delivery fees are checked again by the
// checkout server, so nothing here decides what a buyer pays.
const CART_KEY = "sruthiarts.cart";
// opts: the buyer's choices for a made-to-order piece ({ Numbers: "Roman" }); the same piece with other choices is another line.
type CartItem = { id: string; qty: number; opts?: Record<string, string> };
export const lineKey = (c: CartItem) => c.id + (c.opts ? Object.entries(c.opts).map(([k, v]) => `|${k}=${v}`).join("") : "");
export const itemsPayload = (cs: CartItem[]) => cs.map((c) => ({ id: c.id, qty: c.qty, ...(c.opts ? { opts: c.opts } : {}) }));
const cleanOpts = (o: unknown) => {
  if (!o || typeof o !== "object") return undefined;
  const e = Object.entries(o as Record<string, unknown>).filter(([k, v]) => k && typeof v === "string" && v);
  return e.length ? (Object.fromEntries(e) as Record<string, string>) : undefined;
};
export type CartLine = CartItem & { p: Painting };
export type CartStep = "cart" | "details" | "pay" | "done";
// Live delivery prices (Chit Chats) for the cart and address, fetched when the buyer reaches Payment.
// "none": no live prices (not set up, a piece has no weight yet, or Chit Chats didn't answer) → the manual fees.
export type ShipOption = { id: string; label: string; days: string; tracked?: string; price: number; duty?: number };
export type ShipQuote = { key: string; status: "idle" | "loading" | "ready" | "none"; id?: string; options: ShipOption[]; chosen?: string; reason?: string };

function loadCart(): CartItem[] {
  try {
    const raw = JSON.parse(localStorage.getItem(CART_KEY) || "[]") || [];
    return (Array.isArray(raw) ? raw : []).filter((c) => c && typeof c.id === "string" && Number(c.qty) > 0).map((c) => ({ id: c.id, qty: Number(c.qty), ...(cleanOpts(c.opts) ? { opts: cleanOpts(c.opts) } : {}) }));
  } catch {
    return [];
  }
}

type Store = {
  shop: Shop;
  money: (n: number) => string; // CAD (what checkout charges and bids are placed in)
  currency: string;
  price: (n: number) => string; // a shop price in the visitor's currency (INR / USD / CAD)
  approx: (n: number) => string; // "≈ ₹3,980" beside a CAD amount; "" for CAD visitors
  display: DisplayCurrency;
  chooseCurrency: (c: DisplayCurrency) => void;
  canSwitchCurrency: boolean;
  cartEnabled: boolean;
  setPaintings: (fn: (ps: Painting[]) => Painting[]) => void;
  // viewer
  current: number;
  openPiece: (idx: number) => void;
  closePiece: () => void;
  // cart
  lines: CartLine[];
  count: number;
  subtotal: number;
  inCart: (id: string) => number;
  roomFor: (p: Painting, exceptKey?: string) => number; // how many more can go in: stock and the limit per customer
  addToCart: (p: Painting, qty: number, opts?: Record<string, string>) => number;
  setQty: (key: string, qty: number) => void; // key: lineKey(line)
  removeLine: (key: string) => void;
  clearCart: () => void;
  bump: number;
  cartOpen: boolean;
  cartStep: CartStep;
  cartNotes: string[];
  openCart: (step?: CartStep) => void;
  showCart: (step: CartStep) => void; // open at a step without re-checking stock (returning from Square)
  closeCart: () => void;
  setCartStep: (s: CartStep) => void;
  buyer: Buyer;
  setBuyer: React.Dispatch<React.SetStateAction<Buyer>>;
  // returning buyers
  savedBuyer: boolean;          // details were filled in from this browser
  remember: boolean;
  setRemember: (v: boolean) => void;
  rememberBuyer: () => void;    // after an order: save (or forget) the details, clear the note
  forgetSavedBuyer: () => void;
  applyStock: (stock?: { id: string; left: number }[]) => void;
  shipQuote: ShipQuote;
  chooseShip: (id: string) => void;
  retryShip: () => void; // ask for the live delivery price again
  shipOption: ShipOption | null;               // the live option being charged, if any
  shipPayload: () => { ship?: { quote: string; option: string } };
};

const StoreContext = React.createContext<Store | null>(null);
export const useStore = () => {
  const s = React.useContext(StoreContext);
  if (!s) throw new Error("useStore outside StoreProvider");
  return s;
};

export function StoreProvider({ initial, children }: { initial: Shop; children: React.ReactNode }) {
  const [shop, setShop] = React.useState(initial);
  // Latest paintings, updated synchronously so the cart can reconcile right after a live stock refresh.
  const paintingsRef = React.useRef(initial.paintings);
  const [cart, setCartState] = React.useState<CartItem[]>(loadCart);
  // Every change goes through here so handlers that run back to back (Buy now = add, then open) see the latest cart.
  const cartRef = React.useRef(cart);
  const setCart = React.useCallback((next: CartItem[] | ((cs: CartItem[]) => CartItem[])) => {
    cartRef.current = typeof next === "function" ? next(cartRef.current) : next;
    setCartState(cartRef.current);
  }, []);
  const [current, setCurrent] = React.useState(-1);
  const [bump, setBump] = React.useState(0);
  const [cartOpen, setCartOpen] = React.useState(false);
  const [cartStep, setCartStep] = React.useState<CartStep>("cart");
  const [cartNotes, setCartNotes] = React.useState<string[]>([]);
  const [buyer, setBuyer] = React.useState<Buyer>(() => loadSavedBuyer() || emptyBuyer());
  const [savedBuyer, setSavedBuyer] = React.useState(() => Boolean(loadSavedBuyer()));
  const [remember, setRemember] = React.useState(true);
  const buyerRef = React.useRef(buyer);
  buyerRef.current = buyer;
  const rememberBuyer = React.useCallback(() => {
    if (remember) { saveBuyer(buyerRef.current); setSavedBuyer(true); } else { forgetBuyer(); setSavedBuyer(false); }
    setBuyer((b) => ({ ...b, note: "" }));
  }, [remember]);
  const forgetSavedBuyer = React.useCallback(() => { forgetBuyer(); setSavedBuyer(false); setBuyer(emptyBuyer()); }, []);

  const currency = shop.artist.currency || "CAD";
  const money = React.useMemo(() => makeMoney(currency), [currency]);
  const vc = useVisitorCurrency(shop.artist);
  const price = React.useCallback((n: number) => vc.price(n, money), [vc, money]);
  const cartEnabled = cartOnFor(shop.artist);

  React.useEffect(() => {
    try { localStorage.setItem(CART_KEY, JSON.stringify(itemsPayload(cart.filter((c) => c.qty > 0)))); } catch { /* private mode */ }
  }, [cart]);

  // Shop insights: one page view per visit (with what's in the cart), a quiet "still here" every 2 minutes while the
  // tab is open, and the cart whenever it changes (2 s after the last change). See lib/track.ts.
  const cartNow = React.useRef(cart);
  cartNow.current = cart;
  const cartKey = cart.filter((c) => c.qty > 0).map((c) => `${c.id}:${c.qty}`).join(",");
  const firstCart = React.useRef(true);
  React.useEffect(() => {
    track(shop.artist, "view", cartNow.current.filter((c) => c.qty > 0));
    const t = setInterval(() => { if (document.visibilityState === "visible") track(shop.artist, "ping"); }, 120000);
    return () => clearInterval(t);
  }, []);
  React.useEffect(() => {
    if (firstCart.current) { firstCart.current = false; return; }
    const t = setTimeout(() => track(shop.artist, "cart", cartNow.current.filter((c) => c.qty > 0)), 2000);
    return () => clearTimeout(t);
  }, [cartKey]);

  const find = React.useCallback((id: string) => shop.paintings.find((p) => p.id === id), [shop.paintings]);
  const lines = React.useMemo(() => cart.map((c) => ({ ...c, p: find(c.id) })).filter((c): c is CartLine => Boolean(c.p)), [cart, find]);
  const count = lines.reduce((t, c) => t + c.qty, 0);
  const subtotal = lines.reduce((t, c) => t + Number(c.p.price) * c.qty, 0);
  const inCart = React.useCallback((id: string) => cartRef.current.filter((c) => c.id === id).reduce((t, c) => t + c.qty, 0), [cart]); // re-created when the cart changes so readers re-render

  const held = React.useCallback((p: Painting, exceptKey?: string) => cartRef.current.reduce((t, c) => {
    const q = paintingsRef.current.find((x) => x.id === c.id);
    return q && stockId(q) === stockId(p) && lineKey(c) !== exceptKey ? t + c.qty : t;
  }, 0), [cart]); // re-created when the cart changes so readers re-render

  const roomFor = React.useCallback((p: Painting, exceptKey?: string) => {
    const sameKind = cartRef.current.reduce((t, c) => (lineKey(c) !== exceptKey && paintingsRef.current.find((x) => x.id === c.id)?.category === p.category ? t + c.qty : t), 0);
    return Math.max(0, Math.min(Math.min(stockOf(p), 20) - held(p, exceptKey), limitOf(shop.artist, p.category) - sameKind));
  }, [held, shop.artist]);

  // Returns how many were actually added (stock or the limit per customer may cap it).
  const addToCart = React.useCallback((p: Painting, qty: number, opts?: Record<string, string>) => {
    if (isAuction(p)) return 0; // bids only
    const key = lineKey({ id: p.id, qty: 0, opts });
    const left = roomFor(p, key);
    const before = cartRef.current.find((c) => lineKey(c) === key)?.qty || 0;
    const after = Math.min(left, before + qty);
    setCart((cs) => (cs.some((c) => lineKey(c) === key) ? cs.map((c) => (lineKey(c) === key ? { ...c, qty: after } : c)) : after > 0 ? [...cs, { id: p.id, qty: after, ...(opts ? { opts } : {}) }] : cs));
    setBump((b) => b + 1);
    return after - before;
  }, [setCart, roomFor]);

  const setQty = React.useCallback((key: string, qty: number) => setCart((cs) => cs.map((c) => (lineKey(c) === key ? { ...c, qty } : c))), [setCart]);
  const removeLine = React.useCallback((key: string) => setCart((cs) => cs.filter((c) => lineKey(c) !== key)), [setCart]);
  const clearCart = React.useCallback(() => setCart([]), [setCart]);

  // Keep the cart honest after the shop data loads: drop sold-out pieces, cap quantities at what's left.
  const reconcile = React.useCallback((ps: Painting[], cs: CartItem[]) => {
    const notes: string[] = [];
    const used = new Map<string, number>(); // how many of each stock earlier lines already hold
    const kinds = new Map<string, number>(); // and of each category, for the limit per customer
    const next = cs.flatMap((c) => {
      const p = ps.find((x) => x.id === c.id);
      if (!p) return [];
      if (isAuction(p)) { notes.push(`“${p.title}” is now being auctioned, so it was removed. You can bid on it above the shop.`); return []; }
      const sid = stockId(p);
      const left = stockOf(p) - (used.get(sid) || 0);
      const what = sharesStock(ps, p) && p.group ? `Only ${stockOf(p)} left across all colours of “${p.group}”` : `Only ${stockOf(p)} of “${p.title}” left`;
      if (stockOf(p) === 0) { notes.push(`“${p.title}” has sold out and was removed.`); return []; }
      const allowed = limitOf(shop.artist, p.category) - (kinds.get(p.category) || 0);
      const qty = Math.max(0, Math.min(c.qty, left, allowed));
      if (qty < c.qty) {
        const note = allowed < left ? `${limitText(shop.artist, p.category)} Your cart was updated.` : `${what}, so your cart was updated.`;
        if (!notes.includes(note)) notes.push(note);
      }
      used.set(sid, (used.get(sid) || 0) + qty);
      kinds.set(p.category, (kinds.get(p.category) || 0) + qty);
      return qty === c.qty ? [c] : qty > 0 ? [{ ...c, qty }] : [];
    });
    return { next, notes };
  }, [shop.artist]);

  const closePiece = React.useCallback(() => setCurrent(-1), []);

  // Bumped on every open and close, so a late stock answer only touches the cart session that asked for it.
  const cartSeq = React.useRef(0);
  const openPiece = React.useCallback((idx: number) => { cartSeq.current++; setCartOpen(false); setCurrent(idx); }, []);
  const closeCart = React.useCallback(() => {
    cartSeq.current++;
    setCartOpen(false);
    // After an order the panel starts fresh next time.
    setCartStep((s) => (s === "done" ? "cart" : s));
    setCartNotes([]);
  }, []);

  const setPaintings = React.useCallback((fn: (ps: Painting[]) => Painting[]) => {
    const ps = fn(paintingsRef.current);
    if (ps === paintingsRef.current) return;
    paintingsRef.current = ps;
    setShop((s) => ({ ...s, paintings: ps }));
  }, []);

  // Live stock: once after load, whenever the tab comes back into view, and before the cart opens.
  // The cart is reconciled after the first refresh (against shop.json if the server can't be reached), never
  // against shop.json alone first, which could drop pieces that are back in stock since the last deploy.
  const artist = shop.artist;
  const refreshStock = React.useCallback(async () => {
    const live = await fetchStock(artist);
    if (live) setPaintings((ps) => mergeStock(ps, live));
    return paintingsRef.current;
  }, [artist, setPaintings]);

  React.useEffect(() => {
    refreshStock().then((ps) => setCart((cs) => reconcile(ps, cs).next));
    const onVisible = () => { if (document.visibilityState === "visible") refreshStock(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [refreshStock, reconcile, setCart]);

  // Opens straight away with the stock already on the page, then checks live stock in the background and
  // reconciles again, adding any notes, if this same cart session is still open when the answer arrives.
  const openCart = React.useCallback((step: CartStep = "cart") => {
    if (!cartEnabled) return;
    const seq = ++cartSeq.current;
    const { next, notes } = reconcile(paintingsRef.current, cartRef.current);
    setCart(next);
    setCartNotes(notes);
    setCartStep(next.length ? step : "cart");
    setCurrent(-1);
    setCartOpen(true);
    refreshStock().then((ps) => {
      if (cartSeq.current !== seq) return; // closed or reopened since
      const later = reconcile(ps, cartRef.current);
      if (!later.notes.length) return;
      setCart(later.next);
      setCartNotes((ns) => [...ns, ...later.notes.filter((n) => !ns.includes(n))]);
      if (!later.next.length) setCartStep((s) => (s === "done" ? s : "cart"));
    });
  }, [cartEnabled, refreshStock, reconcile, setCart]);

  const showCart = React.useCallback((step: CartStep) => { setCartStep(step); setCartOpen(true); }, []);

  // Show the new stock straight away; the site itself refreshes about a minute later.
  const applyStock = React.useCallback((stock?: { id: string; left: number }[]) => {
    if (!stock || !stock.length) return;
    // A shared count lowers every colour; the last entry for it is the newest number.
    setPaintings((ps) => ps.map((p) => {
      const s = stock.filter((x) => { const q = ps.find((y) => y.id === x.id); return q && stockId(q) === stockId(p); }).pop();
      return s && typeof s.left === "number" ? { ...p, quantity: s.left, status: s.left > 0 ? "available" : "sold" } : p;
    }));
  }, [setPaintings]);

  const [shipQuote, setShipQuote] = React.useState<ShipQuote>({ key: "", status: "idle", options: [] });
  const shipKey = cartStep === "pay" && buyer.method === "ship" && lines.length && !validateBuyer(buyer)
    ? JSON.stringify([lines.map((c) => [c.id, c.qty]), buyer.country, buyer.region, buyer.postal.replace(/\s/g, "").toUpperCase(), buyer.city.trim().toLowerCase(), buyer.line1.trim(), buyer.line2.trim()])
    : "";
  const [shipTry, setShipTry] = React.useState(0);
  React.useEffect(() => {
    if (!shipKey || shipKey === shipQuote.key) return;
    let alive = true;
    setShipQuote({ key: shipKey, status: "loading", options: [] });
    (async () => {
      try {
        const res = await fetch(api(shop.artist, "/api/shipping/quote"), {
          method: "POST", headers: { "content-type": "application/json" },
          body: JSON.stringify({ items: lines.map((c) => ({ id: c.id, qty: c.qty })), delivery: deliveryPayload(buyer) }),
          signal: AbortSignal.timeout(15000),
        });
        const d = await res.json();
        if (!alive) return;
        const options: ShipOption[] = Array.isArray(d.options) ? d.options.filter((o: ShipOption) => o && o.id && Number(o.price) > 0) : [];
        setShipQuote(res.ok && d.id && options.length ? { key: shipKey, status: "ready", id: d.id, options, chosen: options[0].id } : { key: shipKey, status: "none", options: [], reason: typeof d.reason === "string" ? d.reason : undefined });
      } catch {
        if (alive) setShipQuote({ key: shipKey, status: "none", options: [] });
      }
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shipKey, shipTry]);
  const retryShip = React.useCallback(() => { setShipQuote({ key: "", status: "idle", options: [] }); setShipTry((n) => n + 1); }, []);
  const shipLive = Boolean(shipKey) && shipQuote.key === shipKey && shipQuote.status === "ready";
  const shipOption = shipLive ? shipQuote.options.find((o) => o.id === shipQuote.chosen) || null : null;
  const chooseShip = React.useCallback((id: string) => setShipQuote((q) => ({ ...q, chosen: id })), []);
  const shipPayload = React.useCallback(() => (shipOption && shipQuote.id ? { ship: { quote: shipQuote.id, option: shipOption.id } } : {}), [shipOption, shipQuote.id]);
  const shipView: ShipQuote = shipKey && shipQuote.key === shipKey ? shipQuote : { key: "", status: "idle", options: [] };

  const value: Store = {
    shop, money, currency, cartEnabled, setPaintings,
    price, approx: vc.approx, display: vc.display, chooseCurrency: vc.choose, canSwitchCurrency: vc.canSwitch,
    current, openPiece, closePiece,
    lines, count, subtotal, inCart, roomFor, addToCart, setQty, removeLine, clearCart, bump,
    cartOpen, cartStep, cartNotes, openCart, showCart, closeCart, setCartStep,
    buyer, setBuyer, savedBuyer, remember, setRemember, rememberBuyer, forgetSavedBuyer, applyStock,
    shipQuote: shipView, chooseShip, retryShip, shipOption, shipPayload,
  };
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}
