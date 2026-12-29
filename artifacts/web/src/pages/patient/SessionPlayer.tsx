import {
  finishSession,
  getGetSessionQueryKey,
  getGetTodayQueryKey,
  getListMySessionsQueryKey,
  getSession,
  reportSymptom,
  saveSessionExercise,
  startSession,
  useGetToday,
  useListMySessions,
  type CheckInFlag,
  type FeedbackTag,
  type Me,
  type PlanItem,
} from "@kynex/api-client-react";
import { findExercise, getExercise, getVideoExercise } from "@kynex/motion";
import { useQueries, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useLocation } from "wouter";
import { ExerciseRun, type RunOutput } from "../../components/ExerciseRun.tsx";
import { nowMs, SessionTimelineRecorder, type Phase } from "../../lib/session-timeline.ts";
import { summaryLines } from "../../lib/exercise-summary.ts";
import { APP_BUILD, motionEngine } from "../../lib/engine.ts";
import { prewarmResearchPose } from "../../lib/pose.ts";
import { KynexAI } from "../../components/next/KynexAI.tsx";
import { NIco } from "../../components/next/NIco.tsx";
import { PainSlider } from "../../components/next/PainSlider.tsx";
import { Button, ErrorText, FEELINGS, inputCls, Loading, PainScale } from "../../components/ui.tsx";
import { must, ok } from "../../lib/api.ts";
import { markedHard } from "../../lib/commentary.ts";
import { useLang } from "../../lib/lang.ts";
import { exercisePicture } from "../../lib/pictures.ts";
import { streakDays } from "../../lib/progress.ts";
import { unlockSounds } from "../../lib/sounds.ts";
import { askMotionPermission } from "../../lib/tilt.ts";
import { checkpoint, recover, sendResult } from "../../lib/save-recovery.ts";
import { carryHasWork, type CameraCarry } from "../../lib/manual-carry.ts";
import { saveVideo } from "../../lib/videos.ts";
import { speak, stopSpeaking } from "../../lib/voice.ts";
import { diagDownload, diagOn } from "../../lib/camera-diag.ts";
import { furthestLine } from "../../lib/seen-line.ts";
import { JUST_FINISHED_KEY, sessionMinutes } from "../PatientHome.tsx";

type Lang = "en" | "hi";
const W = (en: string, hi: string) => ({ en, hi });

/**
 * 5 Dec 2026 (D-053): the project head switched the warning-sign questions off the pre-session check-in,
 * which now asks only for the pain score. Set this back to true to ask them again; nothing else changes.
 */
const ASK_WARNING_SIGNS = false;

/** Check-in questions (drafts until QI Spine's physios approve them). Any "yes" stops the session. */
export const RED_FLAG_QUESTIONS: { id: CheckInFlag; en: string; hi: string }[] = [
  { id: "numbness", en: "New numbness, tingling or weakness in your arms or legs?", hi: "हाथ या पैरों में नया सुन्नपन, झनझनाहट या कमज़ोरी?" },
  { id: "bladder", en: "Any new problem controlling your bladder or bowels?", hi: "पेशाब या शौच पर नियंत्रण में कोई नई समस्या?" },
  { id: "chest", en: "Chest pain, or unusual breathlessness?", hi: "सीने में दर्द, या असामान्य साँस फूलना?" },
  { id: "fall", en: "A fall or injury since your last session?", hi: "पिछले सेशन के बाद कोई गिरना या चोट?" },
  { id: "severe", en: "Severe pain that is new or much worse than usual?", hi: "बहुत तेज़ दर्द जो नया है या पहले से बहुत ज़्यादा है?" },
];

/** Short chip labels for the same five questions (one tap each). */
const FLAG_CHIP: Record<CheckInFlag, { en: string; hi: string }> = {
  numbness: { en: "Numbness, tingling or weakness", hi: "सुन्नपन, झनझनाहट या कमज़ोरी" },
  bladder: { en: "Bladder or bowel problem", hi: "पेशाब या शौच की समस्या" },
  chest: { en: "Chest pain or breathlessness", hi: "सीने में दर्द या साँस फूलना" },
  fall: { en: "A fall or injury", hi: "गिरना या चोट" },
  severe: { en: "Severe new pain", hi: "नया तेज़ दर्द" },
};

/**
 * The session, as approved on 11 Dec 2026 (next look, version 3.2): one start screen (pain, today's exercises,
 * four small things, one Start button), then the camera for each exercise, "Exercise complete" after each one,
 * and "Session complete" at the end. There is no separate screen before each exercise any more.
 */
type Step =
  | { kind: "start" }
  | { kind: "red-flag" }
  | { kind: "run"; index: number; mode: "camera" | "manual"; cameraFallback?: string | null; carry?: CameraCarry | null }
  | { kind: "feeling"; index: number; out: RunOutput }
  | { kind: "after" };

