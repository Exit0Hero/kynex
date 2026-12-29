import { getGetQuestionnaireQueryKey, type Question } from "@kynex/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { PROFILE_KEY, saveExtra, understand, type SignupProfile, type Understood } from "../../lib/signup/api.ts";
import { askFor, EXTRAS, has, hintOf, phrase, blanksIn, extraText, type Lang, type Part } from "../../lib/signup/moments.ts";
import { optionText } from "../../lib/questions-hi.ts";
import { useAssistant } from "../next/Assistant.tsx";
import { BodyMark } from "../next/BodyFigure.tsx";
import { RoundBack } from "../next/Flow.tsx";
import { NIco } from "../next/NIco.tsx";
import { type RulerKind } from "../next/Ruler.tsx";
import { type Measure, savedMeasure, UNKNOWN } from "../../lib/body-measures.ts";
import { MeasureRuler } from "../next/MeasureRuler.tsx";
import { QuestionInput } from "../questionnaire/QuestionInput.tsx";
import { VoiceMark } from "../VoiceMark.tsx";

/**
 * The pieces the sign-up conversation screens share (approved 23 Dec 2026, version 2 drawings): the page frame, the
 * six-part bar, Kynex's line, the sentence with its blanks, the picker a blank opens, the typed-words box and the
 * voice line. The round Kynex button sits at the bottom right, as in the approved drawings.
 */

/** Answer types where one tap is the whole answer. */
export const ONE_TAP = ["Single choice", "Time of day", "Single choice (5-point)", "Yes / No toggle", "Single choice (cards)"];
const SCALES: Record<string, RulerKind> = { "Number: age": "age", "Number: height": "height", "Number: weight": "weight" };
const START: Record<RulerKind, { at: number; min: number; max: number }> = {
  // Fork: Kynex is for adults (the server refuses an age under 18, routes/me.ts MIN_AGE), so the age scale starts at 18.
  age: { at: 40, min: 18, max: 100 },
  height: { at: 162, min: 120, max: 220 },
  weight: { at: 65, min: 30, max: 200 },
};

/** Sign-up wears the calmer background of the approved drawings: mostly white, a little pale blue and warm orange. */
export function useCalm() {
  useEffect(() => {
    document.documentElement.classList.add("nx-calm");
    return () => document.documentElement.classList.remove("nx-calm");
  }, []);
}

/** A conversation screen: narrow on a phone and tablet, two columns on a computer. */
export function CvPage({ children }: { children: ReactNode }) {
  return (
    <main className="min-h-dvh">
      <div className="nx-page nx-cvp mx-auto flex min-h-dvh flex-col px-4 py-5 lg:py-8">{children}</div>
    </main>
  );
}

/** Back, the six parts (each bar fills as that part becomes known), and where the patient is. */
export function CvBar({ parts, index, en, onBack }: { parts: Part[]; index: number; en: boolean; onBack: () => void }) {
  return (
    <div className="flex min-h-[46px] items-center gap-2">
      <RoundBack label={en ? "Back" : "पीछे"} onClick={onBack} />
      <div className="nx-segs" role="progressbar" aria-valuemin={0} aria-valuemax={parts.length} aria-valuenow={index + 1} aria-label={en ? "Parts of the conversation" : "बातचीत के हिस्से"}>
        {parts.map((p) => (
          <i key={p.moment.id}>
            <b style={{ width: `${p.questions.length ? (p.answered / p.questions.length) * 100 : 0}%` }} />
          </i>
        ))}
      </div>
      <span className="nx-cvcnt">
        {index + 1} {en ? "of" : "/"} {parts.length}
      </span>
    </div>
  );
}

/** A screen's top bar with a title in place of the six parts (the profile, "How it is used"). */
export function CvTitleBar({ title, en, onBack }: { title: string; en: boolean; onBack: () => void }) {
  return (
    <div className="flex min-h-[46px] items-center gap-2">
      <RoundBack label={en ? "Back" : "पीछे"} onClick={onBack} />
      <p className="flex-1 text-center text-note font-bold uppercase tracking-[0.07em] text-ink-soft">{title}</p>
      <span className="w-[46px]" />
    </div>
  );
}

