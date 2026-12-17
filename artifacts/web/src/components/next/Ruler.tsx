import { useState } from "react";
import { useLang } from "../../lib/lang.ts";
import { soundSettings } from "../../lib/sounds.ts";
import { NIco } from "./NIco.tsx";

let ctx: AudioContext | null = null;
/** The small click as the scale moves, and a buzz where the phone has one. */
function click() {
  try {
    navigator.vibrate?.(6);
    if (!soundSettings().on) return;
    ctx ??= new AudioContext();
    if (ctx.state === "suspended") void ctx.resume();
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "square";
    o.frequency.value = 1900;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.04, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.012);
    o.connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + 0.02);
  } catch {
    /* no sound on this device */
  }
}

export type RulerKind = "age" | "height" | "weight";

const UNITS: Record<RulerKind, [string, string?]> = { age: ["years"], height: ["cm", "ft"], weight: ["kg", "lb"] };
/** The small unit labels in Hindi; cm, kg and lb stay as they are written everywhere. */
const UNIT_HI: Record<string, string> = { years: "साल", ft: "फ़ुट", in: "इंच" };

/** Age, height or weight on a sliding scale. Height can be read in cm or ft, weight in kg or lb; the answer is always kept in cm or kg. */
export function Ruler({ kind, caption, min, max, value, onChange, label }: { kind: RulerKind; caption: string; min: number; max: number; value: number; onChange: (v: number) => void; label: string }) {
  const [lang] = useLang();
  const [other, setOther] = useState(false);
  const unit = (u: string) => (lang === "hi" ? (UNIT_HI[u] ?? u) : u);
  const set = (v: number) => {
    const next = Math.max(min, Math.min(max, Math.round(v)));
    if (next !== value) click();
    onChange(next);
  };
  const inches = Math.round(value / 2.54);
  const [main, alt] = UNITS[kind];
  return (
    <div className="nx-g nx-rul">
      <div className="flex min-h-[29px] items-center justify-between">
        <span className="text-[12px] uppercase tracking-[.07em] text-ink-soft">{caption}</span>
        {alt && (
          <div className="nx-un">
            {[main, alt].map((u, i) => (
              <button key={u} type="button" aria-pressed={other === (i === 1)} onClick={() => setOther(i === 1)}>
                {unit(u)}
              </button>
            ))}
          </div>
        )}
      </div>
      <p className="nx-rulv">
        {kind === "height" && other ? (
          <>
            {Math.floor(inches / 12)}
            <small>{unit("ft")}</small> {inches % 12}
            <small>{unit("in")}</small>
          </>
        ) : (
          <>
            {kind === "weight" && other ? Math.round(value * 2.2046) : value}
            <small>{unit(other && alt ? alt : main)}</small>
          </>
        )}
      </p>
      <div className="flex items-center gap-2">
        <button type="button" aria-label={`${caption} -1`} className="nx-rb !size-9 bg-white/70" onClick={() => set(value - 1)}>
          <NIco name="minus" />
        </button>
        <input className="nx-tick" type="range" min={min} max={max} value={value} aria-label={label} aria-valuetext={`${value} ${unit(main)}`} onChange={(e) => set(Number(e.target.value))} />
        <button type="button" aria-label={`${caption} +1`} className="nx-rb !size-9 bg-white/70" onClick={() => set(value + 1)}>
          <NIco name="plus" />
        </button>
      </div>
    </div>
  );
}
