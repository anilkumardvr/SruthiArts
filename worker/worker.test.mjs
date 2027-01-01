// Tests for the checkout server, with pretend GitHub, Square and email services (nothing real is contacted).
// Run: node --test worker/worker.test.mjs   CI runs them before every deploy of the site and the Worker.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { registerHooks } from "node:module";

registerHooks({
  resolve: (spec, ctx, next) => (spec === "cloudflare:workers" ? { url: "data:text/javascript,export class DurableObject{constructor(c,e){this.ctx=c;this.env=e}}", shortCircuit: true } : next(spec, ctx)),
});
const { default: worker, Auction } = await import("./worker.js");

const SHOP = "https://shop.test";
const b64 = (s) => Buffer.from(s).toString("base64");
const reply = (data, status = 200) => new Response(JSON.stringify(data), { status });

// A pretend world: one repo file per piece (saved with a sha, like GitHub), key-value storage, Square and Resend.
function world({ items, square = {}, github = {}, limits } = {}) {
  const w = { items: {}, sha: {}, kv: new Map(), payments: [], links: new Map(), emails: [], alerts: [], waits: [], keysSeen: new Map(), linkN: 0 };
  for (const [id, x] of Object.entries(items)) { w.items[id] = { title: id, price: 100, quantity: 1, status: "available", category: "originals", ...x }; w.sha[id] = 1; }
  const settings = { currency: "CAD", square: { enabled: true }, shipping: { CA: 15, US: 25, intl: 40 }, email: "shop@shop.test", categories: [{ id: "clocks", label: "Clocks" }], ...(limits ? { limits } : {}) };
  w.square = square; w.github = github;
  globalThis.fetch = async (url, init = {}) => {
    const u = new URL(String(url)); const body = init.body ? JSON.parse(init.body) : null; const m = init.method || "GET";
    await new Promise((r) => setTimeout(r, 2));
    if (u.hostname === "api.github.com") {
      if (u.pathname.endsWith("content/settings.json")) return reply({ sha: "s", content: b64(JSON.stringify(settings)) });
      const id = (u.pathname.match(/content\/items\/(.+)\.json$/) || [])[1];
      if (!id) return reply({ permissions: { push: init.headers.authorization === "Bearer admin" } });
      if (!w.items[id]) return reply({}, 404);
      if (m === "PUT") {
        const special = w.github.put && (await w.github.put(id));
        if (special) return special;
        if (body.sha !== String(w.sha[id])) return reply({}, 409);
        w.sha[id]++; w.items[id] = JSON.parse(Buffer.from(body.content, "base64").toString());
        return reply({});
      }
      return reply({ sha: String(w.sha[id]), content: b64(JSON.stringify(w.items[id])) });
    }
    if (u.hostname.includes("squareup")) {
      if (w.square.down) return reply({}, 503);
      if (u.pathname === "/v2/payments" && m === "POST") {
        if (w.keysSeen.has(body.idempotency_key)) return reply({ payment: w.keysSeen.get(body.idempotency_key) });
        if (w.square.decline) return reply({ errors: [{ code: "CARD_DECLINED" }] }, 400);
        if (w.square.refuseConnection) throw new Error("connection refused");
        const p = { id: `p${w.payments.length + 1}`, status: "COMPLETED", amount_money: body.amount_money, reference_id: body.reference_id, created: Date.now(), ...(w.square.payment || {}) };
        w.payments.push(p); w.keysSeen.set(body.idempotency_key, p);
        if (w.square.afterCharge) await w.square.afterCharge(w);
        return reply({ payment: p });
      }
      if (u.pathname === "/v2/payments") return reply({ payments: w.payments });
      if (/\/v2\/payments\/.+\/cancel$/.test(u.pathname)) { w.payments.find((p) => u.pathname.includes(p.id)).status = "CANCELED"; return reply({}); }
      if (u.pathname.startsWith("/v2/payments/")) return reply({ payment: w.payments.find((p) => p.id === u.pathname.split("/").pop()) });
      if (u.pathname === "/v2/online-checkout/payment-links") {
        if (w.square.linkFails) throw new Error("no answer");
        const n = ++w.linkN; const total = body.order.line_items.reduce((t, l) => t + l.base_price_money.amount * Number(l.quantity), 0);
        w.links.set(`o${n}`, { total, currency: "CAD", open: true });
        return reply({ payment_link: { id: `l${n}`, order_id: `o${n}`, url: `https://sq.test/${n}` } });
      }
      if (m === "DELETE") { w.links.get(`o${u.pathname.split("/l").pop()}`).open = false; return reply({}); }
      const oid = u.pathname.split("/").pop(); const l = w.links.get(oid);
      return l ? reply({ order: { total_money: { amount: l.total, currency: l.currency }, tenders: l.paid ? [{ payment_id: l.paid }] : [] } }) : reply({}, 404);
    }
    if (u.hostname === "chitchats.com") {
      if (w.chitDown) return reply({}, 503);
      return m === "POST" ? reply({ shipment: { id: "S1", rates: [{ postage_type: "intl", postage_description: "Intl", postage_fee: "9.65", tariff_fee: "15.01" }] } }) : reply({});
    }
    if (u.hostname === "api.resend.com") { w.emails.push(body); return reply({}); }
    if (u.hostname === "api.callmebot.com") { w.alerts.push(u.searchParams.get("text")); return reply({}); }
    throw new Error(`unexpected call: ${u}`);
  };
  w.payLink = (oid) => { const l = w.links.get(oid); const p = { id: `lp${oid}`, status: "COMPLETED", order_id: oid, amount_money: { amount: l.total, currency: l.currency } }; w.payments.push(p); l.paid = p.id; };
  w.env = {
    SQUARE_ACCESS_TOKEN: "x", SQUARE_LOCATION_ID: "L", SQUARE_ENV: "production", GITHUB_TOKEN: "x", GITHUB_REPO: "a/b", ALLOWED_ORIGINS: SHOP, SHOP_URL: SHOP,
    RESEND_API_KEY: "x", CALLMEBOT_PHONE: "1", CALLMEBOT_APIKEY: "1", BIDDER_SECRET: "s",
    ORDERS: {
      get: async (k, type) => { const v = w.kv.get(k) ?? null; return type === "json" ? JSON.parse(v) : v; },
      put: async (k, v) => { if (w.kvFails && w.kvFails(k)) throw new Error("KV down"); w.kv.set(k, v); },
      delete: async (k) => { w.kv.delete(k); },
      list: async ({ prefix, limit = 1000 }) => ({ keys: [...w.kv.keys()].filter((k) => k.startsWith(prefix)).sort().slice(0, limit).map((name) => ({ name })), list_complete: true }),
    },
  };
  w.ctx = { waitUntil: (p) => { w.waits.push(Promise.resolve(p).catch(() => {})); } };
  w.call = async (path, body, { ip = "1.1.1.1", method = body ? "POST" : "GET", admin = false } = {}) => {
    const res = await worker.fetch(new Request(`https://api.test${path}`, { method, headers: { origin: SHOP, "cf-connecting-ip": ip, ...(body ? { "content-type": "application/json" } : {}), ...(admin ? { authorization: "Bearer admin" } : {}) }, body: body ? JSON.stringify(body) : undefined }), w.env, w.ctx);
    return { status: res.status, ...(await res.json()) };
  };
  w.cron = async (minute = 15) => { const p = []; await worker.scheduled({ scheduledTime: Date.UTC(2026, 0, 1, 0, minute) }, w.env, { waitUntil: (x) => p.push(x) }); await Promise.all(p); };
  w.orders = () => [...w.kv].filter(([k]) => k.startsWith("order:")).map(([k, v]) => ({ key: k, ...JSON.parse(v) }));
  w.keys = (prefix) => [...w.kv.keys()].filter((k) => k.startsWith(prefix));
  w.age = (prefix, ms) => { for (const k of w.keys(prefix)) { const o = JSON.parse(w.kv.get(k)); if (o.at) o.at -= ms; if (o.payBy) o.payBy = new Date(Date.parse(o.payBy) - ms).toISOString(); w.kv.set(k, JSON.stringify(o)); } };
  return w;
}
const delivery = { name: "Test Buyer", email: "buyer@shop.test", address: { line1: "1 Main St", line2: "Unit 1", city: "Toronto", region: "ON", postal: "M5V 1A1", country: "CA" } };
const cart = (items, extra = {}) => ({ items: Object.entries(items).map(([id, qty]) => ({ id, qty })), delivery, sourceId: "cnon:abcdefghijkl", method: "card", ...extra });
const quiet = console.log; console.log = () => {}; process.on("exit", () => { console.log = quiet; });

