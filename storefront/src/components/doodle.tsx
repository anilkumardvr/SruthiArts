import * as React from "react";
import { Headwear, RoomBackdrop, Scarf, SceneProps, SeasonFX } from "@/components/seasonal";
import { type Season, useSeason } from "@/lib/season";

// A small hand-drawn scene for the top of the page: a little artist painting at her easel while her cat and dog
// keep her company. Pure SVG + CSS (see .doodle-* in index.css); everything is still when reduced motion is on.

const INK = "#3b1d2c";
const LINE = { stroke: INK, strokeWidth: 2.2, strokeLinecap: "round", strokeLinejoin: "round" } as const;

const HATTED: Season[] = ["christmas", "winter", "summer", "autumn"];
export function ArtistDoodle({ className = "", season = "classic" }: { className?: string; season?: Season }) {
  return (
    <svg viewBox="0 0 360 184" className={`doodle ${className}`} role="img" aria-label="A little artist painting at her easel, with her cat and dog keeping her company">
      <RoomBackdrop season={season} />
      <SceneProps season={season} />
      {/* ground */}
      <path d="M8 172 Q90 166 180 172 T352 170" fill="none" stroke={INK} strokeOpacity=".25" strokeWidth="2" strokeLinecap="round" />
      <ellipse cx="95" cy="171" rx="34" ry="4" fill={INK} opacity=".07" />
      <ellipse cx="262" cy="171" rx="24" ry="3.5" fill={INK} opacity=".07" />
      <ellipse cx="325" cy="171" rx="28" ry="3.5" fill={INK} opacity=".07" />

      {/* ---------- the artist ---------- */}
      <g className="doodle-artist">
        {/* long loose hair, falling past her shoulders */}
        <g className="doodle-hair">
          <path d="M64 64 C58 94 56 116 63 130 C67 137 74 134 77 127 C79 133 85 133 87 126 L103 126 C105 133 111 133 113 127 C116 134 123 137 127 130 C134 116 132 94 126 64 Z" fill={INK} />
          <path d="M70 100 q-2 14 1 24 M120 100 q2 14 -1 24 M95 110 q0 8 0 14" fill="none" stroke="#5a3346" strokeWidth="1.6" strokeLinecap="round" />
        </g>
        {/* legs + shoes */}
        <path d="M87 148 L86 164 M103 148 L104 164" fill="none" {...LINE} />
        <ellipse cx="83" cy="166" rx="6" ry="3.4" fill={INK} />
        <ellipse cx="107" cy="166" rx="6" ry="3.4" fill={INK} />
        {/* dress with paint smudges */}
        <path d="M82 99 Q95 95 108 99 L119 150 Q95 156 71 150 Z" fill="var(--doodle-dress, #e0789c)" {...LINE} />
        <path d="M84 112 Q95 116 106 112" fill="none" stroke="#fff" strokeOpacity=".7" strokeWidth="2" strokeLinecap="round" />
        <circle cx="88" cy="132" r="2.4" fill="#f2b544" />
        <circle cx="103" cy="140" r="2" fill="#7bb48a" />
        <circle cx="97" cy="124" r="1.8" fill="#6aa9d8" />
        {/* left arm holding the palette */}
        <path d="M84 104 Q72 114 68 124" fill="none" {...LINE} />
        <g className="doodle-palette">
          <path d="M44 128 C44 118 62 114 74 120 C80 123 78 130 72 131 C68 132 69 137 64 138 C52 140 44 136 44 128 Z" fill="#fff4ea" {...LINE} />
          <circle cx="53" cy="124" r="3" fill="#e0789c" />
          <circle cx="61" cy="121" r="2.8" fill="#f2b544" />
          <circle cx="51" cy="132" r="2.8" fill="#6aa9d8" />
          <circle cx="60" cy="133" r="2.6" fill="#7bb48a" />
        </g>
        {/* right arm with the brush (animated) */}
        <g className="doodle-brush-arm">
          <path d="M106 104 Q122 108 138 101" fill="none" {...LINE} />
          <circle cx="140" cy="100" r="4" fill="#f6d2bd" {...LINE} strokeWidth="1.8" />
          <path d="M141 99 L158 84" stroke="#c8927a" strokeWidth="3" strokeLinecap="round" />
          <path d="M157 85 L162 80" stroke="#e0789c" strokeWidth="4.5" strokeLinecap="round" />
        </g>
        {/* head */}
        <g className="doodle-head">
          <ellipse cx="95" cy="70" rx="32" ry="31" fill={INK} />
          <circle cx="95" cy="75" r="24" fill="#f6d2bd" {...LINE} />
          <path d="M71 72 C71 52 88 45 99 47 C112 48 121 57 119 72 C113 62 105 59 99 63 C93 57 80 59 71 72 Z" fill={INK} />
          <path d="M72 70 C68 82 69 94 73 102 M118 70 C122 82 121 94 117 102" fill="none" stroke={INK} strokeWidth="5" strokeLinecap="round" />
          <g transform="translate(114 52)" style={HATTED.includes(season) ? { display: "none" } : undefined}>
            <circle cx="0" cy="-3.5" r="3" fill="#e0789c" /><circle cx="3.4" cy="-1" r="3" fill="#e0789c" /><circle cx="2" cy="3" r="3" fill="#e0789c" />
            <circle cx="-2" cy="3" r="3" fill="#e0789c" /><circle cx="-3.4" cy="-1" r="3" fill="#e0789c" /><circle cx="0" cy="0" r="2" fill="#f2b544" />
          </g>
          <g className="doodle-blink">
            <ellipse cx="86" cy="78" rx="2.6" ry="3.3" fill={INK} />
            <ellipse cx="104" cy="78" rx="2.6" ry="3.3" fill={INK} />
            <circle cx="87" cy="76.8" r=".9" fill="#fff" />
            <circle cx="105" cy="76.8" r=".9" fill="#fff" />
          </g>
          <circle cx="80" cy="85" r="4" fill="#e0789c" opacity=".45" />
          <circle cx="110" cy="85" r="4" fill="#e0789c" opacity=".45" />
          <path d="M91 87 Q95 91.5 99 87" fill="none" {...LINE} strokeWidth="1.8" />
          {/* little earrings */}
          <circle cx="71.5" cy="84" r="1.8" fill="#f2b544" />
          <circle cx="118.5" cy="84" r="1.8" fill="#f2b544" />
          <Scarf season={season} transform="translate(95 75)" />
          <Headwear season={season} transform="translate(95 75)" />
        </g>
      </g>

      {/* ---------- the easel and the painting appearing on it ---------- */}
      <g>
        <path d="M195 44 L195 168 M174 112 L162 168 M216 112 L228 168" fill="none" {...LINE} stroke="#c8927a" strokeWidth="3" />
        <path d="M154 113 L236 113" fill="none" {...LINE} stroke="#c8927a" strokeWidth="3.4" />
        <rect x="160" y="52" width="70" height="58" rx="3" fill="#fff" {...LINE} />
        <g className="doodle-painting" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path pathLength={1} className="dp dp1" d="M165 102 Q178 86 192 96 T225 92" stroke="#7bb48a" strokeWidth="4" />
          <circle pathLength={1} className="dp dp2" cx="213" cy="67" r="6" stroke="#f2b544" strokeWidth="3.4" />
          <path pathLength={1} className="dp dp3" d="M178 98 L178 80" stroke="#7bb48a" strokeWidth="2.4" />
          <path pathLength={1} className="dp dp4" d="M178 80 m-5 0 a5 5 0 1 0 10 0 a5 5 0 1 0 -10 0" stroke="#e0789c" strokeWidth="3.4" />
          <path pathLength={1} className="dp dp5" d="M196 72 c-3 -5 -10 -2 -6 3 l6 6 l6 -6 c4 -5 -3 -8 -6 -3" stroke="#a8325e" strokeWidth="2.4" />
        </g>
      </g>

      {/* paint hearts floating up from the canvas */}
      <g className="doodle-float">
        <path className="df df1" d="M170 50 c-2 -3.5 -7 -1.5 -4 2 l4 4 l4 -4 c3 -3.5 -2 -5.5 -4 -2" fill="#e0789c" />
        <circle className="df df2" cx="205" cy="48" r="2.6" fill="#f2b544" />
        <path className="df df3" d="M224 50 c-2 -3.5 -7 -1.5 -4 2 l4 4 l4 -4 c3 -3.5 -2 -5.5 -4 -2" fill="#a8325e" />
        <circle className="df df4" cx="186" cy="47" r="2.2" fill="#6aa9d8" />
      </g>

      {/* ---------- the cat ---------- */}
      <g className="doodle-cat">
        <path className="doodle-cat-tail" d="M276 160 C294 162 300 146 292 134 C289 130 284 132 287 137" fill="none" {...LINE} stroke={INK} strokeWidth="5.5" />
        <path className="doodle-cat-tail" d="M276 160 C294 162 300 146 292 134 C289 130 284 132 287 137" fill="none" stroke="#f4c89a" strokeWidth="2.6" strokeLinecap="round" />
        <ellipse cx="262" cy="151" rx="18" ry="18" fill="#f4c89a" {...LINE} />
        <path d="M252 146 q4 2 0 4 M272 146 q-4 2 0 4" fill="none" stroke="#d99a62" strokeWidth="2" strokeLinecap="round" />
        <ellipse cx="256" cy="168" rx="5" ry="3" fill="#f4c89a" {...LINE} strokeWidth="1.8" />
        <ellipse cx="268" cy="168" rx="5" ry="3" fill="#f4c89a" {...LINE} strokeWidth="1.8" />
        <g className="doodle-cat-head">
          <path className="doodle-ear-l" d="M250 117 L252 101 L262 111 Z" fill="#f4c89a" {...LINE} />
          <path d="M273 117 L271 101 L262 111 Z" fill="#f4c89a" {...LINE} />
          <path d="M252.5 106 L254 111 L257.5 109 Z M270.5 106 L269 111 L265.5 109 Z" fill="#e0789c" />
          <circle cx="262" cy="123" r="14.5" fill="#f4c89a" {...LINE} />
          <path d="M258 110 l1 4 M262 109 l0 4.5 M266 110 l-1 4" stroke="#d99a62" strokeWidth="1.8" strokeLinecap="round" />
          <g className="doodle-blink doodle-blink-late">
            <ellipse cx="256.5" cy="123" rx="2.2" ry="2.8" fill={INK} />
            <ellipse cx="267.5" cy="123" rx="2.2" ry="2.8" fill={INK} />
          </g>
          <path d="M260.5 127.5 L263.5 127.5 L262 129.5 Z" fill="#e0789c" />
          <path d="M262 129.5 q-2 2.5 -4 1 M262 129.5 q2 2.5 4 1" fill="none" stroke={INK} strokeWidth="1.4" strokeLinecap="round" />
          <path d="M247 126 L254 127 M247 130 L254 129 M277 126 L270 127 M277 130 L270 129" stroke={INK} strokeWidth="1.1" strokeLinecap="round" opacity=".7" />
          <circle cx="253" cy="129" r="2.6" fill="#e0789c" opacity=".35" />
          <circle cx="271" cy="129" r="2.6" fill="#e0789c" opacity=".35" />
        </g>
      </g>

      {/* ---------- the dog ---------- */}
      <g className="doodle-dog">
        <path className="doodle-dog-tail" d="M343 150 q12 -6 10 -18" fill="none" stroke={INK} strokeWidth="6" strokeLinecap="round" />
        <path className="doodle-dog-tail" d="M343 150 q12 -6 10 -18" fill="none" stroke="#fff4ea" strokeWidth="3" strokeLinecap="round" />
        <ellipse cx="326" cy="153" rx="22" ry="15" fill="#fff4ea" {...LINE} />
        <ellipse cx="333" cy="148" rx="7" ry="5" fill="#c9926b" opacity=".75" />
        <ellipse cx="313" cy="167" rx="6" ry="3.4" fill="#fff4ea" {...LINE} strokeWidth="1.8" />
        <ellipse cx="328" cy="167" rx="6" ry="3.4" fill="#fff4ea" {...LINE} strokeWidth="1.8" />
        <g className="doodle-dog-head">
          <circle cx="314" cy="127" r="16" fill="#fff4ea" {...LINE} />
          <g className="doodle-dog-ear"><ellipse cx="299" cy="126" rx="6" ry="12" transform="rotate(18 299 126)" fill="#c9926b" {...LINE} /></g>
          <ellipse cx="329" cy="126" rx="6" ry="12" transform="rotate(-18 329 126)" fill="#c9926b" {...LINE} />
          <ellipse cx="320" cy="122" rx="5.5" ry="5" fill="#c9926b" opacity=".6" />
          <g className="doodle-blink doodle-blink-later">
            <circle cx="308.5" cy="124" r="2.4" fill={INK} />
            <circle cx="320" cy="124" r="2.4" fill={INK} />
            <circle cx="309.2" cy="123.2" r=".8" fill="#fff" />
            <circle cx="320.7" cy="123.2" r=".8" fill="#fff" />
          </g>
          <ellipse cx="314" cy="131" rx="3.4" ry="2.4" fill={INK} />
          <path d="M314 133.5 q-3 3 -6 1 M314 133.5 q3 3 6 1" fill="none" stroke={INK} strokeWidth="1.5" strokeLinecap="round" />
          <path className="doodle-tongue" d="M311.5 136 q2.5 7 5 0" fill="#e0789c" stroke={INK} strokeWidth="1.2" />
          <circle cx="302" cy="132" r="2.6" fill="#e0789c" opacity=".35" />
          <circle cx="326" cy="132" r="2.6" fill="#e0789c" opacity=".35" />
        </g>
        <path className="doodle-heart-pop" d="M290 104 c-2.4 -4 -8 -1.6 -4.6 2.4 l4.6 4.6 l4.6 -4.6 c3.4 -4 -2.2 -6.4 -4.6 -2.4" fill="#e0789c" />
      </g>
    </svg>
  );
}

