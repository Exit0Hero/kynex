import type { Me } from "@kynex/api-client-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "wouter";
import { Ico, type IconName } from "../components/icons.tsx";
import { PainScale } from "../components/ui.tsx";
import { VoiceMark } from "../components/VoiceMark.tsx";
import { useLang } from "../lib/lang.ts";
import { TalkAudio } from "../lib/talk/audio.ts";
import { describe, TalkLine } from "../lib/talk/live.ts";
import { casePicture } from "../lib/talk/case.ts";
import { answerText, applicable, byId, checkAnswer, isDue, nextUnanswered, QUESTIONS, type Answer, type Answers, type Lang, type TalkQuestion } from "../lib/talk/questions.ts";

/**
 * "Talk to Kynex" (voice trial, D-061 / D-065): a short conversation that covers QI Spine's
 * questions. The patient can speak, tap or type. Every question shows its answer options on
 * the screen, so someone who cannot speak where they are (a crowded place) can do the whole
 * thing by tapping. Every answer lands in the same place whichever way it was given.
 *
 * The question on the screen and the question Kynex asks must always be the same one. The
 * page owns that: it only moves on when an answer is really saved, and it refuses a save
 * that would move the screen without the patient having answered. Answers are flexible: words that fit no choice are kept as
 * "other", extra detail is kept in the patient's own words, and the summary ends with a
 * plain "case picture" for the physio (fixed rules, not a diagnosis).
 *
 * Internal testing only. Answers stay on this screen: nothing is written to a patient record.
 */
type Phase = "intro" | "starting" | "talking" | "done";

const FIRST = QUESTIONS[0]!.id;
const CARD = "min-h-14 rounded-2xl border-[1.5px] px-4 py-3 text-left text-[16px] font-semibold transition-colors";
const picked = (on: boolean) => (on ? "border-accent-500 bg-[#FFF6EC] text-accent-700" : "border-field bg-white text-ink");

