import * as React from "react";

import { FadeImage } from "@/components/fade-image";
import type { Painting } from "@/lib/shop";
import { cn } from "@/lib/utils";

// "See it framed": the painting (squared up, no background) in a drawn frame with a mat, on a wall above a shelf.
// Only for posts with "framed" on. The frame is a picture idea, never part of the sale, and the caption says so.
const FRAMES = [
  { id: "wood", label: "Wood", swatch: "#a9794c", border: "#bd8d5e #8f6239 #7d5330 #a87a4b" },
  { id: "black", label: "Black", swatch: "#26211f", border: "#3b3532 #1d1917 #14110f #2d2826" },
  { id: "white", label: "White", swatch: "#fbf9f5", border: "#ffffff #e4dfd7 #d6d0c6 #f3efe8" },
  { id: "gold", label: "Gold", swatch: "#c9a04a", border: "#e6c675 #b0862f #96701f #d2ab55" },
];
let lastFrame = "wood"; // the buyer's pick stays while they look at other paintings

export function FramedView({ p, className }: { p: Painting; className?: string }) {
  const [id, setId] = React.useState(lastFrame);
  const frame = FRAMES.find((f) => f.id === id) || FRAMES[0];
  return (
    <div className={cn("flex w-full flex-col", className)}>
      <div className="framed-scene relative min-h-0 flex-1 overflow-hidden">
        <svg className="absolute inset-0 size-full" viewBox="0 0 400 480" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
          <defs>
            <linearGradient id="fw" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#f6ece6" /><stop offset="1" stopColor="#e6d5cc" /></linearGradient>
            <linearGradient id="fs" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#c59a70" /><stop offset="1" stopColor="#a67a50" /></linearGradient>
          </defs>
          <rect x="-400" y="-400" width="1200" height="880" fill="url(#fw)" />
          <path d="M-400 -400H60L-160 480H-400Z" fill="#fff" opacity=".28" />
          <rect x="-400" y="452" width="1200" height="28" fill="url(#fs)" />
          <rect x="-400" y="452" width="1200" height="3" fill="#dcb78f" />
          <g transform="translate(44 0)">
            <path d="M2 424C-14 398 -12 380 -20 364M4 424C4 392 10 372 6 346M6 424C16 400 28 388 34 370" stroke="#6f8a63" strokeWidth="2" fill="none" />
            <g fill="#86a378"><ellipse cx="-20" cy="360" rx="7" ry="14" transform="rotate(-18 -20 360)" /><ellipse cx="-13" cy="388" rx="6" ry="12" transform="rotate(-50 -13 388)" /><ellipse cx="6" cy="342" rx="7" ry="15" /><ellipse cx="14" cy="372" rx="6" ry="12" transform="rotate(40 14 372)" /><ellipse cx="36" cy="366" rx="7" ry="14" transform="rotate(28 36 366)" /></g>
            <path d="M-13 420H21L16 452H-8Z" fill="#d98f86" /><rect x="-16" y="416" width="40" height="8" rx="3" fill="#e5a59c" />
          </g>
          <g transform="translate(318 0)">
            <rect x="0" y="441" width="62" height="11" rx="2" fill="#a8325e" /><rect x="4" y="431" width="54" height="10" rx="2" fill="#efe1d2" /><rect x="8" y="422" width="46" height="9" rx="2" fill="#7f98a6" />
          </g>
        </svg>
        <div className="absolute inset-x-0 top-[5%] bottom-[14%] grid place-items-center">
          <div className="framed-frame" style={{ borderColor: frame.border }}>
            <div className="framed-mat"><FadeImage src={p.frameImage} alt={`${p.alt || p.title}, shown in a ${frame.label.toLowerCase()} frame`} draggable={false} /></div>
          </div>
        </div>
      </div>
      <div className="bg-card flex items-center justify-between gap-3 px-4 pt-2.5 pb-7">
        <p className="text-muted-foreground text-xs leading-snug">Frame is for display only, not for sale. Not to scale.</p>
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
