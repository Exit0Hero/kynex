import { getGetMyMobilityQueryKey, saveMobilityTest, useGetMyMobility, type MobilityInput, type MobilityResult } from "@kynex/api-client-react";
import type { PoseFrame } from "@kynex/motion";
import { mobility } from "@kynex/motion-experimental";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "wouter";
import { NIco } from "../../components/next/NIco.tsx";
import { CvPage, useCalm } from "../../components/signup/parts.tsx";
import { VoiceMark } from "../../components/VoiceMark.tsx";
import { must, ok } from "../../lib/api.ts";
import { cameraErrorText } from "../../lib/camera-errors.ts";
import { APP_BUILD, useMotionEngine } from "../../lib/engine.ts";
import { CervicalRun } from "../../lib/cervical-run.ts";
import { anchorFor } from "../../lib/mobility-camera.ts";
import { useLang } from "../../lib/lang.ts";
import { NeckOverlay } from "../../lib/neck-overlay.ts";
import { drawPose, fillsScreen, useCamera, warmPose } from "../../lib/pose.ts";
import { playSound } from "../../lib/sounds.ts";

type Phase = "live" | "ask" | "stopped";
type Step = mobility.MobilityStep;
/** With no new try for this long, a way on is offered so nobody is left stuck in front of the camera. */
const STUCK_MS = 25_000;
const BETWEEN_MS = 2500;
/** A problem is named only when it lasts this long, so the instruction does not flicker. */
const BLOCK_SHOWN_MS = 700;
/** How long the reason a try did not count stays on screen. */
const LOST_SHOWN_MS = 3500;
/** "Keep your shoulders still" stays at least this long, so it can be read. */
const WARN_SHOWN_MS = 1800;
const EMPTY = new mobility.MobilityMeasurer({ joint: "neck", side: null }).snapshot();

/**
 * The camera mobility test (drawing approved 31 Dec 2026, version 2): one movement per joint, three tries, the angle
 * live on the joint, "Stop, it hurts" always one touch away. On trial, test accounts only. Instructions are text and
 * sounds: Fola is the only voice, and these lines are not recorded yet.
 */
export function MobilityTestPage() {
  useCalm();
  const q = useGetMyMobility({ query: { queryKey: getGetMyMobilityQueryKey() } });
  const m = ok(q);
  const only = new URLSearchParams(window.location.search).get("only");
  // The list is fixed once the test starts: a refresh in the background must not change it half-way.
  const [steps, setSteps] = useState<Step[] | null>(null);
  useEffect(() => {
    if (!m || steps) return;
    const all = mobility.mobilitySteps(m.forwardBend);
    const some = all.filter((s) => only === s.joint || only === `${s.joint}-${s.side}`);
    setSteps(some.length ? some : all);
  }, [m, only, steps]);
  return steps ? <Live steps={steps} /> : <main className="nx-test" />;
}