export function TalkPage({ me }: { me: Me }) {
  const [lang, setLang] = useLang();
  const en = lang === "en";
  const [phase, setPhase] = useState<Phase>("intro");
  const [answers, setAnswers] = useState<Answers>({});
  const [notes, setNotes] = useState<string[]>([]);
  const [currentId, setCurrentId] = useState(FIRST);
  const [speaking, setSpeaking] = useState(false);
  const [voiceOn, setVoiceOn] = useState(false);
  const [micOn, setMicOn] = useState(false);
  const [muted, setMuted] = useState(false);
  const [heard, setHeard] = useState("");
  const [said, setSaid] = useState("");
  const [notice, setNotice] = useState<string>();
  const [typing, setTyping] = useState(false);
  const [quiet, setQuiet] = useState(false);

  const audio = useRef<TalkAudio | null>(null);
  const line = useRef<TalkLine | null>(null);
  // The live line's callbacks need the latest values straight away, not after the next redraw.
  const now = useRef({
    answers: {} as Answers,
    notes: [] as string[],
    currentId: FIRST,
    lang: lang as Lang,
    phase: "intro" as Phase,
    /** The patient chose to answer by tapping: the open "tell me about it" questions are left out. */
    quiet: false,
    /** A conversation with Kynex is on (so topic openers make sense). */
    live: false,
    /** How things stood before each of the patient's answers, so "go back" can undo the last one. */
    undo: [] as { answers: Answers; currentId: string }[],
    /** Answers are being saved for the patient's current reply (one undo step covers all of them). */
    turnOpen: false,
    /** After "go back": nothing may be saved until Kynex has asked again or the patient has answered. */
    hold: false,
    /** The question that was on the screen when the patient began their current reply. */
    askedId: FIRST,
    /** What the patient said or typed in their current reply. */
    heardText: "",
    /** What Kynex has said in its current reply. */
    saidText: "",
    /** Kynex is in the middle of a reply. */
    busy: false,
    /** The reply in progress was cut short by the patient, so it proves nothing about what Kynex asked. */
    cutShort: false,
    /** The question Kynex was last reminded to ask (one reminder per question). */
    remindedFor: null as string | null,
    /** An open question the page closed itself, whose words are still arriving. */
    autoText: null as string | null,
    typed: false,
    newSaid: true,
    newHeard: true,
    drops: 0,
  });
  now.current.lang = lang;

  const firstName = me.displayName.trim().split(/\s+/)[0] || undefined;
  // Some questions are asked only after a certain answer, so the total can change as the patient answers.
  const asked = applicable(answers, voiceOn && !quiet);
  const total = asked.length;
  const answered = asked.filter((q) => answers[q.id]).length;
  const age = ageFrom(me.dateOfBirth);
  const question = byId.get(currentId)!;

  useEffect(
    () => () => {
      line.current?.close();
      audio.current?.stop();
    },
    [],
  );

  /** Stops Kynex mid-sentence and starts its next caption afresh. */
  function hush() {
    audio.current?.hush();
    now.current.newSaid = true;
    now.current.newHeard = true;
  }

  function closeLine() {
    line.current?.close();
    line.current = null;
    setVoiceOn(false);
  }

  /** Stores an answer and moves to the next question that has none. */
  function put(q: TalkQuestion, value: Omit<Answer, "how">, how: Answer["how"]) {
    const s = now.current;
    if (!s.turnOpen) {
      s.undo = [...s.undo.slice(-40), { answers: s.answers, currentId: s.currentId }];
      s.turnOpen = true;
    }
    s.answers = { ...s.answers, [q.id]: { ...value, how } };
    setAnswers(s.answers);
    // Stay on the question on screen until it has an answer (or is no longer needed:
    // a topic opener drops out once enough of its topic has been answered another way).
    if (!s.answers[s.currentId] && isDue(byId.get(s.currentId)!, s.answers, s.live && !s.quiet)) return;
    const next = nextUnanswered(s.answers, s.currentId, s.live && !s.quiet);
    if (next) {
      s.currentId = next.id;
      setCurrentId(next.id);
    } else {
      s.phase = "done";
      setPhase("done");
      // Let Kynex say thank you, then hang up.
      window.setTimeout(closeLine, 12_000);
    }
  }

  /**
   * Goes back. With a question named, that answer is cleared and asked again. Otherwise the
   * patient's last reply is undone: everything saved from it is cleared, and the question
   * that was on the screen then is asked again.
   */
  function back(targetId?: string): TalkQuestion | undefined {
    const s = now.current;
    if (s.phase !== "talking") return undefined;
    if (targetId && targetId !== s.currentId && s.answers[targetId] && byId.has(targetId)) {
      const rest = { ...s.answers };
      delete rest[targetId];
      s.answers = rest;
      s.currentId = targetId;
    } else {
      const before = s.undo[s.undo.length - 1];
      if (!before) return undefined;
      s.undo = s.undo.slice(0, -1);
      s.answers = before.answers;
      s.currentId = before.currentId;
    }
    s.turnOpen = false;
    s.askedId = s.currentId;
    s.hold = line.current !== null;
    setAnswers(s.answers);
    setCurrentId(s.currentId);
    return byId.get(s.currentId);
  }

  /** What the voice service is told after each save: where things stand and what to ask next. */
  function whatNext(): Record<string, unknown> {
    const s = now.current;
    const list = applicable(s.answers, s.live && !s.quiet);
    const answered = list.filter((q) => s.answers[q.id]).length;
    const count = { answered, total: list.length };
    if (s.phase === "done") return { all_done: true, ...count };
    return { all_done: false, next_question: describe(byId.get(s.currentId)!, s.lang, s.answers), ...count, ...(list.length - answered === 1 ? { last_question: true } : {}) };
  }

  /**
   * Puts a question on the screen. Used when Kynex has to talk to the patient about one that
   * is not on the screen (to read an answer back, or to sort out an unclear one), so that the
   * screen always shows what Kynex is talking about.
   */
  function show(q: TalkQuestion) {
    const s = now.current;
    if (s.currentId === q.id) return;
    s.currentId = q.id;
    setCurrentId(q.id);
  }

  /** Told to the voice service whenever a save is refused: it must not move on by itself. */
  function stay(): Record<string, unknown> {
    const s = now.current;
    return { on_the_patients_screen: describe(byId.get(s.currentId)!, s.lang, s.answers), rule: "Nothing was saved. Stay on the question on the patient's screen until it is saved or skipped." };
  }

  /** The voice service asks to save, skip or go back. The same checks apply as for a tap. */
  function onTool(name: string, args: Record<string, unknown>): Record<string, unknown> {
    const s = now.current;
    if (name === "go_back") {
      const prev = back(typeof args.question_id === "string" ? args.question_id : undefined);
      return prev
        ? { question_to_ask_again: describe(prev, s.lang, s.answers), rule: "What the patient said last time is cleared. Ask this question again now and wait for their new answer." }
        : { error: "There is no earlier answer to change.", ...whatNext() };
    }
    if (name === "add_note") {
      const text = typeof args.text === "string" ? args.text.trim().slice(0, 300) : "";
      if (text) {
        s.notes = [...s.notes, text];
        setNotes(s.notes);
      }
      return { noted: true };
    }
    if (name !== "save_answer" && name !== "skip_question") return { error: "Unknown request." };
    const q = byId.get(String(args.question_id ?? ""));
    if (!q) return { saved: false, error: "Unknown question_id. Use an id from the list.", ...stay() };
    // After "go back" the question has to be asked again first. This stops earlier answers being
    // saved straight back, which would move the screen on while the patient is still thinking.
    if (s.hold) {
      return {
        saved: false,
        error: "The patient went back and has not answered again yet. Ask the question on their screen now and wait for their new answer. Do not save earlier answers yourself.",
        question_to_ask_again: describe(byId.get(s.currentId)!, s.lang, s.answers),
      };
    }
    const how = s.typed ? "typed" : "voice";
    // An open question keeps the patient's own words once it has them: a later summary must not replace them.
    if ((q.opener || q.topic === "story") && s.answers[q.id]?.text) return { saved: true, ...whatNext() };
    if (name === "skip_question") {
      put(q, { skipped: true }, how);
      return { saved: true, skipped: true, ...whatNext() };
    }
    const checked = checkAnswer(q, { choices: args.option_ids, number: args.number, text: args.text, other: args.other_text, said: args.patient_words });
    if (!checked.ok) {
      show(q);
      return { saved: false, error: checked.error, ...stay() };
    }
    // If the patient already gave this same answer on the screen, it stays recorded as a tap.
    const before = s.answers[q.id];
    const same = before && !before.skipped && JSON.stringify([before.choices, before.number, before.text, before.other]) === JSON.stringify([checked.value.choices, checked.value.number, checked.value.text, checked.value.other]);
    if (same) return { saved: true, ...whatNext() };
    // Important answers are read back first when they were spoken (speech can be misheard;
    // typing cannot): Kynex must say the patient agreed.
    if (q.confirm && how === "voice" && args.patient_confirmed !== true) {
      show(q);
      return { saved: false, error: "Not saved yet. Read this answer back to the patient in a few words, wait for them to agree, then call save_answer again with patient_confirmed true.", ...stay() };
    }
    closeOpenQuestion(q, how);
    put(q, checked.value, how);
    return { saved: true, ...whatNext() };
  }

  /**
   * The open questions ("tell me about it") are finished by the patient talking, whatever
   * Kynex saves from it. So when an answer to another question is saved while an open
   * question is on the screen, the page keeps the patient's words as its answer and lets
   * the screen move on with the conversation, instead of waiting for Kynex to save it.
   */
  function closeOpenQuestion(saving: TalkQuestion, how: Answer["how"]) {
    const s = now.current;
    const cur = byId.get(s.currentId)!;
    // Only the open question the patient was actually replying to, not one they have not seen yet.
    if (!(cur.opener || cur.topic === "story") || cur.id !== s.askedId || cur.id === saving.id || s.answers[cur.id]) return;
    put(cur, { text: s.heardText.trim().slice(0, 800) }, how);
    s.autoText = cur.id;
  }

  /** The patient answered on the screen: save it, stop Kynex mid-sentence, and tell it what to ask next. */
  function tapped(q: TalkQuestion, value: Omit<Answer, "how">, how: Answer["how"] = "tap") {
    hush();
    // A tap is the patient's own answer, and its own step for "go back".
    now.current.hold = false;
    now.current.turnOpen = false;
    if (now.current.busy) now.current.cutShort = true;
    put(q, value, how);
    const s = now.current;
    const did = value.skipped ? `skipped "${q.id}"` : `answered "${q.id}": ${answerText(q, s.answers[q.id], "en")}`;
    line.current?.tell(
      s.phase === "done"
        ? `The patient ${did} on the screen. That was the last question (all_done). Thank them in one sentence and stop.`
        : `The patient ${did} on the screen. Go straight on and ask: ${JSON.stringify(describe(byId.get(s.currentId)!, s.lang, s.answers))}`,
    );
  }

  function tappedBack() {
    hush();
    if (now.current.busy) now.current.cutShort = true;
    const prev = back();
    if (!prev) return;
    line.current?.tell(`The patient went back on the screen. What they said last time is cleared. Ask this question again and wait for their new answer: ${JSON.stringify(describe(prev, now.current.lang, now.current.answers))}`);
  }

  async function openLine(first: boolean) {
    const s = now.current;
    try {
      const opened = await TalkLine.open(s.lang, firstName, {
        onAudio: (b) => audio.current?.play(b),
        onInterrupted: () => {
          // The patient spoke over Kynex: whatever they say now is a new answer.
          s.hold = false;
          s.turnOpen = false;
          s.askedId = s.currentId;
          if (s.busy) s.cutShort = true;
          hush();
        },
        onHeard: (t) => {
          s.typed = false;
          const fresh = s.newHeard;
          s.newHeard = false;
          s.heardText = fresh ? t : s.heardText + t;
          if (s.quiet) {
            s.quiet = false;
            setQuiet(false);
          }
          setHeard((h) => (fresh ? t : h + t));
        },
        onSaid: (t) => {
          const fresh = s.newSaid;
          s.newSaid = false;
          s.busy = true;
          s.saidText = fresh ? t : s.saidText + t;
          setSaid((x) => (fresh ? t : x + t));
        },
        onTurnDone: () => {
          s.newSaid = true;
          s.newHeard = true;
          // Kynex has spoken since "go back", so the question has been asked again.
          s.hold = false;
          s.turnOpen = false;
          // The words of a spoken reply can arrive after its answers: add them now.
          const open = s.autoText && s.answers[s.autoText];
          if (open && s.autoText && s.heardText.trim()) {
            s.answers = { ...s.answers, [s.autoText]: { ...open, text: s.heardText.trim().slice(0, 800) } };
            setAnswers(s.answers);
          }
          s.autoText = null;
          // Kynex has finished asking: this is the question the patient's next reply belongs to.
          s.askedId = s.currentId;
          // Safety net: Kynex stopped on a statement (or said goodbye) while a question is still open
          // on the patient's screen. Remind it once, so the patient is never left with nothing to answer.
          const finished = s.saidText.trim();
          const full = !s.cutShort;
          s.busy = false;
          s.cutShort = false;
          s.saidText = "";
          if (full && finished && !/[?？]/.test(finished) && s.phase === "talking" && s.remindedFor !== s.currentId && !s.answers[s.currentId]) {
            s.remindedFor = s.currentId;
            line.current?.tell(
              `You stopped without asking a question, but the conversation is not finished: this question is on the patient's screen and has no answer yet. Do not apologise or explain. Ask it now: ${JSON.stringify(describe(byId.get(s.currentId)!, s.lang, s.answers))}`,
            );
          }
        },
        onTool,
        onClosed: (expected) => {
          line.current = null;
          setVoiceOn(false);
          if (!expected && s.phase === "talking" && s.drops < 3) {
            s.drops += 1;
            void openLine(false);
          } else {
            s.live = false;
            s.hold = false;
          }
        },
      });
      line.current = opened;
      s.live = true;
      setVoiceOn(true);
      if (audio.current) audio.current.onMicAudio = (b) => line.current?.sendMic(b);
      const ask = JSON.stringify(describe(byId.get(s.currentId)!, s.lang, s.answers));
      const hour = new Date().getHours();
      const partOfDay = hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening";
      opened.tell(
        first
          ? `The patient has just opened the conversation. It is ${partOfDay}. Greet them warmly in one short sentence, then ask the first question, which is open: they should tell you about their problem in their own words. Do not explain how the app works. First question: ${ask}`
          : `The line dropped for a moment and is back. Do not greet again. Carry on from where you were. In a few words say you are back, then ask: ${ask}`,
      );
    } catch (err) {
      s.live = false;
      setVoiceOn(false);
      const why = err instanceof Error ? err.message : "Voice couldn't start.";
      setNotice(`${why} ${now.current.lang === "en" ? "You can still answer by tapping." : "आप टैप करके जवाब दे सकते हैं।"}`);
    }
  }

  async function start() {
    setPhase("starting");
    setNotice(undefined);
    const a = new TalkAudio();
    audio.current = a;
    a.onSpeaking = setSpeaking;
    try {
      await a.start();
    } catch {
      /* no sound on this device: the questions still work by tapping and typing */
    }
    const mic = await a.startMic();
    setMicOn(mic.ok);
    if (!mic.ok) setNotice(en ? `${mic.reason} You can still listen, tap and type.` : "माइक चालू नहीं हुआ। आप सुन सकते हैं, टैप या टाइप कर सकते हैं।");
    a.onMicAudio = (b) => line.current?.sendMic(b);
    now.current.phase = "talking";
    await openLine(true);
    setPhase("talking");
  }

  /**
   * "Answer by tapping instead", on an open question: the patient cannot or does not want to
   * speak just now. The open questions are left out and every question that follows shows
   * its options to tap. Speaking or typing again brings the conversation back.
   */
  function tapInstead() {
    const s = now.current;
    hush();
    s.hold = false;
    s.turnOpen = false;
    if (s.busy) s.cutShort = true;
    s.quiet = true;
    setQuiet(true);
    put(byId.get(s.currentId)!, { skipped: true }, "tap");
    line.current?.tell(
      s.phase === "done"
        ? "The patient finished on the screen (all_done). Thank them in one sentence and stop."
        : `The patient has chosen to answer by tapping the options on their screen for now; they may not be able to speak where they are. Ask each question in one short sentence and let them tap. Ask now: ${JSON.stringify(describe(byId.get(s.currentId)!, s.lang, s.answers))}`,
    );
  }

  function startAgain() {
    closeLine();
    audio.current?.stop();
    audio.current = null;
    now.current = { ...now.current, answers: {}, notes: [], currentId: FIRST, phase: "intro", quiet: false, live: false, undo: [], turnOpen: false, hold: false, askedId: FIRST, heardText: "", saidText: "", busy: false, cutShort: false, remindedFor: null, autoText: null, typed: false, newSaid: true, newHeard: true, drops: 0 };
    setAnswers({});
    setNotes([]);
    setCurrentId(FIRST);
    setHeard("");
    setSaid("");
    setNotice(undefined);
    setSpeaking(false);
    setMicOn(false);
    setMuted(false);
    setQuiet(false);
    setTyping(false);
    setPhase("intro");
  }

  function toggleMute() {
    const next = !muted;
    setMuted(next);
    if (audio.current) audio.current.muted = next;
  }

  function sendTyped(text: string) {
    const clean = text.trim();
    if (!clean) return;
    hush();
    if (line.current) {
      now.current.typed = true;
      now.current.hold = false;
      now.current.turnOpen = false;
      now.current.askedId = now.current.currentId;
      now.current.heardText = clean;
      if (now.current.busy) now.current.cutShort = true;
      now.current.quiet = false;
      setQuiet(false);
      setHeard(clean);
      line.current.say(clean);
    } else if (question.kind === "text") {
      tapped(question, { text: clean.slice(0, 600) }, "typed");
    } else {
      setNotice(en ? "Voice is off, so please tap an answer." : "आवाज़ बंद है, जवाब पर टैप करें।");
    }
  }

  if (phase === "intro" || phase === "starting") {
    return (
      <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-4 px-5 pb-8 pt-6 lg:max-w-lg lg:justify-center">
        <Link href="/" className="flex items-center gap-1 self-start text-sm font-semibold text-ink-soft">
          <Ico name="back" size={18} /> {en ? "Back" : "वापस"}
        </Link>
        <div className="flex flex-col items-center gap-3 text-center lg:mt-4 lg:gap-5">
          <VoiceMark className="size-24 lg:size-36" />
          <h1 className="h-display text-[30px]">{en ? "Talk to Kynex" : "काइनेक्स से बात करें"}</h1>
          <p className="text-[17px] text-ink-soft">
            {en ? "A short conversation about what is troubling you. Speak, or tap the answers on the screen, whichever is easiest right now." : "आपकी तकलीफ़ के बारे में एक छोटी सी बातचीत। बोलकर बताएँ, या स्क्रीन पर जवाब टैप करें, जो अभी आसान लगे।"}
          </p>
        </div>
        <div className="grid grid-cols-3 gap-2.5 lg:mt-2">
          {(
            [
              { icon: "mic", t: en ? "Speak" : "बोलें" },
              { icon: "hand", t: en ? "Tap" : "टैप करें" },
              { icon: "edit", t: en ? "Type" : "लिखें" },
            ] as { icon: IconName; t: string }[]
          ).map((w) => (
            <div key={w.t} className="card flex flex-col items-center gap-1.5 p-3 lg:gap-2 lg:p-4">
              <span className="grid size-10 place-items-center rounded-2xl bg-accent-50 text-accent-600 lg:size-12">
                <Ico name={w.icon} size={22} />
              </span>
              <span className="text-[15px] font-semibold">{w.t}</span>
            </div>
          ))}
        </div>
        <div className="flex flex-col gap-2 lg:mt-2">
          <p className="text-sm font-semibold text-ink-soft">{en ? "Language" : "भाषा"}</p>
          <div className="grid grid-cols-2 gap-2.5">
            {(["en", "hi"] as Lang[]).map((l) => (
              <button key={l} type="button" aria-pressed={lang === l} onClick={() => setLang(l)} className={`${CARD} !text-center ${picked(lang === l)}`}>
                {l === "en" ? "English" : "हिंदी"}
              </button>
            ))}
          </div>
        </div>
        <p className="rounded-2xl bg-brand-50 px-4 py-3 text-sm text-brand-700">
          {en
            ? "Trial for the Kynex team: Kynex covers every question in QI Spine's patient questionnaire, but only asks what you have not already told it. Use a made-up patient. Answers are shown at the end and are not saved to any record."
            : "काइनेक्स टीम के लिए ट्रायल: QI Spine की मरीज़ प्रश्नावली का हर सवाल शामिल है, पर काइनेक्स वही पूछेगा जो आपने अभी तक नहीं बताया। काल्पनिक मरीज़ के जवाब दें। जवाब आख़िर में दिखेंगे और किसी रिकॉर्ड में सेव नहीं होंगे।"}
        </p>
        <div className="flex-1 lg:flex-none" />
        <button type="button" onClick={() => void start()} disabled={phase === "starting"} className="btn-primary">
          <Ico name="mic" size={20} /> {phase === "starting" ? (en ? "Starting…" : "शुरू हो रहा है…") : en ? "Start talking" : "बात शुरू करें"}
        </button>
      </main>
    );
  }

  if (phase === "done") {
    const by = (how: Answer["how"]) => Object.values(answers).filter((a) => a.how === how && !a.skipped).length;
    return (
      <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-4 px-5 pb-8 pt-6 lg:max-w-2xl">
        <div className="flex items-center gap-4">
          <VoiceMark className="size-14" mood={speaking ? "speaking" : "idle"} />
          <div>
            <h1 className="h-display text-[26px]">{en ? "All your answers are in" : "आपके सभी जवाब मिल गए"}</h1>
            <p className="text-sm text-ink-soft">
              {en ? `${by("voice")} by voice · ${by("tap")} by tap · ${by("typed")} typed` : `${by("voice")} बोलकर · ${by("tap")} टैप से · ${by("typed")} लिखकर`}
            </p>
          </div>
        </div>
        <section className="card flex flex-col gap-3 p-4">
          <div>
            <p className="eyebrow">{en ? "Case picture for the physio" : "फ़िज़ियो के लिए सार"}</p>
            <p className="text-xs text-ink-faint">
              {en ? "A summary of the answers by fixed rules. Not a diagnosis. Draft: to be confirmed by QI Spine's doctor." : "जवाबों का सार, तय नियमों से। यह निदान नहीं है। ड्राफ़्ट: QI Spine के डॉक्टर की कन्फ़र्मेशन बाक़ी।"}
            </p>
          </div>
          {casePicture(answers, lang, age).map((l) => (
            <div key={l.label} className={`rounded-2xl px-3.5 py-2.5 ${l.tone === "alert" ? "bg-bad-soft" : "bg-brand-50"}`}>
              <span className={`block text-xs font-semibold ${l.tone === "alert" ? "text-bad" : "text-brand-700"}`}>{l.label}</span>
              <span className="block text-[15px] font-semibold">{l.value}</span>
            </div>
          ))}
        </section>
        <section className="card px-4 py-1">
          {asked.filter((q) => !((q.opener || q.topic === "story") && answers[q.id]?.skipped)).map((q) => {
            const a = answers[q.id];
            return (
              <div key={q.id} className="flex items-start gap-3 border-b border-line py-3 last:border-b-0">
                <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700" title={a?.how}>
                  <Ico name={a?.how === "voice" ? "mic" : a?.how === "typed" ? "edit" : "hand"} size={16} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-semibold text-ink-faint">{q.short[lang]}</span>
                  <span className="block text-[15px] font-semibold">{answerText(q, a, lang) || "–"}</span>
                  {a?.said && <span className="block text-sm text-ink-soft">&ldquo;{a.said}&rdquo;</span>}
                </span>
              </div>
            );
          })}
        </section>
        {notes.length > 0 && (
          <section className="card flex flex-col gap-2 p-4">
            <p className="eyebrow">{en ? "Other things you told us" : "आपने और क्या बताया"}</p>
            {notes.map((n, i) => (
              <p key={i} className="text-[15px]">
                {n}
              </p>
            ))}
          </section>
        )}
        <p className="text-sm text-ink-soft">{en ? "Trial only: these answers are not saved to any record." : "सिर्फ़ ट्रायल: ये जवाब किसी रिकॉर्ड में सेव नहीं हुए हैं।"}</p>
        <button type="button" onClick={startAgain} className="btn-primary">
          {en ? "Start again" : "फिर से शुरू करें"}
        </button>
        <Link href="/" className="btn-secondary">
          {en ? "Back to home" : "होम पर वापस"}
        </Link>
      </main>
    );
  }

  const mood = speaking ? "speaking" : !voiceOn ? "off" : micOn && !muted ? "listening" : "idle";
  const status = !voiceOn
    ? en ? "Kynex is off. Tap your answers." : "काइनेक्स बंद है। जवाब पर टैप करें।"
    : speaking
      ? en ? "Kynex is speaking" : "काइनेक्स बोल रहा है"
      : micOn && !muted
        ? en ? "Listening… take your time" : "सुन रहा हूँ… आराम से बताइए"
        : !micOn
          ? en ? "Tap or type your answer" : "जवाब टैप करें या लिखें"
          : en ? "Microphone off" : "माइक बंद है";
  // The open "tell me about it" questions have no options: they offer the way to the ones that do.
  const openQuestion = !!question.opener || question.topic === "story";

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-4 px-5 pb-5 pt-5 lg:grid lg:max-w-5xl lg:grid-cols-[340px_minmax(0,1fr)] lg:items-center lg:gap-12 lg:px-10">
      {/* The question and its answers */}
      <section className="order-1 flex flex-col gap-4 lg:order-2">
        <div className="flex items-center gap-3">
          <button type="button" onClick={tappedBack} disabled={answered === 0} aria-label={en ? "Previous question" : "पिछला सवाल"} className="grid size-11 place-items-center rounded-full border border-field bg-white text-ink disabled:opacity-40">
            <Ico name="back" size={20} />
          </button>
          <div className="flex-1">
            <div className="h-2 overflow-hidden rounded-full bg-cream" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={answered}>
              <div className="h-full rounded-full bg-accent-500 transition-[width] duration-300" style={{ width: `${(answered / total) * 100}%` }} />
            </div>
          </div>
          <span className="text-sm font-semibold tabular-nums text-ink-soft">
            {answered + 1 > total ? total : answered + 1}/{total}
          </span>
          <Link href="/" aria-label={en ? "Close" : "बंद करें"} className="grid size-11 place-items-center rounded-full border border-field bg-white text-ink">
            <Ico name="x" size={20} />
          </Link>
        </div>

        <h1 className="h-display text-[26px] leading-tight lg:text-[32px]">{question[lang]}</h1>

        <AnswerInput key={question.id} q={question} lang={lang} saved={answers[question.id]} onAnswer={(v) => tapped(question, v)} />

        {notice && <p className="rounded-2xl bg-brand-50 px-4 py-3 text-sm text-brand-700">{notice}</p>}

        {openQuestion ? (
          <button type="button" onClick={tapInstead} className="btn-secondary">
            <Ico name="hand" size={20} /> {en ? "Tap answers instead" : "टैप करके जवाब दें"}
          </button>
        ) : (
          <button type="button" onClick={() => tapped(question, { skipped: true })} className="self-center px-4 py-2 text-sm font-semibold text-ink-soft underline underline-offset-4">
            {en ? "Skip this question" : "यह सवाल छोड़ें"}
          </button>
        )}
      </section>

      <div className="order-2 flex-1 lg:hidden" />

      {/* Kynex: the voice, what it said and what it heard */}
      <section className="card sticky bottom-3 z-10 order-4 flex flex-col gap-3 p-3.5 lg:static lg:order-1 lg:gap-5 lg:p-8">
        {typing && <TypeBox en={en} onSend={sendTyped} />}
        <div className="flex items-center gap-3.5 lg:flex-col lg:gap-5 lg:text-center">
        <VoiceMark className="size-14 lg:size-40" mood={mood} />
        <div className="min-w-0 flex-1 lg:flex-none">
          <p className="text-[15px] font-semibold">{status}</p>
          {said && <p className="line-clamp-1 text-sm text-ink-soft lg:line-clamp-4">{said}</p>}
          {heard && (
            <p className="mt-1 line-clamp-2 text-sm text-brand-700 lg:line-clamp-4">
              <span className="font-semibold">{en ? "You: " : "आप: "}</span>
              {heard}
            </p>
          )}
        </div>
        <div className="flex shrink-0 gap-2">
          {micOn && (
            <IconButton icon="mic" on={!muted} label={muted ? (en ? "Turn microphone on" : "माइक चालू करें") : en ? "Turn microphone off" : "माइक बंद करें"} onClick={toggleMute} />
          )}
          <IconButton icon="edit" on={typing} label={en ? "Type instead" : "लिखकर बताएँ"} onClick={() => setTyping((t) => !t)} />
        </div>
        </div>
      </section>
    </main>
  );
}

