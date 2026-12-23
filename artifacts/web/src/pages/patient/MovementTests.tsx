import { reportSymptom, type Me } from "@kynex/api-client-react";
import { ExerciseTracker, getExercise, type ExerciseDefinition, type PoseFrame } from "@kynex/motion";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation } from "wouter";
import { CvPage, TypeBox, useCalm } from "../../components/signup/parts.tsx";
import { NIco } from "../../components/next/NIco.tsx";
import { VoiceMark } from "../../components/VoiceMark.tsx";
import { must } from "../../lib/api.ts";
import { useLang } from "../../lib/lang.ts";
import { drawPose, useCamera } from "../../lib/pose.ts";
import { MOVEMENT_TESTS, setTestsState } from "../../lib/signup/tests.ts";

type Phase = "live" | "ask" | "stopped" | "done";
type After = "better" | "the same" | "worse";

/** With no count for this long, a way on is offered so nobody is left stuck in front of the camera. */
const STUCK_MS = 25_000;

/**
 * The short movement test at the end of sign-up (approved 23 Dec 2026, version 2 drawings): the camera counts a
 * gentle movement, "Stop, it hurts" is always one touch away, one question follows, and the physio is told how it
 * went. The test itself is a SAMPLE until the physio confirms the list (lib/signup/tests.ts).
 */
