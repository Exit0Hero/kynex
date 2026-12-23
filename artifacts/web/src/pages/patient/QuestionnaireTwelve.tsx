import { getGetMeQueryKey, type Me } from "@kynex/api-client-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "wouter";
import { useAssistant } from "../../components/next/Assistant.tsx";
import { BodyMark } from "../../components/next/BodyFigure.tsx";
import { Flow, FlowFoot, RoundBack } from "../../components/next/Flow.tsx";
import { KynexAI } from "../../components/next/KynexAI.tsx";
import { NIco } from "../../components/next/NIco.tsx";
import { KynexLine, useCalm } from "../../components/signup/parts.tsx";
import { Bar12, Message, numberOf, OneTap, Row12, SwitchWay, TickAll } from "../../components/signup12/parts.tsx";
import { Loading } from "../../components/ui.tsx";
import { useLang } from "../../lib/lang.ts";
import { signupVoice, tellVoice, type SignupHeard } from "../../lib/signup/voice.ts";
import { setTestsState, testsState } from "../../lib/signup/tests.ts";
import { fetch12, finish12, KEY12, said12, save12, saveAbout, type Gender, type Hurt, type Id12, type Q12, type State12 } from "../../lib/signup12/api.ts";
import { GENDER, hurtsOf, labelsOf, LEVELS, opt, pendingIn, pictureOf, promptOf, sayHint, SPINE, spokenFor, SPOTS, summaryOf, T, type Lang } from "../../lib/signup12/words.ts";
import { QuestionnaireClassic } from "./QuestionnaireClassic.tsx";
import { ConfirmStop, StopScreen } from "./QuestionnaireConversation.tsx";

type Way = "talk" | "tap";
/** The screen the patient is on: About you, one of the 12, or "Here's what I understood". */
type At = "about" | Id12 | "summary";

const WAY_KEY = "kynex.signup.way";
function savedWay(): Way | null {
  try {
    const v = localStorage.getItem(WAY_KEY);
    return v === "talk" || v === "tap" ? v : null;
  } catch {
    return null;
  }
}
/** The app's body-picture names for the places of question 1. */
const AREA: Record<string, string> = { Wrist: "Wrist or hand", Ankle: "Ankle or foot" };
/** Answers to the safety question that stop the sign-up get one check first, so a wrong tap can be put right. */
const STOPPING = ["A change in bladder or bowel control", "Numbness around the private parts, buttocks or inner thighs"];
const ABOUT_IDS = { age: "1.3", heightCm: "5.1", weightKg: "5.2" } as const;

/**
 * THE SIGN-UP WITH THE PROJECT HEAD'S 12 QUESTIONS (approved 23 Dec 2026, version 4 drawings; on unless the server's
 * KYNEX_NEW_SIGNUP is "off", see QuestionnairePage.tsx).
 *
 * The first screen asks, aloud where the phone allows, whether to talk to Kynex or to answer on the screen. Both ways
 * ask the same 12, counted "1 of 12", after one short About you screen. Talking: Kynex asks, takes in everything that
 * is said and does not ask for it again. On the screen: one question at a time, tap the answer; nobody types a story.
 * The way can be changed at any time and the answers are kept. If the microphone is refused, the screen way starts.
 * Questions 2 and 3 are the safety questions: each line is answered by a clear yes or no on the screen, never taken
 * from what was said, and "None of these" is only pressed by hand. Then "Here's what I understood", the first picture
 * (which only repeats what the patient said) and the short movement test.
 *
 * No algorithm: nothing here names a condition or says how serious anything is.
 */
