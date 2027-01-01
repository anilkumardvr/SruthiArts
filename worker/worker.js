// Sruthi Arts checkout server — a single-file Cloudflare Worker (no dependencies).
//
// What it does
//   POST /api/orders                 Cart checkout: check stock and real prices in the repo, add the delivery fee
//                                    (content/settings.json → shipping), then create a PayPal order.
//   POST /api/requests               PayPal.me or Interac e-Transfer: save the order + address, reserve the pieces,
//                                    return how to pay (PayPal.me link, or the e-Transfer email; Canada only).
//   POST /api/square/checkout        Square (cards, Apple Pay, Google Pay; Canada and US): price the cart, hold the
//                                    pieces for 30 minutes, and return a Square payment page for the exact total.
//   GET  /api/square/config          Public IDs for Square's payment form on the checkout page (app ID, location, env).
//   POST /api/square/pay             Pay on the checkout page: Square's form gives a one-time token for the card,
//                                    Apple Pay or Google Pay; the server prices the cart and charges exactly that.
//   GET  /api/square/confirm?n=&t=   After Square sends the buyer back: check with Square that it's paid, then confirm.
//   POST /api/square/webhook         Square's signed payment notice (confirms orders even if the buyer closes the tab).
//   POST /api/orders/:id/capture     Take the payment, lower each item's quantity in the repo (Sold at 0),
//                                    save the order with the delivery address, and send Sruthi a WhatsApp alert.
//   POST /api/shipping/quote         Live delivery prices from Chit Chats for the cart + address (one box: weights added,
//                                    sized by the pieces). Returns options and a quote id; checkout charges the chosen
//                                    option only if the quote matches the cart and address. No Chit Chats keys or no
//                                    weight on a piece → no options, and checkout uses the manual delivery fees.
//   GET  /api/stock                  Public live stock: { items: { [id]: { quantity, status, price } } } read from
//                                    content/items/*.json in one GitHub GraphQL call, cached for 10 seconds (memory + edge).
//   GET  /api/auctions               Live and ended auctions: high bid, bid count, masked bidders, endsAt, status.
//   GET  /api/auctions/:id           One auction.
//   POST /api/auctions/:id/bid       Place a bid (needs a bidder token from /api/bidders/verify).
//   POST /api/bidders/start          { name, email } → emails a 6-digit code (Resend).
//   POST /api/bidders/verify         { email, code } → signed bidder token, valid 30 days.
//   GET  /api/pay/:number?t=         Auction winner's pay page data; POST …/delivery, …/paypal, …/capture to pay.
//   GET  /api/admin/orders           Orders list for the admin (GitHub login required).
//   GET  /api/admin/auctions         Auctions with full bidder details (admin). POST …/:id/close, …/:id/offer-next, …/:id/reserve.
//   GET  /api/admin/paypal           PayPal setup check (admin): which credentials are set, sandbox or live.
//   PATCH /api/admin/orders/:key     Update an order: status (awaiting/new/packed/shipped/cancelled), tracking, note.
//   GET  /auth, /callback            "Continue with GitHub" login for the admin (Decap/Sveltia-compatible).
//   GET  /                           Health check: shows which features are configured.
//   Cron (every 15 minutes)          Settles unclear Square payments and lapsed holds. On the hour: reminds Sruthi about unpaid PayPal.me orders at 36 hours; cancels orders still
//                                    unpaid after 48 hours (PayPal.me: stock goes back on sale).
//
// Settings (Cloudflare → Worker → Settings → Variables and Secrets). Secrets are marked (secret).
//   ALLOWED_ORIGINS            https://www.sruthiarts.com,https://sruthiarts.com   (comma-separated)
//   GITHUB_REPO                anilkumardvr/SruthiArts
//   GITHUB_BRANCH              main
//   GITHUB_TOKEN (secret)      fine-grained token: this repo only, Contents read/write — used to update stock
//   PAYPAL_ENV                 sandbox | live
//   PAYPAL_CLIENT_ID           from developer.paypal.com → Apps & Credentials
//   PAYPAL_CLIENT_SECRET (secret)
//   GITHUB_OAUTH_CLIENT_ID     GitHub OAuth App for admin login (optional)
//   GITHUB_OAUTH_CLIENT_SECRET (secret)
//   WhatsApp — pick one:
//     CALLMEBOT_PHONE (secret), CALLMEBOT_APIKEY (secret)                        free, via callmebot.com
//     WHATSAPP_TOKEN (secret), WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_TO (secret),    official Meta Cloud API
//     WHATSAPP_TEMPLATE (default new_order), WHATSAPP_LANG (default en), WHATSAPP_API_VERSION (default v21.0)
//   Live delivery prices (Chit Chats): CHITCHATS_CLIENT_ID, CHITCHATS_TOKEN (secret) — chitchats.com → Settings →
//     Developer → API Access Tokens. CHITCHATS_ENV = staging to use staging.chitchats.com for testing.
//   Auctions: RESEND_API_KEY (secret), BIDDER_SECRET (secret, any long random string), RESEND_FROM (optional,
//     default "Sruthi Arts <auctions@sruthiarts.com>"), SHOP_URL (default: first ALLOWED_ORIGINS entry)
// Bindings: KV namespace "ORDERS" (stores orders privately; the repo is public, so buyer details never go there),
//   Durable Object "AUCTION" (class Auction, SQLite-backed: one per auction, holds its bids).

import { DurableObject } from "cloudflare:workers";

const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", ...headers } });

const enc = new TextEncoder();
const dec = new TextDecoder();
const b64encode = (str) => { let bin = ""; for (const b of enc.encode(str)) bin += String.fromCharCode(b); return btoa(bin); };
const b64decode = (b64) => dec.decode(Uint8Array.from(atob(b64.replace(/\s/g, "")), (c) => c.charCodeAt(0)));

class HttpError extends Error {
  constructor(status, message, code, help) { super(message); this.status = status; this.code = code; this.help = help; }
}

// ---------- Security logging ----------
// One JSON line per suspicious event (blocked origin, rate limit, failed admin login, payment mismatch…). They
// appear in Cloudflare → Workers → sruthiarts-checkout → Logs (observability is on in wrangler.toml); search for
// "security". No buyer details or tokens are written, only the IP, country, path and a short reason.
function securityLog(event, request, extra = {}) {
  try {
    const url = request ? new URL(request.url) : null;
    console.log(JSON.stringify({
      security: event,
      ip: request ? request.headers.get("cf-connecting-ip") || "" : "",
      country: request && request.cf ? request.cf.country || "" : "",
      method: request ? request.method : "",
      path: url ? url.pathname : "",
      origin: request ? request.headers.get("origin") || "" : "",
      ua: request ? String(request.headers.get("user-agent") || "").slice(0, 120) : "",
      ...extra,
    }));
  } catch { /* logging must never break a request */ }
}

// ---------- Security headers (added to every Worker response) ----------
const SECURITY_HEADERS = {
  "strict-transport-security": "max-age=31536000; includeSubDomains",
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "referrer-policy": "strict-origin-when-cross-origin",
  "permissions-policy": "camera=(), microphone=(), geolocation=(), payment=()",
  "cross-origin-opener-policy": "same-origin-allow-popups",
};
// JSON responses never run as a page; the OAuth callback page needs its one inline script.
const API_CSP = "default-src 'none'; frame-ancestors 'none'";

// Requests bigger than this are refused before they are read (carts, addresses and bids are a few KB).
const MAX_BODY_BYTES = 32 * 1024;

// Rate limits per IP per hour, counted in KV (approximate). Generous for a real buyer, tight for a script.
const LIMITS = {
  create: 30,      // POST /api/orders (each one calls GitHub and PayPal)
  hosted: 5,       // POST /api/square/checkout (reserves pieces before anyone has paid)
  capture: 30,     // POST /api/orders/:id/capture
  pay: 120,        // /api/pay/:number… (winner pay page)
  bid: 120,        // POST /api/auctions/:id/bid
  adminFail: 20,   // failed admin logins before the IP is blocked for the hour
};
async function limit(env, request, name, max) {
  if (!env.ORDERS) return;
  const ok = await underLimit(env, `rl:${name}:${ipOf(request)}:${iso(Date.now()).slice(0, 13)}`, max, 3700);
  if (!ok) {
    securityLog("rate_limited", request, { bucket: name });
    throw new HttpError(429, "Too many requests from this connection. Please wait a little and try again.", "rate");
  }
}

// ---------- CORS ----------
function allowedOrigin(env, request) {
  const origin = request.headers.get("origin") || "";
  const list = (env.ALLOWED_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean);
  return list.includes(origin) ? origin : "";
}
function cors(env, request) {
  const origin = allowedOrigin(env, request);
  return origin
    ? { "access-control-allow-origin": origin, "access-control-allow-methods": "GET,POST,PATCH,OPTIONS", "access-control-allow-headers": "content-type,authorization", "access-control-max-age": "86400", vary: "origin" }
    : {};
}

// ---------- GitHub contents API ----------
async function gh(env, path, init = {}, token = env.GITHUB_TOKEN) {
  const res = await fetch(`https://api.github.com${path}`, {
    ...init,
    headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json", "user-agent": "sruthiarts-checkout", "x-github-api-version": "2022-11-28", ...(init.headers || {}) },
  });
  return res;
}
async function readRepoJson(env, file) {
  const res = await gh(env, `/repos/${env.GITHUB_REPO}/contents/${file}?ref=${env.GITHUB_BRANCH || "main"}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new HttpError(502, `GitHub read failed (${res.status})`);
  const body = await res.json();
  return { sha: body.sha, data: JSON.parse(b64decode(body.content)) };
}
async function writeRepoJson(env, file, data, sha, message) {
  return gh(env, `/repos/${env.GITHUB_REPO}/contents/${file}`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ message, content: b64encode(JSON.stringify(data, null, 2) + "\n"), sha, branch: env.GITHUB_BRANCH || "main" }),
  });
}

// Same rule as scripts/build-data.mjs: quantity defaults to 1; status "sold" means 0 left.
const stockOf = (item) => (item.status === "sold" ? 0 : Number.isFinite(Number(item.quantity)) ? Math.max(0, Math.floor(Number(item.quantity))) : 1);
// Colours painted to order share one count: "stockWith" names the item that keeps it, and that item's quantity is how
// many are left across all of them.
const stockIdOf = (id, item) => (item && typeof item.stockWith === "string" && item.stockWith ? item.stockWith : id);
const itemFile = (id) => {
  if (!/^[a-z0-9-]{1,80}$/.test(id || "")) throw new HttpError(400, "Unknown item.", "bad_item");
  return `content/items/${id}.json`;
};

async function loadItem(env, id) {
  const file = await readRepoJson(env, itemFile(id));
  if (!file) throw new HttpError(404, "This item is no longer listed.", "not_found");
  return file;
}

// Take pieces out of stock, with optimistic locking (the file's sha). Never takes more than there are: if another
// buyer got the last one first, the answer is { ok: false, short: true } and nothing changes.
async function decrementStock(env, id, qty, orderId, label = "PayPal") {
  return changeStock(env, id, -qty, (t, left) => `Sale: ${t} ×${qty} (${label} ${orderId}) — ${left} left`, true);
}
// Put pieces back when an unpaid order is cancelled.
async function restock(env, id, qty, number) {
  return changeStock(env, id, qty, (t, left) => `Cancelled ${number}: ${t} back in stock (${left} available)`);
}
// strict: refuse to go below 0 (sales). Without it the stock stops at 0 (an auction win marks the piece sold).
async function changeStock(env, id, delta, message, strict = false) {
  for (let attempt = 0; attempt < 6; attempt++) {
    let { sha, data } = await loadItem(env, id);
    const title = data.title, stockId = stockIdOf(id, data);
    if (stockId !== id) ({ sha, data } = await loadItem(env, stockId)); // shared count: change it where it's kept
    const have = stockOf(data);
    if (strict && have + delta < 0) return { ok: false, short: true, left: have, title, error: "Not enough left" };
    const left = Math.max(0, have + delta);
    const next = { ...data, quantity: left, status: left > 0 ? "available" : "sold" };
    let res;
    // No answer, or a server error: GitHub may or may not have saved it. Don't try again (that could count twice).
    try { res = await writeRepoJson(env, itemFile(stockId), next, sha, message(title, left)); }
    catch (e) { return { ok: false, unsure: true, title, error: `GitHub didn't answer (${e.message})` }; }
    if (res.ok) return { ok: true, left, title };
    if (res.status !== 409 && res.status !== 422) return { ok: false, unsure: res.status >= 500, title, error: `GitHub write failed (${res.status})` };
    await new Promise((r) => setTimeout(r, 200 * (attempt + 1) + Math.random() * 200));
  }
  return { ok: false, error: "Could not update stock after several tries" };
}
// Reserve every piece of an order, or none. Always called BEFORE any money is taken, so two people paying for the
// same one-of-a-kind piece can't both be charged: the second one stops here.
async function holdPieces(env, lines, number, label) {
  const taken = [], stock = [];
  for (const l of lines) {
    const r = await decrementStock(env, l.id, l.qty, number, label).catch((e) => ({ ok: false, error: e.message }));
    if (!r.ok) {
      await putBack(env, taken, number);
      if (r.short) throw new HttpError(409, r.left > 0 ? `Only ${r.left} of “${r.title}” left. Please lower the quantity. You have not been charged.` : `Sorry, “${r.title}” has just sold out. Please remove it from your cart. You have not been charged.`, r.left > 0 ? "not_enough" : "sold_out");
      console.log("hold failed", number, l.id, r.error);
      if (r.unsure) await quietly(alertOwner(env, [`Please check the stock of ${r.title || l.id}`, `A checkout (${number}) stopped while reserving it, so the shop may show one too few. Nobody was charged.`]), "whatsapp");
      throw new HttpError(503, "We couldn't reserve your pieces just now. Please try again in a moment. You have not been charged.", "stock_busy");
    }
    if (r.title) l.title = `${r.title}${l.options ? ` (${l.options})` : ""}`;
    taken.push(l);
    stock.push({ id: l.id, left: r.left, error: "" });
  }
  return stock;
}
// Give back exactly what holdPieces took. If GitHub refuses, Sruthi is told, so a piece can't quietly stay "sold".
async function putBack(env, lines, number) {
  for (const l of lines) {
    const r = await restock(env, l.id, Number(l.qty) || 1, number).catch((e) => ({ ok: false, error: e.message }));
    if (r.ok) continue;
    console.log("restock failed", number, l.id, r.error);
    await quietly(alertOwner(env, [`Please check the stock of ${l.title || l.id}`, `Order ${number} was not completed, but ${l.qty} could not be put back on sale automatically.`]), "whatsapp");
  }
}

// ---------- Live stock ----------
// Lets the shop show Studio changes to stock, sold/available and price within seconds, without waiting for a deploy.
// One GraphQL call returns every item file's text; the response is cached for 10 seconds (see stockResponse) so
// GitHub sees at most one request per 10 seconds per Worker isolate.
const STOCK_TTL = 10;
const STOCK_QUERY = `query($owner: String!, $name: String!, $expr: String!) {
  repository(owner: $owner, name: $name) { object(expression: $expr) { ... on Tree { entries { name object { ... on Blob { text } } } } } }
}`;
// Every item file, parsed: { [id]: item }. Files that aren't valid JSON are skipped.
async function readItems(env) {
  const [owner, name] = String(env.GITHUB_REPO || "").split("/");
  if (!owner || !name || !env.GITHUB_TOKEN) throw new Error("items: GITHUB_REPO or GITHUB_TOKEN not set");
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { authorization: `Bearer ${env.GITHUB_TOKEN}`, "content-type": "application/json", "user-agent": "sruthiarts-checkout" },
    body: JSON.stringify({ query: STOCK_QUERY, variables: { owner, name, expr: `${env.GITHUB_BRANCH || "main"}:content/items` } }),
  });
  if (!res.ok) throw new Error(`items: GitHub GraphQL ${res.status}`);
  const body = await res.json();
  const entries = body && body.data && body.data.repository && body.data.repository.object && body.data.repository.object.entries;
  if (body.errors || !Array.isArray(entries)) throw new Error(`items: GitHub GraphQL returned ${JSON.stringify(body.errors || "no tree").slice(0, 300)}`);
  const items = {};
  for (const e of entries) {
    const id = String(e.name || "").replace(/\.json$/, "");
    if (!e.name.endsWith(".json") || !/^[a-z0-9-]{1,80}$/.test(id) || !e.object || typeof e.object.text !== "string") continue;
    try { items[id] = JSON.parse(e.object.text); } catch { /* a half-saved file: the shop keeps its built value */ }
  }
  itemsMemo = { at: Date.now(), items };
  return items;
}
// Items for auctions, kept 10 seconds in memory like the stock (fresh = true skips the copy, for the admin).
let itemsMemo = null;
async function getItems(env, fresh = false) {
  if (!fresh && itemsMemo && Date.now() - itemsMemo.at < STOCK_TTL * 1000) return itemsMemo.items;
  return readItems(env);
}
async function readStock(env) {
  const all = await readItems(env);
  const items = {};
  for (const [id, item] of Object.entries(all)) {
    // Same rule as scripts/build-data.mjs: quantity defaults to 1; status "sold" means 0 left.
    const holder = all[stockIdOf(id, item)];
    const quantity = holder ? stockOf(holder) : 0;
    items[id] = { quantity, status: quantity > 0 ? "available" : "sold", price: Number(item.price) };
  }
  return { items };
}
// Two cache layers, both 10 seconds. The Cache API (caches.default) does nothing on *.workers.dev addresses, only on a
// custom domain, so a copy is also kept in this isolate's memory. Each Cloudflare isolate has its own copy.
let stockMemo = null; // { at: ms timestamp, body: JSON text }
async function stockResponse(env, request, ctx) {
  const fresh = (body) => new Response(body, { headers: { "content-type": "application/json; charset=utf-8", "cache-control": `public, max-age=${STOCK_TTL}` } });
  if (stockMemo && Date.now() - stockMemo.at < STOCK_TTL * 1000) return fresh(stockMemo.body);
  const cache = caches.default;
  const key = new Request(new URL("/api/stock", request.url).toString(), { method: "GET" });
  const hit = await cache.match(key);
  if (hit) return new Response(hit.body, hit);
  let body;
  try {
    body = JSON.stringify(await readStock(env));
  } catch (e) {
    console.log("stock failed", e.message);
    return new Response(null, { status: 503, headers: { "cache-control": "no-store" } });
  }
  stockMemo = { at: Date.now(), body };
  const res = fresh(body);
  ctx.waitUntil(cache.put(key, res.clone()));
  return res;
}

// ---------- Visitor currency ----------
// GET /api/locale → { country, rates: { CAD: 1, USD, INR }, date }. The shop shows prices in the visitor's currency
// (India → INR, USA → USD, everyone else → CAD); checkout still charges CAD. Rates are live market (mid-market) rates,
// refreshed every hour, from Coinbase's public exchange-rate feed (updated every minute, close to Google's converter),
// with the European Central Bank's daily reference rate (via Frankfurter) and open.er-api.com as backups. The last
// good rates are kept in KV so a cold isolate or a failed refresh still has them.
const FX_TTL_MS = 3600 * 1000;
let fxMemo = null; // { at, rates, date }
async function fxRates(env) {
  if (fxMemo && Date.now() - fxMemo.at < FX_TTL_MS) return fxMemo;
  if (!fxMemo && env.ORDERS) {
    try { const kept = JSON.parse((await env.ORDERS.get("fx:CAD:v2")) || "null"); if (kept && kept.rates) fxMemo = kept; } catch { /* ignore */ }
    if (fxMemo && Date.now() - fxMemo.at < FX_TTL_MS) return fxMemo;
  }
  const sources = [
    async () => {
      const d = await (await fetch("https://api.coinbase.com/v2/exchange-rates?currency=CAD", { cf: { cacheTtl: 600 } })).json();
      const r = (d && d.data && d.data.rates) || {};
      return { USD: Number(r.USD), INR: Number(r.INR), date: new Date().toISOString().slice(0, 16).replace("T", " ") + " UTC", source: "market" };
    },
    async () => {
      const d = await (await fetch("https://api.frankfurter.dev/v1/latest?base=CAD&symbols=USD,INR", { cf: { cacheTtl: 3600 } })).json();
      return { USD: d.rates && d.rates.USD, INR: d.rates && d.rates.INR, date: d.date };
    },
    async () => {
      const d = await (await fetch("https://open.er-api.com/v6/latest/CAD", { cf: { cacheTtl: 3600 } })).json();
      return { USD: d.rates && d.rates.USD, INR: d.rates && d.rates.INR, date: (d.time_last_update_utc || "").slice(5, 16) };
    },
  ];
  for (const get of sources) {
    try {
      const x = await get();
      if (x.USD > 0 && x.INR > 0) {
        fxMemo = { at: Date.now(), rates: { CAD: 1, USD: Number(x.USD), INR: Number(x.INR) }, date: String(x.date || "") };
        if (env.ORDERS) await env.ORDERS.put("fx:CAD:v2", JSON.stringify(fxMemo), { expirationTtl: 14 * 86400 });
        return fxMemo;
      }
    } catch (e) { console.log("fx source failed", e.message); }
  }
  return fxMemo; // last good rates (possibly older than 6 hours), or null
}
async function localeResponse(env, request) {
  const country = request.cf && typeof request.cf.country === "string" ? request.cf.country.slice(0, 2).toUpperCase() : "";
  const fx = await fxRates(env);
  return json({ country, rates: fx ? fx.rates : null, date: fx ? fx.date : "" }, 200, { "cache-control": "private, max-age=600" });
}

