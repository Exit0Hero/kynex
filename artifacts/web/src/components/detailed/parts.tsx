import { useState, type ReactNode } from "react";
import { RoundBack } from "../next/Flow.tsx";
import { NIco } from "../next/NIco.tsx";

/**
 * THE ROUND STYLE (D-194, approved 24 and 26 Dec 2026). One rule for every answer in the app: every answer is the same
 * full pill, and every mark is a circle at its right end. "Choose one" shows no empty circles and a tap moves on.
 * "Choose all that apply" shows an empty circle on each line, filled by an orange tick. "Something else" is the same
 * line with a round plus, and opens a line to write on. No squares, no dashed boxes.
 *
 * Everything here works only inside `.nx-round` (styles.css). The 12 sign-up questions still wear their earlier look.
 */

/** Back, short marks, and where the patient is. `fill` is each mark from 0 to 1. */
export function RoundBar({ fill, label, what, en, onBack }: { fill: number[]; label: string; what: string; en: boolean; onBack: () => void }) {
  return (
    <div className="flex min-h-[46px] items-center gap-2.5">
      <RoundBack label={en ? "Back" : "पीछे"} onClick={onBack} />
      <div className="nx-segs nx-s12-segs" role="progressbar" aria-valuemin={0} aria-valuemax={fill.length} aria-valuenow={fill.filter((f) => f === 1).length} aria-label={what}>
        {fill.map((f, i) => (
          <i key={i}>
            <b style={{ width: `${f * 100}%` }} />
          </i>
        ))}
      </div>
      <span className="nx-cvcnt">{label}</span>
    </div>
  );
}

export const Mark = ({ plus }: { plus?: boolean }) => (
  <i className={`rc ${plus ? "plus" : ""}`} aria-hidden>
    <NIco name={plus ? "plus" : "check"} />
  </i>
);

export function RoundList({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <div className="rl-list" role={label ? "group" : undefined} aria-label={label}>
      {children}
    </div>
  );
}

/** "Choose one": a tap is the answer. The chosen line shows its tick. */
export function OneRow({ text, on, busy, onPick }: { text: string; on: boolean; busy: boolean; onPick: () => void }) {
  return (
    <button type="button" className="nx-s12-opt" aria-pressed={on} disabled={busy} onClick={onPick}>
      <span>{text}</span>
      {on && <Mark />}
    </button>
  );
}

/** "Choose all that apply": an empty circle, or an orange tick. */
export function ManyRow({ text, on, busy, onToggle }: { text: string; on: boolean; busy: boolean; onToggle: () => void }) {
  return (
    <button type="button" className="nx-s12-opt" role="checkbox" aria-checked={on} disabled={busy} onClick={onToggle}>
      <span>{text}</span>
      <Mark />
    </button>
  );
}

/** "Something else": the same line with a round plus. Opened, it is a line to write on, or to say it with the round mic. */
export function ElseRow({ label, hint, value, busy, micLabel, onChange, onMic, onDone }: { label: string; hint: string; value: string | null; busy: boolean; micLabel: string; onChange: (v: string | null) => void; onMic?: () => void; onDone: () => void }) {
  const [opened, setOpened] = useState(false);
  if (value === null) {
    return (
      <button type="button" className="nx-s12-opt" disabled={busy} onClick={() => (setOpened(true), onChange(""))}>
        <span>{label}</span>
        <Mark plus />
      </button>
    );
  }
  return (
    <div className="nx-s12-opt own">
      <input
        autoFocus={opened}
        value={value}
        maxLength={100}
        placeholder={hint}
        aria-label={`${label}. ${hint}`}
        enterKeyHint="done"
        onChange={(e) => onChange(e.target.value)}
        onBlur={() => value.trim() === "" && onChange(null)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && value.trim()) onDone();
        }}
      />
      {value.trim() ? (
        <i className="rc on" aria-hidden>
          <NIco name="check" />
        </i>
      ) : onMic ? (
        // Before the field loses its place to the press, so an empty field does not close first.
        <button type="button" className="rc mic" aria-label={micLabel} onPointerDown={(e) => e.preventDefault()} onClick={onMic}>
          <NIco name="mic" />
        </button>
      ) : null}
    </div>
  );
}

/** 0 to 10 as round numbers, six to a row. One tap is the answer. */
export function Numbers({ value, busy, ends, label, onPick }: { value: unknown; busy: boolean; ends: [string, string]; label: string; onPick: (n: number) => void }) {
  return (
    <>
      <div className="rl-n" role="group" aria-label={label}>
        {Array.from({ length: 11 }, (_, n) => (
          <button key={n} type="button" aria-pressed={value === n} disabled={busy} onClick={() => onPick(n)}>
            {n}
          </button>
        ))}
      </div>
      <div className="rl-ends">
        <span>{ends[0]}</span>
        <span>{ends[1]}</span>
      </div>
    </>
  );
}