export function QuestionnaireTwelve({ me }: { me: Me }) {
  useCalm();
  const qc = useQueryClient();
  const [, navigate] = useLocation();
  const [lang] = useLang();
  const en = lang === "en";
  const ai = useAssistant();
  const q = useQuery({ queryKey: KEY12, queryFn: fetch12 });
  const state = q.data;

  const [way, setWayState] = useState<Way | null>(savedWay);
  const [at, setAt] = useState<At | null>(null);
  /** A question opened from "Here's what I understood" to change one thing goes straight back there. */
  const [review, setReview] = useState(false);
  const [picture, setPicture] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string>();
  /** The last thing the patient said, and Kynex's one line back. */
  const [turn, setTurn] = useState<{ said: string; ack: string } | null>(null);
  /** Shown once after changing from one way to the other. */
  const [kept, setKept] = useState<Way | null>(null);
  /** "We will use the screen" has been read and passed. */
  const [micSeen, setMicSeen] = useState(false);
  const fromVoice = useRef(false);

  const setWay = (w: Way | null) => {
    setWayState(w);
    try {
      if (w) localStorage.setItem(WAY_KEY, w);
      else localStorage.removeItem(WAY_KEY);
    } catch {
      /* private mode: asked again next time */
    }
  };
  const put = (s: State12) => qc.setQueryData(KEY12, s);
  const firstOpen = (s: State12): At => (!s.aboutDone ? "about" : (s.next ?? "summary"));

  // Come back where you left off.
  useEffect(() => {
    if (at === null && state) {
      setAt(firstOpen(state));
      if (!state.done) setTestsState("none");
    }
  }, [state]); // eslint-disable-line react-hooks/exhaustive-deps

  const cur = state && at && at !== "about" && at !== "summary" ? state.questions.find((x) => x.id === at) : undefined;
  const voiceOn = ai.state === "listening" || ai.state === "waiting" || ai.state === "speaking" || ai.state === "connecting";
  const asking = !!state && !state.stop && !state.done && !picture && way !== null && (at === "about" || !!cur);

  /** The first About you number still missing, as the voice asks for it. */
  const aboutAsk = (s: State12): { id: string; text: string } | null => {
    const a = s.about;
    if (a.age === null) return { id: ABOUT_IDS.age, text: en ? "How old are you?" : "आपकी उम्र क्या है?" };
    if (a.heightCm === null) return { id: ABOUT_IDS.heightCm, text: en ? "How tall are you?" : "आपकी height कितनी है?" };
    if (a.weightKg === null) return { id: ABOUT_IDS.weightKg, text: en ? "How much do you weigh?" : "आपका वज़न कितना है?" };
    return null;
  };
  const askedAloud = (s: State12, where: At): string | null => {
    if (where === "summary") return null;
    if (where === "about") return aboutAsk(s)?.text ?? null;
    const x = s.questions.find((y) => y.id === where);
    return x ? spokenFor(x, s.answers, lang) : null;
  };

  /** The patient's own words, handed over by the voice: understood on the server, saved, and the screen moves on. */
  async function said(text: string, heard?: string): Promise<SignupHeard> {
    if (!state || !at) return { ok: false, understood: [], not_sure: null, next_question: null, note: "The sign-up is still loading." };
    if (cur?.safety) {
      return { ok: false, understood: [], not_sure: null, next_question: null, note: "This is a safety question. Read the line being asked exactly as written, and press the Yes or No button only on a clear yes or no. Never infer an answer. None of these is pressed by the patient's own hand." };
    }
    const hurts = hurtsOf(state.answers.s1);
    const pend = cur?.id === "s1" ? pendingIn(hurts) : null;
    const options = cur ? (cur.id === "s1" ? (pend?.part === "spot" ? (SPOTS[pend.place] ?? []) : pend?.part === "level" ? LEVELS : cur.options) : cur.options) : [];
    const focus = at === "about" ? aboutAsk(state)?.id : cur?.id;
    let res;
    try {
      res = await said12(text, lang, focus, labelsOf(options, lang));
    } catch {
      return { ok: false, understood: [], not_sure: null, next_question: null, note: "The Kynex server could not be reached. Ask the patient to tap the answer on the screen." };
    }
    put(res.state);
    if (res.state.stop) return { ok: false, understood: [], not_sure: null, next_question: null, note: "The sign-up has stopped and the screen asks the patient to call the clinic. Say nothing more about the questions." };
    const shownAs = heard && heard.trim().length >= text.length * 0.6 ? heard.trim() : text;
    setTurn({ said: shownAs, ack: res.heard.ack });
    const next: At = review ? "summary" : at === "about" && !res.state.aboutDone ? "about" : firstOpen(res.state);
    fromVoice.current = true;
    setReview(false);
    setAt(next);
    const got = res.heard.keys.length > 0;
    return {
      ok: got,
      understood: res.heard.keys.map((k) => (/^s\d+$/.test(k) ? `question ${k.slice(1)}` : "something the app asks later")),
      not_sure: null,
      next_question: askedAloud(res.state, next),
      note: !got
        ? "Nothing could be saved from those words. Ask the same question again in a few words, or suggest answering on the screen."
        : next === "summary"
          ? "All twelve are answered. The screen now shows what was understood. Ask the patient to check it and press Yes, that's right."
          : res.state.questions.find((x) => x.id === next)?.safety
            ? "The next question is a safety question: read each line exactly as written and wait for a clear yes or no."
            : "",
    };
  }
  const saidRef = useRef(said);
  saidRef.current = said;

  // The join with Kynex's voice (lib/signup/voice.ts), on every screen that asks something, on both ways.
  useEffect(() => {
    if (!asking || !state || !at) {
      signupVoice.current = null;
      return;
    }
    signupVoice.current = {
      said: (text, heard) => saidRef.current(text, heard),
      now: () => ({
        moment: at === "about" ? "About you" : cur?.safety ? "Safety check" : `Question ${cur ? cur.n : ""} of 12`,
        question: cur?.safety ? null : askedAloud(state, at),
        answered: state.questions.filter((x) => state.answers[x.id] !== undefined).map((x) => `question ${x.n}`),
        still_to_ask: state.questions.filter((x) => state.answers[x.id] === undefined).map((x) => `question ${x.n}`),
        safety: !!cur?.safety,
      }),
    };
    // On this computer only, so the talk way can be walked through by a script exactly as the voice drives it.
    if (/^(localhost|127\.0\.0\.1)$/.test(window.location.hostname)) (window as unknown as { __kynexSignupVoice?: typeof signupVoice }).__kynexSignupVoice = signupVoice;
  });
  useEffect(
    () => () => {
      signupVoice.current = null;
    },
    [],
  );

  // If the microphone is on, Kynex is told what to ask whenever the screen moves by touch.
  const told = useRef<string | null | undefined>(undefined);
  const askKey = asking && state && at ? `${at}:${cur?.safety ? "safety" : askedAloud(state, at)}` : null;
  useEffect(() => {
    const changed = told.current !== askKey;
    told.current = askKey;
    if (!voiceOn || !changed || !askKey || !state || !at) return;
    if (fromVoice.current) {
      // The voice's own tool result already carries the next question.
      fromVoice.current = false;
      return;
    }
    if (cur?.safety) tellVoice(ai, "[screen] A sign-up safety question is on the screen. Read each line exactly as written, one at a time, and press Yes or No only on a clear yes or no.");
    else tellVoice(ai, `[screen] The sign-up has moved on. Ask this, once, then wait: "${askedAloud(state, at)}"`);
  }, [askKey, voiceOn]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!state || at === null) return q.isError ? <p className="p-6 text-bad">{(q.error as Error).message}</p> : <Loading />;
  if (state.stop) return <StopScreen kind={state.stop.kind} me={me} />;
  // Someone who finished the sign-up before the 12: their answers are the earlier ones, and they are not asked again.
  if (state.done && Object.keys(state.answers).length === 0) return <QuestionnaireClassic me={me} />;

  const firstName = me.displayName.split(/\s+/)[0] ?? "";
  const top = () => window.scrollTo({ top: 0 });
  const go = (to: At) => {
    setMessage(undefined);
    setTurn(null);
    top();
    setAt(to);
  };
  /** The question after this one that still needs an answer; the summary when there is none. */
  const after = (s: State12, id: Id12): At => {
    if (review || s.done) return "summary";
    const later = s.questions.find((x) => x.n > numberOf(id) && s.answers[x.id] === undefined);
    return later ? later.id : (s.next ?? "summary");
  };
  async function run(work: () => Promise<State12>, then: (s: State12) => void) {
    setMessage(undefined);
    setBusy(true);
    try {
      const s = await work();
      put(s);
      if (!s.stop) then(s);
    } catch (e) {
      setMessage(en ? (e as Error).message : T.cantReach.hi);
    } finally {
      setBusy(false);
    }
  }
  const answer = (id: Id12, value: unknown) =>
    run(
      () => save12(id, value),
      (s) => {
        setReview(false);
        go(after(s, id));
      },
    );
  const change = (to: Way) => {
    setWay(to);
    setKept(to);
    setTurn(null);
    if (to === "talk" && ai.available && !voiceOn) void ai.start();
  };

  // "Here is your first picture": only what the patient said, then the short movement test.
  if (picture) {
    const p = pictureOf(state, lang);
    const tests = testsState();
    const leave = (to: string) => {
      void qc.invalidateQueries({ queryKey: getGetMeQueryKey() });
      navigate(to);
    };
    return (
      <Flow>
        <div className="mt-[22px] flex items-center gap-4">
          <BodyMark picked={hurtsOf(state.answers.s1).map((h) => AREA[h.place] ?? h.place)} label={en ? "Where it hurts" : "कहाँ दर्द है"} height={170} />
          <h1 className="nx-q">
            {en ? `Thank you, ${firstName}.` : `शुक्रिया, ${firstName}।`}
            <br />
            {en ? "Here is your first picture." : "अब तक हमने आपके बारे में यह समझा।"}
          </h1>
        </div>
        <div className="nx-g nx-list mt-[18px]">
          {p.where && <Row12 icon="target" title={en ? "Where" : "कहाँ"} note={p.where} />}
          {p.howLong && <Row12 icon="clock" title={en ? "How long" : "कब से"} note={p.howLong} />}
          {p.worse && <Row12 icon="chart" title={en ? "What makes it worse" : "किससे बढ़ता है"} note={p.worse} />}
        </div>
        <p className="nx-sub mt-4 text-[15.5px] leading-normal">{en ? "Your physio reads all of this and confirms your plan." : "आपके फ़िज़ियो यह सब पढ़कर आपका plan पक्का करेंगे।"}</p>
        <FlowFoot>
          {tests === "none" ? (
            <>
              <button type="button" className="nx-pb" onClick={() => leave("/movement-tests")}>
                <NIco name="cam" />
                {en ? "Do the short movement test" : "छोटा movement test कीजिए"}
              </button>
              <button type="button" className="nx-sb mt-2.5" onClick={() => leave("/")}>
                {en ? "Later" : "बाद में"}
              </button>
              <p className="mt-2.5 text-center text-[13px] text-ink-soft">{en ? "About 2 minutes. You can stop at any time." : "लगभग 2 मिनट। जब चाहें, रोक दीजिए।"}</p>
            </>
          ) : (
            <button type="button" className="nx-pb" onClick={() => leave("/")}>
              {en ? "Go to my home" : "मेरे होम पर जाएँ"}
            </button>
          )}
        </FlowFoot>
      </Flow>
    );
  }

  // "Here's what I understood"; and, once the sign-up is finished, the same page under Account ("My answers").
  if (at === "summary" || (state.done && at !== "about" && !cur)) {
    const groups = summaryOf(state, lang);
    const open = (to: Id12 | "about") => {
      setReview(true);
      setWay(way ?? "tap");
      go(to);
    };
    return (
      <Flow>
        <Bar12 at={null} done={state.questions.filter((x) => state.answers[x.id] !== undefined).map((x) => x.n)} label={en ? "12 of 12" : "12 / 12"} en={en} onBack={() => (state.done ? navigate("/account") : go("s12"))} />
        <h1 className="nx-q mt-4">{state.done ? (en ? "What Kynex knows so far" : "Kynex अब तक क्या जानता है") : en ? "Here’s what I understood" : "मैंने यह समझा"}</h1>
        <p className="nx-sub mt-1.5">{en ? "Tap any line to change it." : "बदलने के लिए किसी भी लाइन पर टैप कीजिए।"}</p>
        <div className="nx-s12-sum mt-2">
          {groups.map((g) => (
            <button key={g.title} type="button" className="nx-sgrp" onClick={() => open(g.open)}>
              <span className="sgt block">{g.title}</span>
              <span className="sgx block">
                {g.bits.map((b, i) => (typeof b === "string" ? <span key={i}>{b}</span> : <b key={i}>{b.a}</b>))}
              </span>
            </button>
          ))}
        </div>
        <Message>{message}</Message>
        {!state.done && (
          <FlowFoot clear>
            <button type="button" className="nx-pb" disabled={busy || state.next !== null || !state.aboutDone} onClick={() => void run(finish12, () => (top(), setPicture(true)))}>
              {en ? "Yes, that’s right" : "हाँ, सही है"}
            </button>
            <button type="button" className="nx-txtb" onClick={() => (setWay(way ?? "tap"), go("s1"))}>
              {en ? "Change something" : "कुछ बदलना है"}
            </button>
          </FlowFoot>
        )}
        <KynexAI lang={lang} />
      </Flow>
    );
  }

  // The first screen: talk, or tap.
  if (way === null) {
    const ask = en ? "How would you like to answer my questions?" : "आप मेरे सवालों के जवाब कैसे देना चाहेंगे?";
    const sub = en ? "I can talk with you, or you can read the questions and tap your answers. Both ask the same 12 things." : "मैं आपसे बात कर सकता हूँ, या आप सवाल पढ़कर जवाब टैप कर सकते हैं। दोनों में वही 12 सवाल हैं।";
    return (
      <Flow>
        <div className="flex min-h-[46px] items-center">
          <RoundBack label={en ? "Back" : "पीछे"} onClick={() => navigate("/")} />
        </div>
        <div className="mt-[26px]">
          <KynexLine topic="" text={ask} />
          <p className="nx-sub mt-2.5 text-[16.5px] leading-snug">{sub}</p>
        </div>
        <div className="nx-s12-ways">
          <button
            type="button"
            className="nx-g nx-s12-way"
            onClick={() => {
              setWay("talk");
              if (ai.available) void ai.start();
            }}
          >
            <span className="wi">
              <NIco name="wave" />
            </span>
            <span className="wt">
              <b>{en ? "Talk to Kynex" : "Kynex से बात कीजिए"}</b>
              <small>{en ? "I ask, you answer in your own words" : "मैं पूछूँगा, आप अपने शब्दों में बताइए"}</small>
            </span>
            <NIco name="chev" />
          </button>
          <button type="button" className="nx-g nx-s12-way" onClick={() => setWay("tap")}>
            <span className="wi">
              <NIco name="list" />
            </span>
            <span className="wt">
              <b>{en ? "Answer on the screen" : "स्क्रीन पर जवाब दीजिए"}</b>
              <small>{en ? "One question at a time. Tap your answer" : "एक बार में एक सवाल। जवाब टैप कीजिए"}</small>
            </span>
            <NIco name="chev" />
          </button>
        </div>
        {ai.available && (
          <p className="nx-or mt-5 text-[14.5px]">
            <NIco name="wave" />
            {en ? "You can also just say “talk” or “screen”." : "आप बस “बात” या “स्क्रीन” भी कह सकते हैं।"}
          </p>
        )}
        <p className="nx-sub mt-3.5 text-[14.5px]">{en ? "You can change at any time. Your answers are kept." : "आप कभी भी बदल सकते हैं। आपके जवाब सेव रहेंगे।"}</p>
        <KynexAI lang={lang} prompt={{ key: "signup-way", text: ask, aloud: `${ask} ${en ? "You can talk with me, or answer on the screen." : "आप मुझसे बात कर सकते हैं, या स्क्रीन पर जवाब दे सकते हैं।"}`, choices: [], voiceOnly: true }} />
      </Flow>
    );
  }

  // The microphone is refused, or this phone has no voice: the screen way starts by itself.
  if (way === "talk" && !micSeen && (ai.state === "nomic" || !ai.available)) {
    return (
      <Flow>
        <div className="flex min-h-[46px] items-center">
          <RoundBack label={en ? "Back" : "पीछे"} onClick={() => setWay(null)} />
        </div>
        <div className="flex flex-1 flex-col items-center pt-10 text-center">
          <span className="nx-bigic">
            <NIco name="wave" />
          </span>
          <h1 className="nx-q mt-[18px]">
            {en ? "No problem." : "कोई बात नहीं।"}
            <br />
            {en ? "We will use the screen." : "हम स्क्रीन पर करेंगे।"}
          </h1>
          <p className="nx-sub mt-2 max-w-[330px]">
            {en ? "Kynex cannot use the microphone on this phone right now. You can turn it on later and change to talking at any time." : "Kynex अभी इस फ़ोन का माइक इस्तेमाल नहीं कर पा रहा। आप बाद में इसे चालू करके कभी भी बात करना चुन सकते हैं।"}
          </p>
        </div>
        <FlowFoot>
          <button type="button" className="nx-pb" onClick={() => (setMicSeen(true), setWay("tap"))}>
            {en ? "Answer on the screen" : "स्क्रीन पर जवाब दीजिए"}
          </button>
          <Link href="/permissions" className="nx-txtb">
            {en ? "How to turn the microphone on" : "माइक कैसे चालू करें"}
          </Link>
        </FlowFoot>
      </Flow>
    );
  }

  const done = state.questions.filter((x) => state.answers[x.id] !== undefined && x.id !== at).map((x) => x.n);
  const keptLine = kept && (
    <p className="nx-s12-kept">
      <NIco name="check" />
      {kept === "tap" ? (en ? "You are now answering on the screen. Your answers so far are kept." : "अब आप स्क्रीन पर जवाब दे रहे हैं। अब तक के जवाब सेव हैं।") : en ? "You are now talking to Kynex. Your answers so far are kept." : "अब आप Kynex से बात कर रहे हैं। अब तक के जवाब सेव हैं।"}
    </p>
  );
  const foot = (next?: React.ReactNode) => (
    <FlowFoot clear>
      {next}
      <SwitchWay to={way === "talk" ? "tap" : "talk"} lang={lang} onClick={() => change(way === "talk" ? "tap" : "talk")} />
      <Link href="/" className="nx-txtb">
        {T.later[lang]}
      </Link>
    </FlowFoot>
  );

  if (at === "about") {
    return (
      <AboutYou
        state={state}
        lang={lang}
        busy={busy}
        message={message}
        keptLine={keptLine}
        onBack={() => (review ? (setReview(false), go("summary")) : setWay(null))}
        onSave={(about) =>
          run(
            () => saveAbout(about),
            (s) => {
              const back = review;
              setReview(false);
              go(back || s.done ? "summary" : (s.next ?? "summary"));
            },
          )
        }
      />
    );
  }

  if (!cur) return <Loading />;
  const n = cur.n;
  const onBack = () => (review ? (setReview(false), go("summary")) : n === 1 ? go("about") : go(`s${n - 1}` as Id12));
  const bar = <Bar12 at={n} done={done} label={en ? `${n} of 12` : `${n} / 12`} en={en} onBack={onBack} />;
  const topic = cur.safety ? T.safety[lang] : "";

  // The safety questions, on both ways: answered on the screen, never from what was said.
  if (cur.safety) {
    return (
      <SafetyQuestion
        key={`${cur.id}:${cur.options.join("|")}:${way}`}
        q={cur}
        value={state.answers[cur.id]}
        way={way}
        lang={lang}
        busy={busy}
        bar={bar}
        keptLine={keptLine}
        message={message}
        foot={foot}
        voiceOn={voiceOn}
        onSave={(value) => void answer(cur.id, value)}
      />
    );
  }

  // Talking: Kynex's question, and what it hears. Nothing else is on the screen.
  if (way === "talk") {
    const asked = askedAloud(state, at) ?? promptOf(cur, lang);
    const shown = cur.id === "s1" && hurtsOf(state.answers.s1).length ? asked.split(/(?<=[?？])\s/)[0]! : asked;
    const line = turn && turn.ack && !/^(Thank you, that helps\.|शुक्रिया, इससे मदद मिलेगी।)$/.test(turn.ack) ? `${turn.ack} ${shown}` : shown;
    return (
      <Flow>
        {bar}
        {keptLine}
        <KynexLine topic={topic} text={line} />
        <div className="nx-g nx-heardc" aria-live="polite">
          <small>{ai.heard && voiceOn ? (en ? "You are saying" : "आप कह रहे हैं") : turn ? (en ? "You said" : "आपने कहा") : voiceOn ? (en ? "Kynex is listening" : "Kynex सुन रहा है") : en ? "To answer by talking" : "बोलकर जवाब देने के लिए"}</small>
          {ai.heard && voiceOn ? `“${ai.heard}”` : turn ? `“${turn.said}”` : voiceOn ? <span className="text-ink-soft">{sayHint(cur, state.answers, lang)}</span> : <span className="text-ink-soft">{en ? "Tap the round Kynex button, then speak." : "गोल Kynex बटन दबाइए, फिर बोलिए।"}</span>}
        </div>
        {(turn || (ai.heard && voiceOn)) && <p className="nx-or">{sayHint(cur, state.answers, lang)}</p>}
        <Message>{message}</Message>
        {foot()}
        <KynexAI lang={lang} />
      </Flow>
    );
  }

  // On the screen: one question, tap the answer.
  return (
    <Flow>
      {bar}
      {keptLine}
      <KynexLine topic={topic} text={promptOf(cur, lang)} sub={cur.kind === "many" ? T.tickAll[lang] : cur.kind === "places" ? (en ? "Tap each place that hurts." : "जहाँ-जहाँ दर्द है, वहाँ टैप कीजिए।") : undefined} />
      <div className="mt-4">
        {cur.kind === "places" ? (
          <Places key="s1" value={hurtsOf(state.answers.s1)} lang={lang} busy={busy} foot={foot} message={message} onSave={(hurts) => void answer("s1", hurts)} />
        ) : cur.kind === "one" ? (
          <OneTap options={cur.options} value={state.answers[cur.id]} lang={lang} busy={busy} onPick={(o) => void answer(cur.id, o)} />
        ) : (
          <Many key={`${cur.id}:${cur.options.join("|")}`} q={cur} value={state.answers[cur.id]} lang={lang} busy={busy} foot={foot} message={message} onSave={(v) => void answer(cur.id, v)} />
        )}
      </div>
      {cur.kind === "one" && (
        <>
          <Message>{message}</Message>
          {foot()}
        </>
      )}
      <KynexAI lang={lang} />
    </Flow>
  );
}

