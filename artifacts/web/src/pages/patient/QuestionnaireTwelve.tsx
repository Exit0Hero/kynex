import { getGetMeQueryKey, type Me, type Question } from "@kynex/api-client-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Link, useLocation } from "wouter";
import { FinishLater } from "../../components/FinishLater.tsx";
import { useAssistant } from "../../components/next/Assistant.tsx";
import { BodyFigure, BodyMark } from "../../components/next/BodyFigure.tsx";
import { LocationStep } from "../../components/centres/LocationStep.tsx";
import { RoundBack } from "../../components/next/Flow.tsx";
import { KynexAI } from "../../components/next/KynexAI.tsx";
import { NIco } from "../../components/next/NIco.tsx";
import { KynexLine, useCalm } from "../../components/signup/parts.tsx";
import { OneRow, RoundList } from "../../components/detailed/parts.tsx";
import { PermissionFlow } from "../../components/permissions/PermissionFlow.tsx";
import { Bar12, ChooseAll, ChooseOne, countOf, Message, numberOf, Page12, Row12, SwitchWay } from "../../components/signup12/parts.tsx";
import { Loading } from "../../components/ui.tsx";
import { micSaidYes, putMicOff, saveMicYes } from "../../lib/assistant/mic-ask.ts";
import { agrees, hasNegative } from "../../lib/assistant/yes-no.ts";
import { useLang } from "../../lib/lang.ts";
import { questionText } from "../../lib/questions-hi.ts";
import { moveOnFrom, safetyButton } from "../../lib/signup-flow.ts";
import { DETAILED_PATH, isOwn, type Own } from "../../lib/detailed/api.ts";
import { fetchPlan, PLAN_KEY } from "../../lib/shop/api.ts";
import { ownEcho, sameWords } from "../../lib/assistant/signup.ts";
import { signupVoice, tellVoice, type SignupHeard } from "../../lib/signup/voice.ts";
import { setTestsState } from "../../lib/signup/tests.ts";
import { stateOf } from "../../lib/permissions.ts";
import { soundSettings } from "../../lib/sounds.ts";
import { speak, stopSpeaking } from "../../lib/voice.ts";
import { deviceKind, heardBefore, micFirst, saveHeard } from "../../lib/signup12/start-talking.ts";
import { dropSpread, fetch12, finish12, keepPlaces, KEY12, said12, save12, saveAbout, saveLeg, settleClash, type Gender, type How, type Hurt, type Id12, type Leg, type Q12, type State12 } from "../../lib/signup12/api.ts";
import { CLASH, clashAsk, closerAloud, closerAsk, GENDER, hurtsOf, labelsOf, LEG, LEG_FAR, LEG_WHICH, legAloud, legWhole, LEVELS, moreAsk, opt, ownKept, partAsk, pendingIn, pictureOf, promptOf, safetyParts, sayHint, SPINE, spokenFor, SPOTS, spreadShort, spreadText, summaryOf, T, toldAsk, toldFor, toldLine, VOLUME, WELCOME_BACK, type Lang } from "../../lib/signup12/words.ts";
import { useSeenLast } from "../../lib/use-seen-last.ts";
import { useTapPause } from "../../lib/use-tap-pause.ts";
import { Sheet } from "../PatientHome.tsx";
import { BodyPage, InfoPage, QuestionnaireClassic } from "./QuestionnaireClassic.tsx";
import { PLAN_FIRST } from "./PlanPages.tsx";
import { ConfirmStop, StopScreen } from "./QuestionnaireConversation.tsx";

type Way = "talk" | "tap";
/**
 * The screen the patient is on. First, and not counted, by tapping only: gender; age, height and weight on the rulers;
 * where they live, the centres near them and the visit. Then talk or tap is asked, and the questions
 * follow ("leg" belongs to question 1, "clash" to question 6). Then "You are not alone", and "Here's what I understood".
 */
type At = "gender" | "body" | "place" | Id12 | "leg" | "clash" | "alone" | "summary";
/** The pages before the choice: no Kynex button, no spoken lines, and nothing listens. */
const SILENT: At[] = ["gender", "body", "place"];

