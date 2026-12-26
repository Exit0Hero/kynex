import type { ReactNode } from "react";
import type { Id12, Q12 } from "../../lib/signup12/api.ts";
import { opt, T, type Lang } from "../../lib/signup12/words.ts";
import { RoundBack } from "../next/Flow.tsx";
import { NIco, type NIcoName } from "../next/NIco.tsx";

/**
 * The pieces the screens of the 12 sign-up questions share (approved 23 Dec 2026, version 4 drawings): the bar with
 * twelve marks, the rows to tap or tick, and the button that changes from talking to tapping and back.
 */

/**
 * A page of the sign-up that never needs scrolling to reach its main button (project head, 23 Dec 2026: "This needs to
 * be within one screen... I don't want to scroll"). The top and the foot stay where they are; only the middle moves,
 * and only when its content cannot fit (question 2's nine lines on a small phone).
 */
/** `round`: the page wears the round style (components/detailed/parts.tsx). */
export function Page12({ top, children, foot, round }: { top: ReactNode; children: ReactNode; foot?: ReactNode; round?: boolean }) {
  return (
    <main className={`nx-s12-page ${round ? "nx-round" : ""}`}>
      <div className="nx-page nx-s12-in">
        <div className="nx-s12-top">{top}</div>
        <div className="nx-s12-mid">{children}</div>
        {foot && <div className="nx-s12-foot">{foot}</div>}
      </div>
    </main>
  );
}

/** Back, twelve short marks (one for each question: answered, or the one on the screen) and "n of 12". */
export function Bar12({ at, done, label, en, onBack }: { at: number | null; done: number[]; label: string; en: boolean; onBack: () => void }) {
  return (
    <div className="flex min-h-[46px] items-center gap-2.5">
      <RoundBack label={en ? "Back" : "पीछे"} onClick={onBack} />
      <div className="nx-segs nx-s12-segs" role="progressbar" aria-valuemin={0} aria-valuemax={12} aria-valuenow={done.length} aria-label={en ? "The 12 questions" : "12 सवाल"}>
        {Array.from({ length: 12 }, (_, i) => (
          <i key={i}>
            <b style={{ width: done.includes(i + 1) ? "100%" : at === i + 1 ? "50%" : "0%" }} />
          </i>
        ))}
      </div>
      <span className="nx-cvcnt">{label}</span>
    </div>
  );
}

/** One answer: tap it and the next question opens. */
export function OneTap({ options, value, lang, busy, big, onPick }: { options: string[]; value: unknown; lang: Lang; busy: boolean; big?: boolean; onPick: (o: string) => void }) {
  return (
    <div className={big ? "nx-s12-yn" : "nx-s12-col"}>
      {options.map((o) => (
        <button key={o} type="button" className="nx-s12-opt" aria-pressed={value === o} disabled={busy} onClick={() => onPick(o)}>
          {opt(o, lang)}
        </button>
      ))}
    </div>
  );
}

/** More than one answer: tick, then Next. The choice that means "none" stands apart and is never ticked with another. */
export function TickAll({ q, picked, lang, busy, showNone, onChange }: { q: Q12; picked: string[]; lang: Lang; busy: boolean; showNone: boolean; onChange: (next: string[]) => void }) {
  const toggle = (o: string) => {
    if (o === q.none) return onChange(picked.includes(o) ? [] : [o]);
    const rest = picked.filter((p) => p !== q.none);
    onChange(rest.includes(o) ? rest.filter((p) => p !== o) : [...rest, o]);
  };
  const row = (o: string) => (
    <button key={o} type="button" className="nx-s12-opt tick" role="checkbox" aria-checked={picked.includes(o)} disabled={busy} onClick={() => toggle(o)}>
      <i className="bx">{picked.includes(o) && <NIco name="check" />}</i>
      <span>{opt(o, lang)}</span>
    </button>
  );
  const groups = q.groups.length ? q.groups : [{ title: "", options: q.options.filter((o) => o !== q.none) }];
  return (
    <div className="nx-s12-col">
      {groups.map((g) => (
        // Six or more short choices sit two to a row on a small phone, so the question and Next fit without scrolling.
        <div key={g.title} className={`nx-s12-col ${g.options.length >= 6 && g.options.every((o) => opt(o, lang).length <= 16) ? "short" : ""}`}>
          {q.groups.length > 1 && <p className="nx-s12-grp">{g.title.split(", ").map((p) => opt(p, lang)).join(", ")}</p>}
          {g.options.map(row)}
        </div>
      ))}
      {showNone && q.none && (
        <button type="button" className="nx-s12-opt none" role="checkbox" aria-checked={picked.includes(q.none)} disabled={busy} onClick={() => toggle(q.none!)}>
          {opt(q.none, lang)}
        </button>
      )}
    </div>
  );
}

/** Changes from one way of answering to the other. The answers so far are kept. */
export function SwitchWay({ to, lang, onClick }: { to: "talk" | "tap"; lang: Lang; onClick: () => void }) {
  return (
    <button type="button" className="nx-s12-sw" onClick={onClick}>
      <NIco name={to === "talk" ? "wave" : "list"} />
      {(to === "talk" ? T.talkInstead : T.screenInstead)[lang]}
    </button>
  );
}

export function Row12({ icon, title, note }: { icon: NIcoName; title: string; note?: string }) {
  return (
    <div className="nx-row">
      <span className="nx-s12-chip">
        <NIco name={icon} />
      </span>
      <span className="rl">
        {title}
        {note && <small>{note}</small>}
      </span>
    </div>
  );
}

export function Message({ children }: { children: ReactNode }) {
  return children ? (
    <p role="alert" className="mt-3 rounded-2xl bg-bad-soft px-4 py-3 text-sm text-bad">
      {children}
    </p>
  ) : null;
}

/** The number of a question from its id ("s4" is 4). */
export const numberOf = (id: Id12) => Number(id.slice(1));
