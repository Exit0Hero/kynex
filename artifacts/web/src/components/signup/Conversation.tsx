import type { Question, QuestionnaireState } from "@kynex/api-client-react";
import { useEffect, useRef, useState } from "react";
import { Link } from "wouter";
import type { SignupProfile, Understood } from "../../lib/signup/api.ts";
import { askFor, EXTRAS, extraText, finished, labelOf, momentOf, nextIn, partsFor, phrase, topicOfKey, type Lang, type MomentId, type Part } from "../../lib/signup/moments.ts";
import { signupVoice } from "../../lib/signup/voice.ts";
import { useAssistant } from "../next/Assistant.tsx";
import { tellVoice } from "../../lib/signup/voice.ts";
import { KynexAI } from "../next/KynexAI.tsx";
import { NIco } from "../next/NIco.tsx";
import { CvBar, CvPage, KynexLine, ONE_TAP, Picker, Sentence, TypeBox, useHear, VoiceLine } from "./parts.tsx";
import { wakeOn } from "../../lib/prefs.ts";

/** How long "You said" and what was understood stay up before Kynex's next question takes their place. */
const HEARD_MS = 3400;

/** One turn of the conversation: what the patient said, and what Kynex took from it. */
interface Turn {
  n: number;
  said: string;
  typed: boolean;
  keys: string[];
  ack: string;
  /** What Kynex had asked when these words were given. */
  before: string;
  /** "heard": showing what was understood. "asked": Kynex has moved to its next question. */
  phase: "heard" | "asked";
}

/**
 * One part of the sign-up conversation (approved 23 Dec 2026, version 2 drawings). Kynex asks one open question.
 * Whatever the patient says or types in one go is understood, put where it belongs (in this part and the others),
 * and never asked again. The sentence fills in as they go, and every blank is a button, so touch works on the same
 * screen as voice.
 */
