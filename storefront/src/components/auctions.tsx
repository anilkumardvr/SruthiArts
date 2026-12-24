import * as React from "react";
import { Gavel, Clock, Check } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { FadeImage } from "@/components/fade-image";
import { FramedView } from "@/components/framed";
import {
  type AuctionState, type Bidder, type Painting, ApiError, api, getJson, isAuction, isFramed, loadBidder, postAuth, postJson, reduceMotion, saveBidder, spec, validCheckoutApi,
} from "@/lib/shop";
import { cn } from "@/lib/utils";
import { useIsPhone } from "@/hooks/use-media-query";
import { useStore } from "@/store";

const POLL_MS = 5000;
const SHOW_CLOSED_MS = 7 * 24 * 3600 * 1000; // ended auctions stay visible (as Sold / Ended) for a week

// Ticks every second, corrected for the difference between this device's clock and the server's.
function useNow(skew: number) {
  const [now, setNow] = React.useState(() => Date.now() + skew);
  React.useEffect(() => {
    setNow(Date.now() + skew);
    const t = setInterval(() => setNow(Date.now() + skew), 1000);
    return () => clearInterval(t);
  }, [skew]);
  return now;
}

function countdown(ms: number) {
  if (ms <= 0) return "Closing…";
  const s = Math.floor(ms / 1000), d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  if (d > 0) return `${d}d ${h}h ${m}m`;
  if (h > 0) return `${h}h ${m}m ${String(sec).padStart(2, "0")}s`;
  return `${m}m ${String(sec).padStart(2, "0")}s`;
}
const ago = (iso: string, now: number) => {
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  return s < 60 ? `${s}s ago` : s < 3600 ? `${Math.floor(s / 60)}m ago` : s < 86400 ? `${Math.floor(s / 3600)}h ago` : new Date(iso).toLocaleDateString();
};

function StatusBadge({ st, now }: { st: AuctionState; now: number }) {
  if (st.status === "won") return <Badge className="bg-plum text-white">Sold at auction</Badge>;
  if (st.status === "ended") return <Badge variant="muted">Ended</Badge>;
  const left = Date.parse(st.endsAt) - now;
  return (
    <Badge variant={left < 120000 ? "destructive" : "success"} className="heartbeat gap-1.5">
      <span className="relative flex size-1.5"><span className="absolute inline-flex size-full animate-ping rounded-full bg-current opacity-60" /><span className="relative inline-flex size-1.5 rounded-full bg-current" /></span>
      Live
    </Badge>
  );
}

