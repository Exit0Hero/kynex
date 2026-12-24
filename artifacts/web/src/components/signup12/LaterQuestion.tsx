import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { questionText, optionText } from "../../lib/questions-hi.ts";
import { laterQuestion } from "../../lib/assistant/later.ts";
import { answerLater, fetchLater, LATER_KEY, laterNotNow, type LaterCard } from "../../lib/signup12/api.ts";
import { useAssistant } from "../next/Assistant.tsx";
import { NIco } from "../next/NIco.tsx";
import { VoiceMark } from "../VoiceMark.tsx";

/**
 * "A question from Kynex", on Home (approved 23 Dec 2026, version 4 drawings, pages 23 to 26). The sign-up asks only
 * the 12; the other questions are asked here, one small card at a time, at most one a day. One tap answers it, and
 * "Not now" puts it off to another day. If Kynex's microphone is on, Kynex asks the same question aloud and the
 * patient can say the answer. The server decides whether there is a card today (routes/signup12.ts): never before
 * the sign-up is finished, never while a safety stop is open, and never a question that already has an answer.
 */
function tourSeen(): boolean {
  try {
    return localStorage.getItem("kynex.tour.v2.done") === "1";
  } catch {
    return true;
  }
}

export function LaterQuestion({ lang }: { lang: "en" | "hi" }) {
  const en = lang === "en";
  const ai = useAssistant();
  // One thing at a time: nothing is asked while the first tour of Home is still showing (its own key, SecuritySteps.tsx).
  const [toured, setToured] = useState(tourSeen);
  useEffect(() => {
    if (toured) return;
    const t = setInterval(() => tourSeen() && setToured(true), 1500);
    return () => clearInterval(t);
  }, [toured]);
  const q = useQuery({ queryKey: LATER_KEY, queryFn: fetchLater, staleTime: 5 * 60_000, retry: 0, enabled: toured });
  /** The card stays as it was asked while it says thank you, even after the server has nothing more for today. */
  const [card, setCard] = useState<LaterCard | null>(null);
  const [stage, setStage] = useState<"ask" | "done" | "later">("ask");
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (q.data?.card && !card) setCard(q.data.card);
  }, [q.data]); // eslint-disable-line react-hooks/exhaustive-deps

  const voiceOn = ai.state === "listening" || ai.state === "waiting" || ai.state === "speaking";
  // The join with Kynex's voice (lib/assistant/later.ts): while the card asks, the voice knows the question, the words
  // on each choice and on "Not now". It asks once when the line is open on Home and presses what the patient says.
  const showing = !!card && toured && stage === "ask";
  useEffect(() => {
    if (!showing || !card) return;
    const about = { questionId: card.id, prompt: card.prompt };
    laterQuestion.current = { question: questionText(about, lang), choices: card.options.map((o) => optionText(about, o, lang)), not_now: en ? "Not now" : "अभी नहीं" };
    return () => {
      laterQuestion.current = null;
    };
  }, [showing, card, lang]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!card || !toured) return null;
  const about = { questionId: card.id, prompt: card.prompt };
  const many = card.answerType === "Multiple choice";
  async function run(work: () => Promise<unknown>, then: "done" | "later") {
    setBusy(true);
    setError(false);
    try {
      await work();
      setStage(then);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  const save = (value: unknown) => void run(() => answerLater(card.id, card.answerType === "Goal picker" ? { choice: value } : value), "done");

  if (stage !== "ask") {
    return (
      <section className="nx-g nx-s12-ask said" aria-live="polite">
        <span className={`okc ${stage === "later" ? "later" : ""}`}>
          <NIco name={stage === "done" ? "check" : "clock"} />
        </span>
        <div>
          <b>{stage === "done" ? (en ? "Thank you. That is saved." : "शुक्रिया। यह सेव हो गया।") : en ? "No problem." : "कोई बात नहीं।"}</b>
          <small>{stage === "done" ? (en ? "The next question comes another day." : "अगला सवाल किसी और दिन आएगा।") : en ? "I will ask again another day." : "मैं किसी और दिन फिर पूछूँगा।"}</small>
        </div>
      </section>
    );
  }

  return (
    <section className={`nx-g nx-s12-ask ${voiceOn ? "voice" : ""}`} aria-label={en ? "A question from Kynex" : "Kynex का एक सवाल"}>
      <p className="lab">
        <VoiceMark mood={voiceOn ? "listening" : "idle"} className="size-[22px] shrink-0" />
        {voiceOn ? (en ? "Kynex is asking" : "Kynex पूछ रहा है") : en ? "A question from Kynex" : "Kynex का एक सवाल"}
      </p>
      <h3>{questionText(about, lang)}</h3>
      <div className="nx-chips">
        {card.options.map((o) => (
          <button
            key={o}
            type="button"
            disabled={busy}
            aria-pressed={many ? picked.includes(o) : undefined}
            onClick={() => {
              if (!many) return save(o);
              // "None" stands alone: it is never ticked together with another choice.
              const none = /^(none|none of these|no)$/i.test(o);
              setPicked(picked.includes(o) ? picked.filter((p) => p !== o) : none ? [o] : [...picked.filter((p) => !/^(none|none of these|no)$/i.test(p)), o]);
            }}
          >
            {optionText(about, o, lang)}
          </button>
        ))}
      </div>
      {error && <p className="mt-2 text-sm text-bad">{en ? "That wasn't saved. Please try again." : "यह सेव नहीं हुआ। फिर कोशिश कीजिए।"}</p>}
      <div className="foot">
        <span>
          {voiceOn && (
            <>
              <NIco name="wave" />
              {en ? "Kynex is listening. Say it, or tap." : "Kynex सुन रहा है। बोलिए, या टैप कीजिए।"}
            </>
          )}
        </span>
        {many && picked.length > 0 && (
          <button type="button" className="save" disabled={busy} onClick={() => save(picked)}>
            {en ? "Save" : "सेव करें"}
          </button>
        )}
        <button type="button" disabled={busy} onClick={() => void run(laterNotNow, "later")}>
          {en ? "Not now" : "अभी नहीं"}
        </button>
      </div>
    </section>
  );
}
