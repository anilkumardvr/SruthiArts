import * as React from "react";
import { type Artist, api, validCheckoutApi } from "@/lib/shop";

// Prices are set and charged in CAD. Visitors from India see them in INR and from the USA in USD, converted at
// today's rate from the checkout server (/api/locale). Cart, checkout and bids stay in CAD, with an "≈" estimate.
export type DisplayCurrency = "CAD" | "USD" | "INR";
export const DISPLAY_CURRENCIES: { id: DisplayCurrency; label: string }[] = [
  { id: "CAD", label: "CAD · Canadian dollar" },
  { id: "USD", label: "USD · US dollar" },
  { id: "INR", label: "INR · Indian rupee" },
];
const BY_COUNTRY: Record<string, DisplayCurrency> = { IN: "INR", US: "USD", CA: "CAD" };
const PICK_KEY = "sruthiarts.currency"; // the visitor's own choice, if they switched
const LOCALE_KEY = "sruthiarts.locale"; // { at, country, rates } for this browser session
const LOCALE_TTL = 3 * 3600 * 1000;

type Locale = { country: string; rates: Record<DisplayCurrency, number> | null };
const read = <T,>(store: Storage, key: string): T | null => { try { return JSON.parse(store.getItem(key) || "null"); } catch { return null; } };

const whole: Record<DisplayCurrency, Intl.NumberFormat> = {
  CAD: new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD", maximumFractionDigits: 0 }),
  USD: new Intl.NumberFormat("en-CA", { style: "currency", currency: "USD", maximumFractionDigits: 0 }), // "US$45"
  INR: new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }), // "₹4,156"
};
const usdCents = new Intl.NumberFormat("en-CA", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 }); // "US$0.69"
// Rupees to the exact rupee (₹1 = 63.94 → ₹64). US dollars to the cent under US$20, whole dollars above.
const round = (cur: DisplayCurrency, n: number) => (cur === "USD" && n < 20 ? Math.round(n * 100) / 100 : Math.round(n));
const fmt = (cur: DisplayCurrency, n: number) => (cur === "USD" && n < 20 ? usdCents : whole[cur]).format(n);

export function useVisitorCurrency(a: Artist) {
  const base = (a.currency || "CAD").toUpperCase();
  const [locale, setLocale] = React.useState<Locale | null>(() => {
    const kept = read<Locale & { at: number }>(sessionStorage, LOCALE_KEY);
    return kept && Date.now() - kept.at < LOCALE_TTL ? kept : null;
  });
  const [picked, setPicked] = React.useState<DisplayCurrency | null>(() => {
    const v = read<string>(localStorage, PICK_KEY);
    return v === "CAD" || v === "USD" || v === "INR" ? v : null;
  });
  React.useEffect(() => {
    if (locale || base !== "CAD" || !validCheckoutApi(a)) return;
    let gone = false;
    fetch(api(a, "/api/locale"))
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (gone || !d) return;
        const next: Locale = { country: String(d.country || ""), rates: d.rates && d.rates.USD > 0 && d.rates.INR > 0 ? d.rates : null };
        setLocale(next);
        try { sessionStorage.setItem(LOCALE_KEY, JSON.stringify({ ...next, at: Date.now() })); } catch { /* private mode */ }
      })
      .catch(() => { /* stay in CAD */ });
    return () => { gone = true; };
  }, [a, base, locale]);

  const rates = base === "CAD" ? locale?.rates || null : null;
  const wanted: DisplayCurrency = picked || BY_COUNTRY[locale?.country || ""] || "CAD";
  const display: DisplayCurrency = rates ? wanted : "CAD"; // no rates (or a non-CAD shop): show the real prices
  const choose = React.useCallback((c: DisplayCurrency) => {
    setPicked(c);
    try { localStorage.setItem(PICK_KEY, JSON.stringify(c)); } catch { /* private mode */ }
  }, []);
  return React.useMemo(() => {
    const convert = (n: number) => (display === "CAD" || !rates ? n : round(display, n * rates[display]));
    // Shop prices in the visitor's currency.
    const price = (n: number, money: (n: number) => string) => (display === "CAD" ? money(n) : fmt(display, convert(n)));
    // "≈ ₹3,980" beside a CAD amount, or "" for CAD visitors.
    const approx = (n: number) => (display === "CAD" ? "" : `≈ ${fmt(display, convert(n))}`);
    return { display, choose, canSwitch: Boolean(rates), price, approx, country: locale?.country || "" };
  }, [display, rates, choose, locale?.country]);
}