export function MovementTestsPage({ me }: { me: Me }) {
  useCalm();
  const [lang] = useLang();
  const en = lang === "en";
  const [, navigate] = useLocation();
  const test = MOVEMENT_TESTS[0]!;
  const def = getExercise(test.exercise);
  const [phase, setPhase] = useState<Phase>("live");
  const [count, setCount] = useState(0);
  const [seen, setSeen] = useState(true);
  const [stuck, setStuck] = useState(false);
  const [told, setTold] = useState<boolean | null>(null);
  const [more, setMore] = useState<"closed" | "open" | "sent">("closed");
  const [busy, setBusy] = useState(false);
  /** Why the tests ended: the patient pressed stop, or said the pain was worse afterwards. */
  const [ended, setEnded] = useState<"stop" | "worse">("stop");
  const [unsent, setUnsent] = useState(false);
  const tracker = useRef<ExerciseTracker | null>(null);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const live = useRef({ count: 0, lastSeen: 0, lastCountAt: 0, over: false });
  const focus = def ? [...new Set(def.required("left").concat(def.required("right")))] : [];

  const onFrame = useCallback(
    (frame: PoseFrame | null) => {
      const tr = tracker.current;
      const video = camera.videoRef.current;
      if (!tr || !video || !def || live.current.over) return;
      const now = performance.now();
      let state: "good" | "fault" | "idle" = "idle";
      if (frame) {
        live.current.lastSeen = now;
        tr.update(frame);
        const s = tr.snapshot();
        const n = countOf(def, s);
        state = s.status === "active" || s.status === "holding" ? "good" : "idle";
        if (n !== live.current.count) {
          live.current.count = n;
          live.current.lastCountAt = now;
          setCount(n);
          setStuck(false);
        }
        setSeen(true);
        if (n >= test.reps) {
          live.current.over = true;
          setPhase("ask");
          return;
        }
      } else if (now - live.current.lastSeen > 1500) setSeen(false);
      if (now - live.current.lastCountAt > STUCK_MS) setStuck(true);
      if (canvas.current) drawPose(canvas.current, video, frame, { mirror: true, focus, state });
    },
    // `camera` is created just below; only its stable video ref is read here.
    [def, test.reps], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const camera = useCamera(onFrame);
  const startCamera = camera.start;
  const stopCamera = camera.stop;

  useEffect(() => {
    if (!def) return;
    tracker.current = new ExerciseTracker(def, {});
    live.current = { count: 0, lastSeen: performance.now(), lastCountAt: performance.now(), over: false };
    void startCamera("user");
    return () => stopCamera();
  }, [def, startCamera, stopCamera]);
  useEffect(() => {
    if (phase !== "live") stopCamera();
  }, [phase, stopCamera]);
  // Keep the screen awake while the camera runs.
  useEffect(() => {
    if (camera.status !== "running" || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    navigator.wakeLock.request("screen").then((l) => (lock = l), () => {});
    return () => void lock?.release();
  }, [camera.status]);

  /** Tells the physio, in plain English (their screens are in English). */
  async function tell(text: string): Promise<boolean> {
    setBusy(true);
    try {
      await must(reportSymptom({ pain: null, text, sessionId: null }));
      return true;
    } catch {
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function stop() {
    live.current.over = true;
    setTestsState("stopped");
    setPhase("stopped");
    setTold(await tell(`Movement test at sign-up: the patient pressed "Stop, it hurts" during ${test.during.en} (${live.current.count} of ${test.reps} done).`));
  }
  async function answer(after: After) {
    setUnsent(false);
    const sent = await tell(`Movement test at sign-up: ${test.name.en.toLowerCase()}, ${live.current.count} of ${test.reps} done. Pain afterwards: ${after}.`);
    if (after === "worse") {
      setTestsState("stopped");
      setEnded("worse");
      setTold(sent);
      setPhase("stopped");
    } else if (!sent) {
      // Not marked done until the physio has it: the patient can press again.
      setUnsent(true);
    } else {
      setTestsState("done");
      setPhase("done");
    }
  }

  if (!def) {
    return (
      <CvPage>
        <p className="nx-sub mt-10 text-center">{en ? "This test is not ready yet." : "यह test अभी तैयार नहीं है।"}</p>
        <Link href="/" className="nx-pb mt-6">
          {en ? "Back to Home" : "होम पर वापस"}
        </Link>
      </CvPage>
    );
  }

  if (phase === "stopped") {
    return (
      <CvPage>
        <div className="mx-auto flex w-full max-w-[560px] flex-1 flex-col">
          <div className="flex flex-col items-center pt-[34px] text-center">
            <span className="grid size-[76px] place-items-center rounded-full bg-[rgba(244,128,32,.13)] text-[#f48020]">
              <NIco name="pause" size={38} />
            </span>
            <h1 className="nx-q mt-[18px]">
              {en ? "We have stopped." : "हमने रोक दिया है।"}
              <br />
              {en ? "Thank you for telling me." : "बताने के लिए शुक्रिया।"}
            </h1>
            <p className="nx-sub mt-1.5 max-w-[320px]">{en ? "No more tests today. Sit or lie down in a position that is comfortable." : "आज और test नहीं। जिस position में आराम मिले, वैसे बैठ या लेट जाइए।"}</p>
            <div className="nx-g nx-list mt-[22px] w-full text-left">
              <div className="nx-row">
                <span className="chip">
                  <NIco name={told === false ? "alert" : "check"} />
                </span>
                <span className="rl">
                  {told === false ? (en ? "Your physio could not be told just now" : "आपके फ़िज़ियो को अभी नहीं बता पाए") : told === null ? (en ? "Telling your physio…" : "आपके फ़िज़ियो को बता रहे हैं…") : en ? "Your physio has been told" : "आपके फ़िज़ियो को बता दिया है"}
                  <small>{told === false ? (en ? "Please tell them at your next visit" : "अगली विज़िट पर उन्हें ज़रूर बताइए") : ended === "worse" ? (en ? `Your pain was worse after: ${test.during.en}` : `इसके बाद दर्द बढ़ा: ${test.during.hi}`) : en ? `You stopped during: ${test.during.en}` : `आपने यहाँ रोका: ${test.during.hi}`}</small>
                </span>
              </div>
              {more === "sent" ? (
                <div className="nx-row">
                  <span className="chip">
                    <NIco name="check" />
                  </span>
                  <span className="rl">{en ? "Sent to your physio" : "आपके फ़िज़ियो को भेज दिया"}</span>
                </div>
              ) : (
                <button type="button" className="nx-row" onClick={() => setMore("open")}>
                  <span className="chip">
                    <NIco name="chat" />
                  </span>
                  <span className="rl">
                    {en ? "Tell your physio more" : "अपने फ़िज़ियो को और बताइए"}
                    <small>{en ? "What you felt, in your own words" : "आपको क्या महसूस हुआ, अपने शब्दों में"}</small>
                  </span>
                  <NIco name="chev" className="text-[#8a94a0]" />
                </button>
              )}
            </div>
            {more === "open" && (
              <div className="w-full">
                <TypeBox label={en ? "Type what you felt" : "जो महसूस हुआ, लिखिए"} busy={busy} onSend={(t) => void tell(`About the movement test at sign-up, in the patient's words: ${t.slice(0, 500)}`).then((ok) => setMore(ok ? "sent" : "open"))} />
              </div>
            )}
          </div>
          <div className="mt-auto flex w-full flex-col pt-[18px] lg:max-w-[420px] lg:self-center">
            <button type="button" className="nx-pb" onClick={() => navigate("/")}>
              {en ? "Back to Home" : "होम पर वापस"}
            </button>
            <div className="nx-urgent mt-3.5">
              <NIco name="alert" />
              <span>
                <b>{en ? "Urgent help." : "तुरंत मदद।"}</b> {en ? "If the pain is severe or new, call 112." : "दर्द बहुत तेज़ या नया हो तो 112 पर कॉल करें।"}
              </span>
            </div>
          </div>
        </div>
      </CvPage>
    );
  }

  if (phase === "done") {
    return (
      <CvPage>
        <div className="mx-auto flex w-full max-w-[560px] flex-1 flex-col items-center pt-10 text-center">
          <span className="nx-ring size-[112px]">
            <svg viewBox="0 0 40 40">
              <circle cx="20" cy="20" r="15.9" pathLength={100} />
              <circle className="p" cx="20" cy="20" r="15.9" pathLength={100} />
            </svg>
            <b>
              <NIco name="check" />
            </b>
          </span>
          <h1 className="nx-q mt-[18px]">{en ? `That is the test done. Thank you, ${me.displayName.split(/\s+/)[0]}.` : `Test हो गया। शुक्रिया, ${me.displayName.split(/\s+/)[0]}।`}</h1>
          <p className="nx-sub mt-1.5 max-w-[320px]">{en ? "Your physio will see how it went, with your answers." : "आपके फ़िज़ियो आपके जवाबों के साथ यह भी देखेंगे।"}</p>
          <div className="mt-auto flex w-full flex-col pt-[18px] lg:max-w-[420px]">
            <button type="button" className="nx-pb" onClick={() => navigate("/")}>
              {en ? "Go to my home" : "मेरे होम पर जाएँ"}
            </button>
          </div>
        </div>
      </CvPage>
    );
  }

  const stopButton = (
    <button type="button" className="nx-stopb" onClick={() => void stop()}>
      <NIco name="pause" />
      {en ? "Stop, it hurts" : "रोकिए, दर्द हो रहा है"}
    </button>
  );
  const failed = camera.status === "error";
  return (
    <main className="nx-test">
      <video ref={camera.videoRef} className={`-scale-x-100 ${phase === "ask" ? "opacity-40" : ""}`} playsInline muted aria-label={en ? "Camera preview" : "कैमरा"} />
      <canvas ref={canvas} className={`pointer-events-none ${phase === "ask" ? "opacity-40" : ""}`} aria-hidden />
      <div className={`nx-fog ${phase === "ask" ? "ok" : seen ? "beat" : "wait"}`} />
      <div className="nx-sbar ok">
        <span className="tlab">{test.name[lang]}</span>
        <span className="tnum">{phase === "ask" ? (en ? `${count} of ${test.reps} done` : `${test.reps} में से ${count} हो गए`) : en ? `${Math.min(count + 1, test.reps)} of ${test.reps}` : `${test.reps} में से ${Math.min(count + 1, test.reps)}`}</span>
      </div>
      <p className="nx-tnote">{en ? "Sample test · waiting for the physio to confirm" : "Sample test · फ़िज़ियो ने अभी पक्का नहीं किया"}</p>
      {phase === "live" && !failed && (
        <>
          <div className="nx-cnt" aria-live="polite">
            {count}
          </div>
          <p className="nx-setl">{seen ? test.cue[lang] : en ? "I can't see you. Step into the camera view." : "आप नहीं दिख रहे। कैमरे के सामने आइए।"}</p>
          {stuck && (
            <button type="button" className="nx-setl !top-auto bottom-[128px] underline" onClick={() => ((live.current.over = true), setPhase("ask"))}>
              {en ? "Not counting? Tap here when you have done them." : "गिनती नहीं हो रही? पूरा करके यहाँ टैप करें।"}
            </button>
          )}
          {stopButton}
          <div className="nx-tguide" aria-hidden="true">
            <BendFigure />
          </div>
        </>
      )}
      {phase === "live" && failed && (
        <div className="nx-tq" role="alert">
          <p className="pt">{en ? "The camera could not start" : "कैमरा शुरू नहीं हो पाया"}</p>
          <p className="nx-sub">{en ? (camera.error ?? "Please allow the camera for Kynex and try again.") : "Kynex को कैमरे की इजाज़त दीजिए, फिर कोशिश कीजिए।"}</p>
          <button type="button" className="nx-pb mt-4" onClick={() => void startCamera("user")}>
            {en ? "Try again" : "फिर कोशिश करें"}
          </button>
          <button type="button" className="nx-sb mt-2.5" onClick={() => navigate("/")}>
            {en ? "Do it later" : "बाद में"}
          </button>
        </div>
      )}
      {phase === "ask" && (
        <div className="nx-tq">
          <p className="pt">
            <VoiceMark className="size-[26px] shrink-0" />
            {en ? "How is your pain now?" : "अब आपका दर्द कैसा है?"}
          </p>
          <div className="nx-three">
            {(["better", "the same", "worse"] as After[]).map((a) => (
              <button key={a} type="button" className="nx-cb" disabled={busy} onClick={() => void answer(a)}>
                {a === "better" ? (en ? "Better" : "कम है") : a === "the same" ? (en ? "The same" : "वैसा ही है") : en ? "Worse" : "बढ़ गया"}
              </button>
            ))}
          </div>
          <p className="nx-or">
            <NIco name="wave" />
            {en ? "Or just say it." : "या बस बोलिए।"}
          </p>
          {unsent && (
            <p role="alert" className="mt-2 text-[13.5px] text-bad">
              {en ? "Kynex could not be reached. Please press your answer again." : "Kynex से कनेक्ट नहीं हो पाया। अपना जवाब फिर दबाइए।"}
            </p>
          )}
          {stopButton}
        </div>
      )}
    </main>
  );
}

function countOf(def: ExerciseDefinition, s: ReturnType<ExerciseTracker["snapshot"]>): number {
  if (def.kind !== "reps") return s.holdsCompleted;
  return def.laterality === "alternating" ? Math.min(s.reps.left, s.reps.right) : s.reps.total;
}

/** A figure that clearly faces right and leans back, with the standing position shown faintly behind it. */
function BendFigure() {
  const c = "#fff";
  const G = { f: [58, 106], k: [58, 85], h: [58, 64], s: [58, 37], hd: [58, 23], e: [54, 51], ha: [58, 62], n: [67.5, 24], t: [67, 106] };
  const B = { f: [58, 106], k: [60, 85], h: [63, 64], s: [51, 40], hd: [44, 28], e: [50, 55], ha: [60, 62], n: [52.3, 21.5], t: [67, 106] };
  const body = (q: typeof G, opacity: number) => (
    <g opacity={opacity}>
      <path d={`M${q.f.join(" ")}L${q.t.join(" ")}`} stroke={c} strokeWidth="7" />
      <path d={`M${q.h.join(" ")}L${q.k.join(" ")}L${q.f.join(" ")}`} stroke={c} strokeWidth="9" />
      <path d={`M${q.s.join(" ")}L${q.h.join(" ")}`} stroke={c} strokeWidth="12.5" />
      <path d={`M${q.s.join(" ")}L${q.e.join(" ")}L${q.ha.join(" ")}`} stroke={c} strokeOpacity=".8" strokeWidth="6.5" />
      <circle cx={q.hd[0]} cy={q.hd[1]} r="8.5" fill={c} />
      <circle cx={q.n[0]} cy={q.n[1]} r="2.6" fill={c} />
    </g>
  );
  return (
    <svg viewBox="4 4 112 112" fill="none" strokeLinecap="round" strokeLinejoin="round">
      {body(G, 0.22)}
      {body(B, 1)}
      <path d="M58 9.5Q47 8.5 40.5 15.5" stroke="#f48020" strokeWidth="2.6" />
      <path d="M38.5 18.5L39.8 12M38.5 18.5L45 17.2" stroke="#f48020" strokeWidth="2.6" />
    </svg>
  );
}