test("a normal card payment: charged once, stock lowered, order saved, email sent", async () => {
  const w = world({ items: { moon: {} } });
  const r = await w.call("/api/square/pay", cart({ moon: 1 }));
  await Promise.all(w.waits);
  assert.equal(r.paid, true); assert.equal(r.total, 115);
  assert.equal(w.payments.length, 1); assert.equal(w.items.moon.quantity, 0); assert.equal(w.items.moon.status, "sold");
  assert.equal(w.orders().length, 1); assert.equal(w.orders()[0].status, "new"); assert.ok(w.orders()[0].paidAt);
  assert.equal(w.emails.length, 1); assert.deepEqual(w.keys("sqtry:"), []);
});

test("many buyers at the same moment: one-of-a-kind piece is charged once only", async () => {
  for (let round = 0; round < 5; round++) {
    const w = world({ items: { moon: {} } });
    const rs = await Promise.all(Array.from({ length: 6 }, (_, i) => w.call("/api/square/pay", cart({ moon: 1 }), { ip: `9.9.9.${i}` })));
    assert.equal(rs.filter((r) => r.paid).length, 1); assert.equal(w.payments.length, 1);
    for (const r of rs.filter((x) => !x.paid)) { assert.ok([409, 503].includes(r.status)); assert.match(r.error, /sold out|try again/); }
    assert.equal(w.items.moon.quantity, 0); assert.equal(w.orders().length, 1);
  }
});

