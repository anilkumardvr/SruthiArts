import * as React from "react";

import { type Painting, inches } from "@/lib/shop";
import { cn } from "@/lib/utils";

// "See it framed": the painting (squared up, no background) in a drawn frame, in a place that suits its size, with the
// furniture drawn to the same scale: small ones on a reading table, medium ones beside a TV, large ones over a sofa.
// Only for posts with "framed" on. The frame is a picture idea, never part of the sale, and the caption says so.
const FRAMES = [
  { id: "wood", label: "Wood", swatch: "#a9794c", sides: ["#bd8d5e", "#8f6239", "#7d5330", "#a87a4b"] },
  { id: "black", label: "Black", swatch: "#26211f", sides: ["#3b3532", "#1d1917", "#14110f", "#2d2826"] },
  { id: "white", label: "White", swatch: "#fbf9f5", sides: ["#ffffff", "#e4dfd7", "#d6d0c6", "#f3efe8"] },
  { id: "gold", label: "Gold", swatch: "#c9a04a", sides: ["#e6c675", "#b0862f", "#96701f", "#d2ab55"] },
];
let lastFrame = "wood"; // the buyer's pick stays while they look at other paintings

// Drawing units per inch, and the frame's own widths in inches (moulding and white mat).
const PLACES = {
  table: { unit: 26, bar: 0.55, mat: 0.6, where: "on a reading table" },
  tv: { unit: 15, bar: 0.7, mat: 0.9, where: "beside a 32-inch TV" },
  wall: { unit: 13, bar: 0.9, mat: 1.4, where: "above a sofa" },
};
const placeFor = (longest: number): keyof typeof PLACES => (longest <= 7.5 ? "table" : longest <= 10.5 ? "tv" : "wall");

function Frame({ x, y, w, h, bar, mat, sides, src, label }: { x: number; y: number; w: number; h: number; bar: number; mat: number; sides: string[]; src: string; label: string }) {
  const r = x + w, b = y + h, i = [x + bar, y + bar, r - bar, b - bar];
  const [ax, ay, aw, ah] = [i[0] + mat, i[1] + mat, w - 2 * (bar + mat), h - 2 * (bar + mat)];
  return (
    <g>
      <polygon points={`${x},${y} ${r},${y} ${i[2]},${i[1]} ${i[0]},${i[1]}`} fill={sides[0]} />
      <polygon points={`${r},${y} ${r},${b} ${i[2]},${i[3]} ${i[2]},${i[1]}`} fill={sides[1]} />
      <polygon points={`${r},${b} ${x},${b} ${i[0]},${i[3]} ${i[2]},${i[3]}`} fill={sides[2]} />
      <polygon points={`${x},${b} ${x},${y} ${i[0]},${i[1]} ${i[0]},${i[3]}`} fill={sides[3]} />
      <rect x={x} y={y} width={w} height={h} fill="none" stroke="#000" strokeOpacity=".18" strokeWidth=".8" />
      <rect x={i[0]} y={i[1]} width={i[2] - i[0]} height={i[3] - i[1]} fill="#fdfcf9" />
      <path d={`M${i[0]} ${i[1]}H${i[2]}v3H${i[0] + 3}V${i[3]}h-3Z`} fill="#000" opacity=".12" />
      <image href={src} x={ax} y={ay} width={aw} height={ah} preserveAspectRatio="none" role="img" aria-label={label} />
      <rect x={ax} y={ay} width={aw} height={ah} fill="none" stroke="#000" strokeOpacity=".22" strokeWidth=".8" />
    </g>
  );
}

