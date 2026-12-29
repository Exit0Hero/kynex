import { reportSymptom, type Me } from "@kynex/api-client-react";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useLocation } from "wouter";
import { AssistantLine, LineClosed } from "../../lib/assistant/line.ts";
import { laterNow, laterOpening } from "../../lib/assistant/later.ts";
import { CHOICE_PRESSED, kindOf, NET_ALREADY, netApplies, netTold, POP_UP_PRESSED, safetyPopUp, SAFETY_TICKS_BY_HAND, safetyPressed as safetyPressedNote, safetyTapRefusal, sameWords, signupNow, signupOpening, signupSaid } from "../../lib/assistant/signup.ts";
import { answerOf, leadOf, mayPress } from "../../lib/assistant/yes-no.ts";
import { openVisits } from "../../lib/centres/voice-visits.ts";
import { signupVoice } from "../../lib/signup/voice.ts";
import { voiceBackLine, voiceDown } from "../../lib/assistant/down.ts";
import { WakeListener } from "../../lib/assistant/wake.ts";
import { WakeMic } from "../../lib/assistant/wake-mic.ts";
import { forgetMicAnswers, mayAskHere, micPutOffToday, micSaidYes, micStep, putMicOff, saveMicYes, type PhoneMic } from "../../lib/assistant/mic-ask.ts";
import { WAKE_EVENT, wakeOn } from "../../lib/prefs.ts";
import { PermissionFlow } from "../permissions/PermissionFlow.tsx";
import { savePermission, stateOf } from "../../lib/permissions.ts";
import { askedLine, exerciseAction, fill, inExercise, kinNumberSheetOpen, kinQuestion, look, popUp, scrollPage, setSlider, tap, touchOnlyPage, type ExerciseAction } from "../../lib/assistant/screen.ts";
import { must } from "../../lib/api.ts";
import { useLang } from "../../lib/lang.ts";
import { allowSound, soundAllowed, TalkAudio } from "../../lib/talk/audio.ts";
import { isEcho } from "../../lib/talk/echo.ts";
import { videoTalking } from "../../lib/media.ts";
import { isSpeaking, stopSpeaking } from "../../lib/voice.ts";
import { exercisePain } from "../../lib/exercise-pain.ts";

/**
 * Kynex's voice, kept above every page so the microphone stays on while the patient moves around
 * (project head, 11 Dec 2026, D-084: voice does everything, including exercises; the microphone stays on
 * until the patient closes it). Voice is for test accounts only until Legal clears patient speech going
 * to an AI service.
 */

export type VoiceState = "off" | "connecting" | "listening" | "waiting" | "speaking" | "nomic" | "offline" | "error";
export interface Card {
  question: string;
  detail: string;
  done?: boolean;
}

interface AssistantApi {
  available: boolean;
  state: VoiceState;
  heard: string;
  said: string;
  error: string;
  log: { who: "you" | "kynex"; text: string }[];
  card: Card | null;
  showSay: boolean;
  reading: boolean;
  /** The microphone pop-up is up, so no other question should be. */
  micPopup: boolean;
  /** Turns the microphone on (must be called from a tap), optionally with a first request. */
  start(first?: string, how?: "tap" | "voice"): Promise<void>;
  /** Starts the conversation itself (the Home greeting), where the phone allows it. False: the patient has to tap. */
  greet(words: string): Promise<boolean>;
  /** Stops it talking so the patient can answer now (a tap on the bubble). */
  hush(): void;
  /** How loud the patient and the assistant are right now, 0 to 1. */
  levels(): { mic: number; voice: number };
  stop(): void;
  /** Something the patient chose or typed. If the line is closed this OPENS it (microphone and all). */
  ask(text: string): void;
  /** A message from the screen, passed on only if the line is already open. It never opens the line. */
  tell(text: string): void;
  answerCard(yes: boolean): void;
  closeCard(): void;
  setShowSay(v: boolean): void;
  stopReading(): void;
}

const NONE: AssistantApi = {
  available: false,
  state: "off",
  heard: "",
  said: "",
  error: "",
  log: [],
  card: null,
  showSay: false,
  reading: false,
  micPopup: false,
  start: async () => {},
  greet: async () => false,
  hush: () => {},
  levels: () => ({ mic: 0, voice: 0 }),
  stop: () => {},
  ask: () => {},
  tell: () => {},
  answerCard: () => {},
  closeCard: () => {},
  setShowSay: () => {},
  stopReading: () => {},
};

const Ctx = createContext<AssistantApi>(NONE);
export const useAssistant = () => useContext(Ctx);

/** A cost guard for testing: voice minutes one device can use in a day (the amount is still to be decided). */
const DAILY_MINUTES = 60;
const usedKey = () => `kynex-voice-ms-${new Date().toISOString().slice(0, 10)}`;
const usedMs = () => {
  try {
    return Number(localStorage.getItem(usedKey())) || 0;
  } catch {
    return 0;
  }
};

const PAGES: Record<string, string> = {
  home: "/",
  session: "/session",
  progress: "/progress",
  care: "/care",
  shop: "/care/shop",
  chat: "/care/chat",
  visits: "/visits",
  call: "/visits?book=call",
  family: "/kin",
  account: "/account",
  exercises: "/learn",
  reports: "/reports",
  settings: "/settings",
  permissions: "/permissions",
  notifications: "/notifications",
  privacy: "/privacy",
  questions: "/questionnaire",
};

/** If nobody answers the greeting, the microphone goes off again and the button goes still. */
const NO_ANSWER_MS = 20_000;

/** If the voice service has not connected in this long, or has not answered in this long once connected, say so. */
const CONNECT_MS = 12_000;
const NO_REPLY_MS = 8_000;

