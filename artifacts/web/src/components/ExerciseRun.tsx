import type { PlanItem, SavedRep, SessionExerciseInput } from "@kynex/api-client-react";
import { getVideoExercise, type FaultRule, HOLD_CUE, VoiceCoach, type ExerciseDefinition, type LocalisedText, type PoseFrame, type SessionResult, type Side, type TrackerSnapshot, type VideoExercise } from "@kynex/motion";
import { useCallback, useEffect, useRef, useState } from "react";
import { placeText, RANGE_AGAIN, RANGE_FIRST, RANGE_NOW_COUNT, RANGE_OTHER_SIDE, STEPPING_TEST_LIMIT, toSavedAnalysis, VoiceCoach as RoutedCoach, type FramingIssue, type RepAnalysis as ExperimentalAnalysis } from "@kynex/motion-experimental";
import { APP_BUILD, type MotionEngine, useMotionEngine } from "../lib/engine.ts";
import { diagEvent, diagTrack } from "../lib/camera-diag.ts";
import { drawHighlight, drawPose, snapHighlight, useCamera } from "../lib/pose.ts";
import { markTalking } from "../lib/media.ts";
import { MoveWatch, type LevelHint } from "../lib/level.ts";
import { placementFor } from "../lib/placement.ts";
import { buzz, useLevel } from "../lib/use-level.ts";
import { SideBlur } from "./next/SideBlur.tsx";
import { ExerciseDemo } from "./demo/ExerciseDemo.tsx";
import { hasVideo, videoSrc } from "../lib/exercise-videos.ts";
import { NIco } from "./next/NIco.tsx";
import { KynexAI } from "./next/KynexAI.tsx";
import { onExerciseVoice } from "../lib/assistant/screen.ts";
import { VideoStage } from "./next/VideoStage.tsx";
import { halvesOf, repTally } from "../lib/halves.ts";
import { onExercisePain } from "../lib/exercise-pain.ts";
import { bothWays, sideLabel, sideNext, sideStart } from "../lib/guidance.ts";
import { playSound } from "../lib/sounds.ts";
import { TrackRecorder } from "../lib/track.ts";
import { CameraRecorder } from "../lib/videos.ts";
import { countLines, encouragement, setEndLines, SetTally, type Line } from "../lib/commentary.ts";
import { hasClips, isSpeaking, speak, speakCount, speakNow, stopSpeaking } from "../lib/voice.ts";
import { inSetGate, inSetPriority } from "../lib/voice-gate.ts";

type Lang = "en" | "hi";
const W = (en: string, hi: string) => ({ en, hi });
/** A new line is spoken once its Fola clip exists; until then the line said before takes its place. */
const orOld = (line: { en: string; hi: string } | null, old: { en: string; hi: string }, lang: Lang) => (line && hasClips(line, lang) ? line : old);

/** Shortest gap between two spoken in-set lines, in ms. */
// Fewer spoken cues (approved 3 Dec): at least 6 s between in-set lines.

/** What one exercise produced, ready to save (the patient adds how it felt). */
export interface RunOutput {
  result: Omit<SessionExerciseInput, "itemId" | "exerciseSlug" | "feeling">;
  video: { blob: Blob; outline: number[][]; mirrored: boolean } | null;
}

interface Props {
  /** An exercise shown by video is only ever run in manual mode. */
  def: ExerciseDefinition | VideoExercise;
  item: PlanItem;
  mode: "camera" | "manual";
  facing: "user" | "environment";
  lang: Lang;
  voiceOn: boolean;
  setVoiceOn: (v: boolean) => void;
  onFinish: (out: RunOutput) => void;
  /** Only offered when the camera can't start: count by tapping instead (with the camera's error message). */
  onManual?: (cameraError: string | null) => void;
  /** Manual mode after a camera failure: the error, recorded with the result (Phase 1.8). */
  cameraFallback?: string | null;
  /** The patient found this exercise hard last time: a little extra encouragement during the set. */
  encourage?: boolean;
  /** "Try it with the camera": the same screen, marked "Practice · not saved", with the lines on the body and their key; nothing recorded. */
  practice?: boolean;
}

/** One side = a round of all the sets. One-side-at-a-time exercises prescribed "both" do left, then right. */
function roundsOf(def: Pick<ExerciseDefinition, "laterality">, item: PlanItem): (Side | undefined)[] {
  if (def.laterality !== "unilateral") return [undefined];
  return item.side === "both" ? ["left", "right"] : [item.side];
}

/** Only complete reps count (an incomplete one is announced and has to be done again). */
function countOf(def: ExerciseDefinition, s: TrackerSnapshot): number {
  if (def.kind !== "reps") return s.holdsCompleted;
  return def.laterality === "alternating" ? Math.min(s.reps.fullLeft, s.reps.fullRight) : s.reps.full;
}

/** Which way to move the phone, said in the top bar beside the level. */
const LEVEL_WORDS: Record<NonNullable<LevelHint>, { en: string; hi: string }> = {
  "tilt-right": W("Turn the phone to the right", "फ़ोन को राइट की तरफ़ घुमाइए"),
  "tilt-left": W("Turn the phone to the left", "फ़ोन को लेफ़्ट की तरफ़ घुमाइए"),
  "tilt-back": W("Lean the phone back a little", "फ़ोन को थोड़ा पीछे झुकाइए"),
  "tilt-forward": W("Tip the phone forward a little", "फ़ोन को थोड़ा आगे झुकाइए"),
  "stand-up": W("Stand the phone upright", "फ़ोन को सीधा खड़ा कीजिए"),
};

/** A wrong part of the body stays reddish, with its card, this long after the mistake. */
const WRONG_MS = 5000;

const SIDE_WORD = { left: W("left side", "लेफ़्ट"), right: W("right side", "राइट") };
const SIDE_LABEL = { left: W("Left side", "लेफ़्ट साइड"), right: W("Right side", "राइट साइड") };

/**
 * Phase 3 / 4: the experimental engine's RepAnalysis in the saved format (motion-experimental saved.ts); {} when absent.
 * (Reps are typed by the Original engine; the experimental field is read without changing its types.)
 */
function savedAnalysis(rep: object): { analysis?: NonNullable<SavedRep["analysis"]> } {
  const a = (rep as { analysis?: ExperimentalAnalysis }).analysis;
  return a ? { analysis: toSavedAnalysis(a) } : {};
}

/** Test switch (test devices only, never set for patients): localStorage "kynex-stepping-rule" = "on". */
function steppingTestSwitch(): boolean {
  try {
    return localStorage.getItem("kynex-stepping-rule") === "on";
  } catch {
    return false;
  }
}

export function ExerciseRun(props: Props) {
  return props.mode === "camera" ? <CameraRun {...props} def={props.def as ExerciseDefinition} /> : <ManualRun {...props} />;
}

type CameraProps = Omit<Props, "def"> & { def: ExerciseDefinition };

/* ================================================================ camera */

function CameraRun(props: CameraProps) {
  const engine = useMotionEngine();
  if (!engine) return <div className="fixed inset-0 grid place-items-center bg-black text-white/80" role="status">{props.lang === "en" ? "Starting camera…" : "कैमरा शुरू हो रहा है…"}</div>;
  // The chosen engine's own definition of this exercise (the experimental engine may measure it differently).
  const def = engine.getExercise(props.def.id) ?? props.def;
  return <CameraRunWith {...props} def={def} engine={engine} />;
}