// The price on a card: jumps and shows "+$X" when a new bid comes in (not on first load).
function LivePrice({ value, text, money }: { value: number; text: string; money: (n: number) => string }) {
  const prev = React.useRef(value);
  const box = React.useRef<HTMLSpanElement>(null);
  const [bump, setBump] = React.useState<{ n: number; up: number } | null>(null);
  const [shown, setShown] = React.useState<number | null>(null); // counting up from the old price
  React.useEffect(() => {
    const from = prev.current;
    prev.current = value;
    if (value <= from) return;
    setBump((b) => ({ n: (b?.n || 0) + 1, up: value - from }));
    // The whole card flashes and shakes once.
    const card = box.current?.closest("li");
    if (card && !reduceMotion()) { card.classList.remove("bid-flash"); void card.offsetWidth; card.classList.add("bid-flash"); setTimeout(() => card.classList.remove("bid-flash"), 950); }
    if (reduceMotion()) return;
    let raf = 0; const t0 = performance.now(), dur = 900;
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      setShown(k < 1 ? Math.round(from + (value - from) * e) : null);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return (
    <span ref={box} className="relative inline-block">
      <span key={bump?.n || 0} className={cn(bump && "price-pop")}>{shown == null ? text : money(shown)}</span>
      {bump && <span key={`up${bump.n}`} className="float-up bg-primary text-primary-foreground absolute -top-1 left-full ml-2 rounded-full px-2 py-0.5 font-sans text-[11px] font-medium whitespace-nowrap">+{money(bump.up)}</span>}
      {bump && [0, 1, 2, 3].map((h) => <span key={`h${bump.n}-${h}`} aria-hidden="true" className="heart-up" style={{ "--hx": `${(h - 1.5) * 18}px`, "--hr": `${(h - 1.5) * 14}deg`, animationDelay: `${h * 120}ms` } as React.CSSProperties}>♥</span>)}
    </span>
  );
}

// The title, one letter at a time, so the letters can bob in a wave.
const WaveTitle = ({ text }: { text: string }) => (
  <><span className="sr-only">{text}</span><span className="title-wave" aria-hidden="true">{[...text].map((ch, k) => <span key={k} style={{ "--k": k } as React.CSSProperties}>{ch}</span>)}</span></>
);

// Tilts a card toward the mouse (not on touch screens or with reduced motion).
function tiltHandlers() {
  const ok = () => !reduceMotion() && matchMedia("(hover: hover) and (pointer: fine)").matches;
  return {
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
      if (!ok()) return;
      const el = e.currentTarget, r = el.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      el.style.setProperty("--ry", `${(x - 0.5) * 9}deg`); el.style.setProperty("--rx", `${(0.5 - y) * 7}deg`);
      el.style.setProperty("--gx", `${x * 100}%`); el.style.setProperty("--gy", `${y * 100}%`);
      el.style.setProperty("--glare", "1"); el.style.setProperty("--lift", "-6px");
      el.style.setProperty("--px", `${(0.5 - x) * 14}px`); el.style.setProperty("--py", `${(0.5 - y) * 10}px`);
    },
    onPointerLeave: (e: React.PointerEvent<HTMLElement>) => {
      const el = e.currentTarget;
      ["--ry", "--rx", "--glare", "--lift", "--px", "--py"].forEach((k) => el.style.removeProperty(k));
    },
  };
}

// A little burst of rose-gold confetti from where the buyer tapped.
function confetti(e: React.MouseEvent) {
  if (reduceMotion()) return;
  const colors = ["#e0789c", "#a8325e", "#c8927a", "#f3c3a8", "#ffffff"];
  for (let i = 0; i < 26; i++) {
    const b = document.createElement("span");
    const ang = (Math.PI * 2 * i) / 26 + Math.random() * 0.4, dist = 50 + Math.random() * 70;
    b.className = "burst-bit";
    b.style.left = `${e.clientX}px`; b.style.top = `${e.clientY}px`; b.style.background = colors[i % colors.length];
    b.style.setProperty("--bx", `${Math.cos(ang) * dist}px`); b.style.setProperty("--by", `${Math.sin(ang) * dist - 20}px`);
    b.style.setProperty("--br", `${Math.random() * 540 - 270}deg`);
    if (i % 3 === 0) b.style.borderRadius = "999px";
    document.body.appendChild(b);
    setTimeout(() => b.remove(), 1000);
  }
}

const PETALS = [
  { left: "6%", s: 12, t: 10, d: 0, dx: 40 }, { left: "18%", s: 9, t: 12, d: 3, dx: -30 }, { left: "33%", s: 15, t: 9, d: 1.5, dx: 25 },
  { left: "49%", s: 10, t: 11, d: 5, dx: -40 }, { left: "63%", s: 13, t: 10, d: 2.5, dx: 35 }, { left: "78%", s: 8, t: 13, d: 6, dx: -25 }, { left: "91%", s: 11, t: 9.5, d: 4, dx: 30 },
];

// ---------- Bid dialog ----------
function BidPanel({ p, st, now, onState }: { p: Painting; st: AuctionState; now: number; onState: (s: AuctionState) => void }) {
  const { shop, money, approx } = useStore();
  const a = shop.artist;
  const [bidder, setBidder] = React.useState<Bidder | null>(loadBidder);
  const [step, setStep] = React.useState<"who" | "code">("who");
  const [name, setName] = React.useState(bidder?.name || "");
  const [email, setEmail] = React.useState(bidder?.email || "");
  const [code, setCode] = React.useState("");
  const [amount, setAmount] = React.useState(String(st.minNext));
  const [busy, setBusy] = React.useState(false);
  const [msg, setMsg] = React.useState<{ text: string; kind: "ok" | "err" | "info" } | null>(null);
  const amountRef = React.useRef<HTMLInputElement>(null);
  const live = st.status === "live" && Date.parse(st.endsAt) > now;

  // Someone else bid: move the suggested amount up, unless the visitor is typing their own.
  React.useEffect(() => {
    if (document.activeElement !== amountRef.current && !(Number(amount) >= st.minNext)) setAmount(String(st.minNext));
  }, [st.minNext]); // eslint-disable-line react-hooks/exhaustive-deps

  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setMsg(null);
    try { await fn(); } catch (e) { setMsg({ text: (e as Error).message, kind: "err" }); } finally { setBusy(false); }
  };
  const start = () => run(async () => {
    if (name.trim().length < 2) throw new Error("Please enter your name.");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) throw new Error("Please enter a valid email address.");
    await postJson(api(a, "/api/bidders/start"), { name: name.trim(), email: email.trim() });
    setStep("code"); setCode("");
    setMsg({ text: `We emailed a 6-digit code to ${email.trim()}. It expires in 10 minutes.`, kind: "info" });
  });
  const verify = () => run(async () => {
    const b = await postJson<Bidder>(api(a, "/api/bidders/verify"), { email: email.trim(), code });
    saveBidder(b); setBidder(b); setStep("who");
    setMsg({ text: `You're verified, ${b.name}. You can bid now.`, kind: "ok" });
  });
  const bid = () => run(async () => {
    if (!bidder) return;
    const n = Number(amount);
    if (!(n >= st.minNext)) throw new Error(`The minimum bid is ${money(st.minNext)}.`);
    try {
      const r = await postAuth<{ state: AuctionState; extended: boolean }>(api(a, `/api/auctions/${p.id}/bid`), { amount: Math.round(n * 100) / 100 }, bidder.token);
      onState(r.state);
      setMsg({ text: `You're the highest bidder at ${money(n)}.${r.extended ? " A late bid adds 2 minutes, so the auction was extended." : ""}`, kind: "ok" });
    } catch (e) {
      const data = e instanceof ApiError ? e.data : {};
      if (data.state) onState(data.state as AuctionState);
      if (data.code === "bidder_needed") { saveBidder(null); setBidder(null); throw new Error("Please confirm your email again to bid."); }
      if (data.code === "too_low" && typeof data.min === "number") { setAmount(String(data.min)); throw new Error(`Someone just bid. The minimum is now ${money(data.min)}.`); }
      throw e;
    }
  });

  const note = msg && (
    <p role={msg.kind === "err" ? "alert" : "status"} className={cn("rounded-xl px-3.5 py-2.5 text-sm", msg.kind === "err" ? "bg-destructive/5 text-destructive" : msg.kind === "ok" ? "bg-success/10 text-success" : "bg-secondary text-secondary-foreground")}>
      {msg.kind === "ok" && <Check className="mr-1 inline size-4 align-[-3px]" />}{msg.text}
    </p>
  );

  if (!live) {
    return (
      <div className="bg-muted/60 rounded-2xl p-4 text-sm">
        {st.status === "won" ? <p>Sold at auction for <b>{money(st.high || 0)}</b>. Thank you to everyone who bid!</p>
          : st.status === "ended" ? <p>{st.count ? "This auction ended without reaching its reserve." : "This auction ended with no bids."} Follow Sruthi for the next one.</p>
          : <p>Bidding has closed. The result appears here in a moment.</p>}
      </div>
    );
  }
  if (!bidder) {
    return (
      <div className="space-y-3">
        <p className="text-muted-foreground text-sm">To bid, confirm your email once. We send you a code, and you're set for 30 days on this device.</p>
        {step === "who" ? (
          <form noValidate className="grid gap-3" onSubmit={(e) => { e.preventDefault(); start(); }}>
            <div className="grid gap-1.5"><Label htmlFor="b-name">Your name</Label><Input id="b-name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} /><small className="text-muted-foreground text-xs">Others see only the first two letters, like “{(name.trim() || "Priya").slice(0, 2)}***”.</small></div>
            <div className="grid gap-1.5"><Label htmlFor="b-email">Email</Label><Input id="b-email" type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
            {note}
            <Button type="submit" size="lg" disabled={busy}>{busy ? "Sending…" : "Email me a code"}</Button>
          </form>
        ) : (
          <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); verify(); }}>
            {note}
            <div className="grid gap-1.5"><Label htmlFor="b-code">6-digit code</Label><Input id="b-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} className="text-center font-mono text-xl tracking-[0.4em]" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} autoFocus /></div>
            <Button type="submit" size="lg" disabled={busy || code.length !== 6}>{busy ? "Checking…" : "Confirm"}</Button>
            <Button type="button" variant="link" size="sm" onClick={() => { setStep("who"); setMsg(null); }}>Use a different email or send a new code</Button>
          </form>
        )}
      </div>
    );
  }
  return (
    <form noValidate className="space-y-3" onSubmit={(e) => { e.preventDefault(); bid(); }}>
      <div className="grid gap-1.5">
        <Label htmlFor="b-amount">Your bid ({shop.artist.currency || "CAD"})</Label>
        <div className="flex gap-2">
          <Input ref={amountRef} id="b-amount" type="number" inputMode="decimal" min={st.minNext} step={st.increment} value={amount} onChange={(e) => setAmount(e.target.value)} className="text-lg" />
          <Button type="submit" size="lg" disabled={busy} className="shrink-0"><Gavel /> {busy ? "Bidding…" : "Place bid"}</Button>
        </div>
        <small className="text-muted-foreground text-xs">Minimum {money(st.minNext)}{approx(st.minNext) && ` (${approx(st.minNext)})`} · bids go up by at least {money(st.increment)}</small>
      </div>
      {note}
      <p className="text-muted-foreground text-xs">
        Bidding as <b className="text-foreground">{bidder.name}</b> ({bidder.email}).{" "}
        <button type="button" className="text-primary underline underline-offset-4" onClick={() => { saveBidder(null); setBidder(null); setMsg(null); }}>Not you?</button>
      </p>
      <p className="text-muted-foreground text-xs leading-relaxed">Bids can't be taken back. A bid in the last 2 minutes adds 2 minutes. If you win, you get an email with a link to pay within 48 hours; delivery, and GST/HST for addresses in Canada, are added when you pay.</p>
    </form>
  );
}

