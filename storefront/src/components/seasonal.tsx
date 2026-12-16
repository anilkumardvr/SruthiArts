// Seasonal touches: the little artist's outfit, small props in her scene, falling snow/petals/leaves/bubbles over
// the page, and Christmas lights under the header. All decoration only (aria-hidden), and still with reduced motion.
import * as React from "react";
import type { Season } from "@/lib/season";
import { reduceMotion } from "@/lib/shop";

const INK = "#3b1d2c";
const O = { stroke: INK, strokeWidth: 1.8, strokeLinejoin: "round", strokeLinecap: "round" } as const;

// ---------- Outfit: drawn around a head centred at (0,0) with radius 24, then placed with a transform ----------
export function Headwear({ season, transform }: { season: Season; transform: string }) {
  let hat: React.ReactNode = null;
  if (season === "christmas") hat = (
    <g>
      <path d="M-26 -14 Q-21 -38 3 -42 Q28 -44 37 -20 L31 -16 Q25 -31 12 -31 Q20 -23 22 -14 Z" fill="#c62828" {...O} />
      <rect x="-29" y="-19" width="56" height="10" rx="5" fill="#fff" {...O} />
      <circle cx="35" cy="-18" r="5.2" fill="#fff" {...O} />
    </g>
  );
  else if (season === "winter" || season === "autumn") {
    const [main, band, pom] = season === "winter" ? ["#5b8fbf", "#3f6f9c", "#fff"] : ["#e07a3c", "#b8541f", "#f2b544"];
    hat = (
      <g>
        <path d="M-25 -12 Q-25 -42 0 -42 Q25 -42 25 -12 Z" fill={main} {...O} />
        <path d="M-12 -38 L-12 -18 M0 -42 L0 -18 M12 -38 L12 -18" stroke={band} strokeWidth="1.4" opacity=".7" />
        <rect x="-27" y="-19" width="54" height="10" rx="4.5" fill={band} {...O} />
        <circle cx="0" cy="-44" r="6.2" fill={pom} {...O} />
      </g>
    );
  } else if (season === "summer") hat = (
    <g>
      <ellipse cx="0" cy="-22" rx="41" ry="7.5" fill="#f4d58d" {...O} />
      <path d="M-19 -22 Q-18 -45 1 -45 Q20 -45 19 -22 Z" fill="#f4d58d" {...O} />
      <path d="M-19 -29 Q0 -26 19 -29 L19 -24 Q0 -21 -19 -24 Z" fill="#fb923c" />
      <path d="M-12 -38 q4 -3 8 -2 M6 -40 q4 0 7 3" stroke="#c9a24a" strokeWidth="1" fill="none" />
      {/* sunglasses */}
      <rect x="-16" y="-1" width="13" height="8.5" rx="3.6" fill="#2b2b2b" {...O} strokeWidth={1.2} />
      <rect x="3" y="-1" width="13" height="8.5" rx="3.6" fill="#2b2b2b" {...O} strokeWidth={1.2} />
      <path d="M-3 2 L3 2" stroke={INK} strokeWidth="1.4" />
      <path d="M-13 1 l3 0 M6 1 l3 0" stroke="#fff" strokeWidth="1.1" strokeLinecap="round" opacity=".8" />
    </g>
  );
  else if (season === "spring") hat = (
    <g>
      <path d="M-24 -14 Q0 -30 24 -14" fill="none" stroke="#7bb48a" strokeWidth="2.2" strokeLinecap="round" />
      {[[-21, -16, "#f7b6c8"], [-11, -22, "#f8dc8a"], [0, -24, "#e0789c"], [11, -22, "#c9b6ea"], [21, -16, "#a9d3f0"]].map(([x, y, c], i) => (
        <g key={i} transform={`translate(${x} ${y})`}>
          {[0, 72, 144, 216, 288].map((a) => <circle key={a} cx={Math.cos((a * Math.PI) / 180) * 2.8} cy={Math.sin((a * Math.PI) / 180) * 2.8} r="2.6" fill={String(c)} stroke={INK} strokeWidth=".5" />)}
          <circle r="1.7" fill="#f2b544" />
        </g>
      ))}
    </g>
  );
  return hat ? <g transform={transform} className="season-outfit">{hat}</g> : null;
}

