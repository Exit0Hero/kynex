import { useState } from "react";
import { useSavedEngine, type EngineChoice } from "../lib/engine.ts";

const OPTIONS: { choice: EngineChoice; en: string; hi: string }[] = [
  { choice: "original", en: "Original", hi: "मूल" },
  { choice: "experimental", en: "Experimental", hi: "प्रायोगिक" },
];

/** Development, test accounts only: which motion engine counts reps and checks form on this device. */
export function EngineSwitch({ lang = "en" }: { lang?: "en" | "hi" }) {
  const [choice, setChoice] = useSavedEngine();
  // Uses the existing test-only worker path; no changes to model, person count or scoring.
  const [worker,setWorker] = useState(() => { try { return localStorage.getItem("kynex-pose-worker") === "on"; } catch { return false; } });
  return (
    <>
    <div role="radiogroup" aria-label={lang === "en" ? "Motion engine" : "मोशन इंजन"} className="flex rounded-2xl bg-cream p-1">
      {OPTIONS.map((o) => {
        const on = choice === o.choice;
        return (
          <button
            key={o.choice}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => setChoice(o.choice)}
            className={`min-h-10 flex-1 rounded-xl px-2 text-[13.5px] font-semibold ${on ? "bg-white text-ink shadow-soft" : "text-ink-soft"}`}
          >
            {o[lang]}
          </button>
        );
      })}
    </div>
    {choice === "experimental" && <label className="flex items-start gap-2 text-xs text-ink-soft">
      <input type="checkbox" checked={worker} onChange={e => {
        const on = e.target.checked;
        try { if (on) localStorage.setItem("kynex-pose-worker", "on"); else localStorage.removeItem("kynex-pose-worker"); setWorker(on); } catch { /* Storage unavailable: keep current setting. */ }
      }} />
      <span>{lang === "en" ? "Laptop latency test: run pose inference off the UI thread (experimental, next exercise; automatically falls back if unsupported)." : "लैपटॉप लेटेंसी टेस्ट: कैमरा विश्लेषण अलग थ्रेड में (अगले व्यायाम से)।"}</span>
    </label>}
    </>
  );
}
