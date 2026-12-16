// Seasonal looks for the shop. Sruthi picks one in the Studio (Settings → Seasonal look), or "auto" to follow the
// calendar in Toronto: December = Christmas, January–February = Winter, March–May = Spring, June–August = Summer,
// September–November = Autumn. Add ?season=summer (etc.) to the address to preview a look without changing it.
import * as React from "react";
import type { Artist } from "@/lib/shop";
import { useStore } from "@/store";

export type Season = "classic" | "christmas" | "winter" | "spring" | "summer" | "autumn";
export const SEASONS: Season[] = ["classic", "christmas", "winter", "spring", "summer", "autumn"];

export const autoSeason = (d = new Date()): Season => {
  const m = Number(d.toLocaleDateString("en-CA", { timeZone: "America/Toronto", month: "numeric" }));
  return m === 12 ? "christmas" : m <= 2 ? "winter" : m <= 5 ? "spring" : m <= 8 ? "summer" : "autumn";
};

export function resolveSeason(a: Artist): Season {
  try {
    const q = new URLSearchParams(location.search).get("season") as Season | null;
    if (q && SEASONS.includes(q)) return q;
  } catch { /* no location */ }
  const pick = (a.season && a.season.theme) || "classic";
  if (pick === "auto") return autoSeason();
  return SEASONS.includes(pick as Season) ? (pick as Season) : "classic";
}

export const seasonMessage = (a: Artist, s: Season) => (s !== "classic" && a.season && a.season.message ? String(a.season.message).trim() : "");

// Browser bar colour per look (phones tint the address bar with it).
const BAR: Record<Season, string> = { classic: "#fff4f6", christmas: "#fbf6f1", winter: "#f3f8fc", spring: "#fff6f8", summer: "#fffaf0", autumn: "#fdf6ee" };

export function useSeason(): Season {
  const { shop } = useStore();
  return React.useMemo(() => resolveSeason(shop.artist), [shop.artist]);
}

// Puts the look on <html data-season="…"> so the colours in index.css switch, and tints the phone's browser bar.
export function useApplySeason() {
  const s = useSeason();
  React.useEffect(() => {
    document.documentElement.dataset.season = s;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", BAR[s]);
  }, [s]);
  return s;
}

/** A short, cute line written above the artist doodle, one per season. */
export const GREETINGS: Record<Season, string> = {
  classic: "painted with love",
  christmas: "Merry Christmas!",
  winter: "Happy holidays & cozy wishes",
  spring: "Hello, spring!",
  summer: "Sunny days & happy hearts",
  autumn: "Hello, autumn!",
};
