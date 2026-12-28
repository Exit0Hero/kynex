import {
  finishSession,
  getGetSessionQueryKey,
  getGetTodayQueryKey,
  getListExercisesQueryKey,
  getListMySessionsQueryKey,
  getSession,
  reportSymptom,
  saveSessionExercise,
  startSession,
  useGetToday,
  useListExercises,
  useListMySessions,
  type CheckInFlag,
  type ExerciseSummary,
  type FeedbackTag,
  type Me,
  type PlanItem,
} from "@kynex/api-client-react";
import { findExercise, getExercise, getVideoExercise } from "@kynex/motion";
import { useQueries, useQueryClient } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { ExtremePainSheet } from "../PatientHome.tsx";
import { useLocation } from "wouter";
import { ExerciseRun, type RunOutput } from "../../components/ExerciseRun.tsx";
import { FourThings } from "../../components/next/FourThings.tsx";
import { KynexAI } from "../../components/next/KynexAI.tsx";
import { NIco } from "../../components/next/NIco.tsx";
import { PainSlider } from "../../components/next/PainSlider.tsx";
import { Button, ErrorText, FEELINGS, inputCls, Loading, PainScale } from "../../components/ui.tsx";
import { must, ok } from "../../lib/api.ts";
import { markedHard } from "../../lib/commentary.ts";
import { repTally } from "../../lib/halves.ts";
import { useLang } from "../../lib/lang.ts";
import { exercisePicture } from "../../lib/pictures.ts";
import { streakDays } from "../../lib/progress.ts";
import { unlockSounds } from "../../lib/sounds.ts";
import { askMotionPermission } from "../../lib/tilt.ts";
import { saveVideo } from "../../lib/videos.ts";
import { hasClips, speak, stopSpeaking } from "../../lib/voice.ts";
import { nameAndDose } from "../../lib/guidance.ts";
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
  | { kind: "run"; index: number; mode: "camera" | "manual"; cameraFallback?: string | null }
  | { kind: "feeling"; index: number; out: RunOutput }
  | { kind: "after" };

/** Under the session, the video exercises come first (the two with little movement to see last), then the camera ones. */
const TRY_FIRST = [
  "wall-push-ups",
  "corner-stretch",
  "side-walking",
  "ball-squats",
  "rows-medium-band",
  "glutes-all-fours-foam-pads",
  "squats-foam-pad",
  "lats-light-band",
  "lower-traps-wall-band",
  "lower-traps-ball",
  "hip-abduction-gluteus-medius",
  "hip-abduction-gluteus-minimus",
  "hamstring-stretch-belt",
  "diaphragmatic-breathing",
  "pelvic-tilts-ball",
];
const tryOrder = (e: ExerciseSummary) => (TRY_FIRST.includes(e.slug) ? TRY_FIRST.indexOf(e.slug) : TRY_FIRST.length);

/** An exercise that isn't in the plan, at its usual dose, to try on its own. */
function tryItem(exercise: ExerciseSummary): PlanItem | null {
  const dose = findExercise(exercise.slug)?.dose;
  if (!dose) return null;
  return { id: `try-${exercise.slug}`, exercise, sets: dose.sets, reps: dose.reps ?? null, holdSeconds: dose.holdSeconds ?? null, restSeconds: dose.restSeconds, weekdays: [], timesPerDay: 1, side: "both", note: "", today: true };
}

