import { useEffect, useState } from "react";
import { NIco } from "./NIco.tsx";

/** How long each of the four is lit before the next one. */
const STEP_MS = 2400;

const THINGS = [
  { icon: "bulb", en: "Good light", hi: "अच्छी रोशनी", lineEn: "Turn on a light. No bright window behind you.", lineHi: "लाइट जला लीजिए। पीछे तेज़ रोशनी वाली खिड़की न हो।" },
  { icon: "lens", en: "Wipe the lens", hi: "लेंस पोंछें", lineEn: "A quick wipe, so the camera sees you clearly.", lineHi: "एक बार पोंछ लीजिए, ताकि कैमरा आपको साफ़ देख सके।" },
  { icon: "place", en: "Phone on the floor", hi: "फ़ोन ज़मीन पर", lineEn: "Stand it on the floor, leaning back a little.", lineHi: "फ़ोन को ज़मीन पर, थोड़ा पीछे झुकाकर खड़ा कीजिए।" },
  { icon: "user", en: "Face the phone", hi: "फ़ोन की तरफ़ मुँह", lineEn: "Step back until your whole body is in the picture.", lineHi: "इतना पीछे जाइए कि आपका पूरा शरीर तस्वीर में आ जाए।" },
] as const;

/**
 * "Four small things" before the camera: they light up one after another, each with one line saying what to do
 * (project head, 12 Dec 2026). The turns go round while the screen is open; a tap shows that one.
 */
export function FourThings({ lang }: { lang: "en" | "hi" }) {
  const [at, setAt] = useState(0);
  const en = lang === "en";
  // Restarted by a tap too, so the one tapped stays up for its full turn.
  useEffect(() => {
    const id = setTimeout(() => setAt((n) => (n + 1) % THINGS.length), STEP_MS);
    return () => clearTimeout(id);
  }, [at]);
  return (
    <>
      <div className="nx-picons">
        {THINGS.map((p, n) => (
          <button key={p.icon} type="button" aria-current={n === at ? "step" : undefined} onClick={() => setAt(n)} className={`nx-g nx-pi ${n === at ? "now" : ""}`}>
            <span>
              <NIco name={p.icon} />
            </span>
            {en ? p.en : p.hi}
          </button>
        ))}
      </div>
      <p key={at} className="nx-tipline">
        {en ? THINGS[at]!.lineEn : THINGS[at]!.lineHi}
      </p>
    </>
  );
}
