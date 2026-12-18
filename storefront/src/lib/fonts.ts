import * as React from "react";
import type { Artist } from "@/lib/shop";

// Fonts Sruthi can pick in Studio → Settings → Fonts. Keep in step with FONTS in site/admin/admin.js.
// "q" is the Google Fonts family query; the default of each list is already loaded by index.html.
export type FontChoice = { id: string; label: string; stack: string; q: string };

export const HEADING_FONTS: FontChoice[] = [
  { id: "playfair", label: "Playfair Display", stack: '"Playfair Display", "Iowan Old Style", Georgia, serif', q: "Playfair+Display:ital,wght@0,400;0,500;0,600;1,400;1,500" },
  { id: "cormorant", label: "Cormorant Garamond", stack: '"Cormorant Garamond", Georgia, serif', q: "Cormorant+Garamond:ital,wght@0,400;0,500;0,600;1,400;1,500" },
  { id: "lora", label: "Lora", stack: "Lora, Georgia, serif", q: "Lora:ital,wght@0,400;0,500;0,600;1,400;1,500" },
  { id: "libre-baskerville", label: "Libre Baskerville", stack: '"Libre Baskerville", Baskerville, Georgia, serif', q: "Libre+Baskerville:ital,wght@0,400;0,700;1,400" },
  { id: "dm-serif", label: "DM Serif Display", stack: '"DM Serif Display", Georgia, serif', q: "DM+Serif+Display:ital@0;1" },
  { id: "fraunces", label: "Fraunces", stack: "Fraunces, Georgia, serif", q: "Fraunces:ital,wght@0,400;0,500;0,600;1,400;1,500" },
  { id: "marcellus", label: "Marcellus", stack: "Marcellus, Georgia, serif", q: "Marcellus" },
  { id: "montserrat", label: "Montserrat", stack: 'Montserrat, ui-sans-serif, system-ui, sans-serif', q: "Montserrat:ital,wght@0,400;0,500;0,600;1,400;1,500" },
];

export const LOGO_FONTS: FontChoice[] = [
  { id: "italiana", label: "Italiana", stack: '"Italiana", "Playfair Display", Georgia, serif', q: "Italiana" },
  { id: "cinzel", label: "Cinzel", stack: "Cinzel, Georgia, serif", q: "Cinzel:wght@400;500" },
  { id: "marcellus", label: "Marcellus", stack: "Marcellus, Georgia, serif", q: "Marcellus" },
  { id: "cormorant", label: "Cormorant Garamond", stack: '"Cormorant Garamond", Georgia, serif', q: "Cormorant+Garamond:wght@500;600" },
  { id: "playfair", label: "Playfair Display", stack: '"Playfair Display", Georgia, serif', q: "Playfair+Display:wght@400;500" },
  { id: "tenor-sans", label: "Tenor Sans", stack: '"Tenor Sans", ui-sans-serif, sans-serif', q: "Tenor+Sans" },
  { id: "josefin", label: "Josefin Sans", stack: '"Josefin Sans", ui-sans-serif, sans-serif', q: "Josefin+Sans:wght@300;400;500" },
  { id: "forum", label: "Forum", stack: "Forum, Georgia, serif", q: "Forum" },
];

const pick = (list: FontChoice[], id?: string) => list.find((f) => f.id === id) || list[0];

// Loads the chosen fonts (if not the defaults) and points the site's heading and logo fonts at them.
export function useApplyFonts(a: Artist) {
  const heading = pick(HEADING_FONTS, a.fonts?.headings);
  const logo = pick(LOGO_FONTS, a.fonts?.logo);
  React.useEffect(() => {
    const root = document.documentElement;
    const extra = [heading !== HEADING_FONTS[0] && heading.q, logo !== LOGO_FONTS[0] && logo.q].filter(Boolean);
    let link: HTMLLinkElement | null = null;
    if (extra.length) {
      link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = `https://fonts.googleapis.com/css2?${extra.map((q) => `family=${q}`).join("&")}&display=swap`;
      document.head.append(link);
    }
    root.style.setProperty("--site-display", heading.stack);
    root.style.setProperty("--site-wordmark", logo.stack);
    root.dataset.logoFont = logo.id;
    return () => { link?.remove(); };
  }, [heading, logo]);
}