// ---------- The parade: the little artist walks across the bottom of the page, her cat and dog trotting behind ----------
const Legs = ({ legs, stroke = INK, width = 2.4 }: { legs: [number, number, number, boolean][]; stroke?: string; width?: number }) => (
  <>{legs.map(([x, y, len, b], i) => <path key={i} className={b ? "walk-b" : "walk-a"} d={`M${x} ${y} L${x} ${y + len}`} stroke={stroke} strokeWidth={width} strokeLinecap="round" />)}</>
);

export function DoodleParade() {
  const season = useSeason();
  const ref = React.useRef<SVGSVGElement>(null);
  // Same walking pace on every screen: about 52 px a second, matching their steps.
  React.useEffect(() => {
    const set = () => { if (ref.current) ref.current.style.animationDuration = `${Math.round(((innerWidth + 260) / 52) * 10) / 10}s`; };
    set();
    addEventListener("resize", set);
    return () => removeEventListener("resize", set);
  }, []);
  return (
    <div aria-hidden="true" className="parade-strip -mx-4 sm:-mx-8">
      <FairBackdrop season={season} />
      <SeasonFX season={season} />
      <div className="fair-road" />
      <svg ref={ref} viewBox="0 0 300 86" className="parade" width="240" height="69">
        {/* shadows */}
        <ellipse cx="28" cy="77.5" rx="14" ry="2" fill={INK} opacity=".08" />
        <ellipse cx="124" cy="77.5" rx="21" ry="2" fill={INK} opacity=".08" />
        <ellipse cx="222" cy="77.5" rx="26" ry="2" fill={INK} opacity=".08" />

        {/* the artist, walking left with her brush held up like a flag */}
        <g className="walk-bob">
          <path className="parade-hair" d="M30 13 C44 9 53 22 51 40 C50 52 55 58 51 63 C47 62 43 58 41 51 L36 30 Z" fill={INK} />
          <Legs legs={[[25, 60, 15, false], [31, 60, 15, true]]} />
          <path d="M22 37 Q28 35 34 37 L41 62 Q28 66 15 62 Z" fill="var(--doodle-dress, #e0789c)" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
          <circle cx="25" cy="52" r="1.6" fill="#f2b544" /><circle cx="32" cy="56" r="1.4" fill="#7bb48a" />
          <path className="walk-b" d="M32 41 L38 52" stroke={INK} strokeWidth="2.2" strokeLinecap="round" />
          <g className="parade-brush">
            <path d="M24 41 L12 46" stroke={INK} strokeWidth="2.2" strokeLinecap="round" />
            <circle cx="11" cy="46" r="2.6" fill="#f6d2bd" stroke={INK} strokeWidth="1.5" />
            <path d="M11 46 L5 26" stroke="#c8927a" strokeWidth="2.6" strokeLinecap="round" />
            <path d="M5.4 27 L4 21" stroke="#e0789c" strokeWidth="4" strokeLinecap="round" />
          </g>
          <circle cx="28" cy="24" r="13" fill="#f6d2bd" stroke={INK} strokeWidth="2" />
          <path d="M15 22 C14 9 31 5 41 14 C43 21 42 29 39 36 C37 27 31 18 23 19.5 C20 20 17 21 15 22 Z" fill={INK} />
          <g transform="translate(38 12)" style={HATTED.includes(season) ? { display: "none" } : undefined}><circle cx="0" cy="-2.4" r="2" fill="#e0789c" /><circle cx="2.3" cy="-.6" r="2" fill="#e0789c" /><circle cx="1.4" cy="2" r="2" fill="#e0789c" /><circle cx="-1.4" cy="2" r="2" fill="#e0789c" /><circle cx="-2.3" cy="-.6" r="2" fill="#e0789c" /><circle r="1.3" fill="#f2b544" /></g>
          <g className="doodle-blink"><ellipse cx="20" cy="25" rx="1.8" ry="2.3" fill={INK} /></g>
          <circle cx="22" cy="30" r="2.6" fill="#e0789c" opacity=".45" />
          <path d="M16 30 Q18.5 32.6 21 30.4" fill="none" stroke={INK} strokeWidth="1.5" strokeLinecap="round" />
          <Scarf season={season} transform="translate(28 24) scale(.54)" />
          <Headwear season={season} transform="translate(28 24) scale(.54)" />
        </g>

        {/* the cat, tail up */}
        <g className="walk-bob walk-bob-late">
          <path className="parade-cat-tail" d="M140 56 C152 52 152 36 145 32" fill="none" stroke={INK} strokeWidth="5" strokeLinecap="round" />
          <path className="parade-cat-tail" d="M140 56 C152 52 152 36 145 32" fill="none" stroke="#f4c89a" strokeWidth="2.4" strokeLinecap="round" />
          <Legs legs={[[110, 64, 13, false], [116, 64, 13, true], [132, 64, 13, true], [138, 64, 13, false]]} width={4.2} />
          <Legs legs={[[110, 64, 12.6, false], [116, 64, 12.6, true], [132, 64, 12.6, true], [138, 64, 12.6, false]]} stroke="#f4c89a" width={2} />
          <ellipse cx="125" cy="60" rx="19" ry="10.5" fill="#f4c89a" stroke={INK} strokeWidth="2" />
          <path d="M122 51 q2 4 0 7 M128 51 q2 4 0 7" fill="none" stroke="#d99a62" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M97 42 L99 32 L105 40 Z M106 40 L111 31 L113 42 Z" fill="#f4c89a" stroke={INK} strokeWidth="1.8" strokeLinejoin="round" />
          <circle cx="104" cy="49" r="10" fill="#f4c89a" stroke={INK} strokeWidth="2" />
          <g className="doodle-blink doodle-blink-late"><ellipse cx="100" cy="48" rx="1.7" ry="2.2" fill={INK} /></g>
          <path d="M94.5 51.5 l2.4 0 l-1.2 1.6 Z" fill="#e0789c" />
          <path d="M86 50 L94 51 M86 54 L94 53" stroke={INK} strokeWidth="1" strokeLinecap="round" opacity=".7" />
          <circle cx="102" cy="53.5" r="2" fill="#e0789c" opacity=".35" />
        </g>

        {/* the dog, tongue out, tail going */}
        <g className="walk-bob walk-bob-later">
          <path className="parade-dog-tail" d="M245 54 q9 -5 8 -16" fill="none" stroke={INK} strokeWidth="5.4" strokeLinecap="round" />
          <path className="parade-dog-tail" d="M245 54 q9 -5 8 -16" fill="none" stroke="#fff4ea" strokeWidth="2.6" strokeLinecap="round" />
          <Legs legs={[[206, 64, 13, false], [213, 64, 13, true], [233, 64, 13, true], [240, 64, 13, false]]} width={4.6} />
          <Legs legs={[[206, 64, 12.6, false], [213, 64, 12.6, true], [233, 64, 12.6, true], [240, 64, 12.6, false]]} stroke="#fff4ea" width={2.4} />
          <ellipse cx="223" cy="59" rx="23" ry="12" fill="#fff4ea" stroke={INK} strokeWidth="2" />
          <ellipse cx="231" cy="54" rx="7" ry="4.5" fill="#c9926b" opacity=".75" />
          <circle cx="200" cy="45" r="12" fill="#fff4ea" stroke={INK} strokeWidth="2" />
          <g className="parade-ear"><ellipse cx="207" cy="44" rx="4.6" ry="9" transform="rotate(-14 207 44)" fill="#c9926b" stroke={INK} strokeWidth="1.8" /></g>
          <g className="doodle-blink doodle-blink-later"><circle cx="196" cy="43" r="1.9" fill={INK} /></g>
          <ellipse cx="188.5" cy="47.5" rx="2.6" ry="2" fill={INK} />
          <path d="M189 50.5 q3 2.5 6 0.5" fill="none" stroke={INK} strokeWidth="1.3" strokeLinecap="round" />
          <path className="doodle-tongue" d="M190.5 51.5 q1.5 6 4 0.4" fill="#e0789c" stroke={INK} strokeWidth="1" />
          <circle cx="198" cy="50" r="2" fill="#e0789c" opacity=".35" />
        </g>
      </svg>
    </div>
  );
}

