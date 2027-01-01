import * as React from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Carousel, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious, type CarouselApi } from "@/components/ui/carousel";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { Separator } from "@/components/ui/separator";
import { FadeImage } from "@/components/fade-image";
import { FramedView } from "@/components/framed";
import { InstagramIcon, PayPalIcon } from "@/components/icons";
import { Stepper } from "@/components/stepper";
import { type Painting, optionsOf, cardsOf, groupKey, isBestseller, igHandle, igUrl, isAuction, isFramed, limitOf, limitText, isSold, mailto, paypalUrl, photosOf, sharesStock, siblingsOf, spec, stockLabel, stockOf, swatchOf } from "@/lib/shop";
import { cn } from "@/lib/utils";
import { useIsPhone } from "@/hooks/use-media-query";
import { useStore } from "@/store";
import { flyInto, magnifyBack, magnifyFrom } from "@/lib/launch";

// Swipe through this piece's photos first, then on to the next piece (like Instagram).
function Photos({ p, onStep }: { p: Painting; onStep: (d: number) => void }) {
  const photos = photosOf(p);
  const framed = isFramed(p); // the framed picture comes first, then the real photos
  const count = photos.length + (framed ? 1 : 0);
  const multi = count > 1;
  const [api, setApi] = React.useState<CarouselApi>();
  const [index, setIndex] = React.useState(0);
  const touch = React.useRef<{ x: number; y: number; at: number } | null>(null);
  // Fly the tapped card's photo into place; otherwise (next piece, another colour) the photos fade in softly.
  const first = React.useRef<HTMLImageElement>(null);
  const [flown, setFlown] = React.useState(false);
  const isPhone = useIsPhone(); // on laptops the whole post magnifies out of the card instead (see Viewer)
  React.useLayoutEffect(() => { if (isPhone && !framed && first.current && photos[0]) setFlown(flyInto(first.current, photos[0])); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  React.useEffect(() => {
    if (!api) return;
    const on = () => setIndex(api.selectedScrollSnap());
    on();
    api.on("select", on);
    return () => { api.off("select", on); };
  }, [api]);

  return (
    <div
      data-vaul-no-drag
      className={cn("bg-muted/60 relative", !flown && "piece-photos")}
      onTouchStart={(e) => { const t = e.touches[0]; touch.current = { x: t.clientX, y: t.clientY, at: index }; }}
      onTouchEnd={(e) => {
        const s = touch.current; touch.current = null;
        if (!s) return;
        const t = e.changedTouches[0], mx = t.clientX - s.x, my = t.clientY - s.y;
        if (Math.abs(mx) < 50 || Math.abs(mx) < Math.abs(my) * 1.5) return;
        const d = mx < 0 ? 1 : -1;
        if (!multi || (d > 0 && s.at === count - 1) || (d < 0 && s.at === 0)) onStep(d);
      }}
    >
      <Carousel setApi={setApi} opts={{ loop: false }} aria-label={`${p.title} photos`}>
        <CarouselContent className="ml-0">
          {framed && <CarouselItem key="framed" className="pl-0"><FramedView p={p} className="h-[min(56dvh,560px)] md:h-[min(78dvh,680px)]" /></CarouselItem>}
          {photos.map((src, k) => (
            <CarouselItem key={src} className="grid place-items-center pl-0">
              <FadeImage
                ref={k === 0 ? first : undefined}
                src={src}
                alt={photos.length > 1 ? `${p.alt || p.title} (photo ${k + 1} of ${photos.length})` : p.alt || p.title}
                className="h-[min(56dvh,560px)] w-full object-contain md:h-[min(78dvh,680px)]"
                draggable={false}
              />
            </CarouselItem>
          ))}
        </CarouselContent>
        {multi && (
          <>
            <CarouselPrevious className="bg-card/90 top-1/2 left-3 -translate-y-1/2 shadow-md disabled:opacity-0" />
            <CarouselNext className="bg-card/90 top-1/2 right-3 -translate-y-1/2 shadow-md disabled:opacity-0" />
          </>
        )}
      </Carousel>
      {multi && (
        <div className="absolute inset-x-0 bottom-3 flex justify-center gap-1.5">
          {Array.from({ length: count }, (_, k) => (
            <button
              key={k}
              type="button"
              aria-label={framed && k === 0 ? "In a frame" : `Photo ${k + 1 - (framed ? 1 : 0)} of ${photos.length}`}
              aria-current={k === index ? "true" : undefined}
              onClick={() => api?.scrollTo(k)}
              className={cn("h-2 rounded-full bg-card/80 shadow-sm transition-all", k === index ? "bg-primary w-5" : cn("w-2", framed && "bg-foreground/25"))}
            />
          ))}
        </div>
      )}
    </div>
  );
}

// Viewer buttons when the cart is on: quantity, Add to cart, Buy now.
function CartBlock({ p }: { p: Painting }) {
  const { shop, price, inCart, roomFor, addToCart, openCart } = useStore();
  const limited = limitText(shop.artist, p.category);
  const left = Math.min(stockOf(p), 20, limitOf(shop.artist, p.category));
  const [qty, setQty] = React.useState(1);
  const [added, setAdded] = React.useState(0);
  // Made-to-order choices (numbers style, numbers colour…): the first choice of each is picked to start.
  const options = optionsOf(p);
  const [opts, setOpts] = React.useState<Record<string, string>>(() => Object.fromEntries(options.map((o) => [o.name, o.choices[0]])));
  const chosen = options.length ? opts : undefined;
  const room = roomFor(p); // counts every colour sharing one stock, and the limit per customer
  return (
    <div className="space-y-3">
      {options.map((o) => (
        <div key={o.name}>
          <p className="text-sm"><span className="text-muted-foreground">{o.name}:</span> <b className="font-medium">{opts[o.name]}</b></p>
          <div role="radiogroup" aria-label={o.name} className="mt-2 flex flex-wrap gap-2">
            {o.choices.map((c) => {
              const on = opts[o.name] === c;
              return (
                <button key={c} type="button" role="radio" aria-checked={on} onClick={() => { setOpts((x) => ({ ...x, [o.name]: c })); setAdded(0); }}
                  className={cn("min-h-10 rounded-full border px-4 text-sm transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring",
                    on ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:border-primary/60")}>
                  {c}
                </button>
              );
            })}
          </div>
        </div>
      ))}
      {left > 1 && (
        <div className="flex items-center justify-between">
          <span className="text-muted-foreground text-sm">Quantity</span>
          <Stepper value={qty} min={1} max={left} onChange={setQty} label={p.title} />
        </div>
      )}
      <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
        <Button size="lg" disabled={room < 1} onClick={() => setAdded(addToCart(p, qty, chosen))}>
          {room < 1 ? (limited ? "Limit reached" : "All available are in your cart") : `Add to cart · ${price(p.price * Math.min(qty, room))}`}
        </Button>
        <Button size="lg" variant="outline" onClick={() => { const want = Math.min(qty, inCart(p.id) + Math.max(0, room)); if (inCart(p.id) < want) addToCart(p, want - inCart(p.id), chosen); openCart("details"); }}>
          Buy now
        </Button>
      </div>
      {limited && <p className="text-muted-foreground text-[13px]">{limited}</p>}
      {added > 0 && (
        <p role="status" className="text-success text-sm">
          Added {added} to your cart.{" "}
          <button type="button" className="text-primary font-medium underline underline-offset-4" onClick={() => openCart()}>View cart</button>
        </p>
      )}
    </div>
  );
}

function Actions({ p }: { p: Painting }) {
  const { shop, money, cartEnabled, closePiece } = useStore();
  const a = shop.artist;
  const ig = igHandle(a);
  const fine = "text-muted-foreground text-[13px] leading-relaxed";
  if (isAuction(p)) {
    return (
      <div className="grid gap-2">
        <Button size="lg" onClick={() => { closePiece(); setTimeout(() => dispatchEvent(new CustomEvent("open-auction", { detail: p.id })), 250); }}>Bid in the auction</Button>
        <p className={fine}>This piece is sold by timed auction to the highest bidder.</p>
      </div>
    );
  }
  if (isSold(p)) {
    return ig ? <p className={fine}>Love this one? <a className="text-primary underline underline-offset-4" href={igUrl(a)} target="_blank" rel="noopener">Message @{ig}</a> about similar pieces or a commission.</p> : null;
  }
  if (cartEnabled) {
    return (
      <div className="space-y-3">
        <CartBlock key={p.id} p={p} />
        {ig && <Button asChild variant="ghost" size="sm" className="text-primary"><a href={igUrl(a)} target="_blank" rel="noopener"><InstagramIcon /> Ask a question on Instagram</a></Button>}
      </div>
    );
  }
  const pp = paypalUrl(a, p);
  if (pp) {
    return (
      <div className="grid gap-2">
        <Button asChild size="lg" variant="paypal"><a href={pp} target="_blank" rel="noopener"><PayPalIcon /> Buy with PayPal · {money(p.price)}</a></Button>
        {ig && <Button asChild size="lg" variant="outline"><a href={igUrl(a)} target="_blank" rel="noopener"><InstagramIcon /> Ask a question on Instagram</a></Button>}
        <p className={fine}>{ig ? `After paying, message @${ig} with “${p.title}” and your address so Sruthi can arrange delivery.` : "After paying, Sruthi will contact you through PayPal to arrange delivery."}</p>
      </div>
    );
  }
  if (ig) {
    return (
      <div className="grid gap-2">
        <Button asChild size="lg"><a href={igUrl(a)} target="_blank" rel="noopener"><InstagramIcon /> Buy on Instagram</a></Button>
        <p className={fine}>Message @{ig} with “{p.title}” to reserve it.</p>
      </div>
    );
  }
  if (a.email) return <Button asChild size="lg"><a href={mailto(a, `Enquiry: ${p.title}`)}>Enquire about this piece</a></Button>;
  return null;
}

// Colour options for a design sold in several colours: tap a swatch to see that one.
function Colours({ p }: { p: Painting }) {
  const { shop, openPiece } = useStore();
  const members = groupKey(p) ? siblingsOf(shop.paintings, p) : [];
  if (members.length < 2) return null;
  return (
    <div>
      <p className="text-sm"><span className="text-muted-foreground">Colour:</span> <b className="font-medium">{p.variant || p.title}</b>{isSold(p) && <span className="text-muted-foreground"> · sold out</span>}</p>
      <div role="radiogroup" aria-label="Colour" className="mt-2.5 flex flex-wrap gap-2 sm:gap-2.5">
        {members.map((m) => {
          const on = m.id === p.id;
          return (
            <button key={m.id} type="button" role="radio" aria-checked={on} title={m.variant || m.title}
              aria-label={`${m.variant || m.title}${isSold(m) ? ", sold out" : ""}`}
              onClick={() => { if (!on) openPiece(shop.paintings.indexOf(m)); }}
              className={cn("relative grid size-10 sm:size-11 place-items-center overflow-hidden rounded-full border-2 bg-card p-0.5 outline-none transition-all focus-visible:ring-[3px] focus-visible:ring-ring",
                on ? "border-primary scale-105 shadow-md" : "border-transparent hover:border-border")}>
              <img src={m.image} alt="" className={cn("size-full scale-125 rounded-full object-cover", isSold(m) && "opacity-40 grayscale")} draggable={false} />
              <span aria-hidden="true" className="absolute right-0.5 bottom-0.5 size-3 rounded-full border border-white shadow-sm" style={{ background: swatchOf(m) }} />
            </button>
          );
        })}
      </div>
      {!isSold(p) && sharesStock(shop.paintings, p) && <p className="text-muted-foreground mt-2.5 text-[13px] leading-relaxed">Sruthi paints yours in this colour after you order.</p>}
    </div>
  );
}

function ViewerBody({ p, onStep, Title, Description }: { p: Painting; onStep: (d: number) => void; Title: typeof DialogTitle | typeof DrawerTitle; Description: typeof DialogDescription | typeof DrawerDescription }) {
  const { shop, money, price, display } = useStore();
  const sold = isSold(p);
  return (
    <div className="grid md:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
      <Photos key={p.id} p={p} onStep={onStep} />
      <div className="piece-details flex flex-col gap-4 p-5 sm:p-7">
        <div>
          <p className="text-muted-foreground flex flex-wrap items-center gap-2 text-[11px] font-medium tracking-[0.18em] uppercase">
            {shop.artist.name || "Sruthi"}
            {!sold && isBestseller(shop.paintings, p) && <span className="bestseller rounded-full px-2 py-0.5 text-[10px] font-semibold tracking-[0.08em] text-white">★ Bestseller</span>}
          </p>
          <Title className="font-display mt-1.5 text-[1.75rem] leading-tight font-normal">{groupKey(p) && siblingsOf(shop.paintings, p).length > 1 ? String(p.group).trim() : p.title}</Title>
          {spec(p) && <p className="text-muted-foreground mt-1 text-sm">{spec(p)}</p>}
        </div>
        <Description className="text-foreground/85 text-[.97rem] leading-relaxed">{p.description}</Description>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className={cn("font-display text-2xl", sold ? "text-muted-foreground text-lg italic" : "text-primary")}>{sold ? "Sold — in a private collection" : price(p.price)}{!sold && display !== "CAD" && <span className="text-muted-foreground ml-2 font-sans text-sm">approx. · {money(p.price)} CAD</span>}</p>
          {!sold && <Badge variant="success">{stockLabel(p)}{sharesStock(shop.paintings, p) && " in any colour"}</Badge>}
        </div>
        {isFramed(p) && <p className="bg-secondary/60 -mt-1 rounded-xl px-3.5 py-2.5 text-[13px] leading-relaxed">You’re buying the painting only. The frame in the picture is for display and is not for sale.</p>}
        <Colours p={p} />
        <Actions p={p} />
        <Separator className="mt-auto" />
        <div className="flex justify-between">
          <Button variant="ghost" size="sm" onClick={() => onStep(-1)}><ArrowLeft /> Previous</Button>
          <Button variant="ghost" size="sm" onClick={() => onStep(1)}>Next <ArrowRight /></Button>
        </div>
      </div>
    </div>
  );
}

// Bottom sheet on phones (drag down to close), dialog on larger screens.
export function Viewer() {
  const { shop, current, openPiece, closePiece } = useStore();
  const isPhone = useIsPhone();
  const p = shop.paintings[current];
  // Previous / Next go card by card, so the other colours of a design are reached with its swatches.
  const step = (d: number) => {
    const cards = cardsOf(shop.paintings);
    const here = shop.paintings[current];
    const k = groupKey(here);
    const at = Math.max(0, cards.findIndex((c) => c === here || (k && groupKey(c) === k)));
    openPiece(shop.paintings.indexOf(cards[(at + d + cards.length) % cards.length]));
  };
  const open = Boolean(p);

  // Keep the last piece on screen while the sheet animates closed.
  const [shown, setShown] = React.useState<Painting | undefined>(p);
  React.useEffect(() => { if (p) setShown(p); }, [p]);
  const piece = p || shown;
  const dialogRef = React.useRef<HTMLDivElement | null>(null);
  // Laptops: magnify out of the tapped card on open (set as the dialog appears, before its first paint), and back
  // into it on close.
  const attachDialog = React.useCallback((el: HTMLDivElement | null) => { if (el && el !== dialogRef.current) magnifyFrom(el); dialogRef.current = el; }, []);
  const onOpenChange = (o: boolean) => { if (!o) { if (!isPhone) magnifyBack(dialogRef.current); closePiece(); } };

  if (isPhone) {
    return (
      <Drawer open={open} onOpenChange={onOpenChange}>
        <DrawerContent>
          <div className="min-h-0 overflow-y-auto overscroll-contain">
            {piece && <ViewerBody p={piece} onStep={step} Title={DrawerTitle} Description={DrawerDescription} />}
          </div>
        </DrawerContent>
      </Drawer>
    );
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        ref={attachDialog}
        className="piece-dialog max-h-[92dvh] gap-0 overflow-y-auto p-0 sm:max-w-[1040px]"
        onKeyDown={(e) => { if (e.key === "ArrowLeft") step(-1); if (e.key === "ArrowRight") step(1); }}
      >
        {piece && <ViewerBody p={piece} onStep={step} Title={DialogTitle} Description={DialogDescription} />}
      </DialogContent>
    </Dialog>
  );
}