// iPhone: once the keyboard is up, bring the focused field (bid amount, name, email, code) to the middle of what's left.
function keepFieldInView(e: React.FocusEvent) {
  const t = e.target as HTMLElement;
  if (!(t instanceof HTMLInputElement)) return;
  setTimeout(() => t.scrollIntoView({ block: "center", behavior: "smooth" }), 300);
}

function BidDialog({ p, st, now, open, onOpenChange, onState }: { p?: Painting; st?: AuctionState; now: number; open: boolean; onOpenChange: (o: boolean) => void; onState: (s: AuctionState) => void }) {
  const { money, approx } = useStore();
  const isPhone = useIsPhone();
  if (!p || !st) return null;
  const Title = isPhone ? DrawerTitle : DialogTitle;
  const Desc = isPhone ? DrawerDescription : DialogDescription;
  const left = Date.parse(st.endsAt) - now;
  const body = (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5 p-5 sm:grid-cols-[minmax(0,.9fr)_minmax(0,1.1fr)] sm:p-7">
      <div className="space-y-3">
        <div className="frame rounded-sm"><FadeImage src={p.image} alt={p.alt || p.title} /></div>
        <p className="text-muted-foreground text-xs">{spec(p)}</p>
        {isFramed(p) && <><div className="overflow-hidden rounded-xl border"><FramedView p={p} className="h-[380px]" /></div><p className="text-xs leading-relaxed">You’re bidding on the painting only. The frame is for display and is not for sale.</p></>}
      </div>
      <div className="flex min-w-0 flex-col gap-4">
        <div>
          <StatusBadge st={st} now={now} />
          <Title className="font-display mt-2 text-[1.6rem] leading-tight font-normal">{p.title}</Title>
          <Desc className="text-muted-foreground mt-1 text-sm">{p.description}</Desc>
        </div>
        <div className="bg-secondary/60 grid grid-cols-2 gap-3 rounded-2xl p-4">
          <div><p className="text-muted-foreground text-xs">{st.high == null ? "Starting bid" : "Current bid"}</p><p className="font-display text-primary text-2xl">{money(st.high ?? st.start)}</p>{approx(st.high ?? st.start) && <p className="text-muted-foreground text-xs">{approx(st.high ?? st.start)}</p>}<p className="text-muted-foreground text-xs">{st.count} bid{st.count === 1 ? "" : "s"}{st.leader ? ` · leading: ${st.leader}` : ""}</p></div>
          <div><p className="text-muted-foreground text-xs">{st.status === "live" ? "Ends in" : "Ended"}</p><p className={cn("font-display text-2xl tabular-nums", st.status === "live" && left < 120000 && "text-destructive")}>{st.status === "live" ? countdown(left) : new Date(st.endsAt).toLocaleDateString()}</p>{st.reserve === "not_met" && st.status === "live" && <p className="text-muted-foreground text-xs">Reserve not met yet</p>}</div>
        </div>
        <BidPanel key={p.id} p={p} st={st} now={now} onState={onState} />
        {st.status === "live" && <HowBidding />}
        <Separator />
        <div>
          <h3 className="mb-2 text-sm font-medium">Bid history</h3>
          {st.bids.length ? (
            <ol className="max-h-56 space-y-1.5 overflow-y-auto text-sm" aria-label="Bid history">
              {st.bids.map((b, i) => (
                <li key={`${b.at}-${i}`} className={cn("flex items-center justify-between gap-3 rounded-lg px-2.5 py-1.5", i === 0 && "bg-accent/60")}>
                  <span className="font-mono">{b.name}</span><span className="text-muted-foreground text-xs">{ago(b.at, now)}</span><b className="ml-auto font-medium tabular-nums">{money(b.amount)}</b>
                </li>
              ))}
            </ol>
          ) : <p className="text-muted-foreground text-sm">No bids yet. Be the first!</p>}
        </div>
      </div>
    </div>
  );
  if (isPhone) return <Drawer repositionInputs={false} open={open} onOpenChange={onOpenChange}><DrawerContent className="max-h-[94dvh]"><div className="min-h-0 overflow-y-auto overscroll-contain" onFocusCapture={keepFieldInView}>{body}</div></DrawerContent></Drawer>;
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="max-h-[92dvh] gap-0 overflow-y-auto p-0 sm:max-w-[880px]">{body}</DialogContent></Dialog>;
}

