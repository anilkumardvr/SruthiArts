// Sruthi Arts Studio — an Instagram-style admin that edits the site's content files through the GitHub API.
// Every save is a commit to main; GitHub Actions rebuilds the site about a minute later.
(() => {
  "use strict";

  const REPO = "anilkumardvr/SruthiArts";
  const BRANCH = "main";
  const API = "https://api.github.com";
  const TOKEN_KEY = "sruthiarts.token";
  // Shop categories come from content/settings.json ("categories"), edited in Settings → Shop categories.
  // These four are only the fallback for a settings file without the list.
  const DEFAULT_CATS = [
    { id: "ludo-boards", label: "Ludo boards" },
    { id: "clocks", label: "Clocks" },
    { id: "originals", label: "Originals" },
    { id: "prints", label: "Prints" },
  ];
  const cats = () => (Array.isArray(S.settings.categories) && S.settings.categories.length ? S.settings.categories : DEFAULT_CATS);
  // Suggestions only: the medium is free text and optional (stickers and keychains often have none).
  const MEDIUMS = ["Acrylic on stretched canvas", "Acrylic on canvas panel", "Acrylic on MDF board", "Acrylic on canvas", "Oil on canvas", "Watercolor", "Gouache", "Mixed media", "Ink on paper", "Pencil on paper", "Acrylic on wood", "Art print", "Vinyl", "Acrylic keychain", "Resin"];
  const CURRENCIES = ["CAD", "USD", "INR", "GBP", "EUR"];

  const S = { token: "", user: null, items: [], pages: null, pagesSha: "", settings: {}, settingsSha: "", orders: null, ordersError: "", auctions: null, auctionsError: "", tab: "posts", filter: "all", publish: null, site: {} };
  const app = document.getElementById("app");

  // ---------- tiny helpers ----------
  const el = (tag, attrs = {}, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === undefined || v === null || v === false) continue;
      if (k === "class") n.className = v;
      else if (k === "text") n.textContent = v;
      else if (k === "html") n.innerHTML = v; // static icon markup only
      else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
      else if (k === "value") n.value = v;
      else n.setAttribute(k, v === true ? "" : v);
    }
    kids.flat().forEach((c) => c !== null && c !== undefined && c !== false && n.append(c));
    return n;
  };
  const ICON = {
    multi: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="8" y="3" width="13" height="13" rx="2.5"/><path d="M16 19.5a1.5 1.5 0 0 1-1.5 1.5H5.5A2.5 2.5 0 0 1 3 18.5v-9A1.5 1.5 0 0 1 4.5 8"/></svg>',
    grid: '<svg viewBox="0 0 24 24"><rect x="3.5" y="3.5" width="7" height="7" rx="1"/><rect x="13.5" y="3.5" width="7" height="7" rx="1"/><rect x="3.5" y="13.5" width="7" height="7" rx="1"/><rect x="13.5" y="13.5" width="7" height="7" rx="1"/></svg>',
    bag: '<svg viewBox="0 0 24 24"><path d="M5 8h14l-1.3 11.2a1.5 1.5 0 0 1-1.5 1.3H7.8a1.5 1.5 0 0 1-1.5-1.3z"/><path d="M9 8V6.5a3 3 0 0 1 6 0V8"/></svg>',
    plus: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="5"/><path d="M12 8v8M8 12h8"/></svg>',
    text: '<svg viewBox="0 0 24 24"><path d="M5 6h14M5 11h14M5 16h9"/></svg>',
    gear: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
    eye: '<svg viewBox="0 0 24 24"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
    photo: '<svg viewBox="0 0 96 96"><rect x="14" y="22" width="56" height="56" rx="10"/><rect x="26" y="14" width="56" height="56" rx="10" fill="#fff"/><circle cx="44" cy="32" r="5"/><path d="M28 64l14-14 10 10 8-8 20 20"/></svg>',
    gh: '<svg viewBox="0 0 16 16" fill="currentColor"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8z"/></svg>',
    heart: '<svg class="heart" viewBox="0 0 24 24"><defs><linearGradient id="hg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f2c46b"/><stop offset=".5" stop-color="#e0789c"/><stop offset="1" stop-color="#a8325e"/></linearGradient></defs><path d="M12 21s-7.5-4.6-9.6-9.2C.8 8.2 3 4 6.9 4c2.2 0 3.7 1.2 5.1 3 1.4-1.8 2.9-3 5.1-3 3.9 0 6.1 4.2 4.5 7.8C19.5 16.4 12 21 12 21z"/></svg>',
    cart: '<svg viewBox="0 0 24 24"><path d="M5 8h14l-1.3 11.2a1.5 1.5 0 0 1-1.5 1.3H7.8a1.5 1.5 0 0 1-1.5-1.3z"/><path d="M9 8V6.5a3 3 0 0 1 6 0V8"/></svg>',
    clock: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
    gavel: '<svg viewBox="0 0 24 24"><path d="M14.5 3.5l6 6M12 6l6 6M9.5 8.5l6 6M13 5l-5.5 5.5M18.5 10.5L13 16M10.5 13L3.5 20"/><path d="M4 21h9"/></svg>',
  };
  const LOGO = '<span class="wordmark"><span class="wm-s">SRUTHI</span><span class="wm-dot">·</span><span class="wm-a">ARTS</span></span>';
  const logo = (tag = "span") => el(tag, { class: "logo", "aria-label": "Sruthi Arts", html: LOGO });
  const icon = (name, cls) => el("span", { class: cls || "", html: ICON[name], "aria-hidden": "true", style: "display:contents" });

  function toast(msg, kind = "") {
    const t = el("div", { class: `toast ${kind}`, text: msg });
    document.getElementById("toasts").append(t);
    setTimeout(() => { t.classList.add("out"); setTimeout(() => t.remove(), 320); }, kind === "err" ? 5200 : 3000);
  }
  const enc = new TextEncoder();
  const toB64 = (str) => { let bin = ""; for (const b of enc.encode(str)) bin += String.fromCharCode(b); return btoa(bin); };
  const fromB64 = (b64) => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\s/g, "")), (c) => c.charCodeAt(0)));
  const blobToB64 = (blob) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1]); r.onerror = rej; r.readAsDataURL(blob); });
  const slugify = (s) => String(s || "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
  const pad = (n) => String(n).padStart(2, "0");
  const nowLocal = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`; };
  const relImg = (p) => String(p || "").trim().replace(/^\/+/, "").replace(/^site\//, "");
  const imgUrl = (p) => (p ? (p.startsWith("blob:") ? p : `https://raw.githubusercontent.com/${REPO}/${BRANCH}/site/${relImg(p)}`) : "");
  // A post without a price isn't finished: the shop leaves it out until one is added.
  const needsPrice = (it) => !(Number(it.price) > 0);
  // Colours painted to order share one count: "stockWith" is the id of the post that keeps it.
  const holderOf = (it) => (it.stockWith && S.items.find((x) => x.id === it.stockWith)) || it;
  const sharersOf = (it) => S.items.filter((x) => holderOf(x) === holderOf(it));
  const stockOf = (it) => (it.stockWith && holderOf(it) === it ? 0 : countOf(holderOf(it)));
  const countOf = (it) => (it.status === "sold" ? 0 : Number.isFinite(Number(it.quantity)) ? Math.max(0, Math.floor(Number(it.quantity))) : 1);
  const catLabel = (id) => (cats().find((c) => c.id === id) || { label: id || "Uncategorized" }).label;
  // "Rose Lantern" → "rose-lantern"; unique among the ids already taken.
  const uniqueId = (label, taken) => { const base = slugify(label) || "category"; let id = base, n = 2; while (taken.includes(id)) id = `${base}-${n++}`; return id; };
  // Sizes are typed and shown in inches but saved in centimetres (what the shop and Chit Chats checkout read).
  const inches = (cm) => { const v = Number(cm) / 2.54, q = Math.round(v * 4) / 4; return Math.abs(v - q) < 0.015 && q > 0 ? q : Math.round(v * 10) / 10; };
  const inchBox = (obj, key, attrs) => el("input", { type: "number", inputmode: "decimal", min: 0, step: "any", ...attrs, value: Number(obj[key]) > 0 ? inches(obj[key]) : "", oninput: (e) => { obj[key] = e.target.value.trim() === "" ? "" : Math.round(Number(e.target.value) * 254) / 100; } });
  // "Acrylic on canvas · 16 × 20 in", "Vinyl · 3 in", or "" — only what's filled in.
  const specOf = (it) => { const w = Number(it.width) > 0 ? Number(it.width) : 0, h = Number(it.height) > 0 ? Number(it.height) : 0; return [String(it.medium || "").trim(), w && h ? `${inches(w)} × ${inches(h)} in` : w || h ? `${inches(w || h)} in` : ""].filter(Boolean).join(" · "); };
  // Every photo of a post, cover first ("image" is the cover, "images" lists them all).
  const photosOfItem = (it) => [...new Set([it.image, ...(Array.isArray(it.images) ? it.images : [])].filter((x) => typeof x === "string" && x))];
  const MAX_PHOTOS = 10;
  const money = (n) => { try { return new Intl.NumberFormat("en-CA", { style: "currency", currency: S.settings.currency || "CAD", maximumFractionDigits: 2, minimumFractionDigits: 0 }).format(n); } catch { return `$${n}`; } };
  const checkoutApi = () => (S.settings.checkoutApi || S.site.checkoutApi || "").replace(/\/+$/, "");

  // ---------- GitHub API ----------
  async function gh(path, opts = {}) {
    const res = await fetch(API + path, { ...opts, headers: { accept: "application/vnd.github+json", authorization: `Bearer ${S.token}`, "x-github-api-version": "2022-11-28", ...(opts.body ? { "content-type": "application/json" } : {}), ...(opts.headers || {}) } });
    if (res.status === 401) {
      if (S.user) { signOut("Your login expired. Please sign in again."); throw new Error("Signed out"); }
      throw new Error("That token didn't work. Check it and try again.");
    }
    const data = res.status === 204 ? {} : await res.json().catch(() => ({}));
    if (!res.ok) { const e = new Error(data.message || `GitHub error ${res.status}`); e.status = res.status; throw e; }
    return data;
  }
  const contents = (path) => `/repos/${REPO}/contents/${path}`;
  async function getJson(path) {
    const d = await gh(`${contents(path)}?ref=${BRANCH}&t=${Date.now()}`);
    return { sha: d.sha, data: JSON.parse(fromB64(d.content)) };
  }
  async function putFile(path, b64, message, sha) {
    const d = await gh(contents(path), { method: "PUT", body: JSON.stringify({ message, content: b64, branch: BRANCH, ...(sha ? { sha } : {}) }) });
    watchPublish(d.commit && d.commit.sha);
    return d;
  }
  const putJson = (path, data, message, sha) => putFile(path, toB64(JSON.stringify(data, null, 2) + "\n"), message, sha);
  async function deleteFile(path, sha, message) {
    const d = await gh(contents(path), { method: "DELETE", body: JSON.stringify({ message, sha, branch: BRANCH }) });
    watchPublish(d.commit && d.commit.sha);
  }

  // "Publishing… / Live" pill: follows the GitHub Actions run for the latest save.
  let publishTimer = null;
  function watchPublish(sha) {
    if (!sha) return;
    S.publish = { sha, state: "publishing", started: Date.now() };
    renderPublish();
    clearTimeout(publishTimer);
    const poll = async () => {
      if (!S.publish || S.publish.sha !== sha) return;
      try {
        const runs = await gh(`/repos/${REPO}/actions/runs?head_sha=${sha}&per_page=1`);
        const run = runs.workflow_runs && runs.workflow_runs[0];
        if (run && run.status === "completed") {
          S.publish.state = run.conclusion === "success" ? "live" : run.conclusion === "cancelled" ? "publishing" : "fail";
          renderPublish();
          if (S.publish.state === "live") { toast("Your changes are live on the site ✨"); setTimeout(() => { if (S.publish && S.publish.sha === sha) { S.publish = null; renderPublish(); } }, 6000); return; }
          if (S.publish.state === "fail") return;
        }
      } catch { /* token without Actions access: fall back to a timer */ if (Date.now() - S.publish.started > 90000) { S.publish.state = "live"; renderPublish(); return; } }
      if (Date.now() - S.publish.started < 6 * 60 * 1000) publishTimer = setTimeout(poll, 5000);
    };
    publishTimer = setTimeout(poll, 6000);
  }
  function renderPublish() {
    const slot = document.getElementById("publish-slot");
    if (!slot) return;
    const p = S.publish;
    slot.replaceChildren(p ? el("span", { class: `publish ${p.state === "live" ? "live" : p.state === "fail" ? "fail" : ""}` }, el("i"), p.state === "live" ? "Live" : p.state === "fail" ? "Publish failed" : "Publishing…") : "");
  }

  // ---------- load ----------
  async function loadAll() {
    const [list, pages, settings] = await Promise.all([
      gh(`${contents("content/items")}?ref=${BRANCH}&t=${Date.now()}`).catch((e) => (e.status === 404 ? [] : Promise.reject(e))),
      getJson("content/pages.json"),
      getJson("content/settings.json"),
    ]);
    S.pages = pages.data; S.pagesSha = pages.sha;
    S.settings = settings.data; S.settingsSha = settings.sha;
    const files = list.filter((f) => f.type === "file" && f.name.endsWith(".json"));
    S.items = (await Promise.all(files.map(async (f) => {
      const { sha, data } = await getJson(f.path);
      return { ...data, id: f.name.replace(/\.json$/, ""), _sha: sha, _path: f.path };
    }))).sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
  }
  async function loadOrders() {
    const api = checkoutApi();
    if (!api) { S.orders = null; return; }
    try {
      const res = await fetch(`${api}/api/admin/orders`, { headers: { authorization: `Bearer ${S.token}` } });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Orders unavailable (${res.status})`);
      S.orders = data.orders || []; S.ordersError = data.note || "";
    } catch (e) { S.orders = []; S.ordersError = e.message; }
  }

  async function loadAuctions() {
    const api = checkoutApi();
    if (!api) { S.auctions = null; return; }
    try {
      const res = await fetch(`${api}/api/admin/auctions`, { headers: { authorization: `Bearer ${S.token}` } });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Auctions unavailable (${res.status})`);
      S.auctions = data.auctions || []; S.auctionsError = "";
    } catch (e) { S.auctions = []; S.auctionsError = e.message; }
  }
  // Shop insights: views, people online, active carts (anonymous counts kept by the checkout server).
  async function loadStats() {
    const api = checkoutApi();
    if (!api) { S.stats = { ready: false }; return; }
    try {
      const res = await fetch(`${api}/api/admin/stats`, { headers: { authorization: `Bearer ${S.token}` } });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Insights unavailable (${res.status})`);
      S.stats = data; S.statsError = "";
    } catch (e) { S.stats = S.stats || { ready: false }; S.statsError = e.message; }
  }
  function renderInsights() {
    const slot = document.getElementById("insights");
    if (slot) slot.replaceChildren(insightsCard());
  }
  function insightsCard() {
    const st = S.stats;
    const head = el("div", { class: "ins-head" },
      el("h2", { text: "Shop insights" }),
      el("button", { type: "button", class: "link", onclick: async (e) => { e.currentTarget.disabled = true; await loadStats(); renderInsights(); } }, "Refresh"));
    if (!st) return el("section", { class: "insights" }, head, el("div", { class: "ins-grid" }, Array.from({ length: 4 }, () => el("div", { class: "ins-tile skeleton" }))));
    if (!st.ready) return el("section", { class: "insights" }, head, el("p", { class: "muted", text: S.statsError || "Insights start counting once the checkout server is updated." }));
    const n = (x) => Number(x || 0).toLocaleString("en-CA");
    const tile = (big, label, sub, cls = "") => el("div", { class: `ins-tile ${cls}` }, el("b", { text: big }), el("span", { text: label }), sub ? el("small", { text: sub }) : null);
    const byId = Object.fromEntries(S.items.map((i) => [i.id, i]));
    const carts = (st.carts || []).map((c) => ({ ...c, lines: c.items.map((x) => ({ ...x, it: byId[x.id] })).filter((x) => x.it), at: Date.parse(c.updated) })).filter((c) => c.lines.length);
    const day = Date.now() - 864e5;
    const fresh = carts.filter((c) => c.at > day);
    const value = (list) => list.reduce((t, c) => t + c.lines.reduce((u, x) => u + Number(x.it.price || 0) * x.qty, 0), 0);
    const ago = (t) => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`; };
    // Last 14 days, as little bars.
    const days = (st.days || []).slice(-14);
    const max = Math.max(1, ...days.map((d) => d.views));
    const chart = el("div", { class: "ins-chart", role: "img", "aria-label": `Page views, last ${days.length} days: ${days.map((d) => `${d.day} ${d.views}`).join(", ")}` },
      days.map((d) => el("div", { class: "bar", title: `${d.day}: ${d.views} views, ${d.visitors} visitors` }, el("i", { style: `height:${Math.max(4, Math.round((d.views / max) * 100))}%` }), el("span", { text: d.day.slice(8) }))));
    const list = el("div", { class: "ins-carts", hidden: true },
      carts.length ? carts.map((c) => el("div", { class: "ins-cart" },
        el("div", { class: "thumbs" }, c.lines.slice(0, 3).map((x) => el("img", { src: imgUrl(x.it.image), alt: "" }))),
        el("div", {}, el("b", { text: c.lines.map((x) => `${x.it.title}${x.qty > 1 ? ` × ${x.qty}` : ""}`).join(", ") }),
          el("small", { text: [money(c.lines.reduce((u, x) => u + Number(x.it.price || 0) * x.qty, 0)), ago(c.at), c.country].filter(Boolean).join(" · ") }))))
        : el("p", { class: "muted", text: "No carts with items right now." }),
      el("p", { class: "muted small", text: "Visitors aren't named: you see what's in a cart, not who it belongs to. A cart leaves this list when it's bought or emptied, or after 30 days." }));
    const cartTile = el("button", { type: "button", class: "ins-tile carts", "aria-expanded": "false", onclick: (e) => { list.hidden = !list.hidden; e.currentTarget.setAttribute("aria-expanded", String(!list.hidden)); } },
      el("b", { text: n(carts.length) }), el("span", { text: carts.length === 1 ? "active cart" : "active carts" }),
      el("small", { text: carts.length ? `${n(fresh.length)} in the last 24 h · ${money(value(carts))} in carts · tap to see` : "Nobody has items in their cart" }));
    return el("section", { class: "insights" }, head,
      el("div", { class: "ins-grid" },
        tile(n(st.online), "online now", "on the shop in the last 5 minutes", "live"),
        tile(n(st.today.views), "views today", `${n(st.today.visitors)} ${st.today.visitors === 1 ? "person" : "people"}`),
        tile(n(st.week.views), "views this week", `${n(st.week.visitors)} visits`),
        tile(n(st.allTime.views), "views in total", `${n(st.allTime.visitors)} people since ${new Date(`${st.since}T12:00:00`).toLocaleDateString("en-CA", { month: "short", day: "numeric" })}`)),
      cartTile, list,
      days.length > 1 ? el("div", { class: "ins-chart-wrap" }, el("small", { class: "muted", text: "Page views, last 14 days" }), chart) : null,
      el("p", { class: "muted small", text: "Your own visits on this device aren't counted." }));
  }
  async function adminPost(path, body) {
    const res = await fetch(`${checkoutApi()}${path}`, { method: "POST", headers: { authorization: `Bearer ${S.token}`, ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
    return data;
  }

  // ---------- login ----------
  async function renderLogin(message = "") {
    const api = checkoutApi();
    let oauth = false;
    if (api) { try { oauth = (await (await fetch(`${api}/`)).json()).login; } catch { oauth = false; } }
    const err = el("p", { class: "err", text: message });
    const input = el("input", { type: "password", id: "token", placeholder: "Access token", autocomplete: "off", required: true });
    const form = el("form", { onsubmit: async (e) => { e.preventDefault(); err.textContent = ""; await signIn(input.value.trim(), err); } },
      el("label", { class: "sr", for: "token", text: "Access token" }), input,
      el("button", { class: "btn block", type: "submit" }, "Log in"));
    app.replaceChildren(el("main", { class: "login" }, el("div", { class: "login-card" },
      logo("h1"),
      el("p", { text: "Your studio. Post new pieces, update stock and see orders." }),
      oauth ? el("button", { class: "btn gh block", type: "button", onclick: () => oauthLogin(api, err) }, icon("gh"), "Continue with GitHub") : null,
      oauth ? el("div", { class: "or", text: "or" }) : null,
      oauth ? el("details", {}, el("summary", { text: "Use an access token" }), form) : form,
      err,
      el("p", { class: "help" }, el("a", { href: "../", text: "← Back to the shop" })))));
  }
  function oauthLogin(api, err) {
    const origin = new URL(api).origin;
    const w = window.open(`${api}/auth?provider=github&scope=public_repo`, "sa-login", "width=520,height=680");
    if (!w) { err.textContent = "Allow pop-ups for this page, then try again."; return; }
    const onMsg = async (e) => {
      if (e.origin !== origin || typeof e.data !== "string") return;
      if (e.data === "authorizing:github") { e.source.postMessage("authorizing:github", e.origin); return; }
      const m = e.data.match(/^authorization:github:(success|error):(.*)$/s);
      if (!m) return;
      window.removeEventListener("message", onMsg);
      const payload = JSON.parse(m[2] || "{}");
      if (m[1] === "success") await signIn(payload.token, err); else err.textContent = payload.message || "Login failed.";
    };
    window.addEventListener("message", onMsg);
  }
  async function signIn(token, err) {
    S.token = token;
    try {
      const [user, repo] = await Promise.all([gh("/user"), gh(`/repos/${REPO}`)]);
      if (!repo.permissions || !repo.permissions.push) throw new Error("This GitHub account can't edit the SruthiArts repo.");
      S.user = user;
      try { localStorage.setItem(TOKEN_KEY, token); } catch {}
      await start();
    } catch (e) { S.token = ""; S.user = null; if (err) err.textContent = e.message; }
  }
  function signOut(message) {
    try { localStorage.removeItem(TOKEN_KEY); } catch {}
    S.token = ""; S.user = null;
    renderLogin(message || "");
  }

  // ---------- shell ----------
  async function start() {
    app.replaceChildren(skeleton());
    await loadAll();
    render();
    loadOrders().then(() => { renderNavBadges(); if (["orders", "unpaid", "auctions"].includes(S.tab)) renderView(); });
    loadAuctions().then(() => { if (S.tab === "auctions") renderView(); });
    loadStats().then(renderInsights);
    // Sruthi's own visits to the shop from this device aren't counted in the insights.
    try { localStorage.setItem("sruthiarts.notrack", "1"); } catch { /* private mode */ }
  }
  function skeleton() {
    return el("div", {}, el("div", { class: "topbar" }, logo()),
      el("div", { class: "shell" }, el("div", { class: "profile" }, el("div", { class: "avatar" }, el("div", { class: "skeleton" })), el("div", {}, el("div", { class: "skeleton", style: "height:18px;width:60%;border-radius:6px" }))),
        el("div", { class: "grid", style: "margin-top:16px" }, Array.from({ length: 9 }, () => el("div", { class: "tile skeleton" })))));
  }
  const TABS = [
    { id: "posts", label: "Posts", icon: "grid" },
    { id: "orders", label: "Orders", icon: "bag" },
    { id: "unpaid", label: "Not paid yet", icon: "clock" },
    { id: "auctions", label: "Auctions", icon: "gavel" },
    { id: "page", label: "Page", icon: "text" },
    { id: "settings", label: "Settings", icon: "gear" },
  ];
  function setTab(id) {
    if (S.tab === id) return;
    if (S.dirty && !confirmLeave()) return;
    S.tab = id; S.dirty = false;
    render(true);
    window.scrollTo({ top: Math.min(window.scrollY, document.querySelector(".tabs").offsetTop - 56), behavior: "smooth" });
  }
  function confirmLeave() { toast("Save or discard your changes first.", "err"); return false; }

  function render(keepScroll) {
    const y = window.scrollY;
    const avail = S.items.filter((i) => stockOf(i) > 0 && !needsPrice(i)).length;
    const sold = S.items.filter((i) => stockOf(i) === 0).length;
    const avatarSrc = (S.pages && S.pages.about && S.pages.about.photo) || (S.items[0] && S.items[0].image);
    const tabIndex = TABS.findIndex((t) => t.id === S.tab);
    app.replaceChildren(
      el("header", { class: "topbar" },
        logo(),
        el("span", { id: "publish-slot" }),
        el("span", {},
          el("a", { class: "icon-btn", href: "../", target: "_blank", rel: "noopener", title: "View shop", "aria-label": "View shop" }, icon("eye")),
          el("button", { class: "icon-btn", title: "New post", "aria-label": "New post", onclick: () => openComposer() }, icon("plus")))),
      el("div", { class: "shell" },
        el("section", { class: "profile" },
          el("div", { class: "avatar" }, avatarSrc ? el("img", { src: imgUrl(avatarSrc), alt: "" }) : el("div", { text: (S.settings.name || "S")[0] })),
          el("div", { class: "who" },
            el("h1", { text: "Sruthi Arts" }),
            el("p", { text: [S.settings.name, S.settings.instagram ? `@${S.settings.instagram.replace(/^@/, "")}` : ""].filter(Boolean).join(" · ") || "Your shop" }),
            el("div", { class: "stats" },
              el("div", {}, el("b", { text: String(S.items.length) }), el("span", { text: "posts" })),
              el("div", {}, el("b", { text: String(avail) }), el("span", { text: "available" })),
              el("div", {}, el("b", { text: String(sold) }), el("span", { text: "sold" })))),
          el("div", { class: "profile-actions" },
            el("button", { class: "btn", onclick: () => openComposer() }, "New post"),
            el("button", { class: "btn light", onclick: () => setTab("page") }, "Edit page"),
            el("a", { class: "btn light", href: "../", target: "_blank", rel: "noopener" }, "View shop"))),
        el("div", { id: "insights" }, insightsCard()),
        el("nav", { class: "tabs", role: "tablist", style: `--tabs:${TABS.length}` },
          TABS.map((t) => el("button", { role: "tab", id: `tab-${t.id}`, "aria-selected": String(t.id === S.tab), onclick: () => setTab(t.id) }, icon(t.icon), el("span", { text: t.label }))),
          el("span", { class: "bar", style: `transform:translateX(${tabIndex * 100}%)` })),
        el("div", { id: "view" })),
      el("nav", { class: "bottomnav", "aria-label": "Studio" },
        el("button", { "aria-label": "Posts", "aria-current": S.tab === "posts" ? "page" : null, onclick: () => setTab("posts") }, icon("grid")),
        el("button", { "aria-label": "Orders", "aria-current": S.tab === "orders" ? "page" : null, onclick: () => setTab("orders"), id: "nav-orders" }, icon("bag")),
        el("button", { "aria-label": "Not paid yet", "aria-current": S.tab === "unpaid" ? "page" : null, onclick: () => setTab("unpaid"), id: "nav-unpaid" }, icon("clock")),
        el("button", { class: "plus", "aria-label": "New post", onclick: () => openComposer() }, icon("plus")),
        el("button", { "aria-label": "Auctions", "aria-current": S.tab === "auctions" ? "page" : null, onclick: () => setTab("auctions") }, icon("gavel")),
        el("button", { "aria-label": "Settings", "aria-current": S.tab === "settings" ? "page" : null, onclick: () => setTab("settings") }, icon("gear"))));
    renderView();
    renderPublish();
    renderNavBadges();
    if (keepScroll) window.scrollTo(0, y);
  }
  // Badges: paid orders still to ship on Orders, unpaid ones on Not paid yet.
  function renderNavBadges() {
    const toShip = (S.orders || []).filter((o) => !o.status || o.status === "new" || o.status === "packed").length;
    const unpaid = (S.orders || []).filter((o) => o.status === "awaiting").length;
    for (const [id, n] of [["nav-orders", toShip], ["tab-orders", toShip], ["nav-unpaid", unpaid], ["tab-unpaid", unpaid]]) {
      const btn = document.getElementById(id);
      if (!btn) continue;
      btn.querySelector(".dot")?.remove();
      if (n) btn.append(el("span", { class: "dot", text: String(n) }));
    }
  }
  function renderView() {
    const view = document.getElementById("view");
    if (!view) return;
    const v = S.tab === "posts" ? postsView() : S.tab === "orders" ? ordersView() : S.tab === "unpaid" ? unpaidView() : S.tab === "auctions" ? auctionsView() : S.tab === "page" ? pageView() : settingsView();
    view.replaceChildren(el("div", { class: "view" }, v));
  }

  // ---------- Posts ----------
  function postsView() {
    const waiting = S.items.filter(needsPrice).length;
    if (S.filter === "to-price" && !waiting) S.filter = "all";
    const list = S.items.filter((i) => S.filter === "all" || (S.filter === "to-price" && needsPrice(i)) || (S.filter === "sold" ? stockOf(i) === 0 : i.category === S.filter));
    const chips = el("div", { class: "chips" },
      [{ id: "all", label: "All" }, ...(waiting ? [{ id: "to-price", label: `To price (${waiting})` }] : []), ...cats(), { id: "sold", label: "Sold" }].map((c) =>
        el("button", { class: "chip", "aria-pressed": String(S.filter === c.id), onclick: () => { S.filter = c.id; renderView(); } }, c.label)));
    if (!S.items.length) return el("div", {}, emptyState("Share your first piece", "Tap + to post a photo. It appears in the shop about a minute later.", "New post", () => openComposer()));
    if (!list.length) return el("div", {}, chips, el("p", { class: "empty", text: "Nothing here yet." }));
    return el("div", {}, chips, el("div", { class: "grid" }, list.map((it, i) => tile(it, i))));
  }
  function tile(it, i) {
    const left = stockOf(it);
    const im = el("img", { src: it._blob || imgUrl(it.image), alt: "", loading: i < 9 ? "eager" : "lazy", onload: (e) => e.target.classList.add("ok"), onerror: (e) => e.target.classList.add("broken") });
    return el("button", { class: `tile${left === 0 ? " is-sold" : ""}${it._new ? " new" : ""}`, style: `--i:${Math.min(i, 15)}`, "aria-label": `${it.title}, ${left ? `${left} available` : "sold"}`, onclick: () => openPost(it) },
      im,
      photosOfItem(it).length > 1 ? el("span", { class: "multi", html: ICON.multi }) : null,
      left === 0 ? el("span", { class: "badge sold", text: "Sold" }) : isAuctionItem(it) ? el("span", { class: "badge", text: "Auction" }) : left > 1 ? el("span", { class: "badge", text: `×${left}` }) : null,
      el("span", { class: "price-tag", text: needsPrice(it) ? "Add price" : money(it.price) }));
  }
  function emptyState(title, text, action, fn) {
    return el("div", { class: "empty" }, el("div", { class: "ring" }, icon("photo")), el("h2", { text: title }), el("p", { text: text }), action ? el("button", { class: "btn", onclick: fn }, action) : null);
  }

  // ---------- Sheets ----------
  function sheet(content, { full = false, onClose } = {}) {
    const wrap = el("div", { class: "sheet-wrap", role: "dialog", "aria-modal": "true" });
    const box = el("div", { class: `sheet${full ? " full" : ""}` }, el("div", { class: "grabber", "aria-hidden": "true" }), content);
    wrap.append(box);
    const close = () => {
      if (wrap.classList.contains("closing")) return;
      wrap.classList.add("closing");
      document.removeEventListener("keydown", onKey);
      setTimeout(() => { wrap.remove(); document.documentElement.style.overflow = ""; onClose && onClose(); }, 220);
    };
    const onKey = (e) => { if (e.key === "Escape") close(); };
    wrap.addEventListener("click", (e) => { if (e.target === wrap) close(); });
    document.addEventListener("keydown", onKey);
    // Drag the sheet down to dismiss (phones)
    let sy = 0, dy = 0, dragging = false;
    box.addEventListener("touchstart", (e) => { sy = e.touches[0].clientY; dragging = box.scrollTop <= 0; dy = 0; }, { passive: true });
    box.addEventListener("touchmove", (e) => { if (!dragging) return; dy = Math.max(0, e.touches[0].clientY - sy); if (dy > 6) { box.style.transform = `translateY(${dy}px)`; box.style.transition = "none"; } }, { passive: true });
    box.addEventListener("touchend", () => { box.style.transition = "transform .25s"; if (dy > 120) close(); else box.style.transform = ""; dragging = false; });
    document.body.append(wrap);
    document.documentElement.style.overflow = "hidden";
    return { close, box };
  }
  const head = (title, left, right) => el("div", { class: "sheet-head" }, left || el("span"), el("h2", { text: title }), right || el("span"));

  // Swipeable photos with dots, like an Instagram carousel.
  function postMedia(it) {
    const urls = it._urls || photosOfItem(it).map(imgUrl);
    const car = el("div", { class: "car" }, urls.map((u, i) => el("img", { src: u, alt: urls.length > 1 ? `${it.alt || it.title} (${i + 1} of ${urls.length})` : it.alt || it.title })));
    if (urls.length < 2) return el("div", { class: "post-media" }, car);
    const count = el("span", { class: "car-count", text: `1/${urls.length}` });
    const dots = el("div", { class: "car-dots" }, urls.map((_, i) => el("i", { class: i ? "" : "on" })));
    car.addEventListener("scroll", () => {
      const k = Math.round(car.scrollLeft / car.clientWidth);
      [...dots.children].forEach((d, i) => d.classList.toggle("on", i === k));
      count.textContent = `${k + 1}/${urls.length}`;
    }, { passive: true });
    return el("div", { class: "post-media" }, car, count, dots);
  }

  function openPost(it) {
    let qty = stockOf(it);
    const shared = sharersOf(it).length > 1;
    const out = el("output", { text: String(qty) });
    const saveStock = el("button", { class: "btn", hidden: true, onclick: () => update({ quantity: qty, status: qty > 0 ? "available" : "sold" }, qty > 0 ? `Stock updated: ${qty} available` : "Marked as sold") }, "Save stock");
    const bump = (d) => { qty = Math.max(0, Math.min(999, qty + d)); out.textContent = String(qty); out.classList.remove("bump"); void out.offsetWidth; out.classList.add("bump"); saveStock.hidden = qty === stockOf(it); };
    const confirmBox = el("div", { class: "confirm", hidden: true },
      el("p", { text: `Delete “${it.title}”? It disappears from the shop. This can't be undone here.` }),
      el("div", { class: "two" }, el("button", { class: "btn light", onclick: () => (confirmBox.hidden = true) }, "Keep it"), el("button", { class: "btn danger", onclick: () => remove() }, "Delete")));
    const s = sheet(el("div", {},
      head(it.title, el("button", { class: "txt plain", onclick: () => s.close() }, "Close"), el("button", { class: "txt", onclick: () => { s.close(); setTimeout(() => openComposer(it), 230); } }, "Edit")),
      postMedia(it),
      el("div", { class: "post-meta" },
        el("h3", { text: needsPrice(it) ? it.title : `${it.title} · ${money(it.price)}` }),
        needsPrice(it) ? el("p", { class: "meta", text: "Not in the shop yet. Tap Edit, add the price, size and packed weight, then save to publish it." }) : null,
        it.description ? el("p", { class: "cap", text: it.description }) : null,
        el("p", { class: "meta", text: [catLabel(it.category), specOf(it)].filter(Boolean).join(" · ") })),
      el("div", { class: "stock-card" },
        el("div", {}, el("b", { text: shared ? "Available in any colour" : "Available" }), el("small", { text: shared ? `One count for all ${sharersOf(it).length} colours. Goes down by itself after each sale.` : "Goes down by itself after each sale" })),
        el("div", { class: "stepper" }, el("button", { "aria-label": "One fewer", onclick: () => bump(-1) }, "−"), out, el("button", { "aria-label": "One more", onclick: () => bump(1) }, "+"))),
      el("div", { class: "post-actions" },
        saveStock,
        el("div", { class: "two" },
          stockOf(it) > 0 ? el("button", { class: "btn light", onclick: () => update({ quantity: 0, status: "sold" }, "Marked as sold") }, shared ? "Mark all colours sold" : "Mark as sold")
            : el("button", { class: "btn light", onclick: () => update({ quantity: 1, status: "available" }, "Back in the shop") }, "Relist (1 available)"),
          el("a", { class: "btn light", href: `../#${it.id}`, target: "_blank", rel: "noopener" }, "View on site")),
        el("button", { class: "btn ghost", onclick: () => { confirmBox.hidden = false; confirmBox.scrollIntoView({ block: "nearest", behavior: "smooth" }); } }, "Delete post"),
        confirmBox)));

    async function update(patch, msg) {
      try {
        const h = holderOf(it); // a shared count is kept on one post
        const { sha, data } = await getJson(h._path); // fresh copy: a sale may have changed stock
        const next = { ...data, ...patch };
        const r = await putJson(h._path, next, `Admin: update ${h.id}`, sha);
        Object.assign(h, next, { _sha: r.content.sha });
        toast(msg); s.close(); render(true);
      } catch (e) { toast(e.message, "err"); }
    }
    async function remove() {
      if (sharersOf(it).length > 1 && holderOf(it) === it) return toast("This post keeps the stock count for the other colours. Delete those first.", "err");
      try {
        await deleteFile(it._path, it._sha, `Admin: remove ${it.id}`);
        S.items = S.items.filter((x) => x !== it);
        toast("Post deleted"); s.close(); render(true);
      } catch (e) { toast(e.message, "err"); }
    }
  }

  // ---------- Photo processing: fix rotation, shrink to web size, convert to WebP (JPEG on older Safari) ----------
  // Only real photo formats, and nothing huge. SVG is refused: it can carry scripts. Every photo is redrawn onto a
  // canvas and saved as a fresh WebP/JPEG, so nothing hidden in the original file (scripts, location data) is uploaded.
  const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif", "image/gif", "image/avif"];
  const PHOTO_EXT = /\.(jpe?g|png|webp|heic|heif|gif|avif)$/i;
  const MAX_PHOTO_MB = 25;
  async function processImage(file) {
    if (!file || !(PHOTO_TYPES.includes(file.type) || (!file.type && PHOTO_EXT.test(file.name || "")))) throw new Error("Choose a photo (JPG, PNG, HEIC or WebP).");
    if (file.size > MAX_PHOTO_MB * 1024 * 1024) throw new Error(`That photo is over ${MAX_PHOTO_MB} MB. Please choose a smaller one.`);
    let bmp;
    try { bmp = await createImageBitmap(file, { imageOrientation: "from-image" }); }
    catch { bmp = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error("This photo format isn't supported by your browser. Try a JPG.")); i.src = URL.createObjectURL(file); }); }
    const scale = Math.min(1, 1600 / bmp.width, 2000 / bmp.height);
    const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale);
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    c.getContext("2d").drawImage(bmp, 0, 0, w, h);
    let blob = await new Promise((r) => c.toBlob(r, "image/webp", 0.85));
    if (!blob || blob.type !== "image/webp") blob = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.85));
    return { blob, url: URL.createObjectURL(blob), ext: blob.type === "image/webp" ? "webp" : "jpg" };
  }

  // ---------- Crop (About photo) ----------
  // Opens the photo in a square frame with a round guide (the About photo shows as a circle on the shop).
  // Drag to move, pinch / scroll / slider to zoom. Resolves with the cropped square photo, or null if cancelled.
  async function cropPhoto(file, { title = "Adjust photo", size = 900 } = {}) {
    if (!file || !(PHOTO_TYPES.includes(file.type) || (!file.type && PHOTO_EXT.test(file.name || "")))) throw new Error("Choose a photo (JPG, PNG, HEIC or WebP).");
    if (file.size > MAX_PHOTO_MB * 1024 * 1024) throw new Error(`That photo is over ${MAX_PHOTO_MB} MB. Please choose a smaller one.`);
    let bmp;
    try { bmp = await createImageBitmap(file, { imageOrientation: "from-image" }); }
    catch { bmp = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error("This photo format isn't supported by your browser. Try a JPG.")); i.src = URL.createObjectURL(file); }); }
    const iw = bmp.width, ih = bmp.height;
    return new Promise((resolve) => {
      let result = null;
      const canvas = el("canvas", { class: "crop-canvas" });
      const ctx = canvas.getContext("2d");
      const stage = el("div", { class: "crop-stage" }, canvas, el("div", { class: "crop-ring", "aria-hidden": "true" }));
      let S0 = 1, z = 1, cx = iw / 2, cy = ih / 2, px = 300; // cover scale, zoom, centre of the view in photo pixels, frame size
      const scale = () => S0 * z;
      const clamp = () => {
        const half = px / 2 / scale();
        cx = Math.min(Math.max(cx, half), iw - half); cy = Math.min(Math.max(cy, half), ih - half);
      };
      const draw = () => {
        const dpr = window.devicePixelRatio || 1;
        px = stage.clientWidth || 300;
        if (canvas.width !== Math.round(px * dpr)) { canvas.width = canvas.height = Math.round(px * dpr); }
        S0 = px / Math.min(iw, ih);
        clamp();
        const k = scale() * dpr;
        ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.imageSmoothingQuality = "high";
        ctx.setTransform(k, 0, 0, k, canvas.width / 2 - cx * k, canvas.height / 2 - cy * k);
        ctx.drawImage(bmp, 0, 0);
      };
      const zoomInput = el("input", { type: "range", min: 1, max: 4, step: 0.01, value: 1, "aria-label": "Zoom", oninput: (e) => { z = Number(e.target.value); draw(); } });
      const setZoom = (nz) => { z = Math.min(4, Math.max(1, nz)); zoomInput.value = z; draw(); };
      // Drag with one finger / the mouse; pinch with two fingers.
      const pts = new Map(); let pinch = null;
      stage.addEventListener("pointerdown", (e) => { stage.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), z }; } });
      stage.addEventListener("pointermove", (e) => {
        const p = pts.get(e.pointerId); if (!p) return;
        const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
        if (pts.size >= 2 && pinch) { const [a, b] = [...pts.values()]; setZoom(pinch.z * Math.hypot(a.x - b.x, a.y - b.y) / pinch.d); return; }
        cx -= dx / scale(); cy -= dy / scale(); draw();
      });
      const up = (e) => { pts.delete(e.pointerId); if (pts.size < 2) pinch = null; };
      stage.addEventListener("pointerup", up); stage.addEventListener("pointercancel", up);
      stage.addEventListener("wheel", (e) => { e.preventDefault(); setZoom(z * (e.deltaY < 0 ? 1.08 : 1 / 1.08)); }, { passive: false });
      // Keep the sheet's swipe-down-to-close from firing while moving the photo.
      ["touchstart", "touchmove", "touchend"].forEach((t) => stage.addEventListener(t, (e) => e.stopPropagation(), { passive: true }));
      const done = el("button", { class: "txt", onclick: async () => {
        done.disabled = true;
        const out = document.createElement("canvas"); out.width = out.height = size;
        const o = out.getContext("2d"); o.imageSmoothingQuality = "high";
        const side = px / scale();
        o.drawImage(bmp, cx - side / 2, cy - side / 2, side, side, 0, 0, size, size);
        let blob = await new Promise((r) => out.toBlob(r, "image/webp", 0.88));
        if (!blob || blob.type !== "image/webp") blob = await new Promise((r) => out.toBlob(r, "image/jpeg", 0.88));
        result = { blob, url: URL.createObjectURL(blob), ext: blob.type === "image/webp" ? "webp" : "jpg" };
        sh.close();
      } }, "Done");
      const sh = sheet(el("div", {},
        head(title, el("button", { class: "txt", style: "color:var(--ink);justify-self:start", onclick: () => sh.close() }, "Cancel"), done),
        el("div", { class: "crop-body" }, stage,
          el("label", { class: "crop-zoom" }, el("span", { text: "−" }), zoomInput, el("span", { text: "+" })),
          el("p", { class: "muted", text: "Drag to move the photo. Pinch or use the slider to zoom. Everything inside the circle shows on the site." }))),
        { onClose: () => { removeEventListener("resize", draw); resolve(result); } });
      requestAnimationFrame(draw);
      addEventListener("resize", draw);
    });
  }

  // ---------- Framed picture ----------
  // Drag the four dots onto the painting's corners; everything outside them is cut away and the painting is squared up,
  // so the shop can show it inside a frame. Resolves with the picture, or null if cancelled.
  async function cornerPicker(ph) {
    const bmp = await createImageBitmap(ph.blob || (await (await fetch(imgUrl(ph.path))).blob()), { imageOrientation: "from-image" });
    const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height)), W = Math.round(bmp.width * scale), H = Math.round(bmp.height * scale);
    const src = document.createElement("canvas"); src.width = W; src.height = H;
    const sx = src.getContext("2d", { willReadFrequently: true }); sx.drawImage(bmp, 0, 0, W, H);
    const pts = [[.12, .12], [.88, .12], [.88, .88], [.12, .88]]; // share of the photo: top left, top right, bottom right, bottom left
    return new Promise((resolve) => {
      let result = null;
      const NS = "http://www.w3.org/2000/svg";
      const svg = document.createElementNS(NS, "svg"); svg.setAttribute("viewBox", "0 0 100 100"); svg.setAttribute("preserveAspectRatio", "none");
      const poly = document.createElementNS(NS, "polygon"); svg.append(poly);
      const dots = pts.map((_, i) => el("button", { type: "button", class: "corner-dot", "aria-label": ["Top left", "Top right", "Bottom right", "Bottom left"][i] + " corner" }));
      const stage = el("div", { class: "corner-stage", style: `aspect-ratio:${W}/${H}` }, src, svg, dots);
      const place = () => { dots.forEach((b, i) => { b.style.left = `${pts[i][0] * 100}%`; b.style.top = `${pts[i][1] * 100}%`; }); poly.setAttribute("points", pts.map((p) => `${p[0] * 100},${p[1] * 100}`).join(" ")); };
      dots.forEach((b, i) => {
        const move = (x, y) => { pts[i] = [Math.min(1, Math.max(0, x)), Math.min(1, Math.max(0, y))]; place(); };
        b.addEventListener("pointerdown", (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); });
        b.addEventListener("pointermove", (e) => { if (!b.hasPointerCapture(e.pointerId)) return; const r = stage.getBoundingClientRect(); move((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height); });
        b.addEventListener("keydown", (e) => { const k = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (k) { e.preventDefault(); move(pts[i][0] + k[0] * .003, pts[i][1] + k[1] * .003); } });
      });
      // Keep a finger on a dot from also dragging the sheet closed.
      ["touchstart", "touchmove"].forEach((t) => stage.addEventListener(t, (e) => e.stopPropagation(), { passive: true }));
      const done = el("button", { class: "txt", onclick: async () => {
        const q = pts.map(([x, y]) => [x * (W - 1), y * (H - 1)]);
        const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
        if (q.some((_, i) => cross(q[i], q[(i + 1) % 4], q[(i + 2) % 4]) < 400)) return toast("Put each dot on its own corner of the painting.", "err");
        done.disabled = true;
        const out = squareUp(sx.getImageData(0, 0, W, H), q);
        let blob = await new Promise((r) => out.toBlob(r, "image/webp", .86));
        if (!blob || blob.type !== "image/webp") blob = await new Promise((r) => out.toBlob(r, "image/jpeg", .88));
        result = { blob, url: URL.createObjectURL(blob), ext: blob.type === "image/webp" ? "webp" : "jpg" };
        sh.close();
      } }, "Done");
      const sh = sheet(el("div", {}, head("Mark the corners", el("button", { class: "txt plain", onclick: () => sh.close() }, "Cancel"), done),
        el("div", { class: "crop-body" }, el("p", { class: "muted", text: "Drag each dot onto a corner of the painting. Everything outside is cut away and the painting is straightened to fit the frame." }), stage)),
        { onClose: () => resolve(result) });
      place();
    });
  }
  // The four-cornered area q of a picture, stretched into a straight rectangle.
  function squareUp(img, q) {
    const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    const w = Math.max(2, Math.round((dist(q[0], q[1]) + dist(q[3], q[2])) / 2)), h = Math.max(2, Math.round((dist(q[0], q[3]) + dist(q[1], q[2])) / 2));
    const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q;
    const dx1 = x1 - x2, dx2 = x3 - x2, sx = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, sy = y0 - y1 + y2 - y3, det = dx1 * dy2 - dx2 * dy1;
    const g = (sx * dy2 - dx2 * sy) / det, k = (dx1 * sy - sx * dy1) / det;
    const a = x1 - x0 + g * x1, b = x3 - x0 + k * x3, c = y1 - y0 + g * y1, e = y3 - y0 + k * y3;
    const out = document.createElement("canvas"); out.width = w; out.height = h;
    const ctx = out.getContext("2d"), o = ctx.createImageData(w, h), S0 = img.data, W = img.width, H = img.height;
    for (let y = 0, t = 0; y < h; y++) for (let x = 0; x < w; x++, t += 4) {
      const u = x / (w - 1), v = y / (h - 1), z = g * u + k * v + 1;
      const px = Math.min(W - 1.001, Math.max(0, (a * u + b * v + x0) / z)), py = Math.min(H - 1.001, Math.max(0, (c * u + e * v + y0) / z));
      const ix = px | 0, iy = py | 0, fx = px - ix, fy = py - iy, i = (iy * W + ix) * 4;
      for (let n = 0; n < 3; n++) o.data[t + n] = (S0[i + n] * (1 - fx) + S0[i + 4 + n] * fx) * (1 - fy) + (S0[i + W * 4 + n] * (1 - fx) + S0[i + W * 4 + 4 + n] * fx) * fy;
      o.data[t + 3] = 255;
    }
    ctx.putImageData(o, 0, 0);
    return out;
  }

  // ---------- Composer (new post / edit post) ----------
  function openComposer(existing) {
    const editing = Boolean(existing);
    const d = editing
      ? { ...existing }
      : { title: "", description: "", category: S.filter && cats().some((c) => c.id === S.filter) ? S.filter : cats().some((c) => c.id === "originals") ? "originals" : cats()[0].id, price: "", quantity: 1, medium: "", width: "", height: "", alt: "" };
    // Photos: existing ones have a path; new ones have a blob until they're uploaded.
    let photos = editing ? photosOfItem(existing).map((path, i) => ({ path, url: (existing._urls && existing._urls[i]) || imgUrl(path) })) : [];
    let sel = 0, formShown = false;
    const shareBtn = el("button", { class: "txt", disabled: !editing, onclick: () => share() }, editing ? "Save" : "Share");
    const body = el("div");
    const media = el("div", { class: "media-edit" });
    const s = sheet(el("div", {}, head(editing ? "Edit post" : "New post", el("button", { class: "txt plain", onclick: () => s.close() }, "Cancel"), shareBtn), body), { full: true });
    const fileInput = el("input", { type: "file", accept: "image/jpeg,image/png,image/webp,image/heic,image/heif,image/gif,image/avif", multiple: true, hidden: true, onchange: (e) => { pick([...e.target.files]); e.target.value = ""; } });

    async function pick(files) {
      files = files.filter(Boolean);
      if (!files.length) return;
      const room = MAX_PHOTOS - photos.length;
      if (room <= 0) return toast(`A post can have up to ${MAX_PHOTOS} photos.`, "err");
      if (files.length > room) toast(`Added the first ${room}. A post can have up to ${MAX_PHOTOS} photos.`);
      const before = photos.length;
      if (formShown) media.classList.add("busy");
      if (files.length > 1) toast(`Preparing ${Math.min(files.length, room)} photos…`);
      for (const f of files.slice(0, room)) {
        try { photos.push(await processImage(f)); } catch (e) { toast(e.message, "err"); }
      }
      media.classList.remove("busy");
      if (photos.length === before) return;
      sel = before; // show the first new photo
      if (formShown) renderMedia(); else showForm();
    }
    function showPicker() {
      const zone = el("label", { class: "picker" }, icon("photo"), el("h3", { text: "Drag photos here" }), el("p", { text: `Up to ${MAX_PHOTOS} photos. The first one is the cover.` }), el("span", { class: "btn" }, "Select from your device"), fileInput);
      ["dragenter", "dragover"].forEach((t) => zone.addEventListener(t, (e) => { e.preventDefault(); zone.classList.add("drag"); }));
      ["dragleave", "drop"].forEach((t) => zone.addEventListener(t, (e) => { e.preventDefault(); zone.classList.remove("drag"); }));
      zone.addEventListener("drop", (e) => pick([...e.dataTransfer.files]));
      body.replaceChildren(zone);
    }
    function renderMedia() {
      const cur = photos[sel];
      const many = photos.length > 1;
      media.replaceChildren(...[
        el("div", { class: "preview" },
          cur ? el("img", { src: cur.url, alt: "" }) : null,
          many ? el("span", { class: "count", text: `${sel + 1}/${photos.length}` }) : null,
          sel === 0 && many ? el("span", { class: "cover-flag", text: "Cover" }) : null,
          photos.length < MAX_PHOTOS ? el("button", { class: "swap", type: "button", onclick: () => fileInput.click() }, "+ Add photos") : null,
          fileInput),
        el("div", { class: "thumbs" },
          photos.map((ph, i) => el("div", { class: `thumb${i === sel ? " on" : ""}`, style: `--i:${i}` },
            el("button", { type: "button", class: "pick", "aria-label": `Show photo ${i + 1}${i === 0 ? " (cover)" : ""}`, onclick: () => { sel = i; renderMedia(); } }, el("img", { src: ph.url, alt: "" })),
            i === 0 ? el("span", { class: "cover", text: "Cover" }) : null,
            el("button", { type: "button", class: "x", "aria-label": `Remove photo ${i + 1}`, onclick: () => removeAt(i) }, "×"))),
          photos.length < MAX_PHOTOS ? el("button", { type: "button", class: "thumb add", "aria-label": "Add photos", onclick: () => fileInput.click() }, "+") : null),
        many ? el("div", { class: "thumb-actions" },
          el("button", { type: "button", class: "btn light small", disabled: sel === 0, onclick: () => move(-1) }, "← Move"),
          el("button", { type: "button", class: "btn light small", disabled: sel === 0, onclick: () => makeCover() }, "Make cover"),
          el("button", { type: "button", class: "btn light small", disabled: sel === photos.length - 1, onclick: () => move(1) }, "Move →")) : null,
        el("p", { class: "media-hint", text: many ? "The cover shows in the shop grid. Buyers swipe to see the rest." : `Tap + to add more angles or close-ups (up to ${MAX_PHOTOS}).` })].filter(Boolean));
    }
    function removeAt(i) {
      if (photos.length === 1) return toast("A post needs at least one photo. Add another first, then remove this one.", "err");
      photos.splice(i, 1);
      sel = Math.min(i === sel ? i : sel > i ? sel - 1 : sel, photos.length - 1);
      renderMedia();
    }
    function move(d) { const j = sel + d; if (j < 0 || j >= photos.length) return; [photos[sel], photos[j]] = [photos[j], photos[sel]]; sel = j; renderMedia(); }
    function makeCover() { photos.unshift(photos.splice(sel, 1)[0]); sel = 0; renderMedia(); toast("Cover updated"); }
    function showForm() {
      formShown = true;
      shareBtn.disabled = false;
      const qOut = el("output", { text: String(d.quantity ?? 1) });
      const qBump = (n) => { d.quantity = Math.max(0, Math.min(999, Number(d.quantity || 0) + n)); qOut.textContent = String(d.quantity); qOut.classList.remove("bump"); void qOut.offsetWidth; qOut.classList.add("bump"); };
      const sharedNow = editing && sharersOf(existing).length > 1;
      const bind = (key, attrs = {}) => el(attrs.tag || "input", { ...attrs, tag: null, value: d[key] ?? "", oninput: (e) => { d[key] = e.target.value; } });
      // Auction: sold to the highest bidder by a set time instead of at a fixed price. The end time is typed in local
      // time and saved in UTC.
      const localInput = (iso) => { const t = Date.parse(iso); if (!Number.isFinite(t)) return ""; const x = new Date(t); return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}T${pad(x.getHours())}:${pad(x.getMinutes())}`; };
      // The reserve isn't in the listing (that file is public): the checkout server keeps it.
      const known = editing && (S.auctions || []).find((x) => x.id === existing.id);
      const oldReserve = known ? known.reserveAmount || "" : (d.auction && d.auction.reserve) || "";
      d._auction = d._auction || (d.auction ? { on: true, start: d.auction.start, increment: d.auction.increment, endsAt: localInput(d.auction.endsAt), reserve: oldReserve, reserveUnknown: !known && oldReserve === "" } : { on: false, start: "", increment: 5, endsAt: localInput(new Date(Date.now() + 7 * 864e5).toISOString()), reserve: "" });
      const au = d._auction;
      const aBind = (key, attrs) => el("input", { ...attrs, value: au[key] ?? "", oninput: (e) => { au[key] = e.target.value; if (key === "reserve") au.reserveUnknown = false; } });
      const auFields = el("div", { class: "auction-fields", hidden: !au.on },
        el("div", { class: "row2" },
          el("label", { class: "field" }, el("span", { text: `Starting bid (${S.settings.currency || "CAD"})` }), aBind("start", { type: "number", inputmode: "decimal", min: 1, step: "any", placeholder: "100", id: "au-start" })),
          el("label", { class: "field" }, el("span", { text: "Bid step" }), aBind("increment", { type: "number", inputmode: "decimal", min: 1, step: "any", placeholder: "5", id: "au-inc" }), el("small", { text: "Each bid must beat the last by at least this." }))),
        el("div", { class: "row2" },
          el("label", { class: "field" }, el("span", { text: "Ends at" }), aBind("endsAt", { type: "datetime-local", id: "au-ends" }), el("small", { text: "Your local time. A bid in the last 2 minutes adds 2 minutes." })),
          el("label", { class: "field" }, el("span", { text: "Reserve (optional)" }), aBind("reserve", { type: "number", inputmode: "decimal", min: 0, step: "any", placeholder: au.reserveUnknown ? "Not loaded" : "No reserve", id: "au-reserve" }), el("small", { text: au.reserveUnknown ? "Couldn't load the current reserve. Leave empty to keep it, or type a new one (0 for none)." : "Lowest price you'll accept. Kept private." }))));
      const priceRow = el("div", { class: "row2", hidden: au.on });
      const auToggle = el("label", { class: "switch" }, el("input", { type: "checkbox", id: "au-on", checked: au.on, onchange: (e) => { au.on = e.target.checked; auFields.hidden = !au.on; priceRow.hidden = au.on; } }), el("span", { text: "Auction: sell to the highest bidder" }));
      // Delivery cost for this item, per country. Empty = the shop's default (Settings → Delivery).
      d._ship = d._ship || { CA: d.shipping && d.shipping.CA != null ? d.shipping.CA : "", US: d.shipping && d.shipping.US != null ? d.shipping.US : "", IN: d.shipping && d.shipping.IN != null ? d.shipping.IN : "" };
      const defShip = (S.settings && S.settings.shipping) || {};
      const shipFields = el("div", { class: "field" },
        el("span", { text: `Delivery cost for this item (${S.settings.currency || "CAD"})` }),
        el("div", { class: "fees" },
          [["CA", "Canada", defShip.CA ?? 15], ["US", "USA", defShip.US ?? 25], ["IN", "India", defShip.intl ?? 40]].map(([k, label, def]) =>
            el("label", { class: "field" }, el("span", { text: label }),
              el("input", { type: "number", inputmode: "decimal", min: 0, step: "any", placeholder: String(def), value: d._ship[k], id: `ship-${k}`, oninput: (e) => { d._ship[k] = e.target.value; } })))),
        el("small", { text: "Leave a box empty to use the shop's default (shown greyed out). Use 0 for free delivery. When a buyer orders several items, they pay the highest delivery cost among them." }));
      // The piece's own size, near the top because buyers see it. Saved as width and height in cm, typed in inches.
      const sizeNote = el("small");
      const showSize = () => { const t = specOf({ width: d.width, height: d.height }); sizeNote.textContent = t ? `Customers see: ${t}` : "Customers see no size yet. For stickers or keychains you can fill just one."; };
      const sizeFields = el("div", { class: "field", id: "piece-size", oninput: showSize },
        el("span", { text: "Size of the piece (customers see this)" }),
        el("div", { class: "row2" },
          el("label", { class: "field" }, el("span", { text: "Width, side to side (in)" }), inchBox(d, "width", { placeholder: "8", id: "piece-width" })),
          el("label", { class: "field" }, el("span", { text: "Length, top to bottom (in)" }), inchBox(d, "height", { placeholder: "10", id: "piece-length" }))),
        sizeNote);
      showSize();
      // Packed weight and box size: used to get live Chit Chats delivery prices at checkout. Without them, the
      // delivery costs above are charged.
      const HS_PAINTING = "9701.91.00.00"; // filled in for new paintings; hand-painted clocks, prints and games have their own codes
      const pc = (d._parcel = d._parcel || { weight: (d.parcel && d.parcel.weight) || "", l: (d.parcel && d.parcel.l) || "", w: (d.parcel && d.parcel.w) || "", hs: d.hsCode || (!editing && d.category === "originals" ? HS_PAINTING : "") });
      const pIn = (k, ph, extra = {}) => el("input", { type: "number", inputmode: "decimal", min: 0, step: "any", placeholder: ph, value: pc[k], id: `parcel-${k}`, oninput: (e) => { pc[k] = e.target.value; }, ...extra });
      const parcelFields = el("div", { class: "field" },
        el("span", { text: `Parcel for shipping, not shown to customers${editing && !needsPrice(existing) ? "" : " (required)"}` }),
        el("div", { class: "fees" },
          el("label", { class: "field" }, el("span", { text: "Parcel weight (g)" }), pIn("weight", "e.g. 1200")),
          el("label", { class: "field" }, el("span", { text: "Parcel length (in)" }), inchBox(pc, "l", { placeholder: "14", id: "parcel-l" })),
          el("label", { class: "field" }, el("span", { text: "Parcel width (in)" }), inchBox(pc, "w", { placeholder: "14", id: "parcel-w" }))),
        el("small", { text: `${d.parcel && d.parcel.kind === "envelope" ? "This one ships in a padded envelope: enter the envelope's size and its packed weight." : "Pack the piece as you'd ship it, then weigh and measure the box."} Buyers see today's Chit Chats price for these numbers, taken as ${inches(d.parcel && Number(d.parcel.h) > 0 ? d.parcel.h : 5.08)} inches thick; without them, the delivery costs above are used.` }));
      // US customs (HTS) code for Chit Chats. Empty: the checkout server uses the category's usual code.
      const hsField = el("label", { class: "field" }, el("span", { text: "HS code (for US shipping)" }),
        el("input", { type: "text", inputmode: "decimal", autocomplete: "off", placeholder: "e.g. 9701.91.00.00", value: pc.hs, id: "parcel-hs", maxlength: 14, oninput: (e) => { pc.hs = e.target.value; } }),
        el("small", { text: "The 10-digit US customs code for this piece, with or without dots. Customers don't see it. If empty, the usual code for its category is used." }));
      // "See it framed": off unless switched on. The buyer sees the painting in a frame first, with a note that the
      // frame isn't for sale.
      const fr = (d._frame = d._frame || { on: d.framed === true, path: d.frameImage || "", url: d.frameImage ? imgUrl(d.frameImage) : "", blob: null, ext: "" });
      const frBox = el("div", { class: "frame-box" });
      const markCorners = async () => {
        try { const r = await cornerPicker(photos[sel]); if (r) Object.assign(fr, r, { path: "" }); }
        catch { toast("Couldn't open this photo. Try again, or add the photo again.", "err"); }
        drawFrameBox();
      };
      const drawFrameBox = () => {
        frBox.hidden = !fr.on;
        frBox.replaceChildren(...[fr.url ? el("div", { class: "frame-sample" }, el("img", { src: fr.url, alt: "The painting as it appears in the frame" })) : null,
          el("div", {}, el("button", { type: "button", class: "btn light", onclick: markCorners }, fr.url ? "Mark the corners again" : "Mark the painting's corners"),
            el("small", { class: "muted", text: "Uses the photo selected above. The shop says the frame is for display only and not for sale." }))].filter(Boolean));
      };
      const frToggle = el("label", { class: "switch" }, el("input", { type: "checkbox", id: "framed-on", checked: fr.on, onchange: (e) => { fr.on = e.target.checked; drawFrameBox(); if (fr.on && !fr.url && photos.length) markCorners(); } }), el("span", { text: "Show in a frame (display only, frame not for sale)" }));
      drawFrameBox();
      // Colour options: posts sharing a design name show as one post in the shop, with a swatch for each colour.
      const groups = [...new Set(S.items.map((x) => String(x.group || "").trim()).filter(Boolean))];
      const swatchIn = el("input", { type: "color", id: "var-swatch", value: /^#[0-9a-f]{6}$/i.test(String(d.swatch || "")) ? d.swatch : "#e8d9b0", oninput: (e) => { d.swatch = e.target.value; } });
      const colourFields = el("div", { class: "field" },
        el("span", { text: "Colour options (optional)" }),
        el("div", { class: "row2" },
          el("label", { class: "field" }, el("span", { text: "Design name" }), bind("group", { type: "text", list: "groups", id: "var-group", maxlength: 80, placeholder: "e.g. Timeless Traditions" }),
            el("datalist", { id: "groups" }, groups.map((g) => el("option", { value: g })))),
          el("label", { class: "field" }, el("span", { text: "This colour" }), bind("variant", { type: "text", id: "var-name", maxlength: 40, placeholder: "e.g. Mint" }))),
        el("label", { class: "field swatch-field" }, el("span", { text: "Swatch" }), swatchIn),
        el("small", { text: "Same design in other colours? Give each colour its own post with the same design name. The shop shows them as one post where buyers tap a colour, and each colour keeps its own photos and price. A new colour of a painted-to-order design joins its shared stock." }));
      const catChips = el("div", { class: "cat-chips" }, cats().map((c) => el("button", { type: "button", class: "chip", "aria-pressed": String(d.category === c.id), onclick: (e) => { d.category = c.id; if (!editing && (!pc.hs || pc.hs === HS_PAINTING)) { pc.hs = c.id === "originals" ? HS_PAINTING : ""; const hsIn = document.getElementById("parcel-hs"); if (hsIn) hsIn.value = pc.hs; } [...catChips.children].forEach((b) => b.setAttribute("aria-pressed", "false")); e.currentTarget.setAttribute("aria-pressed", "true"); } }, c.label)));
      renderMedia();
      body.replaceChildren(
        media,
        el("div", { class: "sheet-body" },
          el("label", { class: "field" }, el("span", { text: "Title" }), bind("title", { type: "text", placeholder: "e.g. Rose Lantern", maxlength: 80 })),
          el("label", { class: "field" }, el("span", { text: "Caption" }), bind("description", { tag: "textarea", placeholder: "Write a caption… what inspired it, colours, story" })),
          sizeFields,
          el("div", { class: "field" }, el("span", { text: "Category" }), catChips),
          colourFields,
          el("label", { class: "field" }, el("span", { text: "Buyer's choices (optional)" }),
            el("textarea", { id: "options", rows: 3, placeholder: "Numbers: Roman, Standard\nNumber colour: Gold, Black", value: d._options ?? (Array.isArray(d.options) ? d.options.map((o) => `${o.name}: ${(o.choices || []).join(", ")}`).join("\n") : ""), oninput: (e) => { d._options = e.target.value; } }),
            el("small", { text: "For pieces made to order. One per line: the choice's name, a colon, then the options separated by commas. Buyers pick one of each; it doesn't change the price." })),
          el("label", { class: "switch" }, el("input", { type: "checkbox", id: "bestseller", checked: d.bestseller === true, onchange: (e) => { d.bestseller = e.target.checked; } }), el("span", { text: "Bestseller: show first in the shop with a ★ Bestseller tag" })),
          frToggle, frBox,
          auToggle, auFields,
          (priceRow.append(
            el("label", { class: "field" }, el("span", { text: `Price (${S.settings.currency || "CAD"})` }), bind("price", { type: "number", inputmode: "decimal", min: 0, step: "1", placeholder: "249" })),
            sharedNow ? el("div", { class: "field" }, el("span", { text: "Quantity" }), el("small", { text: `${stockOf(existing)} left, shared by all colours. Change it on the post itself, under “Available in any colour”.` })) : el("div", { class: "field" }, el("span", { text: "Quantity" }), el("div", { class: "stepper" }, el("button", { type: "button", "aria-label": "One fewer", onclick: () => qBump(-1) }, "−"), qOut, el("button", { type: "button", "aria-label": "One more", onclick: () => qBump(1) }, "+")))), priceRow),
          shipFields,
          hsField,
          parcelFields,
          el("label", { class: "field" }, el("span", { text: "Medium (optional)" }), bind("medium", { type: "text", list: "mediums", placeholder: "e.g. Acrylic on canvas, Vinyl" }),
            el("datalist", { id: "mediums" }, MEDIUMS.map((m) => el("option", { value: m })))),
          el("label", { class: "field" }, el("span", { text: "Photo description" }), bind("alt", { type: "text", placeholder: "What the photo shows (read aloud to blind visitors)" }), el("small", { text: "Optional. If empty, the title is used." })),
          el("div", { class: "progress", hidden: true, id: "progress" }, el("i")),
          el("button", { class: "btn block", type: "button", onclick: () => share() }, editing ? "Save changes" : "Share to shop")));
    }
    async function share() {
      const title = String(d.title || "").trim();
      const au = d._auction || { on: false };
      let auction, reserveToSave = null;
      if (au.on) {
        const start = Number(au.start), increment = Number(au.increment), endsAt = new Date(au.endsAt), reserve = String(au.reserve ?? "").trim() === "" ? 0 : Number(au.reserve);
        if (!(start > 0)) return toast("Add a starting bid.", "err");
        if (!(increment > 0)) return toast("Add a bid step (e.g. 5).", "err");
        if (!Number.isFinite(endsAt.getTime())) return toast("Choose when the auction ends.", "err");
        if (endsAt.getTime() <= Date.now() && !(editing && existing.auction && existing.auction.endsAt === endsAt.toISOString())) return toast("The end time has to be in the future.", "err");
        if (!(reserve >= 0)) return toast("Reserve must be a number, or empty.", "err");
        auction = { start, increment, endsAt: endsAt.toISOString() };
        if (!au.reserveUnknown) reserveToSave = reserve;
        if (!checkoutApi()) return toast("Auctions need the checkout server. Connect it in Settings → Checkout first.", "err");
        d.price = start; d.quantity = editing ? d.quantity : 1;
      }
      // Painted-to-order colours share one count: a post added to such a design joins it.
      const groupName = String(d.group || "").trim().slice(0, 80).toLowerCase();
      const mates = groupName ? S.items.filter((x) => x !== existing && String(x.group || "").trim().toLowerCase() === groupName) : [];
      const mate = mates.find((x) => x.stockWith);
      const keeps = editing && S.items.some((x) => x.stockWith === existing.id); // this post holds the count
      const stockWith = !keeps && mate ? mate.stockWith : "";
      if (auction && (keeps || stockWith)) return toast("Colours that share their stock can't be auctioned. Use a separate post.", "err");
      if (keeps && !mate) return toast("This post keeps the stock count for the other colours, so its design name has to stay the same.", "err");
      const price = Number(d.price);
      if (!title) return toast("Add a title first.", "err");
      if (!(price > 0)) return toast("Add a price.", "err");
      if (!photos.length) return toast("Add at least one photo.", "err");
      const fr = d._frame || { on: false };
      if (fr.on && !fr.url) return toast("Mark the painting's corners for the frame, or switch the frame off.", "err");
      // Optional size and medium: kept only when filled in (numbers above 0, in cm; the boxes convert from inches).
      const size = (v) => { const n = Math.round(Number(v) * 100) / 100; return String(v ?? "").trim() !== "" && n > 0 ? n : undefined; };
      const width = size(d.width), height = size(d.height), medium = String(d.medium || "").trim() || undefined;
      if (String(d.width ?? "").trim() !== "" && width === undefined) return toast("Width must be a number above 0, or empty.", "err");
      if (String(d.height ?? "").trim() !== "" && height === undefined) return toast("Length must be a number above 0, or empty.", "err");
      // Delivery costs: kept only for the countries filled in.
      const ship = {};
      for (const [k, label] of [["CA", "Canada"], ["US", "USA"], ["IN", "India"]]) {
        const raw = String((d._ship && d._ship[k]) ?? "").trim();
        if (raw === "") continue;
        const n = Number(raw);
        if (!Number.isFinite(n) || n < 0) return toast(`${label} delivery cost must be 0 or more, or empty.`, "err");
        ship[k] = Math.round(n * 100) / 100;
      }
      // Packed weight and size: all three, or none.
      const pv = {};
      const pcr = d._parcel || {};
      const pFilled = ["weight", "l", "w"].filter((k) => String(pcr[k] ?? "").trim() !== "");
      if ((!editing || needsPrice(existing)) && pFilled.length < 3) {
        const miss = ["weight", "l", "w"].find((k) => !pFilled.includes(k));
        const box = document.getElementById(`parcel-${miss}`);
        if (box) { box.scrollIntoView({ block: "center" }); box.focus(); }
        return toast("Add the packed weight, length and width, so buyers get the right delivery price.", "err");
      }
      if (pFilled.length && pFilled.length < 3) return toast("For live delivery prices, fill in the weight, length and width (or leave all three empty).", "err");
      for (const k of pFilled) {
        const n = Number(pcr[k]);
        if (!Number.isFinite(n) || n <= 0) return toast("Packed weight and sizes must be numbers above 0.", "err");
        pv[k] = Math.round(n * 100) / 100;
      }
      const hsCode = String(pcr.hs || "").trim().replace(/[^\d.]/g, "").slice(0, 14);
      if (String(pcr.hs || "").trim() && hsCode.replace(/\D/g, "").length !== 10) {
        const box = document.getElementById("parcel-hs");
        if (box) { box.scrollIntoView({ block: "center" }); box.focus(); }
        return toast("The HS code needs 10 digits, like 9701.91.00.00 (or leave it empty).", "err");
      }
      const prog = document.getElementById("progress"); const bar = prog && prog.firstChild;
      const setP = (p) => { if (prog) { prog.hidden = false; bar.style.width = `${p}%`; } };
      shareBtn.disabled = true;
      try {
        let id = editing ? existing.id : slugify(title) || `item-${Date.now().toString(36)}`;
        if (!editing) { let n = 2; const base = id; while (S.items.some((x) => x.id === id)) id = `${base}-${n++}`; }
        setP(8);
        const fresh = photos.filter((ph) => ph.blob);
        let done = 0;
        for (const ph of fresh) {
          const file = `${id}-${Date.now().toString(36)}${done}.${ph.ext}`;
          await putFile(`site/images/paintings/${file}`, await blobToB64(ph.blob), `Admin: upload photo ${done + 1} of ${fresh.length} for ${id}`);
          ph.path = `images/paintings/${file}`; ph.blob = null; // uploaded: a retry won't upload it again
          setP(8 + Math.round((60 * ++done) / fresh.length));
        }
        if (fr.on && fr.blob) {
          const file = `${id}-framed-${Date.now().toString(36)}.${fr.ext}`;
          await putFile(`site/images/paintings/${file}`, await blobToB64(fr.blob), `Admin: framed picture for ${id}`);
          fr.path = `images/paintings/${file}`; fr.blob = null;
        }
        const images = photos.map((ph) => ph.path);
        setP(70);
        let qty = Math.max(0, Math.round(Number(d.quantity ?? 1)));
        if (keeps) qty = countOf((await getJson(existing._path)).data); // a sale may have changed it since
        const item = {
          ...(editing ? stripPrivate(existing) : {}),
          title, category: d.category, image: images[0], images, alt: String(d.alt || "").trim() || title,
          description: String(d.description || "").trim() || title, medium, width, height, price,
          quantity: qty, status: qty > 0 ? "available" : "sold", date: editing ? existing.date || nowLocal() : nowLocal(),
        };
        if (stockWith) { item.stockWith = stockWith; item.status = "available"; delete item.quantity; } else delete item.stockWith;
        if (auction) item.auction = auction; else delete item.auction; // switched off on edit: back to a fixed price
        if (Object.keys(ship).length) item.shipping = ship; else delete item.shipping;
        if (Object.keys(pv).length) item.parcel = { ...pv, ...(editing && existing.parcel && Number(existing.parcel.h) > 0 ? { h: existing.parcel.h } : {}), ...(editing && existing.parcel && existing.parcel.kind === "envelope" ? { kind: "envelope" } : {}) }; else delete item.parcel; // keep a depth or padded envelope set earlier
        if (hsCode) item.hsCode = hsCode; else delete item.hsCode;
        if (fr.on) { item.framed = true; item.frameImage = fr.path; } else { delete item.framed; delete item.frameImage; }
        if (d.bestseller === true) item.bestseller = true; else delete item.bestseller;
        if (d._options !== undefined) {
          const opts = String(d._options).split("\n").map((l) => l.trim()).filter(Boolean).map((l) => {
            const i = l.indexOf(":");
            return { name: (i > 0 ? l.slice(0, i) : "").trim().slice(0, 40), choices: [...new Set((i > 0 ? l.slice(i + 1) : "").split(",").map((c) => c.trim().slice(0, 60)).filter(Boolean))] };
          }).filter((o) => o.name && o.choices.length);
          if (opts.length) item.options = opts.slice(0, 6); else delete item.options;
        }
        const group = String(d.group || "").trim().slice(0, 80), variant = String(d.variant || "").trim().slice(0, 40);
        if (group) { item.group = group; item.variant = variant || title; item.swatch = /^#[0-9a-f]{6}$/i.test(String(d.swatch || "")) ? d.swatch : "#e8d9b0"; }
        else { delete item.group; delete item.variant; delete item.swatch; }
        for (const k of ["medium", "width", "height"]) if (item[k] === undefined) delete item[k]; // cleared on edit: remove it
        const path = `content/items/${id}.json`;
        // Before the listing goes live, so nobody can win below the reserve.
        if (auction && reserveToSave !== null) await adminPost(`/api/admin/auctions/${id}/reserve`, { reserve: reserveToSave });
        const r = await putJson(path, item, `Admin: ${editing ? "update" : "add"} ${id}`, editing ? (await getJson(path)).sha : undefined);
        setP(100);
        const saved = { ...item, id, _sha: r.content.sha, _path: path, _new: !editing };
        saved._urls = photos.map((ph) => ph.url);
        saved._blob = saved._urls[0];
        S.items = editing ? S.items.map((x) => (x === existing ? saved : x)) : [saved, ...S.items];
        body.replaceChildren(el("div", { class: "done-burst" }, el("span", { html: ICON.heart }), el("h3", { text: editing ? "Saved!" : "Shared!" }), el("p", { text: "It will appear in the shop in about a minute." })));
        setTimeout(() => { s.close(); S.tab = "posts"; if (S.filter !== "to-price") S.filter = "all"; render(); setTimeout(() => { saved._new = false; }, 1000); }, 1500);
      } catch (e) { shareBtn.disabled = false; toast(e.message, "err"); setP(0); }
    }
    if (editing) showForm(); else { showPicker(); setTimeout(() => fileInput.click(), 350); }
  }
  const stripPrivate = (o) => Object.fromEntries(Object.entries(o).filter(([k]) => !k.startsWith("_") && k !== "id"));
  const isAuctionItem = (it) => Boolean(it.auction && typeof it.auction === "object");

  // ---------- Orders ----------
  // ---------- Orders ----------
  // Older orders (single item, address from PayPal) are shown with the same layout as cart orders.
  function normOrder(o) {
    if (o._n) return o;
    const items = Array.isArray(o.items) && o.items.length ? o.items : o.itemId ? [{ id: o.itemId, title: o.title || o.itemId, qty: o.quantity || 1, price: 0 }] : [];
    const d = o.delivery || { method: "ship", name: (o.shipTo && o.shipTo.name) || (o.buyer && o.buyer.name) || "", email: (o.buyer && o.buyer.email) || "", phone: "", address: null, legacy: (o.shipTo && o.shipTo.address) || "" };
    return Object.assign(o, { _n: true, items, delivery: d, number: o.number || `#${String(o.orderId || "").slice(-6)}`, status: o.status || "new" });
  }
  const ORDER_STATUS = { awaiting: "Not paid yet", new: "Paid", packed: "Packed", shipped: "Shipped", cancelled: "Cancelled" };
  const isOpen = (o) => o.status === "new" || o.status === "packed";
  const isAwaiting = (o) => o.status === "awaiting";
  const addrLines = (o) => {
    const d = o.delivery;
    if (d.method === "pickup") return ["Pickup"];
    if (!d.address) return [d.name, d.legacy].filter(Boolean);
    const a = d.address;
    let country = a.country;
    try { country = new Intl.DisplayNames(["en"], { type: "region" }).of(a.country) || a.country; } catch {}
    return [d.name, a.line1, a.line2, [a.city, a.region, a.postal].filter(Boolean).join(" "), country].filter(Boolean);
  };
  const orderMoney = (n, cur) => { try { return new Intl.NumberFormat("en-CA", { style: "currency", currency: cur || S.settings.currency || "CAD" }).format(Number(n) || 0); } catch { return `$${n}`; } };
  async function copyText(text, msg) { try { await navigator.clipboard.writeText(text); toast(msg); } catch { toast("Couldn't copy. Select the text instead.", "err"); } }

  const isPaid = (o) => o.status === "new" || o.status === "packed" || o.status === "shipped";
  const deadlineOf = (o) => (o.payBy ? Date.parse(o.payBy) : Date.parse(o.createdAt) + 48 * 3600e3);
  const inTime = (ms) => { const h = Math.round((ms - Date.now()) / 3600e3); return ms <= Date.now() ? "any moment now" : h < 1 ? "in under an hour" : h <= 48 ? `in ${h} h` : `in ${Math.round(h / 24)} days`; };
  const refreshBtn = () => el("button", { type: "button", class: "btn light small", "aria-label": "Refresh orders", onclick: async (e) => { e.currentTarget.disabled = true; await loadOrders(); renderNavBadges(); renderView(); toast("Orders refreshed"); } }, "↻");

  // Orders: paid orders (and cancelled ones). Unpaid orders have their own tab, "Not paid yet".
  function ordersView() {
    if (!checkoutApi()) return emptyState("Orders appear here", "Once PayPal checkout is connected (Settings → Checkout), every sale shows up here with the customer's delivery address, and Sruthi gets a WhatsApp alert.", "Open settings", () => setTab("settings"));
    if (S.orders === null) return el("div", { class: "orders" }, Array.from({ length: 3 }, () => el("div", { class: "order skeleton", style: "height:110px" })));
    const every = S.orders.map(normOrder);
    const unpaidN = every.filter(isAwaiting).length;
    const all = every.filter((o) => !isAwaiting(o));
    const wrap = el("div", { class: "orders" });
    if (S.ordersError) wrap.append(el("p", { class: "warn", text: S.ordersError }));
    if (unpaidN) wrap.append(el("button", { type: "button", class: "await-banner", onclick: () => setTab("unpaid") }, `${unpaidN} order${unpaidN > 1 ? "s" : ""} not paid yet →`));
    if (!all.length) { wrap.append(emptyState("No paid orders yet", "When someone pays, the order appears here with their delivery address and who paid on PayPal.")); return wrap; }

    S.ofilter = ["paid", "todo", "shipped", "cancelled"].includes(S.ofilter) ? S.ofilter : "paid"; S.ogroup = S.ogroup || "orders"; S.oproduct = S.oproduct || ""; S.oq = S.oq || "";
    const live = all.filter(isPaid);
    const cur = (live[0] || all[0]).currency;
    wrap.append(el("div", { class: "ostats" },
      [["Paid orders", live.length], ["To ship", live.filter(isOpen).length], ["Items sold", live.reduce((t, o) => t + o.items.reduce((u, l) => u + Number(l.qty || 0), 0), 0)], ["Sales", orderMoney(live.reduce((t, o) => t + Number(o.amount || 0), 0), cur)]]
        .map(([k, v], i) => el("div", { class: "ostat", style: `--i:${i}` }, el("b", { text: String(v) }), el("span", { text: k })))));

    const products = new Map();
    all.forEach((o) => o.items.forEach((l) => { const p = products.get(l.id) || { id: l.id, title: l.title, qty: 0 }; p.qty += Number(l.qty || 0); products.set(l.id, p); }));
    const counts = { paid: live.length, todo: all.filter(isOpen).length, shipped: all.filter((o) => o.status === "shipped").length, cancelled: all.filter((o) => o.status === "cancelled").length };
    const chips = el("div", { class: "chips" }, [["paid", "Paid"], ["todo", "To ship"], ["shipped", "Shipped"], ...(counts.cancelled ? [["cancelled", "Cancelled"]] : [])].map(([id, label]) =>
      el("button", { class: "chip", "aria-pressed": String(S.ofilter === id), onclick: () => { S.ofilter = id; renderView(); } }, `${label} `, el("small", { text: String(counts[id]) }))));
    const productSel = el("select", { class: "osel", "aria-label": "Filter by product", onchange: (e) => { S.oproduct = e.target.value; renderView(); } },
      el("option", { value: "", text: "All products" }),
      [...products.values()].sort((a, b) => a.title.localeCompare(b.title)).map((p) => el("option", { value: p.id, selected: S.oproduct === p.id ? true : null, text: `${p.title} (${p.qty} sold)` })));
    const search = el("input", { class: "osearch", type: "search", placeholder: "Search name, city, order, payer…", value: S.oq, oninput: (e) => { S.oq = e.target.value; clearTimeout(S.oqT); S.oqT = setTimeout(() => { renderView(); const s = document.querySelector(".osearch"); if (s) { s.focus(); s.setSelectionRange(s.value.length, s.value.length); } }, 250); } });
    const groupBtns = el("div", { class: "seg", role: "group", "aria-label": "Group orders" },
      [["orders", "By order"], ["products", "By product"]].map(([id, label]) => el("button", { type: "button", "aria-pressed": String(S.ogroup === id), onclick: () => { S.ogroup = id; renderView(); } }, label)));
    const q = S.oq.trim().toLowerCase();
    const shown = all.filter((o) =>
      (S.ofilter === "paid" ? isPaid(o) : S.ofilter === "todo" ? isOpen(o) : o.status === S.ofilter) &&
      (!S.oproduct || o.items.some((l) => l.id === S.oproduct)) &&
      (!q || [o.number, o.delivery.name, o.delivery.email, o.delivery.phone, ...addrLines(o), ...o.items.map((l) => l.title), ...(o.payer ? [o.payer.name, o.payer.email, o.payer.captureId] : [])].join(" ").toLowerCase().includes(q)));
    wrap.append(el("div", { class: "otools" }, chips,
      el("div", { class: "orow" }, productSel, search),
      el("div", { class: "orow" }, groupBtns, el("span", { class: "grow" }),
        el("button", { type: "button", class: "btn light small", onclick: () => downloadCsv(shown) }, "Download CSV"), refreshBtn())));
    if (!shown.length) { wrap.append(el("p", { class: "empty-note", text: S.ofilter === "todo" ? "Nothing waiting to ship. 🎉" : "No orders match." })); return wrap; }
    if (S.ogroup === "products") wrap.append(byProduct(shown)); else shown.forEach((o, i) => wrap.append(orderCard(o, i)));
    return wrap;
  }

  // Not paid yet: PayPal.me orders and auction wins waiting for payment. They lapse after 48 hours by themselves.
  function unpaidView() {
    if (!checkoutApi()) return emptyState("Unpaid orders appear here", "Once the checkout server is connected (Settings → Checkout), orders waiting for payment show up here.", "Open settings", () => setTab("settings"));
    if (S.orders === null) return el("div", { class: "orders" }, Array.from({ length: 2 }, () => el("div", { class: "order skeleton", style: "height:110px" })));
    const list = S.orders.map(normOrder).filter(isAwaiting).sort((a, b) => deadlineOf(a) - deadlineOf(b));
    const wrap = el("div", { class: "orders" });
    if (S.ordersError) wrap.append(el("p", { class: "warn", text: S.ordersError }));
    wrap.append(el("div", { class: "orow" },
      el("p", { class: "muted", style: "margin:0;flex:1", text: "Not paid yet. Check PayPal (or the bank, for e-Transfers), then mark each one paid. Anything unpaid after 48 hours is cancelled automatically: shop pieces go back on sale, and auction pieces can be offered to the next bidder." }),
      refreshBtn()));
    if (!list.length) { wrap.append(emptyState("Nothing waiting for payment", "Every order is paid. 🎉")); return wrap; }
    list.forEach((o, i) => wrap.append(orderCard(o, i)));
    return wrap;
  }

  // Payer (PayPal): who paid, separate from where it goes. Filled in by PayPal Checkout, or typed in from PayPal
  // when a PayPal.me payment is marked paid.
  function payerFields(o, submitLabel, onSubmit) {
    const p = o.payer || {};
    if (o.payment === "etransfer") {
      const f = { name: el("input", { type: "text", placeholder: "Sender's name", value: p.name || o.delivery.name || "" }), captureId: el("input", { type: "text", placeholder: "e.g. CA1MRx4Tq9Pz", value: p.captureId || "" }) };
      return el("form", { class: "payer-form", onsubmit: (e) => { e.preventDefault(); onSubmit({ name: f.name.value.trim(), email: "", captureId: f.captureId.value.trim() }); } },
        el("label", { class: "field" }, el("span", { text: "Sender name (e-Transfer)" }), f.name),
        el("label", { class: "field" }, el("span", { text: "e-Transfer reference number (optional)" }), f.captureId, el("small", { text: "In the bank's deposit notice or transaction details." })),
        el("button", { class: "btn", type: "submit" }, submitLabel));
    }
    const f = { name: el("input", { type: "text", placeholder: "Name on PayPal", value: p.name || o.delivery.name || "" }), email: el("input", { type: "email", placeholder: "PayPal email", value: p.email || "" }), captureId: el("input", { type: "text", placeholder: "Transaction ID, e.g. 8AB12345CD678901E", value: p.captureId || "" }) };
    return el("form", { class: "payer-form", onsubmit: (e) => { e.preventDefault(); onSubmit({ name: f.name.value.trim(), email: f.email.value.trim(), captureId: f.captureId.value.trim() }); } },
      el("label", { class: "field" }, el("span", { text: "Payer name (PayPal)" }), f.name),
      el("label", { class: "field" }, el("span", { text: "PayPal email" }), f.email),
      el("label", { class: "field" }, el("span", { text: "PayPal transaction ID" }), f.captureId, el("small", { text: "In PayPal → Activity → the payment → Transaction ID." })),
      el("button", { class: "btn", type: "submit" }, submitLabel));
  }
  function payerBlock(o) {
    const p = o.payer || {};
    const has = p.name || p.email || p.captureId;
    const et = o.payment === "etransfer";
    const sq = o.payment === "square" || Boolean(o.square);
    const head = et ? "Payer (e-Transfer)" : sq ? "Payer (Square)" : "Payer (PayPal)";
    const box = el("section", { class: "payer" }, el("h4", { text: head }));
    const show = () => box.replaceChildren(...[el("h4", { text: head }),
      has ? el("dl", {},
        el("div", {}, el("dt", { text: "Name" }), el("dd", { text: p.name || "—" })),
        et ? null : el("div", {}, el("dt", { text: sq ? "Email" : "PayPal email" }), el("dd", {}, p.email ? el("a", { href: `mailto:${p.email}` }, p.email) : "—")),
        p.card ? el("div", {}, el("dt", { text: "Card" }), el("dd", { text: p.card })) : null,
        el("div", {}, el("dt", { text: et ? "Reference" : sq ? "Square payment ID" : "Transaction ID" }), el("dd", {}, p.captureId ? el("code", { text: p.captureId }) : "—", p.captureId ? el("button", { type: "button", class: "link", onclick: () => copyText(p.captureId, "Transaction ID copied") }, "Copy") : null)))
        : el("p", { class: "muted", text: "Not recorded." }),
      o.payment !== "paypal" && !sq ? el("button", { type: "button", class: "link", onclick: () => box.replaceChildren(el("h4", { text: head }), payerFields(o, "Save payer", (payer) => setOrder(o, { payer }, "Payer saved"))) }, has ? "Edit" : et ? "Add sender" : "Add from PayPal") : null].filter(Boolean));
    show();
    return box;
  }

  function orderCard(o, i) {
    const d = o.delivery;
    const lines = addrLines(o);
    const tracking = el("input", { type: "text", class: "otrack", placeholder: "Tracking number (optional)", value: o.tracking || "",
      onchange: (e) => setOrder(o, { tracking: e.target.value.trim() }, "Tracking saved") });
    const stepsEl = el("div", { class: "ostatus", role: "group", "aria-label": "Order status" },
      ["new", "packed", "shipped"].map((st) => el("button", { type: "button", "aria-pressed": String(o.status === st), onclick: () => o.status !== st && setOrder(o, { status: st }, st === "shipped" ? (d.method === "pickup" ? "Marked as picked up" : "Marked as shipped 📦") : `Marked as ${ORDER_STATUS[st].toLowerCase()}`) },
        st === "shipped" && d.method === "pickup" ? "Picked up" : ORDER_STATUS[st])));
    const date = new Date(o.createdAt);
    return el("article", { class: `order v2 st-${o.status}`, style: `--i:${Math.min(i, 12)}` },
      el("header", { class: "ohead" },
        el("div", {}, el("h3", { text: o.number }), el("p", { class: "muted", text: isNaN(date) ? "" : date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) })),
        el("span", { class: `pill st-${o.status}`, text: o.status === "shipped" && d.method === "pickup" ? "Picked up" : ORDER_STATUS[o.status] || o.status })),
      el("ul", { class: "oitems" }, o.items.map((l) => {
        const it = S.items.find((x) => x.id === l.id);
        return el("li", {}, el("img", { src: it ? imgUrl(it.image) : l.image ? imgUrl(l.image) : "", alt: "" }), el("span", { text: l.title }), el("b", { text: `× ${l.qty}` }));
      })),
      el("div", { class: "ogrid" },
        el("section", {},
          el("h4", { text: d.method === "pickup" ? "Pickup" : "Ship to" }),
          el("address", {}, lines.map((t) => el("span", { text: t }))),
          d.method !== "pickup" && lines.length && (d.address || o.payment !== "auction") ? el("button", { type: "button", class: "link", onclick: () => copyText(lines.join("\n"), "Address copied") }, "Copy address") : null),
        el("section", {},
          el("h4", { text: "Customer" }),
          el("p", { text: d.name || (o.buyer && o.buyer.name) || "—" }),
          d.email ? el("a", { href: `mailto:${d.email}?subject=${encodeURIComponent(`Your Sruthi Arts order ${o.number}`)}` }, d.email) : null,
          d.phone ? el("a", { href: `tel:${d.phone.replace(/[^\d+]/g, "")}` }, d.phone) : null)),
      d.note ? el("p", { class: "onote" }, el("b", { text: "Note: " }), d.note) : null,
      isPaid(o) ? payerBlock(o) : null,
      el("dl", { class: "omoney" },
        o.subtotal !== undefined ? el("div", {}, el("dt", { text: "Items" }), el("dd", { text: orderMoney(o.subtotal, o.currency) })) : null,
        o.shipping ? el("div", {}, el("dt", { text: o.delivery && o.delivery.service ? `Delivery: ${o.delivery.service}` : "Delivery" }), el("dd", { text: orderMoney(o.shipping, o.currency) })) : null,
        Number(o.tax) > 0 ? el("div", {}, el("dt", { text: o.taxLabel || "GST/HST" }), el("dd", { text: orderMoney(o.tax, o.currency) })) : null,
        el("div", { class: "paid" }, el("dt", { text: isAwaiting(o) ? "To pay" : o.status === "cancelled" && o.payment === "paypalme" ? "Total" : "Paid" }), el("dd", { text: orderMoney(o.amount, o.currency) }))),
      o.test ? el("p", { class: "warn", text: "TEST ORDER (Square sandbox): no real money was paid. Don't ship it — cancel it to put the piece back on sale." }) : null,
      o.adminNote && !o.test ? el("p", { class: "warn", text: o.adminNote }) : null,
      (o.stock || []).some((s) => s.left === null) || o.stockError ? el("p", { class: "warn", text: "Stock wasn't updated automatically for this order. Adjust it on the post." }) : null,
      isAwaiting(o) ? (() => {
        const box = el("div", { class: "await-box" });
        const cardWin = o.payment === "auction" && Boolean(o.square || (!o.payUrl && S.settings.square && S.settings.square.enabled)); // payUrl: sent to PayPal before Square took over, so it is still marked paid by hand
        const intro = cardWin
          ? el("p", {}, `Won at auction by ${o.buyer && o.buyer.name}${o.rank > 1 ? ` (offered as bidder #${o.rank})` : ""}. They were emailed a link to pay `, el("b", { text: orderMoney(o.amount, o.currency) }), `${o.shipping ? "" : " plus delivery"} by card on Square. This confirms by itself once they pay. Nothing to do.`)
          : o.payment === "auction"
          ? el("p", {}, `Won at auction by ${o.buyer && o.buyer.name}${o.rank > 1 ? ` (offered as bidder #${o.rank})` : ""}. They were emailed a link to pay `, el("b", { text: orderMoney(o.amount, o.currency) }), " plus delivery. Check PayPal for ", el("b", { text: o.number }), ".")
          : o.payment === "square"
            ? el("p", {}, "Customer is paying ", el("b", { text: orderMoney(o.amount, o.currency) }), " by card on Square. This confirms by itself once they pay; if they don't finish within about 45 minutes, it's cancelled and the pieces go back on sale. Nothing to do.")
          : o.payment === "etransfer"
            ? el("p", {}, "Customer was asked to send an Interac e-Transfer of ", el("b", { text: orderMoney(o.amount, o.currency) }), ` to ${o.payTo || "your e-Transfer email"}. When it arrives in the bank (look for `, el("b", { text: o.number }), " in the message, or their name), mark it paid. The pieces are reserved until then.")
            : el("p", {}, "Customer was sent to your PayPal.me to pay ", el("b", { text: orderMoney(o.amount, o.currency) }), ". When it shows in PayPal (look for ", el("b", { text: o.number }), " or their name), mark it paid. The pieces are reserved until then.");
        const due = el("p", { class: "due" }, `Cancelled automatically ${inTime(deadlineOf(o))} if not paid (${new Date(deadlineOf(o)).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}).`);
        const actions = o.payment === "square" || cardWin ? null : el("div", { class: "two" },
          el("button", { type: "button", class: "btn", onclick: () => box.replaceChildren(intro, payerFields(o, "Mark paid", (payer) => setOrder(o, { status: "new", payer }, "Marked as paid 💰"))) }, "Mark paid…"),
          o.payment === "etransfer" ? null : el("a", { class: "btn light", href: "https://www.paypal.com/myaccount/activities/", target: "_blank", rel: "noopener" }, "Open PayPal"));
        box.append(...[intro, due, actions].filter(Boolean));
        return box;
      })() : null,
      o.status !== "cancelled" && !isAwaiting(o) ? stepsEl : null,
      o.status !== "cancelled" && !isAwaiting(o) && d.method !== "pickup" ? tracking : null,
      el("div", { class: "ofoot" },
        o.status === "cancelled"
          ? el("button", { type: "button", class: "link", onclick: () => setOrder(o, { status: "new" }, "Order restored") }, "Restore order")
          : el("button", { type: "button", class: "link muted", onclick: () => { if (confirm(o.payment === "auction" ? `Cancel ${o.number}? The piece stays sold; you can offer it to the next bidder in Auctions.` : isAwaiting(o) ? `Cancel ${o.number}? The reserved pieces go back on sale.` : `Mark ${o.number} as cancelled? Refund the customer first (card payments: in Square). Pieces held for the order go back on sale.`)) setOrder(o, { status: "cancelled" }, "Order cancelled"); } }, o.payment === "auction" && isAwaiting(o) ? "Cancel (not paid)" : isAwaiting(o) ? "Cancel (not paid) and put pieces back" : "Cancel order")),
      o.status === "cancelled" && o.cancelReason ? el("p", { class: "muted", style: "margin:0;font-size:.85rem", text: `Cancelled: ${o.cancelReason}.` }) : null);
  }

  // Everything that needs sending, grouped by piece: who bought it and where it goes.
  function byProduct(orders) {
    const groups = new Map();
    orders.forEach((o) => o.items.forEach((l) => {
      if (S.oproduct && l.id !== S.oproduct) return;
      const g = groups.get(l.id) || { id: l.id, title: l.title, qty: 0, rows: [] };
      g.qty += Number(l.qty || 0); g.rows.push({ o, qty: l.qty });
      groups.set(l.id, g);
    }));
    return el("div", { class: "pgroups" }, [...groups.values()].sort((a, b) => b.qty - a.qty).map((g, i) => {
      const it = S.items.find((x) => x.id === g.id);
      const allAddr = g.rows.map(({ o, qty }) => [`${o.number} · ${g.title} × ${qty}`, ...addrLines(o), o.delivery.phone || ""].filter(Boolean).join("\n")).join("\n\n");
      return el("section", { class: "pgroup", style: `--i:${i}` },
        el("header", {},
          el("img", { src: it ? imgUrl(it.image) : "", alt: "" }),
          el("div", {}, el("h3", { text: g.title }), el("p", { class: "muted", text: `${g.qty} to send · ${g.rows.length} order${g.rows.length > 1 ? "s" : ""}` })),
          el("button", { type: "button", class: "btn light small", onclick: () => copyText(allAddr, `Copied ${g.rows.length} address${g.rows.length > 1 ? "es" : ""}`) }, "Copy all")),
        el("ol", {}, g.rows.map(({ o, qty }) => el("li", {},
          el("div", { class: "prow-top" }, el("b", { text: `× ${qty}` }), el("span", { text: o.delivery.name || "—" }), el("span", { class: `pill st-${o.status}`, text: ORDER_STATUS[o.status] })),
          el("address", { text: o.delivery.method === "pickup" ? `Pickup · ${o.delivery.phone || o.delivery.email}` : addrLines(o).slice(1).join(", ") }),
          el("small", { class: "muted", text: o.number })))));
    }));
  }

  function downloadCsv(orders) {
    const head = ["Order", "Date", "Status", "Item", "Qty", "Name", "Email", "Phone", "Method", "Address line 1", "Address line 2", "City", "Province/State", "Postal code", "Country", "Note", "Items total", "Delivery", "GST/HST", "Paid", "Currency", "Tracking", "Payer (PayPal)", "PayPal email", "PayPal transaction ID"];
    // Text a buyer typed that starts like a formula (=, +, -, @) gets a leading ' so Excel shows it instead of running it.
    const esc = (v) => { const raw = String(v == null ? "" : v); const s = typeof v === "string" && /^[=+\-@\t\r]/.test(raw) && !/^[+-]?[\d\s().-]+$/.test(raw) ? `'${raw}` : raw; return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const rows = [head];
    orders.forEach((o) => o.items.forEach((l) => {
      const a = o.delivery.address || {};
      rows.push([o.number, o.createdAt, ORDER_STATUS[o.status] || o.status, l.title, l.qty, o.delivery.name, o.delivery.email, o.delivery.phone, o.delivery.method, a.line1 || o.delivery.legacy || "", a.line2, a.city, a.region, a.postal, a.country, o.delivery.note, o.subtotal, o.shipping, o.tax || 0, o.amount, o.currency, o.tracking, o.payer && o.payer.name, o.payer && o.payer.email, o.payer && o.payer.captureId]);
    }));
    const blob = new Blob(["﻿" + rows.map((r) => r.map(esc).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
    const a = el("a", { href: URL.createObjectURL(blob), download: `sruthiarts-orders-${new Date().toISOString().slice(0, 10)}.csv` });
    document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  async function setOrder(o, patch, msg) {
    try {
      const res = await fetch(`${checkoutApi()}/api/admin/orders/${encodeURIComponent(o.key)}`, { method: "PATCH", headers: { authorization: `Bearer ${S.token}`, "content-type": "application/json" }, body: JSON.stringify(patch) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Couldn't update the order");
      Object.assign(o, patch);
      if (data.emailed) o.emailed = data.emailed;
      const told = { paid: "customer emailed", shipped: "customer emailed", tracking: "tracking emailed to the customer" }[data.emailedNow];
      toast(told ? `${msg} · ${told}` : msg); renderView(); renderNavBadges();
    } catch (e) { toast(e.message, "err"); }
  }

  // ---------- Auctions ----------
  // Live and ended auctions with every bid (name, email, amount, time). Close now ends one at once; Offer to next
  // bidder gives the next highest bidder 48 hours to pay when the winner doesn't.
  const AUCTION_STATUS = { live: "Live", won: "Won", awarding: "Won", ended: "Ended, not sold" };
  function auctionsView() {
    if (!checkoutApi()) return emptyState("Auctions appear here", "Connect the checkout server (Settings → Checkout), then turn on Auction when posting a piece.", "Open settings", () => setTab("settings"));
    if (S.auctions === null) return el("div", { class: "orders" }, Array.from({ length: 2 }, () => el("div", { class: "order skeleton", style: "height:140px" })));
    const wrap = el("div", { class: "orders" });
    if (S.auctionsError) wrap.append(el("p", { class: "warn", text: S.auctionsError }));
    wrap.append(el("div", { class: "orow" },
      el("p", { class: "muted", style: "margin:0;flex:1", text: "Bidders' full names and emails are only shown here. The shop shows the first two letters." }),
      el("button", { type: "button", class: "btn light small", "aria-label": "Refresh auctions", onclick: async (e) => { e.currentTarget.disabled = true; await Promise.all([loadAuctions(), loadOrders()]); renderNavBadges(); renderView(); toast("Auctions refreshed"); } }, "↻")));
    if (!S.auctions.length) { wrap.append(emptyState("No auctions yet", "Post a piece and switch on Auction to sell it to the highest bidder.", "New post", () => openComposer())); return wrap; }
    const orders = (S.orders || []).map(normOrder);
    const order = (n) => orders.find((o) => o.number === n);
    [...S.auctions].sort((a, b) => Number(b.statusRaw === "live") - Number(a.statusRaw === "live") || Date.parse(b.endsAt) - Date.parse(a.endsAt)).forEach((au, i) => {
      const it = S.items.find((x) => x.id === au.id);
      const live = au.statusRaw === "live";
      const offers = au.offers || [];
      const last = offers[offers.length - 1];
      const lastOrder = last && order(last.number);
      const paid = lastOrder && isPaid(lastOrder);
      const used = new Set(offers.map((o) => o.email));
      const nextBid = (au.allBids || []).find((b) => !used.has(b.email));
      const canOffer = au.statusRaw === "won" && !paid && nextBid && (!lastOrder || lastOrder.status === "cancelled" || lastOrder.status === "awaiting");
      const ends = new Date(au.endsAt);
      wrap.append(el("article", { class: `order v2 auction st-${live ? "packed" : au.statusRaw === "won" ? (paid ? "shipped" : "new") : "cancelled"}`, style: `--i:${Math.min(i, 12)}`, "data-auction": au.id },
        el("header", { class: "ohead" },
          el("div", {}, el("h3", { text: au.title || au.id }), el("p", { class: "muted", text: `${live ? "Ends" : "Ended"} ${ends.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}` })),
          el("span", { class: `pill st-${live ? "packed" : au.statusRaw === "won" ? (paid ? "shipped" : "new") : "cancelled"}`, text: au.statusRaw === "won" && paid ? "Won · paid" : AUCTION_STATUS[au.statusRaw] || au.statusRaw })),
        el("div", { class: "auction-sum" },
          it ? el("img", { src: imgUrl(it.image), alt: "" }) : null,
          el("dl", {},
            el("div", {}, el("dt", { text: au.high == null ? "Starting bid" : "High bid" }), el("dd", { text: money(au.high ?? au.start) })),
            el("div", {}, el("dt", { text: "Bids" }), el("dd", { text: String(au.count) })),
            el("div", {}, el("dt", { text: "Reserve" }), el("dd", { text: au.reserveAmount ? `${money(au.reserveAmount)} · ${au.reserve === "met" ? "met" : "not met"}` : "None" })),
            el("div", {}, el("dt", { text: "Step" }), el("dd", { text: money(au.increment) })))),
        (au.allBids || []).length ? el("table", { class: "bids" },
          el("thead", {}, el("tr", {}, ["Bidder", "Email", "Amount", "Time"].map((h) => el("th", { text: h })))),
          el("tbody", {}, au.allBids.map((b, k) => el("tr", { class: k === 0 ? "top" : "" },
            el("td", { text: b.name }), el("td", {}, el("a", { href: `mailto:${b.email}` }, b.email)), el("td", { text: money(b.amount) }),
            el("td", { text: new Date(b.at).toLocaleString(undefined, { dateStyle: "short", timeStyle: "medium" }) })))))
          : el("p", { class: "muted", text: "No bids yet." }),
        offers.length ? el("div", { class: "offers" }, el("h4", { text: "Offered to" }), el("ol", {}, offers.map((of) => {
          const od = order(of.number);
          return el("li", {}, el("b", { text: `${of.name}` }), ` (${of.email}) at ${money(of.amount)} · order ${of.number} · `, el("span", { class: `pill st-${od ? od.status : "new"}`, text: od ? (od.status === "cancelled" ? "Not paid" : ORDER_STATUS[od.status]) : "Sending…" }));
        }))) : null,
        el("div", { class: "two" },
          live ? el("button", { type: "button", class: "btn light", onclick: async (e) => {
            if (!confirm(`Close “${au.title}” now? ${au.reserve === "met" || (!au.reserveAmount && au.count) ? "The highest bidder wins and gets an email to pay." : "Nothing will be sold (no bids above the reserve)."}`)) return;
            e.currentTarget.disabled = true;
            try { await adminPost(`/api/admin/auctions/${au.id}/close`); await Promise.all([loadAuctions(), loadOrders()]); toast("Auction closed"); renderNavBadges(); renderView(); } catch (err) { toast(err.message, "err"); e.currentTarget.disabled = false; }
          } }, "Close now") : null,
          au.statusRaw === "won" && !paid ? el("button", { type: "button", class: "btn light", disabled: !canOffer, title: nextBid ? "" : "No other bidders", onclick: async (e) => {
            if (!confirm(`Offer “${au.title}” to ${nextBid.name} (${nextBid.email}) at ${money(nextBid.amount)}? ${lastOrder && lastOrder.status === "awaiting" ? `${last.name}'s unpaid order will be cancelled. ` : ""}They get an email and 48 hours to pay.`)) return;
            e.currentTarget.disabled = true;
            try { const r = await adminPost(`/api/admin/auctions/${au.id}/offer-next`); await Promise.all([loadAuctions(), loadOrders()]); toast(`Offered to ${r.offer.name}`); renderNavBadges(); renderView(); } catch (err) { toast(err.message, "err"); e.currentTarget.disabled = false; }
          } }, nextBid ? `Offer to next bidder (${nextBid.name})` : "No other bidders") : null)));
    });
    return wrap;
  }

  // ---------- Page text ----------
  function pageView() {
    const draft = S.pageDraft || (S.pageDraft = JSON.parse(JSON.stringify(S.pages || {})));
    ["hero", "about", "works", "buy", "contact", "footer"].forEach((k) => (draft[k] = draft[k] || {}));
    draft.works.items = Array.isArray(draft.works.items) ? draft.works.items : [];
    draft.buy.steps = draft.buy.steps || [];
    const saveBar = el("div", { class: "savebar", hidden: !S.dirty }, el("button", { class: "btn light", style: "min-width:auto;margin-right:8px", onclick: () => { S.pageDraft = null; S.dirty = false; renderView(); } }, "Discard"), el("button", { class: "btn", onclick: () => savePages() }, "Save changes"));
    const dirty = () => { S.dirty = true; saveBar.hidden = false; };
    const inp = (obj, key, label, opts = {}) => el("label", { class: "field" }, el("span", { text: label }),
      el(opts.area ? "textarea" : "input", { type: opts.area ? null : "text", value: obj[key] || "", placeholder: opts.ph || "", oninput: (e) => { obj[key] = e.target.value; dirty(); } }),
      opts.hint ? el("small", { text: opts.hint }) : null);
    const aboutPhoto = el("div", { class: "photo-field" },
      draft.about.photo ? el("img", { src: imgUrl(draft.about.photo), alt: "" }) : el("div", { class: "ph" }),
      el("label", { class: "btn light" }, draft.about.photo ? "Change photo" : "Add a photo", el("input", { type: "file", accept: "image/jpeg,image/png,image/webp,image/heic,image/heif,image/gif,image/avif", hidden: true, onchange: async (e) => {
        try {
          const picked = e.target.files[0];
          e.target.value = ""; // so picking the same photo again reopens the cropper
          const ph = await cropPhoto(picked, { title: "Adjust your photo" });
          if (!ph) return; // cancelled
          toast("Uploading photo…");
          const file = `about-${Date.now().toString(36)}.${ph.ext}`;
          await putFile(`site/images/paintings/${file}`, await blobToB64(ph.blob), "Admin: upload about photo");
          draft.about.photo = `images/paintings/${file}`; dirty(); renderView();
        } catch (err) { toast(err.message, "err"); }
      } })),
      draft.about.photo ? el("button", { class: "btn ghost", onclick: () => { draft.about.photo = ""; dirty(); renderView(); } }, "Remove") : null);
    const IMG_TYPES = "image/jpeg,image/png,image/webp,image/heic,image/heif,image/gif,image/avif";
    // Photos and videos of one works card. Photos are resized like post photos; videos upload as they are.
    const VIDEO_EXT = /\.(mp4|webm|mov|m4v)$/i;
    const MAX_VIDEO_MB = 40;
    const isVid = (p) => VIDEO_EXT.test(String(p).split("?")[0]);
    const mediaField = (w) => {
      if (!Array.isArray(w.media)) w.media = w.photo ? [w.photo] : [];
      delete w.photo;
      const m = w.media;
      const status = el("small", { class: "muted" });
      const thumb = (p, k) => el("div", { class: "media-thumb" },
        isVid(p) ? el("video", { src: `${imgUrl(p)}#t=0.1`, muted: true, playsinline: true, preload: "metadata" }) : el("img", { src: imgUrl(p), alt: "" }),
        isVid(p) ? el("span", { class: "media-tag", text: "Video" }) : null,
        el("div", { class: "media-btns" },
          el("button", { type: "button", "aria-label": "Move earlier", disabled: k === 0, onclick: () => { [m[k - 1], m[k]] = [m[k], m[k - 1]]; dirty(); renderView(); } }, "‹"),
          el("button", { type: "button", "aria-label": "Remove", onclick: () => { m.splice(k, 1); dirty(); renderView(); } }, "×"),
          el("button", { type: "button", "aria-label": "Move later", disabled: k === m.length - 1, onclick: () => { [m[k + 1], m[k]] = [m[k], m[k + 1]]; dirty(); renderView(); } }, "›")));
      const pick = el("input", { type: "file", multiple: true, hidden: true, accept: `${IMG_TYPES},video/mp4,video/webm,video/quicktime,.mp4,.mov,.webm,.m4v`, onchange: async (e) => {
        const files = [...(e.target.files || [])];
        e.target.value = "";
        let done = 0;
        for (const f of files) {
          const video = (f.type || "").startsWith("video/") || VIDEO_EXT.test(f.name || "");
          status.textContent = `Uploading ${done + 1} of ${files.length}…`;
          try {
            const stamp = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
            let file;
            if (video) {
              if (f.size > MAX_VIDEO_MB * 1024 * 1024) throw new Error(`“${f.name}” is over ${MAX_VIDEO_MB} MB. Trim it or pick a shorter clip.`);
              const ext = ((f.name.match(VIDEO_EXT) || [])[1] || (f.type === "video/webm" ? "webm" : f.type === "video/quicktime" ? "mov" : "mp4")).toLowerCase();
              file = `videos/works-${stamp}.${ext}`; // videos live in site/videos/; images/ holds photos only
              await putFile(`site/${file}`, await blobToB64(f), "Admin: upload works video");
            } else {
              const ph = await processImage(f);
              file = `images/paintings/works-${stamp}.${ph.ext}`;
              await putFile(`site/${file}`, await blobToB64(ph.blob), "Admin: upload works photo");
            }
            m.push(file); done++; dirty();
          } catch (err) { toast(err.message || String(err), "err"); }
        }
        status.textContent = "";
        if (done) { toast(`${done} added. Tap Save changes to put ${done > 1 ? "them" : "it"} on the shop.`); renderView(); }
      } });
      return el("div", { class: "field" }, el("span", { text: "Photos and videos" }),
        m.length ? el("div", { class: "media-strip" }, m.map(thumb)) : null,
        el("label", { class: "btn light", style: "width:fit-content" }, m.length ? "+ Add more" : "+ Add photos or videos", pick),
        status,
        el("small", { text: `Pick several at once. The first one shows first on the card; visitors swipe for the rest. Videos up to ${MAX_VIDEO_MB} MB (short clips work best). With none added, the card uses photos from the shop in its category.` }));
    };
    const workCard = (w, i) => {
      const list = draft.works.items;
      const move = (d) => { const j = i + d; if (j < 0 || j >= list.length) return; [list[i], list[j]] = [list[j], list[i]]; dirty(); renderView(); };
      const catSelect = el("select", { onchange: (e) => { w.category = e.target.value; dirty(); } },
        el("option", { value: "", text: "No shop link" }),
        ...cats().map((c) => el("option", { value: c.id, text: c.label, selected: w.category === c.id })));
      return el("div", { class: "work-edit" },
        inp(w, "title", "Title", { ph: "e.g. Snakes & ladders boards" }),
        inp(w, "text", "Short description", { area: true }),
        el("label", { class: "field" }, el("span", { text: "Shop category" }), catSelect, el("small", { text: "Adds a “See them in the shop” button when that category has pieces." })),
        mediaField(w),

        el("div", { class: "work-actions" },
          el("button", { class: "btn ghost", disabled: i === 0, onclick: () => move(-1) }, "↑ Up"),
          el("button", { class: "btn ghost", disabled: i === list.length - 1, onclick: () => move(1) }, "↓ Down"),
          el("button", { class: "btn ghost", onclick: () => { if (confirm(`Remove “${w.title || "this card"}”?`)) { list.splice(i, 1); dirty(); renderView(); } } }, "Delete")));
    };
    return el("div", { class: "forms" },
      el("section", { class: "card", style: "--i:0" }, el("h2", { text: "Top of the page" }),
        inp(draft.hero, "title", "Headline"), inp(draft.hero, "titleAccent", "Headline — pink italic part"), inp(draft.hero, "intro", "Intro", { area: true })),
      el("section", { class: "card", style: "--i:1" }, el("h2", { text: "About the artist" }), inp(draft.about, "heading", "Heading"), inp(draft.about, "text", "Text", { area: true, hint: "Leave an empty line between paragraphs." }), aboutPhoto),
      el("section", { class: "card", style: "--i:2" }, el("h2", { text: "Sruthi’s works" }),
        inp(draft.works, "heading", "Heading", { ph: "Sruthi’s works" }), inp(draft.works, "intro", "Intro", { area: true }),
        el("small", { class: "muted", text: "Shown after About the artist. Delete every card to hide the section." }),
        ...draft.works.items.map(workCard),
        el("button", { class: "btn light", onclick: () => { draft.works.items.push({ title: "", text: "", category: "", media: [] }); dirty(); renderView(); } }, "+ Add a card")),
      el("section", { class: "card", style: "--i:3" }, el("h2", { text: "Contact section" }), inp(draft.contact, "heading", "Heading"), inp(draft.contact, "text", "Text", { area: true })),
      el("section", { class: "card", style: "--i:4" }, el("h2", { text: "Footer" }), inp(draft.footer, "text", "Footer text")),
      saveBar);
  }
  async function savePages() {
    try {
      const { sha } = await getJson("content/pages.json");
      const r = await putJson("content/pages.json", S.pageDraft, "Admin: update page text", sha);
      S.pages = JSON.parse(JSON.stringify(S.pageDraft)); S.pagesSha = r.content.sha; S.dirty = false;
      toast("Page text saved"); render(true);
    } catch (e) { toast(e.message, "err"); }
  }

  // ---------- Settings ----------
  function settingsView() {
    if (!S.setDraft) {
      S.setDraft = structuredClone({ ...S.settings, categories: cats(), limits: S.settings.limits || {} }); // own copy: edits stay in the draft until saved
      S.setBase = structuredClone(S.setDraft); // as it was before editing, to tell what was changed here
    }
    const d = S.setDraft;
    const saveBar = el("div", { class: "savebar", hidden: !S.dirty }, el("button", { class: "btn light", style: "min-width:auto;margin-right:8px", onclick: () => { S.setDraft = null; S.dirty = false; renderView(); } }, "Discard"), el("button", { class: "btn", onclick: () => saveSettings() }, "Save settings"));
    const dirty = () => { S.dirty = true; saveBar.hidden = false; };
    const inp = (key, label, attrs = {}, hint) => el("label", { class: "field" }, el("span", { text: label }), el("input", { type: "text", ...attrs, value: d[key] || "", oninput: (e) => { d[key] = e.target.value.trim(); dirty(); } }), hint ? el("small", { text: hint }) : null);
    const status = el("div", { class: "cat-chips" });
    const ship = () => (d.shipping = d.shipping && typeof d.shipping === "object" ? d.shipping : { CA: 15, US: 25, intl: 40, pickup: true, pickupNote: "" });
    const pickupNote = el("label", { class: "field", hidden: ship().pickup === false }, el("span", { text: "Pickup details shown to buyers" }),
      el("input", { type: "text", maxlength: 120, placeholder: "e.g. Downtown Toronto. Sruthi will message you to set a time.", value: ship().pickupNote || "", oninput: (e) => { ship().pickupNote = e.target.value; dirty(); } }));
    const test = async () => {
      status.replaceChildren(el("span", { class: "pill", text: "Checking…" }));
      try {
        const h = await (await fetch(`${(d.checkoutApi || "").replace(/\/+$/, "")}/`)).json();
        const chip = (ok, label) => el("span", { class: `pill${ok ? " shipped" : ""}`, text: `${ok ? "✓" : "✗"} ${label}` });
        status.replaceChildren(chip(h.square, `Square (${h.squareEnv || "?"})`), chip(h.orders, "Orders storage"), chip(h.whatsapp, "WhatsApp alerts"), chip(h.login, "GitHub login"));
      } catch { status.replaceChildren(el("span", { class: "pill", text: "Can't reach the server. Check the URL." })); }
    };
    return el("div", { class: "forms" },
      el("section", { class: "card", style: "--i:0" }, el("h2", { text: "Shop" }),
        inp("name", "Artist name"), inp("instagram", "Instagram username", { placeholder: "sruthi_artss" }, "Without the @."),
        inp("email", "Email (optional)", { type: "email" }),
        el("label", { class: "field" }, el("span", { text: "Currency" }), el("select", { onchange: (e) => { d.currency = e.target.value; dirty(); } }, CURRENCIES.map((c) => el("option", { value: c, selected: (d.currency || "CAD") === c ? true : null, text: c }))))),
      categoriesCard(d, dirty),
      el("section", { class: "card", style: "--i:1" }, el("h2", { text: "Checkout" }),
        el("p", { class: "muted", style: "margin:0", text: "Buyers pay by card, Apple Pay or Google Pay through Square (below)." }),
        inp("checkoutApi", "Checkout server URL", { type: "url", placeholder: "https://sruthiarts-checkout.<you>.workers.dev" }, "Leave empty until the checkout server is set up (docs/SETUP.md)."),
        el("label", { class: "switch" }, el("input", { type: "checkbox", checked: Boolean(d.checkoutTest), onchange: (e) => { d.checkoutTest = e.target.checked; dirty(); } }), el("span", { text: "Test mode: only show the cart at sruthiarts.com/?test" })),
        el("button", { class: "btn light", onclick: test }, "Test connection"), status),
      seasonCard(d, dirty),
      fontsCard(d, dirty),
      musicCard(d, dirty),
      squareCard(d, dirty),
      taxCard(d, dirty),
      etransferCard(d, dirty),
      el("section", { class: "card", style: "--i:2" }, el("h2", { text: "Delivery & pickup" }),
        el("p", { class: "muted", style: "margin:0", text: `Default delivery cost in ${d.currency || "CAD"}, used for any item without its own delivery cost. Use 0 for free delivery. We ship to Canada, the USA and India.` }),
        el("div", { class: "fees" },
          [["CA", "Canada", 15], ["US", "USA", 25], ["intl", "India", 40]].map(([k, label, def]) =>
            el("label", { class: "field" }, el("span", { text: label }), el("input", { type: "number", inputmode: "decimal", min: 0, step: "1", value: String(ship()[k] ?? def), oninput: (e) => { ship()[k] = e.target.value; dirty(); } })))),
        el("label", { class: "switch" }, el("input", { type: "checkbox", checked: ship().pickup !== false, onchange: (e) => { ship().pickup = e.target.checked; dirty(); pickupNote.hidden = !e.target.checked; } }), el("span", { text: "Offer free pickup" })),
        pickupNote),
      el("section", { class: "card", style: "--i:3" }, el("h2", { text: "Account" }),
        el("p", { style: "margin:0", text: S.user ? `Signed in as @${S.user.login}` : "" }),
        el("div", { class: "two", style: "display:flex;gap:8px;flex-wrap:wrap" },
          el("button", { class: "btn light", onclick: () => signOut("Signed out.") }, "Sign out"),
          el("a", { class: "btn light", href: "classic/" }, "Classic editor"))),
      saveBar);
  }
  // Shop categories: rename, add, reorder, and remove when no post uses it. Ids are made from the name when a
  // category is added and never change, so posts keep their category after a rename.
  function categoriesCard(d, dirty) {
    const list = el("ol", { class: "cat-edit" });
    const used = (id) => S.items.filter((it) => it.category === id).length;
    const draw = () => list.replaceChildren(...d.categories.map((c, i) => {
      const n = used(c.id);
      return el("li", {},
        el("input", { type: "text", value: c.label, maxlength: 40, "aria-label": `Name of category ${i + 1}`, oninput: (e) => { c.label = e.target.value; dirty(); } }),
        el("small", { class: "muted", text: `${c.id} · ${n} post${n === 1 ? "" : "s"}` }),
        el("label", { class: "cat-limit" }, el("span", { text: "Most per customer" }), el("input", { type: "number", inputmode: "numeric", min: 1, step: "1", placeholder: "No limit", value: String(d.limits[c.id] ?? ""), oninput: (e) => { d.limits[c.id] = e.target.value; dirty(); } })),
        el("span", { class: "cat-btns" },
          el("button", { type: "button", class: "btn light small", "aria-label": `Move ${c.label} up`, disabled: i === 0, onclick: () => { d.categories.splice(i - 1, 0, d.categories.splice(i, 1)[0]); dirty(); draw(); } }, "↑"),
          el("button", { type: "button", class: "btn light small", "aria-label": `Move ${c.label} down`, disabled: i === d.categories.length - 1, onclick: () => { d.categories.splice(i + 1, 0, d.categories.splice(i, 1)[0]); dirty(); draw(); } }, "↓"),
          el("button", { type: "button", class: "btn light small", "aria-label": `Remove ${c.label}`, title: n ? `${n} post${n === 1 ? " uses" : "s use"} it. Move them to another category first.` : "Remove", disabled: n > 0 || d.categories.length === 1, onclick: () => { d.categories.splice(i, 1); dirty(); draw(); } }, "Remove")));
    }));
    draw();
    const add = el("input", { type: "text", maxlength: 40, placeholder: "New category, e.g. Bookmarks", "aria-label": "New category name" });
    const addIt = () => {
      const label = add.value.trim();
      if (!label) return;
      if (d.categories.some((c) => c.label.trim().toLowerCase() === label.toLowerCase())) return toast("There's already a category with that name.", "err");
      d.categories.push({ id: uniqueId(label, d.categories.map((c) => c.id)), label });
      add.value = ""; dirty(); draw();
    };
    add.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); addIt(); } });
    return el("section", { class: "card", style: "--i:1" }, el("h2", { text: "Shop categories" }),
      el("p", { class: "muted", style: "margin:0", text: "The filter buttons on the shop, in this order. A category only shows on the shop once it has a post. “Most per customer” is how many one person can buy from it in total, earlier orders included; leave it empty for no limit." }),
      list,
      el("div", { class: "cat-add" }, add, el("button", { type: "button", class: "btn light", onclick: addIt }, "Add")));
  }

  // PayPal (automatic checkout) setup check: which Worker credentials are set and sandbox or live. Asks the
  // Worker, which never sends the secret back; it only says whether PayPal accepted the pair.
  function paypalCheck(d) {
    const out = el("div", { class: "pp-check" });
    const run = async () => {
      const api = (d.checkoutApi || "").replace(/\/+$/, "");
      if (!api) { out.replaceChildren(el("p", { class: "muted", text: "Add the checkout server URL first." })); return; }
      out.replaceChildren(el("span", { class: "pill", text: "Checking PayPal…" }));
      try {
        const res = await fetch(`${api}/api/admin/paypal`, { headers: { authorization: `Bearer ${S.token}` } });
        const r = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(r.error || `Check failed (${res.status})`);
        const row = (ok, label, detail) => el("li", { class: ok ? "ok" : ok === false ? "bad" : "" }, el("b", { text: `${ok ? "✓" : ok === false ? "✗" : "•"} ${label}` }), detail ? el("small", { text: detail }) : null);
        const idMatch = r.clientId && d.paypalClientId ? r.clientId === d.paypalClientId : null;
        out.replaceChildren(el("ul", {},
          row(r.clientIdSet, "PAYPAL_CLIENT_ID set on the server", r.clientIdSet ? `${r.clientId.slice(0, 8)}…${idMatch === false ? " — doesn't match the client ID above" : idMatch ? " — matches the client ID above" : ""}` : "Add it under Worker → Settings → Variables."),
          row(r.secretSet, "PAYPAL_CLIENT_SECRET set on the server", r.secretSet ? "Set (hidden)" : "Add it as a Secret under Worker → Settings → Variables."),
          row(r.credentialsWork, r.credentialsWork === null ? "Credentials not tested yet" : r.credentialsWork ? "PayPal accepted the credentials" : "PayPal rejected the credentials", r.credentialsWork === false ? `Check the ID and secret are both from the ${r.env === "live" ? "Live" : "Sandbox"} tab.` : ""),
          row(null, r.env === "live" ? "Environment: LIVE — real payments" : "Environment: sandbox — test payments only", r.env === "live" ? "" : "Switch PAYPAL_ENV to live after a successful sandbox purchase."),
          idMatch === false ? row(false, "Client IDs differ", "The shop and the server must use the same client ID.") : null));
      } catch (e) { out.replaceChildren(el("p", { class: "warn", text: e.message })); }
    };
    return el("div", { class: "field", hidden: (d.checkoutMode || "paypalme") !== "paypal", id: "pp-check-wrap" },
      el("span", { text: "PayPal setup check" }),
      el("button", { type: "button", class: "btn light", onclick: run }, "Check PayPal setup"), out);
  }

  async function saveSettings() {
    try {
      const { sha, data: latest } = await getJson("content/settings.json");
      // Only what was edited here is saved over the latest settings, so a Studio left open on another device (or
      // since before an update) can't undo a newer change.
      const draft = { ...latest };
      for (const k of Object.keys(S.setDraft)) if (JSON.stringify(S.setDraft[k]) !== JSON.stringify((S.setBase || {})[k])) draft[k] = S.setDraft[k];
      const clean = Object.fromEntries(Object.entries(draft).map(([k, v]) => [k, typeof v === "string" ? v.trim() : v]));
      clean.instagram = (clean.instagram || "").replace(/^@/, "");
      if (clean.shipping) {
        const sh = { ...clean.shipping };
        for (const k of ["CA", "US", "intl"]) {
          const n = Number(sh[k]);
          if (sh[k] === "" || !Number.isFinite(n) || n < 0) return toast("Delivery fees must be 0 or more.", "err");
          sh[k] = Math.round(n * 100) / 100;
        }
        sh.pickup = sh.pickup !== false; sh.pickupNote = String(sh.pickupNote || "").trim();
        clean.shipping = sh;
      }
      if (clean.season) {
        const th = String(clean.season.theme || "classic");
        clean.season = { theme: ["auto", "classic", "christmas", "winter", "spring", "summer", "autumn"].includes(th) ? th : "classic", message: String(clean.season.message || "").trim().slice(0, 120) };
      }
      if (clean.tax) {
        const tx = { enabled: Boolean(clean.tax.enabled), number: String(clean.tax.number || "").trim().toUpperCase().replace(/\s+/g, " ") };
        if (tx.enabled && !/^\d{9} ?RT ?\d{4}$/.test(tx.number)) return toast("Add your GST/HST number, like 123456789 RT0001.", "err");
        clean.tax = tx;
      }
      if (Array.isArray(clean.categories)) {
        clean.categories = clean.categories.map((c) => ({ id: c.id, label: String(c.label || "").trim() }));
        if (clean.categories.some((c) => !c.label)) return toast("Every category needs a name.", "err");
        const missing = S.items.find((it) => !clean.categories.some((c) => c.id === it.category));
        if (missing) return toast(`“${missing.title}” is in a category that was removed. Move it first.`, "err");
        const limits = {};
        for (const c of clean.categories) {
          const v = String((clean.limits || {})[c.id] ?? "").trim();
          if (!v) continue;
          if (!/^\d+$/.test(v) || Number(v) < 1) return toast(`“Most per customer” for ${c.label} should be a whole number, or empty for no limit.`, "err");
          limits[c.id] = Number(v);
        }
        clean.limits = limits;
      }
      clean.checkoutTest = Boolean(clean.checkoutTest);
      clean.paypal = (clean.paypal || "").replace(/^https?:\/\/(www\.)?paypal\.me\//i, "").replace(/^paypal\.me\//i, "").replace(/^@/, "").replace(/[/?#].*$/, "");
      if (clean.checkoutApi) {
        let ok = false;
        try { const u = new URL(clean.checkoutApi); ok = u.protocol === "https:" && !/(^|\.)paypal\.(me|com)$/i.test(u.hostname); } catch {}
        if (!ok) return toast("Checkout server URL should be your Cloudflare Worker address (https://…workers.dev), not a PayPal link. Leave it empty until checkout is set up.", "err");
      }
      if (clean.paypalClientId && !/^[A-Za-z0-9_-]{40,}$/.test(clean.paypalClientId)) return toast("PayPal client ID is the long code from developer.paypal.com → Apps & Credentials, not a username. Leave it empty until checkout is set up.", "err");
      clean.checkoutMode = clean.checkoutMode === "paypal" ? "paypal" : "paypalme";
      if (clean.square) clean.square = { enabled: Boolean(clean.square.enabled), ...(clean.square.testOnly ? { testOnly: true } : {}) };
      if (clean.etransfer) {
        clean.etransfer = { enabled: Boolean(clean.etransfer.enabled), email: String(clean.etransfer.email || "").trim().toLowerCase() };
        if (clean.etransfer.enabled && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(clean.etransfer.email)) return toast("Add the email your bank receives Interac e-Transfers on, or switch e-Transfer off.", "err");
        if (clean.etransfer.enabled && (clean.currency || "CAD") !== "CAD") return toast("Interac e-Transfer only works in Canadian dollars. Set the currency to CAD, or switch e-Transfer off.", "err");
      }
      if (clean.checkoutApi && clean.checkoutMode === "paypal" && !clean.paypalClientId) return toast("Automatic checkout needs the PayPal client ID. Add it, or choose PayPal.me link.", "err");
      if (clean.checkoutApi && clean.checkoutMode === "paypalme" && !clean.paypal && !(clean.square && clean.square.enabled)) return toast("Switch on card checkout (Square) so customers can pay.", "err");
      const r = await putJson("content/settings.json", clean, "Admin: update settings", sha);
      S.settings = clean; S.settingsSha = r.content.sha; S.dirty = false; S.setDraft = null;
      toast("Settings saved"); render(true);
      loadOrders().then(renderNavBadges);
    } catch (e) { toast(e.message, "err"); }
  }

  // Square card checkout (cards, Apple Pay, Google Pay) for buyers in Canada and the US.
  function squareCard(d, dirty) {
    const sq = () => (d.square = d.square || { enabled: false });
    const status = el("p", { class: "muted", style: "margin:0;font-size:.85rem" });
    const api = (d.checkoutApi || "").replace(/\/+$/, "");
    if (api) fetch(api + "/").then((r) => r.json()).then((h) => { status.textContent = h.square ? `Checkout server: Square connected (${h.squareEnv === "production" ? "live payments" : "sandbox — test payments only"}).` : "Checkout server: Square keys not added yet (see docs/SETUP.md → Square)."; }).catch(() => {});
    return el("section", { class: "card", style: "--i:1" }, el("h2", { text: "Card checkout (Square)" }),
      el("p", { class: "muted", style: "margin:0", text: "Buyers and auction winners pay by card, Apple Pay or Google Pay through Square. Paid orders arrive by themselves. This is the shop's only way to pay, so switching it off turns the cart off." }),
      el("label", { class: "switch" }, el("input", { type: "checkbox", checked: Boolean(d.square && d.square.enabled), onchange: (e) => { sq().enabled = e.target.checked; dirty(); } }), el("span", { text: "Take card payments with Square" })),
      status);
  }

  // Interac e-Transfer for Canadian buyers: the money goes straight to the bank account behind this email.
  // Seasonal look of the shop: colours, falling snow/petals/leaves, the little artist's outfit, a short message.
  const SEASONS = [
    ["auto", "Auto", "Follows the calendar: Christmas in December, Winter Jan–Feb, Spring Mar–May, Summer Jun–Aug, Autumn Sep–Nov.", ["#b3262f", "#2f5f8a", "#b0386b", "#c2410c", "#9a3412"]],
    ["classic", "Classic", "Pink and plum, no seasonal extras.", ["#a8325e", "#fde6ec", "#e0789c"]],
    ["christmas", "Christmas", "Red and pine, snow, twinkling lights, Santa hat, a little tree.", ["#b3262f", "#e6f0e8", "#c9a227"]],
    ["winter", "Winter", "Icy blue, snow, beanie and scarf, a snowman.", ["#2f5f8a", "#e1edf7", "#7fb3d5"]],
    ["spring", "Spring", "Blossom pink, falling petals, a flower crown, tulips.", ["#b0386b", "#fde6ec", "#8fbf7a"]],
    ["summer", "Summer", "Sunny orange, bubbles, sun hat and sunglasses, a beach ball.", ["#c2410c", "#ffedd5", "#f2b544"]],
    ["autumn", "Autumn", "Rust and gold, falling leaves, a cozy beanie, a pumpkin.", ["#9a3412", "#fbe3cf", "#e07a3c"]],
  ];
  // Fonts for the shop's headings and logo. Keep in step with HEADING_FONTS / LOGO_FONTS in storefront/src/lib/fonts.ts.
  const FONTS = {
    headings: [
      ["playfair", "Playfair Display", '"Playfair Display", Georgia, serif', "Playfair+Display:ital,wght@0,400;1,400", "Classic and elegant (current default)"],
      ["cormorant", "Cormorant Garamond", '"Cormorant Garamond", Georgia, serif', "Cormorant+Garamond:ital,wght@0,500;1,500", "Refined, fine-art gallery feel"],
      ["lora", "Lora", "Lora, Georgia, serif", "Lora:ital,wght@0,400;1,400", "Warm and easy to read"],
      ["libre-baskerville", "Libre Baskerville", '"Libre Baskerville", Georgia, serif', "Libre+Baskerville:ital,wght@0,400;1,400", "Traditional, bookish"],
      ["dm-serif", "DM Serif Display", '"DM Serif Display", Georgia, serif', "DM+Serif+Display:ital@0;1", "Bold and modern"],
      ["fraunces", "Fraunces", "Fraunces, Georgia, serif", "Fraunces:ital,wght@0,400;1,400", "Soft and artistic"],
      ["marcellus", "Marcellus", "Marcellus, Georgia, serif", "Marcellus", "Engraved, gallery signage"],
      ["montserrat", "Montserrat", "Montserrat, sans-serif", "Montserrat:ital,wght@0,500;1,500", "Clean and contemporary"],
    ],
    logo: [
      ["italiana", "Italiana", '"Italiana", Georgia, serif', "Italiana", "Light and elegant (current default)"],
      ["cinzel", "Cinzel", "Cinzel, Georgia, serif", "Cinzel:wght@400;500", "Classical capitals"],
      ["marcellus", "Marcellus", "Marcellus, Georgia, serif", "Marcellus", "Engraved, timeless"],
      ["cormorant", "Cormorant Garamond", '"Cormorant Garamond", Georgia, serif', "Cormorant+Garamond:wght@500;600", "Refined serif"],
      ["playfair", "Playfair Display", '"Playfair Display", Georgia, serif', "Playfair+Display:wght@400;500", "High-contrast serif"],
      ["tenor-sans", "Tenor Sans", '"Tenor Sans", sans-serif', "Tenor+Sans", "Minimal and modern"],
      ["josefin", "Josefin Sans", '"Josefin Sans", sans-serif', "Josefin+Sans:wght@300;400", "Geometric, fashion-style"],
      ["forum", "Forum", "Forum, Georgia, serif", "Forum", "Roman, monumental"],
    ],
  };
  let fontsLoaded = false;
  function loadFontPreviews() {
    if (fontsLoaded) return;
    fontsLoaded = true;
    const qs = [...new Set([...FONTS.headings, ...FONTS.logo].map((f) => f[3]))].map((q) => `family=${q}`).join("&");
    document.head.append(el("link", { rel: "stylesheet", href: `https://fonts.googleapis.com/css2?${qs}&display=swap` }));
  }
  function fontsCard(d, dirty) {
    loadFontPreviews();
    const fo = () => (d.fonts = d.fonts && typeof d.fonts === "object" ? d.fonts : {});
    const find = (kind) => FONTS[kind].find((f) => f[0] === (d.fonts && d.fonts[kind === "headings" ? "headings" : "logo"])) || FONTS[kind][0];
    const hero = (S.pages && S.pages.hero) || {};
    const pvLogo = el("p", { class: "font-pv-logo" }, "SRUTHI", el("span", { text: "·" }), "ARTS");
    const pvTitle = el("p", { class: "font-pv-title" }, `${hero.title || "Small doors into"} `, el("em", { text: hero.titleAccent || "quieter worlds" }));
    const pvSub = el("p", { class: "font-pv-sub", text: "About the artist" });
    const paint = () => {
      const h = find("headings"), l = find("logo");
      pvTitle.style.fontFamily = h[2]; pvSub.style.fontFamily = h[2]; pvLogo.style.fontFamily = l[2];
    };
    const select = (kind, label, hint) => {
      const key = kind === "headings" ? "headings" : "logo";
      const cur = find(kind)[0];
      return el("label", { class: "field" }, el("span", { text: label }),
        el("select", { onchange: (e) => { fo()[key] = e.target.value; dirty(); paint(); } },
          FONTS[kind].map(([id, name, stack, , sub]) => el("option", { value: id, selected: id === cur, style: `font-family:${stack}`, text: `${name} — ${sub}` }))),
        el("small", { text: hint }));
    };
    const card = el("section", { class: "card", style: "--i:1" }, el("h2", { text: "Fonts" }),
      el("p", { class: "muted", style: "margin:0", text: "Choose the fonts for the shop's title, section headings and logo. The preview updates as you pick; save settings to put it on the shop." }),
      select("headings", "Title and headings font", "Used for the big headline at the top and every section title."),
      select("logo", "Logo font", "Used for SRUTHI · ARTS in the top bar."),
      el("div", { class: "font-pv" }, pvLogo, pvTitle, pvSub),
      el("button", { type: "button", class: "btn ghost", style: "width:fit-content", onclick: () => { d.fonts = {}; dirty(); renderView(); } }, "Back to the original fonts"));
    paint();
    return card;
  }
  function seasonCard(d, dirty) {
    const ss = () => (d.season = d.season && typeof d.season === "object" ? d.season : { theme: "classic", message: "" });
    const now = (d.season && d.season.theme) || "classic";
    const grid = el("div", { class: "season-pick" },
      SEASONS.map(([id, label, sub, sw]) =>
        el("label", { class: "season-opt" },
          el("input", { type: "radio", name: "season", value: id, checked: now === id, onchange: () => { ss().theme = id; dirty(); } }),
          el("span", { class: "swatches" }, sw.map((c) => el("i", { style: `background:${c}` }))),
          el("b", { text: label }), el("small", { text: sub }),
          id !== "auto" ? el("a", { href: `../?season=${id}`, target: "_blank", rel: "noopener", class: "link", onclick: (e) => e.stopPropagation() }, "Preview") : null)));
    return el("section", { class: "card", style: "--i:1" }, el("h2", { text: "Seasonal look" }),
      el("p", { class: "muted", style: "margin:0", text: "Changes the shop's colours and decorations for the season. Tap Preview to see a look before choosing it; save to make it live." }),
      grid,
      el("label", { class: "field" }, el("span", { text: "Seasonal message (optional)" }),
        el("input", { type: "text", maxlength: 120, placeholder: "🎄 Order by Dec 18 for delivery before Christmas", value: (d.season && d.season.message) || "", oninput: (e) => { ss().message = e.target.value; dirty(); } }),
        el("small", { text: "Shown above the headline while a seasonal look is on. Leave empty for none." })));
  }

  // Background music: pick one of the free piano pieces that come with the site (site/music/library/),
  // or upload your own track (site/music/). The shop plays the chosen one softly by default.
  const MUSIC_LIBRARY = [
    ["music/library/morning-light.mp3", "Morning Light", "Gentle and bright, flowing piano. 2 min."],
    ["music/library/snowy-window.mp3", "Snowy Window", "Calm and a little wistful, good for winter. 2½ min."],
    ["music/library/paper-lanterns.mp3", "Paper Lanterns", "A light, sweet little waltz. 1½ min."],
    ["music/library/quiet-garden.mp3", "Quiet Garden", "Slow, spacious and peaceful. 2½ min."],
  ];
  function musicCard(d, dirty) {
    const mu = () => (d.music = d.music && typeof d.music === "object" ? d.music : { enabled: false, file: "" });
    const cur = () => (d.music && d.music.file) || "";
    let uploaded = cur() && !cur().startsWith("music/library/") ? cur() : (d.music && d.music.uploaded) || "";
    const player = new Audio(); player.preload = "none"; player.volume = 0.6;
    let playing = null;
    const playBtns = [];
    const preview = (file, btn) => {
      if (playing === file) { player.pause(); playing = null; playBtns.forEach((b) => (b.textContent = "▶ Listen")); return; }
      player.src = `../${file}`; player.currentTime = 0; player.play().catch(() => toast("Couldn't play that track here.", "err"));
      playing = file; playBtns.forEach((b) => (b.textContent = "▶ Listen")); btn.textContent = "❚❚ Stop";
    };
    const list = el("div", { class: "music-pick" });
    const option = (file, label, sub) => {
      const btn = el("button", { type: "button", class: "link", onclick: (e) => { e.preventDefault(); preview(file, btn); } }, "▶ Listen");
      playBtns.push(btn);
      return el("label", { class: "music-opt" },
        el("input", { type: "radio", name: "music-track", value: file, checked: cur() === file, onchange: () => { mu().file = file; if (!mu().enabled) { mu().enabled = true; sw.checked = true; } dirty(); } }),
        el("span", {}, el("b", { text: label }), el("small", { text: sub })), btn);
    };
    const draw = () => {
      list.replaceChildren(...MUSIC_LIBRARY.map(([f, l, sub]) => option(f, l, sub)),
        ...(uploaded ? [option(uploaded, "Your uploaded track", uploaded.replace(/^music\//, ""))] : []));
    };
    const status = el("small", { class: "muted" });
    const pick = el("input", { type: "file", accept: "audio/mpeg,audio/mp4,audio/x-m4a,audio/aac,.mp3,.m4a,.aac", hidden: true, onchange: async (e) => {
      const f = e.target.files && e.target.files[0];
      e.target.value = "";
      if (!f) return;
      if (f.size > 15 * 1024 * 1024) { toast("That file is over 15 MB. Please use a shorter or smaller MP3.", "err"); return; }
      const ext = (f.name.match(/\.(mp3|m4a|aac)$/i) || [".mp3", "mp3"])[1].toLowerCase();
      const file = `music/background-${Date.now().toString(36)}.${ext}`;
      status.textContent = "Uploading…";
      try {
        await putFile(`site/${file}`, await blobToB64(f), "Admin: upload background music");
        uploaded = file; mu().file = file; mu().uploaded = file; mu().enabled = true; sw.checked = true;
        draw();
        status.textContent = "Uploaded and selected. Save settings to put it on the shop.";
        dirty();
      } catch (err) { status.textContent = ""; toast(`Upload failed: ${err.message || err}`, "err"); }
    } });
    const sw = el("input", { type: "checkbox", checked: Boolean(d.music && d.music.enabled && d.music.file), onchange: (e) => { mu().enabled = e.target.checked; if (e.target.checked && !mu().file) { mu().file = MUSIC_LIBRARY[0][0]; draw(); } dirty(); } });
    draw();
    return el("section", { class: "card", style: "--i:1" }, el("h2", { text: "Background music" }),
      el("p", { class: "muted", style: "margin:0", text: "Plays softly on a loop when someone opens the shop (phones start it at their first tap). Visitors can turn it off with the small music button at the top. Pick a free piano piece below, or upload your own." }),
      el("label", { class: "switch" }, sw, el("span", { text: "Play music on the shop" })),
      list,
      el("div", { style: "display:flex;gap:8px;flex-wrap:wrap;align-items:center" },
        el("button", { class: "btn light", onclick: () => pick.click() }, "Upload your own track (MP3)"), status, pick),
      el("small", { class: "muted", text: "The four piano pieces are original and free to use on this shop. For your own uploads, use only music you made or have a licence for." }));
  }

  // GST/HST: charged on Canadian orders (items + delivery) at the buyer's province rate. Needs the business's
  // GST/HST number, which goes on every receipt.
  function taxCard(d, dirty) {
    const t = () => (d.tax = d.tax && typeof d.tax === "object" ? d.tax : { enabled: false, number: "" });
    const numRow = el("label", { class: "field", hidden: !(d.tax && d.tax.enabled) },
      el("span", { text: "GST/HST registration number" }),
      el("input", { type: "text", placeholder: "742661564 RT0001", value: (d.tax && d.tax.number) || "", oninput: (e) => { t().number = e.target.value; dirty(); } }),
      el("small", { text: "Your 9-digit business number + RT0001, from CRA My Business Account. It's printed on every receipt." }));
    return el("section", { class: "card", style: "--i:1" }, el("h2", { text: "GST/HST" }),
      el("p", { class: "muted", style: "margin:0", text: "Charged on orders delivered in Canada, on the items and the delivery: 13% HST in Ontario, 14% in Nova Scotia, 15% in New Brunswick, Newfoundland and Labrador and PEI, and 5% GST everywhere else. Orders to the USA and India have no Canadian tax." }),
      el("label", { class: "switch" }, el("input", { type: "checkbox", checked: Boolean(d.tax && d.tax.enabled), onchange: (e) => { t().enabled = e.target.checked; numRow.hidden = !e.target.checked; dirty(); } }), el("span", { text: "Charge GST/HST on Canadian orders" })),
      numRow);
  }

  function etransferCard(d, dirty) {
    const et = () => (d.etransfer = d.etransfer || { enabled: false, email: "" });
    const emailRow = el("label", { class: "field", hidden: !(d.etransfer && d.etransfer.enabled) },
      el("span", { text: "e-Transfer email" }),
      el("input", { type: "email", placeholder: "sruthiarts444@gmail.com", value: (d.etransfer && d.etransfer.email) || "", oninput: (e) => { et().email = e.target.value.trim(); dirty(); } }),
      el("small", { text: "The email your bank account receives e-Transfers on. Turn on Autodeposit for it in online banking so money goes straight in." }));
    return el("section", { class: "card", style: "--i:1" }, el("h2", { text: "Interac e-Transfer (Canada)" }),
      el("p", { class: "muted", style: "margin:0", text: "Canadian buyers can also choose to pay by e-Transfer from their bank, with no fees. You mark e-Transfer orders paid when the money arrives." }),
      el("label", { class: "switch" }, el("input", { type: "checkbox", checked: Boolean(d.etransfer && d.etransfer.enabled), onchange: (e) => { et().enabled = e.target.checked; emailRow.hidden = !e.target.checked; dirty(); } }), el("span", { text: "Offer Interac e-Transfer to Canadian buyers" })),
      emailRow);
  }

  // ---------- boot ----------
  (async function boot() {
    try { S.site = (await (await fetch("../data/shop.json", { cache: "no-cache" })).json()).artist || {}; } catch { S.site = {}; }
    let saved = "";
    try { saved = localStorage.getItem(TOKEN_KEY) || ""; } catch {}
    if (saved) { app.replaceChildren(skeleton()); await signIn(saved, null); if (!S.user) renderLogin("Please log in again."); }
    else renderLogin();
  })();
  window.addEventListener("beforeunload", (e) => { if (S.dirty) { e.preventDefault(); e.returnValue = ""; } });
})();