// ---------- A tiny fairground behind the parade (think the CNE, but cute) ----------
const C = { pink: "#f7b6c8", rose: "#e0789c", berry: "#a8325e", mint: "#a8dcc5", butter: "#f8dc8a", sky: "#a9d3f0", lilac: "#c9b6ea", cream: "#fff7ee", wood: "#d9a77f", red: "#ef8a8a" };
const OUT = { stroke: INK, strokeWidth: 1.1, strokeLinejoin: "round", strokeLinecap: "round" } as const;

// Striped awning with a scalloped edge and twinkling bulbs.
function Awning({ x, y, w, h, a, b, n = 6 }: { x: number; y: number; w: number; h: number; a: string; b: string; n?: number }) {
  const sw = w / n;
  return (
    <g>
      {Array.from({ length: n }, (_, i) => <rect key={i} x={x + i * sw} y={y} width={sw + 0.3} height={h} fill={i % 2 ? b : a} />)}
      {Array.from({ length: n }, (_, i) => <path key={`s${i}`} d={`M${x + i * sw} ${y + h} a${sw / 2} ${sw / 2.4} 0 0 0 ${sw} 0`} fill={i % 2 ? b : a} {...OUT} strokeWidth={0.87} />)}
      <rect x={x} y={y} width={w} height={h} fill="none" {...OUT} />
      {Array.from({ length: n + 1 }, (_, i) => <circle key={`l${i}`} className="fair-bulb" style={{ animationDelay: `${(i % 3) * 0.5}s` }} cx={x + i * sw} cy={y + 2} r="2" fill="#fff3b0" />)}
    </g>
  );
}

function Booth({ x, w, top, label, color }: { x: number; w: number; top: number; label?: string; color: string }) {
  return (
    <g>
      <path d={`M${x + 4} ${top} L${x + 4} 146 M${x + w - 4} ${top} L${x + w - 4} 146`} {...OUT} stroke={C.wood} strokeWidth={2.11} />
      <rect x={x + 2} y={110} width={w - 4} height={36} rx={3} fill={color} {...OUT} />
      <rect x={x + 2} y={110} width={w - 4} height={6} fill="#fff" opacity=".55" />
      {label && <text x={x + w / 2} y={133} textAnchor="middle" fontSize="9" fontWeight="600" letterSpacing="1.2" fill={INK} fontFamily="Jost, system-ui, sans-serif">{label}</text>}
    </g>
  );
}

