import * as React from "react";
import { ArrowLeft, Check, Copy, CreditCard, Landmark, LoaderCircle, ShoppingBag, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Separator } from "@/components/ui/separator";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { InstagramIcon } from "@/components/icons";
import { Stepper } from "@/components/stepper";
import { petals } from "@/components/effects";
import { gmailCompose, openGmailApp } from "@/components/sections";
import {
  type Buyer, type OrderResult, ApiError, COUNTRIES, DIAL, addressLines, api, countryName, deliveryPayload, fullPhone, regionsFor,
  etransferAnswer, etransferFor, feeFor, hasParcel, isFramed, limitText, taxFor, squareFor, igHandle, igUrl, postJson, reduceMotion, shipCfg, stockOf, validateBuyer,
} from "@/lib/shop";
import { cn } from "@/lib/utils";
import { useIsPhone } from "@/hooks/use-media-query";
import { type CartStep, itemsPayload, lineKey, useStore } from "@/store";
import { optsText } from "@/lib/shop";

type Done = { kind: "saved" | "paid"; r: OrderResult };

const TITLES: Record<CartStep, string> = { cart: "Your cart", details: "Delivery details", pay: "Payment", done: "Order placed" };
const fine = "text-muted-foreground text-center text-[13px] leading-relaxed";

