import * as React from "react";
import { Copy as CopyIcon } from "lucide-react";

import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Badge } from "@/components/ui/badge";
import { FadeImage } from "@/components/fade-image";
import { cardsOf, categoriesOf, groupKey, isBestseller, igHandle, igUrl, isAuction, isSold, limitText, photosOf, reduceMotion, sharesStock, siblingsOf, spec, stockLabel, swatchOf } from "@/lib/shop";
import { cn } from "@/lib/utils";
import { useStore } from "@/store";
import { recordLaunch } from "@/lib/launch";
import { DISPLAY_CURRENCIES } from "@/lib/currency";

// "Prices in Indian rupees (approx.)" with a switcher, shown when prices are converted or can be.
const CURRENCY_NAMES = { CAD: "Canadian dollars", USD: "US dollars", INR: "Indian rupees" } as const;
function CurrencyNote() {
  const { display, chooseCurrency, canSwitchCurrency } = useStore();
  if (!canSwitchCurrency) return null;
  return (
    <p className="text-muted-foreground mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm">
      <span>Prices in</span>
      <select
        aria-label="Show prices in"
        value={display}
        onChange={(e) => chooseCurrency(e.target.value as typeof display)}
        className="text-foreground focus-visible:ring-ring/50 rounded-full border bg-transparent px-2.5 py-0.5 text-sm font-medium outline-none focus-visible:ring-[3px]"
      >
        {DISPLAY_CURRENCIES.map((c) => <option key={c.id} value={c.id}>{c.id}</option>)}
      </select>
      {display !== "CAD" && <span className="basis-full text-xs">Approx. {CURRENCY_NAMES[display]}. You’re charged in CAD at checkout.</span>}
    </p>
  );
}

