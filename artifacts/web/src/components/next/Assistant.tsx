import { reportSymptom, type Me } from "@kynex/api-client-react";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useLocation } from "wouter";
import { AssistantLine } from "../../lib/assistant/line.ts";
import { exerciseAction, fill, inExercise, look, scrollPage, setSlider, tap, type ExerciseAction } from "../../lib/assistant/screen.ts";
import { must } from "../../lib/api.ts";
import { useLang } from "../../lib/lang.ts";
import { TalkAudio } from "../../lib/talk/audio.ts";
import { isEcho } from "../../lib/talk/echo.ts";
import { videoTalking } from "../../lib/media.ts";
import { isSpeaking, stopSpeaking } from "../../lib/voice.ts";

/**
 * Kynex AI's voice, kept above every page so the microphone stays on while the patient moves around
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
  /** Turns the microphone on (must be called from a tap), optionally with a first request. */
  start(first?: string): Promise<void>;
  stop(): void;
  ask(text: string): void;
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
  start: async () => {},
  stop: () => {},
  ask: () => {},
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
  chat: "/care/chat",
  visits: "/visits",
  family: "/kin",
  account: "/account",
  exercises: "/learn",
  reports: "/reports",
  settings: "/settings",
  permissions: "/permissions",
  privacy: "/privacy",
  questions: "/questionnaire",
};

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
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
  const lastSaid = useRef("");
  const timers = useRef<{ wait?: ReturnType<typeof setTimeout>; tick?: ReturnType<typeof setInterval> }>({});
  const openedAt = useRef(0);
  const name = me.displayName.split(/\s+/)[0] ?? me.displayName;

  const stop = useCallback(() => {
    clearTimeout(timers.current.wait);
    clearInterval(timers.current.tick);
    line.current?.close();
    line.current = null;
    audio.current?.stop();
    audio.current = null;
    pending.current = null;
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

  const onTool = useCallback(
    async (tool: string, args: Record<string, unknown>): Promise<Record<string, unknown>> => {
      const en = lang === "en";
      switch (tool) {
        case "look":
          return { ...look(), exercise_running: inExercise() };
        case "read_page": {
          setReading(true);
          return { text: look().text };
        }
        case "open_page": {
          const to = PAGES[String(args.page)];
          if (!to) return { done: false, error: "No such page." };
          if (inExercise()) return { done: false, error: "An exercise is running. Ask the patient whether to stop it first." };
          navigate(to);
          await wait(900);
          return { done: true, ...look() };
        }
        case "tap": {
          const r = tap(String(args.label ?? ""));
          if ("needs_yes" in r) {
            askYes(en ? `Shall I press "${r.label}"?` : `क्या मैं "${r.label}" दबा दूँ?`, "", async () => {
              r.run();
              return en ? "Done" : "हो गया";
            });
            return { needs_yes: true, question: `Shall I press ${r.label}?` };
          }
          if (!r.done) return r;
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
          if (location.pathname === "/questionnaire" || (location.pathname === "/session" && look().sliders.length)) {
            return { done: false, error: "A question is on the screen. Answer it with tap or set_slider instead.", ...look() };
          }
          const pain = typeof args.pain === "number" ? Math.max(0, Math.min(10, Math.round(args.pain))) : null;
          try {
            await must(reportSymptom({ pain, text: `Told Kynex AI: ${String(args.text ?? "").slice(0, 600)}`, sessionId: null }));
            return { done: true };
          } catch (e) {
            return { done: false, error: (e as Error).message };
          }
        }
        case "report_extreme_pain":
          askYes(
            en ? "Shall I send this alert to your physio now?" : "क्या मैं यह अलर्ट अभी आपके फ़िज़ियो को भेज दूँ?",
            en ? `"${name} is reporting extreme pain." Your physio and the care team see it at once.` : `"${name} बहुत तेज़ दर्द बता रहे हैं।"`,
            async () => {
              await must(reportSymptom({ pain: 10, text: "Extreme pain reported by voice (Kynex AI).", sessionId: null }));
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
    [askYes, lang, name, navigate, runCard, stop],
  );
  const toolRef = useRef(onTool);
  toolRef.current = onTool;

  const start = useCallback(
    async (first?: string) => {
      if (!available) return;
      if (line.current) {
        if (first) line.current.say(first);
        return;
      }
      setError("");
      if (isOffline()) return setState("offline");
      if (usedMs() > DAILY_MINUTES * 60_000) {
        setError(lang === "en" ? "Voice has reached today's testing limit. Everything still works by touch." : "आज की आवाज़ की सीमा पूरी हो गई। सब कुछ टच से चलता है।");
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
        a.onSpeaking = (speaking) => setState((s) => (s === "off" ? s : speaking ? "speaking" : "listening"));
        const opened = await AssistantLine.open(lang, name, {
          onAudio: (b) => {
            // Kynex never talks over a recorded exercise line.
            if (!isSpeaking() && !videoTalking()) a.play(b);
          },
          onInterrupted: () => a.hush(),
          onHeard: (text) => {
            const accumulated = turn.current.fresh ? text : turn.current.heard + text;
            if (isEcho(accumulated, lastSaid.current)) return;
            if (turn.current.fresh) turn.current = { heard: "", said: "", fresh: false };
            turn.current.heard += text;
            setHeard(turn.current.heard.trim());
            setSaid("");
            setState("listening");
            clearTimeout(timers.current.wait);
            timers.current.wait = setTimeout(() => setState((s) => (s === "listening" ? "waiting" : s)), 900);
          },
          onSaid: (text) => {
            clearTimeout(timers.current.wait);
            turn.current.said += text;
            lastSaid.current = turn.current.said;
            setSaid(turn.current.said.trim());
          },
          onTurnDone: () => {
            a.endTurn();
            const { heard: h, said: k } = turn.current;
            if (h.trim() || k.trim()) setLog((l) => [...l, ...(h.trim() ? [{ who: "you" as const, text: h.trim() }] : []), ...(k.trim() ? [{ who: "kynex" as const, text: k.trim() }] : [])].slice(-30));
            turn.current = { heard: "", said: "", fresh: true };
            setReading(false);
            setState((s) => (s === "waiting" ? "listening" : s));
          },
          onTool: (n, args) => toolRef.current(n, args),
          onClosed: (expected) => {
            if (expected) return;
            const offline = isOffline();
            stop();
            if (!offline) setError(lang === "en" ? "The voice line closed. Tap to start it again." : "आवाज़ बंद हो गई। फिर शुरू करने के लिए टैप करें।");
            setState(offline ? "offline" : "error");
          },
        });
        if (audio.current !== a) {
          opened.close();
          return;
        }
        line.current = opened;
        openedAt.current = Date.now();
        a.onMicAudio = (b) => line.current?.sendMic(b);
        // While a recorded exercise line plays, the microphone is held back so Kynex does not answer itself.
        timers.current.tick = setInterval(() => {
          const busy = isSpeaking() || videoTalking();
          if (busy) audio.current?.hush();
          if (audio.current) audio.current.muted = busy;
        }, 150);
        setState("listening");
        const seen = look();
        const here = `The patient is on the page ${seen.page}. It says: ${seen.text.slice(0, 600)} Buttons: ${seen.buttons.join(" | ")}`;
        opened.say(
          first ??
            (seen.page === "/questionnaire"
              ? `[screen] ${here}. Ask the question on the screen aloud in a short, natural way and wait. What the patient says next is their answer to it.`
              : `[screen] ${here}. The patient has just tapped your button. Say only a few words to show you are listening.`),
        );
      } catch (e) {
        a.stop();
        audio.current = null;
        setError((e as Error).message);
        setState(isOffline() ? "offline" : "error");
      }
    },
    [available, lang, name, stop],
  );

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
    if (path === "/talk") stop();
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
      start,
      stop,
      ask: (text) => {
        setShowSay(false);
        if (line.current) line.current.say(text);
        else void start(text);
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
    [available, state, heard, said, error, log, card, showSay, reading, start, stop, runCard],
  );

  // On the local development build only: type a request in place of speaking, to test without a microphone.
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    (window as unknown as { __kynexAI?: unknown }).__kynexAI = { tool: (n: string, a: Record<string, unknown>) => toolRef.current(n, a), say: (t: string) => line.current?.say(t) };
  }, []);

  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}