function CameraRunWith({ def, item, facing, lang, voiceOn, setVoiceOn, onFinish, onManual, encourage = false, practice = false, engine }: CameraProps & { engine: MotionEngine }) {
  const { ExerciseTracker, framingFor, framingText } = engine;
  // D-FB-1 / D-DIAG-1 (experimental engine only): framing and tracking-loss guidance before technique feedback, and every
  // line traced in the camera diagnostics. The original engine keeps the original coach.
  const routed = engine.choice === "experimental";
  const makeCoach = (): VoiceCoach | RoutedCoach => (routed ? new RoutedCoach({ trace: (e) => diagEvent("speech", e) }) : new VoiceCoach());
  const rounds = roundsOf(def, item);
  const perSet = def.kind === "reps" ? (item.reps ?? def.dose.reps ?? 10) : 1;
  const holdSeconds = item.holdSeconds ?? def.dose.holdSeconds ?? def.hold?.targetSeconds ?? 20;
  const [phase, setPhase] = useState<"live" | "rest">("live");
  const [round, setRound] = useState(0);
  const [set, setSet] = useState(1);
  const [restLeft, setRestLeft] = useState(0);
  const [snap, setSnap] = useState<TrackerSnapshot | null>(null);
  const [tip, setTip] = useState<{ text: string; at: number; ms?: number } | null>(null);
  const [seen, setSeen] = useState(true);
  const [everPlaced, setEverPlaced] = useState(false);
  // The tutorial and the camera are both always on screen, as on a video call (project head, 17 Dec 2026): one is
  // large and the other small; tapping the small one swaps them. Counting never depends on which is large.
  const [stage, setStage] = useState<"cam" | "tut">("cam");
  // A rep with a form note is still counted. Every counted rep is logged here, so the screen can say how many of the
  // reps done need a correction ("2 need a correction"), and a turn each way is one rep.
  const repLog = useRef<{ side: Side | null; full: boolean; faults: string[] }[]>([]);

  const live = useRef({ phase, round, set, lang, voiceOn });
  live.current = { phase, round, set, lang, voiceOn };
  const tracker = useRef<InstanceType<MotionEngine["ExerciseTracker"]> | null>(null);
  const coach = useRef<VoiceCoach | RoutedCoach>(makeCoach());
  const setStart = useRef(0);
  const windows = useRef<{ set: number; side: Side | null; start: number; end: number }[]>([]);
  const results = useRef<{ r: SessionResult; side: Side | null }[]>([]);
  const track = useRef(new TrackRecorder());
  const recorder = useRef(new CameraRecorder());
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const lastUi = useRef(0);
  const lastSeen = useRef(performance.now());
  // Phase 1.8: out-of-view episodes (the same 1.5 s rule as "I can't see you"), recorded with the result.
  const lostCount = useRef(0);
  const lostMs = useRef(0);
  const lostSince = useRef<number | null>(null);
  const startedAt = useRef(Date.now());
  const finished = useRef(false);
  const endedWell = useRef(false);
  // Going wrong: only the part of the body at fault turns reddish, with a small card. Counting carries on.
  const [wrong, setWrong] = useState<{ rule: FaultRule; joints: number[]; picture: string | null; at: number; counted?: boolean } | null>(null);
  const wrongRef = useRef(wrong);
  wrongRef.current = wrong;
  useEffect(() => {
    if (!wrong) return;
    const id = setTimeout(() => setWrong(null), WRONG_MS);
    return () => clearTimeout(id);
  }, [wrong]);
  const tipShownAt = useRef(new Map<string, number>());
  // "Didn't go all the way" on screen at most twice a set, like the voice.
  const nearShown = useRef(0);
  const levelHintRef = useRef<LevelHint | null>(null);
  const diagCounting = useRef(false);
  // Phone level: the bubble in the top bar. Counting waits until the phone is level once, and pauses if it is moved
  // a lot later. A device without a motion sensor (a computer) skips the check.
  const framing = framingFor(def);
  const [level, setLevel] = useState<{ everOk: boolean; moved: boolean }>({ everOk: false, moved: false });
  const moveWatch = useRef(new MoveWatch());
  const phone = useLevel(true, placementFor(def, framing).pitchDeg, facing, () => {
    buzz();
    if (levelRef.current.everOk) return;
    levelRef.current.everOk = true;
    moveWatch.current.reset(phoneRef.current);
    setLevel({ everOk: true, moved: false });
    say(W("Phone is upright.", "फ़ोन बिल्कुल सीधा रखा है।"));
  });
  const phoneRef = useRef(phone.reading);
  phoneRef.current = phone.reading;
  levelHintRef.current = phone.hint ?? null;
  const levelRef = useRef({ everOk: false });
  const noSensor = phone.state === "no-sensor";
  const levelOk = noSensor || (level.everOk && !level.moved);
  const levelOkRef = useRef(levelOk);
  levelOkRef.current = levelOk;
  // Light check (advice only): too dark, or a bright window behind the person.
  // "Pause" by voice (Kynex): counting and the rest timer hold until "carry on".
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);
  pausedRef.current = paused;
  const [light, setLight] = useState<"ok" | "dark" | "covered" | "backlit" | null>(null);
  // A covered lens or a camera that stopped sending pictures: nothing old stays on screen (phone test, 27 Dec 2026).
  const coveredRef = useRef(false);
  const [headHigh, setHeadHigh] = useState(false);
  const headHighRef = useRef(false);
  const poseState = useRef<"good" | "fault" | "idle">("idle");
  /** Plays the in-place or out-of-place sound once the voice is quiet (waits up to 4 s); the assistant's microphone is told it is us. */
  const placeSound = (sound: "in" | "out") => {
    const started = performance.now();
    const tryPlay = () => {
      if (isSpeaking() && performance.now() - started < 4000) return void setTimeout(tryPlay, 250);
      const marker = document.createElement("audio");
      markTalking(marker, true);
      playSound(sound);
      setTimeout(() => markTalking(marker, false), 700);
    };
    tryPlay();
  };
  const lastCall = useRef(performance.now());
  const lightAt = useRef(-Infinity);
  const lightCanvas = useRef<HTMLCanvasElement | null>(null);
  // Good reps (or holds) per side, for the left / right counts on screen.
  const sideDone = useRef<Record<Side, number>>({ left: 0, right: 0 });
  // For the spoken praise: how this set went, and whether every set so far was perfect.
  const tally = useRef(new SetTally());
  const allPerfect = useRef(true);
  const clipFor = (l: Line) => hasClips(l, live.current.lang);
  const globalSet = (r: number, s: number) => r * item.sets + s;

  const say = useCallback((t: { en: string; hi: string }) => {
    if (live.current.voiceOn) {
      speak(t, live.current.lang);
      diagEvent("speech", { stage: "delivered", text: t.en });
    } else diagEvent("speech", { stage: "suppressed", text: t.en, reason: "voice off" });
  }, []);

  // In-set voice lines (form cues, coach tips) go through one gate: never over a line still playing,
  // and at least VOICE_GAP_MS after the last one. A line that comes too soon is dropped (the text stays on screen).
  const lastSpokenAt = useRef(-Infinity);
  // `priority` (D-FB-1, experimental only): framing or tracking-loss guidance is not held back by the gap.
  const sayInSet = (text: LocalisedText, now: number, priority = false) => {
    const why = inSetGate({ voiceOn: live.current.voiceOn, speaking: live.current.voiceOn && isSpeaking(), now, lastSpokenAt: lastSpokenAt.current, priority });
    if (why) {
      diagEvent("speech", { stage: "suppressed", text: text.en, reason: why });
      return;
    }
    lastSpokenAt.current = now;
    speak(text, live.current.lang);
    diagEvent("speech", { stage: "delivered", text: text.en });
  };

  const newTracker = useCallback(
    (side: Side | undefined) => {
      tracker.current = new ExerciseTracker(def, {
        placement: true,
        framing: framingFor(def),
        ...(side ? { side } : {}),
        ...(def.kind !== "reps" ? { overrides: { hold: { targetSeconds: holdSeconds } } } : {}),
        // D-MR-1 attempt 2 (failed SR1): squat stepping rule only behind a test switch, experimental engine only.
        // (The options are typed by the Original engine, which has no plantedFeet.)
        ...(routed && def.id === "squat" && steppingTestSwitch() ? ({ overrides: { reps: { plantedFeet: STEPPING_TEST_LIMIT } } } as object) : {}),
      });
      coach.current = makeCoach();
      setStart.current = 0;
    },
    [def, holdSeconds],
  );

  // Put the finished rounds together into one result.
  const finish = useCallback(
    async (status: "done" | "stopped") => {
      if (finished.current) return;
      finished.current = true;
      endedWell.current = status === "done";
      if (tracker.current) results.current.push({ r: tracker.current.finish(), side: rounds[live.current.round] ?? null });
      tracker.current = null;
      const setOf = (t: number) => windows.current.find((w) => t >= w.start - 200 && t <= w.end + 200)?.set ?? windows.current.at(-1)?.set ?? 1;
      const reps = results.current.flatMap(({ r }) =>
        r.reps.map((x) => ({
          set: setOf(x.startMs),
          side: x.side,
          startMs: Math.max(0, Math.round(track.current.rel(x.startMs))),
          endMs: Math.max(0, Math.round(track.current.rel(x.endMs))),
          peak: Math.round(x.peak * 10) / 10,
          progress: Math.round(x.progress * 100) / 100,
          full: x.full,
          heldMs: Math.round(x.heldMs),
          faults: x.faults,
          quality: Math.round(x.quality),
          // Phase 3 IN1/IN4: the experimental engine's per-rep analysis, saved for the clinician report (marked
          // experimental there). Original-engine reps have none, so nothing is added for them.
          ...savedAnalysis(x),
        })),
      );
      const holds = results.current.flatMap(({ r }) =>
        r.holds.map((h) => ({
          set: setOf(h.startMs),
          side: h.side,
          startMs: Math.max(0, Math.round(track.current.rel(h.startMs))),
          endMs: Math.max(0, Math.round(track.current.rel(h.endMs))),
          seconds: h.seconds,
          completed: h.completed,
          best: Math.round(h.best * 10) / 10,
          faults: h.faults,
          quality: Math.round(h.quality),
        })),
      );
      const faultCounts: Record<string, number> = {};
      for (const { r } of results.current) for (const [k, n] of Object.entries(r.faultCounts)) faultCounts[k] = (faultCounts[k] ?? 0) + n;
      // Best range across both sides: the one furthest toward the target.
      const goal = def.reps?.target ?? def.hold?.threshold ?? 0;
      const rest = def.reps?.rest ?? 0;
      const bests = results.current.flatMap(({ r }) => Object.values(r.best)).filter((v): v is number => typeof v === "number");
      const best = bests.length ? (goal < rest ? Math.min(...bests) : Math.max(...bests)) : null;
      const qs = [...reps.map((r) => r.quality), ...holds.map((h) => h.quality)];
      // Fix 2.2 / FA2 (experimental engine; Original reps never carry `unassessed`): if a form check could not be assessed
      // in a counted rep, no form score is claimed (the report shows "–").
      const unassessed = results.current.some(({ r }) => r.reps.some((x) => ((x as { unassessed?: string[] }).unassessed ?? []).length > 0));
      const vis = results.current.map(({ r }) => r.visibleRatio);
      const blob = await recorder.current.stop();
      // Stopped early: silence. Finished: let the last number and "Well done" play out.
      if (!endedWell.current) stopSpeaking();
      onFinish({
        result: {
          mode: "camera",
          status,
          setsDone: windows.current.filter((w) => w.end > 0).length,
          repsFull: reps.filter((r) => r.full).length,
          repsPartial: reps.filter((r) => !r.full).length,
          holdsDone: holds.filter((h) => h.completed).length,
          best: best === null ? null : Math.round(best * 10) / 10,
          quality: qs.length && !unassessed ? Math.round(qs.reduce((a, b) => a + b, 0) / qs.length) : null,
          reps,
          holds,
          faultCounts,
          visibleRatio: vis.length ? Math.round((vis.reduce((a, b) => a + b, 0) / vis.length) * 100) / 100 : null,
          videoOnPhone: !!blob,
          durationSeconds: Math.round((Date.now() - startedAt.current) / 1000),
          track: track.current.encode(),
          capture: {
            engine: engine.choice,
            engineVersion: engine.version,
            appBuild: APP_BUILD,
            trackingLosses: lostCount.current,
            lostSeconds: Math.round((lostMs.current + (lostSince.current !== null ? performance.now() - lostSince.current : 0)) / 100) / 10,
            cameraFallback: null,
          },
        },
        video: blob ? { blob, outline: recorder.current.outline, mirrored: facing === "user" } : null,
      });
    },
    [def, facing, onFinish, rounds, engine],
  );

  /** What to say now that this set has reached its count. */
  const planSetEnd = () => {
    const { round: r, set: s } = live.current;
    const lastSet = s >= item.sets;
    const final = lastSet && r >= rounds.length - 1;
    const went = def.kind === "reps" ? tally.current.result(perSet, def.laterality === "alternating") : { verdict: "unchecked" as const, good: 0 };
    const perfectSoFar = allPerfect.current && went.verdict === "perfect";
    const spoken = setEndLines(
      {
        ...went,
        perSet,
        final,
        totalSets: item.sets * rounds.length,
        allPerfect: perfectSoFar,
        restSeconds: item.restSeconds,
        nextSide: lastSet && !final ? rounds[r + 1] : null,
        done: def.kind === "reps" ? W("Well done. Exercise complete.", "बहुत बढ़िया। एक्सरसाइज़ पूरी हो गई।") : W("Hold complete. Well done.", "होल्ड पूरा। बहुत बढ़िया।"),
      },
      clipFor,
    );
    return { ...spoken, lastSet, final, perfectSoFar };
  };

  // A set is done: rest, move to the next side, or finish.
  const endSet = useCallback(
    (now: number) => {
      const w = windows.current.at(-1);
      if (w) w.end = now;
      const { round: r } = live.current;
      const { lines, replacesCount, lastSet, final, perfectSoFar } = planSetEnd();
      allPerfect.current = perfectSoFar;
      // Nothing left over from the set (e.g. the last number) is said after the set's own lines.
      coach.current.clear();
      // "Ten! Perfect set!" takes the place of the number 10, so it is said at once.
      lines.forEach((line, i) => {
        if (i === 0 && replacesCount && live.current.voiceOn) speakNow(line, live.current.lang);
        else say(line);
      });
      if (final) {
        void finish("done");
        return;
      }
      if (lastSet && tracker.current) {
        results.current.push({ r: tracker.current.finish(), side: rounds[r] ?? null });
        tracker.current = null;
      }
      setRestLeft(item.restSeconds);
      setPhase("rest");
    },
    // planSetEnd reads the same props and refs as listed here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [def, finish, item.restSeconds, item.sets, perSet, rounds, say],
  );

  const startNextSet = useCallback(() => {
    const { round: r, set: s } = live.current;
    const lastSet = s >= item.sets;
    const nr = lastSet ? r + 1 : r;
    const ns = lastSet ? 1 : s + 1;
    if (lastSet) newTracker(rounds[nr]);
    else if (tracker.current) {
      setStart.current = countOf(def, tracker.current.snapshot());
      // Every set starts with its own first rep, which learns the range (28 Dec 2026).
      (tracker.current as { relearnRange?: () => void }).relearnRange?.();
    }
    windows.current.push({ set: globalSet(nr, ns), side: rounds[nr] ?? null, start: performance.now(), end: 0 });
    setRound(nr);
    setSet(ns);
    setPhase("live");
    // Counting starts again from 1 in every set, so the coach must announce 1, 2, 3… again.
    coach.current.clear();
    tally.current = new SetTally();
    const nextSide = rounds[nr];
    const sideNow = lastSet && nextSide ? sideNext(def.id, nextSide) : null;
    say(
      lastSet && nextSide
        ? orOld(sideNow && W(`${sideNow.en} Begin.`, `${sideNow.hi} शुरू कीजिए।`), W(`Now the ${SIDE_WORD[nextSide].en}. Begin.`, `अब ${SIDE_LABEL[nextSide].hi}। शुरू कीजिए।`), live.current.lang)
        : W("Next set. Begin.", "अगला सेट। शुरू कीजिए।"),
    );
    nearShown.current = 0;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [def, item.sets, newTracker, rounds, say]);

  // Rest countdown. It must depend only on the phase and the seconds left: the camera redraws this screen several
  // times a second, and anything else in the list restarted the one-second timer before it could fire, so the
  // countdown stuck on phones (found 11 Dec 2026).
  const startNextSetRef = useRef(startNextSet);
  startNextSetRef.current = startNextSet;
  useEffect(() => {
    if (phase !== "rest" || paused) return;
    if (restLeft <= 0) {
      startNextSetRef.current();
      return;
    }
    const id = setTimeout(() => setRestLeft((v) => v - 1), 1000);
    return () => clearTimeout(id);
  }, [phase, restLeft, paused]);

  const onFrame = useCallback(
    (frame: PoseFrame | null, display?: PoseFrame | null, raw?: PoseFrame | null) => {
      const video = camera.videoRef.current;
      if (!video || finished.current) return;
      const now = performance.now();
      lastCall.current = now;
      if (now - lightAt.current > 1000 && video.videoWidth) {
        lightAt.current = now;
        const l = lightOf(video, (lightCanvas.current ??= document.createElement("canvas")));
        coveredRef.current = l === "covered";
        setLight(l);
      }
      // A covered lens is treated as no picture: nothing is counted from it and nothing old is drawn.
      if (coveredRef.current) {
        frame = null;
        display = null;
      }
      if (frame) {
        const nose = (display ?? frame).image[0];
        const high = !!nose && (nose.visibility ?? 1) > 0.5 && nose.y < 0.18;
        if (high !== headHighRef.current) {
          headHighRef.current = high;
          setHeadHigh(high);
        }
        if (lostSince.current !== null) {
          lostMs.current += now - lostSince.current;
          lostSince.current = null;
          diagEvent("lost", false);
          if (coach.current instanceof RoutedCoach) coach.current.framingRestored("tracking");
        }
        lastSeen.current = now;
        setSeen(true);
        track.current.add(frame);
        recorder.current.mark(frame.image);
        const tr = tracker.current;
        const counting = !!tr && live.current.phase === "live" && levelOkRef.current && !pausedRef.current;
        if (counting !== diagCounting.current) {
          diagCounting.current = counting;
          diagEvent("counting", counting);
        }
        if (tr && counting) {
          const events = tr.update(frame);
          // Snapshot is a derived read of the tracker, not a live mutable object.
          const s = tr.snapshot();
          const inSet = () => countOf(def, s) - setStart.current;
          // Fix 2.2 + D-FB-1 (experimental engine only): the coach says what is out of frame and which way to move, before
          // any technique line (RoutedCoach.hear). Recorded here for the diagnostics.
          coach.current.hear(events, now, inSet, def.faults);
          const previousFlawed = tally.current.lastFlawed;
          for (const e of events) {
            if (e.type === "rep") tally.current.rep(e.rep as Parameters<SetTally["rep"]>[0]);
            else if (e.type === "partial") tally.current.partial();
          }
          // A counted rep says its number at once (it replaced the rep beep on 5 Dec 2026), before
          // the set's closing lines below, which then follow the last number.
          const n = coach.current.takeCount();
          if (n !== null && live.current.voiceOn && !(n >= perSet && planSetEnd().replacesCount)) {
            const [first, ...after] = countLines(n, perSet, clipFor);
            speakNow(first!, live.current.lang);
            const push = encouragement({ n, perSet, encourage, clean: !tally.current.lastFlawed, previousFlawed, saidBetter: tally.current.saidBetter }, clipFor);
            if (push) {
              tally.current.saidBetter = true;
              after.push(push);
            }
            for (const line of after) say(line);
          }
          if (framingText) {
            for (const e of events as { type: string; ok?: boolean; issue?: FramingIssue | null }[]) {
              if ((e.type === "placement" && !e.ok && e.issue) || (e.type === "framing" && e.issue)) diagEvent("framing", `${e.issue!.edges.join("+")}:${e.issue!.missing.join(",")}`);
            }
          }
          const L = live.current.lang;
          for (const e of events) {
            // Each meaning has its own sound; words only come after the rep (see VoiceCoach).
            // With the voice on, the spoken number is the rep sound; the beep is only for voice off.
            const sound = VoiceCoach.soundFor(e);
            // In place / out of place (the project head, 28 Dec 2026): a short soft sound once each time, only with the sound on,
            // never over the voice. The rep beep stays for when the voice is off, as approved.
            if (sound === "in" || sound === "out") {
              if (live.current.voiceOn) placeSound(sound);
            } else if (sound && !(sound === "rep" && live.current.voiceOn)) playSound(sound);
            if (e.type === "rep" && e.rep.full && e.rep.side) sideDone.current[e.rep.side]++;
            // A rep with a form note still counts (project head, 17 Dec 2026): it is added to "need a correction", and
            // its card says "Counted." (the card is made here if the slip was only seen at the end of the rep).
            if (e.type === "rep") repLog.current.push({ side: e.rep.side, full: e.rep.full, faults: e.rep.faults });
            if (e.type === "rep" && e.rep.faults.length) {
              const rule = def.faults.find((f) => f.id === e.rep.faults[0]);
              const shown = wrongRef.current;
              if (shown && e.rep.faults.includes(shown.rule.id)) {
                const next = { ...shown, counted: true };
                wrongRef.current = next;
                setWrong(next);
              } else if (rule) {
                const next = { rule, joints: [], picture: null, at: now, counted: true };
                wrongRef.current = next;
                setWrong(next);
              }
            }
            if (e.type === "hold-complete" && e.hold.side) sideDone.current[e.hold.side]++;
            // D-FB-1 (experimental): no form replay or form cue while the person is out of place.
            if (e.type === "fault" && coach.current instanceof RoutedCoach && coach.current.heldForFraming) {
              diagEvent("speech", { stage: "suppressed", kind: "tip", text: e.fault.cue.en, reason: "form fix: out of place" });
            } else if (e.type === "fault") {
              // Show where it is going wrong while the movement is still happening; say the cue once (voice gate).
              const sides: Side[] = e.side ? [e.side] : ["left", "right"];
              const joints = [...new Set(sides.flatMap((s) => e.fault.uses?.(s) ?? []))];
              const shown = joints.length ? joints : focus;
              const last = wrongRef.current;
              const same = last?.rule.id === e.fault.id;
              const next = { rule: e.fault, joints: shown, picture: same ? last.picture : snapHighlight(video, frame, shown, facing === "user"), at: now };
              wrongRef.current = next;
              setWrong(next);
              // What is wrong and how to fix it is said at most twice a set (the user, 28 Dec 2026): the coach's tip after the rep is
              // the spoken one (TIP_PER_SET), so nothing is said here; the card shows what is wrong and what to do each time.
            }
            if (e.type === "placement" || e.type === "rep" || e.type === "partial") diagEvent(e.type, e.type === "placement" ? e.ok : e.rep.full);
            // Phase 3: per-rep analysis (experimental engine) and wrong-arm movements, for replay and review (diagnostics only).
            // (Events are typed by the Original engine; the experimental fields are read without changing its types.)
            const x = e as unknown as { type: string; rep?: { index: number; side: string | null; startMs: number; endMs: number; analysis?: object } };
            if ((x.type === "rep" || x.type === "partial") && x.rep?.analysis) diagEvent("rep-analysis", { index: x.rep.index, side: x.rep.side, start: x.rep.startMs, end: x.rep.endMs, ...x.rep.analysis });
            if (x.type === "wrong-side") diagEvent("wrong-side", x);
            if (e.type === "placement" && e.ok) setEverPlaced(true);
            // On screen: the same one line the voice says after a rep, never tips during it.
            let text: string | null = null;
            if (e.type === "partial") {
              // Only the "reached the range but did not hold the top" case is left (the head, 18 Dec: from half of the range a rep
              // counts, under half is ignored with no message).
              if (e.cue === HOLD_CUE) text = L === "en" ? "Stay up there for a moment, you're doing well." : "ऊपर एक पल रुकिए, आप अच्छा कर रहे हैं।";
            } else if (e.type === "rep" && e.rep.faults.length) {
              text = def.faults.find((f) => f.id === e.rep.faults[0])?.cue[L] ?? null;
            } else if (e.type === "rep" && (e.rep as { shortOfRange?: boolean }).shortOfRange) {
              // Counted, but it did not go all the way (the head, 18 Dec): same words as the voice, at most twice a set.
              if (nearShown.current < 2) {
                nearShown.current++;
                text = L === "en" ? "That one didn't go all the way, but I've counted it." : "यह पूरा तो नहीं गया, पर मैंने इसे गिन लिया है।";
              }
            } else if (x.type === "range-start") {
              // The first rep learns the person's range and is not counted (the user, 28 Dec 2026): the coach's own words.
              text = RANGE_FIRST[L];
            } else if (x.type === "range-set") {
              // A normal rep that replaced a small range is just counted: nothing to say.
              const set = x as { remaining?: number; revised?: boolean };
              if (!set.revised) text = (set.remaining ?? 0) > 0 ? RANGE_OTHER_SIDE[L] : RANGE_NOW_COUNT[L];
            } else if (x.type === "range-retry") {
              // Nothing moved at all: the first line again; a small or off-form try: once more.
              text = (x as { reason?: string }).reason === "waiting" ? RANGE_FIRST[L] : RANGE_AGAIN[L];
            } else if (x.type === "uncertain") {
              // The experimental engine could not judge an attempt (D-146): say so kindly, on screen only (no clip).
              text = L === "en" ? "I couldn't be sure about that one, no worries, keep going." : "इस बार मैं पक्का नहीं देख पाया, कोई बात नहीं, आगे बढ़िए।";
            }
            // The card already says it: no second copy under the count.
            if (text && text !== wrongRef.current?.rule.cue[L] && now - (tipShownAt.current.get(text) ?? -Infinity) >= 2000) {
              tipShownAt.current.set(text, now);
              // The first-rep lines are the only guidance until their clips exist: they stay a little longer.
              setTip({ text, at: now, ms: x.type.startsWith("range-") ? 6000 : 3500 });
            }
          }
          diagTrack(s.status, s.progress, s.reps.total);
          poseState.current = s.activeFaults.length ? "fault" : s.status === "active" || s.status === "holding" ? "good" : "idle";
          if (inSet() >= perSet) {
            setSnap(s);
            endSet(now);
          } else if (now - lastUi.current > 100) {
            lastUi.current = now;
            setSnap(s);
          }
        }
      } else if (now - lastSeen.current > 1500) {
        if (lostSince.current === null) {
          lostSince.current = lastSeen.current;
          lostCount.current++;
          diagEvent("lost", true);
        }
        // A phone lying flat or tipped sees nobody: say how to stand the phone up first, never "step into view" (phone test, 27 Dec).
        const lostLine = !levelOkRef.current
          ? (levelHintRef.current && levelHintRef.current !== "stand-up" ? LEVEL_WORDS[levelHintRef.current] : W("Stand the phone upright.", "फ़ोन को सीधा खड़ा कीजिए।"))
          : W("I can't see you. Step into the camera view.", "आप नहीं दिख रहे। कैमरे के सामने आइए।");
        if (coach.current instanceof RoutedCoach) coach.current.framing(lostLine, now, "tracking");
        else coach.current.offer("setup", lostLine, now);
        setSeen(false);
      }
      const cue = coach.current.take(now, live.current.voiceOn && isSpeaking());
      // Camera sprint D (experimental coach only): a rep count is not held back by the voice gap (reps 2-4 s apart lost every
      // other number). It is still never said over a playing line, and the coach drops it if it waited too long.
      if (cue) sayInSet(cue.text, now, inSetPriority(cue, coach.current instanceof RoutedCoach));
      // Nothing is drawn on the body but the part that is going wrong (no tracking lines, project head, 12 Dec).
      if (canvas.current) {
        // Practice shows the lines on the body (the project head, 28 Dec 2026); the session shows only the part going wrong.
        if (practice) drawPose(canvas.current, video, display ?? frame, { mirror: facing === "user", focus, state: poseState.current });
        else drawHighlight(canvas.current, video, display ?? frame, { mirror: facing === "user", joints: wrongRef.current?.joints ?? [] });
      }
    },
    // `camera` is created just below; only its stable video ref is read here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [def, endSet, encourage, facing, perSet, routed],
  );
  const camera = useCamera(onFrame, engine);
  const focus = [...new Set(def.required("left").concat(def.required("right")))];

  // Start: camera on, recording, first set.
  useEffect(() => {
    newTracker(rounds[0]);
    windows.current = [{ set: 1, side: rounds[0] ?? null, start: performance.now(), end: 0 }];
    let active = true;
    void camera.start(facing).then(() => {
      if (!active || finished.current) return;
      const stream = camera.videoRef.current?.srcObject;
      if (!practice) recorder.current.start(stream instanceof MediaStream && stream.active ? stream : null);
    });
    say(
      rounds[0]
        ? orOld(
            (() => {
              const l = sideStart(def.id, rounds[0]);
              return l && W(`${l.en} Get into position.`, `${l.hi} पोज़िशन में आइए।`);
            })(),
            W(`Start with the ${SIDE_WORD[rounds[0]].en}. Get into position.`, rounds[0] === "left" ? "लेफ़्ट साइड से शुरू कीजिए। पोज़िशन में आइए।" : "राइट साइड से शुरू कीजिए। पोज़िशन में आइए।"),
            lang,
          )
        : W("Get into position.", "अपनी पोज़िशन में आइए।"),
    );
    return () => {
      active = false;
      recorder.current.discard();
      camera.stop();
      if (!endedWell.current) stopSpeaking();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const finishRef = useRef(finish);
  finishRef.current = finish;

  // No new picture for 1.5 s (a frozen camera): clear the drawn part and the card, and show "Step into view".
  useEffect(() => {
    if (camera.status !== "running") return;
    const id = setInterval(() => {
      if (performance.now() - lastCall.current < 1500) return;
      setSeen(false);
      if (wrongRef.current) {
        wrongRef.current = null;
        setWrong(null);
      }
      const v = camera.videoRef.current;
      if (canvas.current && v) drawHighlight(canvas.current, v, null, { mirror: facing === "user", joints: [] });
    }, 500);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera.status, facing]);

  // Pain reported while the exercise runs: never ask for a second first rep (28 Dec 2026).
  useEffect(() => onExercisePain(() => (tracker.current as { endRangeTries?: () => void } | null)?.endRangeTries?.()), []);

  // What Kynex can do while the camera is up.
  useEffect(
    () =>
      onExerciseVoice((action) => {
        if (action === "pause") setPaused(true);
        else if (action === "resume") setPaused(false);
        else if (action === "skip_rest") {
          if (live.current.phase !== "rest") return false;
          setPaused(false);
          setRestLeft(0);
        } else if (action === "stop") void finishRef.current("stopped");
        return true;
      }),
    [],
  );

  // The phone's Back gesture during an exercise = Stop, so what was done is saved
  // (on 23 Nov a Back gesture lost a back-extension attempt).
  useEffect(() => {
    // One extra history entry per exercise. It is left in place afterwards (popping it here
    // would race with a quick re-mount); a later Back on it simply does nothing.
    if (!(history.state as { kynexRun?: boolean } | null)?.kynexRun) history.pushState({ kynexRun: true }, "");
    const onBack = () => {
      if (!(history.state as { kynexRun?: boolean } | null)?.kynexRun) void finishRef.current("stopped");
    };
    window.addEventListener("popstate", onBack);
    return () => window.removeEventListener("popstate", onBack);
  }, []);

  // Keep the screen awake (the phone locked mid-exercise on 23 Nov). The browser drops the
  // lock whenever the page is hidden, so ask again when it comes back.
  useEffect(() => {
    if (camera.status !== "running" || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let active = true;
    let pending = false;
    const ask = () => {
      if (!active || pending || (lock && !lock.released) || document.visibilityState !== "visible") return;
      pending = true;
      void navigator.wakeLock.request("screen").then((l) => {
        if (!active || document.visibilityState !== "visible") void l.release().catch(() => {});
        else lock = l;
      }, () => {}).finally(() => { pending = false; });
    };
    ask();
    document.addEventListener("visibilitychange", ask);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", ask);
      void lock?.release().catch(() => {});
    };
  }, [camera.status]);

  // A phone knocked or picked up after it was level: pause until it is back.
  useEffect(() => {
    if (!level.everOk) return;
    const change = moveWatch.current.update(phone.reading, performance.now());
    if (change === "moved") {
      setLevel({ everOk: true, moved: true });
      stopSpeaking();
      say(W("Your phone has moved. Stand it upright again.", "आपका फ़ोन हिल गया है। उसे फिर से सीधा खड़ा कीजिए।"));
    } else if (change === "settled") {
      setLevel({ everOk: true, moved: false });
      say(W("Good. Carrying on.", "बहुत बढ़िया, चलिए आगे बढ़ते हैं।"));
    }
  }, [phone.reading, level.everOk, say]);

  const s = snap;
  const count = s ? Math.max(0, countOf(def, s) - setStart.current) : 0;
  const showTip = tip && performance.now() - tip.at < (tip.ms ?? 3500) ? tip.text : null;
  const side = rounds[round];
  const placed = s?.placed ?? false;
  // Fix 2.2: the experimental engine says why the person is not in place.
  const framingIssue = (s as { framing?: FramingIssue | null } | null)?.framing ?? null;
  const framingHint = framingText && framingIssue ? framingText(framingIssue)[lang] : undefined;
  const holdLeft = Math.max(0, holdSeconds - Math.floor(s?.holdSeconds ?? 0));

  const ready = placed && levelOk && seen;
  const running = camera.status === "running";
  // The top bar: the phone's level and which way to move it. Without a sensor it says whether the person is in view.
  const barOk = noSensor ? placed && seen : levelOk;
  const barText = noSensor
    ? placed && seen
      ? lang === "en" ? "You're in view ✓" : "आप दिख रहे हैं ✓"
      : lang === "en" ? "Step into view" : "कैमरे के सामने आइए"
    : levelOk
      ? lang === "en" ? "Phone level ✓" : "फ़ोन सीधा है ✓"
      : phone.hint
        ? LEVEL_WORDS[phone.hint][lang]
        : phone.state === "waiting"
          ? lang === "en" ? "Checking the phone…" : "फ़ोन जाँच रहे हैं…"
          : lang === "en" ? "Hold it there…" : "वहीं रखिए…";
  // "Perfect. Stay there." for a moment the first time the person and the phone are right.
  const [justReady, setJustReady] = useState(false);
  const wasReady = useRef(false);
  useEffect(() => {
    if (!ready || wasReady.current) return;
    wasReady.current = true;
    setJustReady(true);
    // A left-and-right exercise: which way first, said once now (silent until its Fola clip exists; the words show on screen).
    if (def.laterality === "alternating" && def.kind === "reps") say(bothWays(def.id));
    const id = setTimeout(() => setJustReady(false), def.laterality === "alternating" ? 4500 : 2500);
    return () => clearTimeout(id);
  }, [ready]);
  // What the counter says is not yet right ("You're a little far from the phone…", "Could you turn a little sideways…"), no metres.
  const placeReason = (s as { place?: { reason?: Parameters<typeof placeText>[0] | null } } | null)?.place?.reason ?? null;
  const placeHint = placeReason ? placeText(placeReason, framingIssue)[lang] : undefined;
  // One short line while lining up: never a distance (the project head, 28 Dec 2026). The phone first, then what the
  // camera says is missing ("Could you step back a little?"), then "Step into view".
  const liningUp = running && phase === "live" && !level.moved && !ready;
  const hint = !levelOk
    ? lang === "en" ? "First, stand the phone upright." : "पहले फ़ोन को सीधा खड़ा कीजिए।"
    : placeHint ?? framingHint ?? (!placed || !seen ? (everPlaced ? (lang === "en" ? "Step back into view" : "कैमरे के सामने वापस आइए") : lang === "en" ? "Step into view" : "कैमरे के सामने आइए") : null);
  const lightHint =
    light === "covered"
      ? lang === "en" ? "I can't see the camera picture. Is the lens covered?" : "कैमरे की तस्वीर नहीं दिख रही। क्या लेंस ढका है?"
      : light === "dark"
      ? lang === "en" ? "A little dark. Turn on a light." : "रोशनी कम है। लाइट जला लीजिए।"
      : light === "backlit"
        ? lang === "en" ? "Too bright behind you. Turn a little." : "पीछे से तेज़ रोशनी है। थोड़ा मुड़ जाइए।"
        : null;
  const subLine = [
    side ? sideLabel(def.id, side)[lang] : def.kind === "reps" ? (lang === "en" ? `${perSet} reps` : `${perSet} बार`) : lang === "en" ? `${holdSeconds} seconds` : `${holdSeconds} सेकंड`,
    item.sets > 1 ? (lang === "en" ? `set ${set} of ${item.sets}` : `सेट ${set} / ${item.sets}`) : null,
  ]
    .filter(Boolean)
    .join(" · ");
  // A left-and-right exercise (neck rotation...): a turn one way is half a rep. The circle has two halves; the number goes
  // up when both are done (project head, 17 Dec 2026).
  const isAlt = def.laterality === "alternating" && def.kind === "reps";
  const halves = isAlt && s ? halvesOf(s.reps.fullLeft, s.reps.fullRight) : null;
  const need = repTally(repLog.current, isAlt).flawed;
  const [flash, setFlash] = useState(false);
  const lastCount = useRef(0);
  useEffect(() => {
    if (isAlt && count > lastCount.current) {
      lastCount.current = count;
      setFlash(true);
      const id = setTimeout(() => setFlash(false), 900);
      return () => clearTimeout(id);
    }
    lastCount.current = count;
  }, [count, isAlt]);
  const shownHalves = flash ? { left: true, right: true, next: null } : halves;
  const prompt = halves?.next && !flash ? halfPrompt(def.id, halves.next, lang) : null;
  const rangeSmall = !!(s as { rangeSmall?: boolean } | null)?.rangeSmall;
  const statusAmber = need > 0;
  const statusLine =
    need > 0
      ? lang === "en" ? (need === 1 ? "1 needs a correction" : `${need} need a correction`) : `${need} में सुधार चाहिए`
      : placed && s?.status === "calibrating"
        ? lang === "en" ? "Hold still…" : "हिलिए मत…"
        : rangeSmall
          ? lang === "en" ? "Small movement" : "छोटी मूवमेंट"
          : rounds.length > 1
            ? rounds.map((sd) => `${sd === "left" ? (lang === "en" ? "L" : "लेफ़्ट") : lang === "en" ? "R" : "राइट"} ${Math.min(perSet * item.sets, sideDone.current[sd!])}/${perSet * item.sets}`).join("   ")
            : null;
  const message = liningUp
    ? (lightHint ?? hint)
    : justReady && count === 0
      ? `${lang === "en" ? "Perfect. Stay there." : "बहुत बढ़िया। वहीं रहिए।"}${isAlt ? ` ${bothWays(def.id)[lang]}` : ""}`
      : prompt ?? showTip ?? (!seen ? (lang === "en" ? "Step into view" : "कैमरे के सामने आइए") : null);
  const camBig = stage === "cam";
  const swapStage = () => setStage((v) => (v === "cam" ? "tut" : "cam"));

  return (
    <main data-engine={engine.choice} className="fixed inset-0 z-20 flex flex-col bg-black text-white">
      {/* The whole camera picture, never zoomed or trimmed, with a soft copy of itself around it.
          One bar on top; fog on the edges (amber while lining up, green when ready).
          The camera and the tutorial are two panels that are always on screen: tapping the small one swaps them. */}
      <div className={`nx-stage relative min-h-0 flex-1 overflow-hidden ${camBig ? "cam-big" : "tut-big"} ${phase === "rest" ? "resting" : ""}`}>
        <div
          className={`nx-lay lay-cam ${camBig ? "big" : "sml"}`}
          onClick={camBig ? undefined : swapStage}
          role={camBig ? undefined : "button"}
          tabIndex={camBig ? undefined : 0}
          onKeyDown={camBig ? undefined : (e) => (e.key === "Enter" || e.key === " ") && swapStage()}
          aria-label={camBig ? undefined : lang === "en" ? "Show my camera large" : "मेरा कैमरा बड़ा करें"}
        >
          {running && <SideBlur video={camera.videoRef} mirror={facing === "user"} />}
          <video ref={camera.videoRef} className={`absolute inset-0 size-full object-contain ${facing === "user" ? "-scale-x-100" : ""}`} playsInline muted aria-label="Camera preview" />
          <canvas ref={canvas} className="pointer-events-none absolute inset-0 size-full" aria-hidden />
          {!camBig && <span className="nx-swapmark" aria-hidden>⤢<em className="nx-swaplbl">{lang === "en" ? "Swap" : "बदलें"}</em></span>}
        </div>
        <div
          className={`nx-lay lay-tut ${camBig ? "sml" : "big"}`}
          onClick={camBig ? swapStage : undefined}
          role={camBig ? "button" : undefined}
          tabIndex={camBig ? 0 : undefined}
          onKeyDown={camBig ? (e) => (e.key === "Enter" || e.key === " ") && swapStage() : undefined}
          aria-label={camBig ? (lang === "en" ? "Watch the exercise large" : "एक्सरसाइज़ बड़ी करके देखें") : undefined}
        >
          <Tutorial exerciseId={def.id} lang={lang} />
          {camBig && <span className="nx-swapmark" aria-hidden>⤢<em className="nx-swaplbl">{lang === "en" ? "Swap" : "बदलें"}</em></span>}
        </div>
        {running && phase === "live" && <div className={`nx-fog ${ready && !level.moved ? "beat" : "wait"}`} aria-hidden />}
        <div className={`nx-sbar ${barOk ? "ok" : ""}`}>
          <button type="button" className="nx-cbtn stop" onClick={() => void finish("stopped")} aria-label={lang === "en" ? "Stop" : "रोकें"}>
            <NIco name="close" />
          </button>
          <div className="nx-lvl" role="status">
            {!noSensor && (
              <i className={`nx-bub ${levelOk ? "ok" : ""}`} aria-hidden>
                <b style={levelOk ? undefined : { transform: `translate(${phone.bubble.x * 12}px, ${phone.bubble.y * 12}px)` }} />
              </i>
            )}
            <span>{barText}</span>
          </div>
          <button type="button" className={`nx-cbtn ${voiceOn ? "" : "off"}`} aria-pressed={voiceOn} onClick={() => setVoiceOn(!voiceOn)} aria-label={voiceOn ? (lang === "en" ? "Voice on" : "आवाज़ चालू") : lang === "en" ? "Voice off" : "आवाज़ बंद"}>
            <NIco name="sound" />
          </button>
        </div>
        {/* One row under the top bar (approved 28 Dec 2026): the name and the reps or the side on the left, the count on the right;
            under it (beside it on a computer) one short message that goes once it has been said. It turns see-through when the
            person's head is near the top of the picture, so it never covers them. */}
        {running && phase === "live" && (
          <div className={`nx-top2 ${headHigh ? "thin" : ""}`}>
            <div className={`nx-info ${message ? "has-msg" : ""}`} role="status">
              <b>{def.name[lang]}</b>
              <span>{subLine}</span>
              {/* On a phone the message sits inside this box, in place of the key and the status line, so it never reaches down
                  to the person's head; on a computer it sits beside the row. */}
              {message && <strong className="nx-msg-in">{message}</strong>}
              {practice && <i className="nx-ptag">{lang === "en" ? "Practice · not saved" : "प्रैक्टिस · सेव नहीं होगा"}</i>}
              {statusLine && <em className={statusAmber ? "amber" : ""}>{statusLine}</em>}
              {isAlt && shownHalves && !liningUp && (
                <span className="nx-halves">
                  {(["left", "right"] as const).map((sd) => (
                    <i key={sd} className={shownHalves[sd] ? "done" : shownHalves.next === sd ? "now" : ""}>
                      {shownHalves[sd] && <NIco name="check" />}
                      {sd === "left" ? (lang === "en" ? "Left" : "लेफ़्ट") : lang === "en" ? "Right" : "राइट"}
                    </i>
                  ))}
                </span>
              )}
              {practice && (
                <span className="nx-key" aria-hidden>
                  {/* Each dot stays with its words (a line break never splits them). */}
                  <b>
                    <i className="g" />
                    {lang === "en" ? "Moving well" : "सही चल रहा है"}
                  </b>
                  <b>
                    <i className="o" />
                    {lang === "en" ? "Check the tip" : "सुझाव देखिए"}
                  </b>
                  <b>
                    <i className="w" />
                    {lang === "en" ? "Getting ready" : "तैयारी"}
                  </b>
                </span>
              )}
            </div>
            {!liningUp && !(justReady && count === 0) && (
              <div key={count} className={`nx-cnt ${count > 0 ? "sw" : ""}`} aria-live="polite" role={def.kind === "reps" ? undefined : "timer"}>
                {isAlt && shownHalves && (
                  <svg className="nx-ring2" viewBox="0 0 92 92" aria-hidden>
                    <path className={shownHalves.left ? "on" : ""} d="M46 7A39 39 0 0 0 46 85" />
                    <path className={shownHalves.right ? "on" : ""} d="M46 7A39 39 0 0 1 46 85" />
                  </svg>
                )}
                {def.kind === "reps" ? (
                  <span>{`${count}/${perSet}`}</span>
                ) : (
                  <span className="nx-hold">
                    {holdLeft}
                    <small>{lang === "en" ? "seconds" : "सेकंड"}</small>
                  </span>
                )}
              </div>
            )}
            {message && (
              <p className="nx-msg2" role="status">
                <span>{message}</span>
              </p>
            )}
          </div>
        )}
        {level.moved && phase === "live" && <PhoneMoved lang={lang} />}
        {camera.status === "loading" && <p className="absolute inset-0 grid place-items-center text-white/80">{lang === "en" ? "Starting camera…" : "कैमरा शुरू हो रहा है…"}</p>}
        {camera.error && (
          <div className="absolute inset-0 z-[7] grid place-items-center p-6 text-center">
            <div>
              <p className="font-medium">{camera.error}</p>
              {onManual && (
                <button type="button" onClick={() => onManual(camera.error)} className="mt-3 rounded-full bg-white px-5 py-3 font-semibold text-brand-900">
                  {lang === "en" ? "Count by tapping instead" : "इसके बजाय टैप करके गिनें"}
                </button>
              )}
            </div>
          </div>
        )}
        {/* Rest: a bar along the bottom that fills as the rest the physio set runs down. Tap it to end the rest early. */}
        {phase === "rest" && (
          <button type="button" className="nx-restbar" onClick={() => setRestLeft(0)} aria-label={lang === "en" ? `Rest, ${restLeft} seconds left. Tap to skip.` : `आराम, ${restLeft} सेकंड बाकी। छोड़ने के लिए टैप करें।`}>
            <i style={{ width: `${((item.restSeconds - restLeft) / Math.max(1, item.restSeconds)) * 100}%` }} />
            <div>
              <b>{lang === "en" ? "Rest" : "आराम"}</b>
              <small>{lang === "en" ? `${item.restSeconds} seconds · set by your physio` : `${item.restSeconds} सेकंड · आपके फ़िज़ियो ने तय किया`}</small>
            </div>
            <span>{restLeft}</span>
          </button>
        )}
        {/* Kynex is on the camera screen once the patient is in place and during rest, never while lining up. */}
        {running && (ready || phase === "rest") && (
          <KynexAI
            compact
            lang={lang}
            line={paused ? (lang === "en" ? 'Paused. Say "carry on" when you are ready.' : 'रुका हुआ है। तैयार हों तो "आगे बढ़ो" कहिए।') : null}
          />
        )}
        {paused && (
          <button type="button" className="nx-pop" onClick={() => setPaused(false)}>
            {lang === "en" ? "Paused · tap to carry on" : "रुका हुआ · आगे बढ़ने के लिए टैप करें"}
          </button>
        )}
        {wrong && seen && phase === "live" && (
          <div className="nx-wrong" role="alert">
            {wrong.picture && <img src={wrong.picture} alt="" />}
            <p>
              <b>{wrong.rule.message[lang]}</b>
              <small>{wrong.counted ? (lang === "en" ? "That one counts. One small tip: " : "यह गिना गया। एक छोटी सी बात: ") : ""}{wrong.rule.cue[lang]}</small>
            </p>
            <button type="button" onClick={() => setWrong(null)} aria-label={lang === "en" ? "Close" : "बंद करें"}>
              <NIco name="close" />
            </button>
          </div>
        )}
      </div>
    </main>
  );
}

/** What to do after one half of a rep: "Now turn slowly to your right". */
function halfPrompt(id: string, next: Side, lang: Lang): string {
  const word = next === "left" ? (lang === "en" ? "left" : "लेफ़्ट") : lang === "en" ? "right" : "राइट";
  if (id === "neck-rotation") return lang === "en" ? `Now turn slowly to your ${word}` : `अब धीरे-धीरे ${word} की तरफ़ मुड़िए`;
  if (id === "neck-side-bend") return lang === "en" ? `Now tilt slowly to your ${word}` : `अब धीरे-धीरे ${word} की तरफ़ झुकिए`;
  return lang === "en" ? `Now the ${word} side` : `अब ${word} साइड कीजिए`;
}

/**
 * The "how to do it" panel, always playing and silent (the count and the coach are heard instead): the exercise's own
 * video where there is one, otherwise the moving guide. Both panels stay in the page when they swap, so the video never
 * restarts and the swap is only a change of size.
 */
function Tutorial({ exerciseId, lang }: { exerciseId: string; lang: Lang }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    v.muted = true;
    void v.play().catch(() => {});
  }, [exerciseId, lang]);
  if (!hasVideo(exerciseId)) return <ExerciseDemo exerciseId={exerciseId} lang={lang} fill compact dark className="h-full !rounded-none" />;
  return (
    <>
      <img src={`/art/ex/${exerciseId}.jpg`} alt="" aria-hidden className="absolute inset-0 size-full scale-110 object-cover opacity-60 blur-2xl" />
      <video
        ref={ref}
        key={`${exerciseId}-${lang}`}
        src={videoSrc(exerciseId, lang)}
        poster={`/art/ex/${exerciseId}.jpg`}
        className="relative size-full object-contain"
        muted
        loop
        autoPlay
        playsInline
        preload="auto"
        aria-label={lang === "en" ? "How to do it" : "कैसे करें"}
      />
    </>
  );
}

/** Average brightness of the picture, and of its edges against its middle (a window behind the person). */
function lightOf(video: HTMLVideoElement, c: HTMLCanvasElement): "ok" | "dark" | "covered" | "backlit" {
  c.width = 32;
  c.height = 24;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) return "ok";
  ctx.drawImage(video, 0, 0, 32, 24);
  const d = ctx.getImageData(0, 0, 32, 24).data;
  let all = 0, mid = 0, edge = 0, nMid = 0, nEdge = 0;
  for (let y = 0; y < 24; y++)
    for (let x = 0; x < 32; x++) {
      const i = (y * 32 + x) * 4;
      const l = 0.299 * d[i]! + 0.587 * d[i + 1]! + 0.114 * d[i + 2]!;
      all += l;
      if (x >= 10 && x < 22 && y >= 6 && y < 18) (mid += l), nMid++;
      else (edge += l), nEdge++;
    }
  const avg = all / (32 * 24);
  if (avg < 18) return "covered";
  if (avg < 45) return "dark";
  if (edge / nEdge - mid / nMid > 70 && edge / nEdge > 180) return "backlit";
  return "ok";
}

