import { useState } from "react";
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

/** A height or weight on a sliding scale, shown in cm or ft, kg or lb. The answer is always kept in cm or kg. */
export function Ruler({
  kind,
  min,
  max,
  value,
  onChange,
  label,
}: {
  kind: "height" | "weight";
  min: number;
  max: number;
  value: number | null;
  onChange: (value: number) => void;
  label: string;
}) {
  const [other, setOther] = useState(false);
  const current = value ?? min;
  const set = (v: number) => {
    const next = Math.max(min, Math.min(max, Math.round(v)));
    if (next !== value) click();
    onChange(next);
  };
  const inches = Math.round(current / 2.54);
  const units = kind === "height" ? ["cm", "ft"] : ["kg", "lb"];
  return (
    <div className="nx-g nx-rul">
      <div className="flex justify-end">
        <div className="nx-un">
          {units.map((u, i) => (
            <button key={u} type="button" aria-pressed={other === (i === 1)} onClick={() => setOther(i === 1)}>
              {u}
            </button>
          ))}
        </div>
      </div>
      <p className="nx-rulv">
        {value === null ? (
          <span className="text-ink-faint">–</span>
        ) : kind === "height" && other ? (
          <>
            {Math.floor(inches / 12)}
            <small>ft</small> {inches % 12}
            <small>in</small>
          </>
        ) : (
          <>
            {kind === "weight" && other ? Math.round(current * 2.2046) : current}
            <small>{other ? units[1] : units[0]}</small>
          </>
        )}
      </p>
      <div className="mt-1 flex items-center gap-2">
        <button type="button" aria-label="-1" className="nx-rb !size-10 bg-white/70" onClick={() => set(current - 1)}>
          <NIco name="minus" />
        </button>
        <input className="nx-tick" type="range" min={min} max={max} value={current} aria-label={label} aria-valuetext={value === null ? (kind === "height" ? "Choose height" : "Choose weight") : `${current} ${units[0]}`} onChange={(e) => set(Number(e.target.value))} />
        <button type="button" aria-label="+1" className="nx-rb !size-10 bg-white/70" onClick={() => set(current + 1)}>
          <NIco name="plus" />
        </button>
      </div>
    </div>
  );
}
