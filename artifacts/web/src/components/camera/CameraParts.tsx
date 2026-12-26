import { useEffect, useRef, useState, type ReactNode } from "react";
import type { LevelStatus } from "../../lib/level.ts";
import { drawReplay, type ReplayFrame } from "../../lib/replay.ts";

/**
 * Camera remediation: the parts of the redesigned exercise camera (FIX-02 / 03 / 04 / 05 / 07 / 14). Short visual
 * guidance with icons; details behind "More" (progressive disclosure); English and Hindi.
 */
type Lang = "en" | "hi";
const reduceMotion = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/* ---------------- icons (simple line drawings) ---------------- */
const I = (d: ReactNode, label: string) => (
  <svg viewBox="0 0 24 24" className="size-6 shrink-0" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" role="img" aria-label={label}>
    {d}
  </svg>
);
export const Icon = {
  lens: (l: string) => I(<><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="3.5" /><path d="M5 19l3-3M16 5l3-1" /></>, l),
  light: (l: string) => I(<><path d="M9 18h6M10 21h4" /><path d="M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z" /></>, l),
  steady: (l: string) => I(<><rect x="8" y="3" width="8" height="15" rx="1.5" /><path d="M4 21h16" /></>, l),
  level: (l: string) => I(<><rect x="3" y="9" width="18" height="6" rx="3" /><circle cx="12" cy="12" r="1.6" /><path d="M9.5 9v6M14.5 9v6" /></>, l),
  height: (l: string) => I(<><rect x="5" y="12" width="6" height="9" rx="1" /><path d="M17 4v16M15 6l2-2 2 2M15 18l2 2 2-2" /></>, l),
  place: (l: string) => I(<><rect x="4" y="11" width="5" height="9" rx="1" /><path d="M9 18l4 0M15 4a2 2 0 1 1 0 .01M15 8v6l-2 6M15 14l2 6M12 10h6" /></>, l),
  body: (l: string) => I(<><circle cx="12" cy="4.5" r="2" /><path d="M12 7v7M8 10h8M12 14l-3 7M12 14l3 7" /></>, l),
};

/* ---------------- edge glow (FIX-05) ---------------- */
/**
 * Replaces the green framing box: a subtle glow around the screen edge. "ready" (green) only when the tracking
 * requirements are met; "attention" (amber) when the person must move; "none" while preparing.
 */
export function EdgeGlow({ state }: { state: "none" | "ready" | "attention" }) {
  if (state === "none") return null;
  const c = state === "ready" ? "rgba(61,220,132,0.55)" : "rgba(255,170,60,0.75)";
  return <div aria-hidden data-glow={state} className="pointer-events-none absolute inset-0 z-10 transition-shadow duration-300" style={{ boxShadow: `inset 0 0 0 3px ${c}, inset 0 0 28px 6px ${c}` }} />;
}

/* ---------------- rep counter (FIX-07) ---------------- */
/** One prominent counter at the top: "6 / 10". Pops once per increment (not with reduced motion). */
export function RepCounter({ count, target, sub, seen, lang }: { count: number; target: number; sub?: string | null; seen?: string | null; lang: Lang }) {
  const el = useRef<HTMLParagraphElement | null>(null);
  const prev = useRef(count);
  useEffect(() => {
    if (count > prev.current && el.current && !reduceMotion()) el.current.animate?.([{ transform: "scale(1)" }, { transform: "scale(1.28)" }, { transform: "scale(1)" }], { duration: 320, easing: "ease-out" });
    prev.current = count;
  }, [count]);
  return (
    <div className="text-center" aria-live="polite" aria-atomic data-testid="rep-counter">
      <p ref={el} className="inline-block text-6xl font-extrabold leading-none tabular-nums drop-shadow-[0_2px_6px_rgba(0,0,0,.6)]">
        {count}
        <span className="text-3xl font-bold text-white/70"> / {target}</span>
      </p>
      <span className="sr-only">{lang === "en" ? `${count} of ${target}` : `${target} में से ${count}`}</span>
      {sub && <p className="mt-1 text-xs font-semibold text-white/80 drop-shadow">{sub}</p>}
      {/* 26 Dec 2026 (approved mockup): movements seen in this set that did not count, and why. Not part of the count. */}
      {seen && <p className="mt-1.5 inline-block whitespace-nowrap rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-semibold" data-testid="rep-seen">{seen}</p>}
    </div>
  );
}