/** The phone tipped or slid mid-session: counting pauses until it stands upright again. */
function PhoneMoved({ lang }: { lang: Lang }) {
  const en = lang === "en";
  return (
    <div className="absolute inset-0 grid place-items-center bg-black/60 p-5" role="alert">
      <div className="w-full max-w-sm rounded-3xl bg-white p-5 text-center text-ink">
        <p className="text-xs font-bold uppercase tracking-wide text-[#b45309]">{en ? "Paused" : "रुका हुआ"}</p>
        <p className="mt-1 text-xl font-bold">{en ? "Your phone has moved" : "आपका फ़ोन हिल गया है"}</p>
        <p className="mt-1 text-sm text-ink-soft">{en ? "Follow the level at the top. We'll carry on by ourselves." : "ऊपर के लेवल के हिसाब से रखिए। हम अपने-आप आगे बढ़ेंगे।"}</p>
      </div>
    </div>
  );
}

/* ================================================================ manual */

/** Counting by tapping (or a timer for holds): exercises shown by video, and when the camera isn't used. */
function ManualRun({ def, item, facing, lang, voiceOn, setVoiceOn, onFinish, cameraFallback, encourage = false }: Props) {
  const rounds = roundsOf(def, item);
  const perSet = def.kind === "reps" ? (item.reps ?? def.dose.reps ?? 10) : 1;
  const holdSeconds = item.holdSeconds ?? def.dose.holdSeconds ?? 20;
  const totalSets = item.sets * rounds.length;
  const [setNo, setSetNo] = useState(1);
  const [count, setCount] = useState(0);
  const [reps, setReps] = useState(0);
  const [holds, setHolds] = useState(0);
  const [holdLeft, setHoldLeft] = useState<number | null>(null);
  const [restLeft, setRestLeft] = useState<number | null>(null);
  const started = useRef(Date.now());
  const say = (t: { en: string; hi: string } | string) => voiceOn && speak(t, lang);
  const side = rounds[Math.floor((setNo - 1) / item.sets)];
  const video = !!getVideoExercise(def.id);
  // Once counting starts, the video carries on without its voice so the count can be heard.
  const [counting, setCounting] = useState(false);
  // "Pause" by voice (Kynex) holds the rest and hold timers until "carry on".
  const [paused, setPaused] = useState(false);

  const done = (status: "done" | "stopped", r = reps, h = holds, sets = setNo - (status === "done" ? 0 : 1)) =>
    onFinish({
      result: {
        mode: "manual",
        status,
        setsDone: Math.max(0, sets),
        repsFull: r,
        repsPartial: 0,
        holdsDone: h,
        best: null,
        quality: null,
        reps: [],
        holds: [],
        faultCounts: {},
        visibleRatio: null,
        videoOnPhone: false,
        durationSeconds: Math.round((Date.now() - started.current) / 1000),
        track: null,
        capture: { engine: null, engineVersion: null, appBuild: APP_BUILD, trackingLosses: null, lostSeconds: null, cameraFallback: cameraFallback ?? null },
      },
      video: null,
    });

  const clipFor = (l: Line) => hasClips(l, lang);
  const setComplete = (r: number, h: number) => {
    // Tap counting sees no form, so no praise about form: "Set done." and the rest line only.
    const final = setNo >= totalSets;
    const { lines } = setEndLines(
      { verdict: "unchecked", good: 0, perSet, final, totalSets, allPerfect: false, restSeconds: item.restSeconds, done: W("Well done. Exercise complete.", "बहुत बढ़िया। एक्सरसाइज़ पूरी हो गई।") },
      clipFor,
    );
    for (const line of lines) say(line);
    if (final) return done("done", r, h, totalSets);
    setRestLeft(item.restSeconds);
  };

  useEffect(() => {
    if (restLeft === null || paused) return;
    if (restLeft <= 0) {
      setRestLeft(null);
      setSetNo((n) => n + 1);
      setCount(0);
      say(W("Next set. Begin.", "अगला सेट। शुरू कीजिए।"));
      return;
    }
    const id = setTimeout(() => setRestLeft((v) => (v ?? 1) - 1), 1000);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restLeft, paused]);

  useEffect(() => {
    if (holdLeft === null || paused) return;
    if (holdLeft <= 0) {
      setHoldLeft(null);
      setHolds((h) => h + 1);
      setComplete(reps, holds + 1);
      return;
    }
    if (holdLeft <= 3 && voiceOn) speakCount(holdLeft, lang);
    const id = setTimeout(() => setHoldLeft((v) => (v ?? 1) - 1), 1000);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [holdLeft, paused]);

  const tap = () => {
    if (restLeft !== null || paused || count >= perSet) return;
    const c = count + 1;
    setCounting(true);
    setCount(c);
    setReps((r) => r + 1);
    if (voiceOn) {
      const [first, ...after] = countLines(c, perSet, clipFor);
      speakNow(first!, lang);
      const push = encouragement({ n: c, perSet, encourage, clean: true, previousFlawed: false, saidBetter: true }, clipFor);
      for (const line of push ? [...after, push] : after) speak(line, lang);
    }
    if (c >= perSet) setComplete(reps + 1, holds);
  };
  const startHold = () => {
    setCounting(true);
    setHoldLeft(holdSeconds);
    say(W(`Hold for ${holdSeconds} seconds.`, `${holdSeconds} सेकंड रोकिए।`));
  };

  // What Kynex can do here (video exercises have its button on screen).
  const doneRef = useRef(done);
  doneRef.current = done;
  const restingRef = useRef(false);
  restingRef.current = restLeft !== null;
  useEffect(
    () =>
      onExerciseVoice((action) => {
        if (action === "pause") setPaused(true);
        else if (action === "resume") setPaused(false);
        else if (action === "skip_rest") {
          if (!restingRef.current) return false;
          setPaused(false);
          setRestLeft(0);
        } else if (action === "stop") doneRef.current("stopped");
        return true;
      }),
    [],
  );

  if (video) {
    const detail = [side ? SIDE_LABEL[side][lang] : null, item.sets > 1 ? (lang === "en" ? `Set ${((setNo - 1) % item.sets) + 1} of ${item.sets}` : `सेट ${((setNo - 1) % item.sets) + 1} / ${item.sets}`) : null].filter(Boolean).join(" · ");
    return (
      <VideoStage
        exerciseId={def.id}
        name={def.name[lang]}
        detail={detail}
        lang={lang}
        facing={facing}
        voiceOn={voiceOn}
        setVoiceOn={setVoiceOn}
        isReps={def.kind === "reps"}
        count={count}
        perSet={perSet}
        holdSeconds={holdSeconds}
        holdLeft={holdLeft}
        restLeft={restLeft}
        restSeconds={item.restSeconds}
        counting={counting}
        paused={paused}
        onResume={() => setPaused(false)}
        onTap={tap}
        onStartHold={startHold}
        onSkipRest={() => setRestLeft(0)}
        onStop={() => done("stopped")}
      />
    );
  }

  return (
    <main className="fixed inset-0 z-20 flex flex-col screen-dark">
      <div className="flex flex-1 flex-col items-center justify-center gap-6 p-6 text-center">
        <p className="text-white/80">{def.name[lang]}</p>
        <div className="flex flex-wrap justify-center gap-1.5">
          {side && <span className="rounded-full bg-white px-3 py-1 text-sm font-bold text-brand-900">{SIDE_LABEL[side][lang]}</span>}
          {item.sets > 1 && (
            <span className="rounded-full bg-white/15 px-3 py-1 text-sm font-semibold">
              {lang === "en" ? `Set ${((setNo - 1) % item.sets) + 1} of ${item.sets}` : `सेट ${((setNo - 1) % item.sets) + 1} / ${item.sets}`}
            </span>
          )}
        </div>
        {restLeft !== null ? (
          <div>
            <p className="text-lg">{lang === "en" ? "Rest" : "आराम"}</p>
            <p className="text-7xl font-bold tabular-nums">{restLeft}</p>
            <button type="button" onClick={() => setRestLeft(0)} className="mt-4 rounded-xl bg-white/15 px-4 py-2 font-medium">
              {lang === "en" ? "Skip rest" : "आराम छोड़ें"}
            </button>
          </div>
        ) : def.kind === "reps" ? (
          <>
            <p className="text-7xl font-bold tabular-nums">
              {count}
              <span className="text-3xl text-white/60"> / {perSet}</span>
            </p>
            <button type="button" onClick={tap} className="size-44 shrink-0 rounded-full bg-accent-500 text-3xl font-bold shadow-lg active:scale-95">
              +1
            </button>
            <p className="text-sm text-white/70">{lang === "en" ? "Tap once after each rep." : "हर बार करने के बाद एक बार टैप कीजिए।"}</p>
          </>
        ) : holdLeft !== null ? (
          <p className="text-8xl font-bold tabular-nums">{holdLeft}</p>
        ) : (
          <button type="button" onClick={startHold} className="size-44 shrink-0 rounded-full bg-accent-500 text-2xl font-bold shadow-lg">
            {lang === "en" ? `Start ${holdSeconds} s hold` : `${holdSeconds} सेकंड शुरू`}
          </button>
        )}
      </div>
      <div className="flex items-center justify-between gap-3 p-4">
        <button type="button" onClick={() => setVoiceOn(!voiceOn)} className="rounded-2xl bg-white/[.08] border border-white/10 px-4 py-3 text-sm font-medium">
          {voiceOn ? (lang === "en" ? "Voice on" : "आवाज़ चालू") : lang === "en" ? "Voice off" : "आवाज़ बंद"}
        </button>
        <button type="button" onClick={() => done("stopped")} className="rounded-xl bg-bad px-6 py-3 font-semibold">
          {lang === "en" ? "Stop" : "रोकें"}
        </button>
      </div>
    </main>
  );
}
