import * as React from "react";
import { useStore } from "@/store";

// Background music: a small button in the header. It never starts by itself (browsers block sound
// until a visitor taps something, and surprise music puts shoppers off). Tapping it plays the track
// quietly on a loop and fades it in; the choice is remembered on this device, so a visitor who turned
// it on hears it again from their first tap on their next visit.
//
// The track is the one uploaded in the Studio (settings.music.file). With no track set, the button only
// appears at ?music=try, where it opens a file from this device and plays it here only: nothing is uploaded.
const PREF = "sruthiarts.music";
const VOL = 0.32;
const safeGet = () => { try { return localStorage.getItem(PREF); } catch { return null; } };
const safeSet = (v: string) => { try { localStorage.setItem(PREF, v); } catch { /* private mode */ } };

function fade(a: HTMLAudioElement, to: number, ms: number, done?: () => void) {
  const from = a.volume, t0 = performance.now();
  const step = (t: number) => {
    const k = Math.min(1, (t - t0) / ms);
    a.volume = Math.min(1, Math.max(0, from + (to - from) * k));
    if (k < 1) requestAnimationFrame(step); else done?.();
  };
  requestAnimationFrame(step);
}

export function MusicButton() {
  const { shop } = useStore();
  const m = shop.artist.music;
  const tryMode = React.useMemo(() => new URLSearchParams(location.search).get("music") === "try", []);
  const [src, setSrc] = React.useState<string>(() => (m && m.enabled && m.file ? `${import.meta.env.BASE_URL}${m.file.replace(/^\/+/, "")}` : ""));
  const [on, setOn] = React.useState(false);
  const audio = React.useRef<HTMLAudioElement | null>(null);
  const picker = React.useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    if (m && m.enabled && m.file) setSrc(`${import.meta.env.BASE_URL}${m.file.replace(/^\/+/, "")}`);
  }, [m && m.enabled, m && m.file]);

  const play = React.useCallback(() => {
    const a = audio.current;
    if (!a || !a.src) return;
    a.volume = 0;
    a.play().then(() => { setOn(true); fade(a, VOL, 1500); }).catch(() => setOn(false));
  }, []);
  const stop = React.useCallback(() => {
    const a = audio.current;
    if (!a) return;
    setOn(false);
    fade(a, 0, 500, () => a.pause());
  }, []);

  // Someone who turned the music on last time hears it again from their first tap anywhere.
  React.useEffect(() => {
    if (!src || safeGet() !== "on") return;
    const go = () => { play(); window.removeEventListener("pointerdown", go); window.removeEventListener("keydown", go); };
    window.addEventListener("pointerdown", go, { once: true });
    window.addEventListener("keydown", go, { once: true });
    return () => { window.removeEventListener("pointerdown", go); window.removeEventListener("keydown", go); };
  }, [src, play]);

  // Quiet while the tab is hidden; back on when it returns.
  React.useEffect(() => {
    const vis = () => { const a = audio.current; if (!a || !on) return; if (document.hidden) a.pause(); else a.play().catch(() => {}); };
    document.addEventListener("visibilitychange", vis);
    return () => document.removeEventListener("visibilitychange", vis);
  }, [on]);

  if (!src && !tryMode) return null;
  const toggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!src) { picker.current?.click(); return; }
    if (on) { stop(); safeSet("off"); } else { play(); safeSet("on"); }
  };
  return (
    <>
      <audio ref={audio} src={src || undefined} loop preload="none" />
      {tryMode && (
        <input ref={picker} type="file" accept="audio/*" hidden onChange={(e) => {
          const f = e.target.files && e.target.files[0];
          if (!f) return;
          setSrc(URL.createObjectURL(f));
          setTimeout(play, 50);
        }} />
      )}
      <button type="button" onClick={toggle} className={`music-btn ${on ? "is-on" : ""}`} aria-pressed={on} aria-label={on ? "Turn background music off" : src ? "Play background music" : "Choose a song from this device to try"} title={on ? "Music on" : "Music off"}>
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
          <path d="M9 17.5V6.2l10-2.2v11.3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="6.6" cy="17.6" r="2.6" fill="currentColor" /><circle cx="16.6" cy="15.4" r="2.6" fill="currentColor" />
        </svg>
        <span className="music-bars" aria-hidden="true"><i /><i /><i /></span>
      </button>
    </>
  );
}