// A tiny fair-goer. Feet at (x, 146); kids are small, grown-ups a bit taller.
type Holding = "cone" | "balloon" | "candy" | "popcorn" | "cup" | "wave" | "point" | undefined;
function Visitor({ x, s = 1, face = 1, skin = "#f1c7a8", hair = INK, shirt = C.sky, pants = INK, tail = false, hold, anim = "fair-idle", delay = 0 }:
  { x: number; s?: number; face?: 1 | -1; skin?: string; hair?: string; shirt?: string; pants?: string; tail?: boolean; hold?: Holding; anim?: string; delay?: number }) {
  const o = { stroke: INK, strokeWidth: 0.8, strokeLinecap: "round", strokeLinejoin: "round" } as const;
  return (
    <g transform={`translate(${x} 146) scale(${s * face} ${s})`}>
      <g className={anim} style={{ animationDelay: `${delay}s` }}>
        <path d="M-1.8 -7 L-1.9 0 M1.8 -7 L1.9 0" stroke={pants} strokeWidth="1.6" strokeLinecap="round" />
        <path d="M-4 -6.5 L-3.4 -14.5 Q0 -16.5 3.4 -14.5 L4 -6.5 Z" fill={shirt} {...o} />
        {/* arms and what they're holding (drawn facing right; mirrored by face) */}
        {hold === "wave" ? <path className="fair-wave" d="M3 -13 L6.5 -19" stroke={skin} strokeWidth="1.5" strokeLinecap="round" />
          : hold === "point" ? <path d="M3 -13 L7 -18.5" stroke={skin} strokeWidth="1.5" strokeLinecap="round" />
            : <path d="M3 -13 L6 -10" stroke={skin} strokeWidth="1.5" strokeLinecap="round" />}
        <path d="M-3 -13 L-4.6 -9" stroke={skin} strokeWidth="1.5" strokeLinecap="round" />
        {hold === "cone" && <g><path d="M5 -11 L8 -11 L6.5 -7.5 Z" fill="#e8b878" {...o} strokeWidth={0.6} /><circle cx="6.5" cy="-12.3" r="2" fill={C.pink} {...o} strokeWidth={0.6} /></g>}
        {hold === "candy" && <g><path d="M6.5 -10 L6.5 -14" stroke={C.wood} strokeWidth=".8" /><circle cx="6.5" cy="-16" r="3" fill={C.pink} {...o} strokeWidth={0.6} /></g>}
        {hold === "popcorn" && <g><path d="M4.8 -12 L8.4 -12 L7.8 -7.5 L5.4 -7.5 Z" fill="#fff" {...o} strokeWidth={0.6} /><path d="M5.6 -12 L5.9 -7.5 M7.6 -12 L7.3 -7.5" stroke={C.red} strokeWidth=".8" /><circle cx="5.8" cy="-12.6" r="1" fill="#fffdf2" /><circle cx="7.4" cy="-12.8" r="1" fill="#fffdf2" /></g>}
        {hold === "cup" && <g><rect x="5.2" y="-12.5" width="2.8" height="3.6" fill="#ffe46b" {...o} strokeWidth={0.6} /><path d="M7.2 -12.5 L8.4 -15" stroke={C.rose} strokeWidth=".6" /></g>}
        {hold === "balloon" && <g className="fair-balloon"><path d="M6 -10 Q8 -18 7 -27" stroke={INK} strokeOpacity=".5" strokeWidth=".5" fill="none" /><ellipse cx="7" cy="-31" rx="3.6" ry="4.4" fill={C.red} {...o} strokeWidth={0.6} /></g>}
        <circle cx="0" cy="-19.5" r="4.6" fill={skin} {...o} />
        <path d="M-4.8 -19.2 C-5.2 -25 4.6 -26 4.9 -20.4 C3 -22.4 0 -22.6 -1.4 -21.4 C-2.6 -21.8 -3.8 -21 -4.8 -19.2 Z" fill={hair} />
        {tail && <path d="M-4.4 -20 q-3 2 -1.6 6" stroke={hair} strokeWidth="1.8" fill="none" strokeLinecap="round" />}
        <circle cx="2" cy="-19.6" r=".7" fill={INK} />
        <circle cx="2.4" cy="-17.6" r="1" fill={C.rose} opacity=".45" />
      </g>
    </g>
  );
}

// A tiny pastel paint-drop sprite, feet at (x, y). anim picks how it plays: peek (up/left/right), hop, bounce.
function Drop({ x, y, color, s = 1, anim, delay = 0, dist }: { x: number; y: number; color: string; s?: number; anim: string; delay?: number; dist?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <g className={`drop-${anim}`} style={{ animationDelay: `${delay}s`, ...(dist ? { "--dist": `${dist}px` } : {}) } as React.CSSProperties}>
        <g className="drop-squash" style={{ animationDelay: `${delay}s` }}>
          <path d="M0 -20 C3 -15 7 -11.5 7 -7 A7 7 0 0 1 -7 -7 C-7 -11.5 -3 -15 0 -20 Z" fill={color} stroke={INK} strokeWidth=".8" strokeLinejoin="round" />
          <path d="M-3.6 -11 q1.4 -2.6 3.4 -3.6" fill="none" stroke="#fff" strokeWidth="1.2" strokeLinecap="round" opacity=".8" />
          <g className="doodle-blink" style={{ animationDelay: `${delay + 0.6}s` }}>
            <ellipse cx="-2.5" cy="-6.6" rx="1.1" ry="1.45" fill={INK} /><ellipse cx="2.5" cy="-6.6" rx="1.1" ry="1.45" fill={INK} />
            <circle cx="-2.1" cy="-7.1" r=".4" fill="#fff" /><circle cx="2.9" cy="-7.1" r=".4" fill="#fff" />
          </g>
          <circle cx="-4.4" cy="-4" r="1.2" fill={C.rose} opacity=".5" /><circle cx="4.4" cy="-4" r="1.2" fill={C.rose} opacity=".5" />
          <path d="M-1 -4.2 q1 1 2 0" fill="none" stroke={INK} strokeWidth=".6" strokeLinecap="round" />
        </g>
      </g>
    </g>
  );
}