// ---------- PayPal ----------
const paypalBase = (env) => (env.PAYPAL_ENV === "live" ? "https://api-m.paypal.com" : "https://api-m.sandbox.paypal.com");
async function paypalToken(env) {
  const res = await fetch(`${paypalBase(env)}/v1/oauth2/token`, {
    method: "POST",
    headers: { authorization: `Basic ${btoa(`${env.PAYPAL_CLIENT_ID}:${env.PAYPAL_CLIENT_SECRET}`)}`, "content-type": "application/x-www-form-urlencoded" },
    body: "grant_type=client_credentials",
  });
  if (!res.ok) throw new HttpError(502, "PayPal is unavailable right now. Please try again.", "paypal_auth");
  return (await res.json()).access_token;
}
async function paypal(env, path, body) {
  const token = await paypalToken(env);
  const res = await fetch(`${paypalBase(env)}${path}`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json", prefer: "return=representation" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}
async function paypalGet(env, path) {
  const token = await paypalToken(env);
  const res = await fetch(`${paypalBase(env)}${path}`, { headers: { authorization: `Bearer ${token}` } });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}
const money = (n) => (Math.round(Number(n) * 100) / 100).toFixed(2);

// ---------- Cart checkout ----------
// Delivery fees live in content/settings.json ("shipping"), so the server, not the browser, decides what's charged.
const shippingOf = (settings) => {
  const s = (settings && settings.shipping) || {};
  const fee = (v, d) => (Number.isFinite(Number(v)) && Number(v) >= 0 ? Number(v) : d);
  return { CA: fee(s.CA, 15), US: fee(s.US, 25), intl: fee(s.intl, 40), pickup: s.pickup !== false, pickupNote: s.pickupNote || "" };
};
const clean = (v, max = 120) => String(v == null ? "" : v).replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

// We ship to Canada, the USA and India only.
const SHIP_COUNTRIES = ["CA", "US", "IN"];
function readDelivery(raw, ship) {
  const d = raw || {};
  const method = d.method === "pickup" ? "pickup" : "ship";
  const out = { method, name: clean(d.name, 80), email: clean(d.email, 120).toLowerCase(), phone: clean(d.phone, 30), note: clean(d.note, 300) };
  if (out.name.length < 2) throw new HttpError(400, "Please enter your full name.", "bad_name");
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(out.email)) throw new HttpError(400, "Please enter a valid email address.", "bad_email");
  if (out.phone && !/^\+?[\d\s().-]{6,24}$/.test(out.phone)) throw new HttpError(400, "Please check your phone number.", "bad_phone");
  if (method === "pickup") {
    if (!ship.pickup) throw new HttpError(400, "Pickup isn't available right now. Please choose delivery.", "no_pickup");
    if (!out.phone) throw new HttpError(400, "Please add a phone number so Sruthi can arrange the pickup.", "bad_phone");
    return out;
  }
  const a = d.address || {};
  const country = clean(a.country, 2).toUpperCase();
  out.address = { line1: clean(a.line1, 300), line2: clean(a.line2, 300), city: clean(a.city, 120), region: clean(a.region, 300), postal: clean(a.postal, 60).toUpperCase(), country };
  if (!SHIP_COUNTRIES.includes(country)) throw new HttpError(400, "We deliver to Canada, the USA and India. Please choose one of those.", "bad_country");
  if (!out.address.line1 || !out.address.city) throw new HttpError(400, "Please enter your street address and city.", "bad_address");
  if (!out.address.line2) throw new HttpError(400, "Please enter your apartment, suite or unit number.", "bad_unit");
  if (country === "CA" && !/^[A-Z]\d[A-Z] ?\d[A-Z]\d$/.test(out.address.postal)) throw new HttpError(400, "Please enter a valid Canadian postal code, like M5V 2T6.", "bad_postal");
  if (country === "US" && !/^\d{5}(-\d{4})?$/.test(out.address.postal)) throw new HttpError(400, "Please enter a valid ZIP code.", "bad_postal");
  if (country === "IN" && !/^\d{3} ?\d{3}$/.test(out.address.postal)) throw new HttpError(400, "Please enter a valid 6-digit PIN code.", "bad_postal");
  if (!/^[A-Z]{2}$/.test(out.address.region)) throw new HttpError(400, country === "CA" ? "Please choose your province." : "Please choose your state.", "bad_region");
  return out;
}
const feeFor = (delivery, ship) => (delivery.method === "pickup" ? 0 : delivery.address.country === "CA" ? ship.CA : delivery.address.country === "US" ? ship.US : ship.intl);
// Each item can carry its own delivery cost per country (set in the Studio); the cart pays the highest one.
// Items without their own cost use the shop's default for that country.
const itemShipFee = (item, delivery, ship) => {
  if (delivery.method === "pickup") return 0;
  const own = item && item.shipping && item.shipping[delivery.address.country];
  return own !== undefined && own !== null && String(own) !== "" && Number.isFinite(Number(own)) && Number(own) >= 0 ? Number(own) : feeFor(delivery, ship);
};
// GST/HST on Canadian orders (items + delivery), by province; US and India orders are exports with no Canadian tax.
// On only when content/settings.json has tax.enabled and the business's GST/HST number.
const HST = { ON: 13, NB: 15, NL: 15, PE: 15, NS: 14 };
function taxOf(settings, delivery, base) {
  const t = (settings && settings.tax) || {};
  const none = { amount: 0, rate: 0, label: "", number: "" };
  if (!t.enabled || !delivery) return none;
  if (delivery.method !== "pickup" && delivery.address.country !== "CA") return none;
  const prov = delivery.method === "pickup" ? "ON" : delivery.address.region;
  const rate = HST[prov] || 5;
  return { amount: Number(money((base * rate) / 100)), rate, label: `${HST[prov] ? "HST" : "GST"} (${rate}%)`, number: clean(t.number, 40) };
}
const taxRec = (tax) => (tax && tax.amount > 0 ? { tax: tax.amount, taxLabel: tax.label, taxNumber: tax.number } : {});
const addressText = (d) => (d.method === "pickup" ? "Pickup" : [d.address.line1, d.address.line2, d.address.city, d.address.region, d.address.postal, d.address.country].filter(Boolean).join(", "));

// ---------- Live delivery prices (Chit Chats) ----------
// Each piece can have its packed weight (g) and box size (cm) in the Studio ("parcel"). The cart ships as one box:
// weights added, the footprint of the largest piece, and the pieces' depths stacked. The Studio doesn't ask for a
// depth, so each piece counts as DEFAULT_DEPTH unless its file has one ("h").
// Chit Chats returns rates when a shipment is created with postage_type "unknown"; we read them and delete the
// draft straight away (nothing is bought). Prices charged are Chit Chats' fees before tax; the shop's own GST/HST
// on delivery is added at checkout like before.
const chitReady = (env) => Boolean(env.CHITCHATS_CLIENT_ID && env.CHITCHATS_TOKEN);
const chitBase = (env) => `https://${env.CHITCHATS_ENV === "staging" ? "staging." : ""}chitchats.com/api/v1/clients/${encodeURIComponent(env.CHITCHATS_CLIENT_ID)}`;
async function chit(env, method, path, body) {
  const res = await fetch(chitBase(env) + path, {
    method,
    headers: { Authorization: env.CHITCHATS_TOKEN, ...(body ? { "Content-Type": "application/json; charset=utf-8" } : {}), Accept: "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(9000),
  });
  let data = null;
  try { data = await res.json(); } catch { /* empty body */ }
  return { ok: res.ok, status: res.status, data, location: res.headers.get("location") || "" };
}
// Customs (HS) codes by shop category for US and India parcels; a piece can set its own in the Studio.
// Chit Chats needs the full 10-digit US code (HTSUS); shorter codes typed in the Studio are padded with zeros.
//   9701.91.0000 hand-executed paintings · 4911.91.4040 printed pictures, stickers · 9504.90.6000 board games (ludo,
//   snakes & ladders) · 9105.21.8010 electric wall clocks (analog; 8000 is not a listed code) · 7117.90.7500 imitation-jewellery keychains
const HS_BY_CATEGORY = { originals: "9701910000", prints: "4911914040", "ludo-boards": "9504906000", "snakes-and-ladders": "9504906000", clocks: "9105218010", stickers: "4911914040", keychains: "7117907500" };
const hs10 = (code) => { const d = String(code || "").replace(/\D/g, "").slice(0, 10); return d.length >= 6 ? d.padEnd(10, "0") : ""; };
const num = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : 0);
const DEFAULT_DEPTH = 5; // cm, about 2 inches
// Paintings on paper go in a padded envelope (parcel.kind "envelope"), which Chit Chats calls a thick envelope and prices
// lower. Together they stay one while they fit its Slim limits: 0.75 in (1.9 cm) thick and 10 oz (283 g). Anything
// bigger, or an order with a boxed piece in it, ships as a parcel.
const ENVELOPE_MAX = { z: 1.9, weight: 283 };
function parcelOf(entries, settings) {
  // entries: [{ item, qty }]. Null when any piece has no weight or size yet.
  // The Studio asks for the packed weight and size, so nothing is added unless settings.shipping.packingGrams is set.
  const s = (settings && settings.shipping) || {};
  const packing = num(s.packingGrams);
  let weight = packing, x = 0, y = 0, z = 0, flat = true;
  for (const { item, qty } of entries) {
    const p = item.parcel || {};
    const w = num(p.weight), l = num(p.l), wd = num(p.w), h = num(p.h) || DEFAULT_DEPTH;
    if (!w || !l || !wd) return null;
    if (p.kind !== "envelope") flat = false;
    weight += w * qty;
    const [a, b] = [Math.max(l, wd), Math.min(l, wd)];
    x = Math.max(x, a); y = Math.max(y, b); z += h * qty;
  }
  if (flat && z <= ENVELOPE_MAX.z && weight <= ENVELOPE_MAX.weight) return { type: "thick_envelope", weight: Math.ceil(weight), x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, z: Math.round(z * 10) / 10 };
  return { type: "parcel", weight: Math.ceil(weight), x: Math.ceil(x), y: Math.ceil(y), z: Math.ceil(z) };
}
const FEE_FIELDS = ["postage_fee", "insurance_fee", "delivery_fee", "tariff_fee", "broker_conveyance_fee", "shipment_items_fee", "fda_prior_notification_fee", "ioss_customs_duty_fee", "ioss_broker_line_item_fee", "union_handling_fee", "union_handling_broker_fee"];
function rateOptions(rates) {
  const out = [];
  for (const r of Array.isArray(rates) ? rates : []) {
    if (!r || !r.postage_type) continue;
    let pre = FEE_FIELDS.reduce((t, k) => t + (Number(r[k]) || 0), 0);
    if (!(pre > 0)) pre = (Number(r.payment_amount) || 0) - (Number(r.federal_tax) || 0) - (Number(r.provincial_tax) || 0);
    if (!(pre > 0)) continue;
    out.push({ id: clean(r.postage_type, 60), label: clean(r.postage_description || r.postage_type, 80), days: clean(r.delivery_time_description, 80), tracked: clean(r.tracking_type_description, 60), price: Number(money(pre)), ...(Number(r.tariff_fee) > 0 ? { duty: Number(money(Number(r.tariff_fee))) } : {}) }); // duty: the part of the price that is import duty
  }
  out.sort((a, b) => a.price - b.price);
  const seen = new Set();
  return out.filter((o) => (seen.has(o.label) ? false : (seen.add(o.label), true))).slice(0, 1); // only the cheapest service is offered
}
// A short fingerprint of what was quoted (pieces, quantities, destination), so a quote can't be reused for a
// heavier cart or a farther address.
async function quoteSig(wanted, delivery) {
  const a = delivery.address;
  const raw = JSON.stringify([[...wanted.entries()].sort(), a.country, a.region, a.postal.replace(/\s/g, ""), a.city.toLowerCase()]);
  const h = await crypto.subtle.digest("SHA-256", enc.encode(raw));
  return [...new Uint8Array(h)].slice(0, 12).map((b) => b.toString(16).padStart(2, "0")).join("");
}
function readWanted(body) {
  const rawItems = Array.isArray(body.items) ? body.items : body.itemId ? [{ id: body.itemId, qty: body.quantity || 1 }] : [];
  const wanted = new Map();
  for (const it of rawItems) {
    const qty = Math.floor(Number(it && it.qty));
    if (!Number.isInteger(qty) || qty < 1 || qty > 20) throw new HttpError(400, "Choose a quantity between 1 and 20.", "bad_qty");
    itemFile(it.id);
    wanted.set(it.id, (wanted.get(it.id) || 0) + qty);
  }
  if (!wanted.size) throw new HttpError(400, "Your cart is empty.", "empty");
  if (wanted.size > 20) throw new HttpError(400, "Please order at most 20 different pieces at a time.", "too_many");
  return wanted;
}
// Buyer's choices for made-to-order pieces ({ Numbers: "Roman" }), per item: [{ qty, opts }] with the same choices merged.
function readChoices(body) {
  const out = new Map();
  for (const it of Array.isArray(body.items) ? body.items : []) {
    if (!it || typeof it.id !== "string") continue;
    const opts = it.opts && typeof it.opts === "object" ? Object.fromEntries(Object.entries(it.opts).slice(0, 6).map(([k, v]) => [clean(k, 40), clean(v, 60)])) : null;
    const key = opts ? JSON.stringify(Object.entries(opts).sort()) : "";
    const list = out.get(it.id) || [];
    const same = list.find((x) => x.key === key);
    if (same) same.qty += Math.floor(Number(it.qty)) || 0; else list.push({ key, qty: Math.floor(Number(it.qty)) || 0, opts });
    out.set(it.id, list);
  }
  return out;
}
// Checks the choices against the item's own options; every option needs one of its listed choices.
function checkChoices(item, opts) {
  const options = (Array.isArray(item.options) ? item.options : []).filter((o) => o && o.name && Array.isArray(o.choices) && o.choices.length);
  if (!options.length) return "";
  const picked = [];
  for (const o of options) {
    const v = opts && opts[clean(o.name, 40)];
    if (!v || !o.choices.map((c) => clean(c, 60)).includes(v)) throw new HttpError(400, `Please choose ${String(o.name).toLowerCase()} for “${item.title}”.`, "bad_option");
    picked.push(`${clean(o.name, 40)}: ${v}`);
  }
  return picked.join(", ");
}
async function shippingQuote(env, request) {
  const body = await request.json().catch(() => ({}));
  const none = (reason) => json({ options: [], reason });
  if (!chitReady(env) || !env.ORDERS) return none("not_configured");
  const settingsFile = await readRepoJson(env, "content/settings.json");
  const settings = (settingsFile && settingsFile.data) || {};
  const ship = shippingOf(settings);
  const delivery = readDelivery(body.delivery, ship);
  if (delivery.method !== "ship") return none("pickup");
  const wanted = readWanted(body);
  const sig = await quoteSig(wanted, delivery);
  // Same cart and address within the hour: reuse the quote (no new Chit Chats call).
  const cached = await env.ORDERS.get(`shipsig2:${sig}`, "json");
  if (cached && cached.id && cached.options) return json({ id: cached.id, options: cached.options });
  // At most 30 fresh quotes an hour from one connection (each one is a Chit Chats call).
  const ip = request.headers.get("cf-connecting-ip") || "local";
  const rlKey = `qrl:${ip}:${new Date().toISOString().slice(0, 13)}`;
  const n = Number((await env.ORDERS.get(rlKey)) || 0);
  if (n >= 30) return none("busy");
  await env.ORDERS.put(rlKey, String(n + 1), { expirationTtl: 3700 });

  const entries = [];
  let value = 0;
  for (const [id, qty] of wanted) {
    const { data: item } = await loadItem(env, id);
    entries.push({ item, qty, id });
    value += (Number(item.price) || 0) * qty;
  }
  const box = parcelOf(entries, settings);
  if (!box) return none("no_parcel");
  const a = delivery.address;
  const intl = a.country !== "CA";
  const shipment = {
    name: delivery.name, address_1: a.line1, address_2: a.line2, city: a.city, province_code: a.region, postal_code: a.postal, country_code: a.country,
    ...(delivery.phone ? { phone: delivery.phone } : {}),
    description: "Handmade artwork", value: money(value), value_currency: "cad", package_contents: "merchandise",
    package_type: box.type, size_unit: "cm", size_x: box.x, size_y: box.y, size_z: box.z, weight_unit: "g", weight: box.weight,
    postage_type: "unknown", ship_date: "today",
    ...(intl ? { line_items: entries.map(({ item, qty }) => ({
      quantity: qty, description: clean(`Handmade ${item.category ? String(item.category).replace(/-/g, " ") : "artwork"}: ${item.title}`, 120),
      value_amount: money(Number(item.price) || 0), currency_code: "cad", origin_country: "CA",
      hs_tariff_code: hs10(item.hsCode) || HS_BY_CATEGORY[item.category] || "9701910000",
      weight: Math.max(1, Math.floor(num((item.parcel || {}).weight))), weight_unit: "g",
    })) } : {}),
  };
  let created;
  try { created = await chit(env, "POST", "/shipments", shipment); }
  catch (e) { console.log("chitchats quote failed", e.message); return none("unavailable"); }
  const sh = created.data && (created.data.shipment || created.data);
  const shipId = (sh && sh.id) || (created.location.match(/shipments\/([^/?#]+)/) || [])[1];
  let rates = sh && sh.rates;
  if (created.ok && shipId && !(Array.isArray(rates) && rates.length)) {
    try { const got = await chit(env, "GET", `/shipments/${encodeURIComponent(shipId)}`); const g = got.data && (got.data.shipment || got.data); rates = g && g.rates; } catch { /* fall through */ }
  }
  if (shipId) { try { await chit(env, "DELETE", `/shipments/${encodeURIComponent(shipId)}`); } catch { /* left as an unpaid draft */ } }
  if (!created.ok) {
    console.log("chitchats quote error", created.status, JSON.stringify(created.data || {}).slice(0, 300));
    return none(created.status === 422 || created.status === 400 ? "rejected" : "unavailable");
  }
  const options = rateOptions(rates);
  if (!options.length) return none("no_rates");
  const id = crypto.randomUUID();
  const rec = { id, sig, options, box, at: Date.now() };
  await env.ORDERS.put(`shipq:${id}`, JSON.stringify(rec), { expirationTtl: 3 * 3600 });
  await env.ORDERS.put(`shipsig2:${sig}`, JSON.stringify({ id, options }), { expirationTtl: 3600 });
  return json({ id, options });
}
// The live price the buyer chose, if the quote is still valid for this exact cart and address; else null.
async function quotedShipping(env, body, wanted, delivery) {
  const q = body && body.ship;
  if (!q || !env.ORDERS || !delivery || delivery.method !== "ship") return null;
  const id = clean(q.quote, 60), opt = clean(q.option, 60);
  if (!/^[0-9a-f-]{36}$/.test(id) || !opt) return null;
  const rec = await env.ORDERS.get(`shipq:${id}`, "json");
  if (!rec || rec.sig !== (await quoteSig(wanted, delivery))) return null;
  const o = (rec.options || []).find((x) => x.id === opt);
  return o ? { price: Number(money(o.price)), label: o.label, days: o.days, service: o.id } : null;
}

// ---------- Limit per customer ----------
// content/settings.json "limits": { "clocks": 2 } is the most one customer can buy from a category, every colour and
// design together, counting their earlier orders (Studio → Settings → Shop categories). No number means no limit.
const limitOf = (settings, category) => {
  const n = Math.floor(Number(((settings && settings.limits) || {})[category]));
  return n > 0 ? n : 0;
};
const categoryLabel = (settings, id) => String(((Array.isArray(settings.categories) ? settings.categories : []).find((c) => c && c.id === id) || {}).label || id).trim();
// The same customer: the same email (ignoring "+something", and dots in Gmail addresses) or the same phone number.
function customerKeys(d) {
  const keys = [];
  const [name, host] = String((d && d.email) || "").trim().toLowerCase().split("@");
  if (name && host) {
    const gmail = host === "gmail.com" || host === "googlemail.com";
    const base = name.split("+")[0] || name;
    keys.push(`${gmail ? base.replace(/\./g, "") : base}@${gmail ? "gmail.com" : host}`);
  }
  const digits = String((d && d.phone) || "").replace(/\D/g, "");
  if (digits.length >= 10) keys.push(digits.slice(-10));
  return keys;
}
// How many pieces of each category this customer already has in orders that weren't cancelled, including one still
// waiting for its payment (order:) and a card payment still being checked (sqtry:). Auction wins don't count.
async function boughtBefore(env, delivery) {
  const bought = new Map();
  const mine = new Set(customerKeys(delivery));
  if (!env.ORDERS || !mine.size) return bought;
  const names = [];
  for (const prefix of ["order:", "sqtry:"]) {
    let cursor;
    do { const page = await env.ORDERS.list({ prefix, limit: 1000, cursor }); names.push(...page.keys.map((k) => k.name)); cursor = page.list_complete ? null : page.cursor; } while (cursor && names.length < 5000);
  }
  const seen = new Set(); // an order can be in both lists for a moment
  const kinds = new Map(); // category by item, for orders saved before lines carried it
  for (const rec of await Promise.all(names.map(async (k) => JSON.parse((await env.ORDERS.get(k)) || "null")))) {
    const o = rec && rec.order ? rec.order : rec;
    if (!o || o.status === "cancelled" || o.payment === "auction" || o.test || seen.has(o.number)) continue;
    if (![...customerKeys(o.delivery), ...customerKeys(o.buyer)].some((k) => mine.has(k))) continue;
    seen.add(o.number);
    for (const l of o.items || []) {
      let kind = l.category;
      if (!kind) {
        if (!kinds.has(l.id)) kinds.set(l.id, await loadItem(env, l.id).then((r) => r.data.category).catch(() => "")); // "" = post deleted since
        kind = kinds.get(l.id);
      }
      if (kind) bought.set(kind, (bought.get(kind) || 0) + (Number(l.qty) || 1));
    }
  }
  return bought;
}
async function checkLimits(env, settings, lines, delivery) {
  const taking = new Map();
  for (const l of lines) if (limitOf(settings, l.category)) taking.set(l.category, (taking.get(l.category) || 0) + l.qty);
  if (!taking.size) return;
  const rule = (kind) => `${categoryLabel(settings, kind)} are limited to ${limitOf(settings, kind)} per customer.`;
  for (const [kind, n] of taking) if (n > limitOf(settings, kind)) throw new HttpError(409, `${rule(kind)} Please lower the quantity in your cart. You have not been charged.`, "limit");
  if (!delivery) return;
  const bought = await boughtBefore(env, delivery);
  for (const [kind, n] of taking) {
    const more = limitOf(settings, kind) - (bought.get(kind) || 0);
    if (n > more) throw new HttpError(409, `${rule(kind)} ${more > 0 ? `With your earlier order, you can add ${more} more.` : "Your earlier order already reached that limit."} You have not been charged.`, "limit");
  }
}

// Checks the cart against the repo (stock, real prices) and works out the delivery fee.
async function prepareCart(env, body) {
  // Older pages send one item as { itemId, quantity }.
  const wanted = readWanted(body);

  const settingsFile = await readRepoJson(env, "content/settings.json");
  const settings = (settingsFile && settingsFile.data) || {};
  const ship = shippingOf(settings);
  const delivery = body.delivery ? readDelivery(body.delivery, ship) : null;
  if (!delivery && Array.isArray(body.items)) throw new HttpError(400, "Please add your delivery details.", "no_delivery");
  const currency = settings.currency || "CAD";

  const lines = [];
  const fees = [];
  const unweighed = []; // pieces with no packed weight and size, so Chit Chats can't price them
  const choices = readChoices(body);
  const pooled = new Map(); // shared counts: how many this cart takes from each
  for (const [id, qty] of wanted) {
    const { data: item } = await loadItem(env, id);
    if (item.auction) throw new HttpError(409, `“${item.title}” is being auctioned, so it can't be bought from the cart. Place a bid instead.`, "auction");
    const stockId = stockIdOf(id, item);
    const left = stockOf(stockId === id ? item : (await loadItem(env, stockId)).data);
    const others = pooled.get(stockId) || 0;
    pooled.set(stockId, others + qty);
    if (left < 1) throw new HttpError(409, `Sorry, “${item.title}” has just sold out. Please remove it from your cart.`, "sold_out");
    if (qty > left) throw new HttpError(409, `Only ${left} of “${item.title}” left. Please lower the quantity.`, "not_enough");
    if (others + qty > left) throw new HttpError(409, `Only ${left} left across all colours of “${item.group || item.title}”. Please lower the quantity.`, "not_enough");
    const price = Number(item.price);
    if (!(price > 0)) throw new HttpError(400, `“${item.title}” has no price yet.`, "no_price");
    // One line per set of choices (e.g. Roman / Gold and Standard / Black of the same clock), the choices in its title.
    const sets = (choices.get(id) || []).filter((x) => x.qty > 0);
    const parts = sets.length && sets.reduce((t, x) => t + x.qty, 0) === qty ? sets : [{ qty, opts: null }];
    for (const part of parts) {
      const picked = checkChoices(item, part.opts);
      lines.push({ id, title: `${String(item.title).slice(0, 120)}${picked ? ` (${picked})` : ""}`.slice(0, 250), qty: part.qty, price: Number(money(price)), image: item.image || "", category: item.category || "", ...(picked ? { options: picked } : {}) });
    }
    if (delivery) fees.push(itemShipFee(item, delivery, ship));
    if (!parcelOf([{ item, qty }], settings)) unweighed.push(item.title);
  }
  await checkLimits(env, settings, lines, delivery);
  const subtotal = Number(money(lines.reduce((t, l) => t + l.price * l.qty, 0)));
  // A live Chit Chats price the buyer chose (checked against this exact cart and address), else the manual fees.
  const live = delivery ? await quotedShipping(env, body, wanted, delivery) : null;
  // USA: the manual fee doesn't cover the import duty, so an order there needs a live price.
  if (!live && delivery && delivery.method === "ship" && delivery.address.country === "US" && chitReady(env)) {
    if (unweighed.length) throw new HttpError(409, `We can't send “${unweighed[0]}” to the USA yet. Please remove it from your cart. You have not been charged.`, "no_us_shipping");
    throw new HttpError(409, "Today's delivery price to the USA isn't available right now. You have not been charged. Please go back to the delivery step and try again in a moment.", "no_us_rate");
  }
  const shipping = live ? live.price : delivery ? Number(money(fees.length ? Math.max(...fees) : feeFor(delivery, ship))) : 0;
  if (delivery && live) delivery.service = `${live.label}${live.days ? ` (${live.days})` : ""}`;
  const tax = taxOf(settings, delivery, subtotal + shipping);
  const total = money(subtotal + shipping + tax.amount);
  return { lines, delivery, subtotal, shipping, tax, total, currency, settings };
}

async function createOrder(env, request) {
  const body = await request.json().catch(() => ({}));
  const { lines, delivery, subtotal, shipping, tax, total, currency } = await prepareCart(env, body);

  const unit = {
    reference_id: "cart",
    custom_id: lines.length === 1 ? `${lines[0].id}|${lines[0].qty}` : "cart",
    description: (lines.length === 1 ? lines[0].title : `${lines.length} pieces from Sruthi Arts`).slice(0, 127),
    amount: { currency_code: currency, value: total, breakdown: { item_total: { currency_code: currency, value: money(subtotal) }, shipping: { currency_code: currency, value: money(shipping) }, ...(tax.amount > 0 ? { tax_total: { currency_code: currency, value: money(tax.amount) } } : {}) } },
    items: lines.map((l) => ({ name: l.title, sku: l.id.slice(0, 127), quantity: String(l.qty), unit_amount: { currency_code: currency, value: money(l.price) }, category: "PHYSICAL_GOODS" })),
  };
  if (delivery && delivery.method === "ship") {
    const a = delivery.address;
    unit.shipping = { type: "SHIPPING", name: { full_name: delivery.name.slice(0, 300) }, address: { address_line_1: a.line1, ...(a.line2 ? { address_line_2: a.line2 } : {}), admin_area_2: a.city, ...(a.region ? { admin_area_1: a.region } : {}), ...(a.postal ? { postal_code: a.postal } : {}), country_code: a.country } };
  }
  const res = await paypal(env, "/v2/checkout/orders", {
    intent: "CAPTURE",
    purchase_units: [unit],
    application_context: {
      brand_name: "Sruthi Arts",
      shipping_preference: !delivery ? "GET_FROM_FILE" : delivery.method === "ship" ? "SET_PROVIDED_ADDRESS" : "NO_SHIPPING",
      user_action: "PAY_NOW",
    },
  });
  if (!res.ok) {
    const issue = res.data && res.data.details && res.data.details[0] && res.data.details[0].issue;
    console.log("paypal create failed", res.status, JSON.stringify(res.data).slice(0, 800));
    if (/ADDRESS|POSTAL|COUNTRY|STATE|CITY/i.test(issue || "")) throw new HttpError(400, "PayPal couldn't accept this address. Please check the postal code, province/state and country.", "paypal_address");
    throw new HttpError(502, "PayPal couldn't start the checkout. Please try again.", "paypal_create");
  }
  // Keep the cart and delivery details privately until the payment is captured (3 hours).
  if (env.ORDERS) await env.ORDERS.put(`pending:${res.data.id}`, JSON.stringify({ lines, delivery, subtotal, shipping, ...taxRec(tax), currency }), { expirationTtl: 3 * 3600 });
  return json({ id: res.data.id, subtotal, shipping, total: Number(total), currency });
}

// ---------- PayPal.me orders (no PayPal Business account needed) ----------
// The customer places the order with their address, the pieces are reserved, and they pay the total on
// Sruthi's PayPal.me link. Sruthi marks it Paid in the studio once the money arrives (or Cancelled, which restocks).
const paypalMeUser = (v) => String(v || "").trim().replace(/^https?:\/\/(www\.)?paypal\.me\//i, "").replace(/^paypal\.me\//i, "").replace(/^@/, "").replace(/[/?#].*$/, "");

async function rateLimited(env, request) {
  if (!env.ORDERS) return false;
  const ip = request.headers.get("cf-connecting-ip") || "local";
  const key = `rl:${ip}:${new Date().toISOString().slice(0, 13)}`;
  const n = Number((await env.ORDERS.get(key)) || 0);
  if (n >= 6) return true;
  await env.ORDERS.put(key, String(n + 1), { expirationTtl: 3700 });
  return false;
}

// Interac e-Transfer (Canada only): the buyer sends the total from their own bank to the shop's e-Transfer email,
// with the order number in the message. Sruthi marks it Paid in the studio when it lands in the bank account.
const etransferOf = (settings) => {
  const e = (settings && settings.etransfer) || {};
  const email = String(e.email || "").trim().toLowerCase();
  return { enabled: e.enabled === true && validEmail(email), email };
};
// Who may pay by e-Transfer: Canadian addresses and local pickup (Toronto), in Canadian dollars.
const etransferAllowed = (delivery, currency) => currency === "CAD" && (delivery.method === "pickup" || (delivery.address && delivery.address.country === "CA"));

async function placeRequest(env, request, ctx) {
  if (!env.ORDERS) throw new HttpError(503, "Orders can't be saved right now. Please message Sruthi on Instagram.", "no_storage");
  if (await rateLimited(env, request)) throw new HttpError(429, "Too many orders from this connection. Please try again later or message Sruthi.", "rate");
  const body = await request.json().catch(() => ({}));
  if (!Array.isArray(body.items)) throw new HttpError(400, "Your cart is empty.", "empty");
  const { lines, delivery, subtotal, shipping, tax, total, currency, settings } = await prepareCart(env, body);
  const payWith = body.payWith === "etransfer" ? "etransfer" : "paypalme";
  const et = etransferOf(settings);
  const user = paypalMeUser(settings.paypal);
  if (payWith === "etransfer") {
    if (!et.enabled) throw new HttpError(400, "Interac e-Transfer isn't available right now. Please choose another way to pay.", "no_etransfer");
    if (!etransferAllowed(delivery, currency)) throw new HttpError(400, "Interac e-Transfer is only for Canadian addresses. Please choose another way to pay.", "etransfer_country");
  } else if (!user) throw new HttpError(503, "Online payment isn't set up yet. Please message Sruthi on Instagram.", "no_paypal");
  const now = Date.now();
  const number = orderNumber();
  // Reserve the pieces so nobody else buys them while this customer pays.
  const stock = await holdPieces(env, lines, number, "Order");
  const payUrl = payWith === "paypalme" ? `https://www.paypal.me/${encodeURIComponent(user)}/${total}${currency}` : "";
  const payTo = payWith === "etransfer" ? et.email : "";
  const order = {
    number, orderId: number, payment: payWith, items: lines, subtotal, shipping, ...taxRec(tax), amount: total, currency, delivery,
    addressText: addressText(delivery), buyer: { name: delivery.name, email: delivery.email }, stock, payUrl, ...(payTo ? { payTo } : {}),
    stockTaken: stock.every((x) => x.left !== null), status: "awaiting", tracking: "", createdAt: new Date(now).toISOString(),
  };
  const key = `order:${String(9999999999999 - now).padStart(13, "0")}:${number.replace(/[^A-Z0-9]/g, "")}`;
  await env.ORDERS.put(key, JSON.stringify(order));
  await env.ORDERS.put(`ordnum:${number}`, key);
  ctx.waitUntil(notifyWhatsApp(env, order).catch((e) => console.log("whatsapp failed", e.message)));
  // No email yet: the buyer's first email is the payment confirmation, sent once the money has arrived.
  return json({ ok: true, number, total: Number(total), currency, payment: payWith, payUrl, ...(payTo ? { payTo } : {}), items: lines.map((l) => ({ id: l.id, title: l.title, qty: l.qty })), method: delivery.method, stock, emailed: false });
}

// Short, readable order number, e.g. SA-K3F9QZ2B (time-based plus two random characters so it never repeats).
const orderNumber = () => `SA-${Date.now().toString(36).toUpperCase().slice(-6)}${Array.from(crypto.getRandomValues(new Uint8Array(2)), (b) => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[b % 32]).join("")}`;

async function captureOrder(env, orderId, ctx, request) {
  if (!/^[A-Z0-9]{5,40}$/.test(orderId)) throw new HttpError(400, "Unknown order.", "bad_order");
  // Only capture PayPal orders this server created (POST /api/orders saves them as pending:<id> with the real
  // prices). A PayPal order made in the browser with the public client ID could carry any amount, so without this
  // check someone could pay $0.01 and still have the piece marked sold to them.
  if (!env.ORDERS) throw new HttpError(503, "Orders can't be saved right now. You have not been charged.", "no_storage");
  const pending = JSON.parse((await env.ORDERS.get(`pending:${orderId}`)) || "null");
  if (!pending || !Array.isArray(pending.lines) || !pending.lines.length) {
    securityLog("capture_unknown_order", request, { orderId });
    throw new HttpError(400, "This checkout has expired. Please start again. You have not been charged.", "bad_order");
  }
  const expected = money(Number(pending.subtotal) + Number(pending.shipping) + Number(pending.tax || 0));
  // Check the PayPal order before taking any money: amount and currency must match what the server priced.
  const check = await paypalGet(env, `/v2/checkout/orders/${orderId}`);
  const amt = check.ok && check.data.purchase_units && check.data.purchase_units[0] && check.data.purchase_units[0].amount;
  if (!amt || amt.value !== expected || amt.currency_code !== pending.currency) {
    securityLog("capture_amount_mismatch", request, { orderId, expected, currency: pending.currency, got: amt ? `${amt.value} ${amt.currency_code}` : "unreadable" });
    throw new HttpError(400, "This payment doesn't match your cart. Please start again. You have not been charged.", "amount_mismatch");
  }
  // Reserve the pieces first: if someone else has just bought them, stop before any money is taken.
  const lines = pending.lines;
  const stock = await holdPieces(env, lines, orderId, "PayPal");
  let res;
  try {
    res = await paypal(env, `/v2/checkout/orders/${orderId}/capture`);
    if (res.status >= 500) throw new Error(`PayPal ${res.status}`);
  }
  catch (e) {
    // PayPal may have taken the money, so the pieces stay reserved and Sruthi checks it.
    securityLog("capture_unclear", request, { orderId, error: e.message });
    await quietly(alertOwner(env, [`Check a PayPal payment: ${orderId}`, `${expected} ${pending.currency}: PayPal didn't answer. If it was paid, send the order; if not, put the pieces back on sale in the studio.`]), "whatsapp");
    throw new HttpError(502, UNCLEAR, "payment_unclear");
  }
  if (!res.ok || res.data.status !== "COMPLETED") await putBack(env, lines, orderId);
  const issue = res.data && res.data.details && res.data.details[0] && res.data.details[0].issue;
  if (issue === "INSTRUMENT_DECLINED") return json({ error: "Your payment method was declined. Please try another.", code: "declined", restart: true }, 402);
  if (!res.ok || res.data.status !== "COMPLETED") throw new HttpError(502, "The payment didn't go through. You have not been charged.", issue || "capture_failed");

  const pu = res.data.purchase_units[0];
  const capture = pu.payments.captures[0];
  // The pending record is single-use: a repeated capture call can't lower the stock twice.
  await env.ORDERS.delete(`pending:${orderId}`);
  const mismatch = capture.amount.value !== expected || capture.amount.currency_code !== pending.currency;
  if (mismatch) securityLog("captured_amount_mismatch", request, { orderId, expected, captured: `${capture.amount.value} ${capture.amount.currency_code}` });

  const payer = res.data.payer || {};
  const ppShip = pu.shipping || {};
  const delivery = (pending && pending.delivery) || {
    method: "ship", name: (ppShip.name && ppShip.name.full_name) || "", email: payer.email_address || "", phone: "", note: "",
    address: { line1: (ppShip.address || {}).address_line_1 || "", line2: (ppShip.address || {}).address_line_2 || "", city: (ppShip.address || {}).admin_area_2 || "", region: (ppShip.address || {}).admin_area_1 || "", postal: (ppShip.address || {}).postal_code || "", country: (ppShip.address || {}).country_code || "" },
  };
  const now = Date.now();
  const order = {
    number: orderNumber(),
    orderId,
    captureId: capture.id,
    items: lines,
    subtotal: pending ? pending.subtotal : Number(capture.amount.value),
    shipping: pending ? pending.shipping : 0,
    amount: capture.amount.value,
    currency: capture.amount.currency_code,
    delivery,
    addressText: addressText(delivery),
    buyer: { name: [payer.name && payer.name.given_name, payer.name && payer.name.surname].filter(Boolean).join(" "), email: payer.email_address || "" },
    // Who paid, as PayPal reports it (can differ from the delivery name).
    payment: "paypal",
    ...(mismatch ? { adminNote: `CHECK: PayPal captured ${capture.amount.value} ${capture.amount.currency_code}, expected ${expected} ${pending.currency}.` } : {}),
    payer: { name: [payer.name && payer.name.given_name, payer.name && payer.name.surname].filter(Boolean).join(" "), email: payer.email_address || "", payerId: payer.payer_id || "", captureId: capture.id },
    paidAt: new Date(now).toISOString(),
    stock,
    status: "new",
    tracking: "",
    createdAt: new Date(now).toISOString(),
  };
  const key = `order:${String(9999999999999 - now).padStart(13, "0")}:${orderId}`;
  if (env.ORDERS) {
    await env.ORDERS.put(key, JSON.stringify(order));
    ctx.waitUntil(env.ORDERS.delete(`pending:${orderId}`));
  }
  ctx.waitUntil(notifyWhatsApp(env, order).catch((e) => console.log("whatsapp failed", e.message)));
  if (env.ORDERS) ctx.waitUntil(emailQuietly(env, key, order, "paid"));
  return json({ ok: true, orderId, number: order.number, items: lines.map((l) => ({ id: l.id, title: l.title, qty: l.qty })), total: order.amount, currency: order.currency, method: delivery.method, buyerName: delivery.name || order.buyer.name, stock, emailed: Boolean(env.RESEND_API_KEY && env.ORDERS) });
}

// Said when a payment company didn't answer: the buyer may have been charged, so never tell them they weren't.
const UNCLEAR = "We couldn't confirm your payment yet, so please don't pay again. If it went through, you'll get a confirmation email within about 30 minutes. If not, nothing is charged and the pieces go back on sale.";

// ---------- Square checkout (Canada and US) ----------
// The server prices the cart, saves the order as "awaiting" with the pieces held, and asks Square for a hosted
// payment page with exactly that total. The order is only marked paid after Square itself says the payment is
// COMPLETED for the right amount and currency — never because the browser says so. Unpaid Square orders are
// cancelled after 30 minutes (the payment page is deleted and the pieces go back on sale; checked every 15 minutes).
// Settings: SQUARE_ENV (sandbox | production), SQUARE_LOCATION_ID, SQUARE_ACCESS_TOKEN (secret),
//   SQUARE_WEBHOOK_SIGNATURE_KEY (secret) and SQUARE_WEBHOOK_URL (the exact URL entered in Square's webhook setup).
const SQUARE_VERSION = "2025-01-23";
const SQUARE_HOLD_MS = 30 * 60 * 1000;
// The hosted page reserves pieces before anyone has paid, so a script could use it to make the shop look sold out.
// Few holds per connection, and few open at once in the whole shop. The normal card form is not affected.
const MAX_OPEN_HOLDS = 8;
const squareBase = (env) => (env.SQUARE_ENV === "production" ? "https://connect.squareup.com" : "https://connect.squareupsandbox.com");
const squareReady = (env) => Boolean(env.SQUARE_ACCESS_TOKEN && env.SQUARE_LOCATION_ID && env.ORDERS);
// Orders paid through Square: cart orders, and auction wins once the winner has opened a card page.
const bySquare = (o) => Boolean(o && (o.payment === "square" || (o.square && o.square.orderId)));
const squareOf = (settings) => ({ enabled: Boolean(settings && settings.square && settings.square.enabled === true) });
// Who may pay with Square: every country we ship to, and local pickup (prepareCart has already checked the address).
const squareAllowed = (delivery) => Boolean(delivery && (delivery.method === "pickup" || (delivery.address && delivery.address.country)));
const cents = (n) => Math.round(Number(n) * 100);
async function square(env, method, path, body) {
  const res = await fetch(`${squareBase(env)}${path}`, {
    method,
    headers: { authorization: `Bearer ${env.SQUARE_ACCESS_TOKEN}`, "square-version": SQUARE_VERSION, "content-type": "application/json", accept: "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(20000),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}
// Square is down, busy or refuses our key: it can't tell us whether something was paid.
const squareUnsure = (r) => r.status >= 500 || r.status === 429 || r.status === 408 || r.status === 401;

async function squareCheckout(env, request, ctx) {
  if (!squareReady(env)) throw new HttpError(503, "Card checkout isn't set up yet. Please choose another way to pay.", "no_square");
  const body = await request.json().catch(() => ({}));
  if (!Array.isArray(body.items)) throw new HttpError(400, "Your cart is empty.", "empty");
  const { lines, delivery, subtotal, shipping, tax, total, currency, settings } = await prepareCart(env, body);
  if (!squareOf(settings).enabled) throw new HttpError(400, "Card checkout isn't switched on. Please choose another way to pay.", "no_square");
  if (!squareAllowed(delivery)) throw new HttpError(400, "Card checkout isn't available for this address. Please message Sruthi.", "square_country");
  if (currency !== "CAD" && currency !== "USD") throw new HttpError(400, "Card checkout needs the shop currency to be CAD.", "square_currency");

  const now = Date.now();
  const number = orderNumber();
  const payToken = randomToken();
  const open = await env.ORDERS.list({ prefix: "sqhold:", limit: MAX_OPEN_HOLDS });
  if (open.keys.length >= MAX_OPEN_HOLDS) {
    securityLog("too_many_holds", request);
    throw new HttpError(503, "Square's payment page is busy right now. Please try again in a few minutes. You have not been charged.", "busy");
  }
  // Hold the pieces while the buyer pays.
  const stock = await holdPieces(env, lines, number, "Card checkout");

  const back = `${shopUrl(env)}/?paid=${encodeURIComponent(number)}&t=${encodeURIComponent(payToken)}`;
  const lineItems = lines.map((l) => ({ name: l.title.slice(0, 255), quantity: String(l.qty), base_price_money: { amount: cents(l.price), currency } }));
  if (shipping > 0) lineItems.push({ name: delivery.method === "pickup" ? "Pickup" : `Delivery (${countryLabel(delivery.address.country)})`, quantity: "1", base_price_money: { amount: cents(shipping), currency } });
  if (tax.amount > 0) lineItems.push({ name: tax.number ? `${tax.label} · GST/HST no. ${tax.number}` : tax.label, quantity: "1", base_price_money: { amount: cents(tax.amount), currency } });
  const res = await square(env, "POST", "/v2/online-checkout/payment-links", {
    idempotency_key: number,
    order: { location_id: env.SQUARE_LOCATION_ID, reference_id: number, line_items: lineItems },
    checkout_options: { redirect_url: back, ask_for_shipping_address: false, accepted_payment_methods: { apple_pay: true, google_pay: true }, ...(validEmail(settings.email) ? { merchant_support_email: settings.email } : {}) },
    pre_populated_data: { buyer_email: delivery.email },
    payment_note: `${env.SQUARE_ENV === "production" ? "" : "TEST "}SruthiArts order ${number}`,
  }).catch((e) => ({ ok: false, status: 0, data: { error: e.message } }));
  const link = res.ok && res.data.payment_link;
  if (!link || !link.url || !link.order_id) {
    console.log("square link failed", res.status, JSON.stringify(res.data).slice(0, 600));
    await putBack(env, lines, number);
    throw new HttpError(502, "Card checkout couldn't start. Please try again in a moment. You have not been charged.", "square_create");
  }
  const order = {
    number, orderId: number, payment: "square", items: lines, subtotal, shipping, ...taxRec(tax), amount: total, currency, delivery,
    addressText: addressText(delivery), buyer: { name: delivery.name, email: delivery.email }, stock,
    stockTaken: stock.every((x) => x.left !== null), status: "awaiting", tracking: "", createdAt: iso(now), payBy: iso(now + SQUARE_HOLD_MS),
    payToken, square: { linkId: link.id, orderId: link.order_id, url: link.url },
    // Sandbox payments use Square's test cards: never real money, never to be shipped.
    ...(env.SQUARE_ENV === "production" ? {} : { test: true, adminNote: "TEST ORDER (Square sandbox) — not real money. Don't ship; cancel it to put the piece back." }),
  };
  const key = orderKey(now, number);
  try {
    await env.ORDERS.put(`sqhold:${number}`, key);
    await env.ORDERS.put(key, JSON.stringify(order));
    await env.ORDERS.put(`ordnum:${number}`, key);
    await env.ORDERS.put(`sqorder:${link.order_id}`, key, { expirationTtl: 30 * 24 * 3600 });
  } catch (e) {
    // The order couldn't be saved: close the payment page and let the pieces go.
    console.log("square order save failed", number, e.message);
    await squareRelease(env, order);
    await env.ORDERS.delete(key).catch(() => {});
    await env.ORDERS.delete(`sqhold:${number}`).catch(() => {});
    await putBack(env, lines, number);
    throw new HttpError(503, "Card checkout couldn't start. Please try again in a moment. You have not been charged.", "no_storage");
  }
  return json({ ok: true, url: link.url, number, token: payToken, total: Number(total), currency });
}

const CANT_CHECK = "We couldn't check the payment with Square just now. Please try again in a minute.";
// Asks Square whether the order is paid in full, for the expected amount. Returns the payment, or null if it isn't.
// Throws when Square can't answer, so "don't know" is never treated as "not paid".
async function squarePaid(env, order) {
  const r = await square(env, "GET", `/v2/orders/${encodeURIComponent(order.square.orderId)}`);
  if (squareUnsure(r)) throw new HttpError(502, CANT_CHECK, "square_unavailable");
  const o = r.ok && r.data.order;
  if (!o) return null;
  const expected = cents(order.amount);
  const tender = (o.tenders || []).find((t) => t.payment_id);
  if (!tender || !o.total_money || o.total_money.amount !== expected || o.total_money.currency !== order.currency) {
    if (tender) console.log(JSON.stringify({ security: "square_amount_mismatch", number: order.number, expected, got: o.total_money }));
    return null;
  }
  const p = await square(env, "GET", `/v2/payments/${encodeURIComponent(tender.payment_id)}`);
  if (squareUnsure(p)) throw new HttpError(502, CANT_CHECK, "square_unavailable");
  const pay = p.ok && p.data.payment;
  if (!pay || pay.status !== "COMPLETED" || !pay.amount_money || pay.amount_money.amount !== expected || pay.amount_money.currency !== order.currency || pay.order_id !== order.square.orderId) return null;
  return pay;
}

// Marks a Square order paid once (re-reads it first, so the return page and the webhook can't both do it).
async function squareFinalize(env, key, ctx) {
  const order = JSON.parse((await env.ORDERS.get(key)) || "null");
  if (!order || !bySquare(order)) return { order, paid: false };
  if (order.status !== "awaiting" && order.paidAt) return { order, paid: true };
  const pay = await squarePaid(env, order);
  if (!pay) return { order, paid: false };
  const fresh = JSON.parse((await env.ORDERS.get(key)) || "null") || order;
  if (fresh.paidAt) return { order: fresh, paid: true };
  const late = fresh.status === "cancelled";
  let gone = false;
  if (late && !fresh.stockTaken && fresh.payment !== "auction") {
    // Paid after the hold lapsed: take the pieces again if they're still there, and flag it for Sruthi.
    try { fresh.stock = await holdPieces(env, fresh.items || [], fresh.number, "Late card payment"); fresh.stockTaken = true; }
    catch { gone = true; }
  }
  const card = pay.card_details && pay.card_details.card;
  Object.assign(fresh, {
    status: "new", paidAt: iso(Date.now()), updatedAt: iso(Date.now()), captureId: pay.id, amount: money(pay.amount_money.amount / 100),
    payer: { name: fresh.delivery.name, email: pay.buyer_email_address || fresh.delivery.email, captureId: pay.id, card: card ? `${card.card_brand || "Card"} ••${card.last_4 || ""}` : (pay.source_type || "") },
    ...(late ? { adminNote: fresh.payment === "auction" ? "CHECK: paid after this win was cancelled. If the piece went to another bidder, refund this payment in Square." : gone ? "CHECK: paid after the hold had lapsed, and a piece has since been sold. Refund this payment in Square, or message the buyer." : "CHECK: paid after the hold had lapsed. The pieces were still available and are reserved again." } : {}),
  });
  await env.ORDERS.put(key, JSON.stringify(fresh));
  await env.ORDERS.delete(`sqhold:${fresh.number}`).catch(() => {});
  if (gone) ctx.waitUntil(quietly(alertOwner(env, [`Refund needed? ${fresh.number}`, "This buyer paid late and the piece was already sold to someone else. Check it in the studio."]), "whatsapp"));
  else ctx.waitUntil(emailQuietly(env, key, fresh, "paid"));
  ctx.waitUntil(notifyWhatsApp(env, fresh).catch((e) => console.log("whatsapp failed", e.message)));
  return { order: fresh, paid: true };
}

async function squareConfirm(env, request, ctx) {
  const url = new URL(request.url);
  const number = String(url.searchParams.get("n") || "");
  if (!/^SA-[A-Z0-9]{4,16}$/.test(number) || !env.ORDERS) throw new HttpError(404, "Order not found.", "not_found");
  const found = await findOrder(env, number);
  if (!found || !bySquare(found.order) || !safeEqual(url.searchParams.get("t") || "", found.order.payToken || "")) throw new HttpError(404, "Order not found.", "not_found");
  // If Square can't answer right now, say "not yet": the shop page asks again.
  const { order, paid } = await squareFinalize(env, found.key, ctx).catch((e) => { console.log("confirm check failed", number, e.message); return { order: found.order, paid: false }; });
  return json({
    ok: true, paid, number, status: order.status, total: Number(order.amount), currency: order.currency, method: order.delivery.method, payment: "square",
    items: (order.items || []).map((l) => ({ id: l.id, title: l.title, qty: l.qty })), stock: order.stock || [], emailed: paid && Boolean(env.RESEND_API_KEY),
    ...(paid ? {} : { payUrl: order.status === "awaiting" ? order.square.url : "" }),
  });
}

// Square signs each notice: base64 HMAC-SHA256 of (notification URL + raw body) with the subscription's key.
async function squareWebhook(env, request, ctx) {
  if (!env.SQUARE_WEBHOOK_SIGNATURE_KEY || !env.SQUARE_WEBHOOK_URL || !env.ORDERS) return json({ ok: false }, 503);
  const raw = await request.text();
  const key = await crypto.subtle.importKey("raw", enc.encode(env.SQUARE_WEBHOOK_SIGNATURE_KEY), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(env.SQUARE_WEBHOOK_URL + raw)));
  let b = ""; for (const x of sig) b += String.fromCharCode(x);
  if (!safeEqual(btoa(b), request.headers.get("x-square-hmacsha256-signature") || "")) {
    securityLog("square_webhook_bad_signature", request);
    return json({ ok: false }, 401);
  }
  let evt; try { evt = JSON.parse(raw); } catch { return json({ ok: false }, 400); }
  const pay = evt && evt.data && evt.data.object && evt.data.object.payment;
  if (pay && pay.order_id && pay.status === "COMPLETED") {
    const k = await env.ORDERS.get(`sqorder:${pay.order_id}`);
    if (k) ctx.waitUntil(squareFinalize(env, k, ctx).catch((e) => console.log("square finalize failed", e.message)));
  }
  return json({ ok: true });
}
// ---------- Square payments on the checkout page (Web Payments SDK) ----------
// The card fields and wallet buttons run inside Square's own secure frames on the shop page; the browser only ever
// sends us a one-time token. The server prices the cart, holds the pieces, then asks Square to charge exactly that
// total. Nothing is confirmed unless Square answers COMPLETED for that amount and currency.
function squareConfig(env) {
  if (!squareReady(env) || !env.SQUARE_APP_ID) return json({ ready: false });
  return json({ ready: true, appId: env.SQUARE_APP_ID, locationId: env.SQUARE_LOCATION_ID, env: env.SQUARE_ENV === "production" ? "production" : "sandbox" }, 200, { "cache-control": "public, max-age=300" });
}
const SQUARE_DECLINES = {
  CARD_DECLINED: "Your card was declined. Please try another card or payment method.",
  GENERIC_DECLINE: "Your card was declined. Please try another card or payment method.",
  INSUFFICIENT_FUNDS: "Your card was declined for insufficient funds. Please try another card.",
  CVV_FAILURE: "The security code (CVV) didn't match. Please check it and try again.",
  ADDRESS_VERIFICATION_FAILURE: "The postal code didn't match your card. Please check it and try again.",
  EXPIRATION_FAILURE: "The expiry date doesn't match this card. Please check the month and year on the card and try again.",
  INVALID_EXPIRATION: "The expiry date isn't valid. Please check it and try again.",
  INVALID_CARD: "That card number isn't valid. Please check it and try again.",
  CARD_EXPIRED: "That card has expired. Please use another card.",
  VERIFY_CVV_FAILURE: "The security code (CVV) didn't match. Please check it and try again.",
  VERIFY_AVS_FAILURE: "The postal code didn't match your card. Please check it and try again.",
  CARD_DECLINED_VERIFICATION_REQUIRED: "Your bank needs to verify this payment. Please try again and complete the check.",
  TRANSACTION_LIMIT: "This amount is over your card's limit. Please try another card.",
  PAYMENT_LIMIT_EXCEEDED: "This amount is over the limit for card payments. Please message Sruthi.",
  CARD_NOT_SUPPORTED: "Your card can't be used for this payment. Please try another card (Visa or Mastercard).",
  UNSUPPORTED_CARD_BRAND: "We can't take this type of card. Please try a Visa or Mastercard.",
  CARD_DECLINED_CALL_ISSUER: "Your bank declined this payment. Please call your bank to allow it, or try another card.",
  INVALID_ACCOUNT: "Your bank couldn't match this card to an account. Please check with your bank or try another card.",
  INVALID_CARD_DATA: "Those card details didn't work. Please check them and try again.",
};
// Indian banks keep international online payments switched off until the cardholder turns them on, so a refusal by
// the bank there says so, and the shop page adds how to contact Sruthi for the piece (help: "india"). Codes with a clear cause of their own (wrong CVV, expired card) keep their message.
const BANK_REFUSED = new Set(["CARD_DECLINED", "GENERIC_DECLINE", "CARD_NOT_SUPPORTED", "CARD_DECLINED_CALL_ISSUER", "CARD_DECLINED_VERIFICATION_REQUIRED", "INVALID_ACCOUNT", "TRANSACTION_LIMIT"]);
const INDIA_DECLINE = "Your payment didn't go through, and you have not been charged. It looks like your bank isn't accepting international transactions on this card.";
const toIndia = (delivery) => Boolean(delivery && delivery.address && delivery.address.country === "IN");
// Buyers in India get the contact buttons unless the cause is something they can fix themselves (wrong CVV, expired card).
const indiaHelp = (code, delivery) => toIndia(delivery) && (BANK_REFUSED.has(code) || !SQUARE_DECLINES[code]);
function declineMessage(code, delivery) {
  if (BANK_REFUSED.has(code) && toIndia(delivery)) return INDIA_DECLINE;
  return SQUARE_DECLINES[code] || "The payment didn't go through. You have not been charged. Please try again or use another card.";
}
async function squarePay(env, request, ctx) {
  if (!squareReady(env)) throw new HttpError(503, "Card payments aren't set up yet. Please choose another way to pay.", "no_square");
  const body = await request.json().catch(() => ({}));
  if (!Array.isArray(body.items)) throw new HttpError(400, "Your cart is empty.", "empty");
  const sourceId = String(body.sourceId || "");
  if (!/^[A-Za-z0-9:_\-]{10,300}$/.test(sourceId)) throw new HttpError(400, "Your payment details didn't come through. Please try again.", "bad_source");
  const method = ["card", "apple_pay", "google_pay"].includes(body.method) ? body.method : "card";
  const { lines, delivery, subtotal, shipping, tax, total, currency, settings } = await prepareCart(env, body);
  if (!squareOf(settings).enabled) throw new HttpError(400, "Card payments aren't switched on. Please choose another way to pay.", "no_square");
  if (!squareAllowed(delivery)) throw new HttpError(400, "Card payments aren't available for this address. Please message Sruthi.", "square_country");
  if (currency !== "CAD" && currency !== "USD") throw new HttpError(400, "Card payments need the shop currency to be CAD.", "square_currency");

  const now = Date.now();
  const number = orderNumber();
  const test = env.SQUARE_ENV !== "production";
  const stock = await holdPieces(env, lines, number, "Card");
  const order = {
    number, orderId: number, payment: "square", method, items: lines, subtotal, shipping, ...taxRec(tax), amount: total, currency, delivery,
    addressText: addressText(delivery), buyer: { name: delivery.name, email: delivery.email }, stock, stockTaken: true,
    status: "new", tracking: "", createdAt: iso(now),
    ...(test ? { test: true, adminNote: "TEST ORDER (Square sandbox) — not real money. Don't ship; cancel it to put the piece back." } : {}),
  };
  // Written down before charging. If anything breaks after this (no answer from Square, the order can't be saved),
  // settleTry finds the payment at Square and finishes the order, or puts the pieces back if nothing was charged.
  const tryKey = `sqtry:${number}`;
  try { await env.ORDERS.put(tryKey, JSON.stringify({ at: now, order })); }
  catch (e) {
    console.log("square try save failed", number, e.message);
    await putBack(env, lines, number);
    throw new HttpError(503, "We couldn't start the payment. Please try again in a moment. You have not been charged.", "no_storage");
  }
  const charge = {
    source_id: sourceId,
    idempotency_key: number,
    amount_money: { amount: cents(total), currency },
    location_id: env.SQUARE_LOCATION_ID,
    reference_id: number,
    note: `${test ? "TEST " : ""}SruthiArts order ${number}: ${lines.map((l) => `${l.title} x${l.qty}`).join(", ")}`.slice(0, 500),
    buyer_email_address: delivery.email,
    autocomplete: true,
  };
  // No clear answer? Ask again with the same idempotency key: Square returns the first result and never charges twice.
  let pay = null, code = "", refused = false, unsure = false;
  for (let attempt = 0; attempt < 3 && !pay && !refused; attempt++) {
    if (attempt) await new Promise((r) => setTimeout(r, 700 * attempt));
    let res;
    try { res = await square(env, "POST", "/v2/payments", charge); }
    catch (e) { console.log("square pay no answer", number, e.message); unsure = true; continue; }
    if (res.ok && res.data.payment) { pay = res.data.payment; break; }
    code = (res.data && res.data.errors && res.data.errors[0] && res.data.errors[0].code) || "";
    // Every code Square gave, plus the card's brand and type and the delivery country (never the number), so a decline can be explained.
    const failed = (res.data && res.data.payment && res.data.payment.card_details && res.data.payment.card_details.card) || {};
    console.log("square pay failed", number, res.status, code, JSON.stringify({
      method, to: delivery.address ? delivery.address.country : "", brand: failed.card_brand || "", type: failed.card_type || "",
      errors: ((res.data && res.data.errors) || []).map((e) => `${e.category || ""}/${e.code || ""}: ${String(e.detail || "").slice(0, 150)}`),
    }));
    // 409 = the first try with this key is still running.
    if (res.ok || res.status >= 500 || res.status === 408 || res.status === 409 || res.status === 429) { unsure = true; continue; }
    // A plain decline is final. After an unanswered try, "card already used" could mean that try went through.
    if (unsure && /USED|IDEMPOTENCY/.test(code)) break;
    refused = true;
  }
  if (refused || (pay && ["FAILED", "CANCELED"].includes(pay.status))) {
    await putBack(env, lines, number);
    await env.ORDERS.delete(tryKey).catch(() => {});
    throw new HttpError(402, declineMessage(code, delivery), code ? code.toLowerCase() : "square_failed", indiaHelp(code, delivery) ? "india" : undefined);
  }
  if (!paidInFull(pay, order)) {
    securityLog("square_pay_unclear", request, { number, expected: cents(total), status: pay ? pay.status : "no answer", got: pay ? pay.amount_money : null });
    ctx.waitUntil(new Promise((r) => setTimeout(r, 15000)).then(() => settleTry(env, tryKey, ctx)).catch((e) => console.log("settle failed", number, e.message)));
    throw new HttpError(502, `${UNCLEAR} Your order number is ${number}.`, "payment_unclear");
  }
  // Charged. Saving can't undo that, so a failed save is finished by settleTry and the buyer still hears "paid".
  await savePaidTry(env, tryKey, order, pay, ctx).catch((e) => console.log("square order save failed, will be finished later", number, e.message));
  return json({ ok: true, paid: true, number, total: Number(order.amount), currency, method: delivery.method, payment: "square", items: lines.map((l) => ({ id: l.id, title: l.title, qty: l.qty })), stock, emailed: Boolean(env.RESEND_API_KEY) });
}

const paidInFull = (pay, order) => Boolean(pay && pay.status === "COMPLETED" && pay.amount_money && pay.amount_money.amount === cents(order.amount) && pay.amount_money.currency === order.currency);
// Turns a charged card try into a paid order (once: the order's key comes from the try, and it's re-read first).
async function savePaidTry(env, tryKey, order, pay, ctx) {
  const key = orderKey(Date.parse(order.createdAt), order.number);
  const card = pay.card_details && pay.card_details.card;
  const wallet = pay.wallet_details && pay.wallet_details.brand;
  const via = order.method === "apple_pay" ? "Apple Pay · " : order.method === "google_pay" ? "Google Pay · " : "";
  Object.assign(order, {
    amount: money(pay.amount_money.amount / 100), paidAt: iso(Date.now()), captureId: pay.id,
    payer: { name: order.delivery.name, email: pay.buyer_email_address || order.delivery.email, captureId: pay.id, card: card ? `${via}${card.card_brand || "Card"} ••${card.last_4 || ""}` : wallet || order.method },
  });
  if (!(await env.ORDERS.get(key))) {
    await env.ORDERS.put(key, JSON.stringify(order));
    ctx.waitUntil(emailQuietly(env, key, order, "paid"));
    ctx.waitUntil(notifyWhatsApp(env, order).catch((e) => console.log("whatsapp failed", e.message)));
  }
  await env.ORDERS.put(`ordnum:${order.number}`, key);
  await env.ORDERS.delete(tryKey);
}
// Looks up a card try at Square by our order number. Throws when Square can't answer.
async function findPayment(env, number, at) {
  let cursor = "";
  for (let page = 0; page < 10; page++) {
    const q = new URLSearchParams({ location_id: env.SQUARE_LOCATION_ID, begin_time: iso(at - 5 * 60000), end_time: iso(at + 15 * 60000), limit: "100", ...(cursor ? { cursor } : {}) });
    const r = await square(env, "GET", `/v2/payments?${q}`);
    if (!r.ok) throw new Error(`Square payments list ${r.status}`);
    const hits = (r.data.payments || []).filter((p) => p.reference_id === number);
    const hit = hits.find((p) => p.status === "COMPLETED") || hits[0];
    if (hit) return hit;
    cursor = r.data.cursor || "";
    if (!cursor) return null;
  }
  throw new Error("Square payments list too long");
}
// Finishes a card try that never got a clear answer: paid → save the order; not paid after 10 minutes → put back.
const TRY_WAIT_MS = 10 * 60 * 1000;
async function settleTry(env, tryKey, ctx) {
  const t = JSON.parse((await env.ORDERS.get(tryKey)) || "null");
  if (!t || !t.order) return "gone";
  const { order } = t;
  if (await env.ORDERS.get(orderKey(Date.parse(order.createdAt), order.number))) {
    await env.ORDERS.put(`ordnum:${order.number}`, orderKey(Date.parse(order.createdAt), order.number));
    await env.ORDERS.delete(tryKey);
    return "saved";
  }
  const pay = await findPayment(env, order.number, t.at);
  if (paidInFull(pay, order)) { await savePaidTry(env, tryKey, order, pay, ctx); return "paid"; }
  if (Date.now() - t.at < TRY_WAIT_MS) return "waiting";
  if (pay && pay.status === "COMPLETED") {
    // Charged, but not the amount we asked for: never put the piece back by itself; Sruthi decides.
    if (!t.told) {
      await alertOwner(env, [`Check a Square payment: ${order.number}`, `Expected ${order.amount} ${order.currency}, but Square shows a different amount. Check it in Square before sending anything.`]);
      await env.ORDERS.put(tryKey, JSON.stringify({ ...t, told: true }));
    }
    return "mismatch";
  }
  // Authorised but not taken: release the buyer's money before the piece goes back on sale.
  if (pay && pay.status === "APPROVED") {
    const c = await square(env, "POST", `/v2/payments/${encodeURIComponent(pay.id)}/cancel`, {});
    if (!c.ok) throw new Error(`Square cancel ${c.status}`);
  } else if (pay && !["FAILED", "CANCELED"].includes(pay.status)) return "waiting";
  await env.ORDERS.delete(tryKey); // first, so a second run can't put the pieces back twice
  await putBack(env, order.items || [], order.number);
  return "released";
}

// Hold lapsed: delete the payment page so it can't be paid any more.
async function squareRelease(env, o) {
  if (o.square && o.square.linkId && env.SQUARE_ACCESS_TOKEN) await square(env, "DELETE", `/v2/online-checkout/payment-links/${encodeURIComponent(o.square.linkId)}`).catch(() => {});
}

// ---------- WhatsApp ----------
async function notifyWhatsApp(env, o) {
  const line = (s) => String(s || "—").replace(/\s+/g, " ").trim();
  const what = o.items.map((l) => `${l.title} x${l.qty}`).join(", ");
  const d = o.delivery;
  const where = d.method === "pickup" ? "Customer will pick up (message them to arrange)" : o.addressText;
  const stockNote = o.stock.some((s) => s.left === null)
    ? "Stock NOT updated for some items — check the studio."
    : o.stock.filter((s) => s.left === 0).length ? `Now sold out: ${o.stock.filter((s) => s.left === 0).map((s) => (o.items.find((l) => l.id === s.id) || {}).title || s.id).join(", ")}` : "Stock updated.";
  if (env.CALLMEBOT_PHONE && env.CALLMEBOT_APIKEY) {
    const text = [
      `${o.test ? "TEST (sandbox, not real money) — " : ""}New order ${o.number}: ${what}`,
      o.status === "awaiting"
        ? `To pay by ${o.payment === "etransfer" ? "Interac e-Transfer" : "PayPal.me"}: ${o.amount} ${o.currency}${o.shipping ? ` (incl. ${o.shipping} delivery)` : ""} — check ${o.payment === "etransfer" ? "the bank" : "PayPal"}, then mark Paid in the studio`
        : `Paid: ${o.amount} ${o.currency}${o.shipping ? ` (incl. ${o.shipping} delivery${Number(o.tax) > 0 ? `, ${o.tax} ${o.taxLabel || "tax"}` : ""})` : Number(o.tax) > 0 ? ` (incl. ${o.tax} ${o.taxLabel || "tax"})` : ""}`,
      `Customer: ${line(d.name)} · ${line(d.email)}${d.phone ? ` · ${d.phone}` : ""}`,
      d.method === "pickup" ? `Pickup: ${where}` : `Ship to: ${line(d.name)}, ${line(where)}`,
      d.note ? `Note: ${line(d.note)}` : "",
      stockNote,
    ].filter(Boolean).join("\n");
    const url = `https://api.callmebot.com/whatsapp.php?phone=${encodeURIComponent(env.CALLMEBOT_PHONE)}&text=${encodeURIComponent(text)}&apikey=${encodeURIComponent(env.CALLMEBOT_APIKEY)}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`CallMeBot ${res.status}`);
    return;
  }
  if (env.WHATSAPP_TOKEN && env.WHATSAPP_PHONE_NUMBER_ID && env.WHATSAPP_TO) {
    // Template body must have 4 variables, e.g. "New order: {{1}} for {{2}}. Buyer: {{3}}. Ship to: {{4}}."
    const params = [`${o.number} ${what}`, `${o.amount} ${o.currency}`, `${line(d.name)} ${line(d.email)} ${d.phone || ""}`, `${line(where)}. ${stockNote}`];
    const res = await fetch(`https://graph.facebook.com/${env.WHATSAPP_API_VERSION || "v21.0"}/${env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
      method: "POST",
      headers: { authorization: `Bearer ${env.WHATSAPP_TOKEN}`, "content-type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: env.WHATSAPP_TO,
        type: "template",
        template: { name: env.WHATSAPP_TEMPLATE || "new_order", language: { code: env.WHATSAPP_LANG || "en" }, components: [{ type: "body", parameters: params.map((text) => ({ type: "text", text: text.slice(0, 1000) })) }] },
      }),
    });
    if (!res.ok) throw new Error(`WhatsApp Cloud API ${res.status}: ${await res.text()}`);
  }
}

// ---------- Admin (orders) ----------
// Admin = a GitHub token with write (push) access to the shop repo. Failed attempts are logged, and an IP with too
// many failures in an hour is blocked for the rest of that hour.
async function requireAdmin(env, request) {
  const failKey = `rl:adminfail:${ipOf(request)}:${iso(Date.now()).slice(0, 13)}`;
  if (env.ORDERS && Number((await env.ORDERS.get(failKey)) || 0) >= LIMITS.adminFail) {
    securityLog("admin_blocked", request);
    throw new HttpError(429, "Too many failed logins from this connection. Please try again in an hour.", "rate");
  }
  const fail = async (status, message, code) => {
    securityLog("admin_auth_failed", request, { reason: code });
    if (env.ORDERS) await underLimit(env, failKey, Number.MAX_SAFE_INTEGER, 3700);
    throw new HttpError(status, message, code);
  };
  const token = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) return fail(401, "Please log in again.", "no_token");
  if (token.length > 255 || !/^[A-Za-z0-9_.-]+$/.test(token)) return fail(401, "Please log in again.", "bad_token");
  const res = await gh(env, `/repos/${env.GITHUB_REPO}`, {}, token);
  const body = res.ok ? await res.json() : {};
  if (!body.permissions || !body.permissions.push) return fail(403, "This GitHub account can't manage the shop.", "forbidden");
}
const STATUSES = ["awaiting", "new", "packed", "shipped", "cancelled"];
async function listOrders(env) {
  if (!env.ORDERS) return json({ orders: [], note: "Orders storage (KV) is not connected yet." });
  const keys = [];
  let cursor;
  do { const page = await env.ORDERS.list({ prefix: "order:", limit: 1000, cursor }); keys.push(...page.keys); cursor = page.list_complete ? null : page.cursor; } while (cursor && keys.length < 5000);
  const orders = await Promise.all(keys.map(async (k) => ({ key: k.name, ...JSON.parse((await env.ORDERS.get(k.name)) || "{}") })));
  return json({ orders });
}
async function updateOrder(env, request, key, ctx) {
  if (!env.ORDERS || !/^order:[0-9]{13}:[A-Z0-9]+$/.test(key)) throw new HttpError(404, "Order not found.", "not_found");
  const body = await request.json().catch(() => ({}));
  const current = await env.ORDERS.get(key);
  if (!current) throw new HttpError(404, "Order not found.", "not_found");
  const patch = {};
  if (body.status !== undefined) {
    if (!STATUSES.includes(body.status)) throw new HttpError(400, `Status must be one of ${STATUSES.join(", ")}.`, "bad_status");
    patch.status = body.status;
  }
  if (body.tracking !== undefined) patch.tracking = clean(body.tracking, 200);
  if (body.adminNote !== undefined) patch.adminNote = clean(body.adminNote, 500);
  const prev = JSON.parse(current);
  // PayPal.me payments are checked by hand, so the studio records who paid and the PayPal transaction ID.
  if (body.payer && typeof body.payer === "object") {
    patch.payer = { ...(prev.payer || {}), name: clean(body.payer.name, 80), email: clean(body.payer.email, 120).toLowerCase(), captureId: clean(body.payer.captureId, 40).toUpperCase() };
  }
  if (patch.status === "new" && prev.status === "awaiting") patch.paidAt = new Date().toISOString();
  let order = { ...prev, ...patch, updatedAt: new Date().toISOString() };
  // Close an open Square payment page, so a cancelled order can't be paid.
  if (patch.status === "cancelled" && prev.status === "awaiting" && bySquare(prev)) {
    await squareRelease(env, prev);
    // …unless the buyer paid a moment ago.
    if (squareReady(env) && prev.square && (await squareFinalize(env, key, ctx)).paid) throw new HttpError(409, "This order has just been paid, so it wasn't cancelled. Refresh to see it.", "paid");
  }
  // Cancelling an order puts its reserved pieces back; restoring it reserves them again.
  if (patch.status === "cancelled" && order.stockTaken) {
    await putBack(env, order.items || [], order.number);
    order.stockTaken = false;
  } else if (patch.status && patch.status !== "cancelled" && prev.status === "cancelled" && !order.stockTaken && order.payment !== "auction") {
    // An auction piece stays sold the whole time, so there is nothing to take again.
    const own = (order.items || []).map((l) => ({ ...l }));
    try { await holdPieces(env, own, order.number, "Restored"); }
    catch (e) { throw new HttpError(409, e.code === "sold_out" || e.code === "not_enough" ? "This order can't be restored: a piece in it isn't in stock any more. If you do have it, raise its stock first." : "The stock couldn't be updated just now. Please try again.", e.code); }
    order.stockTaken = true;
  }
  await env.ORDERS.put(key, JSON.stringify(order));
  // Let the buyer know: payment received (PayPal.me marked paid), shipped, or tracking added after shipping.
  // Pickups get no shipping email. The studio's toast says when one went out.
  const ship = order.delivery && order.delivery.method !== "pickup";
  const kind = patch.status === "new" && prev.status === "awaiting" ? "paid"
    : patch.status === "shipped" && prev.status !== "shipped" && ship ? "shipped"
    : order.status === "shipped" && ship && patch.tracking && patch.tracking !== prev.tracking && (order.emailed || {}).shipped ? "tracking"
    : "";
  const emailedNow = kind && (await emailQuietly(env, key, order, kind)) ? kind : "";
  return json({ key, ...order, emailedNow });
}

// JSON placed inside an inline <script>: escape "<" so a value can never close the script tag early.
const safeJs = (jsonText) => String(jsonText).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");

// ---------- GitHub OAuth for the admin (Decap/Sveltia popup protocol) ----------
function oauthStart(env, request) {
  const url = new URL(request.url);
  const state = crypto.randomUUID();
  // Only the scopes the Studio needs; a crafted /auth?scope=… link can't ask GitHub for more.
  const asked = url.searchParams.get("scope") || "public_repo";
  const scope = asked === "repo" ? "repo" : "public_repo";
  const auth = new URL("https://github.com/login/oauth/authorize");
  auth.searchParams.set("client_id", env.GITHUB_OAUTH_CLIENT_ID);
  auth.searchParams.set("scope", scope);
  auth.searchParams.set("state", state);
  auth.searchParams.set("redirect_uri", `${url.origin}/callback`);
  return new Response(null, { status: 302, headers: { location: auth.toString(), "set-cookie": `oauth_state=${state}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=600` } });
}
async function oauthCallback(env, request) {
  const url = new URL(request.url);
  const cookie = (request.headers.get("cookie") || "").match(/oauth_state=([^;]+)/);
  let payload;
  if (!cookie || cookie[1] !== url.searchParams.get("state")) {
    payload = `authorization:github:error:${JSON.stringify({ message: "Login expired. Please try again." })}`;
  } else {
    const res = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: { accept: "application/json", "content-type": "application/json" },
      body: JSON.stringify({ client_id: env.GITHUB_OAUTH_CLIENT_ID, client_secret: env.GITHUB_OAUTH_CLIENT_SECRET, code: url.searchParams.get("code") }),
    });
    const data = await res.json().catch(() => ({}));
    payload = data.access_token
      ? `authorization:github:success:${JSON.stringify({ token: data.access_token, provider: "github" })}`
      : `authorization:github:error:${JSON.stringify({ message: data.error_description || "GitHub login failed." })}`;
  }
  const origins = JSON.stringify((env.ALLOWED_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean));
  const html = `<!doctype html><meta charset="utf-8"><title>Signing in…</title><p style="font:16px system-ui;padding:24px">Signing in…</p><script>
const allowed = ${safeJs(origins)}; const msg = ${safeJs(JSON.stringify(payload))};
function receive(e) { if (!allowed.includes(e.origin)) return; window.opener.postMessage(msg, e.origin); window.removeEventListener("message", receive); setTimeout(() => window.close(), 200); }
window.addEventListener("message", receive);
allowed.forEach((o) => window.opener && window.opener.postMessage("authorizing:github", o));
</script>`;
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "set-cookie": "oauth_state=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0", "cache-control": "no-store", "content-security-policy": "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; frame-ancestors 'none'" } });
}