test("a declined card never puts a piece someone else bought back on sale", async () => {
  const w = world({ items: { moon: {} } });
  let second;
  w.square.afterCharge = async () => { w.square.decline = true; second = await w.call("/api/square/pay", cart({ moon: 1 }), { ip: "2.2.2.2" }); };
  assert.equal((await w.call("/api/square/pay", cart({ moon: 1 }))).paid, true);
  assert.equal(second.status, 409); assert.equal(w.items.moon.quantity, 0);
});

test("a declined card gives the buyer's own pieces back", async () => {
  const w = world({ items: { moon: { quantity: 3 }, sea: {} }, square: { decline: true } });
  const r = await w.call("/api/square/pay", cart({ moon: 2, sea: 1 }));
  assert.equal(r.status, 402); assert.match(r.error, /declined/);
  assert.equal(w.items.moon.quantity, 3); assert.equal(w.items.sea.quantity, 1); assert.equal(w.items.sea.status, "available");
  assert.equal(w.orders().length, 0); assert.deepEqual(w.keys("sqtry:"), []);
});

test("an Indian buyer whose bank refuses is told why and pointed to Sruthi; other countries are not", async () => {
  const w = world({ items: { moon: {} }, square: { decline: true } });
  const address = { line1: "1 Main Rd", line2: "Flat 1", city: "Hyderabad", region: "TS", postal: "500001", country: "IN" };
  const r = await w.call("/api/square/pay", cart({ moon: 1 }, { delivery: { ...delivery, address } }));
  assert.equal(r.status, 402); assert.match(r.error, /isn't accepting international transactions/); assert.equal(r.help, "india");
  assert.equal(w.payments.length, 0); assert.equal(w.items.moon.quantity, 1); assert.equal(w.orders().length, 0);
  const ca = await w.call("/api/square/pay", cart({ moon: 1 }));
  assert.equal(ca.status, 402); assert.doesNotMatch(ca.error, /international/); assert.equal(ca.help, undefined);
});

test("two pieces, one just gone: nothing charged and the other piece is given back", async () => {
  const w = world({ items: { moon: {}, sea: {} } });
  w.github.put = (id) => { if (id === "moon" && w.items.sea.quantity) { w.items.sea = { ...w.items.sea, quantity: 0, status: "sold" }; w.sha.sea++; } };
  const r = await w.call("/api/square/pay", cart({ moon: 1, sea: 1 }));
  assert.equal(r.status, 409); assert.match(r.error, /sea.*sold out/); assert.equal(w.payments.length, 0); assert.equal(w.items.moon.quantity, 1);
});

test("stock can't be saved: nobody is charged", async () => {
  const w = world({ items: { moon: {} }, github: { put: () => reply({}, 500) } });
  const r = await w.call("/api/square/pay", cart({ moon: 1 }));
  assert.equal(r.status, 503); assert.equal(w.payments.length, 0); assert.equal(w.alerts.length, 1);
});

test("Square's answer gets lost once: asked again, charged once, buyer sees paid", async () => {
  const w = world({ items: { moon: {} } });
  let lost = 0; w.square.afterCharge = () => { if (!lost++) throw new Error("connection lost"); };
  const r = await w.call("/api/square/pay", cart({ moon: 1 }));
  assert.equal(r.paid, true); assert.equal(w.payments.length, 1); assert.equal(w.orders().length, 1);
});

test("Square goes silent after charging: buyer is told to wait, and the order is finished later, once", async () => {
  const w = world({ items: { moon: {} } });
  w.square.afterCharge = () => { w.square.down = true; throw new Error("connection lost"); };
  const r = await w.call("/api/square/pay", cart({ moon: 1 }));
  assert.equal(r.code, "payment_unclear"); assert.match(r.error, /don't pay again/); assert.doesNotMatch(r.error, /have not been charged/);
  assert.equal(w.items.moon.quantity, 0);
  w.age("sqtry:", 3600e3 / 2); await w.cron();
  assert.equal(w.items.moon.quantity, 0, "still reserved while Square can't answer"); assert.equal(w.orders().length, 0);
  w.square.down = false; await w.cron(); await w.cron();
  assert.equal(w.orders().length, 1); assert.equal(w.orders()[0].status, "new"); assert.equal(w.emails.length, 1); assert.equal(w.items.moon.quantity, 0); assert.deepEqual(w.keys("sqtry:"), []);
});

test("Square never got the charge: pieces go back on sale by themselves, once", async () => {
  const w = world({ items: { moon: {} }, square: { refuseConnection: true } });
  assert.equal((await w.call("/api/square/pay", cart({ moon: 1 }))).code, "payment_unclear");
  await w.cron(); assert.equal(w.items.moon.quantity, 0, "waits 10 minutes first");
  w.age("sqtry:", 11 * 60e3); await w.cron(); await w.cron();
  assert.equal(w.items.moon.quantity, 1); assert.equal(w.orders().length, 0); assert.equal(w.emails.length, 0);
});

test("the order can't be saved after charging: buyer hears paid and the order appears later", async () => {
  const w = world({ items: { moon: {} } });
  w.kvFails = (k) => k.startsWith("order:");
  assert.equal((await w.call("/api/square/pay", cart({ moon: 1 }))).paid, true); assert.equal(w.orders().length, 0);
  w.kvFails = null; await w.cron();
  assert.equal(w.orders().length, 1); assert.equal(w.emails.length, 1);
});

test("a charge for the wrong amount is never confirmed or restocked by itself", async () => {
  const w = world({ items: { moon: {} }, square: { payment: { amount_money: { amount: 1, currency: "CAD" } } } });
  assert.equal((await w.call("/api/square/pay", cart({ moon: 1 }))).code, "payment_unclear");
  w.age("sqtry:", 3600e3 / 2); await w.cron(); await w.cron();
  assert.equal(w.orders().length, 0); assert.equal(w.items.moon.quantity, 0); assert.equal(w.alerts.length, 1);
});

test("without WhatsApp, warnings go to the shop's email", async () => {
  const w = world({ items: { moon: {} }, github: { put: () => reply({}, 500) } });
  delete w.env.CALLMEBOT_PHONE;
  await w.call("/api/square/pay", cart({ moon: 1 }));
  assert.equal(w.emails.length, 1); assert.deepEqual(w.emails[0].to, ["shop@shop.test"]); assert.match(w.emails[0].subject, /Action needed.*stock of moon/);
});

test("Square's hosted page: paid order is confirmed once; unpaid one is released after the hold", async () => {
  const w = world({ items: { moon: {}, sea: {} } });
  const a = await w.call("/api/square/checkout", cart({ moon: 1 })), b = await w.call("/api/square/checkout", cart({ sea: 1 }));
  assert.ok(a.url && b.url); assert.equal(w.items.moon.quantity, 0);
  w.payLink("o1");
  assert.equal((await w.call(`/api/square/confirm?n=${a.number}&t=${a.token}`)).paid, true);
  await w.cron(); assert.equal(w.items.sea.quantity, 0, "hold not over yet");
  w.age("order:", 31 * 60e3); await w.cron();
  assert.equal(w.items.sea.quantity, 1); assert.equal(w.links.get("o2").open, false); assert.equal(w.items.moon.quantity, 0);
  assert.deepEqual(w.keys("sqhold:"), []);
});

test("Square down when a hold ends: the order isn't cancelled until Square answers", async () => {
  const w = world({ items: { moon: {} } });
  await w.call("/api/square/checkout", cart({ moon: 1 })); w.payLink("o1");
  w.age("order:", 2 * 3600e3); w.square.down = true; await w.cron(0);
  assert.equal(w.orders()[0].status, "awaiting"); assert.equal(w.items.moon.quantity, 0);
  w.square.down = false; await w.cron(0); assert.equal(w.orders()[0].status, "new");
});

test("late payment for a piece already sold again: flagged for a refund, stock not touched", async () => {
  const w = world({ items: { moon: {} } });
  await w.call("/api/square/checkout", cart({ moon: 1 })); w.age("order:", 3600e3); await w.cron();
  assert.equal((await w.call("/api/square/pay", cart({ moon: 1 }))).paid, true);
  w.payLink("o1");
  const o = w.orders().find((x) => x.status === "cancelled");
  await w.call(`/api/square/confirm?n=${o.number}&t=${o.payToken}`); await Promise.all(w.waits);
  const late = w.orders().find((x) => x.number === o.number);
  assert.match(late.adminNote, /Refund this payment/); assert.equal(late.stockTaken, false); assert.equal(w.items.moon.quantity, 0);
});

test("holds without paying are limited", async () => {
  const items = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`p${i}`, {}]));
  const w = world({ items });
  const same = []; for (let i = 0; i < 7; i++) same.push((await w.call("/api/square/checkout", cart({ [`p${i}`]: 1 }))).status);
  assert.deepEqual(same, [200, 200, 200, 200, 200, 429, 429]);
  const others = []; for (let i = 5; i < 10; i++) others.push((await w.call("/api/square/checkout", cart({ [`p${i}`]: 1 }), { ip: `3.3.3.${i}` })).status);
  assert.deepEqual(others, [200, 200, 200, 503, 503]);
});