export function Conversation({
  lang,
  state,
  profile,
  parts,
  index,
  age,
  saving,
  message,
  first = false,
  onBack,
  onNext,
  onProfile,
  save,
}: {
  lang: Lang;
  state: QuestionnaireState;
  profile: SignupProfile;
  parts: Part[];
  index: number;
  age?: number;
  saving: boolean;
  message?: string;
  /** The first screen of the conversation: it also says how to call Kynex by name. */
  first?: boolean;
  onBack: () => void;
  onNext: () => void;
  onProfile: () => void;
  /** Saves one answer picked by touch. */
  save: (question: Question, value: unknown) => Promise<boolean>;
}) {
  const en = lang === "en";
  const ai = useAssistant();
  const part = parts[index]!;
  const questions = state.questions;
  const answers = state.answers as Record<string, unknown>;
  const { hear, extra, busy, error } = useHear(lang);
  const [open, setOpen] = useState<string | null>(null);
  const [turn, setTurn] = useState<Turn | null>(null);
  const count = useRef(0);
  const moveOn = useRef<ReturnType<typeof setTimeout>>(undefined);

  const current = nextIn(part, answers, profile);
  const complete = finished(part, answers) && current !== "x.side";
  const voiceOn = ai.available && (ai.state === "listening" || ai.state === "waiting" || ai.state === "speaking" || ai.state === "connecting");
  // A part opens on its open question: nothing is picked for the patient until they say, type or tap something.
  const fresh = part.answered === 0 && !turn;
  // After that the blank being asked opens by itself, so a touch user always has the choices in front of them.
  // While Kynex is listening it stays closed (the patient is talking), except "Which leg?", which is three buttons.
  const pickerKey = open ?? (fresh || turn?.phase === "heard" || (voiceOn && current !== "x.side") ? null : current);
  const question = current ? askFor(current, questions, answers, lang) : en ? "That is everything for this part." : "इस हिस्से के लिए इतना काफ़ी है।";
  const line = fresh ? part.moment.open[lang] : `${turn?.phase === "asked" && turn.ack ? `${turn.ack} ` : ""}${turn?.phase === "asked" && turn.keys.length === 0 && part.answered === 0 ? part.moment.open[lang] : question}`;
  const shown = turn?.phase === "heard" ? turn.before : line;
  const shownRef = useRef(shown);
  shownRef.current = shown;

  // What was understood shows for a moment, then Kynex's next question takes its place.
  useEffect(() => {
    if (turn?.phase !== "heard") return;
    const n = turn.n;
    const id = setTimeout(() => setTurn((t) => (t && t.n === n ? { ...t, phase: "asked" } : t)), HEARD_MS);
    return () => clearTimeout(id);
  }, [turn?.n, turn?.phase]);
  useEffect(() => () => clearTimeout(moveOn.current), []);

  /** Words about something no question asks (which leg): they go with that key, so "left" is understood. */
  const hearExtra = (text: string, key: string) => hear(text, { questionId: key, options: [] } as unknown as Question);

  /** The patient's own words, spoken or typed. */
  async function said(text: string, typed: boolean, focus?: string, shownAs?: string): Promise<Understood | null> {
    const before = shownRef.current;
    const asked = focus ?? current ?? undefined;
    const res = asked?.startsWith("x.") ? await hearExtra(text, asked) : await hear(text, questions.find((q) => q.questionId === asked));
    if (!res) return null;
    setOpen(null);
    setTurn({ n: ++count.current, said: shownAs || text, typed, keys: res.heard.keys, ack: res.heard.ack, before, phase: res.heard.keys.length ? "heard" : "asked" });
    return res;
  }
  const saidRef = useRef(said);
  saidRef.current = said;

  /** A choice picked by touch. One-tap answers close the picker, so the next blank opens. */
  async function pick(q: Question, value: unknown) {
    const ok = await save(q, value);
    if (!ok) return;
    setTurn(null);
    if (ONE_TAP.includes(q.answerType) || /^Number/.test(q.answerType)) setOpen(null);
    else setOpen(q.questionId);
  }

  // The live voice hands the patient's words over here, and gets back what was understood and what to ask next.
  const fromVoice = useRef(false);
  useEffect(() => {
    signupVoice.current = {
      said: async (text, heard) => {
        fromVoice.current = true;
        // What the patient watched appear on the screen is shown back, unless it is clearly cut short.
        const shownAs = heard && heard.trim().length >= text.length * 0.6 ? heard.trim() : undefined;
        const res = await saidRef.current(text, false, undefined, shownAs);
        if (!res) return { ok: false, understood: [], not_sure: null, next_question: null, note: "The Kynex server could not be reached. Ask the patient to tap the answer on the screen." };
        const fresh = partsFor(res.state.questions, res.state.answers as Record<string, unknown>, lang).find((p) => p.moment.id === part.moment.id)!;
        const a = res.state.answers as Record<string, unknown>;
        const next = nextIn(fresh, a, res.profile);
        const over = next === null && finished(fresh, a);
        if (over) {
          clearTimeout(moveOn.current);
          moveOn.current = setTimeout(onNext, HEARD_MS + 400);
        }
        const unsure = res.profile.unsure[0];
        return {
          ok: res.heard.keys.length > 0,
          understood: res.heard.keys.map((k) => describe(k, res, "en")).filter(Boolean),
          not_sure: unsure ? unsureQuestion(unsure.words, true) : null,
          next_question: next ? askFor(next, res.state.questions, a, lang) : null,
          note:
            res.heard.keys.length === 0
              ? "Nothing in those words could be filed. Ask the same question once more, simply, or suggest tapping the blank."
              : over
                ? "This part is complete. Say only a few warm words. The screen moves on by itself, and a [screen] message will give you the next thing to say."
                : "",
        };
      },
      now: () => ({
        moment: part.moment.name.en,
        // What the screen itself is asking: a part opens on its open question ("Tell me what's troubling you.").
        question: fresh ? part.moment.open[lang] : current ? askFor(current, questions, answers, lang) : null,
        answered: part.questions.filter((q) => answers[q.questionId] !== undefined).map((q) => topicOfKey(q.questionId, questions, "en") ?? q.prompt),
        still_to_ask: part.questions.filter((q) => answers[q.questionId] === undefined).map((q) => topicOfKey(q.questionId, questions, "en") ?? q.prompt),
        safety: false,
      }),
    };
  });
  useEffect(
    () => () => {
      signupVoice.current = null;
    },
    [],
  );

  // If the microphone is on, Kynex is told what to say whenever the screen moves by itself or by touch.
  const told = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    const first = told.current === undefined;
    const changed = told.current !== current;
    told.current = current;
    if (!voiceOn || !changed) return;
    if (fromVoice.current) {
      // The voice's own tool result already carries the next question.
      fromVoice.current = false;
      return;
    }
    if (first) tellVoice(ai, `[screen] The sign-up conversation is now on the part "${part.moment.name.en}". Say this to the patient, once, then wait: "${shownRef.current}"`);
    else tellVoice(ai, current ? `[screen] The patient answered by touch. Ask this, once, then wait: "${askFor(current, questions, answers, lang)}"` : "[screen] The patient answered by touch and this part is complete. Say a few warm words; they will press Continue.");
  }, [current, voiceOn]); // eslint-disable-line react-hooks/exhaustive-deps

  // What these words filled outside this part's sentence, grouped under the part it belongs to.
  const landed = new Map<MomentId, { label: string; text: string }[]>();
  if (turn?.phase === "heard") {
    for (const k of turn.keys) {
      // A test Kynex has no choice for shows once, under the tests question.
      if (k === "x.test" && turn.keys.includes("6.1")) continue;
      const q = questions.find((x) => x.questionId === k);
      const where = EXTRAS[k]?.moment ?? (q ? momentOf(q) : null);
      if (!where || (where === part.moment.id && !EXTRAS[k]) || k === "x.side") continue;
      const x = profile.extras.find((e) => e.key === k);
      const text = x ? extraText(x, lang) : q ? phrase(q, answers[k], lang, profile) : "";
      const label = EXTRAS[k]?.label[lang] ?? (q ? labelOf(q, lang) : "");
      if (text) landed.set(where, [...(landed.get(where) ?? []), { label, text }]);
    }
  }
  // Shown when one answer settled more than the question asked.
  const skippedAll = turn?.phase === "asked" ? [...new Set(turn.keys.filter((k) => !(k === "x.test" && turn.keys.includes("6.1"))).map((k) => topicOfKey(k, questions, lang)).filter((t): t is string => !!t))] : [];
  const skipped = skippedAll.length > 1 ? skippedAll : [];
  const typeLabel = en ? "Type it in your own words" : "अपने शब्दों में लिखिए";

  return (
    <CvPage>
      <CvBar parts={parts} index={index} en={en} onBack={onBack} />
      <div className="nx-cvcols" aria-busy={busy || saving}>
        <div>
          <KynexLine topic={part.moment.name[lang]} text={shown} />
          {turn?.phase === "heard" && (
            <div className="nx-g nx-heardc">
              <small>{turn.typed ? (en ? "You typed" : "आपने लिखा") : en ? "You said" : "आपने कहा"}</small>
              <span>{turn.typed ? turn.said : `“${turn.said}”`}</span>
            </div>
          )}
          <Sentence part={part} questions={questions} answers={answers} profile={profile} lang={lang} current={current} open={pickerKey} asking={turn ? turn.phase === "asked" : voiceOn || fresh} onTap={(k) => (setTurn(null), setOpen(open === k ? null : k))} />
        </div>
        <div className="nx-cvside">
          {pickerKey && (
            <div className="mt-3">
              <Picker
                k={pickerKey}
                question={questions.find((q) => q.questionId === pickerKey)}
                answers={answers}
                profile={profile}
                lang={lang}
                age={age}
                busy={busy || saving}
                titled={pickerKey !== current}
                onSave={pick}
                onExtra={(key, text) => void extra(key, text).then((p) => p && (setTurn(null), setOpen(null)))}
                onType={(text, focus) => void said(text, true, focus)}
                onDone={() => (setTurn(null), setOpen(null))}
              />
            </div>
          )}
          <VoiceLine lang={lang} hint={pickerKey ? (en ? "Or just say it. Kynex is listening." : "या बस बोलिए। Kynex सुन रहा है।") : en ? "Say it in your own words, or tap any blank to pick." : "अपने शब्दों में बोलिए, या किसी खाली जगह पर टैप करें।"} />
          <TypeBox label={pickerKey ? (en ? "Or type it in your own words" : "या अपने शब्दों में लिखिए") : typeLabel} busy={busy} onSend={(t) => void said(t, true, pickerKey ?? undefined)} />
          {first && !pickerKey && ai.available && wakeOn() && <p className="mt-2 text-note text-ink-soft">{en ? "You can also activate Kynex by just saying \u201cHey Kynex.\u201d" : "सिर्फ़ \u201cHey Kynex\u201d बोलने से भी Kynex चालू हो जाता है।"}</p>}
          {!pickerKey && !voiceOn && !turn && <p className="mt-2 text-note text-ink-soft">{en ? "Or tap any blank above to pick an answer." : "या ऊपर किसी खाली जगह पर टैप करके जवाब चुनिए।"}</p>}
          {busy && <p className="mt-3 text-note text-ink-soft">{en ? "One moment…" : "एक मिनट…"}</p>}
          {(error ?? message) && (
            <p role="alert" className="mt-3 rounded-2xl bg-bad-soft px-4 py-3 text-sm text-bad">
              {error ?? message}
            </p>
          )}
          {(landed.size > 0 || skipped.length > 0) && (
            <div className="mt-3">
              {landed.size > 0 && (
                <div className="nx-g nx-also">
                  <p className="at">{en ? "Also understood, and put where it belongs" : "यह भी समझा, और सही जगह रख दिया"}</p>
                  {parts
                    .filter((p) => landed.has(p.moment.id))
                    .map((p) => (
                      <div key={p.moment.id} className="nx-landg">
                        <p className="lt">
                          <NIco name="check" />
                          {p.moment.name[lang]}
                        </p>
                        {landed.get(p.moment.id)!.map((r) => (
                          <p key={r.label} className="lr">
                            <span>{r.label}</span>
                            <b>{r.text}</b>
                          </p>
                        ))}
                      </div>
                    ))}
                </div>
              )}
              {skipped.length > 0 && (
                <div className="nx-g nx-also">
                  <p className="at">{en ? "Already answered, so Kynex does not ask" : "जवाब मिल चुका है, Kynex दोबारा नहीं पूछेगा"}</p>
                  <div className="nx-skips">
                    {skipped.map((t) => (
                      <span key={t}>
                        <NIco name="check" />
                        {t}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
      <div className="mt-auto flex w-full flex-col pr-[76px] pt-4 lg:max-w-[420px] lg:self-center lg:pr-0">
        {complete && (
          <button type="button" className="nx-pb" disabled={busy || saving} onClick={onNext}>
            {en ? "Continue" : "आगे बढ़ें"}
          </button>
        )}
        <div className="flex items-center justify-between gap-3">
          <button type="button" className="nx-txtb !w-auto !px-1 !text-note" onClick={onProfile}>
            {en ? "What Kynex knows so far" : "Kynex अब तक क्या जानता है"}
          </button>
          <Link href="/" className="nx-txtb !w-auto !px-1 !text-note">
            {en ? "Save and finish later" : "सेव करें, बाद में पूरा करें"}
          </Link>
        </div>
      </div>
      <KynexAI lang={lang} />
    </CvPage>
  );
}

/** One thing understood, in plain words for the voice ("Since: 6 years"). */
function describe(key: string, res: Understood, lang: Lang): string {
  const answers = res.state.answers as Record<string, unknown>;
  const x = res.profile.extras.find((e) => e.key === key);
  if (x) return `${EXTRAS[key]?.label[lang] ?? key}: ${extraText(x, lang)}`;
  const q = res.state.questions.find((y) => y.questionId === key);
  return q ? `${topicOfKey(key, res.state.questions, lang)}: ${phrase(q, answers[key], lang, res.profile)}` : "";
}

/** The yes or no question about a word Kynex could not place. */
export function unsureQuestion(words: string, en: boolean): string {
  return en ? `You said “${words}”. Did you mean a test done at a clinic?` : `आपने “${words}” कहा। क्या यह क्लिनिक में हुआ कोई टेस्ट था?`;
}