/* ---------------- spirit level (FIX-03) ---------------- */
const HINT: Record<NonNullable<LevelStatus["hint"]>, { en: string; hi: string; arrow: string }> = {
  "tilt-right": { en: "Turn the phone's top to the right", hi: "फ़ोन का ऊपरी हिस्सा दाईं ओर घुमाइए", arrow: "↻" },
  "tilt-left": { en: "Turn the phone's top to the left", hi: "फ़ोन का ऊपरी हिस्सा बाईं ओर घुमाइए", arrow: "↺" },
  "tilt-back": { en: "Lean the phone back a little", hi: "फ़ोन को थोड़ा पीछे झुकाइए", arrow: "↶" },
  "tilt-forward": { en: "Stand the phone up straighter", hi: "फ़ोन को और सीधा खड़ा कीजिए", arrow: "↷" },
  "stand-up": { en: "Stand the phone up", hi: "फ़ोन को खड़ा कीजिए", arrow: "⤒" },
};

export function SpiritLevel({ status, lang, size = 92 }: { status: LevelStatus; lang: Lang; size?: number }) {
  const ok = status.state === "aligned";
  const col = ok ? "#3ddc84" : "#ffb347";
  const r = size / 2 - 4;
  const bx = size / 2 + status.bubble.x * (r - 10), by = size / 2 + status.bubble.y * (r - 10);
  const hint = status.hint ? HINT[status.hint] : null;
  return (
    <div className="flex items-center gap-3" data-testid="spirit-level" data-state={status.state}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={ok ? (lang === "en" ? "Phone is level" : "फ़ोन सीधा है") : lang === "en" ? "Phone level" : "फ़ोन लेवल"}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="rgba(0,0,0,.35)" stroke={col} strokeWidth={3} />
        <line x1={6} x2={size - 6} y1={size / 2} y2={size / 2} stroke="rgba(255,255,255,.55)" strokeWidth={1.5} />
        <circle cx={size / 2} cy={size / 2} r={11} fill="none" stroke="rgba(255,255,255,.7)" strokeWidth={1.5} strokeDasharray="3 3" />
        <circle cx={bx} cy={by} r={8} fill={col} style={{ transition: reduceMotion() ? undefined : "cx 120ms linear, cy 120ms linear" }} />
      </svg>
      <div className="min-w-0 text-sm">
        <p className="font-semibold">{ok ? (lang === "en" ? "Phone level ✓" : "फ़ोन सीधा ✓") : hint ? `${hint.arrow} ${hint[lang]}` : lang === "en" ? "Checking the phone…" : "फ़ोन जाँच रहे हैं…"}</p>
      </div>
    </div>
  );
}

/* ---------------- correction pop-up (FIX-14) ---------------- */
/**
 * Replaces the split-screen form fix: a small card over the live camera with the person's own last moment, zoomed on
 * the body region the correction is about, and one short line. Counting is not paused. Closes by itself (4.5 s) or
 * with ✕; the replay frames are released when it closes.
 */
