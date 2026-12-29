import { type Measure, UNKNOWN } from "../../lib/body-measures.ts";
import { Ruler, type RulerKind } from "./Ruler.tsx";

/**
 * One height or weight ruler that starts unanswered. The ruler sits at a neutral starting point, faded, and says "Not set yet"
 * until the patient moves it; "I don't know" answers it as unknown. Neither the starting point nor anything else is saved
 * unless the patient does one of the two.
 */
export function MeasureRuler({ kind, caption, min, max, start, value, onChange, label, en }: { kind: RulerKind; caption: string; min: number; max: number; start: number; value: Measure; onChange: (v: Measure) => void; label: string; en: boolean }) {
  if (value === UNKNOWN) {
    return (
      <div className="nx-g flex items-center justify-between gap-3 px-4 py-3" data-testid={`measure-${kind}-unknown`}>
        <span className="text-body">{caption}: {en ? "Not known" : "पता नहीं"}</span>
        <button type="button" className="nx-sb !mt-0" onClick={() => onChange(null)}>
          {en ? "Enter it" : "भरिए"}
        </button>
      </div>
    );
  }
  return (
    <div data-testid={`measure-${kind}`} data-set={value === null ? "no" : "yes"}>
      <div className={value === null ? "opacity-60" : undefined}>
        <Ruler kind={kind} caption={caption} min={min} max={max} value={value ?? start} onChange={(v) => onChange(v)} label={label} />
      </div>
      <div className="mt-1 flex items-center justify-between gap-3 px-1">
        <span className="text-note text-ink-soft">{value === null ? (en ? "Not set yet: move the ruler to your own" : "अभी भरा नहीं: रूलर को अपने हिसाब से खिसकाइए") : ""}</span>
        <button type="button" className="text-note font-semibold underline" onClick={() => onChange(UNKNOWN)}>
          {en ? "I don't know" : "पता नहीं"}
        </button>
      </div>
    </div>
  );
}