export function SessionPlayer({ me }: { me: Me }) {
  const todayQ = useGetToday({ query: { queryKey: getGetTodayQueryKey(), staleTime: Infinity, refetchOnWindowFocus: false } });
  const today = ok(todayQ);
  const [lang] = useLang();
  if (!today) return <Flow lang={lang}>{todayQ.isError ? <p>Can't reach Kynex.</p> : <Loading />}</Flow>;
  if (!today.plan?.items.length) {
    return (
      <Flow lang={lang}>
        <p className="mt-6">{lang === "en" ? "Your physio hasn't set your exercises yet." : "आपके फ़िज़ियो ने अभी व्यायाम तय नहीं किए हैं।"}</p>
      </Flow>
    );
  }
  // Today's exercises (or, on a rest day, the whole plan), minus any already done in an unfinished session.
  const due = today.plan.items.filter((i) => i.today);
  const done = new Set(today.inProgress?.doneItemIds ?? []);
  const all = due.length ? due : today.plan.items;
  const items = all.filter((i) => !done.has(i.id));
  // After a resume, keep numbering the whole session ("3 of 5"), not just what's left.
  return <Player items={items} offset={all.length - items.length} total={all.length} resumeId={today.inProgress?.id ?? null} lang={lang} allowResearch={me.role === "patient" && me.testAccount === true} name={me.displayName.split(/\s+/)[0] ?? me.displayName} />;
}

/** Quick feedback a patient can tap after an exercise (all optional). */
const FEEDBACK: { key: FeedbackTag; en: string; hi: string }[] = [
  { key: "unclear", en: "I didn't understand the exercise", hi: "व्यायाम समझ नहीं आया" },
  { key: "not-counted", en: "The app didn't count properly", hi: "ऐप ने ठीक से नहीं गिना" },
  { key: "not-seen", en: "The camera couldn't see me", hi: "कैमरा मुझे नहीं देख पाया" },
  { key: "hurt", en: "It hurt", hi: "दर्द हुआ" },
  { key: "too-easy", en: "Too easy", hi: "बहुत आसान" },
  { key: "too-hard", en: "Too hard", hi: "बहुत कठिन" },
  { key: "held-support", en: "I held on to something", hi: "मैंने सहारा लिया" },
];

const CAMERA_KEY = "kynex-camera";
function savedFacing(): "user" | "environment" {
  try {
    return localStorage.getItem(CAMERA_KEY) === "environment" ? "environment" : "user";
  } catch {
    return "user";
  }
}

/** What one exercise came to, for the three figures on the result screens. */
interface Tally {
  counted: number;
  target: number;
  /** Counted reps (or holds) with no form problem flagged; null when the camera was not used. */
  good: number | null;
}

function tallyOf(item: PlanItem, out: RunOutput): Tally {
  const def = findExercise(item.exercise.slug);
  const r = out.result;
  const isReps = def?.kind === "reps";
  // Left-then-right exercises are done once per side. Alternating ones count both sides' reps with the camera
  // (tap counting counts one per pair).
  const sides = def && ((def.laterality === "unilateral" && item.side === "both") || (def.laterality === "alternating" && r.mode === "camera")) ? 2 : 1;
  const target = item.sets * sides * (isReps ? (item.reps ?? def?.dose.reps ?? 10) : 1);
  const counted = isReps ? r.repsFull : r.holdsDone;
  const good = r.mode !== "camera" ? null : isReps ? r.reps.filter((x) => x.full && x.faults.length === 0).length : r.holds.filter((h) => h.completed && h.faults.length === 0).length;
  return { counted, target, good };
}

function Player({ items, offset, total, resumeId, lang, name, allowResearch }: { allowResearch: boolean; items: PlanItem[]; offset: number; total: number; resumeId: string | null; lang: Lang; name: string }) {
  const [, navigate] = useLocation();
  const qc = useQueryClient();
  const en = lang === "en";
  const [sessionId, setSessionId] = useState<string | null>(resumeId);
  const timeline = useRef<SessionTimelineRecorder | null>(null);
  const currentPhase = useRef<{phase: Phase; exercise: string | null}>({phase:"starting",exercise:null});
  function markPhase(phase: Phase, exercise: string | null = null, at = nowMs()) {
    if (!allowResearch) return;
    currentPhase.current = {phase,exercise};
    if (!document.hidden) timeline.current?.mark(phase,exercise,at);
  }
  function beginTimeline(id: string, at = nowMs(), fresh = false) {
    if (!allowResearch || timeline.current) return;
    timeline.current = new SessionTimelineRecorder(id,at,undefined,fresh);
    if (fresh) markPhase("starting",null,at);
  }
  useEffect(() => {
    if (!allowResearch) return;
    const visibility = () => {
      if (document.hidden) timeline.current?.mark("unobserved");
      else { const p=currentPhase.current; timeline.current?.mark(p.phase,p.exercise); }
    };
    const hide = () => timeline.current?.close();
    document.addEventListener("visibilitychange",visibility);
    window.addEventListener("pagehide",hide);
    return () => { document.removeEventListener("visibilitychange",visibility); window.removeEventListener("pagehide",hide); hide(); };
  }, [allowResearch]);
  const [recovered] = useState(() => resumeId && items[0] ? recover(resumeId, items[0].id) : null);
  const attempt = useRef(recovered?.id ?? "");
  const sending = useRef(false);
  /** One attempt id for an exercise's in-progress checkpoints (a reload sends it once); reset when the exercise changes. */
  const progressId = useRef("");
  const [step, setStep] = useState<Step>(recovered ? {kind:"feeling", index:0, out:recovered.out}
    : resumeId && !items.length ? { kind: "after" } : { kind: "start" });
  useEffect(() => {
    if (!recovered || !resumeId) return;
    beginTimeline(resumeId);
    markPhase("feedback",items[0]!.exercise.name.en);
    timeline.current?.event(items[0]!.exercise.name.en,"Recovered unsaved result after reload");
  }, [recovered, resumeId]);
  const [voiceOn, setVoiceOn] = useState(true);
  useEffect(() => {
    if (resumeId && step.kind === "after") {
      beginTimeline(resumeId);
      markPhase("feedback");
    }
    // Only the resume-to-finish screen needs this initial mark.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resumeId, step.kind]);
  // The normal test-patient session now uses the unified camera without a per-session checkbox.
  useEffect(() => {
    if (!allowResearch || step.kind !== "start") return;
    const e=motionEngine(allowResearch);
    if(e.choice==="experimental") void prewarmResearchPose(e.switches);
  }, [allowResearch, step.kind]);
  // The camera the patient chose last time (front or back) is remembered on this phone.
  const [facing] = useState<"user" | "environment">(savedFacing);
  const [feeling, setFeeling] = useState<string>("");
  const [more, setMore] = useState(false);
  const [tags, setTags] = useState<FeedbackTag[]>([]);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // For the recap: pain at the check-in, each exercise's left / right results, and the session's figures.
  const [painBefore, setPainBefore] = useState<number | null>(null);
  const [recap, setRecap] = useState<RecapRow[]>([]);
  const [tallies, setTallies] = useState<Tally[]>([]);
  const sessionsQ = useListMySessions({ query: { queryKey: getListMySessionsQueryKey() } });
  const streak = Math.max(1, streakDays(ok(sessionsQ)?.sessions ?? []));
  // Exercises marked hard last time get a little extra encouragement (the last few finished sessions are enough).
  const past = (ok(sessionsQ)?.sessions ?? []).filter((s) => s.id !== resumeId && (s.status === "completed" || s.status === "stopped")).slice(0, 5);
  const reportQs = useQueries({ queries: past.map((s) => ({ queryKey: getGetSessionQueryKey(s.id), queryFn: () => getSession(s.id), staleTime: Infinity })) });
  const hard = markedHard(reportQs.flatMap((q) => ok(q) ?? []));

  const say = (t: { en: string; hi: string }) => voiceOn && speak(t, lang);

  /** Called inside a tap, so the phone allows sound and the level sensor during the exercise that follows. */
  const openCamera = (index: number) => {
    if(sessionId) beginTimeline(sessionId);
    markPhase("setup",items[index]!.exercise.name.en);
    progressId.current = "";
    unlockSounds();
    // An exercise shown by video: no camera; watch and count by tapping.
    if (getVideoExercise(items[index]!.exercise.slug)) return setStep({ kind: "run", index, mode: "manual" });
    // iPhones only share the motion sensor (for the phone level check) when asked inside a tap.
    askMotionPermission();
    const def = getExercise(items[index]!.exercise.slug);
    // The care note is not on screen, so it is said once here. The camera screen then says "Get into position".
    const care = def?.precautions.length ? def.precautions : null;
    if (care) say(W(`Take care. ${care.map((p) => p.en).join(" ")}`, `सावधानी। ${care.map((p) => p.hi).join(" ")}`));
    setStep({ kind: "run", index, mode: "camera" });
  };

  async function end(status: "completed" | "stopped", painAfter: number | null, comment: string, then: "home" | "report") {
    if (!sessionId) return;
    beginTimeline(sessionId);
    markPhase("finishing");
    setBusy(true);
    setError(null);
    try {
      await must(finishSession(sessionId, { painAfter, status, comment: comment.trim() || null }));
      timeline.current?.finish();
      stopSpeaking();
      await qc.invalidateQueries();
      if (then === "report") navigate(`/reports/${sessionId}`);
      else {
        try {
          sessionStorage.setItem(JUST_FINISHED_KEY, "1");
        } catch {
          /* private mode: no booking offer on Home */
        }
        navigate("/");
      }
    } catch (e) {
      markPhase("feedback");
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  /** Saves the exercise just done (with how it felt), then goes on: the next exercise, the end, or Home. */
  async function saveResult(index: number, out: RunOutput, then: "next" | "home") {
    if (sending.current) return;
    sending.current = true;
    const item = items[index]!;
    markPhase("transition",item.exercise.name.en);
    // Sound and the level sensor must be asked for inside this tap, before anything is awaited.
    if (then === "next" && index + 1 < items.length) {
      unlockSounds();
      askMotionPermission();
    }
    setBusy(true);
    setError(null);
    try {
      const saved = await must(
        sendResult(() => saveSessionExercise(sessionId!, {
          ...out.result,
          itemId: item.id,
          exerciseSlug: item.exercise.slug,
          feeling: (feeling || null) as never,
          feedbackTags: tags,
          feedbackNote: note.trim() || null,
        }, { headers: {"Idempotency-Key": attempt.current}, signal: AbortSignal.timeout(15000) })),
      );
      timeline.current?.bind(saved.id,item.exercise.name.en,out.timelineOriginMs ?? null);
      // The video stays on this phone, filed under the saved result.
      checkpoint(sessionId!, item.id, null);
      if (out.video) void saveVideo({ id: saved.id, ...out.video, savedAt: Date.now() });
      timeline.current?.event(item.exercise.name.en,"Result confirmed");
      const row = recapRow(item, out);
      if (row) setRecap((r) => [...r, row]);
      setTallies((t) => [...t, tallyOf(item, out)]);
      setTags([]);
      setNote("");
      setFeeling("");
      setMore(false);
      if (then === "home") {
        timeline.current?.close();
        await qc.invalidateQueries();
        navigate("/");
      } else if (index + 1 < items.length) openCamera(index + 1);
      else { markPhase("feedback"); setStep({ kind: "after" }); }
    } catch (e) {
      markPhase("feedback",item.exercise.name.en);
      timeline.current?.event(item.exercise.name.en,"Save not confirmed");
      setError((e as Error).message + (en ? " Retry here without repeating the exercise." : " यहीं दोबारा सेव करें।"));
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  /* ---------------------------------------------------------- start: pain, exercises, four small things */
  if (step.kind === "start") {
    return (
      <StartScreen
        lang={lang}
        items={items}
        resuming={!!sessionId}
        busy={busy}
        error={error}
        onStart={async (pain, flags) => {
          if (sessionId) return openCamera(0);
          const tappedAt=nowMs();
          setBusy(true);
          setError(null);
          // Speaking inside the tap unlocks the voice on iPhones.
          unlockSounds();
          askMotionPermission();
          say(W("Let's begin.", "चलिए शुरू करते हैं।"));
          try {
            setPainBefore(pain);
            const s = await must(startSession({ pain, redFlags: flags }));
            setSessionId(s.id);
            beginTimeline(s.id,tappedAt,true);
            if (s.stopped) {
              timeline.current?.finish();
              setStep({ kind: "red-flag" });
              await qc.invalidateQueries();
            } else openCamera(0);
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      />
    );
  }

  if (step.kind === "red-flag") {
    return (
      <Flow lang={lang} slim>
        <TopBar left={<RoundLink label={en ? "Home" : "होम"} icon="home" onClick={() => navigate("/")} />} caption={en ? "Session paused" : "सेशन रुका"} />
        <h1 className="nx-h2 mt-4">{en ? "We've told your clinic" : "हमने आपके क्लिनिक को बता दिया है"}</h1>
        <p className="nx-sub mt-2">
          {en
            ? "One of your answers can be a warning sign, so please don't exercise today. Your physio will call you. Please speak to them before exercising again."
            : "आपका एक जवाब चेतावनी का संकेत हो सकता है, इसलिए आज व्यायाम न करें। आपके फ़िज़ियो आपको कॉल करेंगे। दोबारा व्यायाम से पहले उनसे बात कीजिए।"}
        </p>
        <div className="mt-4 rounded-[24px] border border-[rgba(214,69,69,.3)] bg-[rgba(214,69,69,.08)] p-4">
          <p className="font-semibold">{en ? "Severe pain, or can't move your legs?" : "बहुत तेज़ दर्द, या पैर नहीं हिला पा रहे?"}</p>
          <p className="nx-sub">{en ? "Call 112 now." : "अभी 112 पर कॉल कीजिए।"}</p>
          <a href="tel:112" className="nx-pb red mt-3">
            {en ? "Call 112" : "112 पर कॉल करें"}
          </a>
        </div>
        <div className="mt-auto pt-5">
          <button type="button" className="nx-sb" onClick={() => navigate("/")}>
            {en ? "Back to home" : "होम पर वापस"}
          </button>
        </div>
      </Flow>
    );
  }

  /* ---------------------------------------------------------- one exercise */
  if (step.kind === "run" || step.kind === "feeling") {
    const item = items[step.index]!;
    const def = findExercise(item.exercise.slug);
    if (!def) return <Flow lang={lang}>Unknown exercise.</Flow>;
    if (step.kind === "run") {
      return (
        <ExerciseRun
          allowResearch={allowResearch}
          key={`${step.index}-${step.mode}`}
          def={def}
          item={item}
          mode={step.mode}
          researchIntelligence={allowResearch && step.mode === "camera"}
          encourage={hard.has(item.exercise.slug)}
          facing={facing}
          lang={lang}
          voiceOn={voiceOn}
          setVoiceOn={setVoiceOn}
          onFinish={(out) => {
            markPhase("feedback",item.exercise.name.en);
            attempt.current = crypto.randomUUID();
            // Pre-bind the server id so an acknowledgement lost on reload keeps its original clock.
            timeline.current?.bind(attempt.current,item.exercise.name.en,out.timelineOriginMs ?? null);
            if (!checkpoint(sessionId!,item.id,{id:attempt.current,out,at:Date.now()}))
              setError(en ? "Keep this tab open until saved." : "सेव होने तक यह टैब खुला रखें।");
            setStep({ kind: "feeling", index: step.index, out });
          }}
          onProgress={(out) => {
            // Reload safety: the exercise's result so far (stopped, no video) replaces the checkpoint after each rep.
            if (!progressId.current) progressId.current = crypto.randomUUID();
            checkpoint(sessionId!,item.id,{id:progressId.current,out,at:Date.now()});
          }}
          onTimelinePhase={allowResearch ? (phase) => markPhase(phase,item.exercise.name.en) : undefined}
          onTimelineEvent={allowResearch ? (label) => timeline.current?.event(item.exercise.name.en,label) : undefined}
          onManual={(cameraError, carry) => {
            markPhase("setup",item.exercise.name.en);
            // The camera's part is kept for the tapping run, and checkpointed so a reload during tapping still has it.
            const kept = carry && carryHasWork(carry.out) ? carry : null;
            if (kept) {
              if (!progressId.current) progressId.current = crypto.randomUUID();
              const fallback = cameraError ?? "Camera could not start";
              checkpoint(sessionId!,item.id,{id:progressId.current,out:{...kept.out,result:{...kept.out.result,capture:kept.out.result.capture ? {...kept.out.result.capture,cameraFallback:fallback} : kept.out.result.capture}},at:Date.now()});
              timeline.current?.event(item.exercise.name.en,"Camera failed; counting continues by tapping");
            }
            setStep({ kind: "run", index: step.index, mode: "manual", cameraFallback: cameraError ?? "Camera could not start", carry: kept });
          }}
          cameraFallback={step.cameraFallback ?? null}
          carry={step.kind === "run" ? (step.carry ?? null) : null}
          rangeLevel={item.rangeLevel}
        />
      );
    }
    const t = tallyOf(item, step.out);
    const stopped = step.out.result.status !== "done";
    const last = step.index + 1 >= items.length;
    const nextItem = items[step.index + 1];
    return (
      <Flow lang={lang} slim>
        <TopBar
          left={<RoundLink label={en ? "Save and go Home" : "सेव करके होम"} icon="home" disabled={busy} onClick={() => saveResult(step.index, step.out, "home")} />}
          caption={en ? `${offset + step.index + 1} of ${total}` : `${offset + step.index + 1} / ${total}`}
        />
        <div className="flex flex-1 flex-col items-center pt-2 text-center">
          <DoneRing />
          <h1 className="nx-h2 mt-4">{stopped ? (en ? "Exercise stopped" : "व्यायाम रोका गया") : en ? "Exercise complete" : "व्यायाम पूरा"}</h1>
          <p className="nx-sub mt-2">
            {stopped
              ? en ? `What you did of ${def.name.en} is kept.` : `${def.name.hi} में जो किया, वह सेव है।`
              : en ? `Nice work, ${name}. ${def.name.en} is done.` : `बहुत बढ़िया, ${name}। ${def.name.hi} पूरा हुआ।`}
          </p>
          <Stats3 lang={lang} tallies={[t]} streak={streak} holds={def.kind !== "reps"} />
          {/* Opt-in diagnostics (test accounts, ?camdiag=1): this exercise's camera data as a file on the phone only. */}
          {allowResearch && diagOn && <button type="button" className="mt-3 rounded-full border px-3 py-1.5 text-sm" data-testid="diag-save-done" onClick={() => void diagDownload(def.id)}>Save camera diagnostics</button>}
          {step.out.summary && (
            // Camera remediation section 19 (kept through the upstream sync): completed reps (form notes by rep number),
            // partial and unconfirmed apart, possible support use, camera interruptions. No score.
            <div className="nx-g mt-3 w-full p-4 text-left" data-testid="exercise-summary">
              <ul className="space-y-1">
                {summaryLines(step.out.summary.data, step.out.summary.kind, lang).map((l, k) => (
                  <li key={l} className={k === 0 ? "font-semibold" : "text-sm"}>{l}</li>
                ))}
                {/* 26 Dec 2026 (approved mockup): how far the furthest short movement went, as a share of the target. */}
                {step.out.summary.kind === "reps" && (() => {
                  const l = furthestLine(step.out.result.reps, lang);
                  return l ? <li key="furthest" className="text-sm" data-testid="furthest-line">{l}</li> : null;
                })()}
              </ul>
              {step.out.summary.data.supportPossible.length > 0 && (
                <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                  <span>{en ? "Did you hold on to something?" : "क्या आपने किसी चीज़ का सहारा लिया?"}</span>
                  <button type="button" aria-pressed={tags.includes("held-support")} onClick={() => setTags((t) => (t.includes("held-support") ? t : [...t, "held-support"]))} className={`rounded-full border px-3 py-1.5 font-medium ${tags.includes("held-support") ? "bg-brand-900 text-white" : ""}`}>
                    {en ? "Yes" : "हाँ"}
                  </button>
                  <button type="button" onClick={() => setTags((t) => t.filter((x) => x !== "held-support"))} className="rounded-full border px-3 py-1.5 font-medium">
                    {en ? "No" : "नहीं"}
                  </button>
                </div>
              )}
            </div>
          )}
          <p className="nx-lbl !mb-2 !mt-4 self-start">{en ? "How did it feel?" : "कैसा लगा?"}</p>
          <div className="nx-g nx-fsel" role="radiogroup" aria-label={en ? "How did it feel?" : "कैसा लगा?"}>
            {FEELINGS.map((f) => (
              <button key={f.key} type="button" role="radio" aria-checked={feeling === f.key} className={feeling === f.key ? "on" : ""} onClick={() => setFeeling(feeling === f.key ? "" : f.key)}>
                {f[lang]}
              </button>
            ))}
          </div>
          {more ? (
            <div className="nx-g mt-3 flex w-full flex-col gap-2 p-4 text-left">
              <div className="flex flex-wrap gap-2">
                {FEEDBACK.map((f) => {
                  const on = tags.includes(f.key);
                  return (
                    <button
                      key={f.key}
                      type="button"
                      aria-pressed={on}
                      onClick={() => setTags((x) => (on ? x.filter((y) => y !== f.key) : [...x, f.key]))}
                      className={`min-h-10 rounded-full border px-3 text-sm ${on ? "border-[#28405d] bg-[#28405d] font-semibold text-white" : "border-white bg-white/60"}`}
                    >
                      {f[lang]}
                    </button>
                  );
                })}
              </div>
              <textarea
                className="rounded-[18px] border border-field bg-white/80 p-3 text-base text-ink outline-none"
                rows={2}
                maxLength={1000}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={en ? "Write a note for your clinic" : "क्लिनिक के लिए नोट लिखिए"}
                aria-label={en ? "Note for your clinic" : "क्लिनिक के लिए नोट"}
              />
            </div>
          ) : (
            <button type="button" className="nx-txtb !pb-0" onClick={() => setMore(true)}>
              {en ? "Tell us more" : "और बताएँ"}
            </button>
          )}
          {nextItem && (
            <div className="nx-g nx-upn">
              <Thumb item={nextItem} tone={(step.index + 1) % 3} />
              <span className="min-w-0 flex-1">
                <small>{en ? "Up next" : "अगला"}</small>
                <b>{nextItem.exercise.name[lang]}</b>
              </span>
            </div>
          )}
          {step.out.video && (
            <p className="mt-3 text-xs text-[#6f7b89]">
              {en ? "Your video is kept on this phone only. Kynex saves the counts and your movement (no picture)." : "आपका वीडियो सिर्फ़ इसी फ़ोन पर रहता है। Kynex केवल गिनती और आपकी गति (बिना तस्वीर) सेव करता है।"}
            </p>
          )}
        </div>
        <Foot>
          <ErrorText>{error}</ErrorText>
          <button type="button" className="nx-pb" disabled={busy} onClick={() => saveResult(step.index, step.out, "next")}>
            {busy ? (en ? "Saving…" : "सेव हो रहा है…") : last ? (en ? "Finish session" : "सेशन पूरा करें") : (
              <>
                <NIco name="play" />
                {en ? "Next exercise" : "अगला व्यायाम"}
              </>
            )}
          </button>
        </Foot>
      </Flow>
    );
  }

  /* ---------------------------------------------------------- after */
  return <After lang={lang} name={name} busy={busy} error={error} painBefore={painBefore} recap={recap} tallies={tallies} streak={streak} onDone={(pain, comment, then) => end("completed", pain, comment, then)} />;
}

/* ------------------------------------------------------------------ the start screen */

function StartScreen({
  lang,
  items,
  resuming,
  busy,
  error,
  onStart,
}: {
  lang: Lang;
  items: PlanItem[];
  /** A session left unfinished earlier: the pain score was already given, so it is not asked again. */
  resuming: boolean;
  busy: boolean;
  error: string | null;
  onStart: (pain: number, flags: CheckInFlag[]) => void;
}) {
  const [, navigate] = useLocation();
  const [pain, setPain] = useState<number | null>(null);
  // null = not answered; [] = "No, all as before"; otherwise the warning signs picked.
  const [flags, setFlags] = useState<CheckInFlag[] | null>(ASK_WARNING_SIGNS ? null : []);
  const [confirm, setConfirm] = useState(false);
  const en = lang === "en";
  const toggle = (id: CheckInFlag) => setFlags((f) => (f?.includes(id) ? f.filter((x) => x !== id) : [...(f ?? []), id]));
  const chip = (on: boolean) => `min-h-11 rounded-full border px-4 text-sm ${on ? "border-[#28405d] bg-[#28405d] font-semibold text-white" : "border-white bg-white/60"}`;
  const ready = resuming || (pain !== null && flags !== null);
  const minutes = sessionMinutes(items);
  const tips = [
    { icon: "bulb", t: en ? "Good light" : "अच्छी रोशनी" },
    { icon: "lens", t: en ? "Wipe the lens" : "लेंस पोंछें" },
    { icon: "place", t: en ? "Phone on the floor" : "फ़ोन ज़मीन पर" },
    { icon: "user", t: en ? "Face the phone" : "फ़ोन की ओर मुँह" },
  ] as const;
  return (
    <Flow lang={lang}>
      <TopBar left={<RoundLink label={en ? "Back to Home" : "होम पर वापस"} icon="back" onClick={() => navigate("/")} />} caption={en ? "Today's session" : "आज का सेशन"} />
      <div className="grid lg:mt-4 lg:grid-cols-[1.15fr_1fr] lg:items-start lg:gap-4">
        <div>
          {resuming ? (
            <>
              <h1 className="nx-h2 mt-3">{en ? "Welcome back. Let's carry on." : "वापसी पर स्वागत है। आगे बढ़ते हैं।"}</h1>
              <p className="nx-sub mt-2">{en ? "What you did earlier is kept." : "आपने पहले जो किया, वह सेव है।"}</p>
            </>
          ) : (
            <>
              <h1 className="nx-h2 mt-3">{en ? "How is your pain right now?" : "अभी आपका दर्द कितना है?"}</h1>
              <div className="nx-g mt-3 px-4 pb-3 pt-4">
                <PainSlider value={pain} onChange={setPain} lang={lang} label={en ? "Pain right now, 0 to 10" : "अभी का दर्द, 0 से 10"} />
              </div>
            </>
          )}
          {ASK_WARNING_SIGNS && !resuming && (
            <div className="mt-4 flex flex-col gap-2">
              <h2 className="text-lg font-semibold">{en ? "Anything new since last time?" : "पिछली बार के बाद से कोई नई तकलीफ़ या बदलाव महसूस हुआ है?"}</h2>
              <div className="flex flex-wrap gap-2">
                <button type="button" aria-pressed={flags?.length === 0} onClick={() => setFlags([])} className={chip(flags?.length === 0)}>
                  {en ? "No, all as before" : "नहीं, सब पहले जैसा"}
                </button>
                {RED_FLAG_QUESTIONS.map((q) => {
                  const on = !!flags?.includes(q.id);
                  return (
                    <button key={q.id} type="button" aria-pressed={on} title={q[lang]} onClick={() => toggle(q.id)} className={chip(on)}>
                      {FLAG_CHIP[q.id][lang]}
                    </button>
                  );
                })}
              </div>
              <p className="text-sm text-ink-soft">{en ? "If you pick any of these, we pause today's session and tell your clinic." : "इनमें से कुछ भी चुनने पर हम आज का सेशन रोककर आपके क्लिनिक को बताएँगे।"}</p>
            </div>
          )}
        </div>
        <div>
          <p className="nx-lbl !mt-[18px] lg:!mt-0">
            {items.length} {en ? (items.length === 1 ? "exercise" : "exercises") : "व्यायाम"} · {en ? `about ${minutes} ${minutes === 1 ? "minute" : "minutes"}` : `लगभग ${minutes} मिनट`}
          </p>
          <div className="nx-car">
            {items.map((i, n) => (
              <div key={i.id} className="nx-g nx-cc">
                <Thumb item={i} tone={n % 3} />
                <h3>{i.exercise.name[lang]}</h3>
                <p>{doseLine(i, lang)}</p>
                {i.note && <p className="!text-ink">{i.note}</p>}
              </div>
            ))}
          </div>
          <p className="nx-lbl !mt-[18px]">{en ? "Four small things" : "चार छोटी बातें"}</p>
          <div className="nx-picons">
            {tips.map((p) => (
              <div key={p.t} className="nx-g nx-pi">
                <span>
                  <NIco name={p.icon} />
                </span>
                {p.t}
              </div>
            ))}
          </div>
        </div>
      </div>
      <Foot>
        <ErrorText>{error}</ErrorText>
        <button type="button" disabled={!ready || busy} onClick={() => (flags?.length ? setConfirm(true) : onStart(pain ?? 0, []))} className="nx-pb">
          <NIco name="play" />
          {resuming ? (en ? "Continue" : "जारी रखें") : en ? "Start" : "शुरू करें"}
        </button>
      </Foot>
      {confirm && flags && (
        <div className="nx-dim" role="dialog" aria-modal="true" aria-labelledby="checkin-confirm">
          <div className="nx-sheet">
            <h3 id="checkin-confirm">{en ? "Just checking" : "बस एक बार पक्का कर रहे हैं"}</h3>
            <p className="nx-sub mt-1">{en ? "You picked:" : "आपने चुना:"}</p>
            <ul className="mt-1 list-disc pl-5 font-semibold">
              {flags.map((f) => (
                <li key={f}>{RED_FLAG_QUESTIONS.find((q) => q.id === f)![lang]}</li>
              ))}
            </ul>
            <p className="nx-sub mt-2">{en ? "If that's right, we'll pause today's session and tell your clinic." : "अगर यह सही है, तो हम आज का सेशन रोककर आपके क्लिनिक को बताएँगे।"}</p>
            <button type="button" disabled={busy} className="nx-pb mt-4" onClick={() => (setConfirm(false), onStart(pain!, flags))}>
              {en ? "Yes, that's right" : "हाँ, यह सही है"}
            </button>
            <button type="button" className="nx-sb mt-2" onClick={() => setConfirm(false)}>
              {en ? "No, change my answer" : "नहीं, जवाब बदलें"}
            </button>
          </div>
        </div>
      )}
    </Flow>
  );
}

/** "2 sets × 5 · rest 15 s", with the rest as the physio set it. */
function doseLine(i: PlanItem, lang: Lang): string {
  const en = lang === "en";
  const sets = en ? `${i.sets} ${i.sets === 1 ? "set" : "sets"}` : `${i.sets} सेट`;
  const each = i.reps ? `${i.reps}` : en ? `${i.holdSeconds ?? 20} s hold` : `${i.holdSeconds ?? 20} सेकंड रुकें`;
  const side = i.exercise.laterality === "unilateral" ? (i.side === "both" ? (en ? " each side" : " हर तरफ़") : i.side === "left" ? (en ? " · left" : " · बायाँ") : en ? " · right" : " · दायाँ") : "";
  return `${sets} × ${each}${side} · ${en ? `rest ${i.restSeconds} s` : `आराम ${i.restSeconds} सेकंड`}`;
}

/** An exercise's picture: the team's photo where there is one, otherwise the soft body figure for its area. */
function Thumb({ item, tone }: { item: PlanItem; tone: number }) {
  const p = exercisePicture(item.exercise.slug, item.exercise.region);
  return (
    <span className={`nx-pt ${p.photo ? "" : `t${tone}`}`}>
      <img src={p.src} alt="" className={p.photo ? "th" : "body"} style={p.position ? { objectPosition: p.position } : undefined} />
    </span>
  );
}

/* ------------------------------------------------------------------ result pieces */

function DoneRing() {
  return (
    <span className="nx-ring mt-2 size-[112px]">
      <svg viewBox="0 0 40 40">
        <circle cx="20" cy="20" r="15.9" pathLength={100} />
        <circle className="p" cx="20" cy="20" r="15.9" pathLength={100} />
      </svg>
      <b>
        <NIco name="check" />
      </b>
    </span>
  );
}

/**
 * The three figures after an exercise and after the session: counted, correct form, streak.
 * "Correct form" here means a counted rep with no form problem flagged by the camera. QI Spine's own rule
 * for what counts as correct form is still to come from the tracking work; this is the app's existing measure.
 */
function Stats3({ lang, tallies, streak, holds = false }: { lang: Lang; tallies: Tally[]; streak: number; holds?: boolean }) {
  const en = lang === "en";
  const counted = tallies.reduce((n, t) => n + t.counted, 0);
  const target = tallies.reduce((n, t) => n + t.target, 0);
  const seen = tallies.filter((t) => t.good !== null);
  const good = seen.reduce((n, t) => n + (t.good ?? 0), 0);
  const seenCounted = seen.reduce((n, t) => n + t.counted, 0);
  return (
    <div className="nx-stats3">
      <div className="nx-g nx-stat">
        <small>{holds ? (en ? "Holds done" : "होल्ड पूरे") : en ? "Reps counted" : "गिनती"}</small>
        <b>
          {counted}
          <small>{en ? ` of ${target}` : ` / ${target}`}</small>
        </b>
      </div>
      <div className="nx-g nx-stat">
        <small>{en ? "No flag" : "कोई संकेत नहीं"}</small>
        <b>
          {seen.length ? good : "–"}
          {seen.length > 0 && <small>{en ? ` of ${seenCounted}` : ` / ${seenCounted}`}</small>}
        </b>
      </div>
      <div className="nx-g nx-stat">
        <small>{en ? "Streak" : "लगातार"}</small>
        <b>
          {streak}
          <small>{en ? (streak === 1 ? " day" : " days") : " दिन"}</small>
        </b>
      </div>
    </div>
  );
}

/** One exercise's good reps (or holds) per side, for exercises done on each side. */
interface RecapRow {
  name: { en: string; hi: string };
  sides: { side: "left" | "right"; good: number; total: number }[];
}

function recapRow(item: PlanItem, out: RunOutput): RecapRow | null {
  const def = getExercise(item.exercise.slug);
  if (!def || out.result.mode !== "camera") return null;
  const marks = def.kind === "reps" ? out.result.reps.map((r) => ({ side: r.side, ok: r.full })) : out.result.holds.map((h) => ({ side: h.side, ok: h.completed }));
  const sides = (["left", "right"] as const)
    .map((side) => {
      const mine = marks.filter((m) => m.side === side);
      return { side, good: mine.filter((m) => m.ok).length, total: mine.length };
    })
    .filter((x) => x.total > 0);
  return sides.length === 2 ? { name: def.name, sides } : null;
}

function After({
  lang,
  name,
  busy,
  error,
  painBefore,
  recap,
  tallies,
  streak,
  onDone,
}: {
  lang: Lang;
  name: string;
  busy: boolean;
  error: string | null;
  painBefore: number | null;
  recap: RecapRow[];
  tallies: Tally[];
  streak: number;
  onDone: (pain: number | null, comment: string, then: "home" | "report") => void;
}) {
  const [pain, setPain] = useState<number | null>(null);
  const [comment, setComment] = useState("");
  const [more, setMore] = useState(false);
  const en = lang === "en";
  return (
    <Flow lang={lang} slim>
      <div className="flex flex-1 flex-col items-center pt-2 text-center">
        <DoneRing />
        <h1 className="nx-h2 mt-[18px]">{en ? "Session complete" : "सेशन पूरा"}</h1>
        <p className="nx-sub mt-1.5">{en ? `Well done, ${name}. Your physio can see today's session.` : `बहुत बढ़िया, ${name}। आपके फ़िज़ियो आज का सेशन देख सकते हैं।`}</p>
        {tallies.length > 0 && <Stats3 lang={lang} tallies={tallies} streak={streak} />}
        {recap.length > 0 && (
          <section className="nx-g mt-3 flex w-full flex-col gap-3 p-4 text-left" aria-labelledby="lr">
            <h2 id="lr" className="nx-date">{en ? "Left and right" : "बायाँ और दायाँ"}</h2>
            {recap.map((r) => (
              <div key={r.name.en}>
                <p className="font-semibold">{r.name[lang]}</p>
                {r.sides.map((x) => (
                  <div key={x.side} className="mt-2">
                    <div className="flex justify-between text-sm">
                      <span>{x.side === "left" ? (en ? "Left" : "बायाँ") : en ? "Right" : "दायाँ"}</span>
                      <span className="text-ink-soft">{en ? `${x.good} of ${x.total} good` : `${x.total} में से ${x.good} सही`}</span>
                    </div>
                    <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-[rgba(31,51,80,.08)]">
                      <div className={`h-full rounded-full ${x.good >= x.total ? "bg-[#4a9d6a]" : "bg-[#f4a23a]"}`} style={{ width: `${(x.good / Math.max(1, x.total)) * 100}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            ))}
          </section>
        )}
        <div className="nx-g mt-3 w-full p-4 text-left">
          <p className="text-title">{en ? "How is your pain now?" : "अब आपका दर्द कितना है?"}</p>
          <div className="mt-2">
            <PainSlider value={pain} onChange={setPain} lang={lang} label={en ? "Pain now, 0 to 10" : "अब का दर्द, 0 से 10"} />
          </div>
          {painBefore !== null && pain !== null && (
            <p className="mt-3 text-center text-body text-ink-soft">
              {en ? `Before ${painBefore}, now ${pain}` : `पहले ${painBefore}, अब ${pain}`}
            </p>
          )}
        </div>
        {more ? (
          <textarea
            className="mt-3 w-full rounded-[22px] border border-field bg-white/80 p-3 text-base text-ink outline-none"
            rows={3}
            maxLength={2000}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder={en ? "Anything that was confusing, didn't work, or you liked" : "जो समझ नहीं आया, काम नहीं किया, या अच्छा लगा"}
            aria-label={en ? "Comment on the session" : "सेशन पर टिप्पणी"}
          />
        ) : (
          <button type="button" className="nx-txtb !pb-0" onClick={() => setMore(true)}>
            {en ? "Tell us about today's session" : "आज के सेशन के बारे में बताएँ"}
          </button>
        )}
      </div>
      <Foot>
        <ErrorText>{error}</ErrorText>
        <button type="button" disabled={pain === null || busy} onClick={() => onDone(pain, comment, "report")} className="nx-pb">
          {busy ? (en ? "Saving…" : "सेव हो रहा है…") : en ? "View session report / PDF" : "सेशन रिपोर्ट / PDF देखें"}
        </button>
        <button type="button" disabled={pain === null || busy} onClick={() => onDone(pain, comment, "home")} className="nx-txtb disabled:opacity-50">
          {en ? "Save and go Home" : "सेव करके होम जाएँ"}
        </button>
      </Foot>
    </Flow>
  );
}

/* ------------------------------------------------------------------ the frame of the session's light screens */

/** A light, full-height screen of the session flow, with the Kynex AI button. `slim` keeps it narrow on a computer. */
function Flow({ lang, children, slim = false }: { lang: Lang; children: ReactNode; slim?: boolean }) {
  return (
    <main className="min-h-dvh">
      <div className={`nx-page mx-auto flex min-h-dvh flex-col px-4 py-5 lg:px-6 lg:py-8 ${slim ? "max-w-[560px]" : "max-w-[1040px]"}`}>{children}</div>
      <KynexAI lang={lang} />
    </main>
  );
}

function TopBar({ left, caption }: { left: ReactNode; caption: string }) {
  return (
    <div className="flex min-h-[46px] items-center gap-2">
      {left}
      <p className="flex-1 text-center text-note uppercase tracking-[.08em] text-ink-soft">{caption}</p>
      <span className="w-[46px]" />
    </div>
  );
}

function RoundLink({ label, icon, onClick, disabled }: { label: string; icon: "back" | "home"; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" aria-label={label} disabled={disabled} onClick={onClick} className="nx-rb nx-g disabled:opacity-50">
      <NIco name={icon} />
    </button>
  );
}

/** The bottom of a flow screen: the main button, kept clear of the Kynex AI button on a phone. */
function Foot({ children }: { children: ReactNode }) {
  return <div className="sticky bottom-0 z-20 mt-auto flex w-full flex-col bg-white/95 py-3 pr-[76px] pb-[max(12px,env(safe-area-inset-bottom))] backdrop-blur lg:max-w-[420px] lg:self-center lg:pr-0">{children}</div>;
}

export function SymptomForm({ lang, sessionId, onClose }: { lang: Lang; sessionId: string | null; onClose: () => void }) {
  const [pain, setPain] = useState<number | null>(null);
  const [text, setText] = useState("");
  const [state, setState] = useState<"edit" | "busy" | "sent">("edit");
  const [error, setError] = useState<string | null>(null);
  if (state === "sent") {
    return (
      <div className="card p-4 text-ink">
        <p className="font-semibold">{lang === "en" ? "Sent to your clinic." : "आपके क्लिनिक को भेज दिया गया।"}</p>
        <p className="text-sm text-ink-soft">{lang === "en" ? "If it's severe or urgent, stop and call the clinic." : "अगर यह गंभीर है, तो रुकिए और क्लिनिक को फ़ोन कीजिए।"}</p>
        <Button className="mt-2" onClick={onClose}>
          OK
        </Button>
      </div>
    );
  }
  return (
    <div className="card flex flex-col gap-3 p-4 text-ink">
      <p className="font-semibold">{lang === "en" ? "What are you feeling?" : "आप क्या महसूस कर रहे हैं?"}</p>
      <textarea className={inputCls} rows={3} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} />
      <p className="text-sm font-medium">{lang === "en" ? "Pain now (optional)" : "अभी दर्द कितना है (चाहें तो बताइए)"}</p>
      <PainScale value={pain} onChange={setPain} lang={lang} label={lang === "en" ? "Pain now, 0 to 10" : "अभी दर्द, 0 से 10"} />
      <ErrorText>{error}</ErrorText>
      <div className="flex gap-2">
        <Button
          disabled={state === "busy" || (!text.trim() && pain === null)}
          onClick={async () => {
            setState("busy");
            try {
              await must(reportSymptom({ pain, text, sessionId }));
              setState("sent");
            } catch (e) {
              setError((e as Error).message);
              setState("edit");
            }
          }}
        >
          {lang === "en" ? "Send to my clinic" : "क्लिनिक को भेजें"}
        </Button>
        <Button tone="plain" onClick={onClose}>
          {lang === "en" ? "Cancel" : "रद्द करें"}
        </Button>
      </div>
    </div>
  );
}
