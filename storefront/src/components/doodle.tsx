import * as React from "react";

// A small hand-drawn scene for the top of the page: a little artist painting at her easel while her cat and dog
// keep her company. Pure SVG + CSS (see .doodle-* in index.css); everything is still when reduced motion is on.

const INK = "#3b1d2c";
const LINE = { stroke: INK, strokeWidth: 2.2, strokeLinecap: "round", strokeLinejoin: "round" } as const;

export function ArtistDoodle({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 360 184" className={`doodle ${className}`} role="img" aria-label="A little artist painting at her easel, with her cat and dog keeping her company">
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
        <path d="M82 99 Q95 95 108 99 L119 150 Q95 156 71 150 Z" fill="#e0789c" {...LINE} />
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
          <g transform="translate(114 52)">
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
  const ref = React.useRef<SVGSVGElement>(null);
  // Same walking pace on every screen: about 62 px a second, matching their steps.
  React.useEffect(() => {
    const set = () => { if (ref.current) ref.current.style.animationDuration = `${Math.round(((innerWidth + 320) / 62) * 10) / 10}s`; };
    set();
    addEventListener("resize", set);
    return () => removeEventListener("resize", set);
  }, []);
  return (
    <div aria-hidden="true" className="parade-strip -mx-4 sm:-mx-8">
      <svg ref={ref} viewBox="0 0 300 86" className="parade" width="300" height="86">
        {/* shadows */}
        <ellipse cx="28" cy="80" rx="15" ry="2.6" fill={INK} opacity=".08" />
        <ellipse cx="124" cy="80" rx="22" ry="2.6" fill={INK} opacity=".08" />
        <ellipse cx="222" cy="80" rx="27" ry="2.6" fill={INK} opacity=".08" />

        {/* the artist, walking left with her brush held up like a flag */}
        <g className="walk-bob">
          <path className="parade-hair" d="M30 13 C44 9 53 22 51 40 C50 52 55 58 51 63 C47 62 43 58 41 51 L36 30 Z" fill={INK} />
          <Legs legs={[[25, 60, 15, false], [31, 60, 15, true]]} />
          <path d="M22 37 Q28 35 34 37 L41 62 Q28 66 15 62 Z" fill="#e0789c" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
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
          <g transform="translate(38 12)"><circle cx="0" cy="-2.4" r="2" fill="#e0789c" /><circle cx="2.3" cy="-.6" r="2" fill="#e0789c" /><circle cx="1.4" cy="2" r="2" fill="#e0789c" /><circle cx="-1.4" cy="2" r="2" fill="#e0789c" /><circle cx="-2.3" cy="-.6" r="2" fill="#e0789c" /><circle r="1.3" fill="#f2b544" /></g>
          <g className="doodle-blink"><ellipse cx="20" cy="25" rx="1.8" ry="2.3" fill={INK} /></g>
          <circle cx="22" cy="30" r="2.6" fill="#e0789c" opacity=".45" />
          <path d="M16 30 Q18.5 32.6 21 30.4" fill="none" stroke={INK} strokeWidth="1.5" strokeLinecap="round" />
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
