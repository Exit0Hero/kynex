import { useSavedEngine, type EngineChoice } from "../lib/engine.ts";

const OPTIONS: { choice: EngineChoice; en: string; hi: string }[] = [
  { choice: "original", en: "Original", hi: "मूल" },
  { choice: "experimental", en: "Experimental", hi: "प्रायोगिक" },
];

/** Development, test accounts only: which motion engine counts reps and checks form on this device. */
export function EngineSwitch({ lang = "en" }: { lang?: "en" | "hi" }) {
  const [choice, setChoice] = useSavedEngine();
  return (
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
  );
}
