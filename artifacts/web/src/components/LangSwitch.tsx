import { useLang } from "../lib/lang.ts";

/** English / हिंदी switch for exercise text and the voice. */
export function LangSwitch({ dark = false }: { dark?: boolean }) {
  const [lang, setLang] = useLang();
  const base = dark ? "bg-white/[.08] text-[#A9B7C3]" : "bg-cream text-ink-soft";
  const on = dark ? "bg-[#1E3A50] text-[#F7F5EF]" : "bg-white text-ink shadow-[0_1px_4px_rgba(0,0,0,.1)]";
  return (
    <div role="group" aria-label="Language" className={`inline-flex shrink-0 rounded-full p-1 text-sm ${base}`}>
      {(["en", "hi"] as const).map((l) => (
        <button
          key={l}
          type="button"
          aria-pressed={lang === l}
          onClick={() => setLang(l)}
          className={`rounded-full px-3 py-1.5 font-semibold ${lang === l ? on : ""}`}
        >
          {l === "en" ? "English" : "हिंदी"}
        </button>
      ))}
    </div>
  );
}
