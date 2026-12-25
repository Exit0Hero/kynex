import { useState } from "react";

/**
 * Test accounts only. Since 19 Dec 2026 there is one camera engine for everyone (engine.ts), so the former
 * Original/Experimental choice is gone; what remains is the laptop latency test switch (off-UI-thread pose inference).
 */
export function EngineSwitch({ lang = "en" }: { lang?: "en" | "hi" }) {
  // Uses the existing test-only worker path; no changes to model, person count or scoring.
  const [worker,setWorker] = useState(() => { try { return localStorage.getItem("kynex-pose-worker") === "on"; } catch { return false; } });
  return (
    <label className="flex items-start gap-2 text-xs text-ink-soft">
      <input type="checkbox" checked={worker} onChange={e => {
        const on = e.target.checked;
        try { if (on) localStorage.setItem("kynex-pose-worker", "on"); else localStorage.removeItem("kynex-pose-worker"); setWorker(on); } catch { /* Storage unavailable: keep current setting. */ }
      }} />
      <span>{lang === "en" ? "Laptop latency test: run pose inference off the UI thread (experimental, next exercise; automatically falls back if unsupported)." : "लैपटॉप लेटेंसी टेस्ट: कैमरा विश्लेषण अलग थ्रेड में (अगले व्यायाम से)।"}</span>
    </label>
  );
}
