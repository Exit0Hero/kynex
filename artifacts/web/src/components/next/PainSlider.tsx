import { useEffect, useRef } from "react";
import { isZeroKey, liftValue } from "../../lib/pain-slider.ts";

/**
 * THE ONE PAIN CONTROL (project head, 26 Dec 2026: "I don't want these number buttons... I want the toggle to go from
 * high to low"). A slider from 0, "No pain", to 10, "Worst imaginable", with the number large as it moves. It is the
 * same everywhere pain is asked: the detailed assessment, before and after a session, the note to the physio, the
 * question on Home and the talk page.
 *
 * NOTHING IS CHOSEN until the patient moves it, taps it or says a number: it shows a dash and stands pale, and a page
 * scrolled by a finger that happens to start on it leaves it alone. No words for how serious a number is.
 *
 * A number said aloud moves it too: Kynex sets it through lib/assistant/screen.ts, or the page passes the new value.
 */
export function PainSlider({ value, onChange, lang, label, disabled }: { value: number | null; onChange: (v: number) => void; lang: "en" | "hi"; label: string; disabled?: boolean }) {
  const en = lang === "en";
  /** Chosen already? Kept beside `value`, so a press and its release in the same moment do not undo each other. */
  const chosen = useRef(value !== null);
  useEffect(() => {
    chosen.current = value !== null;
  }, [value]);
  const pick = (n: number) => {
    chosen.current = true;
    if (n !== value) onChange(n);
  };
  return (
    <div className={`nx-pain ${value === null ? "unset" : ""}`}>
      <p className="nx-num" aria-live="polite">
        <span>{value ?? "–"}</span>
        <small>{value === null ? (en ? "Slide to choose" : "चुनने के लिए slide कीजिए") : en ? "of 10" : "/ 10"}</small>
      </p>
      <input
        className="nx-heat"
        type="range"
        min={0}
        max={10}
        step={1}
        disabled={disabled}
        value={value ?? 0}
        aria-label={label}
        aria-valuetext={value === null ? (en ? "Not chosen yet" : "अभी नहीं चुना") : en ? `${value} of 10` : `10 में से ${value}`}
        onChange={(e) => pick(Number(e.target.value))}
        onPointerUp={(e) => {
          const el = e.currentTarget;
          const now = Number(el.value);
          // A press made by Kynex has no place on the screen: the number it set is the answer.
          if (!e.isTrusted) return chosen.current ? undefined : pick(now);
          const box = el.getBoundingClientRect();
          const n = liftValue(e.clientX, box.left, box.width, now);
          if (n !== now || !chosen.current) pick(n);
        }}
        onKeyDown={(e) => {
          if (!chosen.current && isZeroKey(e.key)) pick(0);
        }}
      />
      <div className="nx-ends" aria-hidden>
        <span>
          <b>0</b>
          {en ? "No pain" : "दर्द नहीं"}
        </span>
        <span>
          <b>10</b>
          {en ? "Worst imaginable" : "सबसे ज़्यादा दर्द"}
        </span>
      </div>
    </div>
  );
}