test("the hosted page can't open: pieces go straight back", async () => {
  const w = world({ items: { moon: {} }, square: { linkFails: true } });
  assert.equal((await w.call("/api/square/checkout", cart({ moon: 1 }))).status, 502); assert.equal(w.items.moon.quantity, 1);
});

test("Studio: cancelling puts pieces back; restoring needs them in stock; a just-paid order isn't cancelled", async () => {
  const w = world({ items: { moon: {} } });
  await w.call("/api/square/pay", cart({ moon: 1 }));
  const key = w.orders()[0].key, set = (status) => w.call(`/api/admin/orders/${encodeURIComponent(key)}`, { status }, { method: "PATCH", admin: true });
  await set("cancelled"); assert.equal(w.items.moon.quantity, 1);
  await set("new"); assert.equal(w.items.moon.quantity, 0);
  await set("cancelled"); await w.call("/api/square/pay", cart({ moon: 1 }));
  assert.equal((await set("new")).status, 409); assert.equal(w.items.moon.quantity, 0);
  const v = world({ items: { moon: {} } });
  await v.call("/api/square/checkout", cart({ moon: 1 })); v.payLink("o1");
  const r = await v.call(`/api/admin/orders/${encodeURIComponent(v.orders()[0].key)}`, { status: "cancelled" }, { method: "PATCH", admin: true });
  assert.equal(r.status, 409); assert.equal(v.orders()[0].status, "new"); assert.equal(v.items.moon.quantity, 0);
});

