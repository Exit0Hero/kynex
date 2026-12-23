import type { Question, QuestionnaireState } from "@kynex/api-client-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { answerUnsure, type SignupProfile } from "../../lib/signup/api.ts";
import { blanksIn, EXTRAS, extraText, fact, finished, has, isSafety, labelOf, phrase, remembers, topicOf, type Lang, type Part } from "../../lib/signup/moments.ts";
import { signupVoice } from "../../lib/signup/voice.ts";
import { optionText, questionText } from "../../lib/questions-hi.ts";
import { testsState } from "../../lib/signup/tests.ts";
import { useAssistant } from "../next/Assistant.tsx";
import { tellVoice } from "../../lib/signup/voice.ts";
import { BodyMark } from "../next/BodyFigure.tsx";
import { KynexAI } from "../next/KynexAI.tsx";
import { NIco, type NIcoName } from "../next/NIco.tsx";
import { unsureQuestion } from "./Conversation.tsx";
import { CvBar, CvPage, CvTitleBar, KynexLine, Picker, TypeBox, useHear, VoiceLine } from "./parts.tsx";

/** "None", "No" and the like: the choice that means none of the others. */
const NONE = /^(no|none|none of these)$/i;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * The safety check (approved 23 Dec 2026). Every line is asked directly, one by one, and answered by a clear yes or
 * no. Nothing here is ever filled from what the patient said earlier. The lines are the published safety questions
 * (Admin > Questions): today that is the tingling and numbness question; when the physio confirms more warning
 * signs and they are switched on in the sheet, they appear here by themselves.
 */