/** What Kynex is saying, with its mark beside it. `quiet`: a page before any voice, so only the words (28 Dec 2026). */
export function KynexLine({ topic, text, sub, quiet }: { topic: string; text: string; sub?: string; quiet?: boolean }) {
  const ai = useAssistant();
  const mood = ai.state === "speaking" ? "speaking" : ai.state === "listening" ? (ai.heard ? "hearing" : "listening") : ai.state === "waiting" || ai.state === "connecting" ? "thinking" : "idle";
  return (
    <>
      <p className="nx-topic">{topic}</p>
      {/* A tap on Kynex's line while it is speaking: "let me answer now". */}
      <div className="flex items-start gap-2" onClick={() => ai.state === "speaking" && ai.hush()}>
        {!quiet && <VoiceMark mood={ai.available ? mood : "idle"} className="mt-1 size-[30px] shrink-0" />}
        <h1 className={`nx-q ${text.length > 64 ? "qs" : ""}`} aria-live="polite">
          {text}
        </h1>
      </div>
      {sub && <p className={`nx-sub mt-2 ${quiet ? "" : "ml-10"}`}>{sub}</p>}
    </>
  );
}

/** How a blank looks: f filled, h being asked (glowing), hh filled and being asked about, o open by touch, e empty. */
export type BlankLook = "f" | "h" | "hh" | "o" | "e";

/** The sentence a part fills in. Every blank is a real button: tap it to pick, or to change what is there. */
export function Sentence({
  part,
  questions,
  answers,
  profile,
  lang,
  current,
  open,
  asking,
  onTap,
}: {
  part: Part;
  questions: Question[];
  answers: Record<string, unknown>;
  profile: SignupProfile;
  lang: Lang;
  /** The blank Kynex is asking about now. */
  current: string | null;
  /** The blank whose picker is open. */
  open: string | null;
  /** Kynex is asking aloud or in words (the current blank glows). */
  asking: boolean;
  onTap: (key: string) => void;
}) {
  const en = lang === "en";
  const areas = Array.isArray(answers["2.1"]) ? (answers["2.1"] as string[]) : [];
  const extras = profile.extras.filter((x) => EXTRAS[x.key]?.moment === part.moment.id && x.key !== "x.side" && x.key !== "x.test");
  const reach = part.lines.reduce((last, line, n) => (blanksIn(line).some((id) => has(answers[id]) || id === current || id === open) ? n : last), 0);
  return (
    <div className="nx-g nx-sentc">
      <BodyMark picked={areas} label={en ? "Where it hurts" : "कहाँ दर्द है"} />
      <div className="nx-sent">
        {part.lines.map((line, n) => {
          const ids = blanksIn(line);
          const lit = ids.some((id) => has(answers[id]) || id === current || id === open);
          // The sentence grows as it is filled: one line beyond what is known or being asked shows faintly.
          if (!lit && n > reach + 1) return null;
          return (
            <p key={line} className={lit ? "" : "dim"}>
              {line.split(/(\{[\w.]+\})/).map((piece, i, all) => {
                const id = /^\{([\w.]+)\}$/.exec(piece)?.[1];
                // A full stop or comma stays with the blank before it, never alone on the next line.
                if (!id) return <span key={i}>{i > 0 ? piece.replace(/^[.,।]/, "") : piece}</span>;
                const stop = /^[.,।]/.exec(all[i + 1] ?? "")?.[0] ?? "";
                const q = questions.find((x) => x.questionId === id);
                if (!q) return null;
                const filled = has(answers[id]);
                // "Which leg?" is asked about the blank that says where the pain goes.
                const isCurrent = id === current || (current === "x.side" && id === "2.7");
                const look: BlankLook = id === open || (open === "x.side" && id === "2.7") ? (filled ? "hh" : "o") : filled ? (isCurrent && asking ? "hh" : "f") : isCurrent && asking ? "h" : "e";
                const text = filled ? phrase(q, answers[id], lang, profile) : look === "e" ? "" : hintOf(q, lang);
                const name = filled ? `${text}. ${en ? "Tap to change" : "बदलने के लिए टैप करें"}` : `${en ? "Blank" : "खाली जगह"}: ${hintOf(q, lang)}`;
                return (
                  <span key={i} className="nx-blw">
                    <button type="button" className={`nx-bl ${look}`} aria-label={name} onClick={() => onTap(current === "x.side" && id === "2.7" && filled && id !== open ? "x.side" : id)}>
                      {text}
                    </button>
                    {stop}
                  </span>
                );
              })}
            </p>
          );
        })}
        {extras.map((x) => (
          <p key={x.key}>
            {EXTRAS[x.key]!.label[lang]}
            {x.key === "x.exercise" ? " " : ": "}
            <button type="button" className={`nx-bl ${open === x.key ? "hh" : "f"}`} aria-label={`${extraText(x, lang)}. ${en ? "Tap to change" : "बदलने के लिए टैप करें"}`} onClick={() => onTap(x.key)}>
              {extraText(x, lang)}
            </button>
            {en ? "." : "।"}
          </p>
        ))}
      </div>
    </div>
  );
}

