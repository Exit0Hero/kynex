import { useEffect, useRef, useState } from "react";
import { markTalking } from "../../lib/media.ts";
import { isSpeaking } from "../../lib/voice.ts";
import { videoSrc } from "../../lib/exercise-videos.ts";
import { KynexAI } from "./KynexAI.tsx";
import { NIco } from "./NIco.tsx";
import { SideBlur } from "./SideBlur.tsx";

type Lang = "en" | "hi";

interface Props {
  exerciseId: string;
  name: string;
  /** "Left side · set 1 of 2", or nothing. */
  detail: string;
  lang: Lang;
  facing: "user" | "environment";
  voiceOn: boolean;
  setVoiceOn: (v: boolean) => void;
  isReps: boolean;
  count: number;
  perSet: number;
  holdSeconds: number;
  holdLeft: number | null;
  restLeft: number | null;
  restSeconds: number;
  /** The patient has started counting: the video carries on without its voice. */
  counting: boolean;
  paused: boolean;
  onResume: () => void;
  onTap: () => void;
  onStartHold: () => void;
  onSkipRest: () => void;
  onStop: () => void;
}

/**
 * An exercise shown by video, on the approved exercise screen: the patient's own camera is shown whole on it and the
 * exercise video sits small in the corner. Tapping the small picture swaps the two, as on a video call.
 * Nothing is watched or recorded: these exercises are counted by tapping the green circle.
 */
