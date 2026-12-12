type Lang = "en" | "hi";

/** The word for a pain score (no faces): no pain, mild, moderate, strong, extreme. */
export function painWord(v: number, lang: Lang): string {
  const en = lang === "en";
  if (v === 0) return en ? "No pain" : "दर्द नहीं";
  if (v <= 3) return en ? "Mild" : "हल्का";
  if (v <= 6) return en ? "Moderate" : "मध्यम";
  if (v <= 8) return en ? "Strong" : "तेज़";
  return en ? "Extreme" : "बहुत तेज़";
}

/**
 * The pain slider of the next look (version 3.2): a number, a word, a green-to-red slide and three words
 * under it. Nothing is chosen until the patient moves it, so a score is never recorded by accident.
 */
export function PainSlider({ value, onChange, lang, label }: { value: number | null; onChange: (v: number) => void; lang: Lang; label: string }) {
  const en = lang === "en";
  return (
    <div>
      <p className="nx-num" aria-live="polite">
        <span>{value ?? "–"}</span>
        <small>{value === null ? (en ? "Slide to choose" : "चुनने के लिए सरकाएँ") : `${en ? "of 10" : "/ 10"} · ${painWord(value, lang)}`}</small>
      </p>
      <div className="mt-3">
        <input
          className="nx-heat"
          type="range"
          min={0}
          max={10}
          step={1}
          value={value ?? 0}
          aria-label={label}
          aria-valuetext={value === null ? (en ? "Not chosen" : "नहीं चुना") : `${value} ${en ? "of 10" : "/ 10"}, ${painWord(value, lang)}`}
          onChange={(e) => onChange(Number(e.target.value))}
          onPointerDown={() => value === null && onChange(0)}
          onKeyDown={() => value === null && onChange(0)}
        />
        <div className="nx-ends3">
          <span>{en ? "No pain" : "दर्द नहीं"}</span>
          <span>{en ? "Moderate" : "मध्यम"}</span>
          <span>{en ? "Extreme" : "बहुत तेज़"}</span>
        </div>
      </div>
    </div>
  );
}