// ---------- Shared helpers for auctions and payments ----------
const HOUR = 3600 * 1000;
const PAY_WINDOW_MS = 48 * HOUR; // unpaid orders (PayPal.me and auction wins) lapse after this
const SNIPE_MS = 2 * 60 * 1000; // a bid in the last 2 minutes pushes the end to now + 2 minutes
const BIDDER_TTL_MS = 30 * 24 * HOUR;
const CODE_TTL_S = 600;
const iso = (ms) => new Date(ms).toISOString();
const round2 = (n) => Math.round(Number(n) * 100) / 100;
const ipOf = (request) => request.headers.get("cf-connecting-ip") || "local";
const orderKey = (now, number) => `order:${String(9999999999999 - now).padStart(13, "0")}:${number.replace(/[^A-Z0-9]/g, "")}`;
const shopUrl = (env) => (env.SHOP_URL || String(env.ALLOWED_ORIGINS || "").split(",")[0] || "").trim().replace(/\/+$/, "");
// "Priya" → "Pr***": enough to recognise your own bid, not enough to identify anyone.
const mask = (name) => `${String(name || "?").trim().slice(0, 2)}***`;
const fmtMoney = (n, currency) => { try { return new Intl.NumberFormat("en-CA", { style: "currency", currency: currency || "CAD", maximumFractionDigits: 2, minimumFractionDigits: 0 }).format(n); } catch { return `$${n}`; } };