/**
 * What the phone says about the microphone for Kynex. Asked once; the answer keeps itself up to date.
 * "unknown": this phone cannot say (an older iPhone), which is treated like "not asked yet".
 */
let micStatus: PermissionStatus | null | undefined;
async function micPermission(): Promise<PhoneMic> {
  // On the local development build only: a test can say what the phone answers, to try every case.
  if (import.meta.env.DEV) {
    const pretend = sessionStorage.getItem("kynex-dev-mic-phone") as PhoneMic | null;
    if (pretend) return pretend;
  }
  if (micStatus === undefined) {
    try {
      micStatus = await navigator.permissions.query({ name: "microphone" as PermissionName });
    } catch {
      micStatus = null;
    }
  }
  return micStatus?.state ?? "unknown";
}
/** The microphone has already been opened for Kynex since this page was opened. */
let micUsed = false;
/** The person or the phone refused the quiet "Hey Kynex" microphone in this visit: it is not asked for again by itself. */
let micRefused = false;
/** The microphone answer the app's permission pop-ups have saved on this phone, as last seen here. */
let micSaved = stateOf("microphone");

/**
 * Who is asked for the microphone, and when: see lib/assistant/mic-ask.ts (project head, 24 Dec 2026: "Its not
 * asking me for the mic permission"). The phone's real state decides every time; nothing is counted as asked until
 * a button is pressed; "Not now" holds for that day only.
 */
/** A recorded line, an exercise video or any other clip is playing with sound. */
const soundPlaying = () =>
  isSpeaking() || videoTalking() || Array.from(document.querySelectorAll<HTMLMediaElement>("video, audio")).some((m) => !m.paused && !m.ended && !m.muted);

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
/**
 * Where the sign-up stands, for the voice. On a safety question the page may not say which line it is asking (the
 * 12-question sign-up shows Yes and No on that one line only), so the line is read off the screen.
 */
const signupSeen = () => {
  const now = signupNow();
  return now?.safety && !now.question ? { ...now, question: askedLine() } : now;
};
const devCalls: { tool: string; args: Record<string, unknown>; result: unknown }[] = [];
const isOffline = (): boolean => !navigator.onLine;

