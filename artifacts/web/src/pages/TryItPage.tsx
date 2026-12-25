import {
  bodyPartNames,
  explainExercise,
  ExerciseTracker,
  getExercise,
  VoiceCoach,
  type ExerciseDefinition,
  type PoseFrame,
  type SessionResult,
  type Side,
  type TrackerSnapshot,
} from "@kynex/motion";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import { LangSwitch } from "../components/LangSwitch.tsx";
import { useMotionEngine } from "../lib/engine.ts";
import { useLang } from "../lib/lang.ts";
import { placementFor, placementLines } from "../lib/placement.ts";
import { tryItEngine } from "../lib/try-it-engine.ts";
import { drawPose, useCamera, type FrameTiming } from "../lib/pose.ts";
import { MAX_OVERLAY_AGE_MS, OverlayLifetime, previewPose } from "../lib/skeleton-overlay.ts";
import { cameraErrorText } from "../lib/camera-errors.ts";
import { interruptObservation } from "../lib/observation-gap.ts";
import { FaultHighlight, liveFaults, type LiveFault } from "../lib/fault-highlight.ts";
import { canSpeak, isSpeaking, speak, speakCount, stopSpeaking, type Lang } from "../lib/voice.ts";

type Phase = "setup" | "live" | "done";

/** Reps (or completed holds) so far. Alternating exercises count a rep when both sides have done one. */
function countOf(def: ExerciseDefinition, s: TrackerSnapshot): number {
  if (def.kind !== "reps") return s.holdsCompleted;
  return def.laterality === "alternating" ? Math.min(s.reps.left, s.reps.right) : s.reps.total;
}
const targetOf = (def: ExerciseDefinition) => (def.kind === "reps" ? (def.dose.reps ?? 10) : 1);
const unit = (def: ExerciseDefinition) => (def.metric.unit === "deg" ? "°" : ` ${def.metric.unit}`);
const fmt = (def: ExerciseDefinition, v: number) => `${def.metric.unit === "deg" ? Math.round(v) : Math.round(v * 10) / 10}${unit(def)}`;

const W = (en: string, hi: string) => ({ en, hi });
/** The measured movement's name; in Hindi the exercise name stands in for it. */
const metricName = (def: ExerciseDefinition, lang: "en" | "hi") => (lang === "en" ? def.metric.label : def.name.hi);
/** How long a form tip stays on screen, and how soon the same tip may come back. */
const TIP_SHOW_MS = 3000;
const TIP_REPEAT_MS = 10000;

/**
 * "Try it with the camera": practice only, nothing counted or saved. Staff open it from the library; a patient opens it from
 * an exercise in Care > Learn (`patient`), with the practice wording of the 17 Dec 2026 drawing (D-135).
 */
export function TryItPage({ slug, patient = false }: { slug: string; patient?: boolean }) {
  const def = getExercise(slug);
  if (!def) {
    return (
      <main className="grid min-h-dvh place-items-center p-6 text-center">
        <div>
          <p className="font-medium">No exercise with that name.</p>
          <Link href="/library" className="mt-3 inline-block font-semibold text-accent-600 underline underline-offset-2">
            Back to the library
          </Link>
        </div>
      </main>
    );
  }
  return <TryIt def={def} patient={patient} />;
}