test("only the shop's pages and signed-in admins get in", async () => {
  const w = world({ items: { moon: {} } });
  assert.equal((await w.call("/api/admin/orders")).status, 401);
  assert.equal((await w.call("/api/admin/auctions/moon/reserve", { reserve: 5 })).status, 401);
  const res = await worker.fetch(new Request("https://api.test/api/square/pay", { method: "POST", headers: { origin: "https://evil.test", "content-type": "application/json" }, body: "{}" }), w.env, w.ctx);
  assert.equal(res.status, 403); assert.equal(res.headers.get("access-control-allow-origin"), null);
});

// ---------- Auctions ----------
function auctionBox(w) {
  const db = new DatabaseSync(":memory:");
  const sql = { exec: (q, ...a) => { const st = db.prepare(q); const rows = /^\s*SELECT/i.test(q) ? st.all(...a) : (st.run(...a), []); return { toArray: () => rows, one: () => rows[0] }; } };
  let chain = Promise.resolve();
  return new Auction({ storage: { sql, setAlarm: async () => {} }, blockConcurrencyWhile: (f) => (chain = chain.then(f)) }, w.env);
}
const listing = (x = {}) => ({ id: "moon", title: "Moon", image: "", start: 50, increment: 5, endsAt: Date.now() + 864e5, reserve: 0, ...x });

