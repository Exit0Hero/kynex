import {
  finishSession,
  getGetTodayQueryKey,
  reportSymptom,
  saveSessionExercise,
  startSession,
  useGetToday,
  type CheckInFlag,
  type FeedbackTag,
  type Me,
  type PlanItem,
} from "@kynex/api-client-react";
import { getExercise } from "@kynex/motion";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useLocation } from "wouter";
import { ExerciseRun, type RunOutput } from "../../components/ExerciseRun.tsx";
import { summaryLines } from "../../lib/exercise-summary.ts";
import { APP_BUILD } from "../../lib/engine.ts";
import { LangSwitch } from "../../components/LangSwitch.tsx";
import { Button, ErrorText, FEELINGS, inputCls, Loading, PainScale } from "../../components/ui.tsx";
import { must, ok } from "../../lib/api.ts";
import { doseText } from "../../lib/labels.ts";
import { useLang } from "../../lib/lang.ts";
import { unlockSounds } from "../../lib/sounds.ts";
import { askMotionPermission } from "../../lib/tilt.ts";
import { saveVideo } from "../../lib/videos.ts";
import { canSpeak, speak, stopSpeaking } from "../../lib/voice.ts";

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

type Step =
  | { kind: "checkin" }
  | { kind: "red-flag" }
  | { kind: "intro"; index: number }
  | { kind: "run"; index: number; mode: "camera" | "manual"; cameraFallback?: string | null }
  | { kind: "feeling"; index: number; out: RunOutput }
  | { kind: "after" };

