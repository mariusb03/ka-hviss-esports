import { useEffect, useRef, useState } from "react";
const themes = ["Classic", "Winter", "Summer", "Major", "Light"];
function preference(key: string) {
  try {
    return localStorage.getItem("nupix:" + key);
  } catch {
    return null;
  }
}
export function Preferences() {
  const [theme, setTheme] = useState(() => preference("theme") || themes[0]);
  const [reduce, reduceMotion] = useState(() => preference("reduce") === "on");
  useEffect(() => {
    document.documentElement.dataset.reduce = String(reduce);
    try {
      localStorage.setItem("nupix:reduce", reduce ? "on" : "off");
    } catch {
      /* session only */
    }
  }, [reduce]);
  const [sound, setSound] = useState(() => preference("audio") === "on");
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem("nupix:theme", theme);
      localStorage.setItem("nupix:audio", sound ? "on" : "off");
    } catch {
      /* session only */
    }
    if (!sound || !window.AudioContext) return;
    let ctx: AudioContext | undefined;
    function play(e: Event) {
      const unlock = e.type === "nupix-unlock";
      if (
        !unlock &&
        (!(e.target instanceof Element) || !e.target.closest("a,button") || e.target.closest(".preferences"))
      )
        return;
      if (unlock && !ctx) return;
      ctx ??= new AudioContext();
      const osc = ctx.createOscillator(),
        gain = ctx.createGain(),
        t = ctx.currentTime;
      osc.frequency.setValueAtTime(640, t);
      osc.frequency.exponentialRampToValueAtTime(920, t + 0.045);
      if (unlock) {
        osc.frequency.setValueAtTime(1280, t + 0.11);
      }
      gain.gain.setValueAtTime(0.025, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + (unlock ? 0.35 : 0.08));
      osc.connect(gain).connect(ctx.destination);
      osc.start();
      osc.stop(t + (unlock ? 0.36 : 0.09));
    }
    document.addEventListener("click", play);
    document.addEventListener("nupix-unlock", play);
    return () => {
      document.removeEventListener("click", play);
      document.removeEventListener("nupix-unlock", play);
      void ctx?.close();
    };
  }, [theme, sound]);
  return (
    <div className="preferences">
      <label>
        Theme{" "}
        <select value={theme} onChange={(e) => setTheme(e.target.value)}>
          {themes.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </label>
      <button aria-pressed={reduce} onClick={() => reduceMotion(!reduce)}>
        Reduce motion {reduce ? "on" : "off"}
      </button>
      <button aria-pressed={sound} onClick={() => setSound(!sound)}>
        Sounds {sound ? "on" : "off"}
      </button>
    </div>
  );
}
export function Count({ value }: { value: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (
      !el ||
      document.documentElement.dataset.reduce === "true" ||
      matchMedia("(prefers-reduced-motion:reduce)").matches
    )
      return;
    const start = performance.now();
    let frame = 0;
    function draw(now: number) {
      const p = Math.max(0, Math.min(1, (now - start) / 620));
      if (el) el.textContent = Math.round(value * (1 - (1 - p) ** 3)).toLocaleString("en-US");
      if (p < 1) frame = requestAnimationFrame(draw);
    }
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <span ref={ref}>{value.toLocaleString("en-US")}</span>;
}
export function Loading() {
  return (
    <div className="shimmer" role="status">
      <span>Loading page…</span>
    </div>
  );
}