/** A box to type an answer in the patient's own words. */
export function TypeBox({ label, busy, onSend }: { label: string; busy: boolean; onSend: (text: string) => void }) {
  const [text, setText] = useState("");
  return (
    <form
      className="nx-typ"
      onSubmit={(e) => {
        e.preventDefault();
        const t = text.trim();
        if (!t || busy) return;
        setText("");
        onSend(t);
      }}
    >
      <NIco name="pen" size={20} />
      <input value={text} maxLength={600} onChange={(e) => setText(e.target.value)} placeholder={label} aria-label={label} enterKeyHint="send" />
      <button type="submit" disabled={busy || !text.trim()} aria-label={/[a-z]/i.test(label) ? "Send what I typed" : "लिखा हुआ भेजें"}>
        <NIco name="send" size={20} />
      </button>
    </form>
  );
}

/**
 * What opens when a blank is touched: the question's own choices (the same controls as before), and a box to type it
 * in the patient's own words. `side`: which leg or arm, which no question asks.
 */
export function Picker({
  k,
  question,
  answers,
  profile,
  lang,
  age,
  busy,
  ask = false,
  typed = false,
  titled = true,
  onSave,
  onExtra,
  onType,
  onDone,
}: {
  k: string;
  question: Question | undefined;
  answers: Record<string, unknown>;
  profile: SignupProfile;
  lang: Lang;
  age?: number;
  busy: boolean;
  /** Kynex is asking this one now: the question is written large. */
  ask?: boolean;
  /** Show its own box for typing (where the screen has no other one). */
  typed?: boolean;
  /** False where Kynex's line above already asks the question. */
  titled?: boolean;
  onSave: (q: Question, value: unknown) => Promise<unknown> | void;
  onExtra: (key: string, text: string) => void;
  onType: (text: string, focus: string) => void;
  onDone: () => void;
}) {
  const en = lang === "en";
  const title = askFor(k, question ? [question] : [], answers, lang);
  const head = (text: string) =>
    !titled ? null : (
    <p className="pt">
      {ask && <VoiceMark className="size-[26px] shrink-0" />}
      {text}
    </p>
    );
  const done = (
    <button type="button" className="nx-sb mt-3" onClick={onDone}>
      {en ? "Done" : "हो गया"}
    </button>
  );

  if (k.startsWith("x.")) {
    const spec = EXTRAS[k];
    const now = profile.extras.find((x) => x.key === k);
    if (!spec) return null;
    if (spec.values) {
      const values = Object.entries(spec.values);
      return (
        <div className={`nx-g nx-pick ${ask ? "ask" : ""}`}>
          {head(k === "x.side" ? title : spec.topic[lang])}
          <div className={values.length === 3 ? "nx-three" : "nx-opts"}>
            {values.map(([code, words]) => (
              <button key={code} type="button" className={values.length === 3 ? "nx-cb" : "nx-optb"} aria-pressed={now?.text === code} disabled={busy} onClick={() => onExtra(k, code)}>
                {k === "x.side" ? words[lang].charAt(0).toUpperCase() + words[lang].slice(1) : `${spec.label[lang]} ${words[lang]}`}
              </button>
            ))}
          </div>
          {now && k !== "x.side" && (
            <button type="button" className="nx-txtb" onClick={() => onExtra(k, "")}>
              {en ? "Remove this" : "इसे हटाएँ"}
            </button>
          )}
        </div>
      );
    }
    return (
      <div className="nx-g nx-pick">
        {head(spec.topic[lang])}
        <TypeBox label={en ? "Type it in your own words" : "अपने शब्दों में लिखिए"} busy={busy} onSend={(t) => onExtra(k, t)} />
        {now && (
          <button type="button" className="nx-txtb" onClick={() => onExtra(k, "")}>
            {en ? "Remove this" : "इसे हटाएँ"}
          </button>
        )}
      </div>
    );
  }

  if (!question) return null;
  const scale = SCALES[question.answerType];
  const oneTap = ONE_TAP.includes(question.answerType);
  return (
    <div className={`nx-g nx-pick ${ask ? "ask" : ""}`}>
      {head(title)}
      {scale ? (
        <Scale key={k} kind={scale} question={question} saved={answers[k]} age={age} en={en} busy={busy} onSave={(n) => void onSave(question, n)} />
      ) : (
        <>
          <QuestionInput key={k} question={question} value={answers[k]} lang={lang} age={age} onSave={(v) => void onSave(question, v)} />
          {!oneTap && has(answers[k]) && done}
        </>
      )}
      {typed && !scale && <TypeBox label={en ? "Or type it in your own words" : "या अपने शब्दों में लिखिए"} busy={busy} onSend={(t) => onType(t, k)} />}
    </div>
  );
}