export function CorrectionPopup({ frames, joints, cue, mirror, lang, onDone }: { frames: ReplayFrame[]; joints: number[]; cue: string; mirror: boolean; lang: Lang; onDone: () => void }) {
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    const id = window.setTimeout(() => done.current(), 4500);
    let raf = 0;
    const t0 = performance.now();
    const loop = () => {
      const c = canvas.current;
      if (c && frames.length) {
        const span = Math.max(1, frames[frames.length - 1]!.pose.t - frames[0]!.pose.t);
        const u = ((performance.now() - t0) % (span + 400)) / span;
        const upTo = Math.max(1, Math.min(frames.length, Math.ceil(u * frames.length)));
        drawReplay(c, frames, joints, reduceMotion() ? frames.length : upTo, mirror, "#ffb347");
      }
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => {
      window.clearTimeout(id);
      cancelAnimationFrame(raf);
    };
  }, [frames, joints, mirror]);
  return (
    <div role="status" data-testid="correction-popup" className="pointer-events-auto absolute inset-x-3 bottom-24 z-30 mx-auto flex max-w-md items-center gap-3 rounded-2xl bg-brand-900/92 p-2.5 pr-3 shadow-lg ring-1 ring-white/15">
      <canvas ref={canvas} className="size-20 shrink-0 rounded-xl bg-black" aria-hidden />
      <p className="min-w-0 flex-1 text-base font-semibold leading-snug">{cue}</p>
      <button type="button" onClick={() => done.current()} className="grid size-9 shrink-0 place-items-center rounded-full bg-white/15 text-lg" aria-label={lang === "en" ? "Close" : "बंद करें"}>
        ✕
      </button>
    </div>
  );
}

/* ---------------- preparation (FIX-02 / FIX-04) ---------------- */
/** Before camera setup: three icons, one line each, one button. Details on demand. */
export function PrepCard({ lang, onReady }: { lang: Lang; onReady: () => void }) {
  const [more, setMore] = useState(false);
  const en = lang === "en";
  const tiles = [
    { icon: Icon.lens(en ? "Lens" : "लेंस"), t: en ? "Wipe the camera lens" : "कैमरे का लेंस पोंछिए" },
    { icon: Icon.light(en ? "Light" : "रोशनी"), t: en ? "Good light, no bright window behind you" : "अच्छी रोशनी, पीछे तेज़ खिड़की नहीं" },
    { icon: Icon.steady(en ? "Steady" : "स्थिर"), t: en ? "Phone steady, not held" : "फ़ोन स्थिर रखें, हाथ में नहीं" },
  ];
  return (
    <div className="absolute inset-x-3 bottom-[4.75rem] z-30 mx-auto max-h-[calc(100%-6rem)] max-w-md overflow-y-auto rounded-3xl bg-brand-900/94 p-4 shadow-lg" role="dialog" aria-label={en ? "Before you start" : "शुरू करने से पहले"} data-testid="prep-card" style={{ marginBottom: "env(safe-area-inset-bottom)" }}>
      <p className="text-lg font-bold">{en ? "Before you start" : "शुरू करने से पहले"}</p>
      <ul className="mt-2 grid gap-2">
        {tiles.map((x) => (
          <li key={x.t} className="flex items-center gap-3 rounded-xl bg-white/[.07] px-3 py-2">
            {x.icon}
            <span className="font-medium">{x.t}</span>
          </li>
        ))}
      </ul>
      {more && (
        <p className="mt-2 text-sm text-white/80">
          {en
            ? "A smudged lens or dim light makes the picture soft, and the app may miss your movement. The app checks the picture and tells you if it looks too dark or blurry; it cannot tell exactly why."
            : "गंदा लेंस या कम रोशनी तस्वीर को धुंधला करती है, और ऐप आपकी हरकत छोड़ सकता है। ऐप तस्वीर जाँचता है और बताता है कि वह बहुत अंधेरी या धुंधली लगती है; ठीक कारण नहीं बता सकता।"}
        </p>
      )}
      <div className="mt-3 flex items-center justify-between gap-3">
        <button type="button" className="text-sm font-semibold text-white/80 underline underline-offset-2" onClick={() => setMore(!more)}>
          {more ? (en ? "Less" : "कम") : en ? "Why?" : "क्यों?"}
        </button>
        <button type="button" onClick={onReady} className="rounded-xl bg-white px-6 py-3 font-semibold text-brand-900" data-testid="prep-ready">
          {en ? "Ready" : "तैयार"}
        </button>
      </div>
    </div>
  );
}