// ---------- Section ----------
// How bidding works, shown in the bid window under the name, email and bid steps. These describe the auction rules
// (set in the checkout server), so they live here rather than in the Studio.
const BID_STEPS = [
  { title: "Confirm your email", text: "Enter your name and email, and we’ll email you a 6-digit code. You only need to do this once every 30 days on each device." },
  { title: "Place your bid", text: "Bid at least the minimum shown. Bids update live, and we’ll email you if someone outbids you so you can bid again." },
  { title: "The final minutes", text: "A bid in the last 2 minutes adds 2 more, so everyone gets a fair chance to respond. Some pieces have a reserve price they must reach to sell." },
  { title: "Win and pay", text: "When the timer ends, the highest bidder gets an email with a link to pay within 48 hours. Delivery, and GST/HST for addresses in Canada, are added when you pay." },
];
function HowBidding() {
  return (
    <details className="bg-secondary/40 group rounded-2xl border p-4 [&_summary::-webkit-details-marker]:hidden" open>
      <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-medium">
        How bidding works
        <span aria-hidden="true" className="text-muted-foreground text-xs transition-transform group-open:rotate-180">▾</span>
      </summary>
      <ol className="mt-3 grid gap-3">
        {BID_STEPS.map((st, k) => (
          <li key={k} className="flex gap-2.5">
            <span aria-hidden="true" className="bg-primary text-primary-foreground grid size-5 shrink-0 place-items-center rounded-full text-[11px] font-semibold">{k + 1}</span>
            <div>
              <p className="text-sm font-medium">{st.title}</p>
              <p className="text-muted-foreground mt-0.5 text-xs leading-relaxed">{st.text}</p>
            </div>
          </li>
        ))}
      </ol>
      <p className="text-muted-foreground mt-3 text-[11px]">Bids are binding and can’t be withdrawn once placed.</p>
    </details>
  );
}