// Seasonal dressing for the fair: trees in the gaps between stalls (behind), and snow caps,
// pumpkins, tulips or sunflowers in front. Same 1200×150 viewBox as the fair.
const FAIR_TREES: [number, number][] = [[140, 1.5], [304, 1.15], [546, 1.35], [640, 1.55], [798, 1.1], [916, 1.2], [1032, 1.6], [1194, 1.3]];
function FairTree({ x, s, season, k }: { x: number; s: number; season: Season; k: number }) {
  const snowy = season === "christmas" || season === "winter";
  if (snowy) return (
    <g transform={`translate(${x} 146) scale(${s})`}>
      <rect x="-2" y="-8" width="4" height="8" fill="#8a5a3c" />
      <path d="M0 -50 L14 -30 L8 -30 L18 -16 L11 -16 L22 -6 L-22 -6 L-11 -16 L-18 -16 L-8 -30 L-14 -30 Z" fill="#3c8a5a" {...OUT} strokeWidth={0.6} />
      <path d="M0 -50 L7 -40 Q0 -37 -7 -40 Z M-11 -30 Q0 -26 11 -30 L14 -28 Q0 -22 -14 -28 Z M-15 -16 Q0 -12 15 -16 L18 -14 Q0 -8 -18 -14 Z" fill="#fff" />
      {season === "christmas" && (
        <g>
          {[[-6, -22, C.red], [7, -19, C.butter], [-10, -10, C.sky], [3, -11, C.rose], [10, -9, C.mint], [0, -33, C.butter]].map(([bx, by, c], i) => <circle key={i} className="fair-bulb" style={{ animationDelay: `${(i % 3) * 0.4}s` }} cx={Number(bx)} cy={Number(by)} r="1.8" fill={String(c)} />)}
          {k === 6 && <path className="season-star" d="M0 -60 l2.4 5 5.4 .6 -4 3.7 1.1 5.3 -4.9 -2.7 -4.9 2.7 1.1 -5.3 -4 -3.7 5.4 -.6 Z" fill="#f2c94c" {...OUT} strokeWidth={0.6} />}
        </g>
      )}
    </g>
  );
  const leaf = season === "spring" ? C.pink : season === "summer" ? "#7cc47f" : season === "autumn" ? ["#e07a3c", "#c0392b", "#f2b544"][k % 3] : C.mint;
  return (
    <g transform={`translate(${x} 146) scale(${s})`}>
      <rect x="-2.2" y="-16" width="4.4" height="16" fill="#8a5a3c" />
      <circle cx="0" cy="-30" r="14" fill={leaf} {...OUT} strokeWidth={0.6} />
      <circle cx="-9" cy="-22" r="9" fill={leaf} {...OUT} strokeWidth={0.6} />
      <circle cx="9" cy="-23" r="9.5" fill={leaf} {...OUT} strokeWidth={0.6} />
      {season === "spring" && [[-5, -34], [4, -27], [-9, -20], [8, -33], [1, -38]].map(([dx, dy], j) => <circle key={j} cx={dx} cy={dy} r="1.6" fill="#fff" />)}
      {season === "summer" && [[-5, -30], [6, -24]].map(([dx, dy], j) => <circle key={j} cx={dx} cy={dy} r="2" fill={C.red} />)}
    </g>
  );
}
function FairSeasonBack({ season }: { season: Season }) {
  if (season === "classic") return null;
  return (
    <g>
      {season === "summer" && (
        <g>
          <g className="season-sun" style={{ transformOrigin: "590px 22px" }}>
            {Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * Math.PI * 2; return <path key={i} d={`M${590 + Math.cos(a) * 14} ${22 + Math.sin(a) * 14} L${590 + Math.cos(a) * 20} ${22 + Math.sin(a) * 20}`} stroke="#f2b544" strokeWidth="2.4" strokeLinecap="round" />; })}
          </g>
          <circle cx="590" cy="22" r="10" fill="#ffd36b" {...OUT} strokeWidth={0.8} />
        </g>
      )}
      {FAIR_TREES.map(([x, sc], k) => <FairTree key={k} x={x} s={sc} season={season} k={k} />)}
    </g>
  );
}
// Little snow people for the winter fair: kids in coats and beanies, and small snowmen.
function SnowKid({ x, coat, hat, pose = "stand", flip = false, delay = 0 }: { x: number; coat: string; hat: string; pose?: "stand" | "throw" | "push" | "cheer"; flip?: boolean; delay?: number }) {
  const d = { animationDelay: `${delay}s` };
  return (
    <g transform={`translate(${x} 147) scale(${flip ? -1.5 : 1.5} 1.5)`}>
      <g className={pose === "cheer" ? "fair-hop" : pose === "push" ? "fair-bob" : undefined} style={d}>
        <path d="M-2 -6 L-2.4 0 M2 -6 L2.4 0" stroke={INK} strokeWidth="1.3" strokeLinecap="round" />
        <rect x="-4" y="-14" width="8" height="9" rx="3" fill={coat} {...OUT} strokeWidth={0.6} />
        <circle cx="0" cy="-17.5" r="3.6" fill="#f6d1b8" {...OUT} strokeWidth={0.6} />
        <path d="M-3.8 -18 Q0 -24 3.8 -18 Z" fill={hat} />
        <circle cx="0" cy="-22.4" r="1.1" fill="#fff" />
        <path d="M-3.5 -14 Q0 -12 3.5 -14" stroke={hat} strokeWidth="1.4" fill="none" />
        {pose === "throw" && <path className="fair-wave" style={d} d="M3 -12 L7 -18" stroke={coat} strokeWidth="2" strokeLinecap="round" />}
        {pose === "push" && <path d="M3 -10 L8 -9" stroke={coat} strokeWidth="2" strokeLinecap="round" />}
        {pose === "cheer" && <path d="M-3 -12 L-6 -18 M3 -12 L6 -18" stroke={coat} strokeWidth="2" strokeLinecap="round" />}
        {pose === "stand" && <path d="M-3 -12 L-5 -7 M3 -12 L5 -7" stroke={coat} strokeWidth="2" strokeLinecap="round" />}
      </g>
    </g>
  );
}
function MiniSnowman({ x, s = 1, scarf = "#e0789c", half = false }: { x: number; s?: number; scarf?: string; half?: boolean }) {
  return (
    <g transform={`translate(${x} 147) scale(${s})`}>
      <circle cx="0" cy="-7" r="7" fill="#fff" {...OUT} strokeWidth={0.6} />
      <circle cx="0" cy="-17.5" r="5" fill="#fff" {...OUT} strokeWidth={0.6} />
      {!half && (
        <g>
          <circle cx="0" cy="-25.5" r="3.6" fill="#fff" {...OUT} strokeWidth={0.6} />
          <circle cx="-1.3" cy="-26.3" r=".6" fill={INK} /><circle cx="1.3" cy="-26.3" r=".6" fill={INK} />
          <path d="M0 -25 l3 .8 -3 .7 Z" fill="#fb923c" />
          <path d="M-3.4 -28.6 L3.4 -28.6 L2.8 -30 L-2.8 -30 Z M-1.9 -30 L-1.7 -33 L1.7 -33 L1.9 -30" fill={INK} />
          <path d="M-3.8 -22 Q0 -20 3.8 -22" stroke={scarf} strokeWidth="1.8" fill="none" />
          <path d="M-5 -18 L-10 -22 M5 -18 L10 -22" stroke="#8a5a3c" strokeWidth=".9" strokeLinecap="round" />
        </g>
      )}
      <circle cx="0" cy="-17" r=".7" fill={INK} /><circle cx="0" cy="-8" r=".7" fill={INK} />
    </g>
  );
}
function SnowPlay({ season }: { season: Season }) {
  return (
    <g>
      {/* snowball fight by the Ferris wheel */}
      <SnowKid x={24} coat={C.red} hat={C.butter} pose="throw" />
      <SnowKid x={150} coat={C.sky} hat={C.rose} pose="throw" flip delay={1.1} />
      <circle className="snowball-a" cx="31" cy="123" r="2.2" fill="#fff" stroke="#b9d3e8" strokeWidth=".6" />
      <circle className="snowball-b" cx="143" cy="123" r="2.2" fill="#fff" stroke="#b9d3e8" strokeWidth=".6" />
      {/* snowmen around the fair */}
      <MiniSnowman x={298} s={1.35} scarf={C.red} />
      <MiniSnowman x={916} s={1.15} scarf={C.mint} />
      {/* building a snowman next to the carousel */}
      <MiniSnowman x={654} s={1.2} half />
      <SnowKid x={638} coat={C.mint} hat={C.red} pose="push" />
      {/* a kid cheering in the falling snow */}
      <SnowKid x={season === "winter" ? 1024 : 1030} coat={C.lilac} hat={C.sky} pose="cheer" delay={0.6} />
    </g>
  );
}

