import { getGetMeQueryKey, type Me, type Question } from "@kynex/api-client-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { FinishLater } from "../../components/FinishLater.tsx";
import { useAssistant } from "../../components/next/Assistant.tsx";
import { BodyFigure, BodyMark } from "../../components/next/BodyFigure.tsx";
import { LocationStep } from "../../components/centres/LocationStep.tsx";
import { RoundBack } from "../../components/next/Flow.tsx";
import { KynexAI } from "../../components/next/KynexAI.tsx";
import { NIco } from "../../components/next/NIco.tsx";
import { KynexLine, useCalm } from "../../components/signup/parts.tsx";
import { Bar12, Message, numberOf, OneTap, Page12, Row12, SwitchWay, TickAll } from "../../components/signup12/parts.tsx";
import { Loading } from "../../components/ui.tsx";
import { putMicOff } from "../../lib/assistant/mic-ask.ts";
import type { Centre } from "../../lib/centres/api.ts";
import { savedLine } from "../../lib/centres/words.ts";
import { useLang } from "../../lib/lang.ts";
import { questionText } from "../../lib/questions-hi.ts";
import { moveOnFrom, safetyButton } from "../../lib/signup-flow.ts";
import { DETAILED_PATH } from "../../lib/detailed/api.ts";
import { fetchPlan, PLAN_KEY } from "../../lib/shop/api.ts";
import { signupVoice, tellVoice, type SignupHeard } from "../../lib/signup/voice.ts";
import { setTestsState } from "../../lib/signup/tests.ts";
import { fetch12, finish12, KEY12, said12, save12, saveAbout, type Gender, type Hurt, type Id12, type Q12, type State12 } from "../../lib/signup12/api.ts";
import { GENDER, hurtsOf, labelsOf, LEVELS, opt, pendingIn, pictureOf, promptOf, sayHint, SPINE, spokenFor, SPOTS, summaryOf, T, type Lang } from "../../lib/signup12/words.ts";
import { useSeenLast } from "../../lib/use-seen-last.ts";
import { useTapPause } from "../../lib/use-tap-pause.ts";
import { Sheet } from "../PatientHome.tsx";
import { BodyPage, InfoPage, QuestionnaireClassic } from "./QuestionnaireClassic.tsx";
import { PLAN_FIRST } from "./PlanPages.tsx";
import { ConfirmStop, StopScreen } from "./QuestionnaireConversation.tsx";

type Way = "talk" | "tap";
/**
 * The screen the patient is on. Before question 1, and not counted: where they live and the centres near them, gender, then age, height and weight on the
 * rulers, then "The QI Spine way". Then the 12. Then "You are not alone", and "Here's what I understood".
 */
type At = "place" | "gender" | "body" | "way" | Id12 | "alone" | "summary";

const WAY_KEY = "kynex.signup.way";
function savedWay(): Way | null {
  try {
    const v = localStorage.getItem(WAY_KEY);
    return v === "talk" || v === "tap" ? v : null;
  } catch {
    return null;
  }
}
/** The nine places of question 1 under the names the body picture uses. */
const AREA: Record<string, string> = { Wrist: "Wrist or hand", Ankle: "Ankle or foot" };
const PLACE_OF: Record<string, string> = { "Wrist or hand": "Wrist", "Ankle or foot": "Ankle" };
const PLACES = ["Neck", "Upper back", "Lower back", "Hip", "Shoulder", "Knee", "Elbow", "Wrist", "Ankle"];
/** Answers to the safety question that stop the sign-up get one check first, so a wrong tap can be put right. */
const STOPPING = ["A change in bladder or bowel control", "Numbness around the private parts, buttocks or inner thighs"];
/** About you is kept under the published sheet's own questions. */
const ABOUT_IDS = { gender: "1.2", age: "1.3", heightCm: "5.1", weightKg: "5.2" } as const;
const GENDER_Q = { questionId: "1.2", prompt: "To begin, are you…" };