/* ---------------- setup (FIX-01 / 03 / 04) ---------------- */
export interface SetupProps {
  lang: Lang;
  place: { mount: string; distance: string; orientation: string; facing: string; regions: string; alternatives: string[] };
  level: LevelStatus;
  levelSkipped: boolean;
  onSkipLevel: () => void;
  framingOk: boolean;
  framingHint?: string;
  qualityAdvice?: string | null;
  details: string[];
  again: boolean;
}

/** Compact setup sheet: icons and one line per check; "More" opens the detailed instructions. */
export function SetupSheet(p: SetupProps) {
  const [more, setMore] = useState(false);
  const en = p.lang === "en";
  const row = (icon: ReactNode, ok: boolean | null, text: string, sub?: string | null) => (
    <li className="flex items-center gap-3 py-1">
      <span className={ok === null ? "text-white/70" : ok ? "text-[#3ddc84]" : "text-[#ffb347]"}>{icon}</span>
      <span className="min-w-0">
        <span className="font-semibold">{text}</span>
        {sub && <span className="block text-sm text-[#ffd2a6]">{sub}</span>}
      </span>
      {ok && <span className="ml-auto text-[#3ddc84]" aria-hidden>✓</span>}
    </li>
  );
  const noSensor = p.level.state === "no-sensor" || p.levelSkipped;
  return (
    <div className="absolute inset-x-3 bottom-[4.75rem] z-30 mx-auto max-h-[calc(100%-6rem)] max-w-md overflow-y-auto rounded-3xl bg-brand-900/92 p-4 shadow-lg" role="status" data-testid="setup-sheet" style={{ marginBottom: "env(safe-area-inset-bottom)" }}>
      <p className="text-lg font-bold">{p.again ? (en ? "Counting is paused" : "गिनती रुकी है") : en ? "Set up the phone" : "फ़ोन सेट कीजिए"}</p>
      <ul className="mt-1">
        {!p.again && row(Icon.place(en ? "Placement" : "जगह"), null, p.place.mount, `${p.place.distance} · ${p.place.orientation}`)}
        {!noSensor && <li className="py-1"><SpiritLevel status={p.level} lang={p.lang} size={64} /></li>}
        {noSensor && !p.again && row(Icon.level(en ? "Level" : "लेवल"), null, en ? "Stand the phone upright by eye" : "फ़ोन को आँख से सीधा खड़ा कीजिए")}
        {row(Icon.body(en ? "Body" : "शरीर"), p.framingOk, `${p.place.facing} · ${p.place.regions}`, p.framingOk ? null : p.framingHint ?? null)}
        {p.qualityAdvice && row(Icon.lens(en ? "Picture" : "तस्वीर"), false, p.qualityAdvice)}
      </ul>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <button type="button" className="text-sm font-semibold text-white/80 underline underline-offset-2" onClick={() => setMore(!more)} aria-expanded={more}>
          {more ? (en ? "Less" : "कम") : en ? "More help" : "और मदद"}
        </button>
        {!noSensor && p.level.state !== "aligned" && (
          <button type="button" className="rounded-xl bg-white/15 px-3 py-2 text-sm font-semibold" onClick={p.onSkipLevel} data-testid="skip-level">
            {en ? "Can't level it? Continue" : "सीधा नहीं हो रहा? आगे बढ़ें"}
          </button>
        )}
      </div>
      {more && (
        <ul className="mt-2 space-y-1 text-sm text-white/85">
          {p.place.alternatives.map((a) => (
            <li key={a}>• {en ? "Also fine: " : "यह भी ठीक: "}{a}</li>
          ))}
          {p.details.map((d) => (
            <li key={d}>• {d}</li>
          ))}
          <li>• {en ? "Counting starts by itself when you're in place." : "सही जगह पर आते ही गिनती अपने-आप शुरू होगी।"}</li>
        </ul>
      )}
    </div>
  );
}
