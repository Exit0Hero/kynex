import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useLocation } from "wouter";
import { SUGGESTIONS_KEY, suggestionNotNow, useSuggestions, type Suggestion } from "../../lib/shop/api.ts";
import { T, type Lang } from "../../lib/shop/words.ts";
import { NIco } from "../next/NIco.tsx";
import { QuietCard, Thumb } from "./parts.tsx";

/**
 * "Suggested by your physio" (approved 26 Dec 2026): last in the patient's report and nowhere else. Always optional. "Not
 * now" leaves one quiet line, is not asked again, and the physio is not told.
 */
export function SuggestedCards({ sessionId, lang }: { sessionId: string; lang: Lang }) {
  const mine = useSuggestions().data?.filter((s) => s.sessionId === sessionId);
  if (!mine?.length) return null;
  return (
    <div className="sh-side">
      {mine.map((s) => (
        <One key={s.id} s={s} sessionId={sessionId} lang={lang} />
      ))}
    </div>
  );
}

function One({ s, sessionId, lang }: { s: Suggestion; sessionId: string; lang: Lang }) {
  const qc = useQueryClient();
  const [, navigate] = useLocation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  if (s.state === "not_now") return <QuietCard icon="check" title={T.fine[lang]} note={T.findLater[lang]} />;
  const notNow = async () => {
    setBusy(true);
    setError(false);
    try {
      await suggestionNotNow(s.id);
      qc.setQueryData<Suggestion[]>(SUGGESTIONS_KEY, (list) => list?.map((x) => (x.id === s.id ? { ...x, state: "not_now" } : x)));
    } catch {
      setError(true);
      setBusy(false);
    }
  };
  return (
    <section className="card nx-card" aria-label={T.suggested[lang]}>
      <p className="sh-sug" lang={lang}>
        <NIco name="user" size={16} />
        {T.suggested[lang]}
      </p>
      <div className="mt-3 flex items-center gap-3.5">
        <Thumb slug={s.product.slug} large />
        <div className="min-w-0">
          <b className="text-[17px] font-semibold leading-snug">{s.product.name[lang]}</b>
          {s.note && <p className="nx-sub mt-1">“{s.note}”</p>}
        </div>
      </div>
      <p className="mt-3.5 text-[14px] text-ink-soft">{s.state === "ordered" ? T.ordered[lang] : T.yourChoice[lang]}</p>
      {error && <p role="alert" className="mt-2 text-sm text-bad">{lang === "en" ? "Something went wrong. Please try again." : "कुछ गड़बड़ हुई। फिर कोशिश करें।"}</p>}
      {s.state !== "ordered" && (
        <div className="nx-two">
          <button type="button" className="nx-pb !min-h-[52px] !text-[16px]" onClick={() => navigate(`/care/shop/p/${s.product.slug}?from=${sessionId}`)}>
            {T.seeIt[lang]}
          </button>
          <button type="button" className="nx-sb" disabled={busy} onClick={() => void notNow()}>
            {T.notNow[lang]}
          </button>
        </div>
      )}
    </section>
  );
}