const b64url = (buf) => { let bin = ""; for (const b of new Uint8Array(buf)) bin += String.fromCharCode(b); return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
const unb64url = (s) => { const t = String(s).replace(/-/g, "+").replace(/_/g, "/"); return dec.decode(Uint8Array.from(atob(t + "=".repeat((4 - (t.length % 4)) % 4)), (c) => c.charCodeAt(0))); };
async function hmac(secret, text) {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64url(await crypto.subtle.sign("HMAC", key, enc.encode(text)));
}
const sha256 = async (text) => b64url(await crypto.subtle.digest("SHA-256", enc.encode(text)));
const safeEqual = (a, b) => { a = String(a); b = String(b); if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; };
const randomToken = () => b64url(crypto.getRandomValues(new Uint8Array(18)));

// Counts requests per key in KV; false once the limit is reached. KV is eventually consistent, so limits are approximate.
async function underLimit(env, key, limit, ttlSeconds) {
  const n = Number((await env.ORDERS.get(key)) || 0);
  if (n >= limit) return false;
  await env.ORDERS.put(key, String(n + 1), { expirationTtl: Math.max(60, ttlSeconds) });
  return true;
}

// ---------- Email (Resend) ----------
const escHtml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const textToHtml = (t) => `<div style="font:15px/1.55 system-ui,-apple-system,Segoe UI,sans-serif;color:#3b1d2c;max-width:560px">${escHtml(t).split(/\n{2,}/).map((p) => `<p>${p.replace(/\n/g, "<br>").replace(/(https:\/\/[^\s<]+)/g, '<a href="$1" style="color:#a8325e">$1</a>')}</p>`).join("")}</div>`;
async function sendEmail(env, to, subject, text, replyTo = "") {
  if (!env.RESEND_API_KEY) throw new Error("RESEND_API_KEY is not set");
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({ from: env.RESEND_FROM || "Sruthi Arts <auctions@sruthiarts.com>", to: [to], subject, text, html: textToHtml(text), ...(validEmail(replyTo) ? { reply_to: replyTo } : {}) }),
  });
  if (!res.ok) throw new Error(`Resend ${res.status}: ${(await res.text()).slice(0, 200)}`);
}
const validEmail = (v) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(v || "").trim());