export function AssistantProvider({ me, children }: { me: Me; children: ReactNode }) {
  const [path, navigate] = useLocation();
  const [lang] = useLang();
  const available = me.role === "patient" && me.testAccount;
  const [state, setState] = useState<VoiceState>("off");
  const [heard, setHeard] = useState("");
  const [said, setSaid] = useState("");
  const [error, setError] = useState("");
  const [log, setLog] = useState<AssistantApi["log"]>([]);
  const [card, setCard] = useState<Card | null>(null);
  const [showSay, setShowSay] = useState(false);
  const [reading, setReading] = useState(false);

  const line = useRef<AssistantLine | null>(null);
  const audio = useRef<TalkAudio | null>(null);
  const pending = useRef<null | (() => Promise<string>)>(null);
  const turn = useRef({ heard: "", said: "", fresh: true });
  const timers = useRef<{ wait?: ReturnType<typeof setTimeout>; tick?: ReturnType<typeof setInterval>; quiet?: ReturnType<typeof setTimeout>; silent?: ReturnType<typeof setTimeout> }>({});
  /** What it said last, to recognise its own echo. */
  const lastSaid = useRef("");
  /**
   * Sign-up safety check, one press for one answer. "pressed": Kynex has just pressed an answer. "asked": it has
   * spoken since (the next line). Only when the patient then speaks is it "no" again and a press allowed. (The
   * last words of the patient's earlier answer can arrive late; they must not open the way for a second press.)
   */
  const safetyPressed = useRef<"no" | "pressed" | "asked">("no");
  /**
   * The patient's own words that a press on the safety check is checked against (a "no" is never saved as a "yes"):
   * `from` is where, in the app's written record of this turn, the words after Kynex's last press begin; `typed` is
   * an answer typed in place of speech.
   */
  const answer = useRef({ from: 0, typed: "" });
  /** The Home question card Kynex has already asked aloud in this conversation (asked once, never again). */
  const askedLater = useRef("");
  /**
   * The safety net on the sign-up questions (lib/assistant/signup.ts): what the voice did in the turn now running,
   * so that words it did not hand over can be handed over by the app itself, once.
   * `tools`: what it called. `near`: how much of the heard text arrived while Kynex was speaking or just after
   * (its own voice coming back from the speaker). `before`: what Kynex said in the turn before.
   * `handed`: the words the app last handed over itself, so the voice cannot save them a second time.
   */
  const net = useRef({ tools: [] as string[], near: 0, total: 0, before: "", handed: "", handedAt: 0 });
  /** Kynex's own sound: playing now, and when it last stopped. */
  const kynexSound = useRef({ on: false, endedAt: 0 });
  /**
   * A reply Kynex began on a sign-up question before handing the patient's words over. It is held back, unheard,
   * until the turn ends: if the app then hands the words over itself, the reply is dropped (it stood in place of
   * saving the answer: the general medical talk of the 27 Dec phone test); otherwise it is played.
   */
  const held = useRef<string[]>([]);
  /** The words of that held reply: not shown on the screen either, unless it is played after all. */
  const heldWords = useRef("");
  /** Where the safety net stands in the turn now running (see `start`). */
  const gate = useRef<"none" | "wait" | "drop" | "play">("none");
  const openedAt = useRef(0);
  /** The "Hey Kynex" listener and its quiet microphone (only while the assistant is off). */
  const wake = useRef<{ listener: WakeListener; mic: WakeMic } | null>(null);
  const [wakeEnabled, setWakeEnabled] = useState(wakeOn);
  /** The approved microphone pop-up is up (shown whenever the phone has not been asked: lib/assistant/mic-ask.ts). */
  const [askMic, setAskMic] = useState(false);
  const syncWake = useRef<() => void>(() => {});
  const name = me.displayName.split(/\s+/)[0] ?? me.displayName;

  const stop = useCallback(() => {
    clearTimeout(timers.current.wait);
    clearInterval(timers.current.tick);
    clearTimeout(timers.current.quiet);
    clearTimeout(timers.current.silent);
    line.current?.close();
    line.current = null;
    audio.current?.stop();
    audio.current = null;
    pending.current = null;
    safetyPressed.current = "no";
    answer.current = { from: 0, typed: "" };
    net.current = { tools: [], near: 0, total: 0, before: "", handed: "", handedAt: 0 };
    held.current = [];
    heldWords.current = "";
    gate.current = "none";
    askedLater.current = "";
    if (openedAt.current) {
      try {
        localStorage.setItem(usedKey(), String(usedMs() + (Date.now() - openedAt.current)));
      } catch {
        /* private mode */
      }
      openedAt.current = 0;
    }
    setState("off");
    setHeard("");
    setSaid("");
    setReading(false);
    setShowSay(false);
    setCard(null);
  }, []);

  /** Shows the yes / no card and remembers what a "yes" does. */
  const askYes = useCallback((question: string, detail: string, run: () => Promise<string>) => {
    pending.current = run;
    setCard({ question, detail });
  }, []);

  const runCard = useCallback(async (yes: boolean): Promise<string> => {
    const run = pending.current;
    pending.current = null;
    if (!yes || !run) {
      setCard(null);
      return "Nothing was changed.";
    }
    try {
      const done = await run();
      setCard({ question: done, detail: "", done: true });
      setTimeout(() => setCard((c) => (c?.done ? null : c)), 2600);
      return done;
    } catch (e) {
      setCard(null);
      return `It did not work: ${(e as Error).message}`;
    }
  }, []);

  /** What the patient has said since Kynex's last press on the safety check (never Kynex's own voice coming back). */
  const patientWords = useCallback((): string[] => {
    const heard = turn.current.fresh ? "" : turn.current.heard.slice(answer.current.from).trim();
    return [heard && !isEcho(heard, lastSaid.current) ? heard : "", answer.current.typed].filter(Boolean);
  }, []);

  const onTool = useCallback(
    async (tool: string, args: Record<string, unknown>): Promise<Record<string, unknown>> => {
      const en = lang === "en";
      switch (tool) {
        case "look": {
          // On the sign-up conversation Kynex is also told where the conversation stands (what is being asked,
          // what is already known), so it knows to hand the patient's words over and not press answers itself.
          const signup = signupSeen();
          // A question from Kynex on a Home card (asked after sign-up, one at a time): only on Home, never in an exercise.
          const later = signup ? null : laterNow(location.pathname, inExercise());
          return { ...look(), exercise_running: inExercise(), ...(signup ? { signup } : {}), ...(later ? { later_question: { ...later, already_asked: askedLater.current === later.question } } : {}) };
        }
        case "signup_said":
          // Sign-up conversation (23 Dec 2026): the words are understood in one place, the Kynex server. If that
          // fails or is slow, Kynex is told to say so plainly; the patient carries on by touch, nothing lost.
          // Words the app has just handed over itself are not saved a second time.
          if (Date.now() - net.current.handedAt < 30_000 && sameWords(String(args.text ?? ""), net.current.handed)) return { ...NET_ALREADY };
          return { ...(await signupSaid(signupVoice.current, args.text, lastSaid.current)) };
        case "read_page": {
          setReading(true);
          return { text: look().text };
        }
        case "open_page": {
          // Their visits: the centre's calendar, or, for someone at home with the app, never a clinic visit.
          const visits = args.page === "visits" ? await openVisits(lang) : null;
          if (visits && !visits.to) return { done: false, note: visits.note };
          const to = visits?.to ?? PAGES[String(args.page)];
          if (!to) return { done: false, error: "No such page." };
          if (inExercise()) return { done: false, error: "An exercise is running. Ask the patient whether to stop it first." };
          navigate(to);
          await wait(900);
          return { done: true, ...(visits?.note ? { note: visits.note } : {}), ...look() };
        }
        case "tap": {
          // The sign-up safety check: one press for one answer, only on a button with exactly those words.
          const signup = signupNow();
          const safety = signup?.safety === true;
          if (safety) {
            const refusal = safetyTapRefusal(String(args.label ?? ""), safetyPressed.current !== "no");
            if (refusal) return { done: false, error: refusal };
            // A "no" is never saved as a "yes" (project head, 23 Dec 2026): Yes or No is pressed only if the
            // patient's own words read as that plain answer, in the app's written record of their speech and in
            // the words the voice service quotes. Anything else presses nothing and the line is read again.
            const want = answerOf(String(args.label ?? "")) ?? leadOf(String(args.label ?? ""));
            if (want) {
              // The written record can be a moment behind the voice. It alone decides: what the voice service
              // says it heard can stop a press, never allow one (28 Dec 2026).
              for (let i = 0; i < 15 && !patientWords().length; i++) await wait(100);
              const why = mayPress(want, patientWords(), String(args.said ?? ""), String(args.label ?? ""));
              if (why) return { done: false, error: why };
            }
          }
          // On the safety check a tick box is never pressed by voice: a tick says yes to that line.
          const r = tap(String(args.label ?? ""), safety, safety ? SAFETY_TICKS_BY_HAND : "");
          if ("needs_yes" in r) {
            // A change to what a family member can see or do is read back with the person's name (D-117).
            const kin = r.kin;
            askYes(kin ? kinQuestion(kin, en) : en ? `Shall I press "${r.label}"?` : `क्या मैं "${r.label}" दबा दूँ?`, "", async () => {
              r.run();
              if (kin) {
                await wait(600);
                // Giving access needs the person's mobile number first, and phone numbers are typed by touch only.
                if (kinNumberSheetOpen())
                  return en ? "Their mobile number is needed first. Please type it yourself, then ask me again." : "पहले उनका मोबाइल नंबर चाहिए। आप खुद टाइप कीजिए, फिर मुझे बता दीजिए।";
              }
              return en ? "Done" : "हो गया";
            });
            return { needs_yes: true, question: kin ? kinQuestion(kin, true) : `Shall I press ${r.label}?` };
          }
          if (!r.done) return r;
          if (safety) {
            safetyPressed.current = "pressed";
            // The words that answered this line are used up: they can never answer the next one.
            answer.current = { from: turn.current.fresh ? 0 : turn.current.heard.length, typed: "" };
            // The page shows the next line a moment later; Kynex is given it, exactly as written.
            await wait(500);
            if (!answerOf(r.pressed) && leadOf(r.pressed)) return { done: true, pressed: r.pressed, note: POP_UP_PRESSED };
            // A page that names the line it is asking sends each new line itself: Kynex waits for that message, so
            // no line is read twice. Otherwise the next line is read off the screen and given here.
            const after = signupNow();
            const still = after?.safety === true;
            if (still && after.question) return { done: true, pressed: r.pressed, note: safetyPressedNote(null, true) };
            const next = still ? askedLine() : null;
            return { done: true, pressed: r.pressed, note: safetyPressedNote(next, still && look().buttons.some((b) => answerOf(b) === "yes")) };
          }
          // The first sign-up screen: the way is chosen, and the page itself says what comes next.
          if (signup && kindOf(signup) === "choice") return { done: true, pressed: r.pressed, note: CHOICE_PRESSED };
          await wait(800);
          return { ...r, now: look() };
        }
        case "set_slider":
          return setSlider(Number(args.value), args.label ? String(args.label) : undefined);
        case "fill":
          return fill(String(args.field ?? ""), String(args.text ?? ""));
        case "scroll":
          scrollPage(args.direction === "up" ? "up" : "down");
          return { done: true };
        case "exercise":
          return exerciseAction(args.action as ExerciseAction) ? { done: true } : { done: false, error: "No exercise is running that can do that." };
        case "note_for_physio": {
          // On a page that is asking a question, the words are the answer to it, not a note.
          if (signupNow()) return { done: false, error: "The sign-up conversation is on the screen. Pass the patient's words on with signup_said instead." };
          if (location.pathname.startsWith("/questionnaire") || (location.pathname === "/session" && look().sliders.length)) {
            return { done: false, error: "A question is on the screen. Answer it with tap or set_slider instead.", ...look() };
          }
          const pain = typeof args.pain === "number" ? Math.max(0, Math.min(10, Math.round(args.pain))) : null;
          const text = String(args.text ?? "").trim().slice(0, 600);
          if (!text) return { done: false, error: "There is nothing to note yet." };
          // Anything sent by voice needs a yes: a misheard word must not reach the physio as the patient's own.
          askYes(en ? "Shall I tell your physio this?" : "क्या मैं यह आपके फ़िज़ियो को बता दूँ?", `“${text}”${pain === null ? "" : en ? ` Pain ${pain} of 10.` : ` दर्द ${pain} / 10।`}`, async () => {
            await must(reportSymptom({ pain, text: `Told Kynex: ${text}`, sessionId: null }));
            return en ? "Your physio will see this" : "आपके फ़िज़ियो यह देखेंगे";
          });
          return { needs_yes: true, question: "Shall I tell your physio this?" };
        }
        case "report_extreme_pain":
          // Nobody in pain is asked for a second first rep (28 Dec 2026): the camera screen, if up, stops the counter asking.
          exercisePain();
          askYes(
            en ? "Shall I send this alert to your physio now?" : "क्या मैं यह अलर्ट अभी आपके फ़िज़ियो को भेज दूँ?",
            en ? `"${name} is reporting extreme pain." Your physio and the care team see it at once.` : `"${name} बहुत तेज़ दर्द बता रहे हैं।"`,
            async () => {
              await must(reportSymptom({ pain: 10, text: "Extreme pain reported by voice (Kynex).", sessionId: null }));
              return en ? "Sent to your physio" : "आपके फ़िज़ियो को भेज दिया";
            },
          );
          return { needs_yes: true, question: "Shall I send this alert to your physio now?" };
        case "answer_card":
          return { result: await runCard(args.yes === true) };
        case "show_what_i_can_say":
          setShowSay(true);
          return { done: true };
        case "stop_listening":
          setTimeout(stop, 1800);
          return { done: true };
        default:
          return { error: "Unknown tool." };
      }
    },
    [askYes, lang, name, navigate, patientWords, runCard, stop],
  );
  const toolRef = useRef(onTool);
  toolRef.current = onTool;

  const start = useCallback(
    async (first?: string, how: "tap" | "voice" = "tap") => {
      if (!available) return;
      if (line.current) {
        if (first) line.current.say(first);
        return;
      }
      setError("");
      if (isOffline()) return setState("offline");
      // The quiet "Hey Kynex" microphone gives way first, so the two never share the phone's microphone.
      wake.current?.mic.stop();
      if (usedMs() > DAILY_MINUTES * 60_000) {
        // Says when voice is back, not only that it has stopped.
        const back = voiceBackLine(lang);
        setError(lang === "en" ? `Voice has reached today's testing limit. ${back} Everything still works by touch.` : `आज की आवाज़ की लिमिट पूरी हो गई। ${back} सब कुछ टच से चलता है।`);
        return setState("error");
      }
      setState("connecting");
      const a = new TalkAudio();
      audio.current = a;
      try {
        await a.start();
        // On the local development build only, a typed test can run without a microphone.
        const typedTest = import.meta.env.DEV && !!(window as unknown as { __kynexNoMic?: boolean }).__kynexNoMic;
        const mic = typedTest ? ({ ok: true } as const) : await a.startMic();
        if (!mic.ok) {
          a.stop();
          audio.current = null;
          return setState("nomic");
        }
        micUsed = true;
        micRefused = false;
        // The person has now said yes to the microphone for Kynex on this phone: "Hey Kynex" may open it from now on.
        if (!typedTest) {
          savePermission("microphone", "on");
          saveMicYes(me.id, true);
        }
        a.onSpeaking = (speaking) => {
          kynexSound.current = { on: speaking, endedAt: speaking ? kynexSound.current.endedAt : Date.now() };
          setState((s) => (s === "off" ? s : speaking ? "speaking" : "listening"));
        };
        // Anything at all from the service shows the line is alive.
        const alive = () => clearTimeout(timers.current.silent);
        // THE SAFETY NET on a sign-up question (lib/assistant/signup.ts). The voice is meant to hand the patient's
        // words over BEFORE it says anything. If it starts to speak first, it is answering by itself: its reply is
        // held back, unheard and off the screen, while the app hands the words over itself.
        //   "none": nothing unusual yet.   "wait": the app is handing the words over; the reply is held.
        //   "drop": handed over; the rest of that reply is never played.   "play": not an answer; the reply plays.
        const answering = () => !turn.current.fresh && !!turn.current.heard.trim() && netApplies(signupNow(), { heard: turn.current.heard, kynexSaid: "", duringKynex: 0, tools: net.current.tools });
        const shown = (text: string) => {
          turn.current.said += text;
          lastSaid.current = turn.current.said;
          setSaid(turn.current.said.trim());
        };
        /** The held reply is let through after all: heard and shown. */
        const release = () => {
          const pieces = held.current.splice(0);
          for (const b of pieces) a.play(b);
          if (heldWords.current) shown(heldWords.current);
          heldWords.current = "";
          if (pieces.length && turn.current.fresh) a.endTurn();
        };
        /** The app hands the heard words over itself, once, and Kynex is given what comes next. */
        const handOver = (heard: string, kynexSaid: string, share: number, tools: string[]) => {
          const mine = line.current;
          // Not an answer to hand over, or words the app has already handed over: the reply simply plays.
          const again = Date.now() - net.current.handedAt < 30_000 && sameWords(heard, net.current.handed);
          if (again || !netApplies(signupNow(), { heard, kynexSaid, duringKynex: share, tools })) {
            gate.current = turn.current.fresh ? "none" : "play";
            return release();
          }
          const words = heard.trim();
          net.current.handed = words;
          net.current.handedAt = Date.now();
          gate.current = "wait";
          void signupSaid(signupVoice.current, words, kynexSaid).then((r) => {
            if (!mine || line.current !== mine) return;
            // The voice handed them over itself in the meantime.
            if (gate.current !== "wait") return;
            if (!r.ok) {
              // Not an answer the page could take in: what Kynex said is played after all.
              gate.current = turn.current.fresh ? "none" : "play";
              return release();
            }
            // Taken in: what Kynex said in place of the answer is never played, and it is given what comes next.
            held.current = [];
            heldWords.current = "";
            // The rest of that reply is dropped until the voice service has stopped it (it says so, or the turn
            // ends); never for longer than a moment, so the next question is always heard.
            gate.current = turn.current.fresh ? "none" : "drop";
            if (gate.current === "drop") setTimeout(() => gate.current === "drop" && (gate.current = "none"), 1200);
            turn.current = { heard: "", said: "", fresh: true };
            a.hush();
            mine.say(netTold(r));
          });
        };
        /** The first sound or word of a reply that came before any hand-over: start the net, a moment later. */
        const caught = () => {
          if (gate.current !== "none") return;
          gate.current = "wait";
          // What was heard is kept as it stands now: the turn can end, and be cleared, before the moment is up
          // (28 Dec 2026: a reply that ended within that moment lost the patient's words).
          const then = { heard: turn.current.heard, said: `${net.current.before} ${turn.current.said}`, share: net.current.total ? net.current.near / net.current.total : 0, tools: net.current.tools };
          setTimeout(() => {
            if (gate.current !== "wait") return;
            // A moment for the last of the patient's words to arrive; if the turn is still running, they are in it.
            const heard = !turn.current.fresh && turn.current.heard.length >= then.heard.length ? turn.current.heard : then.heard;
            handOver(heard, then.said, then.share, then.tools);
          }, 300);
        };
        const opening = AssistantLine.open(lang, name, {
          onAudio: (b) => {
            alive();
            // Kynex never talks over a recorded exercise line.
            if (isSpeaking() || videoTalking()) return;
            if (gate.current === "drop") return;
            if (gate.current === "wait" || (gate.current === "none" && answering())) {
              held.current.push(b);
              return caught();
            }
            a.play(b);
          },
          onInterrupted: () => {
            a.hush();
            if (gate.current === "drop") gate.current = "none";
          },
          onHeard: (text) => {
            alive();
            // Fork (echo guard): Kynex's own voice heard back is dropped before it can reset the turn.
            const accumulated = turn.current.fresh ? text : turn.current.heard + text;
            if (isEcho(accumulated, lastSaid.current)) return;
            if (turn.current.fresh) {
              turn.current = { heard: "", said: "", fresh: false };
              answer.current.from = 0;
            }
            turn.current.heard += text;
            net.current.total += text.length;
            if (kynexSound.current.on || Date.now() - kynexSound.current.endedAt < 1200) net.current.near += text.length;
            if (isEcho(turn.current.heard, lastSaid.current)) return;
            // The patient has answered the line Kynex read out: their clear yes or no may now be pressed.
            if (safetyPressed.current === "asked") safetyPressed.current = "no";
            clearTimeout(timers.current.quiet);
            setHeard(turn.current.heard.trim());
            setSaid("");
            setState("listening");
            clearTimeout(timers.current.wait);
            timers.current.wait = setTimeout(() => setState((s) => (s === "listening" ? "waiting" : s)), 900);
          },
          onSaid: (text) => {
            alive();
            clearTimeout(timers.current.wait);
            if (safetyPressed.current === "pressed") safetyPressed.current = "asked";
            if (gate.current === "drop") return;
            if (gate.current === "wait" || (gate.current === "none" && answering())) {
              heldWords.current += text;
              return caught();
            }
            shown(text);
          },
          onTurnDone: () => {
            a.endTurn();
            const { heard: h, said: k } = turn.current;
            if (h.trim() || k.trim()) setLog((l) => [...l, ...(h.trim() ? [{ who: "you" as const, text: h.trim() }] : []), ...(k.trim() ? [{ who: "kynex" as const, text: k.trim() }] : [])].slice(-30));
            turn.current = { heard: "", said: "", fresh: true };
            answer.current = { from: 0, typed: "" };
            // The safety net, when the voice ended its turn having said nothing and handed nothing over.
            const done = net.current;
            net.current = { tools: [], near: 0, total: 0, before: k, handed: done.handed, handedAt: done.handedAt };
            if (gate.current === "none") handOver(h, `${done.before} ${k}`, done.total ? done.near / done.total : 0, done.tools);
            // A reply being held while the words are handed over stays held; anything else starts afresh.
            if (gate.current !== "wait") gate.current = "none";
            setReading(false);
            setState((s) => (s === "waiting" ? "listening" : s));
          },
          onTool: async (n, args) => {
            alive();
            net.current.tools.push(n);
            // The voice is handing the words over itself (or pressing a button the patient named): anything it
            // said first is let through.
            if ((n === "signup_said" || n === "tap") && gate.current !== "drop") {
              gate.current = "play";
              release();
            }
            const result = await toolRef.current(n, args);
            // On the local development build only: what Kynex asked the app to do, kept for tests.
            if (import.meta.env.DEV) devCalls.push({ tool: n, args, result });
            return result;
          },
          onClosed: (expected, why) => {
            if (expected) return;
            const offline = isOffline();
            stop();
            if (!offline) setError(voiceDown(why, lang === "en"));
            setState(offline ? "offline" : "error");
          },
        });
        // A connection that never completes must not leave the bubble on "One moment…" for ever.
        const opened = await Promise.race([opening, wait(CONNECT_MS).then(() => null)]);
        if (!opened) {
          void opening.then(
            (late) => late.close(),
            () => {},
          );
          throw new Error(voiceDown("no-answer", lang === "en"));
        }
        if (audio.current !== a) {
          opened.close();
          return;
        }
        line.current = opened;
        openedAt.current = Date.now();
        a.onMicAudio = (b) => line.current?.sendMic(b);
        // While a recorded exercise line plays, the microphone is held back so Kynex does not answer itself.
        let popUpTold = "";
        timers.current.tick = setInterval(() => {
          const busy = isSpeaking() || videoTalking();
          if (busy) audio.current?.hush();
          if (audio.current) audio.current.muted = busy;
          // A check that comes up over the sign-up safety screen: Kynex is told once, so it can read it out.
          const up = signupNow()?.safety ? popUp() : null;
          if (up && up.text !== popUpTold) line.current?.say(safetyPopUp(up.text, up.buttons));
          popUpTold = up?.text ?? "";
        }, 150);
        setState("listening");
        const seen = look();
        const signup = signupSeen();
        // A question from Kynex on a Home card is asked aloud once, when the patient opens the line there.
        const later = first || signup ? null : laterNow(seen.page, inExercise());
        if (later) askedLater.current = later.question;
        const here = `The patient is on the page ${seen.page}. It says: ${seen.text.slice(0, 600)} Buttons: ${seen.buttons.join(" | ")}`;
        opened.say(
          first ??
            (signup
              ? signupOpening(signup)
              : seen.page === "/questionnaire"
                ? `[screen] ${here}. Ask the question on the screen aloud in a short, natural way and wait. What the patient says next is their answer to it.`
                : `[screen] ${here}. The patient has just ${how === "voice" ? 'called you by saying "Hey Kynex"' : "tapped your button"}. Say only a few words to show you are listening.${later ? laterOpening(later) : ""}`),
        );
        // Connected, but if nothing comes back the patient is told so plainly (it used to sit on "Listening").
        timers.current.silent = setTimeout(() => {
          if (line.current !== opened) return;
          stop();
          setError(voiceDown("no-answer", lang === "en"));
          setState("error");
        }, NO_REPLY_MS);
      } catch (e) {
        a.stop();
        audio.current = null;
        setError(e instanceof LineClosed ? voiceDown(e.why, lang === "en") : (e as Error).message);
        setState(isOffline() ? "offline" : "error");
      }
    },
    [available, lang, me.id, name, stop],
  );

  const greet = useCallback(
    async (words: string): Promise<boolean> => {
      if (!available || line.current || audio.current || !soundAllowed() || isOffline() || !(micUsed || (await micPermission()) === "granted")) return false;
      await start(`[screen] The app has just opened. Say warmly, in one short sentence: "${words}" Then wait for the answer.`);
      if (!line.current) return false;
      timers.current.quiet = setTimeout(stop, NO_ANSWER_MS);
      return true;
    },
    [available, start, stop],
  );

  // "Hey Kynex": fork policy (approved opt-in privacy policy) keeps it off until this phone saves consent in Account
  // (prefs.ts wakeOn; upstream turns it on for everyone), and never on the
  // voice trial page (it has its own microphone). It starts the same conversation the voice button does.
  useEffect(() => {
    const changed = () => setWakeEnabled(wakeOn());
    window.addEventListener(WAKE_EVENT, changed);
    return () => window.removeEventListener(WAKE_EVENT, changed);
  }, []);
  const startRef = useRef(start);
  startRef.current = start;
  const wakeAllowed = available && wakeEnabled && path !== "/talk";
  /** An address or a payment is on the screen: the quiet microphone is shut there too. */
  const byHand = touchOnlyPage(path);
  const assistantBusy = state === "connecting" || state === "listening" || state === "waiting" || state === "speaking";
  useEffect(() => {
    if (!wakeAllowed) return;
    const listener = new WakeListener();
    listener.onWake = () => {
      // A phone lets a page speak only after one touch; without it the voice could not answer anyway.
      if (line.current || audio.current || !soundAllowed()) return;
      void startRef.current(undefined, "voice");
    };
    listener.start();
    const mic = new WakeMic(listener);
    wake.current = { listener, mic };
    return () => {
      mic.stop();
      listener.stop();
      if (wake.current?.listener === listener) wake.current = null;
    };
  }, [wakeAllowed]);
  // The quiet microphone (22 Dec 2026, project head: "Hey Kynex" was not being triggered; it must be on for
  // everyone using the test app). It used to open only if the phone said the microphone was already allowed, and
  // an iPhone forgets that every time the app is opened, so there it never listened. Now:
  //  - the phone already allows it: it opens quietly;
  //  - the phone has to ask (an iPhone, each time the app is opened): the phone's own question comes on the first
  //    touch, but only for someone who has already said yes to the microphone for Kynex on this phone (the
  //    microphone pop-up, or the Kynex button). Nobody who has not said yes is asked by this;
  //  - the phone or the person says no: they are told once, plainly, with how to turn it on, and not asked again.
  // It comes back by itself after a call ends, a video, a page change and coming back to the app.
  useEffect(() => {
    const w = wake.current;
    if (!wakeAllowed || !w) return;
    if (byHand) return w.mic.stop();
    let alive = true;
    let restartedAt = 0;
    const refused = () => {
      micRefused = true;
      // A no to the phone's own question is a button pressed: not asked again today, and tomorrow the pop-up
      // explains first.
      putMicOff(me.id);
      saveMicYes(me.id, false);
      savePermission("microphone", "off");
      setState((s) => (s === "off" ? "nomic" : s));
    };
    const sync = () => {
      if (assistantBusy || document.visibilityState !== "visible") return w.mic.stop();
      if (w.mic.stalled) {
        // The phone has quietly cut the microphone (a call, another app). Start it afresh, but not in a tight loop.
        if (performance.now() - restartedAt < 20_000) return;
        restartedAt = performance.now();
        w.mic.stop();
      }
      if (w.mic.running || micRefused) return;
      void micPermission().then((phone) => {
        if (!alive || w.mic.running || micRefused || document.visibilityState !== "visible") return;
        // The phone's real state decides (lib/assistant/mic-ask.ts). Here only the two cases that open the quiet
        // microphone: the phone already allows it, or this person has said yes to Kynex and the phone must ask its
        // own question (which it may only do after one touch). The pop-up and the "I cannot hear you" message are
        // the next effect's.
        const step = micStep(phone, { saidYes: micUsed || micSaidYes(me.id), putOffToday: micPutOffToday(me.id) });
        if (!(step === "listen" || (step === "phone" && (micUsed || soundAllowed())))) return;
        void w.mic.start().then((result) => {
          if (result === "on") micUsed = true;
          else if (result === "refused" && alive) refused();
        });
      });
    };
    w.mic.onLost = sync;
    syncWake.current = sync;
    sync();
    let ticks = 0;
    const tick = setInterval(() => {
      // While a recorded exercise line plays, it stays deaf so it can't wake from the speaker.
      if (isSpeaking() || videoTalking()) w.listener.pause();
      else w.listener.resume();
      // Every few seconds: if it should be listening and is not, start it again.
      if (++ticks % 15 === 0) sync();
    }, 200);
    const back = ["pageshow", "focus", "online"];
    document.addEventListener("visibilitychange", sync);
    for (const e of back) window.addEventListener(e, sync);
    // The first touch after the app opens is the moment it may start (a phone lets a page use sound only then).
    const touched = () => {
      allowSound();
      sync();
    };
    const touches = ["pointerup", "touchend", "keydown"];
    for (const e of touches) window.addEventListener(e, touched);
    return () => {
      alive = false;
      clearInterval(tick);
      document.removeEventListener("visibilitychange", sync);
      for (const e of back) window.removeEventListener(e, sync);
      for (const e of touches) window.removeEventListener(e, touched);
      w.mic.onLost = () => {};
      syncWake.current = () => {};
      w.mic.stop();
    };
  }, [wakeAllowed, assistantBusy, byHand, me.id]);

  // The approved microphone pop-up, by itself, whenever the phone has not been asked (lib/assistant/mic-ask.ts), and
  // the approved "I cannot hear you" message when the phone has the microphone blocked. Nothing is saved until a
  // button is pressed, so a reload or a closed app changes nothing. It waits for a page where it may come up, with
  // nothing else open: never over a safety question, an exercise, a video, another pop-up or a conversation with
  // Kynex. Someone who has switched "Hey Kynex" off in Account is not asked at all.
  useEffect(() => {
    if (!wakeAllowed || askMic || state !== "off") return;
    let gone = false;
    // Looks again every moment or so, so it comes as soon as whatever else is open (the "build your plan" sheet,
    // a yes / no card, a safety question) is out of the way.
    const id = setInterval(() => {
      void micPermission().then((phone) => {
        if (gone || micRefused || wake.current?.mic.running || inExercise() || soundPlaying() || line.current || audio.current || document.visibilityState !== "visible") return;
        if (!mayAskHere(location.pathname, signupNow())) return;
        if (document.querySelector('[role="dialog"], [role="alertdialog"], [aria-modal="true"]')) return;
        // An answer given in the other permission pop-ups (after the first questions, or Account > App
        // permissions) is a button pressed too: "Not now" there holds for today, yes there is a yes to Kynex.
        const saved = stateOf("microphone");
        if (saved !== micSaved) {
          micSaved = saved;
          if (saved === "off") putMicOff(me.id);
          else if (saved === "on") saveMicYes(me.id, true);
        }
        const step = micStep(phone, { saidYes: micUsed || micSaidYes(me.id), putOffToday: micPutOffToday(me.id) });
        if (step === "blocked") {
          // The phone itself has the microphone blocked and will not ask, so the pop-up would lead nowhere. The
          // approved "I cannot hear you" message with "How to turn it on" comes instead, once a day.
          micRefused = true;
          putMicOff(me.id);
          savePermission("microphone", "off");
          setState((s) => (s === "off" ? "nomic" : s));
        } else if (step === "popup") setAskMic(true);
      });
    }, 1200);
    return () => {
      gone = true;
      clearInterval(id);
    };
  }, [wakeAllowed, askMic, state, me.id]);

  // Switching "Hey Kynex" on in Account is asking for it: today's "Not now" no longer holds, so the question (or
  // the "I cannot hear you" message) comes straight away if the phone has not allowed the microphone.
  useEffect(() => {
    const switched = () => {
      if (!wakeOn()) return;
      forgetMicAnswers(me.id);
      micRefused = false;
      setState((s) => (s === "nomic" ? "off" : s));
    };
    window.addEventListener(WAKE_EVENT, switched);
    return () => window.removeEventListener(WAKE_EVENT, switched);
  }, [me.id]);

  // Phones let a page speak only after it has been touched once. The first touch anywhere is enough.
  useEffect(() => {
    if (!available) return;
    const touched = () => {
      allowSound();
      if (soundAllowed()) for (const e of ["pointerup", "touchend", "keydown"]) window.removeEventListener(e, touched);
    };
    for (const e of ["pointerup", "touchend", "keydown"]) window.addEventListener(e, touched);
    return () => {
      for (const e of ["pointerup", "touchend", "keydown"]) window.removeEventListener(e, touched);
    };
  }, [available]);

  // The microphone closes when the app is put away, on the voice trial page (it has its own), and on leaving.
  useEffect(() => {
    const hidden = () => document.visibilityState === "hidden" && line.current && stop();
    const offline = () => {
      if (!line.current) return;
      stop();
      setState("offline");
    };
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("offline", offline);
    return () => {
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("offline", offline);
    };
  }, [stop]);
  useEffect(() => {
    if (path === "/talk" || touchOnlyPage(path)) stop();
    setShowSay(false);
  }, [path, stop]);
  useEffect(() => () => stop(), [stop]);

  const api = useMemo<AssistantApi>(
    () => ({
      available,
      state,
      heard,
      said,
      error,
      log,
      card,
      showSay,
      reading,
      micPopup: askMic,
      start,
      greet,
      hush: () => audio.current?.hush(),
      levels: () => audio.current?.levels() ?? { mic: 0, voice: 0 },
      stop,
      ask: (text) => {
        setShowSay(false);
        if (!text.startsWith("[screen]")) {
          safetyPressed.current = "no";
          answer.current.typed = text;
        }
        if (line.current) line.current.say(text);
        else void start(text);
      },
      tell: (text) => {
        line.current?.say(text);
      },
      answerCard: (yes) => {
        void runCard(yes).then((result) => line.current?.say(`[screen] The patient pressed ${yes ? "Yes" : "No"} on the screen. ${result}`));
      },
      closeCard: () => {
        pending.current = null;
        setCard(null);
      },
      setShowSay,
      stopReading: () => {
        setReading(false);
        audio.current?.hush();
        stopSpeaking();
        line.current?.say("[screen] The patient pressed Stop reading. Say nothing more about the page.");
      },
    }),
    [available, state, heard, said, error, log, card, showSay, reading, askMic, start, greet, stop, runCard],
  );

  // On the local development build only: type a request in place of speaking, to test without a microphone.
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    (window as unknown as { __kynexAI?: unknown }).__kynexAI = { calls: devCalls, tool: (n: string, a: Record<string, unknown>) => toolRef.current(n, a), say: (t: string) => (t.startsWith("[screen]") || ((safetyPressed.current = "no"), (answer.current.typed = t), (turn.current = { heard: t, said: "", fresh: false })), line.current?.say(t)) };
  }, []);

  return (
    <Ctx.Provider value={api}>
      {children}
      {askMic && (
        <PermissionFlow
          only="microphone"
          onDone={() => {
            setAskMic(false);
            // A button was pressed. Yes: remembered for this account, and listening starts now. "Not now", or a no
            // to the phone's own question: not asked again today.
            if (stateOf("microphone") === "on") saveMicYes(me.id, true);
            else putMicOff(me.id);
            syncWake.current();
          }}
        />
      )}
    </Ctx.Provider>
  );
}