// Each place is drawn in a 400 × 410 picture; "wide" fills cover any screen shape around it.
const Table = () => (
  <g>
    <rect x="-900" y="-600" width="2200" height="1400" fill="#efe2d9" />
    <path d="M-60 -200H250L90 345H-220Z" fill="#fff" opacity=".3" />
    <ellipse cx="66" cy="160" rx="150" ry="130" fill="#fff3d2" opacity=".6" />
    <rect x="-900" y="336" width="2200" height="500" fill="#c69a6e" />
    <rect x="-900" y="336" width="2200" height="3" fill="#e0bc95" />
    <path d="M-900 362H1300M-900 392H1300" stroke="#b08257" strokeWidth="1" opacity=".6" />
    {/* lamp */}
    <ellipse cx="66" cy="361" rx="46" ry="6" fill="#7a5230" opacity=".28" />
    <rect x="62" y="150" width="8" height="200" fill="#b58a3c" />
    <path d="M30 356q0 -14 36 -14t36 14Z" fill="#a67a2f" />
    <path d="M34 66H98L126 154H6Z" fill="#fbe9c4" /><path d="M34 66H98L126 154H6Z" fill="none" stroke="#e2c68d" strokeWidth="1.5" />
    {/* books and a cup */}
    <ellipse cx="386" cy="360" rx="82" ry="6" fill="#7a5230" opacity=".28" />
    <rect x="312" y="330" width="190" height="28" rx="3" fill="#a8325e" /><rect x="312" y="335" width="190" height="3" fill="#fff" opacity=".35" />
    <rect x="322" y="305" width="180" height="25" rx="3" fill="#5f7f8f" /><rect x="322" y="322" width="180" height="3" fill="#fff" opacity=".35" />
    <path d="M334 224H398V288q0 17 -17 17H351q-17 0 -17 -17Z" fill="#fffaf3" /><path d="M398 240h9q15 0 15 18t-15 18h-9" fill="none" stroke="#fffaf3" strokeWidth="7" />
    <path d="M334 224H398" stroke="#d9c7b5" strokeWidth="3" /><path d="M334 252H398" stroke="#e59a8f" strokeWidth="5" />
  </g>
);
const Tv = () => (
  <g>
    <rect x="-900" y="-600" width="2200" height="1400" fill="#e9e3da" />
    <path d="M120 -200H420L300 345H0Z" fill="#fff" opacity=".28" />
    {/* 32-inch TV: about 28 × 16 inches */}
    <g transform="translate(-34 0)">
    <path d="M-20 322H34L44 343H-30Z" fill="#26262a" /><path d="M130 322H184L194 343H120Z" fill="#26262a" />
    <rect x="-206" y="82" width="426" height="243" rx="5" fill="#1b1b1f" />
    <rect x="-200" y="88" width="414" height="229" fill="#34465a" />
    <path d="M-200 250Q-90 190 20 236T214 206V317H-200Z" fill="#25384a" /><path d="M-200 288Q-40 246 90 280T214 262V317H-200Z" fill="#1b2b3a" />
    <circle cx="128" cy="138" r="20" fill="#f3d9a6" opacity=".85" />
    <path d="M60 88H214V200Z" fill="#fff" opacity=".07" />
    </g>
    {/* console */}
    <rect x="-900" y="342" width="2200" height="13" fill="#d2a87c" /><rect x="-900" y="342" width="2200" height="2.5" fill="#ecc9a2" />
    <rect x="-900" y="355" width="2200" height="500" fill="#b5895e" />
    <path d="M-900 356H1300" stroke="#7a5230" strokeOpacity=".4" strokeWidth="3" />
    <path d="M10 366V900M210 366V900M410 366V900M610 366V900M-190 366V900" stroke="#8f6841" strokeWidth="2" /><path d="M96 384h28M296 384h28M496 384h28" stroke="#6d4c2d" strokeWidth="4" strokeLinecap="round" />
  </g>
);
const Sofa = () => (
  <g>
    <rect x="-1500" y="-1200" width="3400" height="2400" fill="#eadcd5" />
    <path d="M-120 -400H180L-40 420H-340Z" fill="#fff" opacity=".28" />
    <path d="M-330 900V352q0 -30 30 -30H700q30 0 30 30V900Z" fill="#7d9489" />
    <path d="M-330 352q0 -30 30 -30H700q30 0 30 30" fill="none" stroke="#97aca1" strokeWidth="4" />
    <path d="M200 326V900" stroke="#64796f" strokeWidth="2.5" />
    <rect x="-66" y="348" width="170" height="170" rx="22" transform="rotate(-9 20 430)" fill="#d98f86" />
    <path d="M-40 372q60 14 120 -4" stroke="#c4776e" strokeWidth="2" fill="none" />
    <rect x="292" y="350" width="170" height="170" rx="22" transform="rotate(8 380 430)" fill="#f0dfc4" />
    <path d="M318 372q60 16 120 6" stroke="#d8c19c" strokeWidth="2" fill="none" />
  </g>
);