// ---------- Order emails to buyers ----------
// placed (PayPal.me: how to pay), paid, shipped (with tracking when there is one), tracking (added after shipping),
// cancelled (unpaid after 48 hours). Each goes out once per order (order.emailed records when). Sending is
// best-effort: a failed email never blocks or undoes an order. Needs RESEND_API_KEY; replies go to settings.email.
const firstName = (o) => String((o.delivery && o.delivery.name) || (o.buyer && o.buyer.name) || "").trim().split(/\s+/)[0] || "there";
const buyerEmail = (o) => String((o.delivery && o.delivery.email) || (o.buyer && o.buyer.email) || "").trim();
const itemsText = (o) => (o.items || []).map((l) => `• ${l.title} × ${l.qty}${Number(l.price) > 0 ? ` — ${fmtMoney(Number(l.price) * Number(l.qty || 1), o.currency)}` : ""}`).join("\n");
function totalsText(o) {
  const pickup = o.delivery && o.delivery.method === "pickup";
  return [
    `Items: ${fmtMoney(Number(o.subtotal || 0), o.currency)}`,
    `${pickup ? "Pickup" : "Delivery"}: ${Number(o.shipping) > 0 ? fmtMoney(Number(o.shipping), o.currency) : "Free"}`,
    ...(Number(o.tax) > 0 ? [`${o.taxLabel || "GST/HST"}: ${fmtMoney(Number(o.tax), o.currency)}`] : []),
    `Total: ${fmtMoney(Number(o.amount || 0), o.currency)} ${o.currency || ""}`.trim(),
    ...(Number(o.tax) > 0 && o.taxNumber ? [`GST/HST registration no. ${o.taxNumber} (17222980 Canada Inc., operating as SruthiArts)`] : []),
  ].join("\n");
}
const countryLabel = (c) => { try { return new Intl.DisplayNames(["en"], { type: "region" }).of(c) || c; } catch { return c; } };
function whereText(o) {
  const d = o.delivery || {};
  if (d.method === "pickup") return "Pickup: I'll message you to arrange a time and place.";
  const a = d.address;
  if (!a) return "";
  return `Delivering to:\n${[d.name, a.line1, a.line2, [a.city, a.region, a.postal].filter(Boolean).join(" "), countryLabel(a.country)].filter(Boolean).join("\n")}`;
}
// A link for the buyer: the tracking text itself if it's a link, Canada Post for its number formats, else none.
function trackingUrl(t) {
  const s = String(t || "").trim();
  if (/^https:\/\/\S+$/i.test(s)) return s;
  const code = s.replace(/\s+/g, "").toUpperCase();
  return /^([A-Z]{2}\d{9}CA|\d{16})$/.test(code) ? `https://www.canadapost-postescanada.ca/track-reperage/en#/search?searchFor=${code}` : "";
}
function trackingText(o) {
  const t = String(o.tracking || "").trim();
  if (!t) return "";
  const url = trackingUrl(t);
  return url && url !== t ? `Tracking number: ${t}\nTrack it here: ${url}` : url ? `Track it here: ${url}` : `Tracking number: ${t}`;
}
function orderEmail(o, kind, canReply = false) {
  const hi = `Hi ${firstName(o)},`;
  const sign = "Thank you for supporting my art!\nSruthi";
  const ref = `Order number: ${o.number}`;
  const total = `${fmtMoney(Number(o.amount || 0), o.currency)} ${o.currency || ""}`.trim();
  const many = (o.items || []).reduce((t, l) => t + Number(l.qty || 1), 0) > 1;
  const pickup = o.delivery && o.delivery.method === "pickup";
  const parts = {
    placed: [`Order ${o.number}: please pay ${total} to confirm it`, [
      hi,
      `Thank you for your order! ${many ? "Your pieces are" : "Your piece is"} reserved for you for 48 hours.`,
      o.payment === "etransfer"
        ? `To confirm the order, send an Interac e-Transfer of ${total} from your bank's app or website to:\n${o.payTo || ""}\n\nPlease write ${o.number} in the e-Transfer message so I can match your payment. If your bank asks for a security question, use "What is the order number?" with the answer ${o.number.replace(/[^A-Z0-9]/g, "")}.`
        : `To confirm the order, pay ${total} on PayPal here:\n${o.payUrl || ""}\n\nPlease write ${o.number} in the PayPal note so I can match your payment.`,
      itemsText(o), totalsText(o), whereText(o),
      "If the payment doesn't arrive within 48 hours, the order is cancelled and the pieces go back on sale.",
      ref, sign,
    ]],
    paid: [`Payment successful — your order number is ${o.number}`, [
      hi,
      `Your payment of ${total} was successful and your order is confirmed. Your order number is ${o.number}.${o.payment === "paypal" ? " PayPal sends its own receipt as well." : bySquare(o) ? " Square sends its own receipt as well." : ""}`,
      itemsText(o), totalsText(o), whereText(o),
      pickup ? "I'll message you soon to arrange the pickup." : "I'll pack it with care and email you again as soon as it ships.",
      ref, sign,
    ]],
    shipped: [`Your order ${o.number} is on its way`, [
      hi,
      `Good news: your order has shipped!`,
      trackingText(o) || "I'll send the tracking number if there is one.",
      itemsText(o), whereText(o),
      ref, sign,
    ]],
    tracking: [`Tracking for your order ${o.number}`, [hi, "Here's the tracking for your order:", trackingText(o), ref, sign]],
    cancelled: [`Order ${o.number} was cancelled`, [
      hi,
      `Your order was cancelled because the payment didn't arrive within 48 hours, so ${many ? "the pieces are" : "the piece is"} no longer reserved. Nothing was charged.`,
      itemsText(o),
      canReply ? "If you've just paid or would still like it, simply reply to this email." : "If you've just paid or would still like it, please message me on Instagram.",
      ref, "Sruthi",
    ]],
  }[kind];
  return { subject: parts[0], text: parts[1].filter(Boolean).join("\n\n") };
}
// Sends one order email and records it on the saved order (re-read first, so a studio change made meanwhile is
// kept). Returns true when an email went out.
async function emailBuyer(env, key, o, kind) {
  if (!env.RESEND_API_KEY || !validEmail(buyerEmail(o))) return false;
  const tag = kind === "tracking" ? `tracking:${String(o.tracking || "").trim()}` : kind;
  if ((o.emailed || {})[tag]) return false;
  const settings = await getSettings(env).catch(() => ({}));
  const { subject, text } = orderEmail(o, kind, validEmail(settings.email));
  await sendEmail(env, buyerEmail(o), subject, text, settings.email);
  const sent = { [tag]: iso(Date.now()) };
  // The shipped email already carries the tracking that was set, so don't send it again on its own.
  if (kind === "shipped" && String(o.tracking || "").trim()) sent[`tracking:${String(o.tracking).trim()}`] = sent[tag];
  o.emailed = { ...(o.emailed || {}), ...sent };
  if (env.ORDERS && key) {
    const fresh = JSON.parse((await env.ORDERS.get(key)) || "null") || o;
    fresh.emailed = { ...(fresh.emailed || {}), ...sent };
    await env.ORDERS.put(key, JSON.stringify(fresh));
  }
  return true;
}
const emailQuietly = (env, key, o, kind) => emailBuyer(env, key, o, kind).catch((e) => { console.log(`${kind} email failed`, o.number, e.message); return false; });

