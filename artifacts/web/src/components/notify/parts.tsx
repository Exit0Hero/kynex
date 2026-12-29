import { useState } from "react";
import { useLang } from "../../lib/lang.ts";
import { clockText } from "../../lib/notify.ts";
import { Sheet } from "../../pages/PatientHome.tsx";
import { NIco } from "../next/NIco.tsx";

/** 5 am to 9 pm, every hour. */
const HOURS = Array.from({ length: 17 }, (_, i) => (i + 5) * 60);
const THREE = [7 * 60, 8 * 60, 18 * 60];

/** Pills for a time: three usual ones and "Another time", which opens every hour. */
export function TimePills({ value, onPick, all = false }: { value: number | null; onPick: (minute: number) => void; all?: boolean }) {
  const [lang] = useLang();
  const [more, setMore] = useState(all || (value !== null && !THREE.includes(value)));
  const pill = (m: number) => (
    <button key={m} type="button" aria-pressed={value === m} onClick={() => onPick(m)}>
      {clockText(m, lang)}
    </button>
  );
  return (
    <div className={`nt-times ${more ? "all" : ""}`}>
      {(more ? HOURS : THREE).map(pill)}
      {!more && (
        <button type="button" aria-pressed={false} onClick={() => setMore(true)}>
          {lang === "en" ? "Another time" : "कोई और टाइम"}
        </button>
      )}
    </div>
  );
}

/** iPhone and iPad: Kynex has to be on the Home Screen before it may notify (Apple's rule, until Kynex is a store app). */
export function HomeScreenSteps({ onClose }: { onClose: () => void }) {
  const [lang] = useLang();
  const en = lang === "en";
  return (
    <Sheet onClose={onClose} label={en ? "Put Kynex on your Home Screen" : "Kynex को Home Screen पर लगाइए"}>
      <div className="text-center">
        <h3 className="text-balance">{en ? "First, put Kynex on your Home Screen" : "पहले Kynex को अपनी Home Screen पर लगाइए"}</h3>
        <p className="nx-sub mt-2">{en ? "iPhone allows reminders only from there." : "iPhone पर रिमाइंडर वहीं से चलते हैं।"}</p>
        <ol className="nt-steps">
          <li>
            <i>1</i>
            <span>{en ? <>Tap <b>Share</b></> : <><b>Share</b> दबाइए</>}</span>
            <NIco name="share" />
          </li>
          <li>
            <i>2</i>
            <span>{en ? <>Choose <b>Add to Home Screen</b></> : <><b>Add to Home Screen</b> चुनिए</>}</span>
            <NIco name="addbox" />
          </li>
          <li>
            <i>3</i>
            <span>{en ? "Open Kynex from its new icon" : "नए आइकन से Kynex खोलिए"}</span>
            <img src="/icon-192.png" alt="" />
          </li>
        </ol>
        <button type="button" className="nx-pb" onClick={onClose}>
          {en ? "OK" : "ठीक है"}
        </button>
        <button type="button" className="nx-txtb" onClick={onClose}>
          {en ? "Not now" : "अभी नहीं"}
        </button>
      </div>
    </Sheet>
  );
}