test("the reserve is private, can be set before the listing exists, and decides the winner", async () => {
  const w = world({ items: { moon: {} } }); const box = auctionBox(w);
  w.env.AUCTION = { idFromName: (x) => x, get: () => box };
  assert.equal((await w.call("/api/admin/auctions/moon/reserve", { reserve: 200 }, { admin: true })).reserve, 200);
  assert.equal((await w.call("/api/admin/auctions/moon/reserve", { reserve: "abc" }, { admin: true })).status, 400);
  const cfg = listing();
  await box.bid(cfg, { name: "Asha", email: "a@x.co" }, 100);
  const pub = await box.state(cfg);
  assert.equal(pub.reserve, "not_met"); assert.ok(!JSON.stringify(pub).includes("200")); assert.ok(!JSON.stringify(pub).includes("a@x.co"));
  assert.equal((await box.adminState(cfg)).reserveAmount, 200);
  assert.equal((await box.close(cfg)).statusRaw, "ended"); assert.equal(w.orders().length, 0);
});

test("an auction win marks the piece sold and emails the winner; equal bids at once: only one counts", async () => {
  const w = world({ items: { moon: {} } }); const box = auctionBox(w); const cfg = listing();
  const both = await Promise.all([box.bid(cfg, { name: "Asha", email: "a@x.co" }, 100), box.bid(cfg, { name: "Ravi", email: "r@x.co" }, 100)]);
  assert.equal(both.filter((r) => r.ok).length, 1);
  assert.equal((await box.close(cfg)).statusRaw, "won");
  assert.equal(w.items.moon.status, "sold"); assert.equal(w.orders()[0].payment, "auction"); assert.equal(w.emails[0].to[0], "a@x.co");
});