// A short WhatsApp note to Sruthi (auctions, released orders). CallMeBot takes free text; the Cloud API template
// has four variables, so the lines are folded into those.
async function notifyText(env, lines) {
  lines = lines.filter(Boolean).map((l) => String(l).replace(/\s+/g, " ").trim());
  if (env.CALLMEBOT_PHONE && env.CALLMEBOT_APIKEY) {
    const url = `https://api.callmebot.com/whatsapp.php?phone=${encodeURIComponent(env.CALLMEBOT_PHONE)}&text=${encodeURIComponent(lines.join("\n"))}&apikey=${encodeURIComponent(env.CALLMEBOT_APIKEY)}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`CallMeBot ${res.status}`);
    return;
  }
  if (env.WHATSAPP_TOKEN && env.WHATSAPP_PHONE_NUMBER_ID && env.WHATSAPP_TO) {
    const params = [lines[0] || "-", lines[1] || "-", lines[2] || "-", lines.slice(3).join(" · ") || "-"];
    const res = await fetch(`https://graph.facebook.com/${env.WHATSAPP_API_VERSION || "v21.0"}/${env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
      method: "POST",
      headers: { authorization: `Bearer ${env.WHATSAPP_TOKEN}`, "content-type": "application/json" },
      body: JSON.stringify({ messaging_product: "whatsapp", to: env.WHATSAPP_TO, type: "template", template: { name: env.WHATSAPP_TEMPLATE || "new_order", language: { code: env.WHATSAPP_LANG || "en" }, components: [{ type: "body", parameters: params.map((text) => ({ type: "text", text: text.slice(0, 1000) })) }] } }),
    });
    if (!res.ok) throw new Error(`WhatsApp Cloud API ${res.status}`);
  }
}
// Something needs a person (check a payment, a refund, stock): WhatsApp when it's set up, else the shop's email.
async function alertOwner(env, lines) {
  if ((env.CALLMEBOT_PHONE && env.CALLMEBOT_APIKEY) || (env.WHATSAPP_TOKEN && env.WHATSAPP_PHONE_NUMBER_ID && env.WHATSAPP_TO)) return notifyText(env, lines);
  const to = (await getSettings(env)).email;
  if (!validEmail(to)) throw new Error("no WhatsApp or shop email to alert");
  await sendEmail(env, String(to).trim(), `Action needed: ${lines[0]}`, lines.join("\n\n"));
}
// Shop settings (currency, delivery fees, PayPal), kept a minute in memory for bid notifications.
let settingsMemo = null;
async function getSettings(env) {
  if (settingsMemo && Date.now() - settingsMemo.at < 60000) return settingsMemo.data;
  const data = ((await readRepoJson(env, "content/settings.json")) || {}).data || {};
  settingsMemo = { at: Date.now(), data };
  return data;
}
const quietly = (p, what) => p.catch((e) => console.log(`${what} failed`, e.message));

// ---------- Bidders: email code → signed token ----------
function biddingReady(env) {
  if (!env.ORDERS || !env.RESEND_API_KEY || !env.BIDDER_SECRET || !env.AUCTION) throw new HttpError(503, "Bidding isn't set up yet. Please message Sruthi on Instagram.", "no_bidding");
}
const readEmail = (v) => {
  const email = clean(v, 120).toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new HttpError(400, "Please enter a valid email address.", "bad_email");
  return email;
};

// Every code from 000000 to 999999 is equally likely: numbers above the last full million are drawn again.
function sixDigitCode() {
  let n;
  do { n = crypto.getRandomValues(new Uint32Array(1))[0]; } while (n >= 4294000000);
  return String(n % 1000000).padStart(6, "0");
}

async function bidderStart(env, request) {
  biddingReady(env);
  const body = await request.json().catch(() => ({}));
  const name = clean(body.name, 60);
  if (name.length < 2) throw new HttpError(400, "Please enter your name.", "bad_name");
  const email = readEmail(body.email);
  const eh = await sha256(email);
  if (!(await underLimit(env, `rl:bstart:ip:${ipOf(request)}:${iso(Date.now()).slice(0, 13)}`, 10, 3700))) throw new HttpError(429, "Too many codes requested from this connection. Please try again in an hour.", "rate");
  if (!(await underLimit(env, `rl:bstart:em:${eh}:${Math.floor(Date.now() / 600000)}`, 3, 660))) throw new HttpError(429, "We've just sent codes to this email. Check your inbox (and spam), or try again in 10 minutes.", "rate");
  const code = sixDigitCode();
  await env.ORDERS.put(`bcode:${eh}`, JSON.stringify({ h: await hmac(env.BIDDER_SECRET, `${email}:${code}`), name, exp: Date.now() + CODE_TTL_S * 1000, tries: 0 }), { expirationTtl: CODE_TTL_S });
  try {
    await sendEmail(env, email, `Your Sruthi Arts bidding code: ${code}`, `Hi ${name},\n\nYour code is ${code}\n\nEnter it on the auction page to start bidding. It expires in 10 minutes.\n\nIf you didn't ask for this, you can ignore this email.\n\nSruthi Arts`);
  } catch (e) {
    console.log("code email failed", e.message);
    throw new HttpError(502, "We couldn't send the email right now. Please try again in a minute.", "email_failed");
  }
  return json({ ok: true });
}

async function bidderVerify(env, request) {
  biddingReady(env);
  const body = await request.json().catch(() => ({}));
  const email = readEmail(body.email);
  const eh = await sha256(email);
  if (!(await underLimit(env, `rl:bverify:ip:${ipOf(request)}:${iso(Date.now()).slice(0, 13)}`, 30, 3700))) throw new HttpError(429, "Too many tries from this connection. Please try again in an hour.", "rate");
  if (!(await underLimit(env, `rl:bverify:em:${eh}:${Math.floor(Date.now() / 600000)}`, 10, 660))) throw new HttpError(429, "Too many tries for this email. Please wait 10 minutes and ask for a new code.", "rate");
  const key = `bcode:${eh}`;
  const rec = JSON.parse((await env.ORDERS.get(key)) || "null");
  if (!rec || rec.exp < Date.now()) throw new HttpError(400, "That code has expired. Ask for a new one.", "code_expired");
  if (rec.tries >= 5) { await env.ORDERS.delete(key); throw new HttpError(400, "Too many wrong tries. Ask for a new code.", "code_locked"); }
  const code = String(body.code || "").replace(/\D/g, "");
  if (!safeEqual(await hmac(env.BIDDER_SECRET, `${email}:${code}`), rec.h)) {
    rec.tries++;
    await env.ORDERS.put(key, JSON.stringify(rec), { expirationTtl: Math.max(60, Math.ceil((rec.exp - Date.now()) / 1000)) });
    throw new HttpError(400, "That code isn't right. Check the email and try again.", "bad_code");
  }
  await env.ORDERS.delete(key);
  const exp = Date.now() + BIDDER_TTL_MS;
  const payload = b64url(enc.encode(JSON.stringify({ n: rec.name, e: email, x: exp })));
  return json({ token: `${payload}.${await hmac(env.BIDDER_SECRET, payload)}`, name: rec.name, email, expires: iso(exp) });
}

async function bidderFrom(env, request) {
  const [payload, sig] = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").split(".");
  const expired = new HttpError(401, "Please confirm your email to bid.", "bidder_needed");
  if (!payload || !sig || !safeEqual(await hmac(env.BIDDER_SECRET, payload), sig)) throw expired;
  let data;
  try { data = JSON.parse(unb64url(payload)); } catch { throw expired; }
  if (!data || !(data.x > Date.now()) || !data.e) throw expired;
  return { name: String(data.n || "").slice(0, 60), email: String(data.e).slice(0, 120) };
}

// ---------- Auction listings (content/items/<id>.json → "auction") ----------
function auctionCfg(id, item) {
  const a = item && item.auction;
  if (!a || typeof a !== "object") return null;
  const start = Number(a.start), increment = Number(a.increment), endsAt = Date.parse(a.endsAt);
  if (!(start > 0) || !(increment > 0) || !Number.isFinite(endsAt)) return null;
  return { id, title: String(item.title || id).slice(0, 120), image: item.image || "", start: round2(start), increment: round2(increment), endsAt, reserve: Number(a.reserve) > 0 ? round2(a.reserve) : 0 };
}
async function auctionConfigs(env, fresh = false) {
  const items = await getItems(env, fresh);
  return Object.entries(items).map(([id, item]) => auctionCfg(id, item)).filter(Boolean);
}
async function auctionConfig(env, id, fresh = false) {
  itemFile(id);
  const cfg = auctionCfg(id, (await getItems(env, fresh))[id]);
  if (!cfg) throw new HttpError(404, "This auction isn't listed.", "not_found");
  return cfg;
}
function auctionStub(env, id) {
  if (!env.AUCTION) throw new HttpError(503, "Auctions aren't set up yet.", "no_auctions");
  return env.AUCTION.get(env.AUCTION.idFromName(id));
}

// ---------- Durable Object: one per auction ----------
// Holds the bids in its own SQLite database and takes them one at a time, so two bids at the same moment can't
// both win. An alarm fires at endsAt to close the auction.
export class Auction extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec("CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)");
    this.sql.exec("CREATE TABLE IF NOT EXISTS bids (id INTEGER PRIMARY KEY AUTOINCREMENT, amount REAL NOT NULL, name TEXT NOT NULL, email TEXT NOT NULL, at INTEGER NOT NULL)");
  }
  get(k, fallback = null) { const r = this.sql.exec("SELECT v FROM meta WHERE k = ?", k).toArray()[0]; return r ? JSON.parse(r.v) : fallback; }
  put(k, v) { this.sql.exec("INSERT INTO meta (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v", k, JSON.stringify(v)); }
  top() { return this.sql.exec("SELECT id, amount, name, email, at FROM bids ORDER BY amount DESC, id ASC LIMIT 1").toArray()[0] || null; }

  // The reserve price lives only here (set from the Studio), never in the public repo or shop data. Listings saved
  // before this kept it in the item file, so that is still read when nothing has been set here.
  reserve() { const r = this.get("reserve"); return r === null ? (this.get("cfg") || {}).reserve || 0 : r; }
  async setReserve(amount) { this.put("reserve", amount); return { ok: true, reserve: amount }; }

  // Applies the listing from the item file, so edits in the Studio (increment, reserve, end time) take effect.
  // Changing the end time of an auction that ended without a winner starts it again with no bids.
  async sync(cfg) {
    const cur = this.get("cfg");
    if (!cur) {
      this.put("cfg", cfg); this.put("endsAt", cfg.endsAt); this.put("status", "live"); this.put("offers", []);
      await this.ctx.storage.setAlarm(cfg.endsAt);
      return;
    }
    const next = { ...cur, id: cfg.id, title: cfg.title, image: cfg.image, start: cfg.start, increment: cfg.increment, reserve: cfg.reserve };
    if (cfg.endsAt !== cur.endsAt) {
      next.endsAt = cfg.endsAt;
      const status = this.get("status");
      if (status === "live") { this.put("endsAt", cfg.endsAt); await this.ctx.storage.setAlarm(cfg.endsAt); }
      else if (status === "ended" && cfg.endsAt > Date.now()) {
        this.sql.exec("DELETE FROM bids");
        this.put("endsAt", cfg.endsAt); this.put("status", "live"); this.put("offers", []);
        await this.ctx.storage.setAlarm(cfg.endsAt);
      }
    }
    this.put("cfg", next);
  }

  publicState() {
    const cfg = this.get("cfg"), status = this.get("status"), top = this.top();
    const count = this.sql.exec("SELECT count(*) AS c FROM bids").one().c;
    const recent = this.sql.exec("SELECT amount, name, at FROM bids ORDER BY id DESC LIMIT 20").toArray();
    return {
      id: cfg.id, status: status === "awarding" ? "won" : status, endsAt: iso(this.get("endsAt")), now: iso(Date.now()),
      start: cfg.start, increment: cfg.increment, high: top ? top.amount : null, count, leader: top ? mask(top.name) : null,
      minNext: top ? round2(top.amount + cfg.increment) : cfg.start,
      reserve: this.reserve() ? (top && top.amount >= this.reserve() ? "met" : "not_met") : "none",
      bids: recent.map((b) => ({ name: mask(b.name), amount: b.amount, at: iso(b.at) })),
    };
  }
  async state(cfg) { await this.sync(cfg); return this.publicState(); }

  async bid(cfg, bidder, amount) {
    return this.ctx.blockConcurrencyWhile(async () => {
      await this.sync(cfg);
      const now = Date.now(), endsAt = this.get("endsAt");
      if (this.get("status") !== "live" || now >= endsAt) return { ok: false, code: "ended", error: "This auction has ended.", state: this.publicState() };
      const top = this.top();
      const min = top ? round2(top.amount + cfg.increment) : cfg.start;
      if (!(amount >= min)) return { ok: false, code: "too_low", min, error: `Your bid must be at least ${min}.`, state: this.publicState() };
      this.sql.exec("INSERT INTO bids (amount, name, email, at) VALUES (?, ?, ?, ?)", amount, bidder.name, bidder.email, now);
      let extended = false;
      if (endsAt - now < SNIPE_MS) { this.put("endsAt", now + SNIPE_MS); await this.ctx.storage.setAlarm(now + SNIPE_MS); extended = true; }
      const previous = top && top.email !== bidder.email ? { name: top.name, email: top.email, amount: top.amount } : null;
      return { ok: true, extended, previous, state: this.publicState() };
    });
  }

  async adminState(cfg) {
    await this.sync(cfg);
    const all = this.sql.exec("SELECT id, amount, name, email, at FROM bids ORDER BY amount DESC, id ASC").toArray();
    return { ...this.publicState(), statusRaw: this.get("status"), title: cfg.title, reserveAmount: this.reserve(), allBids: all.map((b) => ({ ...b, at: iso(b.at) })), offers: this.get("offers", []) };
  }

  // Studio "Close now": end it at once, as if the time had run out.
  async close(cfg) {
    await this.sync(cfg);
    if (this.get("status") === "live") { this.put("endsAt", Date.now()); await this.finish(); }
    return this.adminState(cfg);
  }

  // Studio "Offer to next bidder": the next highest bidder who hasn't been offered it yet gets 48 hours to pay.
  async offerNext(cfg) {
    await this.sync(cfg);
    if (this.get("status") !== "won") return { ok: false, code: "not_won", error: "Only an auction that has a winner can be offered to the next bidder." };
    const offers = this.get("offers", []);
    const used = new Set(offers.map((o) => o.email));
    const next = this.sql.exec("SELECT id, amount, name, email, at FROM bids ORDER BY amount DESC, id ASC").toArray().find((b) => !used.has(b.email));
    if (!next) return { ok: false, code: "none", error: "There's no other bidder to offer it to." };
    offers.push({ bidId: next.id, name: next.name, email: next.email, amount: next.amount, rank: offers.length + 1, number: orderNumber(), awarded: false, at: iso(Date.now()) });
    this.put("offers", offers); this.put("status", "awarding");
    await this.finish();
    return { ok: true, offer: this.get("offers").at(-1), state: await this.adminState(cfg) };
  }

  async alarm() {
    const status = this.get("status");
    if (!this.get("cfg")) return;
    if (status === "live") {
      const endsAt = this.get("endsAt");
      if (Date.now() < endsAt) { await this.ctx.storage.setAlarm(endsAt); return; } // extended since this alarm was set
      await this.finish();
    } else if (status === "awarding") await this.finish(); // a previous try failed part-way; the alarm retries
  }

  // Close the auction: a winner if the reserve is met, else "ended". Awarding creates the order, marks the piece
  // sold and emails the winner. Each step is recorded, so a retry after a failure picks up where it stopped.
  async finish() {
    const cfg = this.get("cfg");
    if (this.get("status") === "live") {
      const top = this.top();
      if (top && (!this.reserve() || top.amount >= this.reserve())) {
        this.put("offers", [{ bidId: top.id, name: top.name, email: top.email, amount: top.amount, rank: 1, number: orderNumber(), awarded: false, at: iso(Date.now()) }]);
        this.put("status", "awarding");
      } else {
        this.put("status", "ended");
        const count = this.sql.exec("SELECT count(*) AS c FROM bids").one().c;
        const currency = (await getSettings(this.env).catch(() => ({}))).currency || "CAD";
        await quietly(notifyText(this.env, [`Auction ended: ${cfg.title}`, top ? `Reserve not met. Highest bid ${fmtMoney(top.amount, currency)} (${count} bids).` : "No bids.", "Nothing was sold. Relist it or set a new end time in the studio."]), "whatsapp");
        return;
      }
    }
    if (this.get("status") === "awarding") {
      const offers = this.get("offers");
      const offer = offers.at(-1);
      if (!offer.awarded) {
        await awardAuction(this.env, cfg, offer);
        offer.awarded = true;
        this.put("offers", offers);
      }
      this.put("status", "won");
    }
  }
}