function Scale({ kind, question, saved, age, en, busy, onSave }: { kind: RulerKind; question: Question; saved: unknown; age?: number; en: boolean; busy: boolean; onSave: (n: number | typeof UNKNOWN) => void }) {
  // Owner, 29 Dec 2026: the ruler's starting point is never saved. "Done" works once the patient has moved it; "I don't know"
  // saves "unknown". Age is not offered a default either (it normally comes from the date of birth and is not asked).
  void age;
  const [value, setValue] = useState<Measure>(() => savedMeasure(saved));
  const words: Record<RulerKind, string> = en ? { age: "Age", height: "Height", weight: "Weight" } : { age: "उम्र", height: "कद", weight: "वज़न" };
  return (
    <>
      <MeasureRuler kind={kind} caption={words[kind]} min={kind === "age" ? Math.max(question.minValue ?? 18, 18) : (question.minValue ?? START[kind].min)} max={question.maxValue ?? START[kind].max} start={START[kind].at} value={value} onChange={setValue} label={question.prompt} en={en} />
      <button type="button" className="nx-sb mt-3" disabled={busy || value === null} onClick={() => value !== null && onSave(value)}>
        {en ? "Done" : "हो गया"}
      </button>
    </>
  );
}

/**
 * The line under the sentence that says the patient can also speak. The round Kynex button (bottom right, as in the
 * approved drawings) turns the microphone on and off, and shows what it hears and anything that goes wrong.
 */
export function VoiceLine({ lang, hint }: { lang: Lang; hint: string }) {
  const ai = useAssistant();
  const en = lang === "en";
  if (!ai.available) return null;
  const on = ai.state === "listening" || ai.state === "waiting" || ai.state === "speaking" || ai.state === "connecting";
  return (
    <p className="nx-or">
      <NIco name="wave" />
      {on ? hint : en ? "Or tap the button below and say it." : "या नीचे का बटन दबाकर बोलिए।"}
    </p>
  );
}

/**
 * Sends the patient's own words (spoken or typed) to be understood, and puts the result on every screen at once.
 * Returns null, with `error` set, if the server could not be reached.
 */
export function useHear(lang: Lang) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const put = useCallback(
    (profile: SignupProfile) => {
      qc.setQueryData(PROFILE_KEY, profile);
    },
    [qc],
  );
  const hear = useCallback(
    async (text: string, focus?: Question): Promise<Understood | null> => {
      setBusy(true);
      setError(undefined);
      try {
        // In Hindi the choices on the screen go with the words, so "कभी-कभी" is understood as that choice.
        const labels = focus && lang !== "en" ? Object.fromEntries(focus.options.map((o) => [o, optionText(focus, o, lang)])) : undefined;
        const res = await understand(text, lang, focus?.questionId, labels);
        qc.setQueryData(getGetQuestionnaireQueryKey(), { status: 200, data: res.state, headers: new Headers() });
        put(res.profile);
        return res;
      } catch (e) {
        setError(lang === "en" ? (e as Error).message : "Kynex से अभी कनेक्ट नहीं हो पा रहा। फिर कोशिश कीजिए।");
        return null;
      } finally {
        setBusy(false);
      }
    },
    [lang, put, qc],
  );
  /** Keeps (or, with empty text, removes) something no question asks, such as which leg. */
  const extra = useCallback(
    async (key: string, text: string): Promise<SignupProfile | null> => {
      setBusy(true);
      setError(undefined);
      try {
        const profile = await saveExtra(key, text);
        put(profile);
        return profile;
      } catch (e) {
        setError(lang === "en" ? (e as Error).message : "Kynex से अभी कनेक्ट नहीं हो पा रहा। फिर कोशिश कीजिए।");
        return null;
      } finally {
        setBusy(false);
      }
    },
    [lang, put],
  );
  return { hear, extra, put, busy, error };
}
