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
      <path d="M150 14 Q205 34 258 14 T352 16" fill="none" stroke={INK} strokeOpacity=".45" strokeWidth="1.2" />
      {[[163, 21], [180, 26], [197, 28], [214, 27], [231, 23], [248, 17], [272, 17], [290, 23], [308, 24], [326, 21], [344, 17]].map(([x, y], i) => (
        <ellipse key={i} className="season-bulb" style={{ animationDelay: `${(i % 4) * 0.35}s` }} cx={x} cy={y + 4} rx="2.6" ry="3.6" fill={["#e0789c", "#f2c94c", "#6aa9d8", "#7bb48a"][i % 4]} {...O} strokeWidth={0.6} />
      ))}
    </g>
  );
  if (season === "winter") return (
    <g aria-hidden="true">
      {/* snowman */}
      <circle cx="24" cy="152" r="15" fill="#fff" {...O} strokeWidth={1.5} />
      <circle cx="24" cy="128" r="11" fill="#fff" {...O} strokeWidth={1.5} />
      <circle cx="20.5" cy="126" r="1.3" fill={INK} /><circle cx="27.5" cy="126" r="1.3" fill={INK} />
      <path d="M24 129 l7 2 -7 1 Z" fill="#fb923c" />
      <path d="M12 116 L36 116 L33 111 L15 111 Z M17 111 L18 102 L30 102 L31 111" fill={INK} />
      <path d="M14 136 Q24 142 34 136" fill="none" stroke="#5b8fbf" strokeWidth="4" strokeLinecap="round" />
      <circle cx="24" cy="148" r="1.4" fill={INK} /><circle cx="24" cy="156" r="1.4" fill={INK} />
      {/* snow drifts */}
      <path d="M0 172 Q40 160 90 170 T190 168 T300 166 T360 170 L360 184 L0 184 Z" fill="#fff" opacity=".9" />
    </g>
  );
  if (season === "summer") return (
    <g aria-hidden="true">
      <g className="season-sun" style={{ transformOrigin: "330px 30px" }}>
        {Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * Math.PI * 2; return <path key={i} d={`M${330 + Math.cos(a) * 19} ${30 + Math.sin(a) * 19} L${330 + Math.cos(a) * 27} ${30 + Math.sin(a) * 27}`} stroke="#f2b544" strokeWidth="3" strokeLinecap="round" />; })}
      </g>
      <circle cx="330" cy="30" r="14" fill="#ffd36b" {...O} strokeWidth={1.4} />
      <circle cx="325" cy="28" r="1.3" fill={INK} /><circle cx="335" cy="28" r="1.3" fill={INK} />
      <path d="M325 33 q5 4 10 0" fill="none" stroke={INK} strokeWidth="1.2" strokeLinecap="round" />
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

// ---------- Falling snow / petals / leaves, rising bubbles: over the whole page ----------
const PARTICLE = { christmas: "snow", winter: "snow", spring: "petal", summer: "bubble", autumn: "leaf" } as const;
export function SeasonFX({ season }: { season: Season }) {
  const [n, setN] = React.useState(0);
  React.useEffect(() => { setN(reduceMotion() ? 0 : innerWidth < 640 ? 14 : 24); }, []);
  if (season === "classic" || !n) return null;
  const kind = PARTICLE[season];
  const leafColors = ["#e07a3c", "#c0392b", "#f2b544", "#b8541f"];
  const petalColors = ["#f7b6c8", "#fde6ec", "#e0789c"];
  return (
    <div aria-hidden="true" className={`season-fx season-fx-${kind}`}>
      {Array.from({ length: n }, (_, i) => {
        const r = (k: number) => ((Math.sin((i + 1) * k) + 1) / 2); // steady pseudo-random per particle
        const style = { left: `${r(12.9898) * 100}%`, "--size": `${8 + r(78.233) * (kind === "snow" ? 10 : 12)}px`, "--dur": `${(kind === "bubble" ? 10 : 9) + r(4.1) * 9}s`, "--delay": `${-r(7.7) * 18}s`, "--drift": `${(r(3.3) - 0.5) * 120}px` } as React.CSSProperties;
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