function TestBanner({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl border border-dashed border-amber-500/50 bg-amber-50 px-3.5 py-2.5 text-[13px] text-amber-900">{children}</p>;
}

// Subtotal + delivery (the highest delivery cost among the items) + GST/HST for Canadian addresses.
// The checkout server works out the same numbers; this is what the buyer sees before paying.
function useTotals() {
  const { shop, subtotal, buyer, lines, shipOption, shipQuote } = useStore();
  // A live Chit Chats price when the buyer has one; otherwise the manual fee set in the Studio.
  const fee = shipOption ? shipOption.price : feeFor(shop.artist, buyer, lines.map((c) => c.p));
  const tax = taxFor(shop.artist, buyer, subtotal + fee);
  return { fee, tax, total: Math.round((subtotal + fee + tax.amount) * 100) / 100, pending: shipQuote.status === "loading" };
}

function Totals({ withFee }: { withFee: boolean }) {
  const { shop, money, subtotal, buyer, currency, approx, shipOption } = useStore();
  const t = useTotals();
  const fee = withFee ? t.fee : 0;
  const taxOn = Boolean(shop.artist.tax && shop.artist.tax.enabled);
  const row = "flex items-baseline justify-between gap-4";
  return (
    <dl className="bg-muted/60 space-y-1.5 rounded-2xl p-4 text-sm">
      <div className={row}><dt className="text-muted-foreground">Subtotal</dt><dd className="tabular-nums">{money(subtotal)}</dd></div>
      <div className={row}>
        <dt className="text-muted-foreground">{buyer.method === "pickup" && withFee ? "Pickup" : "Delivery"}</dt>
        <dd className="tabular-nums">{withFee ? (t.pending ? "Calculating…" : fee > 0 ? money(fee) : "Free") : "Next step"}</dd>
      </div>
      {withFee && !t.pending && buyer.method === "ship" && buyer.country === "US" && Boolean(shipOption?.duty) && (
        <p className="text-muted-foreground text-xs leading-relaxed">Delivery includes {money(shipOption!.duty!)} of US import duty on Canadian-made goods.</p>
      )}
      {taxOn && (
        <div className={row}>
          <dt className="text-muted-foreground">{withFee && t.tax.label ? t.tax.label : "GST/HST"}</dt>
          <dd className="tabular-nums">{withFee ? (t.pending ? "Calculating…" : t.tax.amount > 0 ? money(t.tax.amount) : "None (outside Canada)") : "Next step"}</dd>
        </div>
      )}
      <Separator className="my-2" />
      <div className={cn(row, "text-base font-semibold")}><dt>Total</dt><dd className="tabular-nums">{withFee && t.pending ? "Calculating…" : `${money(withFee ? t.total : subtotal)} ${currency}`}</dd></div>
      {!(withFee && t.pending) && approx(withFee ? t.total : subtotal) && (
        <p className="text-muted-foreground text-right text-xs">{approx(withFee ? t.total : subtotal)}. You pay in {currency}; your bank converts it at its own rate.</p>
      )}
    </dl>
  );
}

function StepsBar({ step }: { step: CartStep }) {
  const idx = { cart: 0, details: 1, pay: 2, done: 3 }[step];
  return (
    <ol aria-label="Checkout steps" className="flex gap-2 px-5 pb-3 text-xs font-medium">
      {["Cart", "Delivery", "Payment"].map((s, i) => (
        <li key={s} aria-current={i === idx ? "step" : undefined} className={cn("flex flex-1 flex-col gap-1.5", i <= idx ? "text-primary" : "text-muted-foreground")}>
          <span className={cn("h-1 rounded-full transition-colors", i < idx ? "bg-primary" : i === idx ? "bg-rose" : "bg-border")} />
          {s}
        </li>
      ))}
    </ol>
  );
}

// ---------- Step 1: cart ----------
function CartView() {
  const { shop, money, lines, roomFor, setQty, removeLine, closeCart, setCartStep } = useStore();
  const a = shop.artist;
  return (
    <div className="space-y-4">
      {a.checkoutTest && <TestBanner>Test mode: only people using the ?test link see this cart.</TestBanner>}
      {!lines.length ? (
        <div className="flex flex-col items-center gap-2 py-10 text-center">
          <div className="bg-secondary text-primary mb-2 grid size-16 place-items-center rounded-full"><ShoppingBag className="size-7" strokeWidth={1.5} /></div>
          <p className="font-display text-xl">Your cart is empty</p>
          <p className="text-muted-foreground text-sm">Open any piece marked Available and tap “Add to cart”.</p>
          <Button className="mt-4" onClick={() => { closeCart(); setTimeout(() => document.getElementById("gallery")?.scrollIntoView({ behavior: reduceMotion() ? "auto" : "smooth" }), 250); }}>Browse the shop</Button>
        </div>
      ) : (
        <>
          <ul className="divide-y">
            {lines.map((c) => {
              const left = Math.min(stockOf(c.p), 20);
              const max = Math.max(c.qty, roomFor(c.p, lineKey(c))); // other lines may use the same stock or limit
              return (
                <li key={lineKey(c)} className="flex gap-3.5 py-4 first:pt-0">
                  <img src={c.p.image} alt="" width={80} height={100} loading="lazy" className="bg-muted h-[100px] w-20 shrink-0 rounded-lg object-cover" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <div><p className="font-display leading-snug">{c.p.title}</p>{c.opts && <p className="text-muted-foreground mt-0.5 text-[13px]">{optsText(c.opts)}</p>}</div>
                      <span className="shrink-0 font-medium tabular-nums">{money(c.p.price * c.qty)}</span>
                    </div>
                    <p className="text-muted-foreground mt-0.5 text-[13px]">{money(c.p.price)} each · {left} available</p>
                    {isFramed(c.p) && <p className="text-muted-foreground text-[13px]">Painting only, frame not included</p>}
                    <div className="mt-2.5 flex items-center justify-between">
                      <Stepper value={c.qty} min={1} max={max} onChange={(v) => setQty(lineKey(c), v)} label={c.p.title} />
                      <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={() => removeLine(lineKey(c))}><Trash2 /> Remove</Button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
          {[...new Set(lines.map((c) => limitText(a, c.p.category)).filter(Boolean))].map((t) => <p key={t} className="bg-secondary/60 rounded-xl px-3.5 py-2.5 text-[13px]">{t}</p>)}
          <Totals withFee={false} />
          <Button size="lg" className="w-full" onClick={() => setCartStep("details")}>Checkout</Button>
          <p className={fine}>Pay securely by card, Apple Pay or Google Pay.</p>
        </>
      )}
    </div>
  );
}

// ---------- Step 2: delivery details ----------
export function Field({ id, label, hint, children, className, required }: { id: string; label: string; hint?: React.ReactNode; children: React.ReactNode; className?: string; required?: boolean }) {
  return (
    <div className={cn("grid gap-1.5", className)}>
      <Label htmlFor={id}>{label}{required && <><span aria-hidden="true" className="text-destructive -ml-1">*</span><span className="sr-only"> (required)</span></>}</Label>
      {children}
      {hint && <small className="text-muted-foreground text-xs">{hint}</small>}
    </div>
  );
}

function DetailsView() {
  const { shop, buyer, setBuyer, setCartStep, savedBuyer, remember, setRemember, forgetSavedBuyer } = useStore();
  const cfg = shipCfg(shop.artist);
  const first = buyer.name.trim().split(/\s+/)[0];
  const [err, setErr] = React.useState<[keyof Buyer, string] | null>(null);
  const formRef = React.useRef<HTMLFormElement>(null);
  const method = cfg.pickup ? buyer.method : "ship";
  React.useEffect(() => { if (!cfg.pickup && buyer.method !== "ship") setBuyer((b) => ({ ...b, method: "ship" })); }, [cfg.pickup, buyer.method, setBuyer]);

  const set = (key: keyof Buyer) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const v = e.target.value;
    setBuyer((b) => ({ ...b, [key]: v }));
    setErr(null);
  };
  const inv = (key: keyof Buyer) => (err && err[0] === key ? true : undefined);
  const input = (key: keyof Buyer, props: React.ComponentProps<typeof Input> = {}) => (
    <Input id={`f-${key}`} name={key} value={buyer[key]} onChange={set(key)} aria-invalid={inv(key)} {...props} />
  );
  const regions = regionsFor(buyer.country);
  const dial = DIAL[method === "pickup" ? "CA" : buyer.country] || "";

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const bad = validateBuyer({ ...buyer, method });
    if (bad) {
      setErr(bad);
      const f = formRef.current?.querySelector<HTMLElement>(`#f-${bad[0]}`);
      if (f) { f.focus(); f.scrollIntoView({ block: "center", behavior: reduceMotion() ? "auto" : "smooth" }); }
      return;
    }
    setCartStep("pay");
  };

  return (
    <form ref={formRef} noValidate onSubmit={submit} className="space-y-6">
      {savedBuyer && (
        <p className="bg-secondary text-secondary-foreground rounded-xl px-3.5 py-2.5 text-sm">
          Welcome back{first ? `, ${first}` : ""}! Your details from last time are filled in.{" "}
          <button type="button" className="text-primary font-medium underline underline-offset-4" onClick={() => { forgetSavedBuyer(); setErr(null); }}>Not you? Clear them</button>
        </p>
      )}
      <RadioGroup
        aria-label="How would you like to get your order?"
        value={method}
        onValueChange={(v) => { setBuyer((b) => ({ ...b, method: v as Buyer["method"] })); setErr(null); }}
        className={cn("grid gap-2.5", cfg.pickup && "grid-cols-2")}
      >
        {[["ship", "Delivery", "Shipped to your door"] as const, ...(cfg.pickup ? [["pickup", "Pickup", cfg.pickupNote || "Collect from Sruthi"] as const] : [])].map(([id, title, sub]) => (
          <Label key={id} htmlFor={`m-${id}`}
            className="has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-accent/60 bg-card flex cursor-pointer items-start gap-3 rounded-2xl border p-3.5 leading-snug transition">
            <RadioGroupItem id={`m-${id}`} value={id} className="mt-0.5" />
            <span className="grid gap-1"><strong className="font-medium">{title}</strong><small className="text-muted-foreground text-xs font-normal">{sub}</small></span>
          </Label>
        ))}
      </RadioGroup>

      <p className="text-muted-foreground -mb-2 text-xs">Fields marked <span className="text-destructive">*</span> are required.</p>
      <fieldset className="grid gap-3.5">
        <legend className="font-display mb-3 text-lg">Your details</legend>
        <Field id="f-name" label="Full name" required>{input("name", { autoComplete: "name", "aria-required": true })}</Field>
        <Field id="f-email" label="Email" required hint="For your receipt and order updates.">{input("email", { type: "email", autoComplete: "email", inputMode: "email", "aria-required": true })}</Field>
        <Field id="f-phone" label="Phone" required={method === "pickup"} hint={method === "pickup" ? "Required for pickup." : "Optional, in case the courier needs it."}>
          <div className="flex items-stretch gap-2">
            <span className="bg-muted text-muted-foreground grid min-w-14 place-items-center rounded-xl border px-3 text-sm font-medium tabular-nums" aria-label={`Country code ${dial}`}>{dial}</span>
            {input("phone", { type: "tel", autoComplete: "tel-national", inputMode: "tel", placeholder: buyer.country === "IN" && method !== "pickup" ? "98765 43210" : "416 555 0199", className: "flex-1" })}
          </div>
        </Field>
      </fieldset>

      {method === "ship" && (
        <fieldset className="grid gap-3.5">
          <legend className="font-display mb-3 text-lg">Delivery address</legend>
          <Field id="f-country" label="Country" required hint="We deliver to Canada, the USA and India.">
            <NativeSelect id="f-country" autoComplete="country" value={COUNTRIES.includes(buyer.country) ? buyer.country : "CA"} aria-required
              onChange={(e) => { const c = e.target.value; setBuyer((b) => { const opts = regionsFor(c); return { ...b, country: c, region: opts && !opts[b.region] ? "" : b.region }; }); setErr(null); }}>
              {COUNTRIES.map((c) => <option key={c} value={c}>{countryName(c)}</option>)}
            </NativeSelect>
          </Field>
          <Field id="f-line1" label="Street address" required>{input("line1", { autoComplete: "address-line1", placeholder: "123 Maple Street", "aria-required": true })}</Field>
          <Field id="f-line2" label="Apartment, suite or unit number" required>{input("line2", { autoComplete: "address-line2", placeholder: "Unit 101", "aria-required": true })}</Field>
          <div className="grid grid-cols-2 gap-3">
            <Field id="f-city" label="City" required>{input("city", { autoComplete: "address-level2", "aria-required": true })}</Field>
            <Field id="f-postal" label={buyer.country === "US" ? "ZIP code" : buyer.country === "IN" ? "PIN code" : "Postal code"} required>
              {input("postal", { autoComplete: "postal-code", autoCapitalize: "characters", placeholder: buyer.country === "CA" ? "M5V 2T6" : buyer.country === "US" ? "10001" : "500001", "aria-required": true })}
            </Field>
          </div>
          {regions && (
            <Field id="f-region" label={buyer.country === "CA" ? "Province" : "State"} required>
              <NativeSelect id="f-region" value={regions[buyer.region] ? buyer.region : ""} onChange={set("region")} aria-invalid={inv("region")} aria-required>
                <option value="">Choose…</option>
                {Object.entries(regions).map(([code, name]) => <option key={code} value={code}>{name}</option>)}
              </NativeSelect>
            </Field>
          )}
        </fieldset>
      )}

      <Field id="f-note" label="Note for Sruthi (optional)">
        <Textarea id="f-note" rows={2} maxLength={300} placeholder="Gift message, delivery instructions…" value={buyer.note} onChange={set("note")} />
      </Field>

      <label className="flex cursor-pointer items-start gap-3 text-sm leading-snug">
        <input type="checkbox" className="accent-primary mt-0.5 size-4 shrink-0" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
        <span className="grid gap-0.5">
          <span>Remember my details on this device for next time</span>
          <small className="text-muted-foreground text-xs">Untick on a shared or public computer.</small>
        </span>
      </label>

      <Totals withFee={buyer.method === "pickup"} />
      {err && <p role="alert" className="text-destructive bg-destructive/5 rounded-xl px-3.5 py-2.5 text-sm">{err[1]}</p>}
      <Button type="submit" size="lg" className="w-full">Continue to payment</Button>
    </form>
  );
}

// ---------- Step 3: payment ----------
// Live delivery prices from Chit Chats for this address (cheapest picked first). Nothing shows when there are no
// live prices; the manual delivery fee is used then.
function DeliveryOptions() {
  const { money, buyer, shipQuote, chooseShip } = useStore();
  if (buyer.method !== "ship" || shipQuote.status === "idle" || shipQuote.status === "none") return null;
  if (shipQuote.status === "loading") {
    return <p role="status" className="text-muted-foreground bg-muted/60 rounded-2xl px-4 py-3 text-sm">Getting today's delivery prices for your address…</p>;
  }
  if (shipQuote.options.length === 1) {
    const o = shipQuote.options[0];
    return (
      <div className="flex items-start gap-3 rounded-2xl border p-3.5 text-sm">
        <span className="grid flex-1 gap-0.5">
          <span className="font-medium">Delivery · {o.label}</span>
          {(o.days || o.tracked) && <span className="text-muted-foreground text-[13px]">{[o.days, o.tracked].filter(Boolean).join(" · ")}</span>}
        </span>
        <b className="font-medium tabular-nums">{money(o.price)}</b>
      </div>
    );
  }
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-2 text-sm font-medium">Delivery option</legend>
      <RadioGroup value={shipQuote.chosen} onValueChange={chooseShip} className="grid gap-2">
        {shipQuote.options.map((o) => (
          <Label key={o.id} htmlFor={`ship-${o.id}`} className={cn("flex cursor-pointer items-start gap-3 rounded-2xl border p-3.5 font-normal transition-colors", shipQuote.chosen === o.id ? "border-primary bg-secondary/60" : "hover:bg-muted/50")}>
            <RadioGroupItem id={`ship-${o.id}`} value={o.id} className="mt-0.5" />
            <span className="grid flex-1 gap-0.5">
              <span className="font-medium">{o.label}</span>
              {(o.days || o.tracked) && <span className="text-muted-foreground text-[13px]">{[o.days, o.tracked].filter(Boolean).join(" · ")}</span>}
            </span>
            <b className="font-medium tabular-nums">{money(o.price)}</b>
          </Label>
        ))}
      </RadioGroup>
    </fieldset>
  );
}

function Recap() {
  const { shop, money, buyer, lines, count, setCartStep } = useStore();
  return (
    <div className="grid gap-3">
      <Card className="gap-2 py-4">
        <CardHeader><CardTitle className="text-sm">{buyer.method === "pickup" ? "Pickup" : "Delivering to"}</CardTitle><Button variant="link" size="sm" className="h-auto p-0" onClick={() => setCartStep("details")}>Change</Button></CardHeader>
        <CardContent>
          <address className="text-muted-foreground grid text-sm not-italic">{addressLines(shop.artist, buyer).map((l, i) => <span key={i}>{l}</span>)}</address>
          <p className="text-muted-foreground mt-1 text-sm">{[buyer.email.trim(), fullPhone(buyer)].filter(Boolean).join(" · ")}</p>
        </CardContent>
      </Card>
      <Card className="gap-2 py-4">
        <CardHeader><CardTitle className="text-sm">{count} item{count > 1 ? "s" : ""}</CardTitle><Button variant="link" size="sm" className="h-auto p-0" onClick={() => setCartStep("cart")}>Edit</Button></CardHeader>
        <CardContent>
          <ul className="grid gap-2">
            {lines.map((c) => (
              <li key={lineKey(c)} className="flex items-center gap-3 text-sm">
                <img src={c.p.image} alt="" width={44} height={55} className="bg-muted h-[55px] w-11 rounded-md object-cover" />
                <span className="flex-1">{c.p.title} × {c.qty}{c.opts && <small className="text-muted-foreground block text-xs">{optsText(c.opts)}</small>}</span>
                <b className="font-medium tabular-nums">{money(c.p.price * c.qty)}</b>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
      <DeliveryOptions />
    </div>
  );
}

function Status({ msg }: { msg: { text: string; error?: boolean } | null }) {
  return <p role="status" className={cn("min-h-5 text-center text-sm", msg?.error ? "text-destructive" : "text-muted-foreground")}>{msg?.text}</p>;
}

// Interac e-Transfer (when switched on in the Studio): save the order (pieces are reserved), then the customer
// sends the exact total from their bank.
function PayMeView({ onDone, compact = false }: { onDone: (d: Done) => void; compact?: boolean }) {
  const payWith = "etransfer";
  const { shop, money, buyer, lines, currency, shipPayload } = useStore();
  const a = shop.artist;
  const [busy, setBusy] = React.useState(false);
  const [msg, setMsg] = React.useState<{ text: string; error?: boolean } | null>(null);
  const { total } = useTotals();
  const place = async () => {
    setBusy(true); setMsg({ text: "Saving your order…" });
    try {
      const r = await postJson<OrderResult>(api(a, "/api/requests"), { items: itemsPayload(lines), delivery: deliveryPayload(buyer), payWith, ...shipPayload() });
      onDone({ kind: "saved", r });
    } catch (e) {
      setBusy(false); setMsg({ text: (e as Error).message, error: true });
    }
  };
  return (
    <div className="space-y-4">
      {a.checkoutTest && <TestBanner>Test mode: only people using the ?test link see the cart. Test orders are real, so cancel them in the studio afterwards.</TestBanner>}
      {!compact && <><Recap /><Totals withFee /></>}
      <ol className="text-muted-foreground list-decimal space-y-1.5 pl-5 text-sm marker:text-primary">
        <li><b className="text-foreground font-medium">Place your order.</b> Your pieces are reserved for you for 48 hours.</li>
        <li><b className="text-foreground font-medium">Send an Interac e-Transfer</b> of the exact total from your bank's app. We show you the email and order number to use.</li>
        <li><b className="text-foreground font-medium">Sruthi confirms</b>{buyer.method === "pickup" ? " and messages you to arrange the pickup." : " and ships to your address."}</li>
      </ol>
      <Button size="lg" className="w-full" disabled={busy} onClick={place}><Landmark /> Place order · {money(total)} {currency}</Button>
      <Status msg={msg} />
    </div>
  );
}

// Square, right on the checkout page: Square's own secure frames collect the card (or run Apple Pay / Google Pay)
// and hand back a one-time token; the server prices the cart and charges exactly that. Card numbers never touch
// this site. If Square's form can't load, the buyer can still pay on Square's hosted page instead.
const SQUARE_PENDING = "sruthiarts.square";
type SqTokenResult = { status: string; token?: string; errors?: { message: string }[] };
type SqMethod = { attach: (sel: string, opts?: unknown) => Promise<void>; tokenize: (v?: unknown) => Promise<SqTokenResult>; destroy?: () => Promise<void> };
type SqPayments = {
  card: (opts?: unknown) => Promise<SqMethod>;
  paymentRequest: (req: unknown) => unknown;
  googlePay: (req: unknown) => Promise<SqMethod>;
  applePay: (req: unknown) => Promise<SqMethod>;
};
declare global { interface Window { Square?: { payments: (appId: string, locationId: string) => SqPayments } } }
type SqConfig = { ready: boolean; appId?: string; locationId?: string; env?: "sandbox" | "production" };

let sqScript: Promise<void> | null = null;
function loadSquare(env: "sandbox" | "production") {
  if (window.Square) return Promise.resolve();
  if (!sqScript) {
    sqScript = new Promise((ok, fail) => {
      const s = document.createElement("script");
      s.src = env === "production" ? "https://web.squarecdn.com/v1/square.js" : "https://sandbox.web.squarecdn.com/v1/square.js";
      s.onload = () => ok();
      s.onerror = () => { sqScript = null; fail(new Error("Square didn't load")); };
      document.head.append(s);
    });
  }
  return sqScript;
}

// Buyers in India: many banks there block international card payments, so a failed payment points them to Sruthi.
const INDIA_BANK = "Your payment didn't go through, and you have not been charged. It looks like your bank isn't accepting international transactions on this card.";
function IndiaPayHelp({ text }: { text: string }) {
  const { shop, lines } = useStore();
  const a = shop.artist;
  const ig = igHandle(a);
  const items = lines.map((c) => `“${c.p.title}”`).join(", ");
  const subject = `Payment help from India: ${lines.map((c) => c.p.title).join(", ")}`;
  const box = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => { box.current?.scrollIntoView({ block: "nearest", behavior: reduceMotion() ? "auto" : "smooth" }); }, []);
  return (
    <div ref={box} role="alert" data-testid="india-pay-help" className="bg-secondary text-secondary-foreground space-y-3 rounded-2xl p-4 text-sm leading-relaxed">
      <p>{text}</p>
      <p className="font-medium">Please contact Sruthi to buy {items}.</p>
      <div className="grid gap-2">
        {ig && <Button asChild><a href={igUrl(a)} target="_blank" rel="noopener"><InstagramIcon /> Message @{ig}</a></Button>}
        {a.email && <Button asChild variant="outline"><a href={gmailCompose(a.email, subject)} target="_blank" rel="noopener" onClick={(e) => openGmailApp(e, a.email!, subject)}>Email Team SruthiArts</a></Button>}
      </div>
    </div>
  );
}

function SquareView({ compact = false, onDone }: { compact?: boolean; onDone: (d: Done) => void }) {
  const { shop, money, buyer, lines, currency, shipPayload } = useStore();
  const a = shop.artist;
  const { total } = useTotals();
  const [state, setState] = React.useState<"loading" | "ready" | "busy" | "failed" | "unclear">("loading");
  const [wallets, setWallets] = React.useState<{ apple: boolean; google: boolean }>({ apple: false, google: false });
  const [msg, setMsg] = React.useState<{ text: string; error?: boolean; india?: boolean } | null>(null);
  const [sandbox, setSandbox] = React.useState(false);
  const methods = React.useRef<{ card?: SqMethod; apple?: SqMethod; google?: SqMethod }>({});
  const latest = React.useRef({ lines, buyer, total });
  latest.current = { lines, buyer, total };

  React.useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const cfg = (await (await fetch(api(a, "/api/square/config"))).json()) as SqConfig;
        if (!cfg.ready || !cfg.appId || !cfg.locationId) throw new Error("not ready");
        setSandbox(cfg.env !== "production");
        await loadSquare(cfg.env || "sandbox");
        if (!alive || !window.Square) return;
        const payments = window.Square.payments(cfg.appId, cfg.locationId);
        const card = await payments.card({ style: { ".input-container": { borderRadius: "14px" }, ".input-container.is-focus": { borderColor: "#a8325e" } } });
        if (!alive) return;
        await card.attach("#sq-card");
        methods.current.card = card;
        setState("ready");
        // Wallets: only shown when the device and browser support them.
        const req = () => payments.paymentRequest({ countryCode: "CA", currencyCode: currency, total: { amount: latest.current.total.toFixed(2), label: "SruthiArts" } });
        try { const g = await payments.googlePay(req()); if (alive) { await g.attach("#sq-gpay", { buttonColor: "black", buttonSizeMode: "fill", buttonType: "long" } as never); methods.current.google = g; setWallets((w) => ({ ...w, google: true })); } } catch (e) { console.info("Google Pay not offered:", (e as Error).message); }
        try { const ap = await payments.applePay(req()); if (alive) { methods.current.apple = ap; setWallets((w) => ({ ...w, apple: true })); } } catch (e) { console.info("Apple Pay not offered:", (e as Error).message); }
      } catch {
        if (alive) setState("failed");
      }
    })();
    return () => { alive = false; Object.values(methods.current).forEach((m) => m?.destroy?.().catch?.(() => {})); methods.current = {}; };
  }, []);

  const pay = async (kind: "card" | "apple_pay" | "google_pay") => {
    const m = kind === "card" ? methods.current.card : kind === "apple_pay" ? methods.current.apple : methods.current.google;
    if (!m || state === "busy" || state === "unclear") return;
    setMsg(kind === "card" ? { text: "Checking with your bank. If it asks for a code (OTP) or approval, please finish that step to pay." } : null); setState("busy");
    let sent = false; // the payment has left this page
    const india = latest.current.buyer.method === "ship" && latest.current.buyer.country === "IN";
    try {
      const { lines, buyer, total } = latest.current;
      const [givenName, ...rest] = buyer.name.trim().split(/\s+/);
      const verificationDetails = {
        amount: total.toFixed(2), currencyCode: currency, intent: "CHARGE", customerInitiated: true, sellerKeyedIn: false,
        billingContact: { givenName, familyName: rest.join(" "), email: buyer.email.trim(), ...(buyer.method === "ship" ? { countryCode: buyer.country, city: buyer.city.trim(), addressLines: [buyer.line1.trim(), buyer.line2.trim()].filter(Boolean), postalCode: buyer.postal.trim(), state: buyer.region } : { countryCode: "CA" }) },
      };
      const t = await (kind === "card" ? m.tokenize(verificationDetails) : m.tokenize());
      if (t.status !== "OK" || !t.token) {
        setState("ready"); setMsg(null);
        // "Invalid" is a typing mistake in the card form; "Error" means the bank's own check (OTP) didn't pass.
        if (india && t.status === "Error") setMsg({ text: INDIA_BANK, error: true, india: true });
        else if (t.status !== "Cancel") setMsg({ text: t.errors?.[0]?.message || "Please check your card details.", error: true });
        return;
      }
      setMsg({ text: "Taking payment…" });
      sent = true;
      const r = await postJson<OrderResult>(api(a, "/api/square/pay"), { items: itemsPayload(lines), delivery: deliveryPayload(buyer), sourceId: t.token, method: kind, ...shipPayload() });
      onDone({ kind: "paid", r });
    } catch (e) {
      // The connection dropped or the server couldn't get an answer from Square: the buyer may have been charged, so
      // the pay buttons stay off. The server finishes the order (and emails them) or releases the pieces by itself.
      const code = e instanceof ApiError ? String(e.data.code || "error") : "offline";
      if (sent && ["offline", "error", "payment_unclear"].includes(code)) {
        setState("unclear");
        setMsg({ text: code === "payment_unclear" ? (e as Error).message : "We lost the connection while taking your payment, so please don't pay again yet. If it went through, you'll get a confirmation email within about 30 minutes. If not, nothing is charged.", error: true });
        return;
      }
      setState("ready");
      if (india && !sent && navigator.onLine) setMsg({ text: INDIA_BANK, error: true, india: true });
      else setMsg({ text: (e as Error).message, error: true, india: e instanceof ApiError && e.data.help === "india" });
    }
  };

  // Fallback: Square's hosted page (also used if the form can't load).
  const hosted = async () => {
    setState("busy"); setMsg({ text: "Opening Square's secure page…" });
    try {
      const r = await postJson<{ url: string; number: string; token: string }>(api(a, "/api/square/checkout"), { items: itemsPayload(lines), delivery: deliveryPayload(buyer), ...shipPayload() });
      try { sessionStorage.setItem(SQUARE_PENDING, JSON.stringify({ n: r.number, t: r.token })); } catch { /* private mode */ }
      window.location.assign(r.url);
    } catch (e) { setState("failed"); setMsg({ text: (e as Error).message, error: true }); }
  };

  return (
    <div className="space-y-4">
      {!compact && <><Recap /><Totals withFee /></>}
      {sandbox && <TestBanner>Test mode (Square sandbox): use test card 4111 1111 1111 1111, any future date, CVV 111. No real money moves.</TestBanner>}
      {state === "failed" ? (
        <>
          <p className="text-muted-foreground text-sm">The card form couldn't load here. You can pay on Square's secure page instead.</p>
          <Button size="lg" className="w-full" onClick={hosted}><CreditCard /> Pay {money(total)} {currency} on Square</Button>
        </>
      ) : (
        <>
          <div className={cn("grid gap-2.5", (state === "busy" || state === "unclear") && "pointer-events-none opacity-60")}>
            {wallets.apple && (
              <button type="button" onClick={() => pay("apple_pay")} aria-label="Pay with Apple Pay" className="h-12 w-full rounded-full bg-black text-[17px] font-medium text-white"> Pay</button>
            )}
            {/* Kept in the layout (not display:none) so Square can draw the Google Pay button into it. */}
            <div id="sq-gpay" className="min-h-0" onClick={() => wallets.google && pay("google_pay")} />
            {(wallets.apple || wallets.google) && <div className="text-muted-foreground flex items-center gap-3 text-xs"><Separator className="flex-1" />or pay with card<Separator className="flex-1" /></div>}
            {state === "loading" && <span className="bg-muted h-[90px] animate-pulse rounded-2xl" />}
            <div id="sq-card" className={cn(state === "loading" && "hidden")} />
          </div>
          <Button size="lg" className="w-full" disabled={state !== "ready"} onClick={() => pay("card")}>
            {state === "busy" ? <LoaderCircle className="animate-spin" /> : <CreditCard />} Pay {money(total)} {currency}
          </Button>
        </>
      )}
      {msg?.india ? <IndiaPayHelp text={msg.text} /> : <Status msg={msg} />}
      <p className={fine}>Payments are processed securely by Square. Your card details never touch this site.</p>
    </div>
  );
}