test("a reserve saved the old way (in the listing) still works", async () => {
  const w = world({ items: { moon: {} } }); const box = auctionBox(w); const cfg = listing({ reserve: 80 });
  await box.bid(cfg, { name: "Asha", email: "a@x.co" }, 60);
  assert.equal((await box.state(cfg)).reserve, "not_met");
  await box.setReserve(0); assert.equal((await box.state(cfg)).reserve, "none");
});

// Seven colours, one box of blank clocks: "stockWith" points at the item that keeps the count.
const clocks = (n) => ({ mint: { quantity: n, group: "Clock" }, rose: { quantity: undefined, stockWith: "mint", group: "Clock" }, peach: { quantity: undefined, stockWith: "mint", group: "Clock" } });

test("colours sharing one stock: a sale lowers the shared count, and only there", async () => {
  const w = world({ items: clocks(9) });
  const r = await w.call("/api/square/pay", cart({ rose: 2, peach: 1 }));
  assert.equal(r.paid, true); assert.equal(w.items.mint.quantity, 6);
  assert.equal(w.items.rose.quantity, undefined); assert.equal(w.items.rose.stockWith, "mint");
  assert.deepEqual(r.items.map((l) => l.title), ["rose", "peach"]);
  await w.call(`/api/admin/orders/${encodeURIComponent(w.orders()[0].key)}`, { status: "cancelled" }, { method: "PATCH", admin: true });
  assert.equal(w.items.mint.quantity, 9, "cancelling gives all three back");
});

test("colours sharing one stock: a cart can't take more than the total, and a decline gives them back", async () => {
  const w = world({ items: clocks(3) });
  const over = await w.call("/api/square/pay", cart({ rose: 2, peach: 2 }));
  assert.equal(over.status, 409); assert.match(over.error, /Only 3 left across all colours/); assert.equal(w.payments.length, 0); assert.equal(w.items.mint.quantity, 3);
  w.square.decline = true;
  await w.call("/api/square/pay", cart({ rose: 1, mint: 2 }));
  assert.equal(w.payments.length, 0); assert.equal(w.items.mint.quantity, 3); assert.equal(w.items.mint.status, "available");
});

const limitedShop = () => world({ limits: { clocks: 2 }, items: { ...Object.fromEntries(Object.entries(clocks(9)).map(([k, v]) => [k, { ...v, category: "clocks" }])), waves: { category: "clocks" }, moon: { quantity: 9 } } });
const as = (email, phone) => ({ delivery: { ...delivery, email, ...(phone ? { phone } : {}) } });

test("limit per customer: 2 clocks in a cart at most, any designs; other pieces aren't limited", async () => {
  const w = limitedShop();
  for (const items of [{ mint: 3 }, { rose: 2, peach: 1 }, { rose: 1, mint: 1, waves: 1 }]) {
    for (const path of ["/api/square/pay", "/api/square/checkout"]) {
      const r = await w.call(path, cart(items));
      assert.equal(r.status, 409); assert.equal(r.code, "limit"); assert.match(r.error, /Clocks are limited to 2 per customer/);
    }
  }
  assert.equal(w.payments.length, 0); assert.equal(w.items.mint.quantity, 9); assert.equal(w.items.waves.quantity, 1);
  assert.equal((await w.call("/api/square/pay", cart({ rose: 1, waves: 1, moon: 4 }))).paid, true);
});