// Scarf, placed with the same head transform (sits at the neck, ~24 below the head's centre).
export function Scarf({ season, transform }: { season: Season; transform: string }) {
  const c = season === "christmas" ? ["#c62828", "#fff"] : season === "winter" ? ["#5b8fbf", "#dfeaf5"] : season === "autumn" ? ["#e07a3c", "#f2b544"] : null;
  if (!c) return null;
  return (
    <g transform={transform}>
      <path d="M-15 21 Q0 29 15 21 L15 28 Q0 36 -15 28 Z" fill={c[0]} {...O} strokeWidth={1.5} />
      <path className="season-scarf" d="M7 27 L12 45 L3 45 Z" fill={c[0]} {...O} strokeWidth={1.5} />
      <path d="M-9 24 L-9 31 M-1 26 L-1 33 M8 24 L8 31" stroke={c[1]} strokeWidth="1.5" opacity=".8" />
    </g>
  );
}

// ---------- The room she paints in: wall, picture, window with the season outside, curtains, floor, rug ----------
const SKY: Record<Season, string> = { classic: "#dff1fb", christmas: "#dbe9f5", winter: "#e3eef8", spring: "#e4f4ff", summer: "#a9dcff", autumn: "#fbe2c6" };
const HILL: Record<Season, string> = { classic: "#bfe3b0", christmas: "#ffffff", winter: "#ffffff", spring: "#c7e9b4", summer: "#a7d98f", autumn: "#e9c38f" };
export function RoomBackdrop({ season }: { season: Season }) {
  const id = React.useId().replace(/:/g, "");
  const snowy = season === "christmas" || season === "winter";
  const tree = (x: number, y: number, k: number) => {
    if (snowy) return (
      <g key={k}>
        <path d={`M${x} ${y - 22} L${x + 9} ${y - 8} L${x + 5} ${y - 8} L${x + 11} ${y + 2} L${x - 11} ${y + 2} L${x - 5} ${y - 8} L${x - 9} ${y - 8} Z`} fill="#2f7d4f" stroke={INK} strokeWidth=".7" />
        <path d={`M${x} ${y - 22} L${x + 5} ${y - 14} Q${x} ${y - 12} ${x - 5} ${y - 14} Z M${x - 7} ${y - 8} Q${x} ${y - 5} ${x + 7} ${y - 8} L${x + 9} ${y - 6} Q${x} ${y - 2} ${x - 9} ${y - 6} Z`} fill="#fff" />
        <rect x={x - 1.5} y={y + 2} width="3" height="4" fill="#8a5a3c" />
      </g>
    );
    const leaf = season === "spring" ? "#f7b6c8" : season === "summer" ? "#6fbf73" : season === "autumn" ? ["#e07a3c", "#c0392b", "#f2b544"][k % 3] : "#8fcf9a";
    return (
      <g key={k}>
        <rect x={x - 1.6} y={y - 6} width="3.2" height="12" fill="#8a5a3c" />
        <circle cx={x} cy={y - 12} r="10" fill={leaf} stroke={INK} strokeWidth=".7" />
        <circle cx={x - 6} cy={y - 7} r="6" fill={leaf} stroke={INK} strokeWidth=".7" />
        <circle cx={x + 6} cy={y - 8} r="6.5" fill={leaf} stroke={INK} strokeWidth=".7" />
        {season === "spring" && [[-4, -15], [3, -10], [-7, -6], [6, -14]].map(([dx, dy], j) => <circle key={j} cx={x + dx} cy={y + dy} r="1.3" fill="#fff" />)}
      </g>
    );
  };
  const falling = snowy ? { n: 10, fill: "#fff", r: 1.3 } : season === "spring" ? { n: 6, fill: "#f7b6c8", r: 1.5 } : season === "autumn" ? { n: 6, fill: "#e07a3c", r: 1.6 } : null;
  return (
    <g aria-hidden="true">
      <defs>
        <clipPath id={`win-${id}`}><rect x="256" y="26" width="86" height="64" /></clipPath>
        <pattern id={`dots-${id}`} width="14" height="14" patternUnits="userSpaceOnUse"><circle cx="3" cy="3" r="1.1" fill="var(--room-dot, #f4c8d4)" /></pattern>
      </defs>
      {/* wall, wallpaper dots, skirting board, floor and rug */}
      <rect x="0" y="0" width="360" height="168" rx="14" fill="var(--room-wall, #fdeef2)" />
      <rect x="0" y="0" width="360" height="168" rx="14" fill={`url(#dots-${id})`} opacity=".7" />
      <rect x="0" y="162" width="360" height="6" fill="var(--room-trim, #fff)" />
      <path d="M0 168 L360 168 L360 184 L0 184 Z" fill="var(--room-floor, #e8c9a8)" />
      <path d="M40 168 L36 184 M110 168 L108 184 M180 168 L180 184 M250 168 L252 184 M320 168 L324 184" stroke="#c9a27e" strokeWidth="1" />
      <ellipse cx="128" cy="175" rx="100" ry="7" fill="var(--room-rug, #f7b6c8)" opacity=".75" />
      {/* a small framed picture on the wall */}
      <rect x="10" y="22" width="40" height="32" rx="2" fill="#fff" stroke={INK} strokeWidth="1.2" />
      <rect x="14" y="26" width="32" height="24" fill="#e4f4ff" />
      <path d="M14 50 L24 38 L31 45 L36 40 L46 50 Z" fill="#8fcf9a" />
      <circle cx="39" cy="32" r="3" fill="#f2c94c" />
      {/* window: the season outside */}
      <g clipPath={`url(#win-${id})`}>
        <rect x="256" y="26" width="86" height="64" fill={SKY[season]} />
        {season === "summer" && (
          <g>
            <g className="season-sun" style={{ transformOrigin: "326px 40px" }}>
              {Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * Math.PI * 2; return <path key={i} d={`M${326 + Math.cos(a) * 11} ${40 + Math.sin(a) * 11} L${326 + Math.cos(a) * 15} ${40 + Math.sin(a) * 15}`} stroke="#f2b544" strokeWidth="2" strokeLinecap="round" />; })}
            </g>
            <circle cx="326" cy="40" r="8" fill="#ffd36b" stroke={INK} strokeWidth=".8" />
            <circle cx="323.5" cy="39" r=".8" fill={INK} /><circle cx="328.5" cy="39" r=".8" fill={INK} />
            <path d="M323.5 42 q2.5 2 5 0" fill="none" stroke={INK} strokeWidth=".8" />
          </g>
        )}
        {!snowy && <path className="win-cloud" d="M268 40 a5 5 0 0 1 9 -3 a6 6 0 0 1 11 3 a4 4 0 0 1 0 7 h-20 a3.5 3.5 0 0 1 0 -7 z" fill="#fff" opacity=".9" />}
        <path d="M256 74 Q278 62 298 72 T342 68 L342 90 L256 90 Z" fill={HILL[season]} />
        {[[268, 82], [290, 78], [330, 83]].map(([x, y], k) => tree(x, y, k))}
        {season === "winter" && (
          <g>
            <circle cx="312" cy="84" r="5.5" fill="#fff" stroke={INK} strokeWidth=".7" />
            <circle cx="312" cy="76" r="4" fill="#fff" stroke={INK} strokeWidth=".7" />
            <path d="M312 76.5 l3 1 -3 .6 Z" fill="#fb923c" />
            <path d="M308.5 72.5 L315.5 72.5 L314.6 70.8 L309.4 70.8 Z M310.2 70.8 L310.4 67.6 L313.6 67.6 L313.8 70.8" fill={INK} />
          </g>
        )}
        {snowy && (
          // a little red cardinal on a branch
          <g>
            <path d="M284 60 L300 64" stroke="#8a5a3c" strokeWidth="1.6" strokeLinecap="round" />
            <path d="M296 62 q-4 -7 1 -10 l1.5 -2.5 1 3 q4 3 1.5 8 Z" fill="#d32f2f" stroke={INK} strokeWidth=".6" />
            <path d="M300.5 54 l2.5 1 -2.5 .8 Z" fill="#f2b544" />
            <circle cx="299.3" cy="54.3" r=".6" fill={INK} />
          </g>
        )}
        {!snowy && [0, 1].map((k) => (
          <path key={k} className="win-bird" style={{ animationDelay: `${k * -4.5}s` }} d={`M250 ${38 + k * 9} q3 -3 6 0 q3 -3 6 0`} fill="none" stroke={INK} strokeWidth="1" strokeLinecap="round" />
        ))}
        {falling && Array.from({ length: falling.n }, (_, k) => (
          <circle key={k} className="win-fall" style={{ animationDelay: `${(-k * 0.53).toFixed(2)}s`, animationDuration: `${(4 + (k % 4) * 0.7).toFixed(1)}s` }} cx={260 + ((k * 37) % 80)} cy="20" r={falling.r} fill={falling.fill} stroke={snowy ? "#b9d3e8" : "none"} strokeWidth=".4" />
        ))}
      </g>
      {/* frame, panes, sill */}
      <rect x="253" y="23" width="92" height="70" rx="3" fill="none" stroke="#fff" strokeWidth="6" />
      <rect x="250" y="20" width="98" height="76" rx="4" fill="none" stroke={INK} strokeWidth="1.3" />
      <rect x="256" y="26" width="86" height="64" fill="none" stroke={INK} strokeWidth=".8" />
      <path d="M299 26 L299 90 M256 58 L342 58" stroke="#fff" strokeWidth="3" />
      <rect x="244" y="94" width="110" height="6" rx="2" fill="#fff" stroke={INK} strokeWidth="1.1" />
      {season === "christmas" && (
        // a wreath on the window
        <g>
          <circle cx="299" cy="58" r="9" fill="none" stroke="#2f7d4f" strokeWidth="5" />
          {[0, 1, 2, 3, 4, 5].map((k) => <circle key={k} cx={299 + Math.cos(k * 1.05) * 9} cy={58 + Math.sin(k * 1.05) * 9} r="1.3" fill="#d32f2f" />)}
          <path d="M295 66 l4 -3 4 3 -4 1 Z" fill="#d32f2f" />
        </g>
      )}
      {/* curtains and rod */}
      <path d="M238 14 L360 14" stroke="#b07a52" strokeWidth="2.2" strokeLinecap="round" />
      <path className="curtain-l" d="M241 14 L258 14 Q252 50 256 92 Q250 100 242 104 Q246 60 241 14 Z" fill="var(--room-curtain, #e0789c)" stroke={INK} strokeWidth="1" />
      <path className="curtain-r" d="M357 14 L340 14 Q346 50 342 92 Q348 100 356 104 Q352 60 357 14 Z" fill="var(--room-curtain, #e0789c)" stroke={INK} strokeWidth="1" />
      <path d="M246 30 Q248 60 246 92 M352 30 Q350 60 352 92" stroke="#fff" strokeOpacity=".35" strokeWidth="1.4" fill="none" />
    </g>
  );
}