/** Read by the detailed assessment, which carries on the same way. The sign-up itself asks every time. */
const WAY_KEY = "kynex.signup.way";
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
 * THE ORDER (drawings approved 28 Dec 2026): the basic details, where they live and the visit, by tapping and without
 * any voice; then "How would you like to take the assessment?", asked every time; then, only for talking, the
 * microphone pop-up (skipped if it is already allowed) and, the first time on each phone, "Can you hear me?"; then the
 * questions, counted "1 of 10"; then the summary, one line for each answer. Both ways ask the same questions. Talking: Kynex asks,
 * takes in everything that is said and does not ask for it again; the answers are on the screen too, what was said is
 * ticked, and they can be tapped. On the screen: one question at a time. The way can be changed at any time and the
 * answers are kept. If the microphone is refused, the screen way starts.
 *
 * Kept from the sign-up of before, at the project head's word (screen recording, 23 Dec 2026), and not counted: gender,
 * the rulers for age, height and weight, "You are not alone" after question 12, and the front and
 * back body figure for question 1.
 *
 * THE ROUND STYLE (drawings of 24 Dec 2026, approved 26 Dec): every answer is the same pill and every mark a circle;
 * "Something else" on questions 5 to 7; question 2 in two parts that count as one; and, talking, the answers
 * kept with "Is there anything else?", and "which is closer?" when two answers are heard where one fits.
 *
 * TAKEN OUT for the time being (project head, 29 Dec 2026): "The QI Spine way", and the safety check, questions 2 and 3.
 * The server's switch KYNEX_SAFETY_CHECK brings the safety check back (api-server, questionnaire/switch.ts); it is asked
 * here whenever the server sends it, and the count follows what is sent. Until then the summary says "Not asked".
 *
 * Questions 2 and 3 are the safety questions: each line is answered by a clear yes or no on the screen, never taken
 * from what was said, and "None of these" is only pressed by hand. Then "Here's what I understood", the first picture
 * (which only repeats what the patient said), and from there the detailed assessment (DetailedAssessment.tsx).
 *
 * Added 28 Dec 2026, after the phone test of 27 Dec: what the patient says of a leg or an arm is kept and read back; a
 * safety sign they mentioned is asked as "You told me ... Is that right?" and still needs their own yes or no; the same
 * thing marked worse and better is asked about once ("clash", after question 6); and words not yet handed over are
 * saved when the patient changes to the screen.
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

  const [way, setWayState] = useState<Way | null>(null);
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
  /** The microphone pop-up is up, after "Talk to Kynex". */
  const [askMic, setAskMic] = useState(false);
  /** "Can you hear me?" is on the screen. */
  const [volume, setVolume] = useState(false);
  /** They left part of the way through and have come back: the choice says so. */
  const [returning, setReturning] = useState(false);
  /** The safety line opened from the summary, so its own part of the question comes up. */
  const [openLine, setOpenLine] = useState<string>();
  /** "We will use the screen" has been read and passed. */
  const [micSeen, setMicSeen] = useState(false);
  const fromVoice = useRef(false);
  /** Several answers were just kept for this question, and Kynex asks once whether there is anything else. */
  const [more, setMore] = useState<Id12 | null>(null);
  /** Two answers were heard where one fits, for this question. */
  const [closer, setCloser] = useState<{ id: Id12; options: string[] } | null>(null);
  /** Lines ticked and not yet sent: an answer said aloud joins them instead of replacing them. */
  const draft = useRef<(string | Own)[]>([]);
  /** Back was pressed, so a question in parts opens at its last part. */
  const cameBack = useRef(false);
  /** The safety line being asked on the talk way, as it reads on the screen. */
  const safetyLine = useRef<string | null>(null);
  /** Counted up when spoken words were saved on changing to the screen, so the page opens with their answers ticked. */
  const [carried, setCarried] = useState(0);
  /**
   * What the live record of the patient's speech held when this question came up: those words belong to the question
   * before. `handed`: the last words given to the server, so none is saved twice.
   */
  const before12 = useRef("");
  const handed = useRef({ text: "", at: 0, byPage: false });
  const spokenAt = useRef<At | null>(null);
  if (spokenAt.current !== at) {
    spokenAt.current = at;
    before12.current = ai.heard;
  } else if (before12.current && !ai.heard.startsWith(before12.current)) before12.current = "";
  /** What the patient has said to this question and nobody has handed over yet. */
  const unsaved = (): string => {
    const words = ai.heard.slice(before12.current.length).trim();
    if (!words || ownEcho(words, ai.said)) return "";
    return Date.now() - handed.current.at < 30_000 && sameWords(words, handed.current.text) ? "" : words;
  };
  // A second tap must never land on the page that comes next.
  useTapPause(`${picture}:${way}:${volume}:${at}`);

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
  const firstOpen = (s: State12): At => (!s.about.gender ? "gender" : !numbersDone(s) ? "body" : !s.done && !s.placeDone ? "place" : s.legAsk && !s.done ? "leg" : (s.next ?? (s.clash && !s.done ? "clash" : "summary")));
  /**
   * What belongs to an earlier question comes before anything later: the leg question straight after question 1, and
   * question 5 against question 6 straight after those.
   */
  const orHeld = (s: State12, to: At): At => {
    const later = (n: number) => to === "alone" || to === "summary" || (/^s\d+$/.test(to) && numberOf(to as Id12) > n);
    return s.legAsk && later(1) ? "leg" : s.clash && later(6) ? "clash" : to;
  };

  useEffect(() => {
    if (at === null && state) {
      setAt(firstOpen(state));
      setReturning(!state.done && Object.keys(state.answers).length > 0);
      if (!state.done) setTestsState("none");
    }
  }, [state]); // eslint-disable-line react-hooks/exhaustive-deps

  const cur = state && at && /^s\d+$/.test(at) ? state.questions.find((x) => x.id === at) : undefined;
  const voiceOn = ai.state === "listening" || ai.state === "waiting" || ai.state === "speaking" || ai.state === "connecting";
  const live = !!state && !state.stop && !picture && at !== null && !(state.done && Object.keys(state.answers).length === 0);
  const firstAsk = en ? "How would you like to take the assessment?" : "आप ये assessment कैसे लेना चाहेंगे?";
  /** "How would you like to take the assessment?" is on the screen: every time, once the details and the visit are done. */
  const choosing = live && !!state && !state.done && way === null && !volume && !!at && at !== "summary" && !SILENT.includes(at);
  const volumeLine = `${VOLUME.ask[lang]} ${VOLUME[deviceKind(window.matchMedia("(pointer: coarse)").matches, window.innerWidth)][lang]}`;
  // The choice is asked aloud by Fola's recording, if the phone allows sound. Nothing listens yet.
  useEffect(() => {
    if (!choosing || askMic || !soundSettings().on) return;
    const id = setTimeout(() => speak(returning ? WELCOME_BACK.aloud[lang] : `${firstAsk} ${en ? "You can talk to me, or tap your answers on the screen." : "आप मुझसे बात कर सकते हैं, या स्क्रीन पर जवाब चुन सकते हैं।"}`, lang), 700);
    return () => {
      clearTimeout(id);
      stopSpeaking();
    };
  }, [choosing, askMic]); // eslint-disable-line react-hooks/exhaustive-deps

  const askedAloud = (s: State12, where: At): string | null => {
    const x = s.questions.find((y) => y.id === where);
    if (where === "clash") return s.clash && clashAsk(s.clash, lang);
    if (where === "leg") return legAloud(s.leg, lang);
    if (x && closer?.id === x.id) return closerAloud(x.id, closer.options, lang);
    if (x && more === x.id) return moreAsk(x.id, lang);
    return x ? spokenFor(x, s.answers, lang) : null;
  };
  /**
   * The next screen going forward. "You are not alone" only informs, and comes up once, after question 12.
   */
  const onward = (s: State12, from: At): At => {
    if (review || s.done) {
      if (from === "gender") return "body";
      if (from === "s1" && s.legAsk) return "leg";
      return s.clash ? "clash" : from === "clash" && s.next ? s.next : "summary";
    }
    const first = () => (s.placeDone ? orHeld(s, s.next ?? "alone") : "place");
    if (from === "gender") return !numbersDone(s) ? "body" : first();
    if (from === "body") return !s.about.gender ? "gender" : first();
    if (from === "place") return first();
    if (from === "alone" || from === "summary") return "summary";
    // Nothing was left of question 5 or 6 once the patient said which is right: it is asked again.
    if (from === "clash" || from === "leg") return orHeld(s, s.next ?? "alone");
    const later = s.questions.find((x) => numberOf(x.id) > numberOf(from) && s.answers[x.id] === undefined);
    return orHeld(s, later ? later.id : (s.next ?? "alone"));
  };

  /** The patient's own words, handed over by the voice: understood on the server, saved, and the screen moves on. */
  async function said(text: string, heard?: string): Promise<SignupHeard> {
    const none = (note: string): SignupHeard => ({ ok: false, understood: [], not_sure: null, next_question: null, note });
    if (!state || !at) return none("The sign-up is still loading.");
    if (volume) {
      const no = agrees(text) === "no" || (hasNegative(text) && /hear|sun|सुन|aa rah|आ रह/i.test(text));
      if (!no && (agrees(text) === "yes" || /\bhear\b|sunai|सुनाई|aa rahi|आ रही/i.test(text))) {
        fromVoice.current = true;
        heardYou();
        return { ok: true, understood: ["they can hear you"], not_sure: null, next_question: cur?.safety ? null : askedAloud(state, at), note: cur?.safety ? "The next question is a safety question: wait for the screen's message." : "The assessment starts now. Ask the next question straight away." };
      }
      return { ok: true, understood: [], not_sure: null, next_question: volumeLine, note: no ? "They cannot hear you well. Say this once more, clearly, then wait." : "That was not a yes. Say this once more, then wait. They can also press the button on the screen." };
    }
    if (way === null) return none("The patient chooses on the screen how to take the assessment. Say nothing about it.");
    if (cur?.safety) return none("This is a safety question. Read the line being asked exactly as written, and press the Yes or No button only on a clear yes or no. Never infer an answer. None of these is pressed by the patient's own hand.");
    // The page itself has just saved these words, when the patient changed to the screen.
    if (handed.current.byPage && Date.now() - handed.current.at < 30_000 && sameWords(text, handed.current.text)) return { ...none("These words are already saved. Do not pass them on again and say nothing about them."), ok: true };
    if (at === "alone") return none("This page only gives information. The patient presses Continue when they have read it.");
    const hurts = hurtsOf(state.answers.s1);
    const pend = cur?.id === "s1" ? pendingIn(hurts) : null;
    const options = cur ? (cur.id === "s1" ? (pend?.part === "spot" ? (SPOTS[pend.place] ?? []) : pend?.part === "level" ? LEVELS : cur.options) : cur.options) : [];
    const focus = at === "clash" ? "clash" : at === "leg" ? "leg" : cur?.id;
    /** "Is there anything else?" has just been asked: "no" or "that is all" moves on. */
    const adding = !!cur && (more === cur.id || (cur.id === "s1" && hurts.length > 0 && !pend));
    let res;
    try {
      const ticked = draft.current.filter((v) => !isOwn(v) || v.other.trim());
      if (cur?.kind === "many" && ticked.length) await save12(cur.id, ticked);
      res = await said12(text, lang, focus, labelsOf(options, lang), adding);
    } catch {
      return none("The Kynex server could not be reached. Ask the patient to tap the answer on the screen.");
    }
    put(res.state);
    handed.current = { text: `${text} ${heard ?? ""}`, at: Date.now(), byPage: false };
    if (res.state.stop) return none("The sign-up has stopped and the screen asks the patient to call the clinic. Say nothing more about the questions.");
    const shownAs = heard && heard.trim().length >= text.length * 0.6 ? heard.trim() : text;
    const s = res.state;
    // Two answers where only one fits: the question stays, and asks which is closer.
    if (cur && res.heard.closer?.id === cur.id) {
      const two = res.heard.closer.options;
      setTurn({ said: shownAs, ack: "" });
      setMore(null);
      setCloser({ id: cur.id, options: two });
      fromVoice.current = true;
      return { ok: true, understood: [], not_sure: null, next_question: closerAloud(cur.id, two, lang), note: "Two answers were heard where only one fits, so neither is saved. Ask which one is closer, once, and wait. Do not choose for the patient." };
    }
    const answered = !!cur && res.heard.keys.includes(cur.id);
    if (answered) setCloser(null);
    const got = res.heard.keys.length > 0 || res.heard.done || res.heard.noted;
    setTurn({ said: shownAs, ack: res.heard.done && !res.heard.keys.length ? "" : res.heard.ack });
    // Several answers kept: they are shown, and Kynex asks once whether there is anything else.
    const list = cur && Array.isArray(s.answers[cur.id]) ? (s.answers[cur.id] as unknown[]) : [];
    const askMore = !!cur && way === "talk" && cur.kind === "many" && answered && !adding && !review && !!moreAsk(cur.id, lang) && (list.length > 1 || list.some(isOwn));
    if (askMore) {
      setMore(cur.id);
      setCarried((x) => x + 1);
      fromVoice.current = true;
      return { ok: true, understood: [`question ${cur.n}`], not_sure: null, next_question: moreAsk(cur.id, lang), note: "The screen shows every answer kept. Ask this once and wait. When the patient says that is all, pass those words on too." };
    }
    if (adding && !answered && !res.heard.done) {
      return { ok: false, understood: [], not_sure: null, next_question: moreAsk(cur.id, lang) ?? askedAloud(state, at), note: "Nothing new could be saved from those words. Ask once more in a few words, or suggest pressing Next." };
    }
    draft.current = [];
    setCarried((x) => x + 1);
    // Where the screen goes: it stays while what it asks is still open (and always on "Here's what I understood",
    // where a correction changes the answer and the page stays); otherwise on to the next thing to ask.
    let next: At = at;
    if (at === "clash") next = onward(s, at);
    else if (at === "leg") next = s.leg && !s.leg.done ? at : onward(s, at);
    else if (cur) next = s.next === cur.id ? at : review ? onward(s, cur.id) : orHeld(s, s.next ?? "alone");
    fromVoice.current = true;
    if (next !== at) {
      if (next === "summary") setReview(false);
      setMore(null);
    }
    setAt((c) => moveOnFrom(c, at, next));
    const nextQ = s.questions.find((x) => x.id === next);
    const nextAsk = next === "clash" || next === "leg" ? askedAloud(s, next) : nextQ && nextQ.id !== cur?.id ? spokenFor(nextQ, s.answers, lang) : askedAloud(s, next);
    return {
      ok: got,
      understood: res.heard.keys.map((k) => (/^s\d+$/.test(k) ? `question ${s.questions.find((x) => x.id === k)?.n ?? ""}` : k === "clash" ? "which is right, worse or better" : k === "leg" ? "the leg, and how far down" : "something the app asks later")),
      not_sure: null,
      next_question: nextQ?.safety || next === "alone" || next === "summary" ? null : nextAsk,
      note: !got
        ? "Nothing could be saved from those words. Ask the same question again in a few words, or suggest answering on the screen."
        : next === "summary"
          ? "The screen shows what was understood. Ask the patient to check it and press Yes, that's right."
          : next === "alone"
            ? "A page that only gives information is on the screen now. Say one short line inviting the patient to read it and press Continue, then wait."
            : nextQ?.safety
              ? "The next question is a safety question: wait for the screen's message, then read each line exactly as written and wait for a clear yes or no."
              : "",
    };
  }
  const saidRef = useRef(said);
  saidRef.current = said;

  /** "Yes, I can hear you", by tap or aloud: kept for this phone, and question 1 comes. */
  const heardYou = () => {
    saveHeard();
    setVolume(false);
    setWay("talk");
    setReturning(false);
  };

  // The join with Kynex's voice (lib/signup/voice.ts): set on every screen that asks something, on both ways. Never on
  // the pages before the choice, and never on the choice itself: nothing listens there.
  const joined = live && !!state && !!at && !state.done && (volume || at === "summary" || (way !== null && (at === "clash" || at === "leg" || !!cur)));
  useEffect(() => {
    if (!joined || !state || !at) {
      // The booking calendar and "Where do you live?" are silent here too (LocationStep, `signup`).
      signupVoice.current = null;
      return;
    }
    const kind = volume ? "talk" : at === "summary" ? "review" : (way ?? "tap");
    signupVoice.current = {
      said: (text, heard) => saidRef.current(text, heard),
      now: () => ({
        moment: volume ? "Volume check" : at === "summary" ? "Here is what I understood" : at === "leg" ? "Which leg" : at === "clash" ? "Worse or better" : cur?.safety ? "Safety check" : `Question ${cur ? cur.n : ""} of ${state.questions.length}`,
        // On a safety question: the one line being asked, exactly as it reads on the screen.
        question: volume ? volumeLine : at === "summary" ? null : cur?.safety ? (safetyLine.current ?? promptOf(cur, lang)) : askedAloud(state, at),
        answered: state.questions.filter((x) => state.answers[x.id] !== undefined).map((x) => `question ${x.n}`),
        still_to_ask: state.questions.filter((x) => state.answers[x.id] === undefined).map((x) => `question ${x.n}`),
        safety: !volume && !!cur?.safety,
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
  const askKey = live && state && at && way !== null && !volume && !SILENT.includes(at) ? `${at}:${cur?.safety ? "safety" : (askedAloud(state, at) ?? "")}` : null;
  useEffect(() => {
    const changed = told.current !== askKey;
    told.current = askKey;
    if (!voiceOn || !changed || !askKey || !state || !at) return;
    const byVoice = fromVoice.current;
    fromVoice.current = false;
    if (cur?.safety) return;
    if (at === "alone") return tellVoice(ai, `[screen] The page "You are not alone" is on the screen. It only gives information. Say one short line inviting the patient to read it and press Continue, then wait.`);
    if (at === "summary") return tellVoice(ai, "[screen] The screen shows what was understood from the questions. Ask the patient to check it and press Yes, that's right, or to tell you what to change.");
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
  const clear = () => {
    setTurn(null);
    setMore(null);
    setCloser(null);
    draft.current = [];
    setKept(null);
    setOpenLine(undefined);
  };
  const go = (to: At, back = false) => {
    setMessage(undefined);
    clear();
    cameBack.current = back;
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
      if (next === "summary") setReview(false);
      clear();
      cameBack.current = false;
      top();
      setAt((c) => moveOnFrom(c, from, next));
    } catch (e) {
      setMessage(en ? (e as Error).message : T.cantReach.hi);
    } finally {
      setBusy(false);
    }
  }
  const answer = (id: Id12, value: unknown, how?: How) => run(id, () => save12(id, value, how), (s) => onward(s, id));
  /**
   * Changing to the screen while something said has not been handed over yet: it is saved first, and the same question
   * stays up with those answers ticked, for the patient to check. Never for a safety question.
   */
  async function carryOver(words: string) {
    const focus = at === "clash" || at === "leg" ? at : cur?.id;
    handed.current = { text: words, at: Date.now(), byPage: true };
    setBusy(true);
    try {
      const res = await said12(words, lang, focus, cur ? labelsOf(cur.options, lang) : undefined, !!cur && more === cur.id);
      put(res.state);
      if (cur && res.heard.closer?.id === cur.id) setCloser({ id: cur.id, options: res.heard.closer.options });
      if ((at === "clash" && !res.state.clash) || (at === "leg" && res.state.leg?.done)) setAt((c) => moveOnFrom(c, at, onward(res.state, at)));
      setCarried((x) => x + 1);
    } catch {
      setMessage(T.cantReach[lang]);
    } finally {
      setBusy(false);
    }
  }
  /** Talking starts: "Can you hear me?" the first time on this phone, otherwise the question itself. */
  const startTalking = () => {
    const from = way;
    if (heardBefore() || !ai.available) {
      setWay("talk");
      setReturning(false);
      clear();
      if (from === "tap") setKept("talk");
      if (ai.available && !voiceOn) void ai.start();
      return;
    }
    setVolume(true);
    if (voiceOn) sayVolume();
    else void ai.start(); // The line opens on the volume message and says it.
  };
  const sayVolume = () => (voiceOn ? tellVoice(ai, `[screen] The volume check is on the screen. Say exactly this, once, then wait: "${volumeLine}"`) : void ai.start());
  /** "Talk to Kynex": the approved microphone pop-up first, unless the microphone is already allowed. */
  const toTalk = async () => {
    stopSpeaking();
    if (ai.available && !voiceOn && (await micFirst(micSaidYes(me.id))) === "ask") return setAskMic(true);
    startTalking();
  };
  const toTap = () => {
    setVolume(false);
    setWay("tap");
    setReturning(false);
  };
  const change = (to: Way) => {
    if (to === "talk") return void toTalk();
    const words = !cur?.safety && (cur || at === "clash" || at === "leg") ? unsaved() : "";
    setWay("tap");
    clear();
    setKept("tap");
    if (words) void carryOver(words);
  };
  const micPopUp =
    askMic &&
    createPortal(
      <PermissionFlow
        only="microphone"
        onDone={() => {
          setAskMic(false);
          if (stateOf("microphone") === "on") {
            saveMicYes(me.id, true);
            return startTalking();
          }
          // "Not now", or a no to the phone's own question: they answer on the screen.
          putMicOff(me.id);
          toTap();
        }}
      />,
      document.body,
    );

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
                {en ? "Start the detailed assessment" : "Detailed assessment शुरू करें"}
              </button>
              <button type="button" className="nx-sb mt-2" onClick={() => leave("/")}>
                {en ? "Later" : "बाद में"}
              </button>
              <p className="mt-2 text-center text-note text-ink-soft">{en ? "4 short parts. Stop at any time, your answers are kept." : "4 छोटे part। जब चाहें रुकिए, आपके जवाब सेव रहेंगे।"}</p>
            </>
          )
        }
      >
        <div className="mt-3 flex items-center gap-4">
          <BodyMark picked={hurtsOf(state.answers.s1).map((h) => AREA[h.place] ?? h.place)} label={en ? "Where it hurts" : "कहाँ दर्द है"} height={170} />
          <h1 className="nx-q">
            {en ? `Thank you, ${firstName}.` : `शुक्रिया, ${firstName}।`}
            <br />
            {en ? "Here is your first picture." : "अब तक हमने आपके बारे में यह समझा।"}
          </h1>
        </div>
        <div className="nx-g nx-list mt-4">
          {p.where && <Row12 icon="target" title={en ? "Where" : "कहाँ"} note={p.where} />}
          {p.howLong && <Row12 icon="clock" title={en ? "How long" : "कब से"} note={p.howLong} />}
          {p.worse && <Row12 icon="chart" title={en ? "What makes it worse" : "किससे बढ़ता है"} note={p.worse} />}
        </div>
        <p className="nx-sub mt-4 text-body leading-normal">{en ? "A few more questions help your physio plan your care. I will not ask you the same thing twice." : "कुछ और सवालों से आपके फ़िज़ियो आपका plan बेहतर बना पाएँगे। मैं एक ही बात दो बार नहीं पूछूँगा।"}</p>
      </Page12>
    );
  }

  const total = state.questions.length;
  const place = (id: Id12) => state.questions.find((x) => x.id === id)?.n ?? 1;
  const answeredNs = (but?: At) => state.questions.filter((x) => state.answers[x.id] !== undefined && x.id !== but).map((x) => x.n);
  const before = (onBack: () => void) => <Bar12 at={null} total={total} done={[]} label={en ? "Before we begin" : "शुरू करने से पहले"} en={en} onBack={onBack} />;

  // "Here's what I understood"; and, once the sign-up is finished, the same page under Account ("My answers").
  if (at === "summary") {
    const groups = summaryOf(state, lang);
    const open = (to: Id12 | "leg" | "about", line?: string) => {
      setReview(true);
      setWay(way ?? "tap");
      go(to === "about" ? "gender" : to);
      setOpenLine(line);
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
        top={<Bar12 at={null} total={total} done={answeredNs()} label={countOf(total, total, en)} en={en} onBack={() => (state.done ? navigate("/account") : go("alone"))} />}
        foot={
          state.done ? undefined : (
            <button type="button" className="nx-pb" disabled={busy} onClick={() => void finish()}>
              {en ? "Yes, that’s right" : "हाँ, सही है"}
            </button>
          )
        }
      >
        <h1 className="nx-q mt-3">{state.done ? (en ? "What Kynex knows so far" : "Kynex अब तक क्या जानता है") : en ? "Here’s what I understood" : "मैंने यह समझा"}</h1>
        <p className="nx-sub mt-2">{en ? "Tap any line to change just that answer." : "जो जवाब बदलना हो, बस उसी लाइन पर टैप कीजिए।"}</p>
        <div className="nx-s12-sum">
          {groups.map((g) => (
            <section key={g.title}>
              <h2 className="nx-s12-grp">{g.title}</h2>
              <div className="nx-g nx-list">
                {g.lines.map((l, i) => {
                  const to = l.open;
                  const row = `nx-row ${l.yes === undefined ? "" : "yn"}`;
                  const inside = (
                    <>
                      <span className="rl">
                        {l.yes === undefined ? (
                          <>
                            <small>{l.label}</small>
                            <b>{l.answer}</b>
                          </>
                        ) : (
                          l.label
                        )}
                      </span>
                      {l.yes !== undefined && <b className={l.yes ? "yes" : "no"}>{l.yes ? (en ? "Yes" : "हाँ") : en ? "No" : "नहीं"}</b>}
                    </>
                  );
                  // Not asked at the moment: it is only shown, and nothing opens.
                  if (!to)
                    return (
                      <div key={i} className={row}>
                        {inside}
                      </div>
                    );
                  return (
                    <button key={i} type="button" className={row} onClick={() => open(to, l.line)}>
                      {inside}
                      <NIco name="chev" />
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
        <Message>{message}</Message>
        <KynexAI lang={lang} />
      </Page12>
    );
  }

  const keptLine = kept && (
    <p className="nx-s12-kept">
      <NIco name="check" />
      {kept === "tap" ? (en ? "You are now answering on the screen. Your answers so far are kept." : "अब आप स्क्रीन पर जवाब दे रहे हैं। अब तक के जवाब सेव हैं।") : en ? "You are now talking to Kynex. Your answers so far are kept." : "अब आप Kynex से बात कर रहे हैं। अब तक के जवाब सेव हैं।"}
    </p>
  );
  const switcher = (
    <>
      <SwitchWay to={way === "talk" ? "tap" : "talk"} lang={lang} onClick={() => change(way === "talk" ? "tap" : "talk")} />
      {micPopUp}
    </>
  );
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

  // Before question 1, not counted: gender.
  if (at === "gender") {
    return (
      <Page12 round top={head(before(() => (review ? (setReview(false), go("summary")) : navigate("/"))))}>
        <KynexLine quiet topic={en ? "About you" : "आपके बारे में"} text={questionText(GENDER_Q, lang)} sub={T.one[lang]} />
        <div className="mt-4">
          <RoundList label={questionText(GENDER_Q, lang)}>
            {(Object.keys(GENDER) as Gender[]).map((g) => (
              <OneRow key={g} text={GENDER[g][lang]} on={state.about.gender === g} busy={busy} onPick={() => void run("gender", () => saveAbout({ gender: g }), (s) => onward(s, "gender"))} />
            ))}
          </RoundList>
        </div>
        <Message>{message}</Message>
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
        <BodyPage
          quiet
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
    );
  }

  // Then where they live, the centres near them and the visit. By tapping: no voice, and no Kynex button.
  if (at === "place") {
    return (
      <LocationStep
        signup
        lang={lang}
        way="tap"
        head={(onBack) => head(before(onBack ?? (() => go("body"))))}
        foot={(main) => main}
        onDone={async () => {
          const s = await fetch12();
          put(s);
          void qc.invalidateQueries({ queryKey: getGetMeQueryKey() });
          top();
          setAt((c) => moveOnFrom(c, "place", onward(s, "place")));
        }}
      />
    );
  }

  const plainTop = (onBack: () => void) => (
    <div className="flex min-h-[46px] items-center">
      <RoundBack label={en ? "Back" : "पीछे"} onClick={onBack} />
    </div>
  );

  // The microphone is refused, or this phone has no voice: the screen way starts by itself.
  if ((way === "talk" || volume) && !micSeen && (ai.state === "nomic" || !ai.available)) {
    return (
      <Page12
        top={plainTop(() => (setVolume(false), setWay(null)))}
        foot={
          <>
            <button type="button" className="nx-pb" onClick={() => (setMicSeen(true), toTap())}>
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
          <h1 className="nx-q mt-4">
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

  // "Can you hear me?" Only the first time on each phone, and only for talking. A tap or a spoken yes moves on.
  if (volume) {
    return (
      <Page12
        top={plainTop(() => (ai.stop(), setVolume(false)))}
        foot={
          <>
            <button type="button" className="nx-pb" onClick={() => (heardYou(), !voiceOn && void ai.start())}>
              {VOLUME.yes[lang]}
            </button>
            <button type="button" className="nx-sb mt-2" onClick={sayVolume}>
              {VOLUME.again[lang]}
            </button>
            <button type="button" className="nx-txtb" onClick={() => (ai.stop(), toTap())}>
              {T.screenInstead[lang]}
            </button>
          </>
        }
      >
        <div className="flex flex-col items-center pt-8 text-center">
          <span className="nx-bigic">
            <NIco name="sound" />
          </span>
          <h1 className="nx-q mt-4">{VOLUME.ask[lang]}</h1>
          <p className="nx-sub mt-2 max-w-[330px]">{volumeLine.slice(VOLUME.ask[lang].length + 1)}</p>
        </div>
      </Page12>
    );
  }

  // Talk, or tap: asked every time. The voice starts here, and only for talking.
  if (way === null) {
    const n = state.questions.filter((x) => state.answers[x.id] !== undefined).length;
    return (
      <Page12 round top={plainTop(() => (returning ? navigate("/") : go(me.origin === "centre" ? "body" : "place")))}>
        <div className="mt-4">
          <KynexLine topic="" text={returning ? WELCOME_BACK.title(firstName, lang) : firstAsk} />
          <p className="nx-sub mt-2 text-title leading-snug">{returning ? WELCOME_BACK.sub(n, total, lang) : en ? "You can talk to me, or tap your answers on the screen. It is the same assessment either way." : "आप मुझसे बात कर सकते हैं, या स्क्रीन पर जवाब चुन सकते हैं। दोनों में assessment एक ही है।"}</p>
        </div>
        <div className="nx-s12-ways">
          <button type="button" className="nx-g nx-s12-way" onClick={() => void toTalk()}>
            <span className="wi">
              <NIco name="wave" />
            </span>
            <span className="wt">
              <b>{en ? "Talk to Kynex" : "Kynex से बात कीजिए"}</b>
              <small>{en ? "In your own words" : "अपने शब्दों में"}</small>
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
              toTap();
            }}
          >
            <span className="wi">
              <NIco name="list" />
            </span>
            <span className="wt">
              <b>{en ? "Answer on the screen" : "स्क्रीन पर जवाब दीजिए"}</b>
              <small>{en ? "Tap your answers" : "अपने जवाब टैप कीजिए"}</small>
            </span>
            <NIco name="chev" />
          </button>
        </div>
        <p className="nx-sub mt-5 text-body">{en ? "You can change at any time. Your answers are kept." : "आप कभी भी बदल सकते हैं। आपके जवाब सेव रहेंगे।"}</p>
        {micPopUp}
      </Page12>
    );
  }

  // "You are not alone", after question 12.
  if (at === "alone") {
    return (
      <Page12
        top={<Bar12 at={null} total={total} done={answeredNs()} label={countOf(total, total, en)} en={en} onBack={() => go("s12")} />}
        foot={
          <button type="button" className="nx-pb" onClick={() => go(onward(state, at))}>
            {en ? "Continue" : "आगे बढ़ें"}
          </button>
        }
      >
        <InfoPage info="stats" en={en} name={firstName} />
      </Page12>
    );
  }

  const fresh = voiceOn ? unsaved() : "";
  const hearing = !!fresh;
  const heardCard = (hint: string) => (
    <div className="nx-g nx-heardc in-sight" aria-live="polite">
      <small>{hearing ? (en ? "You are saying" : "आप कह रहे हैं") : turn ? (en ? "You said" : "आपने कहा") : voiceOn ? (en ? "Kynex is listening" : "Kynex सुन रहा है") : en ? "To answer by talking" : "बोलकर जवाब देने के लिए"}</small>
      {hearing ? `“${fresh}”` : turn ? `“${turn.said}”` : voiceOn ? <span className="text-ink-soft">{hint}</span> : <span className="text-ink-soft">{en ? "Tap the round Kynex button, then speak." : "गोल Kynex बटन दबाइए, फिर बोलिए।"}</span>}
    </div>
  );
  const missed = turn && !hearing && /^(I did not catch|मैं समझ नहीं)/.test(turn.ack) && <p className="rl-lab">{turn.ack}</p>;

  // The same thing marked as making the pain worse and better. Kynex does not guess: it asks once.
  if (at === "clash") {
    if (!state.clash) return <Loading />;
    const ask = clashAsk(state.clash, lang);
    const choices = ["worse", "better", "both"] as const;
    return (
      <Page12 round top={head(<Bar12 at={place("s6")} total={total} done={answeredNs()} fill={1} label={countOf(place("s6"), total, en)} en={en} onBack={() => go("s6", true)} />)} foot={foot()}>
        <KynexLine topic="" text={ask} sub={way === "tap" ? T.one[lang] : undefined} />
        {way === "talk" && heardCard(choices.map((c) => CLASH[c][lang]).join("; "))}
        {way === "talk" && missed}
        <div className="mt-4">
          <RoundList label={ask}>
            {choices.map((c) => (
              <OneRow key={c} text={CLASH[c][lang]} on={false} busy={busy} onPick={() => void run("clash", () => settleClash(c), (s) => onward(s, "clash"))} />
            ))}
          </RoundList>
        </div>
        <Message>{message}</Message>
        <KynexAI lang={lang} />
      </Page12>
    );
  }

  // "Does it go down your leg?", part of question 1. What they have already said is chosen; they confirm it with Next.
  if (at === "leg") {
    if (!state.leg) return <Loading />;
    const leg = state.leg;
    const keep = (l: Leg) => void run("leg", () => saveLeg(l), () => "leg");
    return (
      <Page12
        round
        top={head(<Bar12 at={1} total={total} done={answeredNs("s1").filter((x) => x !== 1)} fill={0.85} label={countOf(1, total, en)} en={en} onBack={() => (review ? (setReview(false), go("summary")) : go("s1", true))} />)}
        foot={foot(
          <button type="button" className="nx-pb" disabled={busy || !legWhole(leg)} onClick={() => void run("leg", () => saveLeg({ ...leg, done: true }), (s) => onward(s, "leg"))}>
            {T.next[lang]}
          </button>,
        )}
      >
        <KynexLine topic="" text={LEG.ask[lang]} />
        {way === "talk" && heardCard(LEG.hint[lang])}
        {way === "talk" && missed}
        <LegChoice leg={leg} lang={lang} busy={busy} onChange={(l) => keep({ ...l, done: false })} />
        <Message>{message}</Message>
        <KynexAI lang={lang} inPage={way === "talk"} />
      </Page12>
    );
  }

  if (!cur) return <Loading />;
  const n = cur.n;
  const onBack = () => (review ? (setReview(false), go("summary")) : n === 1 ? setWay(null) : go(state.questions[n - 2]!.id, true));
  /** `fill`: how far into this question, for one asked in parts. */
  const barAt = (fill: number, back = onBack) => <Bar12 at={n} total={total} done={answeredNs(at)} fill={fill} label={countOf(n, total, en)} en={en} onBack={back} />;
  const bar = barAt(0.5);
  const topic = cur.safety ? T.safety[lang] : "";

  // The safety questions, on both ways: answered on the screen, never from what was said.
  if (cur.safety) {
    return (
      <SafetyQuestion
        key={`${cur.id}:${cur.options.join("|")}:${way}`}
        q={cur}
        told={toldFor(cur, state.told)}
        value={state.answers[cur.id]}
        way={way}
        lang={lang}
        busy={busy}
        atEnd={cameBack.current}
        openAt={openLine}
        top={(fill, back) => head(barAt(fill, back))}
        message={message}
        foot={foot}
        voiceOn={voiceOn}
        onLine={(line, lead) => {
          safetyLine.current = line;
          // Kynex stays silent after a press until it is told the next line.
          if (line && voiceOn) tellVoice(ai, `[screen] Safety check. Ask exactly this, once, then wait for a clear yes or no and press the Yes or No button: "${lead ? `${lead} ` : ""}${line}"`);
          else if (!line && voiceOn && way === "talk") tellVoice(ai, "[screen] Every line of this safety question is answered. Say thank you in a few words; the patient presses Continue.");
        }}
        onSave={(value, how) => void answer(cur.id, value, how)}
      />
    );
  }

  const card = heardCard(sayHint(cur, state.answers, lang));

  // Two answers were heard where only one fits. Kynex does not guess: say one, or tap it.
  if (closer?.id === cur.id) {
    const ask = closerAsk(cur.id, lang);
    return (
      <Page12 round top={head(bar)} foot={foot()}>
        <KynexLine topic="" text={ask} />
        {card}
        {missed}
        <p className="rl-lab">{en ? "I heard two answers. Say one, or tap it." : "मैंने दो जवाब सुने। एक बोलिए, या टैप कीजिए।"}</p>
        <ChooseOne options={closer.options} value={undefined} label={ask} lang={lang} busy={busy} onPick={(o) => void answer(cur.id, o)} />
        <p className="rl-lab">{en ? "Your own words are kept too." : "आपके अपने शब्द भी सेव हैं।"}</p>
        <Message>{message}</Message>
        <KynexAI lang={lang} />
      </Page12>
    );
  }

  const answered = state.answers[cur.id];
  const passOn = () => {
    const to = onward(state, cur.id);
    if (to === "summary") setReview(false);
    go(to);
  };
  const next = (
    <button type="button" className="nx-pb" disabled={busy} onClick={passOn}>
      {T.next[lang]}
    </button>
  );

  const talk = way === "talk";
  // Question 1. Talking: the body stays in sight and what they say lights up; a tap is kept at once, so the voice knows.
  if (cur.kind === "places") {
    const hurts = hurtsOf(state.answers.s1);
    if (talk) return <PlacesTalk hurts={hurts} asked={askedAloud(state, at) ?? ""} card={card} missed={missed} lang={lang} busy={busy} top={head(bar)} foot={foot} message={message} onKeep={(h) => void run("s1", () => keepPlaces(h), () => "s1")} onNext={passOn} />;
    return (
      <Places
        key={`s1:${carried}`}
        value={hurts}
        heardLeg={state.leg}
        spread={state.spread}
        onDropSpread={() => void dropSpread().then(put, () => setMessage(T.cantReach[lang]))}
        lang={lang}
        busy={busy}
        top={head(bar)}
        foot={foot}
        message={message}
        onSave={(h, leg) => void run("s1", async () => {
          const s = await save12("s1", h);
          return leg ? saveLeg({ ...leg, done: true }) : s;
        }, (s) => onward(s, "s1"))}
      />
    );
  }
  if (cur.kind === "many")
    return (
      <Many
        key={`${cur.id}:${cur.options.join("|")}:${carried}`}
        q={cur}
        value={answered}
        card={talk ? card : undefined}
        missed={talk && missed}
        lang={lang}
        busy={busy}
        top={head(bar)}
        foot={foot}
        message={message}
        onMic={ai.available && ai.state !== "nomic" ? () => void (voiceOn || ai.start()) : undefined}
        onDraft={(d) => {
          draft.current = d;
        }}
        // Nothing changed by hand: what was said, and the words it was said in, stay as they are.
        onSave={(v) => (JSON.stringify(v) === JSON.stringify(answered) ? passOn() : void answer(cur.id, v))}
      />
    );
  return (
    // "Choose one" moves on by itself. Next is only there to pass an answer already given.
    <Page12 round top={head(bar)} foot={foot(answered !== undefined && next)}>
      <KynexLine topic={topic} text={promptOf(cur, lang)} sub={talk ? undefined : T.one[lang]} />
      {talk && card}
      {talk && missed}
      <div className="mt-4">
        <ChooseOne options={cur.options} value={answered} label={promptOf(cur, lang)} lang={lang} busy={busy} onPick={(o) => void answer(cur.id, o)} />
      </div>
      <Message>{message}</Message>
      <KynexAI lang={lang} inPage={talk} />
    </Page12>
  );
}

/** Which leg, and how far down: one answer in each part, two to a row. "It does not" takes the second part away. */
function LegChoice({ leg, lang, busy, onChange }: { leg: Pick<Leg, "which" | "far">; lang: Lang; busy: boolean; onChange: (l: Pick<Leg, "which" | "far">) => void }) {
  return (
    <div className="nx-s12-leg">
      <p className="nx-s12-grp">{LEG.which[lang]}</p>
      <div className="rl-list two" role="group" aria-label={LEG.which[lang]}>
        {(["left", "right", "both", "none"] as const).map((w) => (
          <OneRow key={w} text={LEG_WHICH[w][lang]} on={leg.which === w} busy={busy} onPick={() => onChange({ which: w, far: w === "none" ? null : leg.far })} />
        ))}
      </div>
      {leg.which !== "none" && (
        <>
          <p className="nx-s12-grp">{LEG.far[lang]}</p>
          <div className="rl-list two" role="group" aria-label={LEG.far[lang]}>
            {(["buttock", "thigh", "knee", "foot"] as const).map((f) => (
              <OneRow key={f} text={LEG_FAR[f][lang]} on={leg.far === f} busy={busy} onPick={() => onChange({ which: leg.which, far: f })} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/**
 * Question 1 while talking (approved 28 Dec 2026): the body in sight with what was said lit up, then the exact spot and
 * how bad it is with their choices on the screen. Every tap is saved at once, so Kynex always asks what the screen asks.
 */
function PlacesTalk({ hurts, asked, card, missed, lang, busy, top, foot, message, onKeep, onNext }: { hurts: Hurt[]; asked: string; card: ReactNode; missed: ReactNode; lang: Lang; busy: boolean; top: ReactNode; foot: Foot; message?: string; onKeep: (hurts: Hurt[]) => void; onNext: () => void }) {
  const en = lang === "en";
  const p = pendingIn(hurts);
  const without = (place: string) => hurts.filter((x) => x.place !== place);
  const set = (part: Partial<Hurt>) => onKeep(hurts.map((x) => (x.place === p!.place ? { ...x, ...part } : x)));
  const touch = (area: string) => {
    const place = PLACE_OF[area] ?? area;
    if (busy || !PLACES.includes(place)) return;
    // A place already answered is asked again from the start.
    onKeep(hurts.some((x) => x.place === place) ? hurts.map((x) => (x.place === place ? { place } : x)) : [...hurts, { place }]);
  };
  const options = p?.part === "spot" ? (SPOTS[p.place] ?? []) : LEVELS;
  return (
    <Page12
      round
      top={top}
      foot={foot(
        !p && (
          <button type="button" className="nx-pb" disabled={busy || hurts.length === 0} onClick={onNext}>
            {T.next[lang]}
          </button>
        ),
      )}
    >
      <KynexLine topic="" text={p ? asked.split(/(?<=[?？])\s/)[0]! : en ? "Where does it hurt?" : "दर्द कहाँ है?"} />
      {card}
      {missed}
      <div className={`nx-s12-body talking ${p ? "small" : ""}`}>
        <BodyFigure picked={hurts.map((x) => AREA[x.place] ?? x.place)} onToggle={touch} front={en ? "Front" : "सामने"} back={en ? "Back" : "पीछे"} only={PLACES.map((x) => AREA[x] ?? x)} />
      </div>
      {p ? (
        <>
          <div className="mt-3">
            <ChooseOne options={options} value={undefined} label={asked} lang={lang} busy={busy} onPick={(o) => set(p.part === "spot" ? { spot: o } : { level: o })} />
          </div>
          <button type="button" className="nx-txtb" disabled={busy} onClick={() => onKeep(without(p.place))}>
            {en ? "It does not hurt here" : "यहाँ दर्द नहीं है"}
          </button>
        </>
      ) : (
        hurts.length > 0 && (
          <div className="nx-chips nx-s12-picked">
            {hurts.map((x) => (
              <button key={x.place} type="button" aria-pressed disabled={busy} onClick={() => touch(AREA[x.place] ?? x.place)}>
                {opt(x.place, lang)}
                <NIco name="check" />
              </button>
            ))}
          </div>
        )
      )}
      <Message>{message}</Message>
      <KynexAI lang={lang} inPage />
    </Page12>
  );
}

type Foot = (main?: ReactNode) => ReactNode;

/**
 * "Choose all that apply", then Next. Questions 5 to 7 also take the patient's own words. `card`: talking, so what was
 * heard is above the answers, what was said is ticked, and a long list sits two to a row to fit without scrolling.
 */
function Many({ q, value, card, missed, lang, busy, top, foot, message, onMic, onDraft, onSave }: { q: Q12; value: unknown; card?: ReactNode; missed?: ReactNode; lang: Lang; busy: boolean; top: ReactNode; foot: Foot; message?: string; onMic?: () => void; onDraft: (d: (string | Own)[]) => void; onSave: (v: (string | Own)[]) => void }) {
  const had = Array.isArray(value) ? (value as (string | Own)[]) : [];
  const [picked, setPicked] = useState<string[]>(had.filter((v): v is string => typeof v === "string" && q.options.includes(v)));
  /** "Something else": null while closed. */
  const [own, setOwn] = useState<string | null>(had.find(isOwn)?.other ?? null);
  const all: (string | Own)[] = [...picked, ...(own?.trim() ? [{ other: own.trim() }] : [])];
  useEffect(() => onDraft(all), [picked, own]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Page12
      round
      top={top}
      foot={foot(
        <button type="button" className="nx-pb" disabled={busy || all.length === 0} onClick={() => onSave(all)}>
          {T.next[lang]}
        </button>,
      )}
    >
      <KynexLine topic="" text={promptOf(q, lang)} sub={card ? undefined : T.all[lang]} />
      {card}
      {missed}
      <div className="mt-4">
        <ChooseAll
          // Six long answers fit one to a row only on a tall screen.
          two={!!card && q.options.length + (q.other ? 1 : 0) >= (window.innerHeight < 820 ? 6 : 7)}
          groups={q.groups.length ? q.groups : [{ title: "", options: q.options.filter((o) => o !== q.none) }]}
          none={q.none}
          other={q.other}
          picked={picked}
          own={own}
          label={promptOf(q, lang)}
          lang={lang}
          busy={busy}
          onMic={onMic}
          onDone={() => onSave(all)}
          onChange={(p, o) => {
            setPicked(p);
            setOwn(o);
          }}
        />
      </div>
      {card && own?.trim() && <p className="rl-lab">{ownKept(own.trim(), lang)}</p>}
      <Message>{message}</Message>
      <KynexAI lang={lang} inPage={!!card} />
    </Page12>
  );
}

/**
 * Question 1 on the screen: the body, front and back, with the nine places. A touch on a place opens a pop-up for
 * its exact spot (the neck and the back) and how bad it is there; the place then shows under the body, and a touch on
 * it opens the pop-up again. The whole question, with Next, stays on one screen.
 */
function Places({ value, heardLeg, spread, lang, busy, top, foot, message, onSave, onDropSpread }: { value: Hurt[]; heardLeg: Leg | null; spread: State12["spread"]; onDropSpread: () => void; lang: Lang; busy: boolean; top: ReactNode; foot: Foot; message?: string; onSave: (hurts: Hurt[], leg: Pick<Leg, "which" | "far"> | null) => void }) {
  const en = lang === "en";
  const [hurts, setHurts] = useState<Hurt[]>(value);
  const [open, setOpen] = useState<string | null>(null);
  /** Once the exact spot is picked the pop-up asks how bad it is; "change" brings the spots back. */
  const [spotOpen, setSpotOpen] = useState(false);
  /** The leg or arm they told Kynex about, opened to check it. */
  const [spreadOpen, setSpreadOpen] = useState(false);
  /**
   * "Does it go down your leg?": a pop-up of its own after the place and how bad it is, when the pain is in the back.
   * What they have already said is chosen; it counts once they press Done.
   */
  const sides = spread?.limb === "leg" ? spread : null;
  const [leg, setLeg] = useState<Leg>(heardLeg ?? { which: sides?.side ?? null, far: sides?.end ? "foot" : (sides?.far ?? null), done: false });
  const [legOpen, setLegOpen] = useState(false);
  const back = (hs: Hurt[]) => hs.some((x) => x.place === "Lower back" || x.place === "Upper back");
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
    if (part.level) {
      setOpen(null);
      if (back([{ place }]) && !leg.done) setLegOpen(true);
    }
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
      round
      top={top}
      foot={foot(
        <button type="button" className="nx-pb" disabled={busy || !ready} onClick={() => (back(hurts) && !leg.done ? setLegOpen(true) : onSave(hurts, back(hurts) ? leg : null))}>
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
          {back(hurts) && leg.done && (
            <button type="button" aria-pressed disabled={busy} onClick={() => setLegOpen(true)}>
              {LEG_WHICH[leg.which!][lang]}
              <NIco name="check" />
            </button>
          )}
          {spread && (spread.limb === "arm" || !back(hurts)) && (
            <button type="button" aria-pressed disabled={busy} onClick={() => setSpreadOpen(true)}>
              {spreadShort(spread, lang)}
              <NIco name="check" />
            </button>
          )}
        </div>
      )}
      <Message>{message}</Message>
      {spread && spreadOpen && (
        <Sheet onClose={() => setSpreadOpen(false)} label={spreadShort(spread, lang)}>
          <h3>{en ? "You told me:" : "आपने बताया था:"}</h3>
          <p className="mt-1 text-body">{spreadText(spread, lang, "your")}</p>
          <div className="mt-4">
            <RoundList label={en ? "Is that right?" : "सही है?"}>
              <OneRow text={en ? "Yes, that’s right" : "हाँ, सही है"} on={false} busy={busy} onPick={() => setSpreadOpen(false)} />
              <OneRow text={en ? "No, take it away" : "नहीं, इसे हटाइए"} on={false} busy={busy} onPick={() => (setSpreadOpen(false), onDropSpread())} />
            </RoundList>
          </div>
        </Sheet>
      )}
      {legOpen && (
        <Sheet onClose={() => setLegOpen(false)} label={LEG.ask[lang]}>
          <button type="button" onClick={() => setLegOpen(false)} aria-label={en ? "Close" : "बंद करें"} className="absolute right-3.5 top-3.5 grid size-10 place-items-center rounded-full bg-[rgba(31,51,80,.06)]">
            <NIco name="close" />
          </button>
          <h3 className="pr-11">{LEG.ask[lang]}</h3>
          <LegChoice leg={leg} lang={lang} busy={busy} onChange={(l) => setLeg({ ...l, done: false })} />
          <button type="button" className="nx-pb mt-4" disabled={!legWhole(leg)} onClick={() => (setLeg({ ...leg, done: true }), setLegOpen(false))}>
            {en ? "Done" : "हो गया"}
          </button>
        </Sheet>
      )}
      {h && (
        <Sheet onClose={close} label={opt(h.place, lang)}>
          <button type="button" onClick={close} aria-label={en ? "Close" : "बंद करें"} className="absolute right-3.5 top-3.5 grid size-10 place-items-center rounded-full bg-[rgba(31,51,80,.06)]">
            <NIco name="close" />
          </button>
          <h3 className="pr-11">{askSpot ? (en ? `${opt(h.place, lang)}: where exactly?` : `${opt(h.place, lang)}: ठीक कहाँ?`) : en ? `${opt(h.place, lang)}: how bad is it?` : `${opt(h.place, lang)}: दर्द कितना है?`}</h3>
          <div className="mt-4">
            <ChooseOne options={askSpot ? (SPOTS[h.place] ?? []) : LEVELS} value={askSpot ? h.spot : h.level} label={opt(h.place, lang)} lang={lang} busy={false} onPick={(o) => set(h.place, askSpot ? { spot: o } : { level: o })} />
          </div>
          <div className="mt-3 flex items-center justify-between gap-3 text-body">
            {needsSpot && !askSpot ? (
              <button type="button" className="underline" onClick={() => setSpotOpen(true)}>
                {opt(h.spot!, lang)} · {en ? "change" : "बदलें"}
              </button>
            ) : (
              <span />
            )}
            <button type="button" className="underline" onClick={() => remove(h.place)}>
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
 * A safety question (2 or 3). On the screen way: choose each line felt, or "None of these", then Next. On the talk way
 * each line is asked in turn and answered Yes or No. Either way the answer is given on the screen, a "no" can never be
 * saved as a "yes", and "None of these" is only ever pressed by hand. An answer that would stop the sign-up is
 * checked once first.
 *
 * A long one comes in parts (lib/signup12/words.ts, safetyParts), each on one screen, still counted as one question.
 * Nothing is saved until the last part is answered.
 *
 * `told`: the lines the patient has already mentioned. Each is asked as "You told me you have leg numbness. Is that
 * right?" and is never filled in: it needs its own yes or no, so "None of these" leaves it open. With every answer goes
 * how it was given, by a finger or by the voice.
 *
 * NOTHING IS ANSWERED UNSEEN: if a part still does not fit (large text on a small phone), its button reads "See the
 * rest" and only scrolls, until the last line has been on the screen.
 */
function SafetyQuestion({ q, told, value, way, lang, busy, atEnd, openAt, top, message, foot, voiceOn, onLine, onSave }: { q: Q12; told: Record<string, string>; value: unknown; way: Way; lang: Lang; busy: boolean; atEnd: boolean; openAt?: string; top: (fill: number, back?: () => void) => ReactNode; message?: string; foot: Foot; voiceOn: boolean; onLine: (line: string | null, lead: string | null) => void; onSave: (v: unknown, how: How) => void }) {
  const en = lang === "en";
  /** The voice presses a button through the app; only a real finger, mouse or key makes a trusted press. */
  const press = useRef<"tap" | "voice">("tap");
  const how = useRef<How>({});
  useEffect(() => {
    const note = (e: MouseEvent) => (press.current = e.isTrusted ? "tap" : "voice");
    document.addEventListener("click", note, true);
    return () => document.removeEventListener("click", note, true);
  }, []);
  const by = (ls: string[]) => ls.forEach((l) => (how.current[l] = press.current));
  /** On the screen way: the mentioned line being checked before moving on, and those already answered No. */
  const [check, setCheck] = useState<string | null>(null);
  const refused = useRef<string[]>([]);
  const parts = safetyParts(q);
  const lines = parts.flat();
  const had = Array.isArray(value) ? (value as string[]) : null;
  const [part, setPart] = useState(openAt ? Math.max(0, parts.findIndex((p) => p.includes(openAt))) : atEnd && had ? parts.length - 1 : 0);
  /** The screen way: what is chosen in each part, "None of these" included. */
  const [picks, setPicks] = useState<string[][]>(
    parts.map((p) => {
      if (!had) return [];
      const mine = p.filter((l) => had.includes(l));
      return mine.length ? mine : [q.none!];
    }),
  );
  /** The talk way: each line's yes or no so far. */
  const [yn, setYn] = useState<Record<string, boolean>>(had ? Object.fromEntries(lines.map((l) => [l, had.includes(l)])) : {});
  const [confirming, setConfirming] = useState<string[] | null>(null);
  useTapPause(part);
  const here = parts[part]!;
  const last = part === parts.length - 1;
  const asking = q.kind === "many" && way === "talk";
  const current = asking ? here.find((l) => yn[l] === undefined) : undefined;
  const text = q.kind === "one" ? [told[q.id] && toldLine(told[q.id]!, lang), promptOf(q, lang)].filter(Boolean).join(" ") : partAsk(q, part, lang);
  // The voice is told each line as it comes up, and reads only that line.
  const line = q.kind === "one" ? text : current ? ((told[current] && toldAsk(told[current]!, lang)) || opt(current, lang)) : null;
  useEffect(() => {
    if (q.kind === "one" || asking) onLine(line, q.kind === "many" && current === here[0] ? text : null);
    else onLine(null, null);
  }, [line, asking, voiceOn]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = (v: unknown) => {
    const risky = Array.isArray(v) ? (v as string[]).filter((x) => STOPPING.includes(x)) : [];
    if (risky.length && !risky.every((x) => had?.includes(x))) return setConfirming(v as string[]);
    onSave(v, how.current);
  };
  const orNone = (felt: string[]) => (felt.length ? felt : [q.none!]);
  const confirm = confirming && (
    <ConfirmStop
      prompt={confirming.filter((x) => STOPPING.includes(x)).map((x) => opt(x, lang)).join(". ")}
      en={en}
      onYes={() => {
        const v = confirming;
        setConfirming(null);
        onSave(v, how.current);
      }}
      onNo={() => setConfirming(null)}
    />
  );
  const bar = top((part + 0.5) / parts.length, part > 0 ? () => setPart(part - 1) : undefined);
  const title = q.groups.length > 1 ? <p className="nx-s12-grp mt-3">{q.groups[part]!.title.split(", ").map((p) => opt(p, lang)).join(", ")}</p> : null;

  // Yes or no (question 3 for joints).
  if (q.kind === "one") {
    return (
      <Page12 round top={bar} foot={foot()}>
        <KynexLine topic={T.safety[lang]} text={text} sub={T.one[lang]} />
        <div className="mt-4">
          <ChooseOne options={q.options} value={value} label={text} lang={lang} busy={busy} onPick={(o) => (by([q.id]), save(o))} />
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
    /** This part is answered: on to the next one, or save. */
    const forward = (now: Record<string, boolean>) => (last ? save(orNone(lines.filter((l) => now[l]))) : setPart(part + 1));
    return (
      <SafetyAsk
        key={part}
        lines={here}
        told={told}
        yn={yn}
        current={current}
        lang={lang}
        busy={busy}
        top={bar}
        foot={foot}
        onAnswer={(l, v) => {
          const now = { ...yn, [l]: v };
          by([l]);
          setYn(now);
          // The next part comes up by itself, so talking carries on without a press. The last one waits for Continue.
          if (!last && here.every((x) => now[x] !== undefined)) setPart(part + 1);
        }}
        onChange={(l) => setYn(Object.fromEntries(Object.entries(yn).filter(([k]) => k !== l)))}
        onNone={() => {
          const open = here.filter((l) => yn[l] === undefined && !told[l]);
          const now = { ...yn, ...Object.fromEntries(open.map((l) => [l, false])) };
          by(open);
          setYn(now);
          if (here.every((l) => now[l] !== undefined)) forward(now);
        }}
        onNext={() => forward(yn)}
        head={
          <>
            <KynexLine topic={T.safety[lang]} text={text} sub={en ? "I ask everyone, and I ask each one directly." : "मैं यह सबसे पूछता हूँ, और हर बात सीधे पूछता हूँ।"} />
            {title}
          </>
        }
      >
        <Message>{message}</Message>
        {confirm}
        <KynexAI lang={lang} />
      </SafetyAsk>
    );
  }

  /** A line they mentioned and have not chosen gets its own yes or no before the screen moves on. */
  const pass = (all: string[][]) => {
    const open = had ? undefined : here.find((l) => told[l] && !all[part]!.includes(l) && !refused.current.includes(l));
    if (open) return setCheck(open);
    // Every line not touched is a No given by pressing Next.
    by(here.filter((l) => how.current[l] === undefined && !had));
    return last ? save(orNone(all.flat().filter((l) => l !== q.none))) : setPart(part + 1);
  };
  const checked = (yes: boolean) => {
    const l = check!;
    by([l]);
    setCheck(null);
    if (!yes) refused.current.push(l);
    const all = yes ? picks.map((x, i) => (i === part ? [...x.filter((p) => p !== q.none), l] : x)) : picks;
    setPicks(all);
    pass(all);
  };
  return (
    <SafetyChoose
      key={part}
      q={q}
      lines={here}
      picked={picks[part]!}
      label={text}
      lang={lang}
      busy={busy}
      top={bar}
      foot={foot}
      onChange={(p) => {
        const was = picks[part]!;
        by(here.filter((l) => was.includes(l) !== p.includes(l)));
        setPicks(picks.map((x, i) => (i === part ? p : x)));
      }}
      onNext={() => pass(picks)}
      head={
        <>
          <KynexLine topic={T.safety[lang]} text={text} sub={T.all[lang]} />
          {title}
        </>
      }
    >
      <Message>{message}</Message>
      {check && (
        <Sheet onClose={() => setCheck(null)} label={T.safety[lang]}>
          <h3>{toldAsk(told[check]!, lang)}</h3>
          <p className="mt-1 text-body text-ink-soft">{opt(check, lang)}</p>
          <div className="mt-4">
            <RoundList label={toldAsk(told[check]!, lang)!}>
              <OneRow text={en ? "Yes" : "हाँ"} on={false} busy={busy} onPick={() => checked(true)} />
              <OneRow text={en ? "No" : "नहीं"} on={false} busy={busy} onPick={() => checked(false)} />
            </RoundList>
          </div>
        </Sheet>
      )}
      {confirm}
      <KynexAI lang={lang} />
    </SafetyChoose>
  );
}

const RestButton = ({ lang, onClick }: { lang: Lang; onClick: () => void }) => (
  <button type="button" className="nx-pb" onClick={onClick}>
    {lang === "en" ? "See the rest" : "बाकी देखें"}
  </button>
);

/** One part of a safety question on the screen way. */
function SafetyChoose({ q, lines, picked, label, lang, busy, top, foot, head, children, onChange, onNext }: { q: Q12; lines: string[]; picked: string[]; label: string; lang: Lang; busy: boolean; top: ReactNode; foot: Foot; head: ReactNode; children: ReactNode; onChange: (picked: string[]) => void; onNext: () => void }) {
  const { endRef, seen, showRest } = useSeenLast<HTMLSpanElement>();
  return (
    <Page12
      round
      top={top}
      foot={foot(
        safetyButton(seen, picked.length) === "rest" ? (
          <RestButton lang={lang} onClick={showRest} />
        ) : (
          <button type="button" className="nx-pb" disabled={busy || picked.length === 0} onClick={onNext}>
            {T.next[lang]}
          </button>
        ),
      )}
    >
      {head}
      <div className="mt-4">
        <ChooseAll groups={[{ title: "", options: lines }]} none={q.none} picked={picked} label={label} lang={lang} busy={busy} onChange={onChange} end={<span ref={endRef} aria-hidden className="block" />} />
      </div>
      {children}
    </Page12>
  );
}

/** One part of a safety question on the talk way: each line in turn, Yes or No. */
function SafetyAsk({ lines, told, yn, current, lang, busy, top, foot, head, children, onAnswer, onChange, onNone, onNext }: { lines: string[]; told: Record<string, string>; yn: Record<string, boolean>; current?: string; lang: Lang; busy: boolean; top: ReactNode; foot: Foot; head: ReactNode; children: ReactNode; onAnswer: (line: string, yes: boolean) => void; onChange: (line: string) => void; onNone: () => void; onNext: () => void }) {
  const en = lang === "en";
  const { endRef, seen, showRest } = useSeenLast<HTMLSpanElement>();
  // The line being asked is brought into sight, so it is never asked from below the edge of the screen.
  const curRow = useRef<HTMLDivElement>(null);
  useEffect(() => {
    curRow.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [current]);
  return (
    <Page12
      round
      top={top}
      foot={foot(
        safetyButton(seen, 0) === "rest" ? (
          <RestButton lang={lang} onClick={showRest} />
        ) : current ? (
          // A line they mentioned is only ever answered by its own yes or no.
          lines.some((l) => yn[l] === undefined && !told[l]) && (
            <button type="button" className="nx-sb" disabled={busy} onClick={onNone}>
              {lines.some((l) => yn[l] || told[l]) ? (en ? "None of the others" : "बाकी में से कुछ नहीं") : T.none[lang]}
            </button>
          )
        ) : (
          <button type="button" className="nx-pb" disabled={busy} onClick={onNext}>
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
                {isCur && <small>{(told[l] && toldAsk(told[l]!, lang)) || (en ? "Kynex is asking" : "Kynex पूछ रहा है")}</small>}
                {opt(l, lang)}
              </span>
              {isCur ? (
                <span className="yn">
                  <button type="button" className="nx-cb" disabled={busy} onClick={() => onAnswer(l, true)}>
                    {en ? "Yes" : "हाँ"}
                  </button>
                  <button type="button" className="nx-cb" disabled={busy} onClick={() => onAnswer(l, false)}>
                    {en ? "No" : "नहीं"}
                  </button>
                </span>
              ) : v !== undefined ? (
                <button type="button" className={`ans ${v ? "yes" : ""}`} aria-label={`${opt(l, lang)}: ${v ? (en ? "Yes" : "हाँ") : en ? "No" : "नहीं"}. ${en ? "Change" : "बदलें"}`} disabled={busy} onClick={() => onChange(l)}>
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
      {children}
    </Page12>
  );
}