function IconButton({ icon, on, label, onClick }: { icon: IconName; on: boolean; label: string; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} aria-pressed={on} title={label} onClick={onClick} className={`grid size-12 place-items-center rounded-full border-[1.5px] ${on ? "border-brand-700 bg-brand-700 text-white" : "border-field bg-white text-ink-soft"}`}>
      <Ico name={icon} size={20} />
    </button>
  );
}

function TypeBox({ en, onSend }: { en: boolean; onSend: (text: string) => void }) {
  const [text, setText] = useState("");
  const send = () => {
    onSend(text);
    setText("");
  };
  return (
    <form
      className="flex gap-2 lg:order-2"
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
    >
      <input
        autoFocus
        value={text}
        maxLength={300}
        onChange={(e) => setText(e.target.value)}
        placeholder={en ? "Type your answer" : "अपना जवाब लिखें"}
        className="min-h-12 flex-1 rounded-full border-[1.5px] border-field bg-white px-5 text-[16px] outline-none focus:border-accent-500"
      />
      <button type="submit" aria-label={en ? "Send" : "भेजें"} className="grid size-12 shrink-0 place-items-center rounded-full bg-accent-500 text-ink">
        <Ico name="send" size={20} />
      </button>
    </form>
  );
}

/** The on-screen way to answer one question, by its kind. Tapping saves straight away, except where several can be chosen. */
function AnswerInput({ q, lang, saved, onAnswer }: { q: TalkQuestion; lang: Lang; saved: Answer | undefined; onAnswer: (value: Omit<Answer, "how">) => void }) {
  const en = lang === "en";
  const [draft, setDraft] = useState<string[]>(saved?.choices ?? []);
  const [text, setText] = useState(saved?.text ?? "");
  const [other, setOther] = useState(saved?.other ?? "");
  const [score, setScore] = useState<number | null>(saved?.number ?? null);
  // Never force an option: the patient can always write something else.
  const otherBox = (
    <input
      value={other}
      maxLength={200}
      onChange={(e) => setOther(e.target.value)}
      placeholder={en ? "Something else? Write it here" : "कुछ और? यहाँ लिखें"}
      className="min-h-12 rounded-2xl border-[1.5px] border-field bg-white px-4 text-[16px] outline-none focus:border-accent-500"
    />
  );

  if (q.kind === "scale") {
    // The slider only shows the number; the button hands it in, so sliding past a number never answers with it.
    return (
      <div className="flex flex-col gap-3">
        <PainScale value={score} onChange={setScore} lang={lang} label={q[lang]} />
        <button type="button" disabled={score === null} onClick={() => score !== null && onAnswer({ number: score })} className="btn-primary">
          {en ? "Next" : "आगे"}
        </button>
      </div>
    );
  }

  if (q.kind === "text") {
    return (
      <div className="flex flex-col gap-3">
        <textarea
          rows={4}
          value={text}
          maxLength={800}
          onChange={(e) => setText(e.target.value)}
          placeholder={en ? "Say it, or write it here" : "बोलकर बताएँ, या यहाँ लिखें"}
          className="resize-none rounded-[20px] border-[1.5px] border-field bg-white px-4 py-3 text-[16px] outline-none focus:border-accent-500"
        />
        <button type="button" disabled={!text.trim()} onClick={() => onAnswer({ text: text.trim() })} className="btn-primary">
          {en ? "Save" : "सेव करें"}
        </button>
      </div>
    );
  }

  const choices = q.choices ?? [];
  if (q.kind === "many") {
    const toggle = (id: string) =>
      setDraft((d) => {
        if (id === "none") return d.includes("none") ? [] : ["none"];
        const rest = d.filter((x) => x !== "none");
        return rest.includes(id) ? rest.filter((x) => x !== id) : [...rest, id];
      });
    return (
      <div className="flex flex-col gap-3">
        <p className="text-sm text-ink-faint">{en ? "Choose all that apply." : "जो भी लागू हो, सब चुनें।"}</p>
        <div className={choices.length > 8 ? "grid grid-cols-2 gap-2 sm:grid-cols-3" : "grid grid-cols-1 gap-2 sm:grid-cols-2"}>
          {choices.map((c) => (
            <button key={c.id} type="button" aria-pressed={draft.includes(c.id)} onClick={() => toggle(c.id)} className={`${CARD} flex items-center gap-3 ${picked(draft.includes(c.id))}`}>
              <Tick on={draft.includes(c.id)} />
              {c[lang]}
            </button>
          ))}
        </div>
        {otherBox}
        <button
          type="button"
          disabled={draft.length === 0 && !other.trim()}
          onClick={() => onAnswer({ choices: other.trim() ? draft.filter((d) => d !== "none") : draft, ...(other.trim() ? { other: other.trim() } : {}) })}
          className="btn-primary"
        >
          {en ? "Next" : "आगे"}
        </button>
      </div>
    );
  }

  const chosen = saved?.choices?.[0];
  const layout = q.kind === "yesno" ? "grid grid-cols-2 gap-3" : "flex flex-col gap-2";
  return (
    <div className="flex flex-col gap-3">
    <div className={layout}>
      {choices.map((c) => (
        <button
          key={c.id}
          type="button"
          aria-pressed={chosen === c.id}
          onClick={() => onAnswer({ choices: [c.id] })}
          className={`${CARD} ${q.kind === "yesno" ? "flex min-h-24 flex-col items-center justify-center gap-2 text-center text-[19px]" : ""} ${picked(chosen === c.id)}`}
        >
          {q.kind === "yesno" && <YesNoMark yes={c.id === "yes"} />}
          {c[lang]}
        </button>
      ))}
    </div>
      {q.kind === "one" && (
        <div className="flex gap-2">
          <div className="flex flex-1 flex-col">{otherBox}</div>
          {other.trim() && (
            <button type="button" onClick={() => onAnswer({ choices: [], other: other.trim() })} className="rounded-2xl bg-accent-500 px-5 font-bold text-ink">
              {en ? "Next" : "आगे"}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** Age in whole years from a date of birth (yyyy-mm-dd), if there is one. */
function ageFrom(dateOfBirth: string | null | undefined): number | undefined {
  if (!dateOfBirth) return undefined;
  const born = new Date(dateOfBirth);
  if (Number.isNaN(born.getTime())) return undefined;
  const today = new Date();
  const hadBirthday = today.getMonth() > born.getMonth() || (today.getMonth() === born.getMonth() && today.getDate() >= born.getDate());
  return today.getFullYear() - born.getFullYear() - (hadBirthday ? 0 : 1);
}

function Tick({ on }: { on: boolean }): ReactNode {
  return (
    <span aria-hidden="true" className={`grid size-6 shrink-0 place-items-center rounded-lg border-2 text-sm ${on ? "border-accent-500 bg-accent-500 text-ink" : "border-[#C9C3B5] bg-white"}`}>
      {on ? "✓" : ""}
    </span>
  );
}

function YesNoMark({ yes }: { yes: boolean }): ReactNode {
  return (
    <span className={`grid size-11 place-items-center rounded-full ${yes ? "bg-good-soft text-good" : "bg-brand-50 text-brand-700"}`}>
      <Ico name={yes ? "check" : "x"} size={22} stroke={2.4} />
    </span>
  );
}
