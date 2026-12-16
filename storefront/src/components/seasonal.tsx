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
  // One big glass window filling the wall behind her: x 14–346, y 10–138.
  const tree = (x: number, y: number, s: number, k: number) => {
    if (snowy) return (
      <g key={k} transform={`translate(${x} ${y}) scale(${s})`}>
        <path d="M0 -22 L9 -8 L5 -8 L11 2 L-11 2 L-5 -8 L-9 -8 Z" fill="#2f7d4f" stroke={INK} strokeWidth=".7" />
        <path d="M0 -22 L5 -14 Q0 -12 -5 -14 Z M-7 -8 Q0 -5 7 -8 L9 -6 Q0 -2 -9 -6 Z" fill="#fff" />
        <rect x="-1.5" y="2" width="3" height="4" fill="#8a5a3c" />
      </g>
    );
    const leaf = season === "spring" ? "#f7b6c8" : season === "summer" ? "#6fbf73" : season === "autumn" ? ["#e07a3c", "#c0392b", "#f2b544"][k % 3] : "#8fcf9a";
    return (
      <g key={k} transform={`translate(${x} ${y}) scale(${s})`}>
        <rect x="-1.6" y="-6" width="3.2" height="12" fill="#8a5a3c" />
        <circle cx="0" cy="-12" r="10" fill={leaf} stroke={INK} strokeWidth=".7" />
        <circle cx="-6" cy="-7" r="6" fill={leaf} stroke={INK} strokeWidth=".7" />
        <circle cx="6" cy="-8" r="6.5" fill={leaf} stroke={INK} strokeWidth=".7" />
        {season === "spring" && [[-4, -15], [3, -10], [-7, -6], [6, -14]].map(([dx, dy], j) => <circle key={j} cx={dx} cy={dy} r="1.3" fill="#fff" />)}
      </g>
    );
  };
  const falling = snowy ? { n: 22, fill: "#fff", r: 1.5 } : season === "spring" ? { n: 12, fill: "#f7b6c8", r: 1.7 } : season === "autumn" ? { n: 12, fill: "#e07a3c", r: 1.8 } : null;
  const trees: [number, number, number][] = [[34, 122, 1.5], [70, 116, 1.1], [168, 120, 1.35], [204, 114, 1], [248, 122, 1.45], [288, 115, 1.05], [326, 121, 1.5]];
  return (
    <g aria-hidden="true">
      <defs>
        <clipPath id={`win-${id}`}><rect x="14" y="10" width="332" height="128" rx="6" /></clipPath>
        {/* soft vignette: the room melts into the page instead of sitting in a box */}
        <radialGradient id={`fadeg-${id}`} cx=".5" cy=".46" r=".5">
          <stop offset=".6" stopColor="#fff" /><stop offset=".82" stopColor="#fff" stopOpacity=".55" /><stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
        <mask id={`fade-${id}`} maskUnits="userSpaceOnUse" x="0" y="0" width="360" height="184"><rect x="0" y="0" width="360" height="184" fill={`url(#fadeg-${id})`} /></mask>
        <linearGradient id={`sky-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={SKY[season]} /><stop offset="1" stopColor="#ffffff" stopOpacity=".85" />
        </linearGradient>
      </defs>
      <g mask={`url(#fade-${id})`}>
      {/* wall, wainscot, floor and rug */}
      <rect x="0" y="0" width="360" height="168" fill="var(--room-wall, #fdeef2)" />
      <rect x="0" y="146" width="360" height="16" fill="var(--room-dot, #f4c8d4)" opacity=".55" />
      <rect x="0" y="162" width="360" height="6" fill="var(--room-trim, #fff)" />
      <path d="M0 168 L360 168 L360 184 L0 184 Z" fill="var(--room-floor, #e8c9a8)" />
      <path d="M40 168 L36 184 M110 168 L108 184 M180 168 L180 184 M250 168 L252 184 M320 168 L324 184" stroke="#c9a27e" strokeWidth="1" />
      <ellipse cx="128" cy="175" rx="100" ry="7" fill="var(--room-rug, #f7b6c8)" opacity=".75" />
      {/* the view outside */}
      <g clipPath={`url(#win-${id})`}>
        <rect x="14" y="10" width="332" height="128" fill={`url(#sky-${id})`} />
        {season === "summer" && (
          <g>
            <g className="season-sun" style={{ transformOrigin: "318px 36px" }}>
              {Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * Math.PI * 2; return <path key={i} d={`M${318 + Math.cos(a) * 15} ${36 + Math.sin(a) * 15} L${318 + Math.cos(a) * 21} ${36 + Math.sin(a) * 21}`} stroke="#f2b544" strokeWidth="2.6" strokeLinecap="round" />; })}
            </g>
            <circle cx="318" cy="36" r="11" fill="#ffd36b" stroke={INK} strokeWidth="1" />
            <circle cx="314.5" cy="34.5" r="1.1" fill={INK} /><circle cx="321.5" cy="34.5" r="1.1" fill={INK} />
            <path d="M314.5 39 q3.5 3 7 0" fill="none" stroke={INK} strokeWidth="1" />
          </g>
        )}
        {!snowy && [[40, 30, 0], [196, 22, -6]].map(([x, y, d], k) => (
          <path key={k} className="win-cloud" style={{ animationDelay: `${d}s` }} d={`M${x} ${y} a6 6 0 0 1 11 -4 a8 8 0 0 1 15 4 a5 5 0 0 1 0 9 h-26 a4.5 4.5 0 0 1 0 -9 z`} fill="#fff" opacity=".9" />
        ))}
        <path d="M14 112 Q70 96 130 108 T240 104 T346 106 L346 138 L14 138 Z" fill={HILL[season]} />
        <path d="M14 122 Q90 112 170 120 T346 118 L346 138 L14 138 Z" fill={HILL[season]} stroke={INK} strokeOpacity=".12" />
        {trees.map(([x, y, s], k) => tree(x, y, s, k))}
        {season === "winter" && (
          <g transform="translate(226 126)">
            <circle cx="0" cy="0" r="7" fill="#fff" stroke={INK} strokeWidth=".8" />
            <circle cx="0" cy="-10" r="5" fill="#fff" stroke={INK} strokeWidth=".8" />
            <circle cx="-1.8" cy="-11" r=".7" fill={INK} /><circle cx="1.8" cy="-11" r=".7" fill={INK} />
            <path d="M0 -9.5 l4 1.2 -4 .8 Z" fill="#fb923c" />
            <path d="M-4.5 -14.5 L4.5 -14.5 L3.5 -16.5 L-3.5 -16.5 Z M-2.4 -16.5 L-2.2 -20.5 L2.2 -20.5 L2.4 -16.5" fill={INK} />
          </g>
        )}
        {snowy && (
          // a little red cardinal on a snowy branch
          <g transform="translate(34 6)">
            <path d="M14 46 Q30 44 50 50" stroke="#8a5a3c" strokeWidth="2" fill="none" strokeLinecap="round" />
            <path d="M18 45 Q30 41 46 48" stroke="#fff" strokeWidth="1.6" fill="none" strokeLinecap="round" />
            <path d="M37 47 q-5 -9 1.5 -13 l2 -3 1.2 4 q5 4 2 11 Z" fill="#d32f2f" stroke={INK} strokeWidth=".7" />
            <path d="M43 37.5 l3 1.2 -3 1 Z" fill="#f2b544" />
            <circle cx="41.5" cy="37.8" r=".7" fill={INK} />
          </g>
        )}
        {!snowy && [0, 1, 2].map((k) => (
          <path key={k} className="win-bird" style={{ animationDelay: `${k * -5}s`, animationDuration: `${14 + k * 2}s` }} d={`M0 ${30 + k * 13} q3.5 -3.5 7 0 q3.5 -3.5 7 0`} fill="none" stroke={INK} strokeWidth="1.1" strokeLinecap="round" />
        ))}
        {falling && Array.from({ length: falling.n }, (_, k) => (
          <circle key={k} className="win-fall" style={{ animationDelay: `${(-k * 0.41).toFixed(2)}s`, animationDuration: `${(6 + (k % 5) * 0.8).toFixed(1)}s` }} cx={20 + ((k * 53) % 322)} cy="4" r={falling.r} fill={falling.fill} stroke={snowy ? "#b9d3e8" : "none"} strokeWidth=".4" />
        ))}
        {/* glass shine */}
        <path d="M30 10 L60 10 L20 70 L14 70 L14 34 Z M76 10 L88 10 L32 96 L26 96 Z" fill="#fff" opacity=".22" />
        <path d="M250 10 L268 10 L214 92 L204 92 Z" fill="#fff" opacity=".16" />
      </g>
      {/* frame: white mullions, a top transom, outline and sill */}
      <path d="M125 10 L125 138 M235 10 L235 138 M14 40 L346 40" stroke="#fff" strokeWidth="4" />
      <rect x="14" y="10" width="332" height="128" rx="6" fill="none" stroke="#fff" strokeWidth="6" />
      <rect x="10" y="6" width="340" height="136" rx="8" fill="none" stroke={INK} strokeOpacity=".35" strokeWidth="1" />
      <rect x="6" y="138" width="348" height="8" rx="3" fill="#fff" stroke={INK} strokeOpacity=".3" strokeWidth="1" />
      {season === "christmas" && (
        // a wreath on the middle pane
        <g>
          <circle cx="180" cy="25" r="9" fill="none" stroke="#2f7d4f" strokeWidth="5" />
          {[0, 1, 2, 3, 4, 5].map((k) => <circle key={k} cx={180 + Math.cos(k * 1.05) * 9} cy={25 + Math.sin(k * 1.05) * 9} r="1.4" fill="#d32f2f" />)}
          <path d="M176 33 l4 -3 4 3 -4 1 Z" fill="#d32f2f" />
        </g>
      )}
      </g>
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
// A garland hanging under the header, a different one for each season. Drawn tile by tile at
// real pixel size (no stretching), so shapes keep their proportions on phones and wide screens.
const TRIM: Record<Season, { cord: string; colors: string[] }> = {
  classic: { cord: "#d9a3b4", colors: ["#f7a8c0", "#ffd1a8", "#c9b6ef", "#a8dcc6", "#ffe08a"] },
  christmas: { cord: "#2f5d3a", colors: ["#e53935", "#f2c94c", "#43a047", "#1e88e5", "#fb8c00"] },
  winter: { cord: "#9fbcd6", colors: ["#ffffff", "#cfe6fb", "#a9cdef"] },
  spring: { cord: "#7bb48a", colors: ["#f7a8c0", "#ffe08a", "#c9b6ef", "#ffffff", "#f49ab4"] },
  summer: { cord: "#c58b4a", colors: ["#fb923c", "#ffd36b", "#4fc3d9", "#f87171", "#7bd389"] },
  autumn: { cord: "#8a5a3c", colors: ["#e07a3c", "#c0392b", "#f2b544", "#b8541f", "#d98e2b"] },
};
function TrimItem({ season, i, color }: { season: Season; i: number; color: string }) {
  const d = { animationDelay: `${(i % 5) * 0.3}s` };
  if (season === "summer") return <path className="trim-sway" style={d} d="M-8 -1 L8 -1 L0 13 Z" fill={color} stroke="#00000022" strokeWidth=".6" />;
  if (season === "winter") return i % 2 ? (
    <g className="trim-sway" style={d} stroke={color === "#ffffff" ? "#bcd6ec" : color} strokeWidth="1.5" strokeLinecap="round">
      <path d="M0 1 L0 13 M-5.2 4 L5.2 10 M-5.2 10 L5.2 4" /><circle cx="0" cy="7" r="1.4" fill="#fff" stroke="none" />
    </g>
  ) : <path d="M-2.4 0 L2.4 0 L0 9 Z" fill="#e6f2fc" stroke="#bcd6ec" strokeWidth=".6" />;
  if (season === "spring") return (
    <g className="trim-sway" style={d}>
      <path d="M-6 2 q-3 -3 -6 0 q3 3 6 0" fill="#8fcf9a" />
      {[0, 72, 144, 216, 288].map((r) => <ellipse key={r} cx="0" cy="3.2" rx="2.4" ry="3.2" transform={`translate(0 5) rotate(${r})`} fill={color} stroke={color === "#ffffff" ? "#e5c7d2" : "none"} strokeWidth=".5" />)}
      <circle cx="0" cy="5" r="1.8" fill="#f2b544" />
    </g>
  );
  if (season === "autumn") return i % 4 === 3 ? (
    <g className="trim-sway" style={d}><ellipse cx="0" cy="8" rx="3.2" ry="4" fill="#b07a52" /><path d="M-3.6 5 Q0 1 3.6 5 Z" fill="#7a4a2e" /><path d="M0 1 L0 3" stroke="#7a4a2e" strokeWidth="1.2" /></g>
  ) : (
    <g className="trim-sway" style={d}>
      <path d="M0 13 L0 10 M0 10 L-6 8 L-4 6 L-7 3 L-3 3.5 L-2 0 L0 2.5 L2 0 L3 3.5 L7 3 L4 6 L6 8 Z" fill={color} stroke="#00000026" strokeWidth=".6" strokeLinejoin="round" />
    </g>
  );
  // classic and christmas: little bulbs (pastel for classic)
  return (
    <g>
      <rect x="-2" y="-1" width="4" height="3.5" fill={season === "classic" ? "#d9a3b4" : "#2f5d3a"} />
      <ellipse className="season-bulb" style={d} cy="7" rx="3.6" ry="5.4" fill={color} />
    </g>
  );
}
export function HeaderTrim({ season }: { season: Season }) {
  // A fine string draped along the very top edge of the bar, small ornaments, clear of the logo and menu.
  const { cord, colors } = TRIM[season];
  const W = season === "summer" ? 30 : 44;
  const n = Math.ceil(3200 / W);
  const dip = season === "summer" ? 3 : 6;
  return (
    <svg aria-hidden="true" className="header-lights" width="100%" height="16">
      <path d={`M0 1 ${Array.from({ length: n }, (_, i) => `Q${i * W + W / 2} ${1 + dip * 2} ${(i + 1) * W} 1`).join(" ")}`} fill="none" stroke={cord} strokeOpacity=".7" strokeWidth="1" />
      {Array.from({ length: n }, (_, i) => (
        <g key={i} transform={`translate(${i * W + W / 2} ${1 + dip - (season === "summer" ? 0 : 0.5)}) scale(.62)`}>
          <TrimItem season={season} i={i} color={colors[i % colors.length]} />
        </g>
      ))}
    </svg>
  );
}