test("limit per customer: earlier orders count, by email or phone; cancelled ones don't; others can still buy", async () => {
  const w = limitedShop();
  let n = 0;
  const buy = (items, who) => w.call("/api/square/pay", cart(items, who), { ip: `7.7.7.${++n}` });
  assert.equal((await buy({ rose: 1 }, as("asha.k@gmail.com", "+1 416 555 0101"))).paid, true);
  const two = await buy({ mint: 2 }, as("asha.k@gmail.com"));
  assert.equal(two.code, "limit"); assert.match(two.error, /you can add 1 more/);
  assert.equal((await buy({ mint: 1 }, as("AshaK+x@gmail.com"))).paid, true, "same inbox, second clock");
  assert.equal((await buy({ peach: 1 }, as("asha.k@gmail.com"))).code, "limit");
  assert.equal((await buy({ peach: 2 }, as("other@shop.test", "(416) 555-0101"))).code, "limit", "same phone");
  assert.equal(w.payments.length, 2); assert.equal(w.items.mint.quantity, 7);
  assert.equal((await buy({ moon: 1 }, as("asha.k@gmail.com"))).paid, true, "other pieces are fine");
  assert.equal((await buy({ peach: 2 }, as("ravi@shop.test"))).paid, true, "another customer");
  const first = w.orders().find((o) => o.delivery.phone);
  await w.call(`/api/admin/orders/${encodeURIComponent(first.key)}`, { status: "cancelled" }, { method: "PATCH", admin: true });
  assert.equal((await buy({ peach: 1 }, as("asha.k@gmail.com"))).paid, true, "a cancelled order frees its place");
});

test("limit per customer: orders saved before the limit count too; a declined card doesn't use it up", async () => {
  const w = limitedShop();
  w.kv.set("order:8000000000000:SAOLD", JSON.stringify({ number: "SA-OLD", status: "shipped", delivery: { email: "buyer@shop.test" }, items: [{ id: "rose", qty: 1 }, { id: "deleted-post", qty: 1 }] }));
  assert.equal((await w.call("/api/square/pay", cart({ mint: 2 }))).code, "limit");
  w.square.decline = true;
  assert.equal((await w.call("/api/square/pay", cart({ mint: 1 }))).status, 402);
  w.square.decline = false;
  assert.equal((await w.call("/api/square/pay", cart({ mint: 1 }))).paid, true);
});

test("the last shared clock, wanted in different colours at once: sold once", async () => {
  const w = world({ items: clocks(1) });
  const rs = await Promise.all(["mint", "rose", "peach"].map((id, i) => w.call("/api/square/pay", cart({ [id]: 1 }), { ip: `8.8.8.${i}` })));
  assert.equal(rs.filter((r) => r.paid).length, 1); assert.equal(w.payments.length, 1); assert.equal(w.items.mint.quantity, 0);
  assert.equal((await w.call("/api/square/pay", cart({ rose: 1 }), { ip: "8.8.8.9" })).status, 409);
});

test("USA: only a live delivery price is accepted, never the manual fee; Canada still has the manual fee", async () => {
  const parcel = { weight: 100, l: 40, w: 26 };
  const w = world({ items: { moon: { quantity: 5, parcel }, clock: { quantity: 5 } } });
  Object.assign(w.env, { CHITCHATS_CLIENT_ID: "1", CHITCHATS_TOKEN: "t" });
  const us = { ...delivery, address: { ...delivery.address, city: "Orlando", region: "FL", postal: "32801", country: "US" } };
  const none = await w.call("/api/square/pay", cart({ moon: 1 }, { delivery: us }));
  assert.equal(none.status, 409); assert.match(none.error, /isn't available right now/);
  const clock = await w.call("/api/square/pay", cart({ moon: 1, clock: 1 }, { delivery: us }));
  assert.equal(clock.status, 409); assert.match(clock.error, /clock.*USA/);
  assert.equal(w.payments.length, 0); assert.equal(w.items.moon.quantity, 5); assert.equal(w.items.clock.quantity, 5);
  const q = await w.call("/api/shipping/quote", { items: [{ id: "moon", qty: 1 }], delivery: us });
  assert.equal(q.options[0].price, 24.66); assert.equal(q.options[0].duty, 15.01);
  const paid = await w.call("/api/square/pay", cart({ moon: 1 }, { delivery: us, ship: { quote: q.id, option: "intl" } }));
  assert.equal(paid.paid, true); assert.equal(paid.total, 124.66); assert.equal(w.items.moon.quantity, 4);
  const ca = await w.call("/api/square/pay", cart({ clock: 1 }));
  assert.equal(ca.paid, true); assert.equal(ca.total, 115);
});