/**
 * THE SIGN-UP WITH THE PROJECT HEAD'S 12 QUESTIONS (approved 23 Dec 2026, version 4 drawings; on unless the server's
 * KYNEX_NEW_SIGNUP is "off", see QuestionnairePage.tsx).
 *
 * The first screen asks, aloud where the phone allows, whether to talk to Kynex or to answer on the screen. Both ways
 * ask the same 12, counted "1 of 12". Talking: Kynex asks, takes in everything that is said and does not ask for it
 * again. On the screen: one question at a time, tap the answer; nobody types a story. The way can be changed at any
 * time and the answers are kept. If the microphone is refused, the screen way starts.
 *
 * Kept from the sign-up of before, at the project head's word (screen recording, 23 Dec 2026), and not counted: gender,
 * the rulers for age, height and weight, "The QI Spine way" before question 1, "You are not alone" after question 12,
 * and the front and back body figure for question 1.
 *
 * Questions 2 and 3 are the safety questions: each line is answered by a clear yes or no on the screen, never taken
 * from what was said, and "None of these" is only pressed by hand. Then "Here's what I understood", the first picture
 * (which only repeats what the patient said), and from there the detailed assessment (DetailedAssessment.tsx).
 *
 * Every page keeps its main button in sight without scrolling, moves on only from the question that was answered, and
 * ignores taps for a moment after it comes up (lib/signup-flow.ts). No algorithm: nothing here names a condition or
 * says how serious anything is.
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
  /** No centre near them: what Kynex at home gives them comes next, once, before the detailed assessment. */
  const [offerPlan, setOfferPlan] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string>();
  /** The last thing the patient said, and Kynex's one line back. */
  const [turn, setTurn] = useState<{ said: string; ack: string } | null>(null);
  /** Shown once after changing from one way to the other. */
  const [kept, setKept] = useState<Way | null>(null);
  /** The centre just chosen on "Where do you live?", shown once on the page that follows. */
  const [centre, setCentre] = useState<Centre | null>(null);
  /** "We will use the screen" has been read and passed. */
  const [micSeen, setMicSeen] = useState(false);
  const fromVoice = useRef(false);
  /** The safety line being asked on the talk way, as it reads on the screen. */
  const safetyLine = useRef<string | null>(null);
  // A second tap must never land on the page that comes next.
  useTapPause(`${picture}:${way}:${at}`);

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
  const numbersDone = (s: State12) => s.about.age !== null && s.about.heightCm !== null && s.about.weightKg !== null;
  /** Where someone coming back carries on: the first thing still to answer. */
  const firstOpen = (s: State12): At => (!s.done && !s.placeDone ? "place" : !s.about.gender ? "gender" : !numbersDone(s) ? "body" : (s.next ?? "summary"));

  useEffect(() => {
    if (at === null && state) {
      setAt(firstOpen(state));
      if (!state.done) setTestsState("none");
    }
  }, [state]); // eslint-disable-line react-hooks/exhaustive-deps

  const cur = state && at && /^s\d+$/.test(at) ? state.questions.find((x) => x.id === at) : undefined;
  const voiceOn = ai.state === "listening" || ai.state === "waiting" || ai.state === "speaking" || ai.state === "connecting";
  const live = !!state && !state.stop && !picture && at !== null && !(state.done && Object.keys(state.answers).length === 0);
  const firstAsk = en ? "How would you like to take the assessment?" : "आप ये assessment कैसे लेना चाहेंगे?";

  /** What is being asked before question 1, as the voice asks it. */
  const aboutAsk = (s: State12, where: At): { id: string; text: string } | null => {
    if (where === "gender") return { id: ABOUT_IDS.gender, text: en ? "To begin, are you a woman or a man?" : "शुरू करने के लिए बताइए, आप महिला हैं या पुरुष?" };
    if (where !== "body") return null;
    const a = s.about;
    if (a.age === null) return { id: ABOUT_IDS.age, text: en ? "How old are you?" : "आपकी उम्र क्या है?" };
    if (a.heightCm === null) return { id: ABOUT_IDS.heightCm, text: en ? "How tall are you?" : "आपकी height कितनी है?" };
    if (a.weightKg === null) return { id: ABOUT_IDS.weightKg, text: en ? "How much do you weigh?" : "आपका वज़न कितना है?" };
    return null;
  };
  const askedAloud = (s: State12, where: At): string | null => {
    const x = s.questions.find((y) => y.id === where);
    return x ? spokenFor(x, s.answers, lang) : (aboutAsk(s, where)?.text ?? null);
  };
  /**
   * The next screen going forward. The two pages that only inform come up once on the way: "The QI Spine way" before
   * question 1, "You are not alone" after question 12.
   */
  const onward = (s: State12, from: At): At => {
    if (review || s.done) return "summary";
    if (from === "place") return firstOpen(s);
    if (from === "gender") return numbersDone(s) ? "way" : "body";
    if (from === "body") return s.about.gender ? "way" : "gender";
    if (from === "alone") return "summary";
    if (from === "way") return s.next ?? "alone";
    if (from === "summary") return "summary";
    const later = s.questions.find((x) => x.n > numberOf(from) && s.answers[x.id] === undefined);
    return later ? later.id : (s.next ?? "alone");
  };

  /** The patient's own words, handed over by the voice: understood on the server, saved, and the screen moves on. */
  async function said(text: string, heard?: string): Promise<SignupHeard> {
    const none = (note: string): SignupHeard => ({ ok: false, understood: [], not_sure: null, next_question: null, note });
    if (!state || !at) return none("The sign-up is still loading.");
    if (way === null) return none("The first screen is up. The patient chooses by pressing Talk to Kynex or Answer on the screen; press the one they ask for.");
    if (cur?.safety) return none("This is a safety question. Read the line being asked exactly as written, and press the Yes or No button only on a clear yes or no. Never infer an answer. None of these is pressed by the patient's own hand.");
    if (at === "way" || at === "alone") return none("This page only gives information. The patient presses Continue when they have read it.");
    const hurts = hurtsOf(state.answers.s1);
    const pend = cur?.id === "s1" ? pendingIn(hurts) : null;
    const options = cur ? (cur.id === "s1" ? (pend?.part === "spot" ? (SPOTS[pend.place] ?? []) : pend?.part === "level" ? LEVELS : cur.options) : cur.options) : [];
    const focus = cur?.id ?? aboutAsk(state, at)?.id;
    let res;
    try {
      res = await said12(text, lang, focus, labelsOf(options, lang));
    } catch {
      return none("The Kynex server could not be reached. Ask the patient to tap the answer on the screen.");
    }
    put(res.state);
    if (res.state.stop) return none("The sign-up has stopped and the screen asks the patient to call the clinic. Say nothing more about the questions.");
    const shownAs = heard && heard.trim().length >= text.length * 0.6 ? heard.trim() : text;
    setTurn({ said: shownAs, ack: res.heard.ack });
    const got = res.heard.keys.length > 0;
    const s = res.state;
    // Where the screen goes: it stays while what it asks is still open (and always on "Here's what I understood",
    // where a correction changes the answer and the page stays); otherwise on to the next thing to ask.
    let next: At = at;
    if (at === "gender" || at === "body") next = firstOpen(s) === at || (at === "gender" && !s.about.gender) ? at : onward(s, at);
    else if (cur) next = s.next === cur.id ? at : review ? "summary" : (s.next ?? "alone");
    fromVoice.current = true;
    if (next !== at) setReview(false);
    setAt((c) => moveOnFrom(c, at, next));
    const nextQ = s.questions.find((x) => x.id === next);
    return {
      ok: got,
      understood: res.heard.keys.map((k) => (/^s\d+$/.test(k) ? `question ${k.slice(1)}` : "something the app asks later")),
      not_sure: null,
      next_question: nextQ?.safety || next === "way" || next === "alone" || next === "summary" ? null : askedAloud(s, next),
      note: !got
        ? "Nothing could be saved from those words. Ask the same question again in a few words, or suggest answering on the screen."
        : next === "summary"
          ? "The screen shows what was understood. Ask the patient to check it and press Yes, that's right."
          : next === "way" || next === "alone"
            ? "A page that only gives information is on the screen now. Say one short line inviting the patient to read it and press Continue, then wait."
            : nextQ?.safety
              ? "The next question is a safety question: wait for the screen's message, then read each line exactly as written and wait for a clear yes or no."
              : "",
    };
  }
  const saidRef = useRef(said);
  saidRef.current = said;

  // The join with Kynex's voice (lib/signup/voice.ts): set on every screen that asks something, on both ways.
  const joined = live && !!state && !!at && !state.done && (way === null || at === "summary" || at === "gender" || at === "body" || !!cur);
  useEffect(() => {
    // "Where do you live?" talks with the voice itself (components/centres/LocationStep.tsx).
    if (at === "place" && way !== null) return;
    if (!joined || !state || !at) {
      signupVoice.current = null;
      return;
    }
    const kind = way === null ? "choice" : at === "summary" ? "review" : way;
    signupVoice.current = {
      said: (text, heard) => saidRef.current(text, heard),
      now: () => ({
        moment: way === null ? "How to answer" : at === "summary" ? "Here is what I understood" : at === "gender" || at === "body" ? "About you" : cur?.safety ? "Safety check" : `Question ${cur ? cur.n : ""} of 12`,
        // On a safety question: the one line being asked, exactly as it reads on the screen.
        question: way === null ? firstAsk : at === "summary" ? null : cur?.safety ? (safetyLine.current ?? promptOf(cur, lang)) : askedAloud(state, at),
        answered: state.questions.filter((x) => state.answers[x.id] !== undefined).map((x) => `question ${x.n}`),
        still_to_ask: state.questions.filter((x) => state.answers[x.id] === undefined).map((x) => `question ${x.n}`),
        safety: way !== null && !!cur?.safety,
        kind,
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

  // If the microphone is on, Kynex is told what to ask whenever the screen moves. (A safety question tells its own
  // lines, one at a time: see SafetyQuestion.)
  const told = useRef<string | null | undefined>(undefined);
  const askKey = live && state && at && way !== null ? `${at}:${cur?.safety ? "safety" : (askedAloud(state, at) ?? "")}` : null;
  useEffect(() => {
    const changed = told.current !== askKey;
    told.current = askKey;
    if (!voiceOn || !changed || !askKey || !state || !at) return;
    const byVoice = fromVoice.current;
    fromVoice.current = false;
    if (cur?.safety) return;
    if (at === "way" || at === "alone") return tellVoice(ai, `[screen] The page "${at === "way" ? "The QI Spine way" : "You are not alone"}" is on the screen. It only gives information. Say one short line inviting the patient to read it and press Continue, then wait.`);
    if (at === "summary") return tellVoice(ai, "[screen] The screen shows what was understood from the 12 questions. Ask the patient to check it and press Yes, that's right, or to tell you what to change.");
    // The voice's own tool result already carries the next question.
    if (byVoice) return;
    const ask = askedAloud(state, at);
    if (ask && way === "talk") tellVoice(ai, `[screen] The sign-up has moved on. Ask this, once, then wait: "${ask}"`);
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
  /** Saves, then moves on: only from the screen the answer was given on, and only once. */
  async function run(from: At, work: () => Promise<State12>, to: (s: State12) => At) {
    setMessage(undefined);
    setBusy(true);
    try {
      const s = await work();
      put(s);
      if (s.stop) return;
      const next = to(s);
      setReview(false);
      setTurn(null);
      top();
      setAt((c) => moveOnFrom(c, from, next));
    } catch (e) {
      setMessage(en ? (e as Error).message : T.cantReach.hi);
    } finally {
      setBusy(false);
    }
  }
  const answer = (id: Id12, value: unknown) => run(id, () => save12(id, value), (s) => onward(s, id));
  const change = (to: Way) => {
    setWay(to);
    setKept(to);
    setTurn(null);
    if (to === "talk" && ai.available && !voiceOn) void ai.start();
  };

  // "Here is your first picture": only what the patient said, then the detailed assessment (approved 26 Dec 2026). The
  // short movement test now comes at the end of that, for patients without a centre.
  if (picture) {
    const p = pictureOf(state, lang);
    const leave = (to: string) => {
      void qc.invalidateQueries({ queryKey: getGetMeQueryKey() });
      navigate(to);
    };
    return (
      <Page12
        top={null}
        foot={
          offerPlan ? (
            <button type="button" className="nx-pb" onClick={() => leave(PLAN_FIRST)}>
              {en ? "Continue" : "आगे बढ़ें"}
            </button>
          ) : (
            <>
              <button type="button" className="nx-pb" onClick={() => leave(DETAILED_PATH)}>
                {en ? "Start the detailed assessment" : "विस्तृत assessment शुरू करें"}
              </button>
              <button type="button" className="nx-sb mt-2.5" onClick={() => leave("/")}>
                {en ? "Later" : "बाद में"}
              </button>
              <p className="mt-2 text-center text-[13px] text-ink-soft">{en ? "4 short parts. Stop at any time, your answers are kept." : "4 छोटे हिस्से। जब चाहें रुकिए, आपके जवाब सेव रहेंगे।"}</p>
            </>
          )
        }
      >
        <div className="mt-[14px] flex items-center gap-4">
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
        <p className="nx-sub mt-4 text-[15.5px] leading-normal">{en ? "A few more questions help your physio plan your care. I will not ask you the same thing twice." : "कुछ और सवालों से आपके फ़िज़ियो आपका plan बेहतर बना पाएँगे। मैं एक ही बात दो बार नहीं पूछूँगा।"}</p>
      </Page12>
    );
  }

  const answeredNs = (but?: At) => state.questions.filter((x) => state.answers[x.id] !== undefined && x.id !== but).map((x) => x.n);
  const before = (onBack: () => void) => <Bar12 at={null} done={[]} label={en ? "Before we begin" : "शुरू करने से पहले"} en={en} onBack={onBack} />;

  // "Here's what I understood"; and, once the sign-up is finished, the same page under Account ("My answers").
  if (at === "summary") {
    const groups = summaryOf(state, lang);
    const open = (to: Id12 | "about") => {
      setReview(true);
      setWay(way ?? "tap");
      go(to === "about" ? "gender" : to);
    };
    const finish = async () => {
      setMessage(undefined);
      setBusy(true);
      try {
        put(await finish12());
        setOfferPlan(await qc.fetchQuery({ queryKey: PLAN_KEY, queryFn: fetchPlan, staleTime: 0 }).then((p) => p.offer, () => false));
        top();
        setPicture(true);
      } catch (e) {
        // A question still without an answer is opened straight away, named in its own words, never by a code.
        const missing = (e as { missing?: string }).missing;
        if (missing) {
          setWay(way ?? "tap");
          go(missing === "about" ? firstOpen(state) : (missing as Id12));
          setMessage(en ? "This one still needs an answer." : "इसका जवाब अभी बाकी है।");
        } else setMessage(en ? (e as Error).message : T.cantReach.hi);
      } finally {
        setBusy(false);
      }
    };
    return (
      <Page12
        top={<Bar12 at={null} done={answeredNs()} label={en ? "12 of 12" : "12 / 12"} en={en} onBack={() => (state.done ? navigate("/account") : go("alone"))} />}
        foot={
          state.done ? undefined : (
            <>
              <button type="button" className="nx-pb" disabled={busy} onClick={() => void finish()}>
                {en ? "Yes, that’s right" : "हाँ, सही है"}
              </button>
              <button type="button" className="nx-txtb" onClick={() => (setWay(way ?? "tap"), go("s1"))}>
                {en ? "Change something" : "कुछ बदलना है"}
              </button>
            </>
          )
        }
      >
        <h1 className="nx-q mt-3">{state.done ? (en ? "What Kynex knows so far" : "Kynex अब तक क्या जानता है") : en ? "Here’s what I understood" : "मैंने यह समझा"}</h1>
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
        <KynexAI lang={lang} />
      </Page12>
    );
  }

  // The first screen: talk, or tap.
  if (way === null) {
    const sub = en ? "You can talk to me, or tap your answers on the screen. It is the same assessment either way." : "आप मुझसे बात कर सकते हैं, या स्क्रीन पर जवाब चुन सकते हैं। दोनों में assessment एक ही है।";
    return (
      <Page12
        top={
          <div className="flex min-h-[46px] items-center">
            <RoundBack label={en ? "Back" : "पीछे"} onClick={() => navigate("/")} />
          </div>
        }
      >
        <div className="mt-4">
          <KynexLine topic="" text={firstAsk} />
          <p className="nx-sub mt-2.5 text-[16.5px] leading-snug">{sub}</p>
        </div>
        <div className="nx-s12-ways">
          <button
            type="button"
            className="nx-g nx-s12-way"
            onClick={() => {
              setWay("talk");
              if (ai.available && !voiceOn) void ai.start();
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
          <button
            type="button"
            className="nx-g nx-s12-way"
            onClick={() => {
              // They have chosen not to talk: like "Not now", the microphone pop-up does not come up by itself today.
              // Pressing the Kynex button, or changing to talking, asks for the microphone then (project head, 24 Dec 2026).
              putMicOff(me.id);
              setWay("tap");
            }}
          >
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
        <KynexAI lang={lang} prompt={{ key: "signup-way", text: firstAsk, aloud: `${firstAsk} ${en ? "You can talk to me, or tap your answers on the screen." : "आप मुझसे बात कर सकते हैं, या स्क्रीन पर जवाब चुन सकते हैं।"}`, choices: [], voiceOnly: true, recorded: true }} />
      </Page12>
    );
  }

  // The microphone is refused, or this phone has no voice: the screen way starts by itself.
  if (way === "talk" && !micSeen && (ai.state === "nomic" || !ai.available)) {
    return (
      <Page12
        top={
          <div className="flex min-h-[46px] items-center">
            <RoundBack label={en ? "Back" : "पीछे"} onClick={() => setWay(null)} />
          </div>
        }
        foot={
          <>
            <button type="button" className="nx-pb" onClick={() => (setMicSeen(true), setWay("tap"))}>
              {en ? "Answer on the screen" : "स्क्रीन पर जवाब दीजिए"}
            </button>
            <Link href="/permissions" className="nx-txtb">
              {en ? "How to turn the microphone on" : "माइक कैसे चालू करें"}
            </Link>
          </>
        }
      >
        <div className="flex flex-col items-center pt-8 text-center">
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
      </Page12>
    );
  }

  const keptLine = kept && (
    <p className="nx-s12-kept">
      <NIco name="check" />
      {kept === "tap" ? (en ? "You are now answering on the screen. Your answers so far are kept." : "अब आप स्क्रीन पर जवाब दे रहे हैं। अब तक के जवाब सेव हैं।") : en ? "You are now talking to Kynex. Your answers so far are kept." : "अब आप Kynex से बात कर रहे हैं। अब तक के जवाब सेव हैं।"}
    </p>
  );
  const switcher = <SwitchWay to={way === "talk" ? "tap" : "talk"} lang={lang} onClick={() => change(way === "talk" ? "tap" : "talk")} />;
  /** The foot of a question: its main button, when it has one, and the button that changes the way of answering. */
  const foot = (main?: ReactNode) => (
    <>
      {main}
      {switcher}
    </>
  );
  const head = (bar: ReactNode) => (
    <>
      {bar}
      <FinishLater en={en} />
      {keptLine}
    </>
  );

  // Before question 1, not counted: where they live, and the QI Spine centres near them.
  if (at === "place") {
    return (
      <LocationStep
        lang={lang}
        way={way}
        head={(onBack) => head(before(onBack ?? (() => setWay(null))))}
        foot={foot}
        onDone={async (chosen) => {
          const s = await fetch12();
          put(s);
          setCentre(chosen);
          void qc.invalidateQueries({ queryKey: getGetMeQueryKey() });
          top();
          setAt((c) => moveOnFrom(c, "place", s.placeDone ? firstOpen(s) : "place"));
        }}
      />
    );
  }

  // Before question 1, not counted: gender.
  if (at === "gender") {
    return (
      <Page12 top={head(before(() => (review ? (setReview(false), go("summary")) : me.origin === "centre" ? setWay(null) : go("place"))))} foot={foot()}>
        {centre && (
          <p className="nx-s12-kept">
            <NIco name="check" />
            {savedLine(centre, lang)}
          </p>
        )}
        <KynexLine topic={en ? "About you" : "आपके बारे में"} text={questionText(GENDER_Q, lang)} />
        <div className="nx-s12-g2 mt-4">
          {(Object.keys(GENDER) as Gender[]).map((g) => (
            <button key={g} type="button" className="nx-s12-opt" aria-pressed={state.about.gender === g} disabled={busy} onClick={() => void run("gender", () => saveAbout({ gender: g }), (s) => onward(s, "gender"))}>
              {GENDER[g][lang]}
            </button>
          ))}
        </div>
        <Message>{message}</Message>
        <KynexAI lang={lang} />
      </Page12>
    );
  }

  // Before question 1, not counted: age, height and weight on the rulers, as in the sign-up of before.
  if (at === "body") {
    const a = state.about;
    const ruler = (id: string, type: string, prompt: string, r: { min: number; max: number }) => ({ questionId: id, answerType: type, prompt, chapter: en ? "About you" : "आपके बारे में", minValue: r.min, maxValue: r.max }) as unknown as Question;
    const rulers = [
      ...(a.ageKnown ? [] : [ruler(ABOUT_IDS.age, "Number: age", "How old are you?", a.ranges.age)]),
      ruler(ABOUT_IDS.heightCm, "Number: height", "How tall are you?", a.ranges.heightCm),
      ruler(ABOUT_IDS.weightKg, "Number: weight", "How much do you weigh?", a.ranges.weightKg),
    ];
    const known: Record<string, unknown> = {};
    if (a.age !== null) known[ABOUT_IDS.age] = a.age;
    if (a.heightCm !== null) known[ABOUT_IDS.heightCm] = a.heightCm;
    if (a.weightKg !== null) known[ABOUT_IDS.weightKg] = a.weightKg;
    return (
      <>
        <BodyPage
          // What the patient says aloud is put on the rulers as it is understood.
          key={`${a.age}:${a.heightCm}:${a.weightKg}`}
          bar={before(() => (review ? (setReview(false), go("summary")) : go("gender")))}
          questions={rulers}
          answers={known}
          age={a.age ?? undefined}
          en={en}
          saving={busy}
          message={message}
          onNext={(values) => {
            const v = Object.fromEntries(values.map(([x, n]) => [x.questionId, n]));
            void run("body", () => saveAbout({ ...(a.ageKnown ? {} : { age: v[ABOUT_IDS.age] }), heightCm: v[ABOUT_IDS.heightCm], weightKg: v[ABOUT_IDS.weightKg] }), (s) => onward(s, "body"));
          }}
        />
        <KynexAI lang={lang} />
      </>
    );
  }

  // The two pages that only inform: "The QI Spine way" before question 1, "You are not alone" after question 12.
  if (at === "way" || at === "alone") {
    const back = () => (at === "way" ? go("body") : go("s12"));
    return (
      <Page12
        top={at === "way" ? before(back) : <Bar12 at={null} done={answeredNs()} label={en ? "12 of 12" : "12 / 12"} en={en} onBack={back} />}
        foot={
          <button type="button" className="nx-pb" onClick={() => go(onward(state, at))}>
            {en ? "Continue" : "आगे बढ़ें"}
          </button>
        }
      >
        <InfoPage info={at === "way" ? "way" : "stats"} en={en} name={firstName} />
      </Page12>
    );
  }

  if (!cur) return <Loading />;
  const n = cur.n;
  const onBack = () => (review ? (setReview(false), go("summary")) : n === 1 ? go("way") : go(`s${n - 1}` as Id12));
  const bar = <Bar12 at={n} done={answeredNs(at)} label={en ? `${n} of 12` : `${n} / 12`} en={en} onBack={onBack} />;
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
        top={head(bar)}
        message={message}
        foot={foot}
        voiceOn={voiceOn}
        onLine={(line, first) => {
          safetyLine.current = line;
          // Kynex stays silent after a press until it is told the next line.
          if (line && voiceOn) tellVoice(ai, `[screen] Safety check. Ask exactly this, once, then wait for a clear yes or no and press the Yes or No button: "${first ? `${promptOf(cur, lang)} ` : ""}${line}"`);
          else if (!line && voiceOn && way === "talk") tellVoice(ai, "[screen] Every line of this safety question is answered. Say thank you in a few words; the patient presses Continue.");
        }}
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
      <Page12 top={head(bar)} foot={foot()}>
        <KynexLine topic={topic} text={line} />
        <div className="nx-g nx-heardc" aria-live="polite">
          <small>{ai.heard && voiceOn ? (en ? "You are saying" : "आप कह रहे हैं") : turn ? (en ? "You said" : "आपने कहा") : voiceOn ? (en ? "Kynex is listening" : "Kynex सुन रहा है") : en ? "To answer by talking" : "बोलकर जवाब देने के लिए"}</small>
          {ai.heard && voiceOn ? `“${ai.heard}”` : turn ? `“${turn.said}”` : voiceOn ? <span className="text-ink-soft">{sayHint(cur, state.answers, lang)}</span> : <span className="text-ink-soft">{en ? "Tap the round Kynex button, then speak." : "गोल Kynex बटन दबाइए, फिर बोलिए।"}</span>}
        </div>
        {(turn || (ai.heard && voiceOn)) && <p className="nx-or">{sayHint(cur, state.answers, lang)}</p>}
        <Message>{message}</Message>
        <KynexAI lang={lang} />
      </Page12>
    );
  }

  // On the screen: one question, tap the answer.
  if (cur.kind === "places") return <Places key="s1" value={hurtsOf(state.answers.s1)} lang={lang} busy={busy} top={head(bar)} foot={foot} message={message} onSave={(hurts) => void answer("s1", hurts)} />;
  if (cur.kind === "many") return <Many key={`${cur.id}:${cur.options.join("|")}`} q={cur} value={state.answers[cur.id]} lang={lang} busy={busy} top={head(bar)} foot={foot} message={message} onSave={(v) => void answer(cur.id, v)} />;
  return (
    <Page12 top={head(bar)} foot={foot()}>
      <KynexLine topic={topic} text={promptOf(cur, lang)} />
      <div className="mt-4">
        <OneTap options={cur.options} value={state.answers[cur.id]} lang={lang} busy={busy} onPick={(o) => void answer(cur.id, o)} />
      </div>
      <Message>{message}</Message>
      <KynexAI lang={lang} />
    </Page12>
  );
}

type Foot = (main?: ReactNode) => ReactNode;

/** Tick all that apply, then Next. */
function Many({ q, value, lang, busy, top, foot, message, onSave }: { q: Q12; value: unknown; lang: Lang; busy: boolean; top: ReactNode; foot: Foot; message?: string; onSave: (v: string[]) => void }) {
  const [picked, setPicked] = useState<string[]>(Array.isArray(value) ? (value as string[]).filter((v) => q.options.includes(v)) : []);
  return (
    <Page12
      top={top}
      foot={foot(
        <button type="button" className="nx-pb" disabled={busy || picked.length === 0} onClick={() => onSave(picked)}>
          {T.next[lang]}
        </button>,
      )}
    >
      <KynexLine topic="" text={promptOf(q, lang)} sub={T.tickAll[lang]} />
      <div className="mt-4">
        <TickAll q={q} picked={picked} lang={lang} busy={busy} showNone onChange={setPicked} />
      </div>
      <Message>{message}</Message>
      <KynexAI lang={lang} />
    </Page12>
  );
}

/**
 * Question 1 on the screen: the body, front and back, with the nine places. A touch on a place opens a pop-up for
 * its exact spot (the neck and the back) and how bad it is there; the place then shows under the body, and a touch on
 * it opens the pop-up again. The whole question, with Next, stays on one screen.
 */
function Places({ value, lang, busy, top, foot, message, onSave }: { value: Hurt[]; lang: Lang; busy: boolean; top: ReactNode; foot: Foot; message?: string; onSave: (hurts: Hurt[]) => void }) {
  const en = lang === "en";
  const [hurts, setHurts] = useState<Hurt[]>(value);
  const [open, setOpen] = useState<string | null>(null);
  /** Once the exact spot is picked the pop-up asks how bad it is; "change" brings the spots back. */
  const [spotOpen, setSpotOpen] = useState(false);
  const touch = (area: string) => {
    const place = PLACE_OF[area] ?? area;
    if (!PLACES.includes(place)) return;
    if (!hurts.some((h) => h.place === place)) setHurts([...hurts, { place }]);
    setSpotOpen(false);
    setOpen(place);
  };
  const set = (place: string, part: Partial<Hurt>) => {
    const next = hurts.map((h) => (h.place === place ? { ...h, ...part } : h));
    setHurts(next);
    if (part.spot) setSpotOpen(false);
    // The level is the last thing asked about a place: the pop-up closes on it.
    if (part.level) setOpen(null);
  };
  const close = () => {
    // A place touched by mistake and left unanswered is taken away again.
    const h = hurts.find((x) => x.place === open);
    if (h && !h.level && !h.spot) setHurts(hurts.filter((x) => x.place !== open));
    setOpen(null);
  };
  const remove = (place: string) => {
    setHurts(hurts.filter((x) => x.place !== place));
    setOpen(null);
  };
  const h = hurts.find((x) => x.place === open);
  const needsSpot = !!h && SPINE.includes(h.place);
  const askSpot = needsSpot && (!h!.spot || spotOpen);
  const whole = (x: Hurt) => !!x.level && (!SPINE.includes(x.place) || !!x.spot);
  const ready = hurts.length > 0 && hurts.every(whole);
  return (
    <Page12
      top={top}
      foot={foot(
        <button type="button" className="nx-pb" disabled={busy || !ready} onClick={() => onSave(hurts)}>
          {T.next[lang]}
        </button>,
      )}
    >
      <KynexLine topic="" text={promptOf({ id: "s1", kind: "places" } as Q12, lang)} />
      <div className="nx-s12-body">
        <BodyFigure picked={hurts.map((x) => AREA[x.place] ?? x.place)} onToggle={touch} front={en ? "Front" : "सामने"} back={en ? "Back" : "पीछे"} only={PLACES.map((p) => AREA[p] ?? p)} />
      </div>
      {hurts.length === 0 ? (
        <p className="nx-or justify-center">{en ? "Touch the body where it hurts." : "शरीर पर वहाँ छुइए जहाँ दर्द है।"}</p>
      ) : (
        <div className="nx-chips nx-s12-picked">
          {hurts.map((x) => (
            <button key={x.place} type="button" aria-pressed={whole(x)} disabled={busy} onClick={() => (setSpotOpen(false), setOpen(x.place))}>
              {opt(x.place, lang)}
              {whole(x) ? <NIco name="check" /> : <small>{en ? "tap to finish" : "टैप करके पूरा कीजिए"}</small>}
            </button>
          ))}
        </div>
      )}
      <Message>{message}</Message>
      {h && (
        <Sheet onClose={close} label={opt(h.place, lang)}>
          <button type="button" onClick={close} aria-label={en ? "Close" : "बंद करें"} className="absolute right-3.5 top-3.5 grid size-10 place-items-center rounded-full bg-[rgba(31,51,80,.06)]">
            <NIco name="close" />
          </button>
          <h3 className="pr-11">{askSpot ? (en ? `${opt(h.place, lang)}: where exactly?` : `${opt(h.place, lang)}: ठीक कहाँ?`) : en ? `${opt(h.place, lang)}: how bad is it?` : `${opt(h.place, lang)}: दर्द कितना है?`}</h3>
          <div className="nx-s12-col mt-4">
            {(askSpot ? (SPOTS[h.place] ?? []) : LEVELS).map((o) => (
              <button key={o} type="button" className="nx-s12-opt" aria-pressed={(askSpot ? h.spot : h.level) === o} onClick={() => set(h.place, askSpot ? { spot: o } : { level: o })}>
                {opt(o, lang)}
              </button>
            ))}
          </div>
          <div className="mt-3 flex items-center justify-between gap-3 text-[14.5px]">
            {needsSpot && !askSpot ? (
              <button type="button" className="underline" onClick={() => setSpotOpen(true)}>
                {opt(h.spot!, lang)} · {en ? "change" : "बदलें"}
              </button>
            ) : (
              <span />
            )}
            <button type="button" className="text-ink-soft underline" onClick={() => remove(h.place)}>
              {en ? "It does not hurt here" : "यहाँ दर्द नहीं है"}
            </button>
          </div>
        </Sheet>
      )}
      <KynexAI lang={lang} />
    </Page12>
  );
}

/**
 * A safety question (2 or 3). On the screen way: tick each line felt, or press "None of these". On the talk way each
 * line is asked in turn and answered Yes or No. Either way the answer is given on the screen, a "no" can never be
 * saved as a "yes", and "None of these" is only ever pressed by hand. An answer that would stop the sign-up is
 * checked once first.
 *
 * NOTHING IS ANSWERED UNSEEN: while the last line has not yet been on the screen (nine lines do not fit a phone), the
 * button reads "See the rest" and only scrolls. It becomes "None of these", or "Next", once the last line has shown.
 */
function SafetyQuestion({ q, value, way, lang, busy, top, message, foot, voiceOn, onLine, onSave }: { q: Q12; value: unknown; way: Way; lang: Lang; busy: boolean; top: ReactNode; message?: string; foot: Foot; voiceOn: boolean; onLine: (line: string | null, first: boolean) => void; onSave: (v: unknown) => void }) {
  const en = lang === "en";
  const lines = q.options.filter((o) => o !== q.none);
  const had = Array.isArray(value) ? (value as string[]) : [];
  const [picked, setPicked] = useState<string[]>(had.filter((v) => q.options.includes(v) && v !== q.none));
  /** The talk way: each line's yes or no so far. */
  const [yn, setYn] = useState<Record<string, boolean>>(Array.isArray(value) ? Object.fromEntries(lines.map((l) => [l, had.includes(l)])) : {});
  const [confirming, setConfirming] = useState<string[] | null>(null);
  const { endRef, seen, showRest } = useSeenLast<HTMLSpanElement>();
  const rest = (
    <button type="button" className="nx-pb" onClick={showRest}>
      {en ? "See the rest" : "बाकी देखें"}
    </button>
  );
  const asking = q.kind === "many" && way === "talk";
  const current = asking ? lines.find((l) => yn[l] === undefined) : undefined;
  // On the talk way the line being asked is brought into sight, so it is never asked from below the edge of the screen.
  const curRow = useRef<HTMLDivElement>(null);
  useEffect(() => {
    curRow.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [current]);
  // The voice is told each line as it comes up, and reads only that line.
  const line = q.kind === "one" ? promptOf(q, lang) : current ? opt(current, lang) : null;
  useEffect(() => {
    if (q.kind === "one" || asking) onLine(line, q.kind === "many" && current === lines[0]);
    else onLine(null, false);
  }, [line, asking, voiceOn]); // eslint-disable-line react-hooks/exhaustive-deps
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
  const sub = asking ? (en ? "I ask everyone, and I ask each one directly." : "मैं यह सबसे पूछता हूँ, और हर बात सीधे पूछता हूँ।") : q.kind === "many" ? (en ? "Tick each one you have felt. I ask everyone." : "जो-जो महसूस हुआ है, उसे चुनिए। मैं यह सबसे पूछता हूँ।") : undefined;
  const head = <KynexLine topic={T.safety[lang]} text={promptOf(q, lang)} sub={sub} />;

  // Yes or no (question 3 for joints): two large buttons on both ways.
  if (q.kind === "one") {
    return (
      <Page12 top={top} foot={foot()}>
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
        <KynexAI lang={lang} />
      </Page12>
    );
  }

  if (asking) {
    const yes = lines.filter((l) => yn[l]);
    return (
      <Page12
        top={top}
        foot={foot(
          safetyButton(seen, 0) === "rest" ? (
            rest
          ) : current ? (
            <button type="button" className="nx-sb" disabled={busy} onClick={() => save(yes.length ? yes : [q.none!])}>
              {yes.length ? (en ? "None of the others" : "बाकी में से कुछ नहीं") : T.none[lang]}
            </button>
          ) : (
            <button type="button" className="nx-pb" disabled={busy} onClick={() => save(yes.length ? yes : [q.none!])}>
              {en ? "Continue" : "आगे बढ़ें"}
            </button>
          ),
        )}
      >
        {head}
        <div className="nx-g mt-4 px-4 py-1">
          {lines.map((l) => {
            const v = yn[l];
            const isCur = l === current;
            return (
              <div key={l} ref={isCur ? curRow : undefined} className={`nx-srow ${isCur ? "cur" : v !== undefined ? "done" : ""}`}>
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
        <span ref={endRef} aria-hidden className="block h-px" />
        <p className="nx-or">
          <NIco name="wave" />
          {en ? "Answer each one aloud: yes or no." : "हर एक का जवाब बोलकर दीजिए: हाँ या नहीं।"}
        </p>
        <Message>{message}</Message>
        {confirm}
        <KynexAI lang={lang} />
      </Page12>
    );
  }

  return (
    <Page12
      top={top}
      foot={foot(
        safetyButton(seen, picked.length) === "rest" ? (
          rest
        ) : (
          <button type="button" className="nx-pb" disabled={busy} onClick={() => save(picked.length ? picked : [q.none!])}>
            {safetyButton(seen, picked.length) === "next" ? T.next[lang] : T.none[lang]}
          </button>
        ),
      )}
    >
      {head}
      <div className="mt-4">
        <TickAll q={q} picked={picked} lang={lang} busy={busy} showNone={false} onChange={setPicked} />
        <span ref={endRef} aria-hidden className="block h-px" />
      </div>
      <Message>{message}</Message>
      {confirm}
      <KynexAI lang={lang} />
    </Page12>
  );
}