function TryIt({ def, patient }: { def: ExerciseDefinition; patient: boolean }) {
  const [lang] = useLang();
  const home = patient ? `/learn/${def.id}` : `/library/${def.id}`;
  const [phase, setPhase] = useState<Phase>("setup");
  const [facing, setFacing] = useState<"user" | "environment">("user");
  const [voiceOn, setVoiceOn] = useState(canSpeak());
  const [side, setSide] = useState<Side | "auto">("auto");
  const [snap, setSnap] = useState<TrackerSnapshot | null>(null);
  const [tip, setTip] = useState<{ text: string; at: number } | null>(null);
  // Approved coaching (24 Dec 2026): same red joints and live correction as patient sessions.
  const highlight = useRef(new FaultHighlight());
  const [liveFault, setLiveFault] = useState<LiveFault | null>(null);
  const liveFaultId = useRef<string | null>(null);
  const [noPersonSince, setNoPersonSince] = useState<number | null>(null);
  const [result, setResult] = useState<SessionResult | null>(null);

  // Same engine gate as a prescribed session for every account. Null while loading: nothing starts.
  const engine = useMotionEngine();
  const parts = useMemo(() => tryItEngine(engine, def), [engine, def]);
  const tracker = useRef<ExerciseTracker | null>(null);
  const coach = useRef(new VoiceCoach());
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const overlayLifetime = useRef(new OverlayLifetime(MAX_OVERLAY_AGE_MS));
  useEffect(() => {
    const expire = (force = false) => {
      const c = canvas.current;
      if (c && overlayLifetime.current.expire(performance.now(), force))
        c.getContext("2d")?.clearRect(0, 0, c.width, c.height);
    };
    const clear = () => expire(true);
    const timer = window.setInterval(() => expire(), 33);
    document.addEventListener("visibilitychange", clear);
    window.addEventListener("resize", clear);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", clear);
      window.removeEventListener("resize", clear);
    };
  }, []);
  const live = useRef({ lang, voiceOn, facing });
  const lastUi = useRef(0);
  const lastSeen = useRef(0);
  const tipShownAt = useRef(new Map<string, number>());
  const finished = useRef(false);
  live.current = { lang, voiceOn, facing };

  const target = targetOf(def);
  const focus = [...new Set(def.required("left").concat(def.required("right")))];

  const say = useCallback((text: { en: string; hi: string }) => {
    if (live.current.voiceOn) speak(text, live.current.lang);
  }, []);

  const onFrame = useCallback(
    (frame: PoseFrame | null, display?: PoseFrame | null, raw?: PoseFrame | null, timing?: FrameTiming) => {
      if (timing) timing.overlayPainted = false;
      const tr = tracker.current;
      const video = camera.videoRef.current;
      if (!tr || !video || finished.current) return;
      const now = performance.now();
      let state: "good" | "fault" | "idle" = "idle";
      let faultJointsNow: number[] = [];

      if (frame) {
        lastSeen.current = now;
        const events = tr.update(frame);
        coach.current.hear(events, now, () => countOf(def, tr.snapshot()));
        // The rep number is said at once, cutting short any line still playing.
        const n = coach.current.takeCount();
        if (n !== null && live.current.voiceOn) speakCount(n, live.current.lang);
        for (const e of events) {
          const text = e.type === "fault" ? e.fault.message[live.current.lang] : e.type === "partial" ? e.cue[live.current.lang] : null;
          // The same tip at most once every 10 s, so it never looks stuck on screen.
          if (text && now - (tipShownAt.current.get(text) ?? -Infinity) >= TIP_REPEAT_MS) {
            tipShownAt.current.set(text, now);
            setTip({ text, at: now });
          }
        }
        const s = tr.snapshot();
        const perJoint = "faultJoints" in s;
        const hl = highlight.current.update(now, perJoint ? liveFaults(s as unknown as Parameters<typeof liveFaults>[0]) : []);
        faultJointsNow = hl.joints;
        if ((hl.fault?.id ?? null) !== liveFaultId.current) { liveFaultId.current = hl.fault?.id ?? null; setLiveFault(hl.fault); }
        state = !perJoint && s.activeFaults.length ? "fault" : hl.fault || s.status === "active" || s.status === "holding" ? "good" : "idle";
        if (countOf(def, s) >= target) {
          finished.current = true;
          const n = countOf(def, s);
          setResult(tr.finish());
          setSnap(s);
          setPhase("done");
          coach.current.clear();
          say(def.kind === "reps" ? W(`That's ${n}. Well done.`, `${n} हो गए। बहुत बढ़िया।`) : W("Hold complete. Well done.", "होल्ड पूरा। बहुत बढ़िया।"));
          return;
        }
        if (now - lastUi.current > 100) {
          lastUi.current = now;
          setSnap(s);
          setNoPersonSince(null);
        }
      } else {
        interruptObservation(tr, coach.current);
        setTip(null);
        if (now - lastSeen.current > 1500) {
          coach.current.offer("setup", W("I can't see you. Step into the camera view.", "आप नहीं दिख रहे। कैमरे के सामने आइए।"), now);
          setNoPersonSince((v) => v ?? now);
        }
      }

      if (!frame && liveFaultId.current !== null) { highlight.current.reset(); liveFaultId.current = null; setLiveFault(null); }
      const cue = coach.current.take(now, live.current.voiceOn && isSpeaking());
      if (cue && live.current.voiceOn) speak(cue.text, live.current.lang);
      if (canvas.current) {
        const routed = parts?.routed ?? false;
        const { frame: drawing, source, fresh } = previewPose(frame, display, timing, performance.now(), routed);
        overlayLifetime.current.mark(source, !!drawing);
        const painted = drawPose(canvas.current, video, drawing, { mirror: live.current.facing === "user", focus, state, faultJoints: timing?.drawnJoint ? faultJointsNow.map(timing.drawnJoint) : faultJointsNow,
          raw: fresh ? raw : null, observedOnly: routed, fit: "contain" });
        if (timing) timing.overlayPainted = painted;
      }
    },
    // `camera` is created just below; only its stable video ref is read here.
    [def, target, say, parts?.routed],
  );

  const camera = useCamera(onFrame, parts?.camera, def.laterality === "bilateral" ? [] : ["arms", "legs"], focus, false, false, parts?.subjectAnchor);

  // Keep the screen awake while the camera runs.
  useEffect(() => {
    if (camera.status !== "running" || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    navigator.wakeLock.request("screen").then((l) => (lock = l), () => {});
    return () => void lock?.release();
  }, [camera.status]);

  useEffect(() => () => stopSpeaking(), []);
  const stopCamera = camera.stop;
  useEffect(() => {
    if (phase === "done") stopCamera();
  }, [phase, stopCamera]);

  function begin() {
    if (!parts) return;
    tracker.current = parts.makeTracker({
      ...(side === "auto" ? {} : { side }),
      // Holds last as long as the usual dose says, the same as in a patient's session.
      ...(def.dose.holdSeconds ? { overrides: { hold: { targetSeconds: def.dose.holdSeconds } } } : {}),
    });
    coach.current = parts.makeCoach();
    finished.current = false;
    lastSeen.current = performance.now();
    setSnap(null);
    setTip(null);
    tipShownAt.current.clear();
    setResult(null);
    setNoPersonSince(null);
    setPhase("live");
    // Speaking inside the tap unlocks the voice on iPhones.
    stopSpeaking();
    say(W("Get into position.", "अपनी पोज़िशन में आइए।"));
    void camera.start(facing);
  }

  function stop() {
    camera.stop();
    stopSpeaking();
    if (tracker.current) setResult(tracker.current.finish());
    finished.current = true;
    setPhase("done");
  }

  const x = explainExercise(def, lang);
  const headPlacement = parts?.subjectAnchor === "head-shoulders" ? placementLines(placementFor(def, "head"), lang) : null;

  /* ------------------------------- Setup -------------------------------- */
  if (phase === "setup") {
    return (
      <main className="min-h-dvh screen-dark">
        <div className="mx-auto flex max-w-xl flex-col gap-5 px-5 py-6">
          <div className="flex items-center justify-between gap-3">
            <Link href={home} className="text-sm font-medium text-[#A9B7C3]">
              ← {def.name[lang]}
            </Link>
            <LangSwitch dark />
          </div>
          <h1 className="text-2xl font-semibold">{lang === "en" ? "Try it with camera" : "कैमरे के साथ आज़माइए"}</h1>
          <ol className="list-decimal space-y-2 pl-5 text-[#DCE3E9]">
            <li>{headPlacement ? `${headPlacement.mount}. ${headPlacement.distance}. ${headPlacement.facing}.` : x.camera}</li>
            <li>{headPlacement ? headPlacement.regions : x.inView}</li>
            <li>{def.setup[lang]}</li>
            {x.baseline && <li>{x.baseline}</li>}
            <li>
              {def.kind === "reps"
                ? lang === "en"
                  ? `Do ${target} reps. The phone counts out loud and gives a tip if your form slips.`
                  : `${target} बार कीजिए। फ़ोन गिनती बोलेगा और फ़ॉर्म बिगड़ने पर सुझाव देगा।`
                : lang === "en"
                  ? `Hold the position for ${def.dose.holdSeconds ?? def.hold?.targetSeconds ?? 0} seconds. The timer runs only while you're in position.`
                  : `${def.dose.holdSeconds ?? def.hold?.targetSeconds ?? 0} सेकंड तक पोज़िशन में रहिए। टाइमर तभी चलता है जब आप सही पोज़िशन में हों।`}
            </li>
          </ol>

          <div className="grid gap-3 rounded-3xl bg-white/10 p-4">
            <Option label={lang === "en" ? "Camera" : "कैमरा"}>
              <Toggle value={facing} onChange={setFacing} options={[["user", lang === "en" ? "Front (selfie)" : "सामने वाला"], ["environment", lang === "en" ? "Back" : "पीछे वाला"]]} />
            </Option>
            {def.laterality === "unilateral" && (
              <Option label={lang === "en" ? "Side" : "तरफ़"}>
                <Toggle
                  value={side}
                  onChange={setSide}
                  options={[["auto", lang === "en" ? "Nearest" : "पास वाली"], ["left", lang === "en" ? "Left" : "लेफ़्ट"], ["right", lang === "en" ? "Right" : "राइट"]]}
                />
              </Option>
            )}
            <Option label={lang === "en" ? "Voice" : "आवाज़"}>
              <Toggle value={voiceOn ? "on" : "off"} onChange={(v) => setVoiceOn(v === "on")} options={[["on", lang === "en" ? "On" : "चालू"], ["off", lang === "en" ? "Off" : "बंद"]]} />
            </Option>
          </div>
          {!canSpeak() && <p className="text-sm text-accent-500">This browser can't speak; counts will show on screen only.</p>}

          <button type="button" onClick={begin} disabled={!parts} className="btn-primary">
            {lang === "en" ? "Start camera" : "कैमरा शुरू करें"}
          </button>
          <p className="text-center text-xs text-[#A9B7C3]">
            {lang === "en"
              ? "Practice only: nothing is saved. Video stays on this device."
              : "सिर्फ़ प्रैक्टिस: कुछ भी सेव नहीं होता। वीडियो इसी डिवाइस पर रहता है।"}
          </p>
        </div>
      </main>
    );
  }

  /* -------------------------------- Done -------------------------------- */
  if (phase === "done" && patient) {
    return (
      <main className="min-h-dvh screen-dark">
        <div className="mx-auto flex max-w-xl flex-col gap-5 px-5 py-10 text-center">
          <h1 className="text-2xl font-semibold">{lang === "en" ? "Nice practice" : "बढ़िया प्रैक्टिस"}</h1>
          <p className="text-[#DCE3E9]">
            {lang === "en" ? "Nothing was counted or saved, and your physio will not see this." : "कुछ भी गिना या सेव नहीं हुआ, और आपके फ़िज़ियो यह नहीं देखेंगे।"}
          </p>
          <button type="button" onClick={begin} className="btn-primary">
            {lang === "en" ? "Try again" : "फिर से कीजिए"}
          </button>
          <Link href={home} className="text-center font-medium text-[#A9B7C3] underline">
            {lang === "en" ? "Back to the exercise" : "एक्सरसाइज़ पर वापस"}
          </Link>
        </div>
      </main>
    );
  }
  if (phase === "done") {
    const s = snap;
    const best = result ? Object.values(result.best)[0] : undefined;
    const faults = result ? Object.entries(result.faultCounts).filter(([, n]) => n > 0) : [];
    return (
      <main className="min-h-dvh screen-dark">
        <div className="mx-auto flex max-w-xl flex-col gap-5 px-5 py-6">
          <h1 className="text-2xl font-semibold">{def.name[lang]}</h1>
          <div className="grid grid-cols-2 gap-3">
            {def.kind === "reps" ? (
              <>
                <Stat label={lang === "en" ? "Full reps" : "पूरे रेप"} value={String(result?.reps.filter((r) => r.full).length ?? 0)} />
                <Stat label={lang === "en" ? "Partial reps" : "आधे रेप"} value={String(result?.reps.filter((r) => !r.full).length ?? 0)} />
              </>
            ) : (
              <>
                <Stat label={lang === "en" ? "Holds completed" : "पूरे होल्ड"} value={String(s?.holdsCompleted ?? 0)} />
                <Stat label={lang === "en" ? "Longest hold" : "सबसे लंबा होल्ड"} value={`${Math.max(0, ...(result?.holds.map((h) => h.seconds) ?? [0]))} s`} />
              </>
            )}
            <Stat label={`${lang === "en" ? "Best" : "सबसे अच्छा"}: ${metricName(def, lang)}`} value={best !== undefined ? fmt(def, best) : "–"} />
            <Stat label={lang === "en" ? "Camera could see you" : "कैमरे को दिखे"} value={`${Math.round((result?.visibleRatio ?? 0) * 100)}%`} />
          </div>
          <div className="rounded-3xl bg-white/10 p-4">
            <h2 className="font-semibold">{lang === "en" ? "Form tips during this try" : "इस बार के फ़ॉर्म सुझाव"}</h2>
            {faults.length === 0 ? (
              <p className="mt-1 text-[#A9B7C3]">{lang === "en" ? "None." : "कोई नहीं।"}</p>
            ) : (
              <ul className="mt-1 list-disc space-y-1 pl-5 text-[#DCE3E9]">
                {faults.map(([id, n]) => (
                  <li key={id}>
                    {def.faults.find((f) => f.id === id)?.message[lang] ?? id} × {n}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <p className="text-xs text-[#A9B7C3]">
            {lang === "en"
              ? "Practice only: nothing was saved. The camera counts and gives tips; it doesn't confirm technique is correct."
              : "सिर्फ़ प्रैक्टिस: कुछ सेव नहीं हुआ। कैमरा गिनती करता है और सुझाव देता है; यह तकनीक सही होने की पुष्टि नहीं करता।"}
          </p>
          <button type="button" onClick={begin} className="btn-primary">
            {lang === "en" ? "Try again" : "फिर से कीजिए"}
          </button>
          <Link href={home} className="text-center font-medium text-[#A9B7C3] underline">
            {lang === "en" ? "Back to the exercise" : "एक्सरसाइज़ पर वापस"}
          </Link>
        </div>
      </main>
    );
  }

  /* -------------------------------- Live -------------------------------- */
  const s = snap;
  const count = s ? countOf(def, s) : 0;
  const value = s ? Object.values(s.values).find((v) => v !== null && v !== undefined) : undefined;
  const showTip = tip && performance.now() - tip.at < TIP_SHOW_MS ? tip.text : null;
  const status = statusLine(def, s, noPersonSince !== null, camera.status, lang);

  return (
    <main className="fixed inset-0 flex flex-col bg-black text-white">
      <div className="relative flex-1 overflow-hidden">
        <video
          ref={camera.videoRef}
          className={`absolute inset-0 size-full object-contain ${facing === "user" ? "-scale-x-100" : ""}`}
          playsInline
          muted
          aria-label="Camera preview"
        />
        <canvas ref={canvas} className="pointer-events-none absolute inset-0 size-full" aria-hidden />

        <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-3 bg-gradient-to-b from-black/70 to-transparent p-4">
          <div className="min-w-0">
            <p className="truncate text-sm text-white/80">{def.name[lang]}</p>
            {patient && (
              <p className="mt-1 inline-block rounded-full border-2 border-dashed border-white/70 bg-white/20 px-3 py-0.5 text-sm font-semibold">
                {lang === "en" ? "Practice · not counted" : "प्रैक्टिस · गिनती नहीं होगी"}
              </p>
            )}
            <p aria-live="polite" className={`mt-1 inline-block rounded-full px-3 py-1 text-sm font-semibold ${status.tone}`}>
              {status.text}
            </p>
          </div>
          <div className="text-right" aria-live="polite">
            {def.kind === "reps" ? (
              <p className="text-5xl font-bold tabular-nums leading-none">
                {count}
                <span className="text-2xl text-white/60"> / {target}</span>
              </p>
            ) : (
              <p className="text-4xl font-bold tabular-nums leading-none">
                {Math.floor(s?.holdSeconds ?? 0)}
                <span className="text-xl text-white/60"> / {s?.holdTarget ?? def.hold?.targetSeconds ?? 0} s</span>
              </p>
            )}
            {value !== undefined && value !== null && (
              <p className="mt-1 text-sm text-white/80">
                {metricName(def, lang)}: {fmt(def, value)}
              </p>
            )}
          </div>
        </div>

        {liveFault && (
          <p role="status" className="absolute inset-x-4 bottom-24 rounded-2xl bg-[#b42323]/95 px-4 py-3 text-center text-lg font-semibold text-white" data-testid="live-correction">
            {liveFault.cue[lang]}
          </p>
        )}
        {showTip && !liveFault && (
          <p role="status" className="absolute inset-x-4 bottom-24 rounded-2xl bg-accent-500/95 px-4 py-3 text-center text-lg font-semibold">
            {showTip}
          </p>
        )}
        {camera.status === "loading" && <p className="absolute inset-0 grid place-items-center text-white/80">{lang === "en" ? "Starting camera…" : "कैमरा शुरू हो रहा है…"}</p>}
        {camera.error && (
          <div className="absolute inset-0 grid place-items-center p-6 text-center">
            <div>
              <p className="font-medium">{camera.errorCode ? cameraErrorText(camera.errorCode, lang) : camera.error}</p>
              <button type="button" onClick={() => setPhase("setup")} className="mt-4 rounded-xl bg-white px-4 py-2 font-medium text-brand-900">
                {lang === "en" ? "Back" : "वापस"}
              </button>
            </div>
          </div>
        )}

        <div className="absolute inset-x-4 bottom-6 h-2 overflow-hidden rounded-full bg-white/20" aria-hidden>
          <div className="h-full rounded-full bg-good transition-[width] duration-100" style={{ width: `${Math.round((s?.progress ?? 0) * 100)}%` }} />
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 bg-brand-900 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <button
          type="button"
          aria-pressed={voiceOn}
          onClick={() => {
            if (voiceOn) stopSpeaking();
            setVoiceOn(!voiceOn);
          }}
          className="rounded-xl border border-white/30 px-4 py-2.5 font-medium"
        >
          {voiceOn ? (lang === "en" ? "Voice on" : "आवाज़ चालू") : lang === "en" ? "Voice off" : "आवाज़ बंद"}
        </button>
        <button type="button" onClick={stop} className="rounded-xl bg-bad px-6 py-2.5 font-semibold">
          {lang === "en" ? "Stop" : "रोकें"}
        </button>
      </div>
    </main>
  );
}

function statusLine(
  def: ExerciseDefinition,
  s: TrackerSnapshot | null,
  noPerson: boolean,
  camera: string,
  lang: Lang,
): { text: string; tone: string } {
  const warn = "bg-accent-500";
  const ok = "bg-good";
  const neutral = "bg-white/20";
  if (camera !== "running") return { text: lang === "en" ? "Getting ready" : "तैयारी", tone: neutral };
  if (noPerson || !s) return { text: lang === "en" ? "Step into view" : "कैमरे के सामने आइए", tone: warn };
  switch (s.status) {
    case "not-visible": {
      const parts = bodyPartNames(s.missing, lang);
      return {
        text: parts ? (lang === "en" ? `Can't see your ${parts}: step back` : parts === "सिर" ? "सिर नहीं दिख रहा: पीछे जाइए" : `${parts} नहीं दिख रहे: पीछे जाइए`) : lang === "en" ? "Step back a little" : "थोड़ा पीछे जाइए",
        tone: warn,
      };
    }
    case "wrong-view":
      return {
        text: def.view === "side" ? (lang === "en" ? "Turn side-on" : "साइड से खड़े होइए") : lang === "en" ? "Face the camera" : "कैमरे की तरफ़ मुँह कीजिए",
        tone: warn,
      };
    case "calibrating":
      return { text: `${lang === "en" ? "Hold still" : "हिलिए मत"} ${Math.round(s.calibrationProgress * 100)}%`, tone: neutral };
    case "holding":
      return { text: lang === "en" ? "Holding" : "रोके रखिए", tone: ok };
    case "active":
      return { text: lang === "en" ? "Good" : "अच्छा", tone: ok };
    default:
      return { text: lang === "en" ? "Ready: begin" : "तैयार: शुरू कीजिए", tone: ok };
  }
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="card-dark p-4">
      <p className="text-3xl font-bold tabular-nums">{value}</p>
      <p className="mt-1 text-sm text-[#A9B7C3]">{label}</p>
    </div>
  );
}

function Option({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span className="font-medium">{label}</span>
      {children}
    </div>
  );
}

function Toggle<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: [T, string][] }) {
  return (
    <div role="group" className="inline-flex overflow-hidden rounded-xl border border-white/30 text-sm">
      {options.map(([v, text]) => (
        <button
          key={v}
          type="button"
          aria-pressed={value === v}
          onClick={() => onChange(v)}
          className={`px-3 py-1.5 font-medium ${value === v ? "bg-white text-brand-900" : "text-white"}`}
        >
          {text}
        </button>
      ))}
    </div>
  );
}