// Step 3 wrapper: card / Apple Pay / Google Pay (Square). Interac e-Transfer is added for Canadian buyers only
// if it's switched on in the Studio.
type Method = "square" | "etransfer";
// USA: the manual delivery fee doesn't cover the import duty, so paying needs a live price. The server checks it too.
function NoUsPrice() {
  const { shop, lines, retryShip, setCartStep } = useStore();
  const ig = igHandle(shop.artist);
  const stuck = lines.filter((c) => !hasParcel(c.p)).map((c) => c.p.title);
  return (
    <div role="alert" className="bg-secondary text-secondary-foreground space-y-3 rounded-2xl p-4 text-sm leading-relaxed">
      {stuck.length ? (
        <p>We can’t send {stuck.map((t) => `“${t}”`).join(", ")} to the USA yet. Please remove {stuck.length > 1 ? "them" : "it"} from your cart to continue.</p>
      ) : (
        <p>We couldn’t get today’s delivery price to the USA. Please try again in a moment.</p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        {stuck.length ? <Button size="sm" onClick={() => setCartStep("cart")}>Edit cart</Button> : <Button size="sm" onClick={retryShip}>Try again</Button>}
        {ig && <a className="text-primary underline underline-offset-4" href={igUrl(shop.artist)} target="_blank" rel="noopener">Ask @{ig}</a>}
      </div>
    </div>
  );
}

function PayStep({ onDone }: { onDone: (d: Done) => void }) {
  const { shop, buyer, shipQuote, shipOption } = useStore();
  const a = shop.artist;
  const methods: Method[] = [];
  if (squareFor(a, buyer)) methods.push("square");
  if (etransferFor(a, buyer)) methods.push("etransfer");
  const [choice, setChoice] = React.useState<Method>(methods[0] || "square");
  const ig = igHandle(a);
  const { total, pending } = useTotals();
  // Apple Pay and Google Pay show the amount, so the Square form restarts when the delivery choice changes it.
  const view = (m: Method, compact = false) =>
    m === "square" ? <SquareView key={`sq-${total}`} compact={compact} onDone={onDone} /> : <PayMeView key="et" onDone={onDone} compact={compact} />;
  if (pending) {
    return (
      <div className="space-y-4">
        <Recap />
        <Totals withFee />
      </div>
    );
  }
  if (buyer.method === "ship" && buyer.country === "US" && !shipOption && shipQuote.reason !== "not_configured") {
    return <div className="space-y-4"><Recap />{shipQuote.status === "none" && <NoUsPrice />}</div>;
  }
  if (!methods.length) {
    return (
      <div className="space-y-4">
        <Recap />
        <Totals withFee />
        <p className="bg-secondary text-secondary-foreground rounded-2xl px-4 py-3 text-sm">Online payment is paused for a moment. {ig ? <>Please message <a className="text-primary underline underline-offset-4" href={igUrl(a)} target="_blank" rel="noopener">@{ig}</a> to order.</> : "Please try again soon."}</p>
      </div>
    );
  }
  if (methods.length === 1) return view(methods[0]);
  const info: Record<Method, [string, string, React.ReactNode]> = {
    square: ["Card, Apple Pay or Google Pay", "Pay now. Confirmed instantly.", <CreditCard className="size-4" />],
    etransfer: ["Interac e-Transfer", "From your Canadian bank's app. No fees.", <Landmark className="size-4" />],
  };
  return (
    <div className="space-y-4">
      <Recap />
      <Totals withFee />
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm font-medium">How would you like to pay?</legend>
        <RadioGroup value={choice} onValueChange={(v) => setChoice(v as Method)} className="grid gap-2">
          {methods.map((m) => (
            <Label key={m} htmlFor={`pay-${m}`} className={cn("flex cursor-pointer items-start gap-3 rounded-2xl border p-3.5 font-normal transition-colors", choice === m ? "border-primary bg-secondary/60" : "hover:bg-muted/50")}>
              <RadioGroupItem id={`pay-${m}`} value={m} className="mt-0.5" />
              <span className="grid gap-0.5"><span className="flex items-center gap-1.5 font-medium">{info[m][2]}{info[m][0]}</span><span className="text-muted-foreground text-[13px]">{info[m][1]}</span></span>
            </Label>
          ))}
        </RadioGroup>
      </fieldset>
      {view(choice, true)}
    </div>
  );
}

// Back from Square (?paid=SA-…&t=…): confirm with the server, which asks Square. Square's notice can lag a few
// seconds behind the redirect, so it checks a few times before saying the payment hasn't arrived.
function useSquareReturn(finish: (d: Done) => void) {
  const { shop, showCart } = useStore();
  const [state, setState] = React.useState<null | { checking: boolean; payUrl?: string; error?: string }>(null);
  React.useEffect(() => {
    const q = new URLSearchParams(location.search);
    const n = q.get("paid"), t = q.get("t");
    if (!n || !t) return;
    history.replaceState(null, "", location.pathname + location.hash);
    setState({ checking: true });
    showCart("done");
    let alive = true;
    (async () => {
      for (let i = 0; i < 8 && alive; i++) {
        try {
          const res = await fetch(api(shop.artist, `/api/square/confirm?n=${encodeURIComponent(n)}&t=${encodeURIComponent(t)}`));
          const r = (await res.json()) as OrderResult & { error?: string };
          if (!res.ok) { setState({ checking: false, error: r.error || "We couldn't find this order." }); return; }
          if (r.paid) {
            try { sessionStorage.removeItem(SQUARE_PENDING); } catch { /* ignore */ }
            setState(null); finish({ kind: "paid", r }); return;
          }
          if (i === 7) { setState({ checking: false, payUrl: r.payUrl }); return; }
        } catch { if (i === 7) { setState({ checking: false, error: "We couldn't check the payment. Please refresh the page in a moment." }); return; } }
        await new Promise((ok) => setTimeout(ok, 2000));
      }
    })();
    return () => { alive = false; };
  }, []);
  return state;
}

function SquareReturnView({ state }: { state: { checking: boolean; payUrl?: string; error?: string } }) {
  const { closeCart, shop } = useStore();
  const ig = igHandle(shop.artist);
  if (state.checking) return <div className="flex flex-col items-center gap-3 py-10 text-center"><LoaderCircle className="text-primary size-8 animate-spin" /><p>Confirming your payment…</p></div>;
  return (
    <div className="flex flex-col items-center gap-3 py-6 text-center">
      <h3 className="font-display text-2xl">{state.error ? "Something went wrong" : "Payment not received yet"}</h3>
      <p className="text-muted-foreground text-sm">{state.error || "We haven't received your payment, so nothing has been charged and your order isn't confirmed. Your pieces are still held for you for now."}</p>
      {state.payUrl && <Button asChild size="lg" className="w-full"><a href={state.payUrl}><CreditCard /> Return to payment</a></Button>}
      {ig && <p className="text-muted-foreground text-sm">Questions? Message <a className="text-primary underline underline-offset-4" href={igUrl(shop.artist)} target="_blank" rel="noopener">@{ig}</a>.</p>}
      <Button variant="outline" onClick={closeCart}>Close</Button>
    </div>
  );
}

type PayPalButtons = { render: (el: HTMLElement) => Promise<void>; close?: () => void };
type PayPalSdk = { Buttons: (opts: Record<string, unknown>) => PayPalButtons };
declare global { interface Window { paypal?: PayPalSdk } }

let sdkPromise: Promise<PayPalSdk> | null = null;
export function loadPayPal(clientId: string, currency: string) {
  if (window.paypal) return Promise.resolve(window.paypal);
  if (!sdkPromise) {
    sdkPromise = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = `https://www.paypal.com/sdk/js?client-id=${encodeURIComponent(clientId)}&currency=${encodeURIComponent(currency)}&intent=capture&components=buttons`;
      s.onload = () => (window.paypal ? resolve(window.paypal) : reject(new Error("PayPal didn't load")));
      s.onerror = () => { sdkPromise = null; reject(new Error("PayPal didn't load")); };
      document.head.append(s);
    });
  }
  return sdkPromise;
}