type Foot = (next?: React.ReactNode) => React.ReactNode;

/** Tick all that apply, then Next. */
function Many({ q, value, lang, busy, foot, message, onSave }: { q: Q12; value: unknown; lang: Lang; busy: boolean; foot: Foot; message?: string; onSave: (v: string[]) => void }) {
  const [picked, setPicked] = useState<string[]>(Array.isArray(value) ? (value as string[]).filter((v) => q.options.includes(v)) : []);
  return (
    <>
      <TickAll q={q} picked={picked} lang={lang} busy={busy} showNone onChange={setPicked} />
      <Message>{message}</Message>
      {foot(
        <button type="button" className="nx-pb" disabled={busy || picked.length === 0} onClick={() => onSave(picked)}>
          {T.next[lang]}
        </button>,
      )}
    </>
  );
}

/** Question 1 on the screen: tap a place, then its exact spot (the neck and the back), then how bad it is there. */
function Places({ value, lang, busy, foot, message, onSave }: { value: Hurt[]; lang: Lang; busy: boolean; foot: Foot; message?: string; onSave: (hurts: Hurt[]) => void }) {
  const en = lang === "en";
  const [hurts, setHurts] = useState<Hurt[]>(value);
  const [open, setOpen] = useState<string | null>(pendingIn(value)?.place ?? null);
  /** Once the exact spot is picked its list folds to that one line; a tap on the line opens the list again. */
  const [spotOpen, setSpotOpen] = useState(false);
  const places = ["Neck", "Upper back", "Lower back", "Hip", "Shoulder", "Knee", "Elbow", "Wrist", "Ankle"];
  const tap = (place: string) => {
    if (!hurts.some((h) => h.place === place)) {
      setHurts([...hurts, { place }]);
      setOpen(place);
    } else if (open === place) {
      // A second tap on the open place takes it away.
      const rest = hurts.filter((h) => h.place !== place);
      setHurts(rest);
      setOpen(pendingIn(rest)?.place ?? null);
    } else setOpen(place);
  };
  const set = (place: string, part: Partial<Hurt>) => {
    const next = hurts.map((h) => (h.place === place ? { ...h, ...part } : h));
    setHurts(next);
    if (part.spot) setSpotOpen(false);
    // Once this place is complete, the next one that still needs an answer opens.
    const mine = next.find((h) => h.place === place)!;
    if (mine.level && (!SPINE.includes(place) || mine.spot)) setOpen(pendingIn(next)?.place ?? place);
  };
  const h = hurts.find((x) => x.place === open);
  const needsSpot = !!h && SPINE.includes(h.place);
  const ready = hurts.length > 0 && pendingIn(hurts) === null;
  return (
    <>
      <div className="flex items-center gap-2">
        <BodyMark picked={hurts.map((x) => AREA[x.place] ?? x.place)} label={en ? "Where it hurts" : "कहाँ दर्द है"} height={138} />
        <div className="nx-chips flex-1">
          {places.map((p) => {
            const mine = hurts.find((x) => x.place === p);
            return (
              <button key={p} type="button" aria-pressed={!!mine} className={open === p ? "nx-s12-open" : ""} disabled={busy} onClick={() => tap(p)}>
                {opt(p, lang)}
                {mine && mine.level && (!SPINE.includes(p) || mine.spot) && <NIco name="check" />}
              </button>
            );
          })}
        </div>
      </div>
      {h && (
        <div className="nx-g nx-s12-lv">
          {needsSpot && (
            <>
              <p className="pt">{en ? `${opt(h.place, lang)}: where exactly?` : `${opt(h.place, lang)}: ठीक कहाँ?`}</p>
              {(SPOTS[h.place] ?? [])
                .filter((s) => !h.spot || spotOpen || h.spot === s)
                .map((s) => (
                  <button key={s} type="button" className="nx-s12-opt" aria-pressed={h.spot === s} disabled={busy} onClick={() => (h.spot === s && !spotOpen ? setSpotOpen(true) : set(h.place, { spot: s }))}>
                    {opt(s, lang)}
                  </button>
                ))}
            </>
          )}
          {(!needsSpot || h.spot) && (
            <>
              <p className="pt">{en ? `${opt(h.place, lang)}: how bad is it?` : `${opt(h.place, lang)}: दर्द कितना है?`}</p>
              {LEVELS.map((l) => (
                <button key={l} type="button" className="nx-s12-opt" aria-pressed={h.level === l} disabled={busy} onClick={() => set(h.place, { level: l })}>
                  {opt(l, lang)}
                </button>
              ))}
            </>
          )}
        </div>
      )}
      <Message>{message}</Message>
      {foot(
        <button type="button" className="nx-pb" disabled={busy || !ready} onClick={() => onSave(hurts)}>
          {T.next[lang]}
        </button>,
      )}
    </>
  );
}

