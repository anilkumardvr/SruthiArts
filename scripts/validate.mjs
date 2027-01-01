// Pre-deploy checks for the static site. Zero dependencies — runs on plain Node 20+.
// Run after scripts/build-data.mjs. Fails the build when shop data is malformed or a local file reference is broken.
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";

const SITE = new URL("../site/", import.meta.url).pathname;
const errors = [];
const warnings = [];
// Fallback when content/settings.json has no "categories" list.
const DEFAULT_CATEGORIES = ["ludo-boards", "clocks", "originals", "prints"];

// 1. Built shop data
let data;
try {
  data = JSON.parse(readFileSync(join(SITE, "data/shop.json"), "utf8"));
} catch (e) {
  errors.push(`data/shop.json is missing or not valid JSON — run node scripts/build-data.mjs first (${e.message})`);
}

if (data) {
  const cats = Array.isArray(data.artist && data.artist.categories) ? data.artist.categories : [];
  const CATEGORIES = cats.length ? cats.map((c) => c && c.id) : DEFAULT_CATEGORIES;
  const seen = new Set();
  cats.forEach((c, i) => {
    if (!c || typeof c.id !== "string" || !/^[a-z0-9-]+$/.test(c.id)) errors.push(`content/settings.json: categories[${i}].id must be lowercase letters, digits and dashes`);
    else if (seen.has(c.id)) errors.push(`content/settings.json: category "${c.id}" is listed twice`);
    else seen.add(c.id);
    if (!c || typeof c.label !== "string" || !c.label.trim()) errors.push(`content/settings.json: categories[${i}].label must not be empty`);
  });
  // medium, width and height are optional: stickers and keychains often have no canvas size.
  const required = { title: "string", category: "string", description: "string", price: "number", status: "string", image: "string", alt: "string" };
  (data.paintings || []).forEach((p) => {
    const where = `content/items/${p.id}.json`;
    for (const [k, t] of Object.entries(required)) {
      if (typeof p[k] !== t || (t === "string" && !p[k].trim())) errors.push(`${where}: "${k}" must be a non-empty ${t}`);
    }
    for (const k of ["width", "height"]) if (p[k] !== undefined && p[k] !== null && p[k] !== "" && !(typeof p[k] === "number" && p[k] > 0)) errors.push(`${where}: "${k}" must be a number above 0, or left out`);
    if (p.medium !== undefined && p.medium !== null && typeof p.medium !== "string") errors.push(`${where}: "medium" must be text, or left out`);
    if (!/^[a-z0-9-]+$/.test(p.id)) errors.push(`${where}: file name must be lowercase letters, digits and dashes (it becomes the item's link)`);
    if (!CATEGORIES.includes(p.category)) errors.push(`${where}: category must be one of ${CATEGORIES.join(", ")}`);
    if (p.status && !["available", "sold"].includes(p.status)) errors.push(`${where}: status must be "available" or "sold"`);
    for (const im of p.images || [p.image]) if (im && !existsSync(join(SITE, im))) errors.push(`${where}: photo not found at site/${im}`);
    if ((p.images || []).length > 10) warnings.push(`${where}: has ${p.images.length} photos; 10 or fewer keeps the page fast`);
    if (!Number.isInteger(p.quantity) || p.quantity < 0) errors.push(`${where}: quantity must be a whole number, 0 or more`);
    if (p.paypalLink && !/^https:\/\//.test(p.paypalLink)) errors.push(`${where}: paypalLink must start with https://`);
    if (p.framed && !existsSync(join(SITE, p.frameImage))) errors.push(`${where}: framed picture not found at site/${p.frameImage}`);
    if (p.stockWith !== undefined) {
      const holder = data.paintings.find((x) => x.id === p.stockWith);
      if (!holder || holder === p) errors.push(`${where}: stockWith must be the id of another item`);
      else if (holder.stockWith) errors.push(`${where}: stockWith points to ${holder.id}, which doesn't keep its own count`);
      else if (p.auction || holder.auction) errors.push(`${where}: a piece that shares its stock can't be auctioned`);
    }
    if (p.parcel !== undefined) {
      const pc = p.parcel;
      if (typeof pc !== "object" || pc === null) errors.push(`${where}: parcel must be an object like { "weight": 1200, "l": 35, "w": 35 } (grams, cm)`);
      else for (const k of ["weight", "l", "w", ...(pc.h === undefined ? [] : ["h"])]) if (!(Number.isFinite(Number(pc[k])) && Number(pc[k]) > 0)) errors.push(`${where}: parcel.${k} must be a number above 0`);
    }
    if (p.options !== undefined && (!Array.isArray(p.options) || p.options.some((o) => !o || typeof o.name !== "string" || !o.name.trim() || !Array.isArray(o.choices) || !o.choices.length))) errors.push(`${where}: options should be a list of { name, choices }`);
    if (p.group !== undefined && (typeof p.group !== "string" || !p.group.trim())) errors.push(`${where}: group should be the design's name`);
    if (p.swatch !== undefined && !/^#[0-9a-f]{3,8}$/i.test(String(p.swatch))) errors.push(`${where}: swatch should be a colour like #bcdccf`);
    if (p.parcel && p.parcel.kind !== undefined && p.parcel.kind !== "envelope") errors.push(`${where}: parcel.kind can only be "envelope" (or left out for a box)`);
    if (p.hsCode !== undefined && !/^\d{6,10}$/.test(String(p.hsCode).replace(/\D/g, ""))) errors.push(`${where}: hsCode should be 6 to 10 digits, like 9701.91.0000`);
    if (p.shipping !== undefined) {
      if (typeof p.shipping !== "object" || p.shipping === null) errors.push(`${where}: shipping must be an object like { "CA": 15, "US": 25, "IN": 30 }`);
      else for (const [k, v] of Object.entries(p.shipping)) {
        if (!["CA", "US", "IN"].includes(k)) errors.push(`${where}: shipping.${k} — only CA, US and IN are used`);
        else if (!(Number.isFinite(Number(v)) && Number(v) >= 0)) errors.push(`${where}: shipping.${k} must be a number, 0 or more`);
      }
    }
    if (p.auction) {
      const a = p.auction;
      if (!(Number(a.start) > 0)) errors.push(`${where}: auction.start must be a number above 0`);
      if (!(Number(a.increment) > 0)) errors.push(`${where}: auction.increment must be a number above 0`);
      if (!Number.isFinite(Date.parse(a.endsAt))) errors.push(`${where}: auction.endsAt must be a date and time, e.g. 2026-10-05T18:00:00Z`);
      if (a.reserve !== undefined) errors.push(`${where}: auction.reserve must not be in the public shop data`);
    }
  });
  if (!(data.paintings || []).length) warnings.push("content/items is empty — the shop will show no items");

  const a = data.artist || {};
  if (a.instagram && !/^@?[A-Za-z0-9._]{1,30}$/.test(a.instagram)) errors.push(`content/settings.json: instagram "${a.instagram}" should be just the username, e.g. sruthi_artss`);
  if (a.paypal && /\s/.test(a.paypal)) errors.push(`content/settings.json: paypal "${a.paypal}" should be just the PayPal.me username`);
  const squareOn = Boolean(a.square && a.square.enabled === true);
  if (!a.email && !a.instagram) warnings.push("content/settings.json: email and instagram are both empty — visitors have no way to get in touch");
  if (a.checkoutApi && !/^https:\/\/[^\s/]+/.test(a.checkoutApi)) errors.push(`content/settings.json: checkoutApi "${a.checkoutApi}" must be an https:// address`);
  if (a.checkoutApi && !squareOn && !a.paypal && !a.paypalClientId) warnings.push("content/settings.json: checkoutApi is set but Square is off and there is no PayPal — checkout stays off");
  if (a.shipping !== undefined) {
    if (typeof a.shipping !== "object" || a.shipping === null) errors.push("content/settings.json: shipping must be an object with CA, US and intl fees");
    else for (const k of ["CA", "US", "intl"]) if (a.shipping[k] !== undefined && !(Number.isFinite(Number(a.shipping[k])) && Number(a.shipping[k]) >= 0)) errors.push(`content/settings.json: shipping.${k} must be a number, 0 or more`);
  }
  if (a.music !== undefined) {
    if (typeof a.music !== "object" || a.music === null) errors.push("content/settings.json: music must be { enabled, file }");
    else if (a.music.file && !/^music\/(library\/)?[A-Za-z0-9._-]+\.(mp3|m4a|aac)$/.test(a.music.file)) errors.push("content/settings.json: music.file must be a file in site/music/");
    else if (a.music.file && !existsSync(`site/${a.music.file}`)) errors.push(`content/settings.json: music file site/${a.music.file} is missing`);
  }
  if (a.limits !== undefined) {
    if (typeof a.limits !== "object" || a.limits === null || Array.isArray(a.limits)) errors.push('content/settings.json: limits must be an object like { "clocks": 2 }');
    else for (const [k, v] of Object.entries(a.limits)) {
      if (!CATEGORIES.includes(k)) errors.push(`content/settings.json: limits.${k} is not one of the shop's categories`);
      if (!Number.isInteger(v) || v < 1) errors.push(`content/settings.json: limits.${k} must be a whole number, 1 or more`);
    }
  }
  if (a.season !== undefined) {
    if (typeof a.season !== "object" || a.season === null) errors.push("content/settings.json: season must be { theme, message }");
    else if (!["auto", "classic", "christmas", "winter", "spring", "summer", "autumn"].includes(a.season.theme)) errors.push("content/settings.json: season.theme must be auto, classic, christmas, winter, spring, summer or autumn");
  }
  if (a.tax !== undefined) {
    if (typeof a.tax !== "object" || a.tax === null) errors.push("content/settings.json: tax must be { enabled, number }");
    else if (a.tax.enabled && !/^\d{9} ?RT ?\d{4}$/i.test(String(a.tax.number || "").trim())) errors.push("content/settings.json: tax.enabled needs tax.number, the GST/HST number like 123456789 RT0001");
  }
  if (a.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(a.email)) errors.push(`content/settings.json: email "${a.email}" is not a valid address`);
  if (a.square !== undefined && (typeof a.square !== "object" || a.square === null)) errors.push("content/settings.json: square must be { enabled }");
  if (a.square && a.square.enabled === true && !["CAD", "USD"].includes(a.currency || "CAD")) errors.push("content/settings.json: Square checkout needs the currency to be CAD or USD");
  if (a.etransfer !== undefined) {
    const et = a.etransfer;
    if (typeof et !== "object" || et === null) errors.push("content/settings.json: etransfer must be { enabled, email }");
    else if (et.enabled === true && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(et.email || ""))) errors.push("content/settings.json: etransfer.email must be a valid address when e-Transfer is on");
    else if (et.enabled === true && (a.currency || "CAD") !== "CAD") errors.push("content/settings.json: Interac e-Transfer needs the currency to be CAD");
  }

  // Fonts picked in Studio → Settings → Fonts (unknown names just fall back to the defaults on the shop).
  const HEADING_FONT_IDS = ["playfair", "cormorant", "lora", "libre-baskerville", "dm-serif", "fraunces", "marcellus", "montserrat"];
  const LOGO_FONT_IDS = ["italiana", "cinzel", "marcellus", "cormorant", "playfair", "tenor-sans", "josefin", "forum"];
  const fonts = (data.artist && data.artist.fonts) || {};
  if (fonts.headings && !HEADING_FONT_IDS.includes(fonts.headings)) warnings.push(`content/settings.json: unknown headings font "${fonts.headings}" (the shop uses Playfair Display)`);
  if (fonts.logo && !LOGO_FONT_IDS.includes(fonts.logo)) warnings.push(`content/settings.json: unknown logo font "${fonts.logo}" (the shop uses Italiana)`);

  const pg = data.pages || {};
  for (const key of ["hero.title", "about.heading", "buy.heading", "contact.heading"]) {
    const v = key.split(".").reduce((o, k) => (o == null ? o : o[k]), pg);
    if (typeof v !== "string" || !v.trim()) errors.push(`content/pages.json: "${key}" must not be empty`);
  }
  if (pg.about && pg.about.photo && !existsSync(join(SITE, pg.about.photo))) errors.push(`content/pages.json: about photo not found at site/${pg.about.photo}`);

  const workPhotos = ((pg.works && Array.isArray(pg.works.items)) ? pg.works.items : []).flatMap((w) => (w && Array.isArray(w.media) ? w.media : w && w.photo ? [w.photo] : [])).filter(Boolean);
  for (const ph of workPhotos) if (!existsSync(join(SITE, ph))) errors.push(`content/pages.json: works photo or video not found at site/${ph}`);

  // Unused images are harmless but usually a mistake
  const used = new Set([...(data.paintings || []).flatMap((p) => [...(p.images || [p.image]), p.frameImage]), pg.about && pg.about.photo, ...workPhotos].filter(Boolean));
  for (const f of readdirSync(join(SITE, "images/paintings"))) {
    if (!used.has(`images/paintings/${f}`)) warnings.push(`images/paintings/${f} is not used on the page`);
  }
}

// 2. Local src/href references in HTML files resolve
for (const file of readdirSync(SITE).filter((f) => f.endsWith(".html"))) {
  const html = readFileSync(join(SITE, file), "utf8");
  for (const [, ref] of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
    if (/^(https?:|mailto:|#|\/|data:)/.test(ref)) continue;
    if (!existsSync(join(SITE, dirname(file), ref.split(/[?#]/)[0]))) errors.push(`${file}: broken reference "${ref}"`);
  }
  if (!/<title>[^<]+<\/title>/.test(html)) errors.push(`${file}: missing <title>`);
  if (!/<html lang="/.test(html)) errors.push(`${file}: missing lang attribute on <html>`);
}

// 3. Security: nothing that shouldn't be public ends up in the published site.
//    Everything under site/ is served on www.sruthiarts.com, on the same origin as the Studio login.
{
  const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(join(dir, d.name)) : [join(dir, d.name)]));
  const files = walk(SITE).map((f) => f.slice(SITE.length));
  const blocked = /(^|\/)(\.env.*|.*\.env$|\.git(\/|$)|.*\.(db|sqlite3?|sql|pem|key|p12|pfx|bak|log)$|appsettings.*\.json$|\.dev\.vars$|id_rsa.*|.*secret.*)/i;
  for (const f of files) if (blocked.test(f)) errors.push(`site/${f}: this kind of file must never be published (secrets, databases, backups or keys)`);
  // Photos must be real images. An SVG can contain scripts, which would run on the shop's own address.
  // Videos for Sruthi's works cards (uploaded in Studio → Page) live in videos/.
  for (const f of files.filter((f) => f.startsWith("videos/"))) {
    if (!/\.(mp4|webm|mov|m4v)$/i.test(f)) errors.push(`site/${f}: only video files (MP4, WebM, MOV) belong in videos/`);
  }
  for (const f of files.filter((f) => f.startsWith("images/"))) {
    if (!/\.(jpe?g|png|webp|gif|avif|svg)$/i.test(f)) errors.push(`site/${f}: only photo files belong in images/`);
    if (/\.svg$/i.test(f)) {
      const svg = readFileSync(join(SITE, f), "utf8");
      if (/<script|\son[a-z]+\s*=|javascript:|<foreignObject|<iframe|<embed|<object|xlink:href\s*=\s*["']https?:/i.test(svg)) errors.push(`site/${f}: SVG contains scripts, event handlers or external links`);
    }
  }
  // Text files shipped with the site must not contain anything that looks like a secret key or token.
  const secret = /(ghp_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,}|gho_[A-Za-z0-9]{30,}|re_[A-Za-z0-9]{8,}_[A-Za-z0-9]{8,}|AKIA[0-9A-Z]{16}|sk_live_[0-9a-zA-Z]{20,}|-----BEGIN [A-Z ]*PRIVATE KEY|EAA[A-Za-z0-9]{60,})/;
  for (const f of files.filter((f) => /\.(html|js|mjs|css|json|yml|yaml|txt|md|svg)$/i.test(f))) {
    if (secret.test(readFileSync(join(SITE, f), "utf8"))) errors.push(`site/${f}: looks like it contains a secret key or token — remove it and replace (revoke) the key`);
  }
}

// The shop page's security policy must let payments through: the buyer's bank check (any bank's address) and Google Pay.
{
  const html = readFileSync(new URL("../storefront/index.html", import.meta.url), "utf8");
  const csp = (html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/) || [])[1] || "";
  const allows = (name, source) => csp.split(";").map((d) => d.trim().split(/\s+/)).some(([n, ...v]) => n === name && v.includes(source));
  for (const [name, source, why] of [
    ["frame-src", "https:", "the buyer's bank can't show its OTP page, so many cards (nearly all Indian ones) can't pay"],
    ["form-action", "https:", "Square can't send the buyer to their bank's OTP page, so many cards can't pay"],
    ["connect-src", "https://google.com", "Google Pay won't start in Chrome"],
  ]) if (!allows(name, source)) errors.push(`storefront/index.html: the security policy's ${name} must include ${source} — without it ${why}`);
}

warnings.forEach((w) => console.log(`::warning::${w}`));
errors.forEach((e) => console.log(`::error::${e}`));
console.log(`\n${errors.length} error(s), ${warnings.length} warning(s)`);
process.exit(errors.length ? 1 : 0);