export function SessionPlayer({ me: _me }: { me: Me }) {
  const todayQ = useGetToday({ query: { queryKey: getGetTodayQueryKey(), staleTime: Infinity, refetchOnWindowFocus: false } });
  const today = ok(todayQ);
  const [lang] = useLang();
  if (!today) return <Frame lang={lang}>{todayQ.isError ? <p>Can't reach Kynex.</p> : <Loading />}</Frame>;
  if (!today.plan?.items.length) {
    return (
      <Frame lang={lang}>
        <p>{lang === "en" ? "Your doctor hasn't set your exercises yet." : "आपके डॉक्टर ने अभी व्यायाम तय नहीं किए हैं।"}</p>
      </Frame>
    );
  }
  // Today's exercises (or, on a rest day, the whole plan), minus any already done in an unfinished session.
  const due = today.plan.items.filter((i) => i.today);
  const done = new Set(today.inProgress?.doneItemIds ?? []);
  const all = due.length ? due : today.plan.items;
  const items = all.filter((i) => !done.has(i.id));
  // After a resume, keep numbering the whole session ("Exercise 3 of 5"), not just what's left.
  return <Player items={items} offset={all.length - items.length} total={all.length} resumeId={today.inProgress?.id ?? null} lang={lang} />;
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

function Player({ items, offset, total, resumeId, lang }: { items: PlanItem[]; offset: number; total: number; resumeId: string | null; lang: Lang }) {
  const [, navigate] = useLocation();
  const qc = useQueryClient();
  const [sessionId, setSessionId] = useState<string | null>(resumeId);
  const [step, setStep] = useState<Step>(resumeId ? (items.length ? { kind: "intro", index: 0 } : { kind: "after" }) : { kind: "checkin" });
  const [voiceOn, setVoiceOn] = useState(true);
  // The camera the patient chose last time (front or back) is remembered on this phone.
  const [facing, setFacingState] = useState<"user" | "environment">(savedFacing);
  const setFacing = (f: "user" | "environment") => {
    setFacingState(f);
    try {
      localStorage.setItem(CAMERA_KEY, f);
    } catch {
      /* private mode: just this session */
    }
  };
  const [tags, setTags] = useState<FeedbackTag[]>([]);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stoppedEarly, setStoppedEarly] = useState(false);
  // For the recap: pain at the check-in, and each exercise's left / right results.
  const [painBefore, setPainBefore] = useState<number | null>(null);
  const [recap, setRecap] = useState<RecapRow[]>([]);

  const say = (t: { en: string; hi: string }) => voiceOn && speak(t, lang);
  const next = (index: number) => (index + 1 < items.length ? setStep({ kind: "intro", index: index + 1 }) : setStep({ kind: "after" }));

  async function end(status: "completed" | "stopped", painAfter: number | null, comment: string) {
    if (!sessionId) return;
    setBusy(true);
    setError(null);
    try {
      await must(finishSession(sessionId, { painAfter, status, comment: comment.trim() || null }));
      stopSpeaking();
      await qc.invalidateQueries();
      navigate(`/reports/${sessionId}`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function saveResult(index: number, out: RunOutput, feeling: string) {
    const item = items[index]!;
    setBusy(true);
    setError(null);
    try {
      const saved = await must(
        saveSessionExercise(sessionId!, {
          ...out.result,
          itemId: item.id,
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
      setTags([]);
      setNote("");
      next(index);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  /* ---------------------------------------------------------- check-in */
  if (step.kind === "checkin") return <CheckIn lang={lang} onStart={async (pain, flags) => {
    setBusy(true);
    setError(null);
    try {
      // Speaking inside the tap unlocks the voice on iPhones.
      say(W("Let's begin.", "चलिए शुरू करते हैं।"));
      setPainBefore(pain);
      const s = await must(startSession({ pain, redFlags: flags }));
      setSessionId(s.id);
      setStep(s.stopped ? { kind: "red-flag" } : { kind: "intro", index: 0 });
      if (s.stopped) await qc.invalidateQueries();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }} busy={busy} error={error} />;

  if (step.kind === "red-flag") {
    return (
      <Frame lang={lang}>
        <p className="text-xs font-bold uppercase tracking-[.12em] text-[#ffae66]">{lang === "en" ? "Session paused" : "सेशन रुका"}</p>
        <h1 className="h-display text-[28px]">{lang === "en" ? "We've told your clinic" : "हमने आपके क्लिनिक को बता दिया है"}</h1>
        <p className="text-[#DCE3E9]">
          {lang === "en"
            ? "One of your answers can be a warning sign, so please don't exercise today. Your physio will call you. Please speak to them before exercising again."
            : "आपका एक जवाब चेतावनी का संकेत हो सकता है, इसलिए आज व्यायाम न करें। आपके फ़िज़ियो आपको कॉल करेंगे। दोबारा व्यायाम से पहले उनसे बात कीजिए।"}
        </p>
        <div className="rounded-2xl bg-bad/20 p-4">
          <p className="font-bold">{lang === "en" ? "Severe pain, or can't move your legs?" : "बहुत तेज़ दर्द, या पैर नहीं हिला पा रहे?"}</p>
          <p className="text-sm text-[#DCE3E9]">{lang === "en" ? "Call 112 now." : "अभी 112 पर कॉल कीजिए।"}</p>
          <a href="tel:112" className="mt-3 flex min-h-12 items-center justify-center rounded-full bg-bad font-bold text-white">
            {lang === "en" ? "Call 112" : "112 पर कॉल करें"}
          </a>
        </div>
        <button type="button" className="btn-secondary" onClick={() => navigate("/")}>
          {lang === "en" ? "Back to home" : "होम पर वापस"}
        </button>
      </Frame>
    );
  }

  /* ---------------------------------------------------------- one exercise */
  if (step.kind === "intro" || step.kind === "run" || step.kind === "feeling") {
    const item = items[step.index]!;
    const def = getExercise(item.exercise.slug);
    if (!def) return <Frame lang={lang}>Unknown exercise.</Frame>;
    if (step.kind === "run") {
      return (
        <ExerciseRun
          key={`${step.index}-${step.mode}`}
          def={def}
          item={item}
          mode={step.mode}
          facing={facing}
          lang={lang}
          voiceOn={voiceOn}
          setVoiceOn={setVoiceOn}
          onFinish={(out) => setStep({ kind: "feeling", index: step.index, out })}
          onManual={(cameraError) => setStep({ kind: "run", index: step.index, mode: "manual", cameraFallback: cameraError ?? "Camera could not start" })}
          cameraFallback={step.cameraFallback ?? null}
          rangeLevel={item.rangeLevel}
        />
      );
    }
    if (step.kind === "feeling") {
      const r = step.out.result;
      return (
        <Frame lang={lang} sessionId={sessionId}>
          <p className="text-sm text-[#A9B7C3]">
            {lang === "en" ? `Exercise ${offset + step.index + 1} of ${total}` : `व्यायाम ${offset + step.index + 1} / ${total}`}
          </p>
          <h1 className="h-display text-[28px]">{def.name[lang]}</h1>
          {step.out.summary ? (
            // Camera remediation section 19: completed reps (form notes by rep number), partial and unconfirmed apart,
            // possible support use, camera interruptions. No score.
            <div className="card-dark p-4" data-testid="exercise-summary">
              <ul className="space-y-1 text-[#DCE3E9]">
                {summaryLines(step.out.summary.data, step.out.summary.kind, lang).map((l, k) => (
                  <li key={l} className={k === 0 ? "text-lg font-semibold text-white" : ""}>{l}</li>
                ))}
              </ul>
              {step.out.summary.data.supportPossible.length > 0 && (
                <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                  <span>{lang === "en" ? "Did you hold on to something?" : "क्या आपने किसी चीज़ का सहारा लिया?"}</span>
                  <button type="button" aria-pressed={tags.includes("held-support")} onClick={() => setTags((t) => (t.includes("held-support") ? t : [...t, "held-support"]))} className={`rounded-full px-3 py-1.5 font-medium ${tags.includes("held-support") ? "bg-white text-brand-900" : "bg-white/10"}`}>
                    {lang === "en" ? "Yes" : "हाँ"}
                  </button>
                  <button type="button" onClick={() => setTags((t) => t.filter((x) => x !== "held-support"))} className="rounded-full bg-white/10 px-3 py-1.5 font-medium">
                    {lang === "en" ? "No" : "नहीं"}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <p className="text-[#DCE3E9]">
              {def.kind === "reps"
                ? lang === "en"
                  ? `${r.repsFull} complete rep${r.repsFull === 1 ? "" : "s"}${r.repsPartial ? ` (${r.repsPartial} not complete, not counted)` : ""}.`
                  : `${r.repsFull} पूरे रेप${r.repsPartial ? ` (${r.repsPartial} अधूरे, गिने नहीं गए)` : ""}।`
                : lang === "en"
                  ? `${r.holdsDone} hold${r.holdsDone === 1 ? "" : "s"} done.`
                  : `${r.holdsDone} होल्ड पूरे।`}
            </p>
          )}
          <div className="flex flex-col gap-2 card-dark p-4">
            <p className="font-semibold">{lang === "en" ? "Anything to tell us? (optional)" : "कुछ बताना चाहेंगे? (वैकल्पिक)"}</p>
            <div className="flex flex-wrap gap-2">
              {FEEDBACK.map((f) => {
                const on = tags.includes(f.key);
                return (
                  <button
                    key={f.key}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setTags((t) => (on ? t.filter((x) => x !== f.key) : [...t, f.key]))}
                    className={`rounded-full px-3 py-2 text-sm font-medium ${on ? "bg-white text-brand-900" : "bg-white/10"}`}
                  >
                    {f[lang]}
                  </button>
                );
              })}
            </div>
            <textarea
              className="rounded-xl bg-white p-3 text-base text-ink"
              rows={2}
              maxLength={1000}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={lang === "en" ? "Write a note for your clinic (optional)" : "क्लिनिक के लिए नोट लिखिए (वैकल्पिक)"}
              aria-label={lang === "en" ? "Note for your clinic" : "क्लिनिक के लिए नोट"}
            />
          </div>
          <h2 className="text-lg font-semibold">{lang === "en" ? "How did it feel? (tap to continue)" : "कैसा लगा? (आगे बढ़ने के लिए टैप करें)"}</h2>
          <div className="grid grid-cols-2 gap-2">
            {FEELINGS.map((f) => (
              <button
                key={f.key}
                type="button"
                disabled={busy}
                onClick={() => saveResult(step.index, step.out, f.key)}
                className={`rounded-2xl px-4 py-5 text-lg font-semibold disabled:opacity-50 ${f.key === "painful" ? "bg-bad" : "bg-white/15"}`}
              >
                {f[lang]}
              </button>
            ))}
          </div>
          {busy && <p className="text-sm text-[#A9B7C3]">{lang === "en" ? "Saving…" : "सेव हो रहा है…"}</p>}
          <ErrorText>{error}</ErrorText>
          {step.out.video && (
            <p className="text-xs text-[#A9B7C3]">
              {lang === "en" ? "Your video is kept on this phone only. Kynex saves the counts and your movement (no picture)." : "आपका वीडियो सिर्फ़ इसी फ़ोन पर रहता है। Kynex केवल गिनती और आपकी गति (बिना तस्वीर) सेव करता है।"}
            </p>
          )}
        </Frame>
      );
    }
    return (
      <Frame lang={lang} sessionId={sessionId} onStop={() => (setStoppedEarly(true), setStep({ kind: "after" }))}>
        <p className="text-sm text-[#A9B7C3]">{lang === "en" ? `Exercise ${offset + step.index + 1} of ${total}` : `व्यायाम ${offset + step.index + 1} / ${total}`}</p>
        <h1 className="h-display text-[28px]">{def.name[lang]}</h1>
        <p className="card-dark p-3 font-medium">
          {doseText({ sets: item.sets, reps: item.reps ?? undefined, holdSeconds: item.holdSeconds ?? undefined, restSeconds: item.restSeconds }, lang)}
          {def.laterality === "unilateral" ? (item.side === "both" ? (lang === "en" ? " · left, then right" : " · पहले बायाँ, फिर दायाँ") : ` · ${item.side === "left" ? (lang === "en" ? "left side" : "बायाँ") : lang === "en" ? "right side" : "दायाँ"}`) : ""}
        </p>
        {item.note && <p className="rounded-2xl bg-accent-500/20 p-3 text-sm">{item.note}</p>}

        {/* 5 Dec: no demo or "where to stand" here; the exercise opens with one rep of the guide, and placement is spoken. */}
        <div className="flex flex-wrap gap-2">
          {(["user", "environment"] as const).map((f) => (
            <button key={f} type="button" aria-pressed={facing === f} onClick={() => setFacing(f)} className={`rounded-xl px-3 py-2 text-sm ${facing === f ? "bg-white text-brand-900" : "bg-white/10"}`}>
              {f === "user" ? (lang === "en" ? "Front camera" : "सामने का कैमरा") : lang === "en" ? "Back camera" : "पीछे का कैमरा"}
            </button>
          ))}
          <button type="button" aria-pressed={voiceOn} onClick={() => setVoiceOn(!voiceOn)} className={`rounded-xl px-3 py-2 text-sm ${voiceOn ? "bg-white text-brand-900" : "bg-white/10"}`}>
            {lang === "en" ? `Voice ${voiceOn ? "on" : "off"}` : `आवाज़ ${voiceOn ? "चालू" : "बंद"}`}
          </button>
        </div>
        {!canSpeak() && <p className="text-sm text-accent-500">{lang === "en" ? "This browser can't speak; counts show on screen." : "यह ब्राउज़र बोल नहीं सकता; गिनती स्क्रीन पर दिखेगी।"}</p>}
        <button
          type="button"
          onClick={() => {
            // Tapping here lets the phone play sounds later in the exercise.
            unlockSounds();
            // iPhones only share the motion sensor (for the phone level check) when asked inside a tap.
            askMotionPermission();
            // The care note is no longer on screen, so it is said once here, in the same line.
            const care = def.precautions.length ? def.precautions : null;
            say(
              W(
                `Starting the camera. Follow the set-up on screen.${care ? ` Take care. ${care.map((p) => p.en).join(" ")}` : ""}`,
                `कैमरा शुरू हो रहा है। स्क्रीन पर दिए निर्देश देखिए।${care ? ` सावधानी। ${care.map((p) => p.hi).join(" ")}` : ""}`,
              ),
            );
            setStep({ kind: "run", index: step.index, mode: "camera" });
          }}
          className="btn-primary"
        >
          {lang === "en" ? "Start" : "शुरू करें"}
        </button>
        <div className="grid">
          <Button
            tone="plain"
            className="!bg-white/10 !text-white !border-white/20"
            disabled={busy}
            onClick={() =>
              saveResult(
                step.index,
                {
                  result: { mode: "manual", status: "skipped", setsDone: 0, repsFull: 0, repsPartial: 0, holdsDone: 0, best: null, quality: null, reps: [], holds: [], faultCounts: {}, visibleRatio: null, videoOnPhone: false, durationSeconds: 0, track: null, capture: { engine: null, engineVersion: null, appBuild: APP_BUILD, trackingLosses: null, lostSeconds: null, cameraFallback: null } },
                  video: null,
                },
                "",
              )
            }
          >
            {lang === "en" ? "Skip this one" : "इसे छोड़ें"}
          </Button>
        </div>
        <ErrorText>{error}</ErrorText>
      </Frame>
    );
  }

  /* ---------------------------------------------------------- after */
  return <After lang={lang} busy={busy} error={error} painBefore={painBefore} recap={recap} onDone={(pain, comment) => end(stoppedEarly ? "stopped" : "completed", pain, comment)} />;
}

function CheckIn({ lang, onStart, busy, error }: { lang: Lang; onStart: (pain: number, flags: CheckInFlag[]) => void; busy: boolean; error: string | null }) {
  const [pain, setPain] = useState<number | null>(null);
  // null = not answered; [] = "No, all as before"; otherwise the warning signs picked.
  const [flags, setFlags] = useState<CheckInFlag[] | null>(ASK_WARNING_SIGNS ? null : []);
  const [confirm, setConfirm] = useState(false);
  const en = lang === "en";
  const toggle = (id: CheckInFlag) => setFlags((f) => (f?.includes(id) ? f.filter((x) => x !== id) : [...(f ?? []), id]));
  const chip = (on: boolean) => `min-h-11 rounded-full border px-4 text-sm font-semibold ${on ? "border-white bg-white text-brand-900" : "border-white/20 bg-white/[.06]"}`;
  const ready = pain !== null && flags !== null;
  return (
    <Frame lang={lang}>
      <div>
        <p className="text-xs font-bold uppercase tracking-[.12em] text-[#ffae66]">{en ? "Before we start" : "शुरू करने से पहले"}</p>
        <h1 className="h-display mt-1 text-[28px]">{en ? "How's your pain right now?" : "अभी आपका दर्द कितना है?"}</h1>
      </div>
      <div className="card p-4 text-ink">
        <PainScale value={pain} onChange={setPain} lang={lang} />
      </div>
      {ASK_WARNING_SIGNS && <div className="flex flex-col gap-2">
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
        <p className="text-sm text-[#A9B7C3]">
          {en ? "If you pick any of these, we pause today's session and tell your clinic." : "इनमें से कुछ भी चुनने पर हम आज का सेशन रोककर आपके क्लिनिक को बताएँगे।"}
        </p>
      </div>}
      <ErrorText>{error}</ErrorText>
      {!ready && (
        <p className="text-sm text-[#A9B7C3]">
          {ASK_WARNING_SIGNS
            ? en ? "Choose your pain score and answer the question to start." : "शुरू करने के लिए दर्द चुनिए और प्रश्न का उत्तर दीजिए।"
            : en ? "Choose your pain score to start." : "शुरू करने के लिए अपना दर्द चुनिए।"}
        </p>
      )}
      <button
        type="button"
        disabled={!ready || busy}
        onClick={() => (flags!.length ? setConfirm(true) : onStart(pain!, []))}
        className="btn-primary"
      >
        {en ? "Continue" : "आगे बढ़ें"}
      </button>
      {confirm && flags && (
        <div className="fixed inset-0 z-30 flex items-end justify-center bg-black/55 md:items-center" role="dialog" aria-modal="true" aria-labelledby="checkin-confirm">
          <div className="w-full max-w-md rounded-t-[28px] bg-white p-5 text-ink md:rounded-[28px]">
            <h2 id="checkin-confirm" className="text-xl font-bold">{en ? "Just checking" : "बस एक बार पक्का कर रहे हैं"}</h2>
            <p className="mt-1 text-ink-soft">{en ? "You picked:" : "आपने चुना:"}</p>
            <ul className="mt-1 list-disc pl-5 font-semibold">
              {flags.map((f) => (
                <li key={f}>{RED_FLAG_QUESTIONS.find((q) => q.id === f)![lang]}</li>
              ))}
            </ul>
            <p className="mt-2 text-sm text-ink-soft">
              {en ? "If that's right, we'll pause today's session and tell your clinic." : "अगर यह सही है, तो हम आज का सेशन रोककर आपके क्लिनिक को बताएँगे।"}
            </p>
            <button type="button" disabled={busy} className="btn-primary mt-4 w-full" onClick={() => (setConfirm(false), onStart(pain!, flags))}>
              {en ? "Yes, that's right" : "हाँ, यह सही है"}
            </button>
            <button type="button" className="btn-secondary mt-2 w-full" onClick={() => setConfirm(false)}>
              {en ? "No, change my answer" : "नहीं, जवाब बदलें"}
            </button>
          </div>
        </div>
      )}
    </Frame>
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
  busy,
  error,
  painBefore,
  recap,
  onDone,
}: {
  lang: Lang;
  busy: boolean;
  error: string | null;
  painBefore: number | null;
  recap: RecapRow[];
  onDone: (pain: number | null, comment: string) => void;
}) {
  const [pain, setPain] = useState<number | null>(null);
  const [comment, setComment] = useState("");
  const en = lang === "en";
  return (
    <Frame lang={lang}>
      <h1 className="h-display text-[28px]">{en ? "Session done. Well done!" : "सेशन पूरा। बहुत बढ़िया!"}</h1>
      {recap.length > 0 && (
        <section className="card-dark flex flex-col gap-3 p-4" aria-labelledby="lr">
          <h2 id="lr" className="text-xs font-bold uppercase tracking-[.12em] text-[#ffae66]">{en ? "Left and right" : "बायाँ और दायाँ"}</h2>
          {recap.map((r) => (
            <div key={r.name.en}>
              <p className="font-semibold">{r.name[lang]}</p>
              {r.sides.map((x) => (
                <div key={x.side} className="mt-1.5">
                  <div className="flex justify-between text-sm">
                    <span>{x.side === "left" ? (en ? "Left" : "बायाँ") : en ? "Right" : "दायाँ"}</span>
                    <span className="text-[#A9B7C3]">{en ? `${x.good} of ${x.total} good` : `${x.total} में से ${x.good} सही`}</span>
                  </div>
                  <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-white/10">
                    <div className={`h-full rounded-full ${x.good >= x.total ? "bg-good" : "bg-[#fbbf24]"}`} style={{ width: `${(x.good / Math.max(1, x.total)) * 100}%` }} />
                  </div>
                </div>
              ))}
            </div>
          ))}
        </section>
      )}
      <div className="card p-4 text-ink">
        <p className="mb-2 font-semibold">{en ? "How much pain do you have now?" : "अब आपको कितना दर्द है?"}</p>
        <PainScale value={pain} onChange={setPain} lang={lang} />
        {painBefore !== null && pain !== null && (
          <p className="mt-3 text-center text-lg font-bold">
            {painBefore} → {pain} <span className="text-sm font-medium text-ink-soft">{en ? "pain before → after" : "दर्द पहले → बाद में"}</span>
          </p>
        )}
      </div>
      <div className="flex flex-col gap-2 card-dark p-4">
        <p className="font-semibold">{lang === "en" ? "How was today's session and the app? (optional)" : "आज का सेशन और ऐप कैसा रहा? (वैकल्पिक)"}</p>
        <textarea
          className="rounded-xl bg-white p-3 text-base text-ink"
          rows={3}
          maxLength={2000}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder={lang === "en" ? "Anything that was confusing, didn't work, or you liked" : "जो समझ नहीं आया, काम नहीं किया, या अच्छा लगा"}
          aria-label={lang === "en" ? "Comment on the session" : "सेशन पर टिप्पणी"}
        />
      </div>
      <ErrorText>{error}</ErrorText>
      <p className="text-sm text-[#A9B7C3]">{en ? "Your physio will see today's report." : "आपके फ़िज़ियो आज की रिपोर्ट देखेंगे।"}</p>
      <button type="button" disabled={pain === null || busy} onClick={() => onDone(pain, comment)} className="btn-primary">
        {lang === "en" ? "Finish and see my report" : "पूरा करें और रिपोर्ट देखें"}
      </button>
    </Frame>
  );
}

/** Dark full-screen frame for the session, with "Report a symptom" and Stop on every screen. */
function Frame({ lang, children, sessionId, onStop }: { lang: Lang; children: React.ReactNode; sessionId?: string | null; onStop?: () => void }) {
  const [, navigate] = useLocation();
  const [symptom, setSymptom] = useState(false);
  return (
    <main className="min-h-dvh screen-dark">
      <div className="mx-auto flex max-w-xl flex-col gap-5 px-5 py-6">
        <div className="flex items-center justify-between gap-2">
          <button type="button" className="flex min-h-11 items-center gap-1.5 rounded-full border border-white/10 bg-white/[.08] px-4 text-sm font-semibold" onClick={() => (onStop ? onStop() : navigate("/"))}>
            {onStop ? (lang === "en" ? "■ Stop session" : "■ सेशन रोकें") : lang === "en" ? "← Home" : "← होम"}
          </button>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setSymptom(true)} className="min-h-11 rounded-full border border-white/10 bg-white/[.08] px-4 text-sm font-semibold">
              {lang === "en" ? "Report a symptom" : "लक्षण बताइए"}
            </button>
            <LangSwitch dark />
          </div>
        </div>
        {symptom && <SymptomForm lang={lang} sessionId={sessionId ?? null} onClose={() => setSymptom(false)} />}
        {children}
      </div>
    </main>
  );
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
    <div className="flex flex-col gap-3 rounded-2xl bg-white p-4 text-ink">
      <p className="font-semibold">{lang === "en" ? "What are you feeling?" : "आप क्या महसूस कर रहे हैं?"}</p>
      <textarea className={inputCls} rows={3} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} />
      <p className="text-sm font-medium">{lang === "en" ? "Pain now (optional)" : "अभी दर्द (वैकल्पिक)"}</p>
      <PainScale value={pain} onChange={setPain} lang={lang} />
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