/**
 * A safety question (2 or 3). On the screen way: tick each line felt, or press "None of these". On the talk way each
 * line is asked in turn and answered Yes or No. Either way the answer is given on the screen, a "no" can never be
 * saved as a "yes", and "None of these" is only ever pressed by hand. An answer that would stop the sign-up is
 * checked once first.
 */
function SafetyQuestion({ q, value, way, lang, busy, bar, keptLine, message, foot, voiceOn, onSave }: { q: Q12; value: unknown; way: Way; lang: Lang; busy: boolean; bar: React.ReactNode; keptLine: React.ReactNode; message?: string; foot: Foot; voiceOn: boolean; onSave: (v: unknown) => void }) {
  const en = lang === "en";
  const lines = q.options.filter((o) => o !== q.none);
  const had = Array.isArray(value) ? (value as string[]) : [];
  const [picked, setPicked] = useState<string[]>(had.filter((v) => q.options.includes(v) && v !== q.none));
  /** The talk way: each line's yes or no so far. */
  const [yn, setYn] = useState<Record<string, boolean>>(Array.isArray(value) ? Object.fromEntries(lines.map((l) => [l, had.includes(l)])) : {});
  const [confirming, setConfirming] = useState<string[] | null>(null);
  const save = (v: unknown) => {
    const risky = Array.isArray(v) ? (v as string[]).filter((x) => STOPPING.includes(x)) : [];
    if (risky.length && !risky.every((x) => had.includes(x))) return setConfirming(v as string[]);
    onSave(v);
  };
  const confirm = confirming && (
    <ConfirmStop
      prompt={confirming.filter((x) => STOPPING.includes(x)).map((x) => opt(x, lang)).join(". ")}
      en={en}
      onYes={() => {
        const v = confirming;
        setConfirming(null);
        onSave(v);
      }}
      onNo={() => setConfirming(null)}
    />
  );
  const sub = way === "talk" ? (en ? "I ask everyone, and I ask each one directly." : "मैं यह सबसे पूछता हूँ, और हर बात सीधे पूछता हूँ।") : q.kind === "many" ? (en ? "Tick each one you have felt. I ask everyone." : "जो-जो महसूस हुआ है, उसे चुनिए। मैं यह सबसे पूछता हूँ।") : undefined;
  const head = <KynexLine topic={T.safety[lang]} text={promptOf(q, lang)} sub={sub} />;

  // Yes or no (question 3 for joints): two large buttons on both ways.
  if (q.kind === "one") {
    return (
      <Flow>
        {bar}
        {keptLine}
        {head}
        <div className="mt-4">
          <OneTap options={q.options} value={value} lang={lang} busy={busy} big onPick={(o) => save(o)} />
        </div>
        {voiceOn && (
          <p className="nx-or">
            <NIco name="wave" />
            {en ? "Or just answer aloud: yes or no." : "या बोलकर जवाब दीजिए: हाँ या नहीं।"}
          </p>
        )}
        <Message>{message}</Message>
        {foot()}
        <KynexAI lang={lang} />
      </Flow>
    );
  }

  if (way === "talk") {
    const current = lines.find((l) => yn[l] === undefined);
    const yes = lines.filter((l) => yn[l]);
    return (
      <Flow>
        {bar}
        {keptLine}
        {head}
        <div className="nx-g mt-4 px-4 py-1">
          {lines.map((l) => {
            const v = yn[l];
            const isCur = l === current;
            return (
              <div key={l} className={`nx-srow ${isCur ? "cur" : v !== undefined ? "done" : ""}`}>
                <span className="rl">
                  {isCur && <small>{en ? "Kynex is asking" : "Kynex पूछ रहा है"}</small>}
                  {opt(l, lang)}
                </span>
                {isCur ? (
                  <span className="yn">
                    <button type="button" className="nx-cb" disabled={busy} onClick={() => setYn({ ...yn, [l]: true })}>
                      {en ? "Yes" : "हाँ"}
                    </button>
                    <button type="button" className="nx-cb" disabled={busy} onClick={() => setYn({ ...yn, [l]: false })}>
                      {en ? "No" : "नहीं"}
                    </button>
                  </span>
                ) : v !== undefined ? (
                  <button type="button" className={`ans ${v ? "yes" : ""}`} aria-label={`${opt(l, lang)}: ${v ? (en ? "Yes" : "हाँ") : en ? "No" : "नहीं"}. ${en ? "Change" : "बदलें"}`} disabled={busy} onClick={() => setYn(Object.fromEntries(Object.entries(yn).filter(([k]) => k !== l)))}>
                    <NIco name="check" />
                    {v ? (en ? "Yes" : "हाँ") : en ? "No" : "नहीं"}
                  </button>
                ) : null}
              </div>
            );
          })}
        </div>
        <Message>{message}</Message>
        {foot(
          <>
            {current ? (
              <button type="button" className="nx-sb" disabled={busy} onClick={() => save(yes.length ? yes : [q.none!])}>
                {yes.length ? (en ? "None of the others" : "बाकी में से कोई नहीं") : T.none[lang]}
              </button>
            ) : (
              <button type="button" className="nx-pb" disabled={busy} onClick={() => save(yes.length ? yes : [q.none!])}>
                {en ? "Continue" : "आगे बढ़ें"}
              </button>
            )}
            <p className="nx-or justify-center">
              <NIco name="wave" />
              {en ? "Answer each one aloud: yes or no." : "हर एक का जवाब बोलकर दीजिए: हाँ या नहीं।"}
            </p>
          </>,
        )}
        {confirm}
        <KynexAI lang={lang} />
      </Flow>
    );
  }

  return (
    <Flow>
      {bar}
      {keptLine}
      {head}
      <div className="mt-4">
        <TickAll q={q} picked={picked} lang={lang} busy={busy} showNone={false} onChange={setPicked} />
      </div>
      <Message>{message}</Message>
      {foot(
        <button type="button" className="nx-pb" disabled={busy} onClick={() => save(picked.length ? picked : [q.none!])}>
          {picked.length ? T.next[lang] : T.none[lang]}
        </button>,
      )}
      {confirm}
      <KynexAI lang={lang} />
    </Flow>
  );
}

