import { useEffect, useRef, useState } from "react";
import { markTalking } from "../lib/media.ts";
import { isSpeaking } from "../lib/voice.ts";
import { videoSrc } from "../lib/exercise-videos.ts";

type Lang = "en" | "hi";

/**
 * An exercise's instruction video, with its Fola voice-over, in the app's language (English or Hindi).
 * `autoPlay`: start on its own, after any spoken line; if the phone only allows a silent start, offer the voice
 * as a button. `quiet`: the patient has started counting, so the picture carries on without the voice.
 */
export function ExerciseVideo({ exerciseId, lang, autoPlay = false, quiet = false }: { exerciseId: string; lang: Lang; autoPlay?: boolean; quiet?: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [silent, setSilent] = useState(false);
  const en = lang === "en";

  useEffect(() => {
    const v = ref.current;
    if (!v || !autoPlay) return;
    let tries = 0;
    const id = setInterval(() => {
      if (isSpeaking() && tries++ < 15) return;
      clearInterval(id);
      v.play().catch(() => {
        v.muted = true;
        v.loop = true;
        setSilent(true);
        v.play().catch(() => {
          /* the play button on the video still works */
        });
      });
    }, 200);
    return () => clearInterval(id);
  }, [autoPlay, exerciseId]);

  useEffect(() => {
    const v = ref.current;
    if (!v || !quiet) return;
    v.muted = true;
    v.loop = true;
    setSilent(true);
    v.play().catch(() => {});
  }, [quiet]);

  useEffect(() => {
    const v = ref.current;
    return () => {
      if (v) markTalking(v, false);
    };
  }, [exerciseId]);

  const mark = () => {
    const v = ref.current;
    if (v) markTalking(v, !v.paused && !v.muted && !v.ended);
  };

  return (
    <div>
      <div className="relative overflow-hidden rounded-3xl bg-black">
        <video
          ref={ref}
          key={`${exerciseId}-${lang}`}
          src={videoSrc(exerciseId, lang)}
          poster={`/art/ex/${exerciseId}.jpg`}
          className="aspect-video w-full object-cover"
          controls
          playsInline
          preload="metadata"
          aria-label={en ? "How to do it" : "कैसे करें"}
          onPlay={mark}
          onPause={mark}
          onEnded={mark}
          onVolumeChange={mark}
        />
        {silent && (
          <button
            type="button"
            className="absolute right-2.5 top-2.5 min-h-10 rounded-full bg-black/60 px-3.5 text-sm font-semibold text-white"
            onClick={() => {
              const v = ref.current;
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
      </div>
      {!en && <p className="mt-1.5 text-center text-xs opacity-70">वीडियो की आवाज़ अभी अंग्रेज़ी में है।</p>}
    </div>
  );
}