export function SafetyCheck({
  lang,
  state,
  parts,
  index,
  saving,
  message,
  onBack,
  onNext,
  save,
  answerFor,
}: {
  lang: Lang;
  state: QuestionnaireState;
  parts: Part[];
  index: number;
  saving: boolean;
  message?: string;
  onBack: () => void;
  onNext: () => void;
  save: (question: Question, value: unknown) => Promise<boolean>;
  /** Saves a yes or no; a "yes" that would pause Kynex is checked once first. */
  answerFor: (question: Question, value: unknown) => void;
}) {
  const en = lang === "en";
  const ai = useAssistant();
  const part = parts[index]!;
  const answers = state.answers as Record<string, unknown>;
  const rows = part.questions.flatMap((q) =>
    q.answerType === "Multiple choice" ? q.options.filter((o) => !NONE.test(o)).map((o) => ({ q, option: o as string | null, label: optionText(q, o, lang), key: `${q.questionId}|${o}` })) : [{ q, option: null as string | null, label: questionText(q, lang), key: q.questionId }],
  );
  const saved = (r: (typeof rows)[number]): boolean | undefined => {
    const a = answers[r.q.questionId];
    if (r.option === null) return a === "Yes" ? true : a === "No" ? false : undefined;
    return Array.isArray(a) ? a.includes(r.option) : undefined;
  };
  // A yes or no question shows what is SAVED, so "No, change my answer" on the check before a pause leaves it open.
  // The lines of a "tap all that apply" question are kept here until every one of them has a yes or a no.
  const [picked, setPicked] = useState<Record<string, boolean | undefined>>(() => Object.fromEntries(rows.filter((r) => r.option !== null).map((r) => [r.key, saved(r)])));
  const yn: Record<string, boolean | undefined> = Object.fromEntries(rows.map((r) => [r.key, r.option === null ? saved(r) : picked[r.key]]));
  const current = rows.find((r) => yn[r.key] === undefined);
  const one = part.questions.length === 1 && part.questions[0]!.answerType === "Multiple choice" ? part.questions[0]! : null;
  const head = one ? questionText(one, lang) : en ? "A quick safety check. Have you noticed any of these lately?" : "एक छोटी सुरक्षा जाँच। क्या हाल में इनमें से कुछ हुआ है?";

  /** Saves a "tap all that apply" question once every one of its lines has a yes or a no. */
  async function commit(q: Question, next: Record<string, boolean | undefined>) {
    const mine = rows.filter((r) => r.q === q);
    if (mine.some((r) => next[r.key] === undefined)) return;
    const yes = mine.filter((r) => next[r.key]).map((r) => r.option!);
    await save(q, yes.length ? yes : [q.options.find((o) => NONE.test(o)) ?? q.options[0]]);
  }
  function answer(r: (typeof rows)[number], yes: boolean) {
    if (r.option === null) return answerFor(r.q, yes ? "Yes" : "No");
    const next = { ...picked, [r.key]: yes };
    setPicked(next);
    void commit(r.q, next);
  }
  /** "No" to every line still open, saved one after another. */
  async function none() {
    const next = Object.fromEntries(rows.filter((r) => r.option !== null).map((r) => [r.key, picked[r.key] ?? false]));
    setPicked(next);
    for (const q of part.questions) {
      if (q.answerType === "Multiple choice") await commit(q, next);
      else if (answers[q.questionId] === undefined) await save(q, "No");
    }
  }

  // The voice may not fill these from conversation: it reads the line and presses Yes or No.
  useEffect(() => {
    signupVoice.current = {
      said: async () => ({ ok: false, understood: [], not_sure: null, next_question: current ? `${head} ${current.label}?` : null, note: "This is the safety check. Read the line being asked exactly as written, and press the Yes or No button only on a clear yes or no. Never infer an answer." }),
      now: () => ({ moment: part.moment.name.en, question: current ? `${head} ${current.label}?` : null, answered: [], still_to_ask: rows.filter((r) => yn[r.key] === undefined).map((r) => r.label), safety: true }),
    };
  });
  useEffect(
    () => () => {
      signupVoice.current = null;
    },
    [],
  );
  const voiceOn = ai.available && (ai.state === "listening" || ai.state === "waiting" || ai.state === "speaking");
  const told = useRef<string>(undefined);
  useEffect(() => {
    const key = current?.key ?? "done";
    if (told.current === key || !voiceOn) return;
    told.current = key;
    tellVoice(ai, 
      current
        ? `[screen] Safety check. Each line is asked directly and never guessed. Ask exactly this, once, then wait for a clear yes or no and press the Yes or No button: "${rows.indexOf(current) === 0 ? `${head} ` : ""}${current.label}?"`
        : "[screen] The safety check is answered. Say thank you in a few words; the patient presses Continue.",
    );
  }, [current?.key, voiceOn]); // eslint-disable-line react-hooks/exhaustive-deps

  const done = finished(part, answers) && !current;
  return (
    <CvPage>
      <CvBar parts={parts} index={index} en={en} onBack={onBack} />
      <div className="nx-cvcols" aria-busy={saving}>
        <div>
          <KynexLine topic={part.moment.name[lang]} text={head} sub={en ? "I ask everyone, and I ask each one directly." : "मैं यह सबसे पूछता हूँ, और हर बात सीधे पूछता हूँ।"} />
          <div className="nx-g mt-4 px-4 py-1">
            {rows.map((r) => {
              const v = yn[r.key];
              const cur = r === current;
              return (
                <div key={r.key} className={`nx-srow ${cur ? "cur" : v !== undefined ? "done" : ""}`}>
                  <span className="rl">
                    {cur && <small>{en ? "Kynex is asking" : "Kynex पूछ रहा है"}</small>}
                    {r.label}
                  </span>
                  {cur ? (
                    <span className="yn">
                      <button type="button" className="nx-cb" disabled={saving} onClick={() => answer(r, true)}>
                        {en ? "Yes" : "हाँ"}
                      </button>
                      <button type="button" className="nx-cb" disabled={saving} onClick={() => answer(r, false)}>
                        {en ? "No" : "नहीं"}
                      </button>
                    </span>
                  ) : v !== undefined ? (
                    <button type="button" className={`ans ${v ? "yes" : ""}`} aria-label={`${r.label}: ${v ? (en ? "Yes" : "हाँ") : en ? "No" : "नहीं"}. ${en ? "Change" : "बदलें"}`} disabled={saving} onClick={() => (r.option === null ? answerFor(r.q, v ? "No" : "Yes") : setPicked({ ...picked, [r.key]: undefined }))}>
                      <NIco name="check" />
                      {v ? (en ? "Yes" : "हाँ") : en ? "No" : "नहीं"}
                    </button>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
        <div className="nx-cvside">
          {current && (
            <button type="button" className="nx-pb" disabled={saving} onClick={() => void none()}>
              {rows.some((r) => yn[r.key]) ? (en ? "None of the others" : "बाकी में से कुछ नहीं") : en ? "None of these" : "इनमें से कुछ नहीं"}
            </button>
          )}
          <VoiceLine lang={lang} hint={en ? "Or just answer aloud: yes or no." : "या बोलकर जवाब दीजिए: हाँ या नहीं।"} />
          {message && (
            <p role="alert" className="mt-3 rounded-2xl bg-bad-soft px-4 py-3 text-sm text-bad">
              {message}
            </p>
          )}
        </div>
      </div>
      <div className="mt-auto flex w-full flex-col pr-[76px] pt-[18px] lg:max-w-[420px] lg:self-center lg:pr-0">
        {done && (
          <button type="button" className="nx-pb" disabled={saving} onClick={onNext}>
            {en ? "Continue" : "आगे बढ़ें"}
          </button>
        )}
      </div>
      <KynexAI lang={lang} />
    </CvPage>
  );
}

/** One part's answers as plain sentences, the answers in bold. */
function sentences(part: Part, questions: Question[], answers: Record<string, unknown>, profile: SignupProfile, lang: Lang): ReactNode[] {
  const en = lang === "en";
  const out: ReactNode[] = [];
  if (part.moment.id === "safety") {
    for (const q of part.questions) {
      const a = answers[q.questionId];
      if (!has(a)) continue;
      const clear = a === "No" || (Array.isArray(a) && a.every((v) => NONE.test(String(v))));
      if (clear && out.length) continue;
      out.push(
        clear ? (
          <span key={q.questionId}>
            <b>{en ? "None" : "कोई"}</b>
            {en ? " of the warning signs. " : " warning sign नहीं। "}
          </span>
        ) : (
          <span key={q.questionId}>
            {labelOf(q, lang)}: <b>{phrase(q, a, lang, profile)}</b>
            {en ? ". " : "। "}
          </span>
        ),
      );
    }
    return out;
  }
  for (const line of part.lines) {
    if (!blanksIn(line).every((id) => has(answers[id]))) continue;
    out.push(
      <span key={line}>
        {line.split(/(\{[\w.]+\})/).map((piece, i) => {
          const id = /^\{([\w.]+)\}$/.exec(piece)?.[1];
          const q = id ? questions.find((x) => x.questionId === id) : undefined;
          return q ? <b key={i}>{phrase(q, answers[id!], lang, profile)}</b> : <span key={i}>{piece}</span>;
        })}{" "}
      </span>,
    );
  }
  for (const x of profile.extras) {
    if (EXTRAS[x.key]?.moment !== part.moment.id || x.key === "x.side" || x.key === "x.test") continue;
    out.push(
      <span key={x.key}>
        {EXTRAS[x.key]!.label[lang]}
        {x.key === "x.exercise" ? " " : ": "}
        <b>{extraText(x, lang)}</b>
        {en ? ". " : "। "}
      </span>,
    );
  }
  return out;
}

/** "Here's what I understood": everything in plain sentences, large, each part one tap from being changed. */
export function Understood({
  lang,
  state,
  profile,
  parts,
  message,
  onBack,
  onPart,
  onYes,
  onChange,
}: {
  lang: Lang;
  state: QuestionnaireState;
  profile: SignupProfile;
  parts: Part[];
  message?: string;
  onBack: () => void;
  onPart: (index: number) => void;
  onYes: () => void;
  onChange: () => void;
}) {
  const en = lang === "en";
  const answers = state.answers as Record<string, unknown>;
  const { hear, busy, error } = useHear(lang);
  // "Or just tell me": a correction in the patient's own words goes the same way as any other answer.
  useEffect(() => {
    signupVoice.current = {
      said: async (text) => {
        const res = await hear(text);
        return { ok: !!res?.heard.keys.length, understood: [], not_sure: null, next_question: null, note: res?.heard.keys.length ? "The summary on the screen has been corrected. Say so in a few words and ask if it is right now." : "Nothing was changed. Ask the patient to tap the line they want to change." };
      },
      now: () => ({ moment: "Here is what I understood", question: null, answered: [], still_to_ask: [], safety: false }),
    };
    return () => {
      signupVoice.current = null;
    };
  }, [hear]);
  return (
    <CvPage>
      <CvBar parts={parts} index={parts.length - 1} en={en} onBack={onBack} />
      <h1 className="nx-q mt-4">{en ? "Here’s what I understood" : "मैंने यह समझा"}</h1>
      <p className="nx-sub mt-1.5">{en ? "Tap any line to change it, or just tell me." : "बदलने के लिए किसी भी लाइन पर टैप करें, या बस बता दीजिए।"}</p>
      <div className="nx-sumc mt-2" aria-busy={busy}>
        {parts.map((p, i) => {
          const text = sentences(p, state.questions, answers, profile, lang);
          if (!text.length) return null;
          return (
            <button key={p.moment.id} type="button" className="nx-sgrp" onClick={() => onPart(i)}>
              <p className="sgt">{p.moment.name[lang]}</p>
              <p className="sgx">{text}</p>
            </button>
          );
        })}
      </div>
      <div className="lg:max-w-[420px] lg:self-center lg:w-full">
        <VoiceLine lang={lang} hint={en ? "If something is not right, just tell me." : "कुछ ग़लत हो तो बस बता दीजिए।"} />
      </div>
      {(error ?? message) && (
        <p role="alert" className="mt-3 rounded-2xl bg-bad-soft px-4 py-3 text-sm text-bad">
          {error ?? message}
        </p>
      )}
      <div className="mt-auto flex w-full flex-col pr-[76px] pt-[18px] lg:max-w-[420px] lg:self-center lg:pr-0">
        <button type="button" className="nx-pb" disabled={busy} onClick={onYes}>
          {en ? "Yes, that’s right" : "हाँ, यह सही है"}
        </button>
        <button type="button" className="nx-txtb" onClick={onChange}>
          {en ? "Change something" : "कुछ बदलना है"}
        </button>
      </div>
      <KynexAI lang={lang} />
    </CvPage>
  );
}

/**
 * "What Kynex knows so far": every fact in the patient's own words, each with a pencil to correct it, anything Kynex
 * was not sure of, what is still to ask, and what Kynex will keep in mind. Reached from the conversation, and
 * afterwards from Account > My answers.
 */
export function ProfileView({
  lang,
  state,
  profile,
  parts,
  age,
  saving,
  message,
  finishedAll,
  onBack,
  onUse,
  onSafety,
  onTests,
  save,
}: {
  lang: Lang;
  state: QuestionnaireState;
  profile: SignupProfile;
  parts: Part[];
  age?: number;
  saving: boolean;
  message?: string;
  /** The questions are finished and with the physio. */
  finishedAll: boolean;
  onBack: () => void;
  onUse: () => void;
  /** The safety answers are changed on the safety check itself, where each is asked directly. */
  onSafety: () => void;
  onTests: () => void;
  save: (question: Question, value: unknown) => Promise<boolean>;
}) {
  const en = lang === "en";
  const answers = state.answers as Record<string, unknown>;
  const { hear, extra, put, busy, error } = useHear(lang);
  const [edit, setEdit] = useState<string | null>(null);
  const tests6 = Array.isArray(answers["6.1"]) && (answers["6.1"] as string[]).includes("Other test");
  // Each part's facts. The side the pain travels down, and a test with no choice of its own, read inside their answers.
  const groups = parts
    .map((p) => ({
      part: p,
      facts: [
        ...p.questions.filter((q) => has(answers[q.questionId])).map((q) => ({ key: q.questionId, q: q as Question | undefined, label: labelOf(q, lang), text: fact(q, answers[q.questionId], lang, profile), words: profile.said[q.questionId]?.words ?? "" })),
        ...profile.extras
          .filter((x) => EXTRAS[x.key]?.moment === p.moment.id && x.key !== "x.side" && !(x.key === "x.test" && tests6))
          .map((x) => ({ key: x.key, q: undefined as Question | undefined, label: EXTRAS[x.key]!.label[lang], text: cap(extraText(x, lang)), words: x.words })),
      ],
    }))
    .filter((g) => g.facts.length > 0);
  const todo = parts.flatMap((p) => p.questions.filter((q) => !has(answers[q.questionId])));
  const notes = remembers(answers, profile);
  const tests = testsState();
  const editQ = edit ? state.questions.find((q) => q.questionId === edit) : undefined;
  const unsure = async (id: string, yes: boolean) => put(await answerUnsure(id, yes));
  const unsureCards = (
    <>
      {profile.unsure.map((u) => (
        <div key={u.id} className="nx-g nx-unsure mb-3.5">
          <p className="ut">
            <NIco name="alert" />
            {en ? "Kynex is not sure" : "Kynex को पक्का नहीं पता"}
          </p>
          <p className="uq">{unsureQuestion(u.words, en)}</p>
          <div className="nx-three two">
            <button type="button" className="nx-cb" disabled={busy} onClick={() => void unsure(u.id, true)}>
              {en ? "Yes" : "हाँ"}
            </button>
            <button type="button" className="nx-cb" disabled={busy} onClick={() => void unsure(u.id, false)}>
              {en ? "No, something else" : "नहीं, कुछ और"}
            </button>
          </div>
        </div>
      ))}
    </>
  );
  return (
    <CvPage>
      <CvTitleBar title={en ? "Your profile" : "आपकी प्रोफ़ाइल"} en={en} onBack={onBack} />
      <h1 className="nx-q mt-3.5">{en ? "What Kynex knows so far" : "Kynex अब तक क्या जानता है"}</h1>
      <p className="nx-sub mt-1.5">{en ? "In your words. Tap the pencil to correct anything." : "आपके अपने शब्दों में। कुछ ठीक करना हो तो पेंसिल पर टैप करें।"}</p>
      <div className="nx-cvcols even mt-3.5">
        <div>
          <div className="lg:hidden">{unsureCards}</div>
          {groups.length === 0 ? (
            <p className="nx-g px-[18px] py-5 text-[15.5px] text-ink-soft">{en ? "Nothing yet. It fills in as you answer." : "अभी कुछ नहीं। आपके जवाबों से यह भरता जाएगा।"}</p>
          ) : (
            groups.map((g, n) => (
              <div key={g.part.moment.id}>
                <p className={`nx-lbl ${n === 0 ? "!mt-1" : ""}`}>{g.part.moment.name[lang]}</p>
                <div className="nx-g px-[18px] py-1">
                  {g.facts.map((f) => (
                    <div key={f.key} className="nx-pf">
                      <div>
                        <small>{f.label}</small>
                        <b>{f.text}</b>
                        {f.words && <em>“{f.words}”</em>}
                      </div>
                      <button type="button" className="nx-ed" aria-label={`${en ? "Change" : "बदलें"}: ${f.label}`} onClick={() => (f.q && isSafety(f.q) ? onSafety() : setEdit(f.key))}>
                        <NIco name="pen" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
        <div className="nx-cvside">
          <div className="hidden lg:block">{unsureCards}</div>
          {todo.length > 0 && (
            <>
              <p className="nx-lbl !mt-1">{en ? "Still to ask" : "अभी पूछना बाकी है"}</p>
              <div className="nx-todo">
                {todo.slice(0, 8).map((q) => (
                  <button key={q.questionId} type="button" onClick={() => (isSafety(q) ? onSafety() : setEdit(q.questionId))}>
                    {topicOf(q, lang)}
                  </button>
                ))}
                {todo.length > 8 && <span>+{todo.length - 8}</span>}
              </div>
            </>
          )}
          {notes.length > 0 && (
            <>
              <p className="nx-lbl">{en ? "Kynex will remember" : "Kynex याद रखेगा"}</p>
              <div className="nx-g nx-list">
                {notes.includes("gently") && <Row icon="heart" title={en ? "Start gently" : "धीरे-धीरे शुरू करना"} note={en ? "Exercise has made the pain worse before" : "पहले exercise से दर्द बढ़ा था"} />}
                {notes.includes("let_down") && <Row icon="shield" title={en ? "Has been let down before" : "पहले के इलाज से फ़ायदा नहीं हुआ"} note={en ? "What was tried before did not help" : "पहले जो किया, उससे आराम नहीं मिला"} />}
              </div>
            </>
          )}
          <div className="nx-g nx-list mt-3.5">
            <Row icon="list" title={en ? "How Kynex uses this" : "Kynex इसका क्या करता है"} onClick={onUse} />
            {finishedAll && (
              <Row
                icon="cam"
                title={en ? "Short movement tests" : "छोटे movement test"}
                note={tests === "done" ? (en ? "Done" : "हो गए") : tests === "stopped" ? (en ? "Stopped. Your physio has been told" : "रोक दिए। आपके फ़िज़ियो को बता दिया है") : en ? "Not done yet" : "अभी नहीं किए"}
                onClick={tests === "none" ? onTests : undefined}
              />
            )}
          </div>
          {(error ?? message) && (
            <p role="alert" className="mt-3 rounded-2xl bg-bad-soft px-4 py-3 text-sm text-bad">
              {error ?? message}
            </p>
          )}
        </div>
      </div>
      {edit && (
        <div className="nx-dim" role="dialog" aria-modal="true" aria-label={en ? "Change this" : "इसे बदलें"} onClick={(e) => e.target === e.currentTarget && setEdit(null)}>
          <div className="nx-sheet max-h-[88dvh] overflow-y-auto !p-2">
            <Picker
              k={edit}
              question={editQ}
              answers={answers}
              profile={profile}
              lang={lang}
              age={age}
              busy={busy || saving}
              typed
              onSave={async (q, v) => {
                const ok = await save(q, v);
                if (ok && !Array.isArray(v) && typeof v !== "object") setEdit(null);
                return ok;
              }}
              onExtra={(key, text) => void extra(key, text).then((p) => p && setEdit(null))}
              onType={(text) => void hear(text, editQ).then((r) => r && setEdit(null))}
              onDone={() => setEdit(null)}
            />
            <button type="button" className="nx-txtb" onClick={() => setEdit(null)}>
              {en ? "Close" : "बंद करें"}
            </button>
          </div>
        </div>
      )}
      <KynexAI lang={lang} />
    </CvPage>
  );
}

function Row({ icon, title, note, onClick }: { icon: NIcoName; title: string; note?: string; onClick?: () => void }) {
  const body = (
    <>
      <span className="chip">
        <NIco name={icon} />
      </span>
      <span className="rl">
        {title}
        {note && <small>{note}</small>}
      </span>
      {onClick && <NIco name="chev" className="text-[#8a94a0]" />}
    </>
  );
  return onClick ? (
    <button type="button" className="nx-row" onClick={onClick}>
      {body}
    </button>
  ) : (
    <div className="nx-row">{body}</div>
  );
}

/**
 * "How it is used": what the patient told Kynex shapes what comes next. A use that is not working in the app yet
 * says "Coming soon" (as the live-watching rows do), so nothing here claims more than the app does.
 */
export function HowUsed({ lang, state, profile, onBack }: { lang: Lang; state: QuestionnaireState; profile: SignupProfile; onBack: () => void }) {
  const en = lang === "en";
  const notes = remembers(state.answers as Record<string, unknown>, profile);
  const gently = notes.includes("gently");
  const letDown = notes.includes("let_down");
  const cards: { icon: NIcoName; title: string; text: string; line: string; soon?: boolean }[] = [
    gently
      ? { icon: "play", title: en ? "A gentler first session" : "पहला session आराम से", text: en ? "Because exercise has brought the pain on before." : "क्योंकि पहले exercise से दर्द बढ़ा था।", line: en ? "Your physio sees this note when setting your plan" : "Plan बनाते समय आपके फ़िज़ियो यह note देखते हैं" }
      : { icon: "play", title: en ? "A plan that fits you" : "आपके हिसाब का plan", text: en ? "Set from what you told Kynex, not from a standard sheet." : "आपने जो बताया उसी से बनता है, सबके लिए एक जैसा नहीं।", line: en ? "Your physio sees your answers when setting your plan" : "Plan बनाते समय आपके फ़िज़ियो आपके जवाब देखते हैं" },
    {
      icon: "user",
      title: en ? "Your physio already knows" : "आपके फ़िज़ियो पहले से जानते हैं",
      text: letDown ? (en ? "What you tried before, and that it did not help." : "आपने पहले क्या किया, और यह भी कि उससे आराम नहीं मिला।") : en ? "What you told Kynex, so you do not repeat it." : "आपने Kynex को जो बताया, ताकि दोबारा न बताना पड़े।",
      line: en ? "On the physio’s screen, before your first visit" : "पहली विज़िट से पहले, फ़िज़ियो की स्क्रीन पर",
    },
    { icon: "chat", title: en ? "The daily check-in asks by name" : "रोज़ का check-in आपके दर्द के बारे में पूछता है", text: en ? "Not a general “How are you?”" : "सिर्फ़ “कैसे हैं?” नहीं।", line: en ? "It asks about the part that hurts" : "जहाँ दर्द है, उसी के बारे में पूछता है", soon: true },
    { icon: "heart", title: en ? "Encouragement that fits" : "आपके हिसाब से हौसला", text: letDown ? (en ? "For someone who has been let down before." : "उनके लिए जिन्हें पहले के इलाज से फ़ायदा नहीं हुआ।") : en ? "In words that suit what you have been through." : "आप पर जो बीती है, उसे समझकर।", line: en ? "Steady, honest words after each session" : "हर session के बाद सच्ची, सीधी बात", soon: true },
  ];
  return (
    <CvPage>
      <CvTitleBar title={en ? "How it is used" : "इसका क्या होता है"} en={en} onBack={onBack} />
      <h1 className="nx-q mt-3.5">{en ? "What you told Kynex shapes what comes next" : "आपने Kynex को जो बताया, आगे सब उसी से तय होता है"}</h1>
      <div className="nx-useg">
        {cards.map((c) => (
          <div key={c.title} className="nx-g nx-usec">
            <span className="chipi">
              <NIco name={c.icon} size={22} />
            </span>
            <b>
              {c.title}
              {c.soon && <span className="soon">{en ? "Coming soon" : "जल्द आ रहा है"}</span>}
            </b>
            <p>{c.text}</p>
            <em>{c.line}</em>
          </div>
        ))}
      </div>
      <p className="nx-sub mt-[18px] flex items-center gap-2.5 text-[15.5px]">
        <span className="text-[#f48020]">
          <NIco name="shield" size={20} />
        </span>
        {en ? "Your physio decides the plan. Kynex only suggests." : "Plan आपके फ़िज़ियो तय करते हैं। Kynex सिर्फ़ सुझाव देता है।"}
      </p>
    </CvPage>
  );
}

/**
 * "Here is your first picture": a warm summary for the patient once the answers are with the physio. It names no
 * condition: what the answers may point to is for the physio.
 */
export function FirstPicture({ lang, name, state, profile, onTests, onLater }: { lang: Lang; name: string; state: QuestionnaireState; profile: SignupProfile; onTests: () => void; onLater: () => void }) {
  const en = lang === "en";
  const answers = state.answers as Record<string, unknown>;
  const q = (id: string) => state.questions.find((x) => x.questionId === id);
  const say = (id: string) => (q(id) && has(answers[id]) ? phrase(q(id)!, answers[id], lang, profile) : "");
  const areas = Array.isArray(answers["2.1"]) ? (answers["2.1"] as string[]) : [];
  const travels = typeof answers["2.7"] === "string" && /leg|arm/.test(answers["2.7"]);
  const notes = remembers(answers, profile);
  const where = en ? `Your ${say("2.1")}${travels ? `. It ${say("2.7").replace(/\bmy\b/, "your")}` : ""}` : `${say("2.1")}${travels ? `। दर्द ${say("2.7")}` : ""}`;
  const worse = profile.extras.find((x) => x.key === "x.exercise")?.text === "worse";
  const long = `${cap(say("2.3"))}${worse ? (en ? ". Exercise has made it worse" : "। Exercise से दर्द बढ़ा है") : ""}`;
  const tests = testsState();
  return (
    <CvPage>
      <div className="mx-auto flex w-full max-w-[560px] flex-1 flex-col">
        <div className="mt-[22px] flex items-center gap-4">
          <BodyMark picked={areas} label={en ? "Where it hurts" : "कहाँ दर्द है"} height={170} />
          <h1 className="nx-q">
            {en ? `Thank you, ${name}.` : `शुक्रिया, ${name}।`}
            <br />
            {en ? "Here is your first picture." : "अब तक हमने आपके बारे में यह समझा।"}
          </h1>
        </div>
        <div className="nx-g nx-list mt-[18px]">
          {say("2.1") && <Row icon="target" title={en ? "Where" : "कहाँ"} note={where} />}
          {say("2.3") && <Row icon="clock" title={en ? "How long" : "कब से"} note={long} />}
          {say("7.1") && <Row icon="heart" title={en ? "What matters to you" : "आपके लिए क्या ज़रूरी है"} note={cap(say("7.1"))} />}
        </div>
        <p className="nx-sub mt-4 text-[15.5px] leading-normal">
          {notes.includes("let_down") && (en ? "You have already tried a lot. " : "आपने पहले काफ़ी कोशिश की है। ")}
          {notes.includes("gently") && (en ? "We will start gently. " : "हम धीरे-धीरे शुरू करेंगे। ")}
          {en ? "Your physio reads all of this and confirms your plan." : "आपके फ़िज़ियो यह सब पढ़कर आपका plan पक्का करेंगे।"}
        </p>
        <div className="mt-auto flex w-full flex-col pt-[18px] lg:max-w-[420px] lg:self-center">
          {tests === "none" ? (
            <>
              <button type="button" className="nx-pb" onClick={onTests}>
                <NIco name="cam" />
                {en ? "Do the short movement test" : "छोटा movement test कीजिए"}
              </button>
              <button type="button" className="nx-sb mt-2.5" onClick={onLater}>
                {en ? "Later" : "बाद में"}
              </button>
              <p className="mt-2.5 text-center text-[13px] text-ink-soft">{en ? "About 2 minutes. You can stop at any time." : "लगभग 2 मिनट। जब चाहें, रोक दीजिए।"}</p>
            </>
          ) : (
            <button type="button" className="nx-pb" onClick={onLater}>
              {en ? "Go to my home" : "मेरे होम पर जाएँ"}
            </button>
          )}
        </div>
      </div>
    </CvPage>
  );
}

/** Used on the screens that take typed corrections outside a sentence. */
export { TypeBox };
