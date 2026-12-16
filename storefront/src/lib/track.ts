// Shop insights for the Studio: counts page views, people online and carts with items in them.
// Anonymous: a random id kept in this browser, no names, emails or cookies. Sruthi's own devices are skipped once
// she has opened the Studio on them. Failures are ignored, so this can never get in the way of shopping.
import type { Artist } from "@/lib/shop";
import { api } from "@/lib/shop";

const VID_KEY = "sruthiarts.vid";
const SKIP_KEY = "sruthiarts.notrack";

function visitorId() {
  try {
    let v = localStorage.getItem(VID_KEY) || "";
    if (!/^[a-z0-9]{16,40}$/.test(v)) {
      const a = new Uint8Array(12);
      crypto.getRandomValues(a);
      v = Array.from(a, (b) => (b % 36).toString(36)).join("") + Date.now().toString(36);
      localStorage.setItem(VID_KEY, v);
    }
    return v;
  } catch {
    return "";
  }
}
const skip = () => {
  try { return localStorage.getItem(SKIP_KEY) === "1" || new URLSearchParams(location.search).has("test"); } catch { return false; }
};

type Item = { id: string; qty: number };
export function track(a: Artist, type: "view" | "ping" | "cart", items?: Item[]) {
  if (!a.checkoutApi || skip()) return;
  const vid = visitorId();
  if (!vid) return;
  fetch(api(a, "/api/track"), {
    method: "POST", keepalive: true, headers: { "content-type": "application/json" },
    body: JSON.stringify({ type, vid, ...(items ? { items: items.map(({ id, qty }) => ({ id, qty })) } : {}) }),
  }).catch(() => {});
}