function FairSeasonFront({ season }: { season: Season }) {
  if (season === "classic") return null;
  if (season === "christmas" || season === "winter") {
    const cap = (x: number, y: number, w: number) => <path d={`M${x} ${y + 1} Q${x + w * 0.1} ${y - 5} ${x + w * 0.25} ${y - 3} Q${x + w * 0.5} ${y - 7} ${x + w * 0.75} ${y - 3} Q${x + w * 0.9} ${y - 5} ${x + w} ${y + 1} Q${x + w * 0.5} ${y + 4} ${x} ${y + 1} Z`} fill="#fff" stroke="#cfe0ee" strokeWidth=".6" />;
    return (
      <g>
        {cap(164, 62, 132)}{cap(404, 60, 132)}{cap(804, 68, 104)}{cap(928, 52, 74)}{cap(318, 113, 56)}{cap(560, 111, 64)}
        <path d="M1062 82 L1094 56 Q1100 62 1104 58 L1112 66 Q1120 60 1125 64 Q1130 60 1138 66 L1146 58 Q1150 62 1156 56 L1188 82 Q1125 76 1062 82 Z" fill="#fff" stroke="#cfe0ee" strokeWidth=".6" opacity=".95" />
        <path d="M660 78 L690 58 Q700 62 705 58 Q715 64 725 60 Q735 64 745 58 Q750 62 760 58 L790 78 Q725 72 660 78 Z" fill="#fff" stroke="#cfe0ee" strokeWidth=".6" opacity=".95" />
        {/* snow piles along the ground */}
        <path d="M0 150 Q30 138 70 146 Q110 140 150 148 L150 150 Z M290 150 Q310 140 330 147 L330 150 Z M520 150 Q545 139 575 148 L575 150 Z M780 150 Q800 141 820 148 L820 150 Z M1010 150 Q1040 138 1066 148 L1066 150 Z" fill="#fff" />
        <SnowPlay season={season} />
        {season === "christmas" ? (
          // presents under the big tree
          <g>
            <rect x="1008" y="136" width="10" height="10" fill={C.red} {...OUT} strokeWidth={0.6} /><path d="M1013 136 L1013 146 M1008 141 L1018 141" stroke={C.butter} strokeWidth="1.4" />
            <rect x="1046" y="138" width="9" height="8" fill={C.sky} {...OUT} strokeWidth={0.6} /><path d="M1050.5 138 L1050.5 146" stroke="#fff" strokeWidth="1.3" />
          </g>
        ) : (
          // a snowman by the art tent
          <g transform="translate(1040 146)">
            <circle cx="0" cy="-8" r="8" fill="#fff" {...OUT} strokeWidth={0.7} /><circle cx="0" cy="-20" r="5.5" fill="#fff" {...OUT} strokeWidth={0.7} />
            <circle cx="-2" cy="-21" r=".8" fill={INK} /><circle cx="2" cy="-21" r=".8" fill={INK} /><path d="M0 -19.5 l4 1 -4 .9 Z" fill="#fb923c" />
            <path d="M-4.5 -14.5 Q0 -12 4.5 -14.5" stroke="#5b8fbf" strokeWidth="2.2" fill="none" />
          </g>
        )}
      </g>
    );
  }
  if (season === "autumn") return (
    <g>
      {[[300, 1], [548, 0.9], [796, 1.1], [1016, 1]].map(([x, sc], i) => (
        <g key={i} transform={`translate(${x} 146) scale(${sc})`}>
          <ellipse cx="0" cy="-6" rx="9" ry="6.5" fill="#e07a3c" {...OUT} strokeWidth={0.7} />
          <path d="M-4 -12 Q-6 -6 -4 0 M4 -12 Q6 -6 4 0" stroke="#b8541f" strokeWidth=".8" fill="none" />
          <path d="M0 -12 q1 -4 3.5 -5" stroke="#5a7d3a" strokeWidth="1.6" fill="none" strokeLinecap="round" />
        </g>
      ))}
      {[[136, "#e07a3c"], [628, "#c0392b"], [910, "#f2b544"], [1182, "#e07a3c"]].map(([x, c], i) => <ellipse key={`p${i}`} cx={Number(x)} cy="148" rx="16" ry="3.5" fill={String(c)} opacity=".7" />)}
    </g>
  );
  if (season === "spring") return (
    <g>
      {[296, 306, 316, 540, 552, 634, 646, 792, 804, 908, 1018, 1030, 1044].map((x, i) => (
        <g key={i} className="fair-bob" style={{ animationDelay: `${(i % 4) * 0.4}s` }}>
          <path d={`M${x} 148 L${x} 136`} stroke="#5a9c63" strokeWidth="1.2" />
          <path d={`M${x - 3.5} 131 L${x - 3.5} 137 Q${x} 140 ${x + 3.5} 137 L${x + 3.5} 131 L${x + 1.8} 133.5 L${x} 130.5 L${x - 1.8} 133.5 Z`} fill={[C.rose, C.butter, C.lilac, C.pink][i % 4]} {...OUT} strokeWidth={0.5} />
        </g>
      ))}
    </g>
  );
  // summer: sunflowers
  return (
    <g>
      {[300, 314, 546, 638, 800, 912, 1024, 1040].map((x, i) => (
        <g key={i}>
          <path d={`M${x} 148 L${x} ${130 - (i % 2) * 6}`} stroke="#5a9c63" strokeWidth="1.3" />
          <g className="season-sun" style={{ transformOrigin: `${x}px ${128 - (i % 2) * 6}px`, animationDuration: "20s" }}>
            {Array.from({ length: 8 }, (_, j) => <ellipse key={j} cx={x} cy={128 - (i % 2) * 6 - 4} rx="1.6" ry="3" fill="#f2c94c" transform={`rotate(${j * 45} ${x} ${128 - (i % 2) * 6})`} />)}
          </g>
          <circle cx={x} cy={128 - (i % 2) * 6} r="2.4" fill="#8a5a3c" />
        </g>
      ))}
    </g>
  );
}