// ---------- Little props in the artist's scene (viewBox 0 0 360 184) ----------
export function SceneProps({ season }: { season: Season }) {
  if (season === "christmas") return (
    <g aria-hidden="true">
      {/* a small decorated tree at the far left */}
      <path d="M24 108 L40 138 L31 138 L44 160 L4 160 L17 138 L8 138 Z" fill="#2f7d4f" {...O} strokeWidth={1.5} />
      <rect x="20" y="160" width="8" height="9" fill="#a0673f" {...O} strokeWidth={1.2} />
      <path className="season-star" d="M24 99 l2.6 5.4 5.8 .8 -4.2 4 1 5.8 -5.2 -2.8 -5.2 2.8 1 -5.8 -4.2 -4 5.8 -.8 Z" fill="#f2c94c" {...O} strokeWidth={1} />
      {[[19, 130, "#e0789c"], [30, 128, "#f2c94c"], [24, 147, "#6aa9d8"], [14, 154, "#f2c94c"], [35, 152, "#e0789c"]].map(([x, y, c], i) => <circle key={i} className="season-bulb" style={{ animationDelay: `${i * 0.3}s` }} cx={Number(x)} cy={Number(y)} r="2.6" fill={String(c)} />)}
      {/* presents by the easel */}
      <rect x="236" y="154" width="16" height="14" rx="1.5" fill="#c62828" {...O} strokeWidth={1.2} />
      <path d="M244 154 L244 168 M236 160 L252 160" stroke="#f2c94c" strokeWidth="2" />
      <path d="M244 154 q-5 -6 -7 -1 q3 2 7 1 q5 -6 7 -1 q-3 2 -7 1" fill="none" stroke="#f2c94c" strokeWidth="1.4" />
      {/* string of lights across the top */}
      <path d="M150 6 Q205 26 258 6 T352 8" fill="none" stroke={INK} strokeOpacity=".45" strokeWidth="1.2" />
      {[[163, 13], [180, 18], [197, 20], [214, 19], [231, 15], [248, 9], [272, 9], [290, 15], [308, 16], [326, 13], [344, 9]].map(([x, y], i) => (
        <ellipse key={i} className="season-bulb" style={{ animationDelay: `${(i % 4) * 0.35}s` }} cx={x} cy={y + 4} rx="2.6" ry="3.6" fill={["#e0789c", "#f2c94c", "#6aa9d8", "#7bb48a"][i % 4]} {...O} strokeWidth={0.6} />
      ))}
    </g>
  );
  if (season === "winter") return (
    <g aria-hidden="true">
      {/* hot cocoa on a little table */}
      <path d="M6 140 L42 140 M10 140 L12 168 M38 140 L36 168" stroke="#b07a52" strokeWidth="3" strokeLinecap="round" />
      <rect x="15" y="124" width="16" height="15" rx="3" fill="#5b8fbf" {...O} strokeWidth={1.3} />
      <path d="M31 128 q6 0 6 5 q0 5 -6 5" fill="none" stroke={INK} strokeWidth="1.3" />
      <ellipse cx="23" cy="125" rx="7" ry="2" fill="#7a4a2e" />
      <path className="season-steam" d="M19 119 q-3 -5 0 -9 M24 118 q3 -6 0 -11 M28 120 q-2 -4 0 -7" fill="none" stroke="#a7b8c8" strokeWidth="1.4" strokeLinecap="round" />
    </g>
  );
  if (season === "summer") return (
    <g aria-hidden="true">
      {/* beach ball */}
      <g className="season-ball">
        <circle cx="24" cy="158" r="12" fill="#fff" {...O} strokeWidth={1.4} />
        <path d="M24 146 Q16 158 24 170 Q10 162 13 151 Z" fill="#fb923c" />
        <path d="M24 146 Q32 158 24 170 Q38 162 35 151 Z" fill="#6aa9d8" />
        <circle cx="24" cy="158" r="12" fill="none" {...O} strokeWidth={1.4} />
      </g>
    </g>
  );
  if (season === "autumn") return (
    <g aria-hidden="true">
      <ellipse cx="24" cy="160" rx="16" ry="11" fill="#e07a3c" {...O} strokeWidth={1.4} />
      <path d="M16 151 Q14 160 16 170 M32 151 Q34 160 32 170 M24 149 L24 171" stroke="#b8541f" strokeWidth="1.2" fill="none" />
      <path d="M24 149 q1 -6 5 -7" stroke="#5a7d3a" strokeWidth="2.4" fill="none" strokeLinecap="round" />
      <path d="M30 144 q6 -3 7 2 q-4 2 -7 -2" fill="#7bb48a" {...O} strokeWidth={0.8} />
      {[[236, 166, "#e07a3c"], [252, 168, "#c0392b"], [292, 167, "#f2b544"]].map(([x, y, c], i) => <path key={i} d={`M${x} ${y} q4 -6 8 0 q-4 3 -8 0`} fill={String(c)} {...O} strokeWidth={0.6} />)}
    </g>
  );
  if (season === "spring") return (
    <g aria-hidden="true">
      {[[12, "#e0789c"], [26, "#f8dc8a"], [38, "#c9b6ea"]].map(([x, c], i) => (
        <g key={i} className="season-tulip" style={{ animationDelay: `${i * 0.4}s` }}>
          <path d={`M${x} 170 L${x} 148`} stroke="#5a9a63" strokeWidth="2" />
          <path d={`M${x} 160 q-6 -4 -7 -10 q5 2 7 8`} fill="#7bb48a" />
          <path d={`M${Number(x) - 5} 140 Q${x} 134 ${Number(x) + 5} 140 L${Number(x) + 4} 148 Q${x} 151 ${Number(x) - 4} 148 Z`} fill={String(c)} {...O} strokeWidth={1} />
        </g>
      ))}
      <g className="season-butterfly">
        <path d="M300 30 q-9 -10 -12 0 q3 6 12 0 q9 -10 12 0 q-3 6 -12 0" fill="#c9b6ea" {...O} strokeWidth={0.9} />
        <path d="M300 25 L300 36" stroke={INK} strokeWidth="1.2" />
      </g>
    </g>
  );
  return null;
}