// Creates the winner's order (awaiting payment), marks the piece sold, emails the pay link and tells Sruthi.
// Safe to run again: the order is only created once per offer.
async function awardAuction(env, cfg, offer) {
  if (!env.ORDERS) throw new Error("award: ORDERS KV not bound");
  const settings = ((await readRepoJson(env, "content/settings.json")) || {}).data || {};
  const currency = settings.currency || "CAD";
  const number = offer.number;
  let order;
  const existing = await env.ORDERS.get(`ordnum:${number}`);
  if (existing) order = JSON.parse((await env.ORDERS.get(existing)) || "null");
  if (!order) {
    const now = Date.now();
    order = {
      number, orderId: number, payment: "auction", auctionId: cfg.id, rank: offer.rank,
      items: [{ id: cfg.id, title: cfg.title, qty: 1, price: offer.amount, image: cfg.image }],
      subtotal: offer.amount, shipping: 0, amount: money(offer.amount), currency,
      delivery: { method: "ship", name: offer.name, email: offer.email, phone: "", note: "", address: null, legacy: "Address not given yet" },
      addressText: "Address not given yet", buyer: { name: offer.name, email: offer.email },
      stock: [], stockTaken: false, status: "awaiting", tracking: "", createdAt: iso(now), payBy: iso(now + PAY_WINDOW_MS), payToken: randomToken(),
      addTax: true, // GST/HST is added for Canadian addresses (wins from before this was announced keep their quoted total)
    };
    const key = orderKey(now, number);
    await env.ORDERS.put(key, JSON.stringify(order));
    await env.ORDERS.put(`ordnum:${number}`, key);
  }
  // The piece leaves the shop the moment it's won (a later offer to the next bidder keeps it that way).
  const stock = await changeStock(env, cfg.id, -9999, (t) => `Auction: ${t} won by bid (${number}) — 0 left`).catch((e) => ({ ok: false, error: e.message }));
  if (!stock.ok) console.log("auction stock update failed", stock.error);

  const ship = shippingOf(settings);
  const payUrl = `${shopUrl(env)}/#pay/${number}/${order.payToken}`;
  const totals = [["Canada", ship.CA], ["USA", ship.US], ["rest of the world", ship.intl]].map(([k, fee]) => `${k} ${fmtMoney(offer.amount + fee, currency)}`);
  const deadline = new Date(order.payBy).toUTCString().replace(/:\d\d GMT$/, " GMT");
  const intro = offer.rank === 1
    ? `Congratulations! You won the auction for “${cfg.title}” with your bid of ${fmtMoney(offer.amount, currency)}.`
    : `Good news: “${cfg.title}” is now offered to you at your bid of ${fmtMoney(offer.amount, currency)}, because the winning bidder didn't complete payment.`;
  await quietly(sendEmail(env, offer.email, offer.rank === 1 ? `You won “${cfg.title}” — please pay within 48 hours` : `“${cfg.title}” is yours if you'd like it`,
    `Hi ${offer.name},\n\n${intro}\n\nPlease pay within 48 hours (by ${deadline}). Choose delivery or pickup and pay here:\n${payUrl}\n\nWith delivery: ${totals.join(" · ")}.${settings.tax && settings.tax.enabled && order.addTax ? " GST/HST is added for addresses in Canada." : ""}${ship.pickup ? ` Pickup is free: ${fmtMoney(offer.amount, currency)}.` : ""}\n\nThis link is just for you, so please don't share it.\n\nYour order number is ${number}.\n\nThank you for supporting my art!\nSruthi`), "winner email");
  await quietly(notifyText(env, [`Auction ${offer.rank === 1 ? "won" : `offered to bidder #${offer.rank}`}: ${cfg.title}`, `${fmtMoney(offer.amount, currency)} by ${offer.name} (${offer.email})`, `Order ${number}, awaiting payment until ${deadline}`, stock.ok ? "Piece marked sold." : "Piece NOT marked sold — check the studio."]), "whatsapp");
  return { number };
}

// Which way auction winners pay: Square when it's switched on; otherwise PayPal Checkout or the PayPal.me link.
const payModeFor = (env, settings) => (squareOf(settings).enabled && squareReady(env) && ["CAD", "USD"].includes(settings.currency || "CAD") ? "square" : settings.checkoutMode === "paypal" && env.PAYPAL_CLIENT_ID && env.PAYPAL_CLIENT_SECRET ? "paypal" : "paypalme");

// ---------- Auction endpoints ----------
async function listAuctions(env) {
  const cfgs = await auctionConfigs(env);
  if (!cfgs.length) return json({ auctions: [], now: iso(Date.now()) });
  const auctions = await Promise.all(cfgs.map((cfg) => auctionStub(env, cfg.id).state(cfg)));
  return json({ auctions, now: iso(Date.now()) });
}
async function oneAuction(env, id) {
  const cfg = await auctionConfig(env, id);
  return json(await auctionStub(env, id).state(cfg));
}
async function placeBid(env, request, id, ctx) {
  biddingReady(env);
  const bidder = await bidderFrom(env, request);
  const body = await request.json().catch(() => ({}));
  const amount = Number(body.amount);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 1000000 || round2(amount) !== amount) throw new HttpError(400, "Please enter your bid as a number, like 120 or 120.50.", "bad_amount");
  const cfg = await auctionConfig(env, id);
  const r = await auctionStub(env, id).bid(cfg, bidder, amount);
  if (!r.ok) return json({ error: r.error, code: r.code, min: r.min, state: r.state }, r.code === "ended" ? 409 : 400);
  const currency = (await getSettings(env).catch(() => ({}))).currency || "CAD";
  const endsTxt = new Date(r.state.endsAt).toUTCString().replace(/:\d\d GMT$/, " GMT");
  if (r.previous) {
    ctx.waitUntil(quietly(sendEmail(env, r.previous.email, `You've been outbid on “${cfg.title}”`,
      `Hi ${r.previous.name},\n\nSomeone bid ${fmtMoney(amount, currency)} on “${cfg.title}”, above your ${fmtMoney(r.previous.amount, currency)}.\n\nThe auction ends ${endsTxt}. To bid again:\n${shopUrl(env)}/#auctions\n\nSruthi Arts`), "outbid email"));
  }
  ctx.waitUntil(quietly(notifyText(env, [`New high bid: ${cfg.title}`, `${fmtMoney(amount, currency)} by ${bidder.name} (${bidder.email})`, `${r.state.count} bid${r.state.count > 1 ? "s" : ""}${r.extended ? " · extended by 2 min" : ""}`, `Ends ${endsTxt}`]), "whatsapp"));
  return json({ ok: true, extended: r.extended, state: r.state });
}
async function adminAuctions(env) {
  const cfgs = await auctionConfigs(env, true);
  return json({ auctions: await Promise.all(cfgs.map((cfg) => auctionStub(env, cfg.id).adminState(cfg))) });
}
// The Studio saves the reserve here before it saves the listing (so the listing may not exist yet).
async function adminSetReserve(env, request, id) {
  itemFile(id);
  const body = await request.json().catch(() => ({}));
  const n = Number(body.reserve);
  if (typeof body.reserve !== "number" || !(n >= 0) || n > 1000000) throw new HttpError(400, "Reserve must be a number, 0 or more.", "bad_reserve");
  return json(await auctionStub(env, id).setReserve(round2(n)));
}
async function adminCloseAuction(env, id) {
  const cfg = await auctionConfig(env, id, true);
  return json(await auctionStub(env, id).close(cfg));
}
async function adminOfferNext(env, id, ctx) {
  const cfg = await auctionConfig(env, id, true);
  const stub = auctionStub(env, id);
  const before = await stub.adminState(cfg);
  const last = (before.offers || []).at(-1);
  if (last && env.ORDERS) {
    const found = await findOrder(env, last.number);
    if (found && !["awaiting", "cancelled"].includes(found.order.status)) throw new HttpError(409, `${last.name} has already paid (${last.number}).`, "paid");
    if (found && found.order.status === "awaiting") {
      // Close this winner's card page first, then make sure they didn't pay in the meantime.
      if (found.order.square) {
        await squareRelease(env, found.order);
        if ((await squareFinalize(env, found.key, ctx)).paid) throw new HttpError(409, `${last.name} has already paid (${last.number}).`, "paid");
      }
      found.order.status = "cancelled"; found.order.cancelReason = "offered to next bidder"; found.order.updatedAt = iso(Date.now());
      await env.ORDERS.put(found.key, JSON.stringify(found.order));
    }
  }
  const r = await stub.offerNext(cfg);
  if (!r.ok) throw new HttpError(409, r.error, r.code);
  return json(r);
}

// ---------- Paying for an auction win ----------
async function findOrder(env, number) {
  const key = await env.ORDERS.get(`ordnum:${number}`);
  const order = key ? JSON.parse((await env.ORDERS.get(key)) || "null") : null;
  return order ? { key, order } : null;
}
async function payOrder(env, number, token) {
  if (!env.ORDERS) throw new HttpError(503, "Orders can't be loaded right now.", "no_storage");
  const found = await findOrder(env, number);
  if (!found || !found.order.payToken || !safeEqual(token || "", found.order.payToken)) throw new HttpError(404, "This payment link isn't valid. Please check the email, or message Sruthi.", "not_found");
  return found;
}
function payable(order) {
  if (order.status !== "awaiting") throw new HttpError(409, order.status === "cancelled" ? "This order was cancelled because payment didn't arrive within 48 hours." : "This order is already paid. Thank you!", order.status === "cancelled" ? "cancelled" : "paid");
  if (order.payBy && Date.parse(order.payBy) < Date.now()) throw new HttpError(409, "The 48 hours to pay have passed. Please message Sruthi.", "expired");
}
async function paySummary(env, number, token) {
  const { order } = await payOrder(env, number, token);
  const settings = ((await readRepoJson(env, "content/settings.json")) || {}).data || {};
  const mode = payModeFor(env, settings);
  return json({
    number, status: order.status, cancelReason: order.cancelReason || "", items: order.items.map((l) => ({ id: l.id, title: l.title, qty: l.qty, price: l.price, image: l.image })),
    subtotal: order.subtotal, shipping: order.shipping, amount: Number(order.amount), currency: order.currency, payBy: order.payBy,
    name: order.buyer && order.buyer.name, email: order.buyer && order.buyer.email, delivery: order.delivery && order.delivery.address ? order.delivery : null,
    ship: shippingOf(settings), addTax: Boolean(order.addTax), mode, paypalClientId: mode === "paypal" ? env.PAYPAL_CLIENT_ID : undefined, payUrl: order.payUrl || "",
  });
}
// Saves where it goes and works out the total with the delivery fee (the server decides, as for the cart).
async function setPayDelivery(env, found, raw) {
  const { order, key } = found;
  payable(order);
  const settings = ((await readRepoJson(env, "content/settings.json")) || {}).data || {};
  const ship = shippingOf(settings);
  const delivery = readDelivery({ ...raw, email: order.buyer.email }, ship);
  const shipping = Number(money(feeFor(delivery, ship)));
  const subtotal = Number(money(order.subtotal));
  const tax = order.addTax ? taxOf(settings, delivery, subtotal + shipping) : null;
  for (const k of ["tax", "taxLabel", "taxNumber"]) delete order[k]; // the address may have changed
  Object.assign(order, { delivery, addressText: addressText(delivery), shipping, ...taxRec(tax), amount: money(subtotal + shipping + (tax ? tax.amount : 0)), updatedAt: iso(Date.now()) });
  const user = payModeFor(env, settings) === "square" ? "" : paypalMeUser(settings.paypal);
  order.payUrl = user ? `https://www.paypal.me/${encodeURIComponent(user)}/${order.amount}${order.currency}` : "";
  await env.ORDERS.put(key, JSON.stringify(order));
  return { order, settings };
}
// Square's hosted page (card, Apple Pay, Google Pay) for an auction win, for exactly the saved total. The order is
// marked paid by squareFinalize, only after Square confirms the amount.
async function auctionSquareLink(env, key, order, settings) {
  const { number, currency, delivery } = order;
  const lineItems = [{ name: `Auction: ${order.items[0].title}`.slice(0, 255), quantity: "1", base_price_money: { amount: cents(order.subtotal), currency } }];
  if (order.shipping > 0) lineItems.push({ name: `Delivery (${countryLabel(delivery.address.country)})`, quantity: "1", base_price_money: { amount: cents(order.shipping), currency } });
  if (order.tax > 0) lineItems.push({ name: order.taxNumber ? `${order.taxLabel} · GST/HST no. ${order.taxNumber}` : order.taxLabel, quantity: "1", base_price_money: { amount: cents(order.tax), currency } });
  const live = env.SQUARE_ENV === "production";
  const res = await square(env, "POST", "/v2/online-checkout/payment-links", {
    idempotency_key: crypto.randomUUID(),
    order: { location_id: env.SQUARE_LOCATION_ID, reference_id: number, line_items: lineItems },
    checkout_options: { redirect_url: `${shopUrl(env)}/?paid=${encodeURIComponent(number)}&t=${encodeURIComponent(order.payToken)}`, ask_for_shipping_address: false, accepted_payment_methods: { apple_pay: true, google_pay: true }, ...(validEmail(settings.email) ? { merchant_support_email: settings.email } : {}) },
    pre_populated_data: { buyer_email: order.buyer.email },
    payment_note: `${live ? "" : "TEST "}SruthiArts auction ${number}`,
  });
  const link = res.ok && res.data.payment_link;
  if (!link || !link.url || !link.order_id) {
    console.log("square auction link failed", res.status, JSON.stringify(res.data).slice(0, 600));
    throw new HttpError(502, "The payment page couldn't open. Please try again in a moment. You have not been charged.", "square_create");
  }
  order.square = { linkId: link.id, orderId: link.order_id, url: link.url };
  if (!live) order.test = true;
  await env.ORDERS.put(key, JSON.stringify(order));
  await env.ORDERS.put(`sqorder:${link.order_id}`, key, { expirationTtl: 30 * 24 * 3600 });
  return link.url;
}
async function payDelivery(env, request, number, ctx) {
  const body = await request.json().catch(() => ({}));
  const found = await payOrder(env, number, body.t);
  // Coming back to change the address: close the earlier card page, unless it has just been paid.
  if (found.order.square && found.order.status === "awaiting") {
    await squareRelease(env, found.order);
    if ((await squareFinalize(env, found.key, ctx)).paid) throw new HttpError(409, "This order is already paid. Thank you!", "paid");
  }
  const { order, settings } = await setPayDelivery(env, found, body.delivery);
  if (payModeFor(env, settings) === "square") order.payUrl = await auctionSquareLink(env, found.key, order, settings);
  if (!order.payUrl) throw new HttpError(503, "Online payment isn't set up yet. Please message Sruthi on Instagram.", "no_paypal");
  return json({ ok: true, amount: Number(order.amount), shipping: order.shipping, currency: order.currency, payUrl: order.payUrl });
}
async function payCreatePaypal(env, request, number) {
  const body = await request.json().catch(() => ({}));
  const found = await payOrder(env, number, body.t);
  const { order, settings } = await setPayDelivery(env, found, body.delivery);
  if (payModeFor(env, settings) !== "paypal") throw new HttpError(400, "Card checkout isn't switched on. Use the PayPal link instead.", "no_checkout");
  const l = order.items[0];
  const unit = {
    reference_id: "auction", custom_id: `auction|${number}`, description: `Auction: ${l.title}`.slice(0, 127),
    amount: { currency_code: order.currency, value: order.amount, breakdown: { item_total: { currency_code: order.currency, value: money(order.subtotal) }, shipping: { currency_code: order.currency, value: money(order.shipping) }, ...(order.tax > 0 ? { tax_total: { currency_code: order.currency, value: money(order.tax) } } : {}) } },
    items: [{ name: l.title.slice(0, 127), sku: l.id.slice(0, 127), quantity: "1", unit_amount: { currency_code: order.currency, value: money(l.price) }, category: "PHYSICAL_GOODS" }],
  };
  const d = order.delivery;
  if (d.method === "ship") unit.shipping = { type: "SHIPPING", name: { full_name: d.name.slice(0, 300) }, address: { address_line_1: d.address.line1, ...(d.address.line2 ? { address_line_2: d.address.line2 } : {}), admin_area_2: d.address.city, ...(d.address.region ? { admin_area_1: d.address.region } : {}), ...(d.address.postal ? { postal_code: d.address.postal } : {}), country_code: d.address.country } };
  const res = await paypal(env, "/v2/checkout/orders", { intent: "CAPTURE", purchase_units: [unit], application_context: { brand_name: "Sruthi Arts", shipping_preference: d.method === "ship" ? "SET_PROVIDED_ADDRESS" : "NO_SHIPPING", user_action: "PAY_NOW" } });
  if (!res.ok) throw new HttpError(502, "PayPal couldn't start the checkout. Please try again.", "paypal_create");
  order.payOrderId = res.data.id;
  await env.ORDERS.put(found.key, JSON.stringify(order));
  return json({ id: res.data.id, amount: Number(order.amount), currency: order.currency });
}
async function payCapture(env, request, number, ctx) {
  const body = await request.json().catch(() => ({}));
  const found = await payOrder(env, number, body.t);
  const { order, key } = found;
  payable(order);
  if (!body.orderID || body.orderID !== order.payOrderId) throw new HttpError(400, "This payment doesn't match the order. Please try again.", "bad_order");
  const res = await paypal(env, `/v2/checkout/orders/${order.payOrderId}/capture`);
  const issue = res.data && res.data.details && res.data.details[0] && res.data.details[0].issue;
  if (issue === "INSTRUMENT_DECLINED") return json({ error: "Your payment method was declined. Please try another.", code: "declined", restart: true }, 402);
  if (!res.ok || res.data.status !== "COMPLETED") throw new HttpError(502, "The payment didn't go through. You have not been charged.", issue || "capture_failed");
  const capture = res.data.purchase_units[0].payments.captures[0];
  const payer = res.data.payer || {};
  Object.assign(order, {
    status: "new", captureId: capture.id, amount: capture.amount.value, currency: capture.amount.currency_code, paidAt: iso(Date.now()), updatedAt: iso(Date.now()),
    payer: { name: [payer.name && payer.name.given_name, payer.name && payer.name.surname].filter(Boolean).join(" "), email: payer.email_address || "", payerId: payer.payer_id || "", captureId: capture.id },
  });
  await env.ORDERS.put(key, JSON.stringify(order));
  ctx.waitUntil(emailQuietly(env, key, order, "paid"));
  ctx.waitUntil(quietly(notifyText(env, [`Auction paid:${order.items[0].title}`, `${fmtMoney(Number(order.amount), order.currency)} by ${order.payer.name || order.buyer.name} (${order.payer.email})`, order.delivery.method === "pickup" ? "Pickup — message them to arrange" : `Ship to: ${order.addressText}`, `Order ${number}`]), "whatsapp"));
  return json({ ok: true, number, total: order.amount, currency: order.currency, method: order.delivery.method });
}

// ---------- Hourly cron: unpaid orders lapse after 48 hours ----------
const REMIND_AFTER_MS = 36 * HOUR; // one WhatsApp reminder per unpaid PayPal.me order, 12 hours before it lapses
// PayPal.me orders are cancelled and their pieces go back on sale (restock). Auction wins are cancelled too; the
// piece stays sold so Sruthi can offer it to the next bidder from the studio.
async function expireUnpaid(env, only = null) {
  if (!env.ORDERS) return { released: [], lapsed: [], reminded: [] };
  const now = Date.now();
  const released = [], lapsed = [], reminded = [];
  const pend = []; const cronCtx = { waitUntil: (p) => pend.push(p) };
  let cursor;
  do {
    const page = only ? { keys: only.map((name) => ({ name })), list_complete: true } : await env.ORDERS.list({ prefix: "order:", limit: 1000, cursor });
    for (const k of page.keys) {
      const o = JSON.parse((await env.ORDERS.get(k.name)) || "null");
      if (!o || o.status !== "awaiting") continue;
      const deadline = o.payBy ? Date.parse(o.payBy) : Date.parse(o.createdAt) + PAY_WINDOW_MS;
      // Square: confirm anything that was paid but never confirmed (tab closed, webhook missed) before cancelling.
      if (bySquare(o) && deadline <= now && squareReady(env)) {
        // Square can't answer: leave it for the next run rather than cancel something that may be paid.
        const r = await squareFinalize(env, k.name, cronCtx).catch((e) => { console.log("square check failed", o.number, e.message); return { paid: true }; });
        if (r.paid) continue;
        await squareRelease(env, o);
      }
      if (!(deadline <= now)) {
        // 36 hours in: remind Sruthi once to check PayPal. remindedAt is saved only after the message goes out,
        // so a failed send is tried again next hour, and never twice once it's sent.
        if (o.payment !== "auction" && o.payment !== "square" && !o.remindedAt && now - Date.parse(o.createdAt) >= REMIND_AFTER_MS) {
          const hours = Math.max(1, Math.round((deadline - now) / HOUR));
          try {
            await notifyText(env, [`Not paid yet: ${o.number}`, `${(o.items || []).map((l) => `${l.title} ×${l.qty}`).join(", ")} · ${fmtMoney(Number(o.amount), o.currency)} · ${(o.delivery && o.delivery.name) || (o.buyer && o.buyer.name) || ""}`, `Check ${o.payment === "etransfer" ? "the bank for the e-Transfer" : "PayPal"} and mark it paid in the studio, or it's cancelled in ${hours} hour${hours === 1 ? "" : "s"}.`]);
            o.remindedAt = iso(now);
            await env.ORDERS.put(k.name, JSON.stringify(o));
            reminded.push(o.number);
          } catch (e) { console.log("reminder failed", o.number, e.message); }
        }
        continue;
      }
      if (o.payment === "auction") lapsed.push(o);
      else {
        if (o.stockTaken) await putBack(env, o.items || [], o.number);
        o.stockTaken = false;
        if (o.payment !== "square") released.push(o);
      }
      Object.assign(o, { status: "cancelled", cancelReason: o.payment === "square" ? "card checkout not completed in time" : "unpaid after 48 hours", updatedAt: iso(now) });
      await env.ORDERS.put(k.name, JSON.stringify(o));
      // An abandoned card checkout gets no email: the buyer never paid and never got a confirmation.
      if (o.payment !== "square") await emailQuietly(env, k.name, o, "cancelled");
    }
    cursor = page.list_complete ? null : page.cursor;
  } while (cursor);
  if (released.length || lapsed.length) {
    const what = (o) => `${o.number} (${(o.items || []).map((l) => `${l.title} ×${l.qty}`).join(", ")})`;
    await quietly(notifyText(env, [
      `Unpaid orders cancelled after 48 hours: ${released.length + lapsed.length}`,
      released.length ? `Back on sale: ${released.map(what).join("; ")}` : "",
      lapsed.length ? `Auction wins not paid: ${lapsed.map(what).join("; ")} — offer them to the next bidder in the studio` : "",
    ]), "whatsapp");
  }
  await Promise.allSettled(pend);
  return { released: released.map((o) => o.number), lapsed: lapsed.map((o) => o.number), reminded };
}

// Every 15 minutes: finish card payments that never got a clear answer, and end lapsed holds on Square's hosted page.
async function settleSquare(env) {
  if (!env.ORDERS || !squareReady(env)) return {};
  const pend = []; const cronCtx = { waitUntil: (p) => pend.push(p) };
  const done = {};
  for (const k of (await env.ORDERS.list({ prefix: "sqtry:", limit: 100 })).keys) {
    done[k.name] = await settleTry(env, k.name, cronCtx).catch((e) => `error: ${e.message}`);
  }
  for (const k of (await env.ORDERS.list({ prefix: "sqhold:", limit: 100 })).keys) {
    const key = await env.ORDERS.get(k.name);
    const read = async () => (key ? JSON.parse((await env.ORDERS.get(key)) || "null") : null);
    let o = await read();
    if (o && o.status === "awaiting" && Date.parse(o.payBy) <= Date.now()) { await expireUnpaid(env, [key]); o = await read(); }
    if (!o || o.status !== "awaiting") { await env.ORDERS.delete(k.name); done[k.name] = "closed"; }
  }
  await Promise.allSettled(pend);
  return done;
}

// ---------- PayPal setup check (admin) ----------
async function paypalStatus(env) {
  const clientIdSet = Boolean(env.PAYPAL_CLIENT_ID), secretSet = Boolean(env.PAYPAL_CLIENT_SECRET);
  let credentialsWork = null;
  // Asking PayPal for an access token proves the pair works without touching any money, in sandbox or live.
  if (clientIdSet && secretSet) { try { await paypalToken(env); credentialsWork = true; } catch { credentialsWork = false; } }
  return json({ clientIdSet, secretSet, env: env.PAYPAL_ENV === "live" ? "live" : "sandbox", clientId: clientIdSet ? String(env.PAYPAL_CLIENT_ID) : "", credentialsWork });
}

// ---------- Shop insights (views, people online, active carts) ----------
// Anonymous: the shop sends a random id kept in the visitor's browser, never names, emails or IPs. One Durable
// Object ("STATS", SQLite) holds the counts. Carts are only item ids + quantities; the Studio adds titles/prices.
const VID = /^[a-z0-9]{16,40}$/;
const BOT_UA = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|telegram|discord|curl|wget|python|headless|lighthouse|pingdom|uptime/i;
async function track(env, request) {
  if (!env.STATS) return json({ ok: true });
  const ua = request.headers.get("user-agent") || "";
  if (!ua || BOT_UA.test(ua)) return json({ ok: true });
  const b = await request.json().catch(() => ({}));
  const vid = String(b.vid || "");
  if (!VID.test(vid)) throw new HttpError(400, "Bad visitor id.", "bad_vid");
  const type = ["view", "ping", "cart"].includes(b.type) ? b.type : "";
  if (!type) throw new HttpError(400, "Bad event.", "bad_event");
  let items = null;
  if (type === "cart" || (type === "view" && Array.isArray(b.items))) {
    items = (Array.isArray(b.items) ? b.items : []).slice(0, 30)
      .map((x) => ({ id: String((x && x.id) || "").slice(0, 80), qty: Math.max(0, Math.min(99, Math.floor(Number(x && x.qty) || 0))) }))
      .filter((x) => /^[a-z0-9-]{1,80}$/.test(x.id) && x.qty > 0);
  }
  const country = request.cf && typeof request.cf.country === "string" ? request.cf.country.slice(0, 2) : "";
  await statsObj(env).record({ type, vid, items, country, now: Date.now() });
  return json({ ok: true });
}
const statsObj = (env) => env.STATS.get(env.STATS.idFromName("shop"));

export class Stats extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec("CREATE TABLE IF NOT EXISTS days (day TEXT PRIMARY KEY, views INTEGER NOT NULL DEFAULT 0, visitors INTEGER NOT NULL DEFAULT 0)");
    this.sql.exec("CREATE TABLE IF NOT EXISTS seen (day TEXT NOT NULL, vid TEXT NOT NULL, PRIMARY KEY (day, vid))");
    this.sql.exec("CREATE TABLE IF NOT EXISTS visitors (vid TEXT PRIMARY KEY, first INTEGER NOT NULL, last INTEGER NOT NULL, country TEXT)");
    this.sql.exec("CREATE TABLE IF NOT EXISTS carts (vid TEXT PRIMARY KEY, items TEXT NOT NULL, count INTEGER NOT NULL, updated INTEGER NOT NULL, country TEXT)");
  }
  // Days are counted in Toronto time so "today" matches Sruthi's day.
  day(now) { return new Date(now).toLocaleDateString("en-CA", { timeZone: "America/Toronto" }); }
  record({ type, vid, items, country, now }) {
    const day = this.day(now);
    const v = this.sql.exec("SELECT last FROM visitors WHERE vid = ?", vid).toArray()[0];
    if (!v) this.sql.exec("INSERT INTO visitors (vid, first, last, country) VALUES (?, ?, ?, ?)", vid, now, now, country);
    else if (now - v.last > 30000) this.sql.exec("UPDATE visitors SET last = ?, country = ? WHERE vid = ?", now, country, vid);
    if (type === "view") {
      this.sql.exec("INSERT INTO days (day, views, visitors) VALUES (?, 1, 0) ON CONFLICT(day) DO UPDATE SET views = views + 1", day);
      const seen = this.sql.exec("SELECT 1 AS x FROM seen WHERE day = ? AND vid = ?", day, vid).toArray().length > 0;
      if (!seen) {
        this.sql.exec("INSERT INTO seen (day, vid) VALUES (?, ?)", day, vid);
        this.sql.exec("UPDATE days SET visitors = visitors + 1 WHERE day = ?", day);
      }
    }
    if (items) {
      const count = items.reduce((t, x) => t + x.qty, 0);
      if (count > 0) this.sql.exec("INSERT INTO carts (vid, items, count, updated, country) VALUES (?, ?, ?, ?, ?) ON CONFLICT(vid) DO UPDATE SET items = excluded.items, count = excluded.count, updated = excluded.updated, country = excluded.country", vid, JSON.stringify(items), count, now, country);
      else this.sql.exec("DELETE FROM carts WHERE vid = ?", vid);
    }
    // Tidy up now and then: per-day visitor lists after 40 days, carts untouched for 30 days.
    if (Math.random() < 0.02) {
      this.sql.exec("DELETE FROM seen WHERE day < ?", this.day(now - 40 * 864e5));
      this.sql.exec("DELETE FROM carts WHERE updated < ?", now - 30 * 864e5);
    }
  }
  summary(now) {
    const today = this.day(now);
    const days = this.sql.exec("SELECT day, views, visitors FROM days ORDER BY day DESC LIMIT 30").toArray().reverse();
    const sum = (n, k) => days.slice(-n).reduce((t, d) => t + d[k], 0);
    const all = this.sql.exec("SELECT COALESCE(SUM(views), 0) AS v FROM days").one().v;
    const people = this.sql.exec("SELECT count(*) AS c FROM visitors").one().c;
    const online = this.sql.exec("SELECT count(*) AS c FROM visitors WHERE last > ?", now - 5 * 60000).one().c;
    const carts = this.sql.exec("SELECT items, count, updated, country FROM carts WHERE updated > ? ORDER BY updated DESC LIMIT 100", now - 30 * 864e5).toArray()
      .map((c) => ({ items: JSON.parse(c.items), count: c.count, updated: new Date(c.updated).toISOString(), country: c.country || "" }));
    const t = days.find((d) => d.day === today) || { views: 0, visitors: 0 };
    return { today: { views: t.views, visitors: t.visitors }, week: { views: sum(7, "views"), visitors: sum(7, "visitors") }, month: { views: sum(30, "views"), visitors: sum(30, "visitors") },
      allTime: { views: all, visitors: people }, online, days, carts, since: days[0] ? days[0].day : today };
  }
}
async function adminStats(env) {
  if (!env.STATS) return json({ ready: false });
  return json({ ready: true, ...(await statsObj(env).summary(Date.now())) });
}