export function Auctions() {
  const { shop, money, approx } = useStore();
  const a = shop.artist;
  const pieces = React.useMemo(() => shop.paintings.filter(isAuction), [shop.paintings]);
  const on = validCheckoutApi(a) && pieces.length > 0;
  const [states, setStates] = React.useState<Record<string, AuctionState>>({});
  const [skew, setSkew] = React.useState(0);
  const [openId, setOpenId] = React.useState<string | null>(null);
  const now = useNow(skew);
  const sectionRef = React.useRef<HTMLElement>(null);

  // Poll every 5 seconds while the tab is visible; stop when it's hidden.
  React.useEffect(() => {
    if (!on) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const load = async () => {
      try {
        const d = await getJson<{ auctions: AuctionState[]; now: string }>(api(a, "/api/auctions"));
        if (!alive) return;
        setSkew(Date.parse(d.now) - Date.now());
        setStates(Object.fromEntries(d.auctions.map((x) => [x.id, x])));
      } catch { /* keep the last known state; try again next tick */ }
    };
    const tick = () => { clearTimeout(timer); if (document.visibilityState !== "visible") return; load(); timer = setTimeout(tick, POLL_MS); };
    const onVisible = () => (document.visibilityState === "visible" ? tick() : clearTimeout(timer));
    tick();
    document.addEventListener("visibilitychange", onVisible);
    return () => { alive = false; clearTimeout(timer); document.removeEventListener("visibilitychange", onVisible); };
  }, [on, a]);

  const setOne = React.useCallback((s: AuctionState) => setStates((m) => ({ ...m, [s.id]: s })), []);
  const shown = pieces
    .map((p) => ({ p, st: states[p.id] }))
    .filter((x): x is { p: Painting; st: AuctionState } => Boolean(x.st) && (x.st.status === "live" || now - Date.parse(x.st.endsAt) < SHOW_CLOSED_MS))
    .sort((x, y) => Number(y.st.status === "live") - Number(x.st.status === "live") || Date.parse(x.st.endsAt) - Date.parse(y.st.endsAt));
  const anyLive = shown.some((x) => x.st.status === "live");

  // "#auctions" links (outbid emails) and "Bid in the auction" from a piece's page.
  React.useEffect(() => {
    if (anyLive && location.hash === "#auctions") sectionRef.current?.scrollIntoView({ behavior: reduceMotion() ? "auto" : "smooth" });
  }, [anyLive]);
  React.useEffect(() => {
    const onOpen = (e: Event) => { const id = (e as CustomEvent<string>).detail; setOpenId(id); sectionRef.current?.scrollIntoView({ behavior: reduceMotion() ? "auto" : "smooth" }); };
    addEventListener("open-auction", onOpen);
    return () => removeEventListener("open-auction", onOpen);
  }, []);

  if (!on || !anyLive) return null;
  const cur = shown.find((x) => x.p.id === openId);
  return (
    <section ref={sectionRef} id="auctions" aria-labelledby="auctions-title" className="relative isolate mx-auto max-w-[1180px] scroll-mt-16 py-6">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        {PETALS.map((pt, k) => <span key={k} className="petal" style={{ left: pt.left, "--s": `${pt.s}px`, "--t": `${pt.t}s`, "--d": `${pt.d}s`, "--dx": `${pt.dx}px` } as React.CSSProperties} />)}
      </div>
      <div className="mb-6 flex items-end justify-between gap-4">
        <div className="w-full">
          <h2 id="auctions-title" className="flex items-center gap-3 text-[2.2rem] leading-none"><span className="shimmer-text">Auctions</span> <Gavel className="text-primary gavel-tap size-7" strokeWidth={1.5} /></h2>
        </div>
      </div>
      <ul className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3">
        {shown.map(({ p, st }, i) => {
          const left = Date.parse(st.endsAt) - now;
          const live = st.status === "live";
          return (
            <li key={p.id} className={cn("bg-card flex min-w-0 flex-col overflow-hidden rounded-2xl border shadow-sm sm:rounded-3xl", live ? "auction-live tilt" : "card-in")} style={{ "--i": i } as React.CSSProperties} data-auction={p.id} {...(live ? tiltHandlers() : {})}>
              {live && <span aria-hidden="true" className="tilt-glare" />}
              <button type="button" className="group relative block overflow-hidden text-left" onClick={() => setOpenId(p.id)} aria-label={`${p.title}: ${live ? "place a bid" : "see the result"}`}>
                {live
                  ? <div className="auction-parallax scale-[1.06]"><FadeImage src={p.image} alt={p.alt || p.title} className="auction-drift aspect-[4/3] w-full object-cover" /></div>
                  : <FadeImage src={p.image} alt={p.alt || p.title} className="aspect-[4/3] w-full object-cover saturate-[.7] transition duration-500 group-hover:scale-[1.02]" />}
                {live && <>
                  <span aria-hidden="true" className="auction-ribbon">Live auction</span>
                  <span aria-hidden="true" className="auction-sheen" />
                  <span aria-hidden="true" className="sparkle" style={{ top: "18%", right: "14%", animationDelay: "0s" }} />
                  <span aria-hidden="true" className="sparkle" style={{ top: "62%", right: "26%", animationDelay: "1.1s" }} />
                  <span aria-hidden="true" className="sparkle" style={{ top: "38%", left: "18%", animationDelay: "2.2s" }} />
                </>}
                <span className="absolute top-3 left-3"><StatusBadge st={st} now={now} /></span>
              </button>
              <div className={cn("flex flex-1 flex-col gap-2 p-3 sm:gap-3 sm:p-5", live && "auction-aurora")}>
                <div>
                  <h3 className="font-display truncate text-base leading-snug sm:text-xl">{live ? <WaveTitle text={p.title} /> : p.title}</h3>
                  <p className="text-muted-foreground truncate text-[11px] sm:text-[13px]">{spec(p)}</p>
                </div>
                <div className="flex flex-col gap-1.5 sm:flex-row sm:items-end sm:justify-between sm:gap-3">
                  <div>
                    <p className="text-muted-foreground text-xs">{!live ? (st.status === "won" ? "Sold for" : "Highest bid") : st.high == null ? "Starting bid" : "Current bid"}</p>
                    <p className="font-display text-primary text-xl sm:text-2xl" data-testid="current-bid">{st.status === "ended" && st.high == null ? "—" : live ? <LivePrice value={st.high ?? st.start} text={money(st.high ?? st.start)} money={money} /> : money(st.high ?? st.start)}</p>
                    {approx(st.high ?? st.start) && <p className="text-muted-foreground text-xs">{approx(st.high ?? st.start)} · bids in CAD</p>}
                    <p className="text-muted-foreground text-xs">{live && st.count >= 3 && <span className="text-primary mr-1 font-medium"><span className="flicker" aria-hidden="true">🔥</span> Hot · </span>}{st.count} bid{st.count === 1 ? "" : "s"}{st.leader && live ? ` · ${st.leader}` : ""}</p>
                  </div>
                  <div className="sm:text-right">
                    <p className="text-muted-foreground flex items-center gap-1 text-xs sm:justify-end"><Clock className={cn("size-3", live && "clock-tick")} />{live ? "Ends in" : st.status === "won" ? "Sold at auction" : "Ended"}</p>
                    <p className={cn("font-medium tabular-nums", live && left < 3600000 && "text-destructive", live && left < 600000 && "urgent")} data-testid="countdown">{live ? <span key={countdown(left)} className={cn(left < 86400000 && "tick-slide")}>{countdown(left)}</span> : new Date(st.endsAt).toLocaleDateString()}</p>
                  </div>
                </div>
                {live && left < 86400000 && left > 0 && <div className="time-bar" role="presentation"><span style={{ width: `${Math.max(2, (left / 86400000) * 100)}%` }} /></div>}
                <div className={cn("mt-auto", live && "radar rounded-full")}><Button className={cn("h-9 w-full px-2 text-[13px] sm:h-10 sm:text-sm", live && "btn-shine")} variant={live ? "default" : "outline"} onClick={(e) => { if (live && !reduceMotion()) { confetti(e); setTimeout(() => setOpenId(p.id), 380); } else setOpenId(p.id); }}>{live ? <><Gavel /> Place bid</> : "See bids"}</Button></div>
              </div>
            </li>
          );
        })}
      </ul>
      <BidDialog p={cur?.p} st={cur?.st} now={now} open={Boolean(cur)} onOpenChange={(o) => !o && setOpenId(null)} onState={setOne} />
    </section>
  );
}