export function Gallery() {
  const { shop, price, openPiece } = useStore();
  const [filter, setFilter] = React.useState("all");
  // Auction pieces are shown in the Auctions section instead.
  // A design in several colours is one card (see cardsOf).
  const ps = (() => {
    const cards = cardsOf(shop.paintings.filter((p) => !isAuction(p)));
    const top = (p: (typeof cards)[number]) => (isBestseller(shop.paintings, p) && !siblingsOf(shop.paintings, p).every(isSold) ? 0 : 1);
    return cards.map((p, i) => ({ p, i })).sort((a, b) => top(a.p) - top(b.p) || a.i - b.i).map((x) => x.p); // bestsellers first
  })();
  const count = (id: string) => (id === "all" ? ps.length : ps.filter((p) => p.category === id).length);
  // "All" plus every category that has something in it; an empty category's button is hidden.
  const categories = [{ id: "all", label: "All" }, ...categoriesOf(shop.artist).filter((c) => count(c.id) > 0)];
  React.useEffect(() => { if (filter !== "all" && !count(filter)) setFilter("all"); }); // its last piece was removed
  // "See them in the shop" in Sruthi's works picks a category.
  React.useEffect(() => {
    const pick = (e: Event) => { const c = (e as CustomEvent<string>).detail; if (typeof c === "string") setFilter(c); };
    addEventListener("sruthiarts:filter", pick);
    return () => removeEventListener("sruthiarts:filter", pick);
  }, []);
  const list = ps.map((p) => ({ p, idx: shop.paintings.indexOf(p) })).filter(({ p }) => filter === "all" || p.category === filter);
  const ig = igHandle(shop.artist);

  // Framed pieces lean toward the cursor.
  const lean = (e: React.PointerEvent<HTMLElement>) => {
    if (reduceMotion() || e.pointerType !== "mouse") return;
    const f = e.currentTarget;
    const r = f.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
    f.style.transform = `perspective(700px) translateY(-4px) rotateY(${x * 7}deg) rotateX(${-y * 7}deg)`;
  };

  return (
    <section id="gallery" aria-labelledby="gallery-title" className="mx-auto max-w-[1180px] scroll-mt-16 py-6">
      <div className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 id="gallery-title" className="text-[2.2rem] leading-none">Shop</h2>
          <CurrencyNote />
        </div>
        <ToggleGroup
          type="single"
          value={filter}
          onValueChange={(v) => v && setFilter(v)}
          aria-label="Filter by category"
          variant="outline"
          className="no-scrollbar -mx-4 w-auto max-w-[100vw] overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0"
        >
          {categories.map((c) => (
            <ToggleGroupItem
              key={c.id}
              value={c.id}
              onClick={(e) => e.currentTarget.scrollIntoView({ inline: "center", block: "nearest", behavior: reduceMotion() ? "auto" : "smooth" })}
              className="group gap-1.5"
            >
              {c.label}
              <span className="bg-secondary text-secondary-foreground group-data-[state=on]:bg-primary-foreground/20 group-data-[state=on]:text-primary-foreground rounded-full px-1.5 text-[11px] leading-[18px] tabular-nums">{count(c.id)}</span>
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>

      {filter !== "all" && limitText(shop.artist, filter) && <p className="bg-secondary/60 mb-6 rounded-xl px-4 py-2.5 text-sm">{limitText(shop.artist, filter)}</p>}

      <ul key={filter} aria-live="polite" className="grid grid-cols-2 gap-x-4 gap-y-8 sm:gap-x-7 sm:gap-y-12 md:grid-cols-3 lg:grid-cols-4">
        {!list.length && (
          <li className="text-muted-foreground col-span-full rounded-2xl border border-dashed p-10 text-center">
            <p>No {filter === "all" ? "pieces" : (categories.find((c) => c.id === filter)?.label || "pieces").toLowerCase()} listed right now.</p>
            {ig && <p className="mt-1"><a className="text-primary underline underline-offset-4" href={igUrl(shop.artist)} target="_blank" rel="noopener">Follow @{ig}</a> for new pieces, or message to ask about one.</p>}
          </li>
        )}
        {list.map(({ p, idx }, i) => {
          const members = groupKey(p) ? siblingsOf(shop.paintings, p) : [p];
          const many = members.length > 1;
          const sold = members.every(isSold);
          const n = photosOf(p).length;
          const name = many ? String(p.group).trim() : p.title;
          const prices = members.filter((m) => !isSold(m)).map((m) => m.price);
          const low = prices.length ? Math.min(...prices) : p.price;
          const hot = !sold && isBestseller(shop.paintings, p);
          const label = many && !sharesStock(shop.paintings, p) ? (sold ? "Sold out" : `${members.length} colours`) : stockLabel(p);
          return (
            <li key={p.id} className="card-in" style={{ "--i": Math.min(i, 12) } as React.CSSProperties}>
              <button type="button" onClick={(e) => { recordLaunch(e.currentTarget.querySelector("img")); openPiece(idx); }} aria-label={`View ${name}, ${label}`} className="group block w-full cursor-pointer text-left outline-none transition-transform duration-150 active:scale-[.97]">
                <div onPointerMove={lean} onPointerLeave={(e) => (e.currentTarget.style.transform = "")}
                  className={cn("frame relative rounded-sm group-focus-visible:ring-ring group-focus-visible:ring-[3px]", sold && "opacity-80 saturate-[.7]")}>
                  <FadeImage src={p.image} alt={p.alt || p.title} loading={i < 4 ? "eager" : "lazy"} width={800} height={1000} />
                  {n > 1 && (
                    <span title={`${n} photos`} className="bg-card/90 text-foreground absolute top-[9%] right-[9%] grid size-7 place-items-center rounded-full shadow-sm">
                      <CopyIcon className="size-3.5" aria-hidden="true" /><span className="sr-only">{n} photos</span>
                    </span>
                  )}
                  {hot && <span className="bestseller absolute top-[8%] left-[7%] inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9.5px] font-semibold tracking-[0.06em] sm:top-[9%] sm:left-[9%] sm:px-2.5 sm:py-1 sm:text-[11px] sm:tracking-[0.08em] text-white uppercase shadow-md">★ Bestseller</span>}
                  {sold && <span className="bg-plum/85 absolute top-[9%] left-[9%] rounded-full px-2.5 py-0.5 text-[11px] font-medium tracking-[0.12em] text-white uppercase">Sold</span>}
                </div>
              </button>
              <div className="mt-4 px-0.5">
                <h3 className="font-display text-[1.1rem] leading-snug sm:text-[1.2rem]">{name}</h3>
                {spec(p) && <p className="text-muted-foreground mt-0.5 text-[13px]">{spec(p)}</p>}
                {many && (
                  <ul aria-label={`Colours: ${members.map((m) => m.variant || m.title).join(", ")}`} className="mt-2 flex flex-wrap gap-1.5">
                    {members.map((m) => (
                      <li key={m.id}>
                        <button type="button" title={m.variant || m.title} aria-label={`${m.variant || m.title}${isSold(m) ? " (sold out)" : ""}`}
                          onClick={(e) => { recordLaunch(e.currentTarget.closest("li.card-in")?.querySelector(".frame img")); openPiece(shop.paintings.indexOf(m)); }}
                          className={cn("block size-4 rounded-full border border-black/15 shadow-[inset_0_0_0_1.5px_rgba(255,255,255,.6)] outline-none focus-visible:ring-[3px] focus-visible:ring-ring", isSold(m) && "opacity-35")}
                          style={{ background: swatchOf(m) }} />
                      </li>
                    ))}
                  </ul>
                )}
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-primary font-medium">{sold ? "—" : `${many && prices.some((x) => x !== low) ? "From " : ""}${price(low)}`}</span>
                  <Badge variant={sold ? "muted" : "success"}>{label}</Badge>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