export function SessionPlayer({ me }: { me: Me }) {
  const libraryQ = useListExercises({ query: { queryKey: getListExercisesQueryKey(), enabled: me.testAccount } });
  // Test app (D-094): one exercise from the list below the session, opened on its own.
  const [solo, setSolo] = useState<PlanItem | null>(null);
  // The pain score already chosen, kept when going to one of those exercises and back.
  const [chosenPain, setChosenPain] = useState<number | null>(null);
  const todayQ = useGetToday({ query: { queryKey: getGetTodayQueryKey(), staleTime: Infinity, refetchOnWindowFocus: false } });
  const today = ok(todayQ);
  const [lang] = useLang();
  if (!today) return <Flow lang={lang}>{todayQ.isError ? <p>Can't reach Kynex.</p> : <Loading />}</Flow>;
  if (!today.plan?.items.length) {
    return (
      <Flow lang={lang}>
        <p className="mt-6">{lang === "en" ? "Your physio hasn't set your exercises yet." : "आपके फ़िज़ियो ने अभी एक्सरसाइज़ तय नहीं की हैं।"}</p>
      </Flow>
    );
  }
  // Today's exercises (or, on a rest day, the whole plan), minus any already done in an unfinished session.
  const due = today.plan.items.filter((i) => i.today);
  const done = new Set(today.inProgress?.doneItemIds ?? []);
  const all = due.length ? due : today.plan.items;
  const items = all.filter((i) => !done.has(i.id));
  const name = me.displayName.split(/\s+/)[0] ?? me.displayName;
  const resumeId = today.inProgress?.id ?? null;
  if (solo) return <Player key={solo.id} items={[solo]} offset={0} total={1} resumeId={resumeId} lang={lang} name={name} startPain={chosenPain} solo={{ onBack: () => setSolo(null) }} />;
  // Testers can also try every exercise that isn't in their plan. Real patients only see what their physio set.
  const planned = new Set(today.plan.items.map((i) => i.exercise.slug));
  const more = me.testAccount
    ? (ok(libraryQ)?.exercises ?? [])
        .filter((e) => !e.hidden && !planned.has(e.slug))
        .sort((a, b) => tryOrder(a) - tryOrder(b))
        .flatMap((e) => tryItem(e) ?? [])
    : [];
  // After a resume, keep numbering the whole session ("3 of 5"), not just what's left.
  return <Player items={items} offset={all.length - items.length} total={all.length} resumeId={resumeId} lang={lang} name={name} extras={more} startPain={chosenPain} onTry={(item, pain) => (setChosenPain(pain), setSolo(item))} />;
}

/** Quick feedback a patient can tap after an exercise (all optional). */
const FEEDBACK: { key: FeedbackTag; en: string; hi: string }[] = [
  { key: "unclear", en: "I didn't understand the exercise", hi: "एक्सरसाइज़ समझ नहीं आई" },
  { key: "not-counted", en: "The app didn't count properly", hi: "ऐप ने ठीक से नहीं गिना" },
  { key: "not-seen", en: "The camera couldn't see me", hi: "कैमरा मुझे नहीं देख पाया" },
  { key: "hurt", en: "It hurt", hi: "दर्द हुआ" },
  { key: "too-easy", en: "Too easy", hi: "बहुत आसान" },
  { key: "too-hard", en: "Too hard", hi: "बहुत कठिन" },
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
  /** Counted reps that did not go all the way (camera only). */
  short?: number;
}

function tallyOf(item: PlanItem, out: RunOutput): Tally {
  const def = findExercise(item.exercise.slug);
  const r = out.result;
  const isReps = def?.kind === "reps";
  const alternating = def?.laterality === "alternating";
  // Left-then-right exercises are done once per side. An alternating one (neck rotation...) counts a turn each way as one
  // rep, so it is not doubled (project head, 17 Dec 2026).
  const sides = def && def.laterality === "unilateral" && item.side === "both" ? 2 : 1;
  const target = item.sets * sides * (isReps ? (item.reps ?? def?.dose.reps ?? 10) : 1);
  // Every rep the camera counted is counted, whatever its form; the ones with a form note are "need a correction".
  if (r.mode === "camera" && isReps) {
    const t = repTally(r.reps, alternating);
    return { counted: t.done, target, good: t.done - t.flawed, short: t.short };
  }
  const counted = isReps ? r.repsFull : r.holdsDone;
  const good = r.mode !== "camera" ? null : r.holds.filter((h) => h.completed && h.faults.length === 0).length;
  return { counted, target, good };
}

function Player({
  items,
  offset,
  total,
  resumeId,
  lang,
  name,
  extras = [],
  onTry,
  solo,
  startPain,
}: {
  items: PlanItem[];
  offset: number;
  total: number;
  resumeId: string | null;
  lang: Lang;
  name: string;
  /** Exercises outside the plan, listed under the session to try one at a time. */
  extras?: PlanItem[];
  onTry?: (item: PlanItem, pain: number | null) => void;
  /** This is one of those exercises, on its own, with the way back to the list. */
  solo?: { onBack: () => void };
  startPain: number | null;
}) {
  const [, navigate] = useLocation();
  const qc = useQueryClient();
  const en = lang === "en";
  const [sessionId, setSessionId] = useState<string | null>(resumeId);
  const [step, setStep] = useState<Step>(resumeId && !items.length ? { kind: "after" } : { kind: "start" });
  const [voiceOn, setVoiceOn] = useState(true);
  // The camera the patient chose last time (front or back) is remembered on this phone.
  const [facing] = useState<"user" | "environment">(savedFacing);
  const [feeling, setFeeling] = useState<string>("");
  const [more, setMore] = useState(false);
  const [tags, setTags] = useState<FeedbackTag[]>([]);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [alarm, setAlarm] = useState(false);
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
    unlockSounds();
    // An exercise shown by video: no camera; watch and count by tapping.
    if (getVideoExercise(items[index]!.exercise.slug)) return setStep({ kind: "run", index, mode: "manual" });
    // iPhones only share the motion sensor (for the phone level check) when asked inside a tap.
    askMotionPermission();
    const item = items[index]!;
    const def = getExercise(item.exercise.slug);
    // First the exercise and how many (phone test, 27 Dec 2026: "what exercise am I doing?"). Until the whole line has Fola
    // clips, the name alone is said (it has a clip).
    if (def) {
      const intro = nameAndDose(def.name, { reps: def.kind === "reps", perSet: item.reps ?? def.dose.reps ?? 10, sets: item.sets, holdSeconds: item.holdSeconds ?? def.dose.holdSeconds ?? 10 });
      say(hasClips(intro, lang) ? intro : def.name);
    }
    // The care note is not on screen, so it is said once here. The camera screen then says "Get into position".
    const care = def?.precautions.length ? def.precautions : null;
    if (care) say(W(`Take care. ${care.map((p) => p.en).join(" ")}`, `ध्यान रखिए। ${care.map((p) => p.hi).join(" ")}`));
    setStep({ kind: "run", index, mode: "camera" });
  };

  async function end(status: "completed" | "stopped", painAfter: number | null, comment: string, then: "home" | "report") {
    if (!sessionId) return;
    setBusy(true);
    setError(null);
    try {
      await must(finishSession(sessionId, { painAfter, status, comment: comment.trim() || null }));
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
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  /** Saves the exercise just done (with how it felt), then goes on: the next exercise, the end, or Home. */
  async function saveResult(index: number, out: RunOutput, then: "next" | "home") {
    const item = items[index]!;
    // Sound and the level sensor must be asked for inside this tap, before anything is awaited.
    if (then === "next" && index + 1 < items.length) {
      unlockSounds();
      askMotionPermission();
    }
    setBusy(true);
    setError(null);
    try {
      const saved = await must(
        saveSessionExercise(sessionId!, {
          ...out.result,
          itemId: solo ? null : item.id,
          exerciseSlug: item.exercise.slug,
          feeling: (feeling || null) as never,
          feedbackTags: tags,
          feedbackNote: note.trim() || null,
        }),
      );
      // The video stays on this phone, filed under the saved result.
      if (out.video) await saveVideo({ id: saved.id, ...out.video, savedAt: Date.now() });
      const row = recapRow(item, out);
      if (row) setRecap((r) => [...r, row]);
      setTallies((t) => [...t, tallyOf(item, out)]);
      setTags([]);
      setNote("");
      setFeeling("");
      setMore(false);
      if (then === "home") {
        await qc.invalidateQueries();
        navigate("/");
      } else if (index + 1 < items.length) openCamera(index + 1);
      // Tried in the middle of an unfinished session: it is kept there, and the session can still be carried on.
      else if (solo && resumeId) solo.onBack();
      else setStep({ kind: "after" });
    } catch (e) {
      setError((e as Error).message);
    } finally {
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
        more={extras}
        onTry={onTry}
        solo={solo}
        startPain={startPain}
        busy={busy}
        error={error}
        onStart={async (pain, flags) => {
          if (sessionId) return openCamera(0);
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
            if (s.stopped) {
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
            : "आपका एक जवाब चेतावनी का संकेत हो सकता है, इसलिए आज एक्सरसाइज़ न करें। आपके फ़िज़ियो आपको कॉल करेंगे। दोबारा एक्सरसाइज़ से पहले उनसे बात कीजिए।"}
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
          key={`${step.index}-${step.mode}`}
          def={def}
          item={item}
          mode={step.mode}
          encourage={hard.has(item.exercise.slug)}
          facing={facing}
          lang={lang}
          voiceOn={voiceOn}
          setVoiceOn={setVoiceOn}
          onFinish={(out) => setStep({ kind: "feeling", index: step.index, out })}
          onManual={(cameraError) => setStep({ kind: "run", index: step.index, mode: "manual", cameraFallback: cameraError ?? "Camera could not start" })}
          cameraFallback={step.cameraFallback ?? null}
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
          right={
            <button type="button" aria-label={en ? "Report extreme pain" : "बहुत तेज़ दर्द बताएँ"} onClick={() => setAlarm(true)} className="nx-rb nx-g !text-[#d64545]">
              <NIco name="alert" />
            </button>
          }
        />
        {alarm && <ExtremePainSheet en={en} name={name} onClose={() => setAlarm(false)} />}
        <div className="flex flex-1 flex-col items-center pt-2 text-center">
          <DoneRing done={!stopped || t.counted > 0} />
          <h1 className="nx-h2 mt-4">{stopped ? (en ? "Exercise stopped" : "एक्सरसाइज़ रोकी गई") : en ? "Exercise complete" : "एक्सरसाइज़ पूरी"}</h1>
          <p className="nx-sub mt-2">
            {stopped
              ? t.counted === 0
                ? en ? `No ${def.kind === "reps" ? "reps were" : "hold was"} counted for ${def.name.en} this time.` : `इस बार ${def.name.hi} में कुछ गिना नहीं गया।`
                : en ? `What you did of ${def.name.en} is kept.` : `${def.name.hi} में जो किया, वह सेव है।`
              : en ? `Nice work, ${name}. ${def.name.en} is done.` : `बहुत बढ़िया, ${name}। ${def.name.hi} पूरा हुआ।`}
          </p>
          <ExerciseSummary lang={lang} item={item} out={step.out} t={t} streak={streak} holds={def.kind !== "reps"} />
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
              {en ? "Your video is kept on this phone only. Kynex saves the counts and your movement (no picture)." : "आपका वीडियो सिर्फ़ इसी फ़ोन पर रहता है। Kynex सिर्फ़ गिनती और आपकी गति (बिना तस्वीर) सेव करता है।"}
            </p>
          )}
        </div>
        <Foot>
          <ErrorText>{error}</ErrorText>
          <button type="button" className="nx-pb" disabled={busy} onClick={() => saveResult(step.index, step.out, "next")}>
            {busy ? (en ? "Saving…" : "सेव हो रहा है…") : last ? (solo ? (en ? "Finish" : "पूरा करें") : en ? "Finish session" : "सेशन पूरा करें") : (
              <>
                <NIco name="play" />
                {en ? "Next exercise" : "अगली एक्सरसाइज़"}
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
  more,
  onTry,
  solo,
  startPain,
  busy,
  error,
  onStart,
}: {
  lang: Lang;
  items: PlanItem[];
  /** A session left unfinished earlier: the pain score was already given, so it is not asked again. */
  resuming: boolean;
  more: PlanItem[];
  onTry?: (item: PlanItem, pain: number | null) => void;
  solo?: { onBack: () => void };
  startPain: number | null;
  busy: boolean;
  error: string | null;
  onStart: (pain: number, flags: CheckInFlag[]) => void;
}) {
  const [, navigate] = useLocation();
  const [pain, setPain] = useState<number | null>(startPain);
  // null = not answered; [] = "No, all as before"; otherwise the warning signs picked.
  const [flags, setFlags] = useState<CheckInFlag[] | null>(ASK_WARNING_SIGNS ? null : []);
  const [confirm, setConfirm] = useState(false);
  const en = lang === "en";
  const toggle = (id: CheckInFlag) => setFlags((f) => (f?.includes(id) ? f.filter((x) => x !== id) : [...(f ?? []), id]));
  const chip = (on: boolean) => `min-h-11 rounded-full border px-4 text-sm ${on ? "border-[#28405d] bg-[#28405d] font-semibold text-white" : "border-white bg-white/60"}`;
  const ready = resuming || (pain !== null && flags !== null);
  const minutes = sessionMinutes(items);
  return (
    <Flow lang={lang}>
      <TopBar
        left={<RoundLink label={solo ? (en ? "Back to the list" : "सूची पर वापस") : en ? "Back to Home" : "होम पर वापस"} icon="back" onClick={() => (solo ? solo.onBack() : navigate("/"))} />}
        caption={solo ? (en ? "One exercise" : "एक एक्सरसाइज़") : en ? "Today's session" : "आज का सेशन"}
      />
      <div className="grid lg:mt-4 lg:grid-cols-[1.15fr_1fr] lg:items-start lg:gap-4">
        <div>
          {resuming && solo ? (
            <h1 className="nx-h2 mt-3">{items[0]?.exercise.name[lang]}</h1>
          ) : resuming ? (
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
          <p className="nx-lbl !mt-4 lg:!mt-3">{en ? "Four small things" : "चार छोटी बातें"}</p>
          <FourThings lang={lang} />
        </div>
      </div>
      <p className="nx-lbl">
        {items.length} {en ? (items.length === 1 ? "exercise" : "exercises") : "एक्सरसाइज़"} · {en ? `about ${minutes} ${minutes === 1 ? "minute" : "minutes"}` : `लगभग ${minutes} मिनट`}
      </p>
      <div className={`nx-car ${items.length > 4 ? "many" : ""}`}>
        {items.map((i, n) => (
          <div key={i.id} className="nx-g nx-cc">
            <Thumb item={i} tone={n % 3} />
            <h3>{i.exercise.name[lang]}</h3>
            <p>{doseLine(i, lang)}</p>
            {i.note && <p className="!text-ink">{i.note}</p>}
          </div>
        ))}
      </div>
      {/* Kept clear of the Kynex button on a phone. */}
      <div className="mt-3 w-full pr-[76px] lg:mx-auto lg:max-w-[420px] lg:pr-0">
        <ErrorText>{error}</ErrorText>
        <button type="button" disabled={!ready || busy} onClick={() => (flags?.length ? setConfirm(true) : onStart(pain ?? 0, []))} className="nx-pb">
          <NIco name="play" />
          {resuming && !solo ? (en ? "Continue" : "जारी रखें") : en ? "Start" : "शुरू करें"}
        </button>
      </div>
      {more.length > 0 && (
        <>
          <p className="nx-lbl">{en ? `${more.length} more to try, one at a time` : `${more.length} और एक्सरसाइज़, एक-एक करके आज़माएँ`}</p>
          <div className="nx-g nx-list nx-more">
            {more.map((i, n) => (
              <button key={i.id} type="button" className="nx-row" disabled={busy} onClick={() => onTry?.(i, pain)}>
                <Thumb item={i} tone={n % 3} />
                <span className="rl">
                  {i.exercise.name[lang]}
                  <small>{doseLine(i, lang)}</small>
                </span>
                <span className="text-[#8a94a0]">
                  <NIco name="chev" />
                </span>
              </button>
            ))}
          </div>
          {/* Keeps the last row clear of the Kynex button. */}
          <div className="h-20 shrink-0 lg:h-4" />
        </>
      )}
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
  const side = i.exercise.laterality === "unilateral" ? (i.side === "both" ? (en ? " each side" : " हर तरफ़") : i.side === "left" ? (en ? " · left" : " · लेफ़्ट") : en ? " · right" : " · राइट") : "";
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

/** The green tick is for something done. Stopped with nothing counted: a quiet grey ring, no tick. */
export function DoneRing({ done = true }: { done?: boolean }) {
  return (
    <span className={`nx-ring mt-2 size-[112px] ${done ? "" : "quiet"}`}>
      <svg viewBox="0 0 40 40">
        <circle cx="20" cy="20" r="15.9" pathLength={100} />
        <circle className="p" cx="20" cy="20" r="15.9" pathLength={100} />
      </svg>
      <b>
        <NIco name={done ? "check" : "clock"} />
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
        <small>{en ? "Correct form" : "सही तरीका"}</small>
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
  // Every counted rep counts; "good" is the ones with no form note (the others need a correction).
  const marks = def.kind === "reps" ? out.result.reps.filter((r) => r.full).map((r) => ({ side: r.side, ok: r.faults.length === 0 })) : out.result.holds.filter((h) => h.completed).map((h) => ({ side: h.side, ok: h.faults.length === 0 }));
  const sides = (["left", "right"] as const)
    .map((side) => {
      const mine = marks.filter((m) => m.side === side);
      return { side, good: mine.filter((m) => m.ok).length, total: mine.length };
    })
    .filter((x) => x.total > 0);
  return sides.length === 2 ? { name: def.name, sides } : null;
}

/**
 * After one exercise: how many reps were done, and how many of those need a correction (project head, 17 Dec 2026:
 * every rep counts; form is highlighted, never a reason not to count). One card names the slip seen most.
 */
function ExerciseSummary({ lang, item, out, t, streak, holds }: { lang: Lang; item: PlanItem; out: RunOutput; t: Tally; streak: number; holds: boolean }) {
  const en = lang === "en";
  const camera = out.result.mode === "camera";
  const need = t.good === null ? 0 : Math.max(0, t.counted - t.good);
  const short = t.short ?? 0;
  const def = getExercise(item.exercise.slug);
  const topId = Object.entries(out.result.faultCounts).sort((a, b) => b[1] - a[1])[0]?.[0];
  const slip = camera && need > 0 && topId ? def?.faults.find((f) => f.id === topId) : undefined;
  const pic = exercisePicture(item.exercise.slug, item.exercise.region);
  return (
    <div className="w-full">
      {t.counted > 0 && (
        <div className="nx-g nx-sum">
          <p className="nx-sumnum">
            <b>{t.counted}</b>
            <small>{holds ? (en ? (t.counted === 1 ? "hold done" : "holds done") : "होल्ड पूरे") : en ? (t.counted === 1 ? "rep done" : "reps done") : "बार किया"}</small>
          </p>
          {camera && need > 0 && <span className="nx-needchip">{en ? (need === 1 ? "1 needs a correction" : `${need} need a correction`) : `${need} में सुधार चाहिए`}</span>}
          {/* A rep that did not go all the way is not "done well" (phone test, 27 Dec 2026). */}
          {camera && need === 0 && short > 0 && <span className="nx-needchip">{en ? (short === 1 ? "1 didn't go all the way" : `${short} didn't go all the way`) : `${short} पूरे नहीं गए`}</span>}
          {camera && need === 0 && short === 0 && <span className="nx-wellchip">{en ? `All ${t.counted} done well` : `सब ${t.counted} अच्छे से हुए`}</span>}
        </div>
      )}
      {slip && (
        <div className="nx-g nx-work">
          <span className="nx-pt">
            <img src={pic.src} alt="" className={pic.photo ? "th" : "body"} style={pic.position ? { objectPosition: pic.position } : undefined} />
          </span>
          <p>
            <small>{en ? "What to work on" : "किस पर ध्यान दें"}</small>
            <b>{slip.message[lang]}</b>
            <span>{slip.cue[lang]}</span>
            <em>{en ? "Your physio can see this too." : "आपके फ़िज़ियो भी यह देख सकते हैं।"}</em>
          </p>
        </div>
      )}
      <p className="nx-streakline">
        {en ? "Streak" : "लगातार"} <b>{streak}</b> {en ? (streak === 1 ? "day" : "days") : "दिन"}
      </p>
    </div>
  );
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
  // After a resume there are no figures here, so the session is taken as done.
  const did = tallies.length === 0 || tallies.some((t) => t.counted > 0);
  const en = lang === "en";
  return (
    <Flow lang={lang} slim>
      <div className="flex flex-1 flex-col items-center pt-2 text-center">
        <DoneRing done={did} />
        <h1 className="nx-h2 mt-4">{did ? (en ? "Session complete" : "सेशन पूरा") : en ? "Session ended" : "सेशन ख़त्म"}</h1>
        <p className="nx-sub mt-2">
          {did
            ? en ? `Well done, ${name}. Your physio can see today's session.` : `बहुत बढ़िया, ${name}। आपके फ़िज़ियो आज का सेशन देख सकते हैं।`
            : en ? `Nothing was counted today, ${name}. You can try again whenever you are ready.` : `आज कुछ गिना नहीं गया, ${name}। जब तैयार हों, फिर कोशिश कीजिए।`}
        </p>
        {tallies.length > 0 && <Stats3 lang={lang} tallies={tallies} streak={streak} />}
        {recap.length > 0 && (
          <section className="nx-g mt-3 flex w-full flex-col gap-3 p-4 text-left" aria-labelledby="lr">
            <h2 id="lr" className="nx-date">{en ? "Left and right" : "लेफ़्ट और राइट"}</h2>
            {recap.map((r) => (
              <div key={r.name.en}>
                <p className="font-semibold">{r.name[lang]}</p>
                {r.sides.map((x) => (
                  <div key={x.side} className="mt-2">
                    <div className="flex justify-between text-sm">
                      <span>{x.side === "left" ? (en ? "Left" : "लेफ़्ट") : en ? "Right" : "राइट"}</span>
                      <span className="text-ink-soft">
                        {en ? `${x.total} done · ${x.good >= x.total ? "all well" : `${x.total - x.good} need a correction`}` : `${x.total} पूरे · ${x.good >= x.total ? "सब ठीक" : `${x.total - x.good} में सुधार चाहिए`}`}
                      </span>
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
        <button type="button" disabled={pain === null || busy} onClick={() => onDone(pain, comment, "home")} className="nx-pb">
          {busy ? (en ? "Saving…" : "सेव हो रहा है…") : en ? "Done" : "हो गया"}
        </button>
        <button type="button" disabled={pain === null || busy} onClick={() => onDone(pain, comment, "report")} className="nx-txtb disabled:opacity-50">
          {en ? "See my report" : "मेरी रिपोर्ट देखें"}
        </button>
      </Foot>
    </Flow>
  );
}

/* ------------------------------------------------------------------ the frame of the session's light screens */

/** A light, full-height screen of the session flow, with the Kynex button. `slim` keeps it narrow on a computer. */
export function Flow({ lang, children, slim = false }: { lang: Lang; children: ReactNode; slim?: boolean }) {
  return (
    <main className="min-h-dvh">
      <div className={`nx-page mx-auto flex min-h-dvh flex-col px-4 py-5 lg:px-6 lg:py-8 ${slim ? "max-w-[560px]" : "max-w-[1040px]"}`}>{children}</div>
      <KynexAI lang={lang} />
    </main>
  );
}

function TopBar({ left, caption, right }: { left: ReactNode; caption: string; right?: ReactNode }) {
  return (
    <div className="flex min-h-[46px] items-center gap-2">
      {left}
      <p className="flex-1 text-center text-note uppercase tracking-[.08em] text-ink-soft">{caption}</p>
      {right ?? <span className="w-[46px]" />}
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

/** The bottom of a flow screen: the main button, kept clear of the Kynex button on a phone. */
function Foot({ children }: { children: ReactNode }) {
  return <div className="mt-auto flex w-full flex-col pr-[76px] pt-4 lg:max-w-[420px] lg:self-center lg:pr-0">{children}</div>;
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