function Live({ steps }: { steps: Step[] }) {
  const [lang] = useLang();
  const en = lang === "en";
  const [, navigate] = useLocation();
  const qc = useQueryClient();
  const engine = useMotionEngine();
  const [phase, setPhase] = useState<Phase>("live");
  const [at, setAt] = useState(0);
  const [state, setState] = useState(EMPTY);
  const [between, setBetween] = useState(false);
  const [stuck, setStuck] = useState(false);
  const [shoulders, setShoulders] = useState(false);
  const [lostWhy, setLostWhy] = useState<mobility.MobilityBlock | null>(null);
  const [fill, setFill] = useState(steps[0]!.joint !== "neck");
  const [busy, setBusy] = useState(false);
  const [told, setTold] = useState<boolean | null>(null);
  const [unsent, setUnsent] = useState(false);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const run = useRef({ at: 0, m: new mobility.MobilityMeasurer(steps[0]!), results: [] as MobilityResult[], key: "", tries: 0, lastTryAt: performance.now(), resumeAt: 0, over: false, block: null as mobility.MobilityBlock | null, blockAt: 0, lost: 0, lostAt: -Infinity, setup: null as mobility.MobilityLive["setup"], warnUntil: 0, warned: false });
  const neckOverlay = useRef(new NeckOverlay());
  /** Research only (switch cervicalRom, off): measured beside the test, never shown. */
  const research = useRef<CervicalRun | null>(null);
  const researchOn = (engine?.switches.cervicalRom ?? false) && steps.some((s) => s.joint === "neck");
  useEffect(() => {
    if (!researchOn) return;
    const r = (research.current = new CervicalRun());
    return () => r.close();
  }, [researchOn]);
  const step = steps[at]!;
  const joints = useMemo(() => [...new Set(steps.map((s) => s.joint))], [steps]);

  /** Keeps this movement's results and goes to the next one, or to the question at the end. */
  const next = useCallback(() => {
    const r = run.current;
    if (r.over) return;
    r.results.push(...resultsOf(r.m));
    setStuck(false);
    if (r.at + 1 >= steps.length) {
      r.over = true;
      setPhase("ask");
      return;
    }
    r.at++;
    r.m = new mobility.MobilityMeasurer(steps[r.at]!);
    r.key = "";
    r.tries = 0;
    r.lost = 0;
    r.lostAt = -Infinity;
    setLostWhy(null);
    r.warnUntil = 0;
    r.warned = false;
    setShoulders(false);
    r.resumeAt = performance.now() + BETWEEN_MS;
    r.lastTryAt = r.resumeAt;
    setAt(r.at);
    setState(r.m.snapshot());
    setBetween(true);
  }, [steps]);

  const onFrame = useCallback(
    (frame: PoseFrame | null) => {
      const r = run.current;
      const video = camera.videoRef.current, c = canvas.current;
      if (!video || !c || r.over) return;
      const now = performance.now();
      // The neck shows the whole camera picture: filling a tall screen cuts off the shoulders.
      const covers = r.m.step.joint !== "neck" && fillsScreen(c.clientWidth, c.clientHeight, video.videoWidth, video.videoHeight);
      setFill(covers);
      const s = r.m.step;
      const waiting = now < r.resumeAt;
      const live = waiting ? r.m.snapshot() : r.m.update(frame, frame?.t ?? now);
      if (!waiting) setBetween(false);
      if (s.joint === "neck") research.current?.frame(frame, video, frame?.t ?? now);
      // The neck has its own drawing: dots on the face would look as if the face were measured.
      drawPose(c, video, s.joint === "neck" ? null : frame, { mirror: true, focus: mobility.mobilityJoints(s.joint, r.m.measuredSide), state: live.angle !== null ? "good" : "idle", fill: covers });
      if (frame && s.joint === "neck") drawNeck(neckOverlay.current, c, video, frame, live, r.m.neckFrame, covers, now);
      else if (frame) drawLabels(c, video, frame, s, r.m.measuredSide, live.angle, covers);
      if (s.joint === "neck" && live.setup !== r.setup) {
        // A light touch when the shoulder line is set, where the phone can.
        if (r.setup === "shoulders") navigator.vibrate?.(30);
        r.setup = live.setup;
      }
      if (live.shouldersMoving) r.warnUntil = now + WARN_SHOWN_MS;
      const warn = now < r.warnUntil && live.phase !== "done";
      if (warn !== r.warned) {
        r.warned = warn;
        if (warn) navigator.vibrate?.([40, 60, 40]);
        setShoulders(warn);
      }
      if (live.tries.length !== r.tries) {
        r.tries = live.tries.length;
        r.lastTryAt = now;
        setStuck(false);
        playSound(live.phase === "done" ? "done" : "rep");
      } else if (now - r.lastTryAt > STUCK_MS) setStuck(true);
      if (live.lost.length !== r.lost) {
        r.lost = live.lost.length;
        r.lostAt = now;
        setLostWhy(live.lost.at(-1) ?? null);
      } else if (now - r.lostAt > LOST_SHOWN_MS && r.lostAt > 0) {
        r.lostAt = -Infinity;
        setLostWhy(null);
      }
      if (live.block !== r.block) {
        r.block = live.block;
        r.blockAt = now;
      }
      if (live.block && now - r.blockAt < BLOCK_SHOWN_MS) return;
      const key = `${live.phase}|${live.block}|${live.side}|${live.tries.length}|${live.missed}|${live.setup}`;
      if (key !== r.key) {
        r.key = key;
        setState(live);
      }
      if (live.phase === "done") next();
    },
    // `camera` is created just below; only its stable video ref is read here.
    [next], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const anchor = anchorFor(step.joint);
  const camera = useCamera(onFrame, engine ?? undefined, undefined, undefined, false, false, anchor);
  const startCamera = camera.start;
  const stopCamera = camera.stop;
  // The tracker is set up before the camera opens, so the first picture already has its lines.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!engine) return;
    let gone = false;
    void warmPose(engine.switches).then(() => !gone && setReady(true));
    return () => void (gone = true);
  }, [engine]);
  // What the camera locks on to is read when it starts, so it starts again when the movements move on from the neck.
  useEffect(() => {
    if (!ready || run.current.over) return;
    run.current.lastTryAt = performance.now();
    void startCamera("user");
    return () => stopCamera();
  }, [ready, anchor, startCamera, stopCamera]);
  useEffect(() => {
    if (phase !== "live") stopCamera();
  }, [phase, stopCamera]);
  // Keep the screen awake while the camera runs.
  useEffect(() => {
    if (camera.status === "running") run.current.lastTryAt = performance.now();
    if (camera.status !== "running" || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    navigator.wakeLock.request("screen").then((l) => (lock = l), () => {});
    return () => void lock?.release();
  }, [camera.status]);

  async function save(o: Pick<MobilityInput, "status" | "stoppedDuring" | "painAfter">): Promise<boolean> {
    setBusy(true);
    const cervical = research.current?.data();
    try {
      await must(saveMobilityTest({ protocol: mobility.MOBILITY_PROTOCOL, results: run.current.results, appBuild: APP_BUILD.slice(0, 200), ...(cervical ? { cervical } : {}), ...o }));
      await qc.invalidateQueries({ queryKey: getGetMyMobilityQueryKey() });
      return true;
    } catch {
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function stop() {
    const r = run.current;
    if (!r.over) r.results.push(...resultsOf(r.m));
    r.over = true;
    setPhase("stopped");
    setTold(null);
    setTold(await save({ status: "stopped", stoppedDuring: steps[r.at]!.joint, painAfter: null }));
  }
  async function answer(painAfter: "better" | "same" | "worse") {
    setUnsent(false);
    if (!(await save({ status: "done", stoppedDuring: null, painAfter }))) return setUnsent(true);
    if (painAfter === "worse") {
      setTold(true);
      setPhase("stopped");
    } else navigate("/mobility", { replace: true });
  }

  if (phase === "stopped") {
    return (
      <CvPage>
        <div className="mx-auto flex w-full max-w-[560px] flex-1 flex-col items-center pt-8 text-center">
          <span className="grid size-[76px] place-items-center rounded-full bg-[rgba(244,128,32,.13)] text-[#f48020]">
            <NIco name="pause" size={38} />
          </span>
          <h1 className="nx-q mt-4">{en ? "We have stopped. Thank you for telling me." : "हमने रोक दिया है। बताने के लिए शुक्रिया।"}</h1>
          <p className="nx-sub mt-2 max-w-[340px]">{en ? "Sit or lie down in a position that is comfortable." : "जिस position में आराम मिले, वैसे बैठ या लेट जाइए।"}</p>
          <p className="mt-5 font-semibold" role="status">
            {told === null ? (en ? "Telling your physio…" : "आपके फ़िज़ियो को बता रहे हैं…") : told ? (en ? "Your physio has been told" : "आपके फ़िज़ियो को बता दिया है") : en ? "Your physio could not be told just now" : "आपके फ़िज़ियो को अभी नहीं बता पाए"}
          </p>
          {told === false && (
            <button type="button" className="nx-sb mt-3 max-w-[320px]" disabled={busy} onClick={() => void stop()}>
              {en ? "Try again" : "फिर कोशिश करें"}
            </button>
          )}
          <div className="mt-auto flex w-full flex-col pt-6 lg:max-w-[420px]">
            <button type="button" className="nx-pb" onClick={() => navigate("/")}>
              {en ? "Back to Home" : "होम पर वापस"}
            </button>
            <div className="nx-urgent mt-3">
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

  const broken = camera.status === "error";
  const dim = phase === "ask" ? "opacity-40" : "";
  const stopButton = (
    <button type="button" className="nx-stopb" onClick={() => void stop()}>
      <NIco name="pause" />
      {en ? "Stop, it hurts" : "रोकिए, दर्द हो रहा है"}
    </button>
  );
  return (
    <main className="nx-test nx-mob">
      <video ref={camera.videoRef} className={`-scale-x-100 ${dim}`} style={{ objectFit: fill ? "cover" : "contain" }} playsInline muted aria-label={en ? "Camera preview" : "कैमरा"} />
      <canvas ref={canvas} className={`pointer-events-none ${dim}`} aria-hidden />
      <div className="nx-sbar ok">
        <span className="tlab">{stepName(step, en)}</span>
        <span className="tnum">{en ? `${joints.indexOf(step.joint) + 1} of ${joints.length}` : `${joints.length} में से ${joints.indexOf(step.joint) + 1}`}</span>
      </div>
      {phase === "live" && !broken && (
        <div className="nx-mobcard">
          <div className="say" aria-live="polite">
            <b>{between ? (en ? `Well done. Next: ${stepName(step, en).toLowerCase()}` : `बहुत अच्छे। अब: ${stepName(step, en)}`) : shoulders ? KEEP_STILL(en) : sayText(step, state, camera.status !== "running", en)}</b>
            {!between && lostWhy && <p>{en ? "That one did not count." : "यह वाला नहीं गिना गया।"} {!(shoulders && lostWhy === "shoulders-still") && sayText(step, { ...state, block: lostWhy }, false, en)}</p>}
            {!between && step.joint === "neck" && !shoulders && !lostWhy && !state.block && state.setup === null && camera.status === "running" && <p>{KEEP_STILL(en)}</p>}
            {!between && <p>{progress(step, state, en)}</p>}
            {stuck && (
              <button type="button" className="skip" onClick={next}>
                {en ? "Not working? Skip this one" : "नहीं हो रहा? इसे छोड़िए"}
              </button>
            )}
          </div>
          {stopButton}
        </div>
      )}
      {phase === "live" && broken && (
        <div className="nx-tq" role="alert">
          <p className="pt">{en ? "The camera could not start" : "कैमरा शुरू नहीं हो पाया"}</p>
          <p className="nx-sub">{cameraErrorText(camera.errorCode ?? "other", lang)}</p>
          <button type="button" className="nx-pb mt-4" onClick={() => void startCamera("user")}>
            {en ? "Try again" : "फिर कोशिश करें"}
          </button>
          <button type="button" className="nx-sb mt-2" onClick={() => navigate("/mobility")}>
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
            {(["better", "same", "worse"] as const).map((a) => (
              <button key={a} type="button" className="nx-cb" disabled={busy} onClick={() => void answer(a)}>
                {a === "better" ? (en ? "Better" : "कम है") : a === "same" ? (en ? "The same" : "वैसा ही है") : en ? "Worse" : "बढ़ गया"}
              </button>
            ))}
          </div>
          {unsent && (
            <p role="alert" className="mt-2 text-note text-bad">
              {en ? "Kynex could not be reached. Please press your answer again." : "Kynex से कनेक्ट नहीं हो पाया। अपना जवाब फिर दबाइए।"}
            </p>
          )}
        </div>
      )}
    </main>
  );
}

function resultsOf(m: mobility.MobilityMeasurer): MobilityResult[] {
  const { joint, side } = m.step;
  const s = m.snapshot();
  return (joint === "neck" ? (["left", "right"] as const) : [side]).map((x) => ({
    joint,
    side: x,
    best: m.best(x),
    tries: s.tries.filter((t) => t.side === x).map((t) => t.angle),
    missed: Math.min(s.missed, 1000),
  }));
}

function stepName(s: Step, en: boolean): string {
  if (s.joint === "neck") return en ? "Neck" : "गर्दन";
  if (s.joint === "hip") return en ? "Hips" : "कूल्हे";
  const side = s.side === "left" ? (en ? "Left" : "बायाँ") : en ? "Right" : "दायाँ";
  return `${side} ${s.joint === "shoulder" ? (en ? "shoulder" : "कंधा") : en ? "ankle" : "टखना"}`;
}

const KEEP_STILL = (en: boolean) => (en ? "Keep your shoulders still. Move only your neck" : "कंधे स्थिर रखिए। सिर्फ़ गर्दन हिलाइए");

function sayText(s: Step, l: mobility.MobilityLive, starting: boolean, en: boolean): string {
  if (starting) return en ? "Getting the camera ready. The first time can take up to a minute." : "कैमरा तैयार हो रहा है। पहली बार एक मिनट तक लग सकता है।";
  const side = s.side ?? "left";
  switch (l.block) {
    case "no-person":
      if (s.joint === "neck") return en ? "Show your head and both shoulders" : "सिर और दोनों कंधे दिखाइए";
      return en ? "Prop your phone up and step back until your whole body shows" : "फ़ोन को टिकाकर रखिए और पीछे जाइए ताकि पूरा शरीर दिखे";
    case "not-seen":
      return s.joint === "neck" ? (en ? "Show your head and both shoulders" : "सिर और दोनों कंधे दिखाइए") : s.joint === "ankle" ? (en ? "Step back until your knees and feet show" : "पीछे जाइए ताकि घुटने और पैर दिखें") : en ? "Step back until your whole body shows" : "पीछे जाइए ताकि पूरा शरीर दिखे";
    case "face-camera":
      return en ? "Turn to face the camera" : "कैमरे की ओर मुँह कीजिए";
    case "head-turned":
      return en ? "Keep your face toward the camera" : "चेहरा कैमरे की ओर रखिए";
    case "shoulders-level":
      return en ? "Hold the phone upright" : "फ़ोन सीधा खड़ा पकड़िए";
    case "shoulders-still":
      return KEEP_STILL(en);
    case "turn-side":
    case "other-side":
      return s.side === null ? (en ? "Turn sideways to the camera" : "कैमरे की ओर बगल करके खड़े हों") : en ? `Turn so your ${side} side is toward the camera` : `ऐसे मुड़िए कि ${side === "left" ? "बायाँ" : "दायाँ"} हिस्सा कैमरे की ओर हो`;
    case "stand-straight":
      return s.joint === "neck" ? (en ? "Hold your head straight and still" : "सिर सीधा और स्थिर रखिए") : en ? "Stand straight and still" : "सीधे और स्थिर खड़े रहिए";
    case "knees-bent":
      return en ? "Keep your knees straight, bend less if you need to" : "घुटने सीधे रखिए, ज़रूरत हो तो कम झुकिए";
    case "heel-up":
      return en ? "Keep your heel on the floor" : "एड़ी ज़मीन पर रखिए";
  }
  if (l.setup === "shoulders") return en ? "Relax your shoulders and stay still" : "कंधे ढीले छोड़िए और स्थिर रहिए";
  if (l.setup === "head") return en ? "Shoulders set. Now look straight ahead" : "कंधे सेट हैं। अब सीधे सामने देखिए";
  if (l.phase === "placing") return en ? "Good. Hold still for a moment" : "अच्छा। एक पल स्थिर रहिए";
  switch (s.joint) {
    case "neck": {
      const left = l.tries.filter((t) => t.side === "left").length, right = l.tries.length - left;
      // One side finished: ask only for the other.
      if (left >= mobility.MOBILITY_TRIES) return en ? "Now bring your right ear toward your right shoulder" : "अब दायाँ कान दाएँ कंधे की ओर लाइए";
      if (right >= mobility.MOBILITY_TRIES) return en ? "Now bring your left ear toward your left shoulder" : "अब बायाँ कान बाएँ कंधे की ओर लाइए";
      return en ? "Bring your ear toward your shoulder, then the other side" : "कान को कंधे की ओर लाइए, फिर दूसरी तरफ़";
    }
    case "shoulder":
      return en ? `Raise your ${side} arm forward and up, then lower it` : `${side === "left" ? "बायाँ" : "दायाँ"} हाथ आगे से ऊपर उठाइए, फिर नीचे`;
    case "hip":
      return en ? "Bend forward slowly from your hips, then come up" : "कूल्हों से धीरे-धीरे आगे झुकिए, फिर ऊपर आइए";
    case "ankle":
      return en ? "Push your knee forward over your toes, then back" : "घुटना पंजों के ऊपर आगे लाइए, फिर पीछे";
  }
}

function progress(s: Step, l: mobility.MobilityLive, en: boolean): string {
  const of = (side: Step["side"]) => l.tries.filter((t) => t.side === side);
  const best = l.tries.length ? Math.round(Math.max(...l.tries.map((t) => t.angle))) : null;
  const n = mobility.MOBILITY_TRIES;
  if (l.setup === "shoulders") return en ? "Finding your own shoulder line. It does not have to be level." : "आपके कंधों की अपनी लाइन देख रहे हैं। बराबर होना ज़रूरी नहीं।";
  const head =
    s.joint === "neck"
      ? en ? `Left ${of("left").length} of ${n} · Right ${of("right").length} of ${n}` : `बाएँ ${of("left").length}/${n} · दाएँ ${of("right").length}/${n}`
      : en ? `Try ${Math.min(of(s.side).length + 1, n)} of ${n}` : `कोशिश ${Math.min(of(s.side).length + 1, n)}/${n}`;
  return best === null ? head : `${head} · ${en ? "best so far" : "अब तक सबसे ज़्यादा"} ${best}°`;
}

function drawNeck(o: NeckOverlay, c: HTMLCanvasElement, video: HTMLVideoElement, frame: PoseFrame, live: mobility.MobilityLive, neck: mobility.MobilityMeasurer["neckFrame"], covers: boolean, now: number) {
  const ctx = c.getContext("2d"), vw = video.videoWidth, vh = video.videoHeight;
  if (!ctx || !vw || !vh) return;
  const scale = covers ? Math.max(c.width / vw, c.height / vh) : Math.min(c.width / vw, c.height / vh);
  const ox = (c.width - vw * scale) / 2, oy = (c.height - vh * scale) / 2, dpr = c.width / c.clientWidth;
  // Finer when the person stands further away.
  const wide = Math.abs(frame.image[11]!.x - frame.image[12]!.x) * vw * scale;
  const u = dpr * Math.min(1, Math.max(0.55, wide / (dpr * 220)));
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  o.draw(ctx, { frame, now, live, neck, u, width: c.width, height: c.height, at: (p) => ({ x: ox + (1 - p.x / frame.aspect) * vw * scale, y: oy + p.y * vh * scale }) });
  ctx.restore();
}

/** Angle labels over the picture: large and orange on the joint being measured, small elsewhere. Same fit as the lines. */
function drawLabels(c: HTMLCanvasElement, video: HTMLVideoElement, f: PoseFrame, s: Step, near: "left" | "right", angle: number | null, covers: boolean) {
  const ctx = c.getContext("2d"), vw = video.videoWidth, vh = video.videoHeight;
  if (!ctx || !vw || !vh) return;
  const scale = covers ? Math.max(c.width / vw, c.height / vh) : Math.min(c.width / vw, c.height / vh);
  const ox = (c.width - vw * scale) / 2, oy = (c.height - vh * scale) / 2;
  // Labels shrink with a small picture (a wide webcam shown on a phone) and never cover each other.
  const u = (c.width / c.clientWidth) * Math.min(1, Math.max(0.6, Math.min(vw, vh) * scale / ((c.width / c.clientWidth) * 390)));
  const drawn: { x: number; y: number; w: number; h: number }[] = [];
  const put = (p: { x: number; y: number }, deg: number, big: boolean) => {
    const w = (big ? 78 : 46) * u, h = (big ? 40 : 24) * u, off = (big ? 66 : 40) * u;
    const jx = ox + (1 - p.x) * vw * scale;
    // Beside the joint, on the side with more room, and always inside the picture.
    const x = Math.min(c.width - w / 2 - 4 * u, Math.max(w / 2 + 4 * u, jx + (jx > c.width / 2 ? -off : off)));
    const y = Math.min(c.height - h, Math.max(h, oy + p.y * vh * scale));
    if (!big && drawn.some((d) => Math.abs(d.x - x) < (d.w + w) / 2 && Math.abs(d.y - y) < (d.h + h) / 2)) return;
    drawn.push({ x, y, w, h });
    ctx.fillStyle = big ? "#f48020" : "rgb(28 46 73 / 0.85)";
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y - h / 2, w, h, 9 * u);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.font = `600 ${(big ? 25 : 14) * u}px "Plus Jakarta Sans", system-ui, sans-serif`;
    ctx.fillText(`${deg}°`, x, y);
  };
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const main = mobility.mainLabelAt(f, s.joint, near);
  if (main && angle !== null) put(main, angle, true);
  for (const l of mobility.liveLabels(f, "side", near)) {
    // The big label takes the place of a small one on the same joint.
    if (main && Math.hypot(l.at.x - main.x, l.at.y - main.y) < 0.03) continue;
    put(l.at, l.deg, false);
  }
  ctx.restore();
}