// ---------- Done ----------
// What to send, and where, for an Interac e-Transfer order. Each value has a copy button for the bank app.
function EtransferSteps({ r }: { r: OrderResult }) {
  const { money, buyer } = useStore();
  const [copied, setCopied] = React.useState("");
  const pickup = (r.method || buyer.method) === "pickup";
  const copy = async (label: string, text: string) => { try { await navigator.clipboard.writeText(text); setCopied(label); } catch { /* clipboard blocked */ } };
  const row = (label: string, value: string, hint?: string) => (
    <div className="flex items-center justify-between gap-3 py-2">
      <div className="grid text-left"><span className="text-muted-foreground text-xs">{label}</span><b className="font-medium break-all">{value}</b>{hint && <span className="text-muted-foreground text-xs">{hint}</span>}</div>
      <Button variant="outline" size="sm" onClick={() => copy(label, value)} aria-label={`Copy ${label}`}>{copied === label ? <Check /> : <Copy />}</Button>
    </div>
  );
  return (
    <>
      <p className="bg-secondary text-secondary-foreground rounded-2xl px-4 py-3 text-sm">One last step: send an Interac e-Transfer from your bank's app or website within 48 hours.</p>
      <div className="w-full divide-y rounded-2xl border px-4 text-sm">
        {row("Amount", `${money(Number(r.total))} ${r.currency || ""}`.trim(), "Send this exact amount.")}
        {row("Send to", r.payTo || "")}
        {row("Message", r.number || "", "Put your order number in the message.")}
        {row("Security answer (if asked)", etransferAnswer(r.number), "Question: What is the order number?")}
      </div>
      {r.emailed && <p className="text-muted-foreground text-sm">We've also emailed these details to {buyer.email.trim()}.</p>}
      <p className="text-muted-foreground text-sm">{pickup ? "Once the e-Transfer arrives, Sruthi will message you to arrange the pickup." : "Once the e-Transfer arrives, Sruthi will pack and ship your order to the address you gave."}</p>
    </>
  );
}
function DoneView({ done }: { done: Done }) {
  const { shop, money, buyer, closeCart } = useStore();
  const { r, kind } = done;
  const ig = igHandle(shop.artist);
  const first = buyer.name.trim().split(/\s+/)[0] || "";
  const pickup = (r.method || buyer.method) === "pickup";
  return (
    <div className="flex flex-col items-center gap-3 py-4 text-center">
      {kind === "paid" ? (
        <>
          <div className="bg-success/12 text-success grid size-16 place-items-center rounded-full">
            <svg className="tick size-8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
          </div>
          <h3 className="font-display text-2xl">Payment successful{first ? `, ${first}` : ""}</h3>
          <p>Your order number is <b>{r.number || ""}</b>.</p>
        </>
      ) : (
        <>
          <h3 className="font-display text-2xl">Your order isn't paid yet</h3>
          <p className="text-muted-foreground text-sm">The pieces are held for you for 48 hours. As soon as your payment arrives, your order is confirmed and we email you a payment confirmation with your order number.</p>
          <p>Payment reference: <b>{r.number || ""}</b></p>
        </>
      )}
      <ul className="text-muted-foreground text-sm">{(r.items || []).map((i, k) => <li key={k}>{i.title} × {i.qty}</li>)}</ul>
      {kind === "saved" && r.payment === "etransfer" ? (
        <EtransferSteps r={r} />
      ) : (
        <>
          <p className="text-sm">Paid {money(Number(r.total))} {r.currency || ""}. {r.emailed ? "Your payment confirmation and receipt are on their way to" : "Your receipt is on its way to"} {buyer.email.trim() || "your email"}.</p>
          {r.emailed && <p className="text-muted-foreground text-sm">{pickup ? "" : "We'll email you again when it ships. "}Check your spam folder if it doesn't arrive in a few minutes.</p>}
          <p className="text-muted-foreground text-sm">{pickup ? "Sruthi has your order and will message you to arrange the pickup." : "Sruthi has your order and will ship it to the address you gave. Keep your order number handy if you have questions."}</p>
        </>
      )}
      {ig && <p className="text-muted-foreground text-sm">Questions? Message <a className="text-primary underline underline-offset-4" href={igUrl(shop.artist)} target="_blank" rel="noopener"><InstagramIcon className="mr-0.5 inline size-3.5 align-[-2px]" />@{ig}</a> with order {r.number || ""}.</p>}
      <Button variant="outline" className="mt-2" onClick={closeCart}>Keep browsing</Button>
    </div>
  );
}

// ---------- Panel ----------
export function CartPanel() {
  const { cartOpen, cartStep, cartNotes, closeCart, setCartStep, clearCart, applyStock, rememberBuyer } = useStore();
  const isPhone = useIsPhone();
  const [done, setDone] = React.useState<Done | null>(null);
  const bodyRef = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => { bodyRef.current?.scrollTo({ top: 0 }); }, [cartStep]);
  React.useEffect(() => { if (cartStep !== "done") setDone(null); }, [cartStep]);

  const finish = (d: Done) => {
    // DoneView reads buyer.email, which stays; only the note is cleared for next time.
    rememberBuyer();
    applyStock(d.r.stock);
    clearCart();
    setDone(d);
    setCartStep("done");
    if (d.kind === "paid") petals();
  };

  const sqReturn = useSquareReturn(finish);
  const title = sqReturn ? (sqReturn.checking ? "Confirming payment" : "Payment") : cartStep === "done" && done?.kind === "saved" ? "Complete your payment" : cartStep === "done" ? "Payment successful" : TITLES[cartStep];
  const body = (
    <>
      <div className="flex items-center gap-2 px-5 pt-4 pb-3">
        {(cartStep === "details" || cartStep === "pay") && (
          <Button variant="ghost" size="icon-sm" aria-label="Back" onClick={() => setCartStep(cartStep === "pay" ? "details" : "cart")}><ArrowLeft /></Button>
        )}
        {isPhone ? <DrawerTitle className="font-display text-xl font-normal">{title}</DrawerTitle> : <SheetTitle className="font-display text-xl font-normal">{title}</SheetTitle>}
        {isPhone ? <DrawerDescription className="sr-only">Cart and checkout</DrawerDescription> : <SheetDescription className="sr-only">Cart and checkout</SheetDescription>}
      </div>
      {cartStep !== "done" && <StepsBar step={cartStep} />}
      <Separator />
      <div ref={bodyRef} className="flex-1 overflow-y-auto overscroll-contain px-5 pt-5 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        {cartStep !== "done" && cartNotes.length > 0 && (
          <div role="status" className="mb-4 grid gap-2">
            {cartNotes.map((n) => <p key={n} className="bg-secondary text-secondary-foreground rounded-xl px-3.5 py-2.5 text-sm">{n}</p>)}
          </div>
        )}
        {cartStep === "cart" && <CartView />}
        {cartStep === "details" && <DetailsView />}
        {cartStep === "pay" && <PayStep onDone={finish} />}
        {cartStep === "done" && sqReturn && <SquareReturnView state={sqReturn} />}
        {cartStep === "done" && !sqReturn && done && <DoneView done={done} />}
      </div>
    </>
  );
  const onOpenChange = (o: boolean) => { if (!o) closeCart(); };
  // A click in or around the bank's check (3-D Secure) is outside this panel, but must not close the checkout.
  const keepOpenForBank = (e: { target: EventTarget | null; detail: { originalEvent: Event }; preventDefault: () => void }) => {
    const t = e.detail.originalEvent.target;
    if (t instanceof Element && t.closest(".square_threeds_modal")) e.preventDefault();
  };

  if (isPhone) {
    return (
      <Drawer open={cartOpen} onOpenChange={onOpenChange} repositionInputs={false}>
        <DrawerContent className="h-[92dvh]" onPointerDownOutside={keepOpenForBank}>{body}</DrawerContent>
      </Drawer>
    );
  }
  return (
    <Sheet open={cartOpen} onOpenChange={onOpenChange}>
      <SheetContent className="gap-0" onPointerDownOutside={keepOpenForBank}>{body}</SheetContent>
    </Sheet>
  );
}
