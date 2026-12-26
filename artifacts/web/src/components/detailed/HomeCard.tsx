import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "wouter";
import { DETAILED_KEY, DETAILED_PATH, detailedLater, type Detailed } from "../../lib/detailed/api.ts";
import { begun, doneCount, partNow } from "../../lib/detailed/flow.ts";
import { partOf, T } from "../../lib/detailed/words.ts";
import { LATER_KEY } from "../../lib/signup12/api.ts";
import { T as T12, type Lang } from "../../lib/signup12/words.ts";
import { NIco } from "../next/NIco.tsx";

/**
 * The detailed assessment on Home until it is done (approved 26 Dec 2026). "Start now" or "Continue" opens it. "Later"
 * makes it a slim line, and from the next day Home asks one question a day from the same list. It never blocks
 * "Start session".
 */
export function DetailedCard({ state, lang }: { state: Detailed; lang: Lang }) {
  const en = lang === "en";
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const started = begun(state);
  const later = async () => {
    setBusy(true);
    setError(false);
    try {
      qc.setQueryData(DETAILED_KEY, await detailedLater());
      void qc.invalidateQueries({ queryKey: LATER_KEY });
    } catch {
      setError(true);
      setBusy(false);
    }
  };
  const next = partOf(partNow(state)?.n ?? 1, lang);
  return (
    <section className="nx-g nx-dhome" aria-label={T.title[lang]}>
      <p className="tp">{T.title[lang]}</p>
      <h3>{started ? (en ? `Next: ${next.charAt(0).toLowerCase()}${next.slice(1)}` : `अब: ${next}`) : en ? "4 short parts for your physio" : "आपके फ़िज़ियो के लिए 4 छोटे हिस्से"}</h3>
      <div className="seg" role="progressbar" aria-valuemin={0} aria-valuemax={4} aria-valuenow={doneCount(state)} aria-label={T.title[lang]}>
        {state.parts.map((p) => (
          <i key={p.n} className={p.done ? "on" : ""} />
        ))}
      </div>
      {error && <p className="mb-2 text-sm text-bad">{T12.cantReach[lang]}</p>}
      <div className="row">
        <Link href={DETAILED_PATH} className="nx-pb">
          {started ? (en ? "Continue" : "जारी रखें") : en ? "Start now" : "अभी शुरू करें"}
        </Link>
        <button type="button" className="q" disabled={busy} onClick={() => void later()}>
          {en ? "Later" : "बाद में"}
        </button>
      </div>
    </section>
  );
}

/** After "Later": how far it is, in one line that opens it. */
export function DetailedSlim({ state, lang }: { state: Detailed; lang: Lang }) {
  const n = doneCount(state);
  return (
    <Link href={DETAILED_PATH} className="nx-dslim">
      <span>{lang === "en" ? `${n} of 4 parts done · Continue` : `4 में से ${n} हिस्से पूरे · जारी रखें`}</span>
      <NIco name="chev" />
    </Link>
  );
}