export function FramedView({ p, className }: { p: Painting; className?: string }) {
  const [id, setId] = React.useState(lastFrame);
  const frame = FRAMES.find((f) => f.id === id) || FRAMES[0];
  const blur = React.useId();
  // The picture's own proportions keep the painting undistorted even when the typed size is a little off.
  const [ratio, setRatio] = React.useState(0);
  const src = p.frameImage || "";
  React.useEffect(() => {
    let live = true;
    const im = new Image();
    im.onload = () => { if (live && im.naturalHeight) setRatio(im.naturalWidth / im.naturalHeight); };
    im.src = src;
    return () => { live = false; };
  }, [src]);
  const known = Number(p.width) > 0 && Number(p.height) > 0;
  const typed = known ? [Number(p.width) / 2.54, Number(p.height) / 2.54] : [9, 12];
  const shape = ratio || typed[0] / typed[1];
  const aw = shape > 1 ? typed[1] * shape : typed[0], ah = shape > 1 ? typed[1] : typed[0] / shape;
  const place = placeFor(Math.max(aw, ah));
  const { unit, bar, mat, where } = PLACES[place];
  const edge = 2 * (bar + mat);
  // Very large paintings: the whole room steps back until the frame fits.
  const k = place === "wall" ? Math.min(1, 236 / ((ah + edge) * unit), 350 / ((aw + edge) * unit)) : 1;
  const u = unit * k, w = (aw + edge) * u, h = (ah + edge) * u;
  const at = place === "table" ? [212 - w / 2, 362 - h] : place === "tv" ? [206, 350 - h] : [200 - w / 2, 290 - h];
  const shift = place === "tv" ? Math.min(0, 352 - (at[0] + w)) : 0; // keep a wide frame in the picture
  return (
    <div className={cn("flex w-full flex-col", className)}>
      <div className="relative min-h-0 flex-1 overflow-hidden bg-[#ecdfd7]">
        <svg className="absolute inset-0 size-full" viewBox="0 0 400 410" preserveAspectRatio={place === "wall" ? "xMidYMid slice" : "xMidYMax slice"} data-place={place}>
          <defs><filter id={blur} x="-30%" y="-30%" width="160%" height="170%"><feGaussianBlur stdDeviation="7" /></filter></defs>
          <g transform={`translate(${shift} 0)`}>
            <g aria-hidden="true" transform={k < 1 ? `translate(200 322) scale(${k}) translate(-200 -322)` : undefined}>{place === "table" ? <Table /> : place === "tv" ? <Tv /> : <Sofa />}</g>
            {place === "wall"
              ? <rect x={at[0] + 3} y={at[1] + 10} width={w - 2} height={h} fill="#5a382a" opacity=".38" filter={`url(#${blur})`} />
              : <><rect x={at[0] + 6} y={at[1] + 8} width={w} height={h - 12} fill="#5a382a" opacity=".26" filter={`url(#${blur})`} /><ellipse cx={at[0] + w / 2 + 4} cy={at[1] + h} rx={w / 2 + 6} ry="4.5" fill="#4a2f1c" opacity=".35" /></>}
            <Frame x={at[0]} y={at[1]} w={w} h={h} bar={bar * u} mat={mat * u} sides={frame.sides} src={src} label={`${p.alt || p.title}, shown in a ${frame.label.toLowerCase()} frame ${where}`} />
          </g>
        </svg>
      </div>
      <div className="bg-card flex items-center justify-between gap-3 px-4 pt-2.5 pb-7">
        <p className="text-muted-foreground text-xs leading-snug">
          {known && <><b className="text-foreground font-medium">{inches(Number(p.width))} × {inches(Number(p.height))} in</b>, shown {where}. </>}Frame is for display only, not for sale.
        </p>
        <div role="radiogroup" aria-label="Frame colour" className="flex shrink-0 gap-2">
          {FRAMES.map((f) => (
            <button key={f.id} type="button" role="radio" aria-checked={f.id === id} aria-label={f.label} title={f.label}
              onClick={() => { lastFrame = f.id; setId(f.id); }}
              className={cn("size-7 rounded-full border border-black/20 outline-none transition-shadow focus-visible:ring-[3px] focus-visible:ring-ring", f.id === id && "ring-primary ring-2 ring-offset-2")}
              style={{ background: f.swatch }} />
          ))}
        </div>
      </div>
    </div>
  );
}