export function VideoStage(p: Props) {
  const en = p.lang === "en";
  const camera = useRef<HTMLVideoElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [cam, setCam] = useState<"starting" | "on" | "off">("starting");
  const [videoBig, setVideoBig] = useState(false);
  const [silent, setSilent] = useState(false);

  // The patient's own picture. It never leaves the phone; if the camera is refused, the video fills the screen.
  useEffect(() => {
    let stream: MediaStream | null = null;
    let gone = false;
    const media = navigator.mediaDevices?.getUserMedia?.({ video: { facingMode: p.facing }, audio: false });
    if (!media) {
      setCam("off");
      return;
    }
    media.then(
      (s) => {
        if (gone) return s.getTracks().forEach((t) => t.stop());
        stream = s;
        if (camera.current) {
          camera.current.srcObject = s;
          void camera.current.play().catch(() => {});
        }
        setCam("on");
      },
      () => !gone && setCam("off"),
    );
    return () => {
      gone = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [p.facing]);

  // The video starts on its own, after any spoken line. A phone that only allows a silent start offers the voice.
  useEffect(() => {
    const v = video.current;
    if (!v) return;
    let tries = 0;
    const id = setInterval(() => {
      if (isSpeaking() && tries++ < 15) return;
      clearInterval(id);
      v.play().catch(() => {
        v.muted = true;
        v.loop = true;
        setSilent(true);
        v.play().catch(() => {});
      });
    }, 200);
    return () => {
      clearInterval(id);
      markTalking(v, false);
    };
  }, [p.exerciseId]);

  useEffect(() => {
    const v = video.current;
    if (!v || !p.counting) return;
    v.muted = true;
    v.loop = true;
    setSilent(true);
    v.play().catch(() => {});
  }, [p.counting]);

  // Keep the screen awake during the exercise.
  useEffect(() => {
    if (!("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let active = true;
    const ask = () => {
      if (document.visibilityState !== "visible") return;
      void navigator.wakeLock.request("screen").then(
        (l) => (active ? (lock = l) : void l.release().catch(() => {})),
        () => {},
      );
    };
    ask();
    document.addEventListener("visibilitychange", ask);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", ask);
      void lock?.release().catch(() => {});
    };
  }, []);

  const mark = () => {
    const v = video.current;
    if (v) markTalking(v, !v.paused && !v.muted && !v.ended);
  };

  const big = videoBig || cam !== "on";
  const resting = p.restLeft !== null;
  const small = `nx-pip ${resting || (big && p.isReps) ? "up" : ""}`;

  return (
    <main className="fixed inset-0 z-20 bg-black text-white">
      <div className="relative size-full overflow-hidden">
        {/* Both pictures stay where they are in the page; only their size changes, so neither restarts on a swap. */}
        <div className={cam !== "on" ? "hidden" : big ? `${small} cam` : "nx-full"}>
          {/* Big: the whole camera picture, never zoomed, with a soft copy around it. Small: it fills its window. */}
          {!big && <SideBlur video={camera} mirror={p.facing === "user"} />}
          <video ref={camera} className={`relative size-full ${big ? "object-cover" : "object-contain"} ${p.facing === "user" ? "-scale-x-100" : ""}`} playsInline muted aria-label={en ? "Your camera" : "आपका कैमरा"} />
        </div>
        <div className={big ? "nx-full" : `${small} vid`}>
          {big && <img src={`/art/ex/${p.exerciseId}.jpg`} alt="" aria-hidden className="absolute inset-0 size-full scale-110 object-cover opacity-60 blur-2xl" />}
          <video
            ref={video}
            src={videoSrc(p.exerciseId, p.lang)}
            poster={`/art/ex/${p.exerciseId}.jpg`}
            className={`relative size-full ${big ? "object-contain" : "object-cover"}`}
            playsInline
            preload="auto"
            aria-label={en ? "How to do it" : "कैसे करें"}
            onPlay={mark}
            onPause={mark}
            onEnded={mark}
            onVolumeChange={mark}
          />
        </div>
        {cam === "on" && (
          <button
            type="button"
            className={`${small} ${big ? "cam" : "vid"} nx-swap`}
            onClick={() => {
              setVideoBig((v) => !v);
              void video.current?.play().catch(() => {});
            }}
            aria-label={big ? (en ? "Show my camera large" : "मेरा कैमरा बड़ा करें") : en ? "Watch the exercise large" : "एक्सरसाइज़ बड़ी करके देखें"}
          >
            <span aria-hidden>⤢</span>
          </button>
        )}

        {p.counting && !resting && !p.paused && <div className="nx-fog beat" aria-hidden />}

        <div className="nx-sbar">
          <button type="button" className="nx-cbtn stop" onClick={p.onStop} aria-label={en ? "Stop" : "रोकें"}>
            <NIco name="close" />
          </button>
          <p className="min-w-0 flex-1 truncate text-center text-[15px] font-semibold">{p.name}</p>
          <button type="button" className={`nx-cbtn ${p.voiceOn ? "" : "off"}`} aria-pressed={p.voiceOn} onClick={() => p.setVoiceOn(!p.voiceOn)} aria-label={p.voiceOn ? (en ? "Voice on" : "आवाज़ चालू") : en ? "Voice off" : "आवाज़ बंद"}>
            <NIco name="sound" />
          </button>
        </div>

        {!resting &&
          (p.isReps ? (
            <button type="button" key={p.count} className={`nx-cnt ${p.count > 0 ? "sw" : ""}`} onClick={p.onTap} aria-label={en ? `Count one rep. ${p.count} of ${p.perSet} done.` : `एक बार गिनें। ${p.perSet} में से ${p.count} पूरे।`}>
              {p.count}/{p.perSet}
            </button>
          ) : (
            <button type="button" className="nx-cnt" onClick={p.holdLeft === null ? p.onStartHold : undefined} aria-label={en ? "Start the hold" : "होल्ड शुरू करें"}>
              <span>
                {p.holdLeft ?? p.holdSeconds}
                <small>{p.holdLeft === null ? (en ? "tap to start" : "शुरू करें") : en ? "seconds" : "सेकंड"}</small>
              </span>
            </button>
          ))}
        <p className="nx-setl">
          {p.detail}
          {!resting && p.isReps && <span className="mt-0.5 block">{en ? "Tap the circle after each rep" : "हर बार करने के बाद घेरे को टैप करें"}</span>}
          {!en && <span className="mt-0.5 block font-medium">वीडियो की आवाज़ अभी अंग्रेज़ी में है।</span>}
        </p>

        {silent && !p.counting && (
          <button
            type="button"
            className="absolute left-1/2 z-[4] min-h-11 -translate-x-1/2 rounded-full bg-black/70 px-4 text-sm font-semibold"
            style={{ top: "calc(max(14px, env(safe-area-inset-top)) + 236px)" }}
            onClick={() => {
              const v = video.current;
              if (!v) return;
              v.muted = false;
              v.loop = false;
              v.currentTime = 0;
              setSilent(false);
              v.play().catch(() => {});
            }}
          >
            {en ? "Play with voice" : "आवाज़ के साथ चलाएँ"}
          </button>
        )}

        {p.paused && (
          <button type="button" className="nx-pop" onClick={p.onResume}>
            {en ? "Paused · tap to carry on" : "रुका हुआ · आगे बढ़ने के लिए टैप करें"}
          </button>
        )}

        {resting ? (
          <button type="button" className="nx-restbar" onClick={p.onSkipRest} aria-label={en ? `Rest, ${p.restLeft} seconds left. Tap to skip.` : `आराम, ${p.restLeft} सेकंड बाकी। छोड़ने के लिए टैप करें।`}>
            <i style={{ width: `${((p.restSeconds - (p.restLeft ?? 0)) / Math.max(1, p.restSeconds)) * 100}%` }} />
            <div>
              <b>{en ? "Rest" : "आराम"}</b>
              <small>{en ? `${p.restSeconds} seconds · set by your physio` : `${p.restSeconds} सेकंड · आपके फ़िज़ियो ने तय किया`}</small>
            </div>
            <span>{p.restLeft}</span>
          </button>
        ) : (
          big &&
          p.isReps && (
            <button type="button" className="nx-tapbar" onClick={p.onTap}>
              {en ? "+1 rep done" : "+1 बार पूरा"}
            </button>
          )
        )}

        <KynexAI compact lang={p.lang} line={p.paused ? (en ? 'Paused. Say "carry on" when you are ready.' : 'रुका हुआ है। तैयार हों तो "आगे बढ़ो" कहिए।') : null} />
      </div>
    </main>
  );
}