/** About you: gender, age, height and weight, entered directly on one short screen. Not one of the 12. */
function AboutYou({ state, lang, busy, message, keptLine, onBack, onSave }: { state: State12; lang: Lang; busy: boolean; message?: string; keptLine: React.ReactNode; onBack: () => void; onSave: (about: { gender: Gender; age?: number; heightCm: number; weightKg: number }) => void }) {
  const en = lang === "en";
  const a = state.about;
  const [gender, setGender] = useState<Gender | null>(a.gender);
  const [age, setAge] = useState(a.age === null ? "" : String(a.age));
  const [hUnit, setHUnit] = useState<"cm" | "ft">("cm");
  const [wUnit, setWUnit] = useState<"kg" | "lb">("kg");
  /** What is typed in each box, as typed. Feet and inches, and pounds, are turned into cm and kg when saved. */
  const [cm, setCm] = useState(a.heightCm === null ? "" : String(a.heightCm));
  const [ft, setFt] = useState("");
  const [inch, setInch] = useState("");
  const [wt, setWt] = useState(a.weightKg === null ? "" : String(a.weightKg));
  // What the patient says aloud is put in the boxes as it is understood.
  useEffect(() => {
    if (a.age !== null) setAge(String(a.age));
    if (a.heightCm !== null) (setHUnit("cm"), setCm(String(a.heightCm)));
    if (a.weightKg !== null) (setWUnit("kg"), setWt(String(a.weightKg)));
    if (a.gender) setGender(a.gender);
  }, [a.age, a.heightCm, a.weightKg, a.gender]);
  const num = (s: string) => (/^\d{1,3}$/.test(s) ? Number(s) : NaN);
  const within = (n: number, r: { min: number; max: number }) => n >= r.min && n <= r.max;
  const ageN = num(age);
  const cmN = hUnit === "cm" ? num(cm) : Math.round(num(ft) * 30.48 + (inch ? num(inch) : 0) * 2.54);
  const kgN = wUnit === "kg" ? num(wt) : Math.round(num(wt) / 2.2046);
  const ok = !!gender && (a.ageKnown || within(ageN, a.ranges.age)) && within(cmN, a.ranges.heightCm) && within(kgN, a.ranges.weightKg);
  /** Changing the unit keeps the height or weight already entered. */
  const heightIn = (u: "cm" | "ft") => {
    if (u === hUnit) return;
    if (u === "ft" && Number.isFinite(cmN)) (setFt(String(Math.floor(cmN / 30.48))), setInch(String(Math.round(cmN / 2.54) % 12)));
    if (u === "cm" && Number.isFinite(cmN)) setCm(String(cmN));
    setHUnit(u);
  };
  const weightIn = (u: "kg" | "lb") => {
    if (u === wUnit) return;
    if (Number.isFinite(kgN)) setWt(String(u === "lb" ? Math.round(kgN * 2.2046) : kgN));
    setWUnit(u);
  };
  const digits = (s: string, max = 3) => s.replace(/\D/g, "").slice(0, max);
  const unit = <U extends string>(value: U, options: [U, U], pick: (u: U) => void) => (
    <span className="un">
      {options.map((u) => (
        <button key={u} type="button" aria-pressed={value === u} onClick={() => pick(u)}>
          {u}
        </button>
      ))}
    </span>
  );
  return (
    <Flow>
      <div className="flex min-h-[46px] items-center gap-2.5">
        <RoundBack label={en ? "Back" : "पीछे"} onClick={onBack} />
        <div className="nx-segs nx-s12-segs" aria-hidden>
          {Array.from({ length: 12 }, (_, i) => (
            <i key={i} />
          ))}
        </div>
        <span className="nx-cvcnt">{en ? "Before we begin" : "शुरू करने से पहले"}</span>
      </div>
      {keptLine}
      <KynexLine topic="" text={en ? "First, a little about you." : "पहले, थोड़ा आपके बारे में।"} />
      <p className="nx-s12-lab mt-4">{en ? "Gender" : "Gender"}</p>
      <div className="nx-s12-g2">
        {(Object.keys(GENDER) as Gender[]).map((g) => (
          <button key={g} type="button" className="nx-s12-opt" aria-pressed={gender === g} disabled={busy} onClick={() => setGender(g)}>
            {GENDER[g][lang]}
          </button>
        ))}
      </div>
      <div className="mt-4 flex flex-col gap-[9px]">
        <label className="nx-g nx-s12-f">
          <span className="fl">{en ? "Age" : "उम्र"}</span>
          {a.ageKnown ? <span className="fv">{a.age}</span> : <input className="fv" inputMode="numeric" autoComplete="off" aria-label={en ? "Age in years" : "उम्र, साल में"} value={age} onChange={(e) => setAge(digits(e.target.value))} placeholder="–" />}
          <small>{en ? "years" : "साल"}</small>
        </label>
        <div className="nx-g nx-s12-f">
          <span className="fl">{en ? "Height" : "Height"}</span>
          {hUnit === "cm" ? (
            <>
              <input className="fv" inputMode="numeric" autoComplete="off" aria-label={en ? "Height in centimetres" : "Height, cm में"} value={cm} onChange={(e) => setCm(digits(e.target.value))} placeholder="–" />
              <small>cm</small>
            </>
          ) : (
            <>
              <input className="fv short" inputMode="numeric" autoComplete="off" aria-label={en ? "Height, feet" : "Height, feet"} value={ft} onChange={(e) => setFt(digits(e.target.value, 1))} placeholder="–" />
              <small>ft</small>
              <input className="fv short" inputMode="numeric" autoComplete="off" aria-label={en ? "Height, inches" : "Height, inch"} value={inch} onChange={(e) => setInch(digits(e.target.value, 2))} placeholder="–" />
              <small>in</small>
            </>
          )}
          {unit(hUnit, ["cm", "ft"], heightIn)}
        </div>
        <div className="nx-g nx-s12-f">
          <span className="fl">{en ? "Weight" : "वज़न"}</span>
          <input
            className="fv"
            inputMode="numeric"
            autoComplete="off"
            aria-label={en ? `Weight in ${wUnit}` : `वज़न, ${wUnit} में`}
            value={wt}
            onChange={(e) => setWt(digits(e.target.value))}
            placeholder="–"
          />
          <small>{wUnit}</small>
          {unit(wUnit, ["kg", "lb"], weightIn)}
        </div>
      </div>
      <p className="nx-or">
        <NIco name="wave" />
        {en ? "Tap a box to enter the number, or just say it." : "नंबर लिखने के लिए बॉक्स पर टैप कीजिए, या बोलकर बताइए।"}
      </p>
      <Message>{message}</Message>
      <FlowFoot clear>
        <button type="button" className="nx-pb" disabled={busy || !ok} onClick={() => gender && onSave({ gender, ...(a.ageKnown ? {} : { age: ageN }), heightCm: cmN, weightKg: kgN })}>
          {T.next[lang]}
        </button>
      </FlowFoot>
      <KynexAI lang={lang} />
    </Flow>
  );
}
