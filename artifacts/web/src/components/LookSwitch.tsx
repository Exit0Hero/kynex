import { useSavedLook, type Look } from "../lib/look.ts";

const OPTIONS: { look: Look; en: string; hi: string }[] = [
  { look: "current", en: "Current", hi: "मौजूदा" },
  { look: "consultant", en: "New (consultant)", hi: "नया (कंसल्टेंट)" },
];

/** Phase 1 test accounts only: switch between the current look and the consultant's dark look. */
export function LookSwitch({ lang = "en" }: { lang?: "en" | "hi" }) {
  const [look, setLook] = useSavedLook();
  return (
    <div role="radiogroup" aria-label={lang === "en" ? "Which look?" : "कौन-सा रूप?"} className="flex rounded-2xl bg-cream p-1">
      {OPTIONS.map((o) => {
        const on = look === o.look;
        return (
          <button
            key={o.look}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => setLook(o.look)}
            className={`min-h-10 flex-1 rounded-xl px-2 text-[13.5px] font-semibold ${on ? "bg-white text-ink shadow-soft" : "text-ink-soft"}`}
          >
            {o[lang]}
          </button>
        );
      })}
    </div>
  );
}