// ---------- Router ----------
export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const headers = { ...SECURITY_HEADERS, "content-security-policy": API_CSP, ...cors(env, request) };
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
    // State-changing calls must come from the shop's own pages (blocks cross-site request forgery from other sites).
    const fromShop = () => {
      if (allowedOrigin(env, request)) return;
      securityLog("origin_blocked", request);
      throw new HttpError(403, "Not allowed.", "origin");
    };
    let pay = null; // read in the catch below, so it lives outside the try
    try {
      let res;
      if (request.method !== "GET" && request.method !== "HEAD") {
        const len = Number(request.headers.get("content-length") || 0);
        if (len > MAX_BODY_BYTES) { securityLog("body_too_large", request, { bytes: len }); throw new HttpError(413, "That request is too large.", "too_large"); }
        const type = request.headers.get("content-type") || "";
        if (request.body && len > 0 && !/^application\/json\b/i.test(type)) throw new HttpError(415, "Send JSON.", "bad_type");
      }
      const m = url.pathname.match(/^\/api\/orders\/([A-Z0-9]+)\/capture$/);
      const a = decodeURIComponent(url.pathname).match(/^\/api\/admin\/orders\/(order:[0-9]+:[A-Z0-9]+)$/);
      const au = url.pathname.match(/^\/api\/auctions\/([a-z0-9-]{1,80})(\/bid)?$/);
      const adm = url.pathname.match(/^\/api\/admin\/auctions\/([a-z0-9-]{1,80})\/(close|offer-next|reserve)$/);
      pay = url.pathname.match(/^\/api\/pay\/(SA-[A-Z0-9]{4,16})(?:\/(delivery|paypal|capture))?$/);
      if (url.pathname === "/" && request.method === "GET") {
        res = json({ ok: true, checkout: Boolean(env.PAYPAL_CLIENT_ID && env.PAYPAL_CLIENT_SECRET && env.GITHUB_TOKEN), paypalme: Boolean(env.GITHUB_TOKEN && env.ORDERS), etransfer: Boolean(env.GITHUB_TOKEN && env.ORDERS), square: squareReady(env), squareEnv: env.SQUARE_ENV === "production" ? "production" : "sandbox", paypalEnv: env.PAYPAL_ENV || "sandbox", orders: Boolean(env.ORDERS), whatsapp: Boolean((env.CALLMEBOT_PHONE && env.CALLMEBOT_APIKEY) || (env.WHATSAPP_TOKEN && env.WHATSAPP_TO)), login: Boolean(env.GITHUB_OAUTH_CLIENT_ID), auctions: Boolean(env.AUCTION && env.ORDERS && env.BIDDER_SECRET && env.RESEND_API_KEY) });
      } else if (url.pathname === "/auth" && request.method === "GET") {
        return oauthStart(env, request);
      } else if (url.pathname === "/callback" && request.method === "GET") {
        return oauthCallback(env, request);
      } else if (url.pathname === "/api/requests" && request.method === "POST") {
        fromShop();
        res = await placeRequest(env, request, ctx);
      } else if (url.pathname === "/api/orders" && request.method === "POST") {
        fromShop();
        await limit(env, request, "create", LIMITS.create);
        res = await createOrder(env, request);
      } else if (m && request.method === "POST") {
        fromShop();
        await limit(env, request, "capture", LIMITS.capture);
        res = await captureOrder(env, m[1], ctx, request);
      } else if (url.pathname === "/api/square/checkout" && request.method === "POST") {
        fromShop();
        await limit(env, request, "hosted", LIMITS.hosted);
        res = await squareCheckout(env, request, ctx);
      } else if (url.pathname === "/api/track" && request.method === "POST") {
        fromShop();
        res = await track(env, request);
      } else if (url.pathname === "/api/admin/stats" && request.method === "GET") {
        await requireAdmin(env, request);
        res = await adminStats(env);
      } else if (url.pathname === "/api/square/config" && request.method === "GET") {
        res = squareConfig(env);
      } else if (url.pathname === "/api/square/pay" && request.method === "POST") {
        fromShop();
        await limit(env, request, "capture", LIMITS.capture);
        res = await squarePay(env, request, ctx);
      } else if (url.pathname === "/api/square/confirm" && request.method === "GET") {
        await limit(env, request, "pay", LIMITS.pay);
        res = await squareConfirm(env, request, ctx);
      } else if (url.pathname === "/api/square/webhook" && request.method === "POST") {
        res = await squareWebhook(env, request, ctx);
      } else if (url.pathname === "/api/shipping/quote" && request.method === "POST") {
        res = await shippingQuote(env, request);
      } else if (url.pathname === "/api/locale" && request.method === "GET") {
        res = await localeResponse(env, request);
      } else if (url.pathname === "/api/stock" && request.method === "GET") {
        res = await stockResponse(env, request, ctx);
      } else if (url.pathname === "/api/auctions" && request.method === "GET") {
        res = await listAuctions(env);
      } else if (au && !au[2] && request.method === "GET") {
        res = await oneAuction(env, au[1]);
      } else if (au && au[2] && request.method === "POST") {
        fromShop();
        await limit(env, request, "bid", LIMITS.bid);
        res = await placeBid(env, request, au[1], ctx);
      } else if (url.pathname === "/api/bidders/start" && request.method === "POST") {
        fromShop();
        res = await bidderStart(env, request);
      } else if (url.pathname === "/api/bidders/verify" && request.method === "POST") {
        fromShop();
        res = await bidderVerify(env, request);
      } else if (pay && !pay[2] && request.method === "GET") {
        await limit(env, request, "pay", LIMITS.pay);
        res = await paySummary(env, pay[1], url.searchParams.get("t"));
      } else if (pay && pay[2] && request.method === "POST") {
        fromShop();
        await limit(env, request, "pay", LIMITS.pay);
        res = pay[2] === "delivery" ? await payDelivery(env, request, pay[1], ctx) : pay[2] === "paypal" ? await payCreatePaypal(env, request, pay[1]) : await payCapture(env, request, pay[1], ctx);
      } else if (url.pathname === "/api/admin/auctions" && request.method === "GET") {
        await requireAdmin(env, request);
        res = await adminAuctions(env);
      } else if (adm && request.method === "POST") {
        await requireAdmin(env, request);
        res = adm[2] === "close" ? await adminCloseAuction(env, adm[1]) : adm[2] === "reserve" ? await adminSetReserve(env, request, adm[1]) : await adminOfferNext(env, adm[1], ctx);
      } else if (url.pathname === "/api/admin/paypal" && request.method === "GET") {
        await requireAdmin(env, request);
        res = await paypalStatus(env);
      } else if (url.pathname === "/api/admin/orders" && request.method === "GET") {
        await requireAdmin(env, request);
        res = await listOrders(env);
      } else if (a && request.method === "PATCH") {
        await requireAdmin(env, request);
        res = await updateOrder(env, request, a[1], ctx);
      } else {
        res = json({ error: "Not found" }, 404);
      }
      for (const [k, v] of Object.entries(headers)) res.headers.set(k, v);
      return res;
    } catch (e) {
      const status = e instanceof HttpError ? e.status : 500;
      if (status === 500) console.log("error", e.stack || e.message);
      if (e instanceof HttpError && e.code === "not_found" && pay) securityLog("bad_pay_link", request, { number: pay[1] });
      return json({ error: e instanceof HttpError ? e.message : "Something went wrong on our side. If you were paying, check your email for a confirmation before trying again.", code: e.code || "error", ...(e instanceof HttpError && e.help ? { help: e.help } : {}) }, status, headers);
    }
  },
  // Every 15 minutes (wrangler.toml → [triggers] crons): settle Square payments. On the hour: unpaid orders lapse.
  async scheduled(event, env, ctx) {
    ctx.waitUntil((async () => {
      await settleSquare(env).then((r) => console.log("settled", JSON.stringify(r)), (e) => console.log("settle failed", e.message));
      if (new Date(event.scheduledTime).getUTCMinutes() < 15) console.log("expired", JSON.stringify(await expireUnpaid(env)));
    })());
  },
};