export function FairBackdrop({ season = "classic" }: { season?: Season }) {
  const flags = Array.from({ length: 42 }, (_, i) => { const x = 150 + i * 22; return { x, y: 26 + 7 * Math.sin(x / 55) }; });
  const flagColors = [C.rose, C.butter, C.mint, C.sky, C.lilac, C.pink];
  const cabins = [C.rose, C.butter, C.mint, C.sky, C.lilac, C.red, C.pink, C.mint];
  return (
    <svg viewBox="0 0 1200 150" preserveAspectRatio="xMidYMax slice" className="fair" aria-hidden="true">
      {/* clouds */}
      <g className="fair-cloud" fill="#fff" opacity=".85">
        <path d="M300 14 a8 8 0 0 1 14 -4 a10 10 0 0 1 18 4 a7 7 0 0 1 0 12 h-32 a6 6 0 0 1 0 -12 z" />
        <path d="M900 10 a7 7 0 0 1 12 -4 a9 9 0 0 1 16 4 a6 6 0 0 1 0 11 h-28 a5.5 5.5 0 0 1 0 -11 z" />
      </g>

      {/* bunting */}
      <path d={`M${flags[0].x} ${flags[0].y} ${flags.map((f) => `L${f.x} ${f.y}`).join(" ")}`} fill="none" stroke={INK} strokeOpacity=".5" strokeWidth="0.74" />
      {flags.map((f, i) => <path key={i} className="fair-flag" style={{ animationDelay: `${(i % 5) * 0.3}s` }} d={`M${f.x} ${f.y} L${f.x + 14} ${f.y + Math.cos(f.x / 55) * 2} L${f.x + 7} ${f.y + 13} Z`} fill={flagColors[i % flagColors.length]} stroke={INK} strokeOpacity=".5" strokeWidth="0.5" />)}

      <FairSeasonBack season={season} />

      {/* Ferris wheel */}
      <path d="M85 64 L55 146 M85 64 L115 146 M62 120 L108 120" {...OUT} stroke={C.berry} strokeWidth={1.86} />
      <g className="fair-wheel">
        <circle cx="85" cy="64" r="50" fill="none" stroke={C.rose} strokeWidth="1.86" />
        <circle cx="85" cy="64" r="44" fill="none" stroke={C.pink} strokeWidth="0.87" />
        {cabins.map((_, i) => { const t = (i / 8) * Math.PI * 2; return <path key={`sp${i}`} d={`M85 64 L${85 + 50 * Math.cos(t)} ${64 + 50 * Math.sin(t)}`} stroke={C.pink} strokeWidth="0.87" />; })}
        {cabins.map((c, i) => { const t = (i / 8) * Math.PI * 2; return <circle key={`cb${i}`} cx={85 + 50 * Math.cos(t)} cy={64 + 50 * Math.sin(t)} r="7.5" fill={c} {...OUT} />; })}
        {cabins.map((_, i) => { const t = (i / 8 + 1 / 16) * Math.PI * 2; return <circle key={`lt${i}`} className="fair-bulb" style={{ animationDelay: `${(i % 4) * 0.35}s` }} cx={85 + 50 * Math.cos(t)} cy={64 + 50 * Math.sin(t)} r="1.8" fill="#fff3b0" />; })}
      </g>
      <circle cx="85" cy="64" r="6" fill={C.butter} {...OUT} />

      {/* Ice cream shop */}
      <Drop x={250} y={112} color={C.mint} anim="peek-up" delay={0.5} />
      <Booth x={168} w={124} top={80} label="ICE CREAM" color={C.pink} />
      <Awning x={164} y={62} w={132} h={18} a={C.rose} b="#fff" n={8} />
      <g className="fair-bob">
        <path d="M222 48 L238 48 L230 64 Z" fill="#e8b878" {...OUT} />
        <path d="M224 52 L236 52 M226 56 L234 56" stroke={INK} strokeOpacity=".4" strokeWidth="0.62" />
        <circle cx="225" cy="43" r="6.5" fill={C.pink} {...OUT} />
        <circle cx="235" cy="43" r="6.5" fill={C.mint} {...OUT} />
        <circle cx="230" cy="35" r="6.5" fill={C.butter} {...OUT} />
        <circle cx="230" cy="27.5" r="2.4" fill={C.red} {...OUT} strokeWidth={0.74} />
      </g>
      {[186, 204, 256, 274].map((cx, i) => <g key={i}><path d={`M${cx - 4} 104 L${cx + 4} 104 L${cx} 112 Z`} fill="#e8b878" {...OUT} strokeWidth={0.74} /><circle cx={cx} cy={101} r={4} fill={[C.pink, C.mint, C.butter, C.lilac][i]} {...OUT} strokeWidth={0.74} /></g>)}

      {/* Balloon cart */}
      {[[330, 62, C.rose], [348, 50, C.butter], [366, 62, C.sky], [339, 80, C.mint], [358, 78, C.lilac]].map(([bx, by, c], i) => (
        <g key={i} className="fair-balloon" style={{ animationDelay: `${i * 0.45}s` }}>
          <path d={`M346 116 Q${(Number(bx) + 346) / 2} ${(Number(by) + 116) / 2 + 6} ${bx} ${Number(by) + 11}`} fill="none" stroke={INK} strokeOpacity=".55" strokeWidth="0.62" />
          <ellipse cx={bx} cy={by} rx="9" ry="11" fill={String(c)} {...OUT} />
          <path d={`M${Number(bx) - 3} ${Number(by) - 5} q2 -3 5 -2`} fill="none" stroke="#fff" strokeWidth="0.99" strokeLinecap="round" />
        </g>
      ))}
      <rect x="318" y="114" width="56" height="24" rx="4" fill={C.sky} {...OUT} />
      <path d="M318 122 L374 122" stroke="#fff" strokeWidth="1.24" opacity=".6" />
      <path d="M374 118 L388 108" {...OUT} />
      <circle cx="330" cy="140" r="6" fill={C.cream} {...OUT} /><circle cx="362" cy="140" r="6" fill={C.cream} {...OUT} />

      {/* Craft shop */}
      <Booth x={408} w={124} top={78} label="CRAFTS" color={C.mint} />
      <Awning x={404} y={60} w={132} h={18} a={C.mint} b="#fff" n={8} />
      <rect x="432" y="38" width="76" height="18" rx="4" fill="#fff" {...OUT} />
      <text x="470" y="51" textAnchor="middle" fontSize="8.5" fontWeight="600" textLength="62" lengthAdjust="spacingAndGlyphs" fill={C.berry} fontFamily="Jost, system-ui, sans-serif">ART &amp; CRAFT</text>
      <path d="M418 96 L522 96" {...OUT} stroke={C.wood} strokeWidth={1.61} />
      {[[424, C.rose], [434, C.butter], [444, C.sky], [454, C.mint]].map(([jx, c], i) => <rect key={i} x={Number(jx)} y={86} width={8} height={10} rx={1.5} fill={String(c)} {...OUT} strokeWidth={0.74} />)}
      <rect x="470" y="80" width="18" height="15" fill="#fff" {...OUT} strokeWidth={0.74} />
      <path d="M473 92 q4 -7 8 -2 t5 -3" fill="none" stroke={C.rose} strokeWidth="0.99" strokeLinecap="round" />
      <path d="M500 96 L502 88 L512 88 L514 96 Z" fill={C.wood} {...OUT} strokeWidth={0.74} />
      <path d="M507 88 L507 80" stroke="#7bb48a" strokeWidth="0.99" /><circle className="fair-bob" cx="507" cy="78" r="3.4" fill={C.rose} {...OUT} strokeWidth={0.68} />
      <path d="M416 80 Q470 90 524 80" fill="none" stroke={INK} strokeOpacity=".4" strokeWidth="0.5" />
      {[428, 446, 464, 482, 500, 516].map((gx, i) => <circle key={i} cx={gx} cy={84.5 - Math.abs(gx - 470) / 18} r="2.4" fill={flagColors[i]} />)}

      {/* Cotton candy */}
      <Drop x={606} y={47} color={C.butter} anim="peek-up" delay={2.6} s={0.9} />
      <path d="M592 112 L592 70" {...OUT} stroke={C.wood} strokeWidth={1.49} />
      <g className="fair-bob" style={{ animationDelay: ".8s" }}>
        <circle cx="584" cy="58" r="10" fill={C.pink} /><circle cx="598" cy="55" r="11" fill={C.pink} /><circle cx="592" cy="46" r="10" fill={C.pink} /><circle cx="603" cy="65" r="8" fill={C.pink} /><circle cx="582" cy="68" r="7" fill={C.pink} />
        <path d="M576 52 a10 10 0 0 1 9 -12 a10 10 0 0 1 16 2 a11 11 0 0 1 10 15 a8 8 0 0 1 -6 14 a8 8 0 0 1 -12 2 a7 7 0 0 1 -12 -3 a8 8 0 0 1 -5 -18" fill="none" {...OUT} />
        <path d="M588 50 q3 -3 7 -1" fill="none" stroke="#fff" strokeWidth="0.99" strokeLinecap="round" />
      </g>
      <rect x="560" y="112" width="64" height="26" rx="5" fill={C.lilac} {...OUT} />
      <text x="592" y="129" textAnchor="middle" fontSize="7.5" fontWeight="600" textLength="54" lengthAdjust="spacingAndGlyphs" fill={INK} fontFamily="Jost, system-ui, sans-serif">COTTON CANDY</text>
      <circle cx="572" cy="140" r="6" fill={C.cream} {...OUT} /><circle cx="612" cy="140" r="6" fill={C.cream} {...OUT} />

      {/* Carousel */}
      <path d="M725 36 L725 20" {...OUT} />
      <path className="fair-flag" d="M725 20 L740 24 L725 28 Z" fill={C.rose} {...OUT} strokeWidth={0.74} />
      {Array.from({ length: 8 }, (_, i) => <path key={i} d={`M725 36 L${660 + i * 16.25} 78 L${660 + (i + 1) * 16.25} 78 Z`} fill={i % 2 ? "#fff" : C.rose} />)}
      <path d="M725 36 L660 78 L790 78 Z" fill="none" {...OUT} />
      {Array.from({ length: 8 }, (_, i) => <path key={`c${i}`} d={`M${660 + i * 16.25} 78 a8.125 6 0 0 0 16.25 0`} fill={i % 2 ? "#fff" : C.rose} {...OUT} strokeWidth={0.81} />)}
      {Array.from({ length: 8 }, (_, i) => <circle key={`b${i}`} className="fair-bulb" style={{ animationDelay: `${(i % 3) * 0.45}s` }} cx={668 + i * 16.25} cy={77} r="1.8" fill="#fff3b0" />)}
      <rect x="664" y="132" width="122" height="8" rx="3" fill={C.butter} {...OUT} />
      {[[684, C.cream, false], [712, C.lilac, true], [740, C.cream, false], [767, C.sky, true]].map(([hx, c, up], i) => (
        <g key={i}>
          <path d={`M${hx} 84 L${hx} 132`} stroke="#c8927a" strokeWidth="1.12" />
          <g className={up ? "fair-up" : "fair-down"}>
            <ellipse cx={Number(hx)} cy={108} rx="9" ry="5.5" fill={String(c)} {...OUT} strokeWidth={0.87} />
            <circle cx={Number(hx) - 9} cy={102} r="4" fill={String(c)} {...OUT} strokeWidth={0.87} />
            <path d={`M${Number(hx) - 6} 113 l-2 6 M${Number(hx) + 6} 113 l2 6`} stroke={INK} strokeWidth="0.87" strokeLinecap="round" />
            <path d={`M${Number(hx) - 7} 99 q2 -3 5 -2`} fill="none" stroke={C.rose} strokeWidth="1.24" strokeLinecap="round" />
            {i === 1 && <Drop x={Number(hx) + 1} y={104} color={C.butter} anim="bounce" s={0.7} delay={0.3} />}
          </g>
        </g>
      ))}

      {/* Lemonade */}
      <Booth x={808} w={96} top={84} label="LEMONADE" color={C.butter} />
      <Awning x={804} y={68} w={104} h={16} a={C.butter} b="#fff" n={6} />
      <g className="fair-bob" style={{ animationDelay: ".4s" }}>
        <ellipse cx="856" cy="52" rx="13" ry="10" fill="#ffe46b" {...OUT} />
        <path d="M856 44 q-4 -6 2 -9 q2 4 -2 9" fill="#7bb48a" {...OUT} strokeWidth={0.74} />
        <path d="M850 50 q3 -3 7 -2" fill="none" stroke="#fff" strokeWidth="0.99" strokeLinecap="round" />
      </g>
      <path d="M826 108 L828 94 L838 94 L840 108 Z" fill="#fff8c8" {...OUT} strokeWidth={0.74} />
      <rect x="872" y="98" width="7" height="10" fill="#fff8c8" {...OUT} strokeWidth={0.68} /><rect x="884" y="98" width="7" height="10" fill="#fff8c8" {...OUT} strokeWidth={0.68} />

      {/* Popcorn cart */}
      <Drop x={984} y={53} color={C.sky} anim="peek-up" delay={4.4} s={0.9} />
      <path d="M928 64 L1002 64 L996 52 L934 52 Z" fill={C.red} {...OUT} />
      <rect x="936" y="64" width="58" height="28" fill="#fff7d6" {...OUT} />
      {[[944, 84], [952, 86], [960, 83], [968, 86], [976, 84], [984, 86], [948, 79], [958, 78], [970, 79], [980, 78]].map(([px, py], i) => <circle key={i} cx={px} cy={py} r="3" fill="#fffdf2" stroke="#e8c26a" strokeWidth="0.62" />)}
      {[[950, 0], [966, 0.5], [980, 1]].map(([px, d], i) => <circle key={`p${i}`} className="fair-pop" style={{ animationDelay: `${d}s` }} cx={px} cy={76} r="2.6" fill="#fffdf2" stroke="#e8c26a" strokeWidth="0.62" />)}
      <rect x="930" y="92" width="70" height="44" rx="3" fill="#fff" {...OUT} />
      {[0, 1, 2, 3, 4].map((i) => <rect key={i} x={934 + i * 14} y={92} width={7} height={44} fill={C.red} opacity=".85" />)}
      <rect x="930" y="92" width="70" height="44" rx="3" fill="none" {...OUT} />
      <rect x="940" y="104" width="50" height="14" rx="3" fill="#fff" {...OUT} strokeWidth={0.81} />
      <text x="965" y="114" textAnchor="middle" fontSize="7.5" fontWeight="600" textLength="40" lengthAdjust="spacingAndGlyphs" fill={C.berry} fontFamily="Jost, system-ui, sans-serif">POPCORN</text>
      <circle cx="942" cy="140" r="6" fill={C.cream} {...OUT} /><circle cx="988" cy="140" r="6" fill={C.cream} {...OUT} />

      {/* Art Fair tent */}
      <Drop x={1192} y={138} color={C.pink} anim="peek-right" delay={1.4} />
      <path d="M1125 30 L1125 14" {...OUT} />
      <path className="fair-flag" d="M1125 14 L1142 18 L1125 22 Z" fill={C.berry} {...OUT} strokeWidth={0.74} />
      {Array.from({ length: 8 }, (_, i) => <path key={i} d={`M1125 30 L${1062 + i * 15.75} 82 L${1062 + (i + 1) * 15.75} 82 Z`} fill={i % 2 ? "#fff" : C.lilac} />)}
      <path d="M1125 30 L1062 82 L1188 82 Z" fill="none" {...OUT} />
      <rect x="1066" y="82" width="118" height="64" fill={C.cream} {...OUT} />
      {Array.from({ length: 6 }, (_, i) => <rect key={i} x={1066 + i * 19.67} y={82} width={9.8} height={64} fill={C.lilac} opacity=".55" />)}
      <path d="M1110 146 L1110 104 Q1125 92 1140 104 L1140 146" fill={INK} opacity=".85" />
      <path d="M1110 104 Q1118 120 1110 146 M1140 104 Q1132 120 1140 146" fill={C.rose} {...OUT} strokeWidth={0.87} />
      <rect x="1090" y="86" width="70" height="14" rx="4" fill="#fff" {...OUT} strokeWidth={0.87} />
      <text x="1125" y="96" textAnchor="middle" fontSize="8.5" fontWeight="600" textLength="54" lengthAdjust="spacingAndGlyphs" fill={C.berry} fontFamily="Jost, system-ui, sans-serif">ART FAIR</text>

      {/* paint-drop sprites hopping along the awnings and bouncing around */}
      <Drop x={178} y={62} color={C.lilac} anim="hop" dist={104} delay={0} s={0.85} />
      <Drop x={818} y={68} color={C.rose} anim="hop" dist={80} delay={1.7} s={0.8} />
      <Drop x={302} y={146} color={C.butter} anim="bounce" delay={0.2} s={0.8} />
      <Drop x={646} y={146} color={C.sky} anim="bounce" delay={0.9} s={0.75} />
      <Drop x={430} y={110} color={C.pink} anim="hop" dist={70} delay={3.1} s={0.7} />

      {/* kids at the stalls */}
      <Visitor x={178} shirt={C.butter} hair="#6b4231" hold="cone" delay={0.2} />
      <Visitor x={192} shirt={C.lilac} tail hold="cone" face={-1} delay={0.9} />
      <Visitor x={282} shirt={C.mint} hold="point" anim="fair-hop" delay={0.4} />
      <Visitor x={392} shirt={C.rose} tail hold="balloon" face={-1} delay={0.6} />
      <Visitor x={546} shirt={C.sky} hair="#8a5a3c" hold="candy" delay={1.1} />
      <Visitor x={800} shirt={C.butter} tail hold="wave" face={-1} anim="fair-hop" delay={0.2} />
      <Visitor x={889} shirt={C.mint} hold="cup" delay={0.7} />
      <Visitor x={901} shirt={C.pink} hair="#6b4231" tail hold="cup" face={-1} delay={1.4} />
      <Visitor x={920} shirt={C.lilac} hold="popcorn" delay={0.3} />

      {/* the queue for the Art Fair */}
      <path d="M1004 146 L1004 133 M1062 146 L1062 133" stroke={C.wood} strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="1004" cy="132.5" r="1.6" fill={C.butter} stroke={INK} strokeWidth=".6" /><circle cx="1062" cy="132.5" r="1.6" fill={C.butter} stroke={INK} strokeWidth=".6" />
      <path d="M1004 135 Q1033 142 1062 135" fill="none" stroke={C.berry} strokeWidth="1.1" />
      <Visitor x={1012} s={1.2} shirt={C.sky} hair="#6b4231" delay={0.1} />
      <Visitor x={1024} s={1.25} shirt={C.rose} tail hold="wave" delay={0.8} />
      <Visitor x={1036} s={0.85} shirt={C.butter} hold="balloon" anim="fair-hop" delay={0.5} />
      <Visitor x={1047} s={1.2} shirt={C.mint} hair="#8a5a3c" tail delay={1.2} />
      <Visitor x={1058} s={1.15} shirt={C.lilac} hold="popcorn" delay={0.4} />
      <text x="1033" y="106" textAnchor="middle" fontSize="6" fill={C.berry} fontFamily="Jost, system-ui, sans-serif" className="fair-bob">♥ queue ♥</text>

      {/* ground */}
      <path d="M0 146.5 L1200 146.5" stroke={INK} strokeOpacity=".22" strokeWidth="0.93" />
      {Array.from({ length: 40 }, (_, i) => <path key={i} d={`M${12 + i * 30} 146 l2 -4 l2 4`} fill="none" stroke="#7bb48a" strokeWidth="0.81" strokeLinecap="round" opacity=".7" />)}
      <FairSeasonFront season={season} />
    </svg>
  );
}
