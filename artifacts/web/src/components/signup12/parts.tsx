import { Fragment, type ReactNode } from "react";
import type { Id12 } from "../../lib/signup12/api.ts";
import { opt, T, type Lang } from "../../lib/signup12/words.ts";
import { ElseRow, ManyRow, OneRow, RoundList } from "../detailed/parts.tsx";
import { RoundBack } from "../next/Flow.tsx";
import { NIco, type NIcoName } from "../next/NIco.tsx";

/**
 * The pieces the screens of the 12 sign-up questions share (approved 23 Dec 2026, version 4 drawings): the bar with
 * one mark for each question, the rows to tap or tick, and the button that changes from talking to tapping and back.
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

/** "3 of 10" */
export const countOf = (n: number, total: number, en: boolean) => (en ? `${n} of ${total}` : `${n} / ${total}`);

/** Back, one short mark for each question (answered, or the one on the screen) and "n of 10". `total`: how many are asked. `fill`: how far into the one on the screen. */
export function Bar12({ at, total, done, fill = 0.5, label, en, onBack }: { at: number | null; total: number; done: number[]; fill?: number; label: string; en: boolean; onBack: () => void }) {
  return (
    <div className="flex min-h-[46px] items-center gap-2">
      <RoundBack label={en ? "Back" : "पीछे"} onClick={onBack} />
      <div className="nx-segs nx-s12-segs" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done.length} aria-label={en ? `The ${total} questions` : `${total} सवाल`}>
        {Array.from({ length: total }, (_, i) => (
          <i key={i}>
            <b style={{ width: done.includes(i + 1) ? "100%" : at === i + 1 ? `${fill * 100}%` : "0%" }} />
          </i>
        ))}
      </div>
      <span className="nx-cvcnt">{label}</span>
    </div>
  );
}

/** "Choose one": tap it and the next question opens. */
export function ChooseOne({ options, value, label, lang, busy, onPick }: { options: string[]; value: unknown; label: string; lang: Lang; busy: boolean; onPick: (o: string) => void }) {
  return (
    <RoundList label={label}>
      {options.map((o) => (
        <OneRow key={o} text={opt(o, lang)} on={value === o} busy={busy} onPick={() => onPick(o)} />
      ))}
    </RoundList>
  );
}

/**
 * "Choose all that apply", then Next. The choice that means "none" stands apart and is never chosen with another.
 * `own`: the patient's own words under "Something else"; null while that row is closed. `end` goes straight after the
 * last line, before "none" (the safety questions put their marker there).
 * `two`: every line two to a row, "something else" and "none" included (a long list while talking).
 */
export function ChooseAll({ groups, none, other, picked, own = null, label, lang, busy, end, two, onMic, onDone, onChange }: { two?: boolean; groups: { title: string; options: string[] }[]; none: string | null; other?: boolean; picked: string[]; own?: string | null; label: string; lang: Lang; busy: boolean; end?: ReactNode; onMic?: () => void; onDone?: () => void; onChange: (picked: string[], own: string | null) => void }) {
  const rest = picked.filter((p) => p !== none);
  const toggle = (o: string) => (o === none ? onChange(picked.includes(o) ? [] : [o], null) : onChange(rest.includes(o) ? rest.filter((p) => p !== o) : [...rest, o], own));
  const row = (o: string) => <ManyRow key={o} text={opt(o, lang)} on={picked.includes(o)} busy={busy} onToggle={() => toggle(o)} />;
  const something = other && <ElseRow label={T.else[lang]} hint={T.yourWords[lang]} value={own} busy={busy} micLabel={lang === "en" ? "Say it instead" : "बोलकर बताइए"} onMic={onMic} onDone={() => onDone?.()} onChange={(v) => onChange(v === null ? picked : rest, v)} />;
  if (two)
    return (
      <div className="rl-list two" role="group" aria-label={label}>
        {groups.map((g) => (
          <Fragment key={g.title}>
            {groups.length > 1 && <p className="nx-s12-grp">{g.title.split(", ").map((p) => opt(p, lang)).join(", ")}</p>}
            {g.options.map(row)}
          </Fragment>
        ))}
        {something}
        {none && row(none)}
      </div>
    );
  return (
    <RoundList label={label}>
      {groups.map((g) => (
        // Six or more short choices sit two to a row on a small phone, so the question and Next fit without scrolling.
        <div key={g.title} className={`rl-list ${g.options.length >= 6 && g.options.every((o) => opt(o, lang).length <= 16) ? "short" : ""}`}>
          {groups.length > 1 && <p className="nx-s12-grp">{g.title.split(", ").map((p) => opt(p, lang)).join(", ")}</p>}
          {g.options.map(row)}
        </div>
      ))}
      {something}
      {end}
      {none && (
        <>
          <i className="gap" aria-hidden />
          {row(none)}
        </>
      )}
    </RoundList>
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
/** Its number in the list of twelve: only for what comes before what. What the patient sees is `n` (Q12). */
export const numberOf = (id: Id12) => Number(id.slice(1));