// ---------- A few falling snowflakes / petals / leaves or rising bubbles, only around the artist's scene ----------
const PARTICLE = { christmas: "snow", winter: "snow", spring: "petal", summer: "bubble", autumn: "leaf" } as const;
export function SeasonFX({ season }: { season: Season }) {
  const [n, setN] = React.useState(0);
  React.useEffect(() => { setN(reduceMotion() ? 0 : 9); }, []);
  if (season === "classic" || !n) return null;
  const kind = PARTICLE[season];
  const leafColors = ["#e07a3c", "#c0392b", "#f2b544", "#b8541f"];
  const petalColors = ["#f7b6c8", "#fde6ec", "#e0789c"];
  return (
    <div aria-hidden="true" className={`season-fx season-fx-${kind}`}>
      {Array.from({ length: n }, (_, i) => {
        const r = (k: number) => ((Math.sin((i + 1) * k) + 1) / 2); // steady pseudo-random per particle
        const style = { left: `${r(12.9898) * 100}%`, "--size": `${7 + r(78.233) * (kind === "snow" ? 6 : 8)}px`, "--dur": `${7 + r(4.1) * 5}s`, "--delay": `${-r(7.7) * 12}s`, "--drift": `${(r(3.3) - 0.5) * 50}px` } as React.CSSProperties;
        return (
          <span key={i} className="fx" style={style}>
            {kind === "snow" && <svg viewBox="-10 -10 20 20"><g stroke="#9fc3dd" strokeWidth="1.6" strokeLinecap="round">{[0, 60, 120].map((a) => <path key={a} d="M0 -8 L0 8 M-2.5 -6 L0 -3.5 L2.5 -6 M-2.5 6 L0 3.5 L2.5 6" transform={`rotate(${a})`} />)}</g></svg>}
            {kind === "petal" && <svg viewBox="-10 -10 20 20"><path d="M0 -8 C6 -4 6 4 0 8 C-6 4 -6 -4 0 -8 Z" fill={petalColors[i % 3]} stroke="#e0789c" strokeWidth=".6" /></svg>}
            {kind === "leaf" && <svg viewBox="-10 -10 20 20"><path d="M0 -9 L2.4 -4 L7 -6 L5 -1 L9 1 L4 3 L5 8 L0 5 L-5 8 L-4 3 L-9 1 L-5 -1 L-7 -6 L-2.4 -4 Z" fill={leafColors[i % 4]} stroke="#7a3b16" strokeWidth=".5" /></svg>}
            {kind === "bubble" && <svg viewBox="-10 -10 20 20"><circle r="8.5" fill="rgba(169,211,240,.25)" stroke="#7fb3d5" strokeWidth=".9" /><path d="M-4 -4 q2 -3 5 -3" stroke="#fff" strokeWidth="1.4" fill="none" strokeLinecap="round" /></svg>}
          </span>
        );
      })}
    </div>
  );
}

// ---------- Christmas lights hanging under the header ----------
export function HeaderTrim({ season }: { season: Season }) {
  if (season !== "christmas") return null;
  const bulbs = Array.from({ length: 28 }, (_, i) => i);
  return (
    <svg aria-hidden="true" className="header-lights" viewBox="0 0 1400 26" preserveAspectRatio="none">
      <path d={`M0 4 ${bulbs.map((i) => `Q${i * 50 + 25} 16 ${(i + 1) * 50} 4`).join(" ")}`} fill="none" stroke="#2f5d3a" strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
      {bulbs.map((i) => (
        <g key={i} transform={`translate(${i * 50 + 25} 11)`}>
          <rect x="-2" y="-1" width="4" height="3.5" fill="#2f5d3a" />
          <ellipse className="season-bulb" style={{ animationDelay: `${(i % 5) * 0.3}s` }} cy="7" rx="3.6" ry="5.4" fill={["#e53935", "#f2c94c", "#43a047", "#1e88e5", "#fb8c00"][i % 5]} />
        </g>
      ))}
    </svg>
  );
}
