import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { saveDetailed, DETAILED_KEY, type Detailed } from "../../lib/detailed/api.ts";
import { askD, optD, T as TD } from "../../lib/detailed/words.ts";
import { questionText, optionText } from "../../lib/questions-hi.ts";
import { laterQuestion } from "../../lib/assistant/later.ts";
import { answerLater, fetchLater, LATER_KEY, laterNotNow, type LaterCard } from "../../lib/signup12/api.ts";
import { SCANS_KEY } from "../../lib/scans.ts";
import { useToured } from "../../lib/use-toured.ts";
import { DetailedSlim } from "../detailed/HomeCard.tsx";
import { useAssistant } from "../next/Assistant.tsx";
import { NIco } from "../next/NIco.tsx";
import { PainSlider } from "../next/PainSlider.tsx";
import { VoiceMark } from "../VoiceMark.tsx";

/**
 * "A question from Kynex", on Home (approved 23 Dec 2026, version 4 drawings, pages 23 to 26). The sign-up asks only
 * the 12; the other questions are asked here, one small card at a time, at most one a day. One tap answers it, and
 * "Not now" puts it off to another day. If Kynex's microphone is on, Kynex asks the same question aloud and the
 * patient can say the answer. The server decides whether there is a card today (routes/signup12.ts): never before
 * the sign-up is finished, never while a safety stop is open, and never a question that already has an answer.
 *
 * `detailed` (26 Dec 2026): the detailed assessment is not done and the patient pressed "Later". The questions then
 * come from the assessment, and its slim line stands under the question, or alone on a day without one.
 */
export function LaterQuestion({ lang, detailed }: { lang: "en" | "hi"; detailed?: Detailed }) {
  const en = lang === "en";
  const ai = useAssistant();
  const qc = useQueryClient();
  const toured = useToured();
  const q = useQuery({ queryKey: LATER_KEY, queryFn: fetchLater, staleTime: 5 * 60_000, retry: 0, enabled: toured });
  /** The card stays as it was asked while it says thank you, even after the server has nothing more for today. */
  const [card, setCard] = useState<LaterCard | null>(null);
  const [stage, setStage] = useState<"ask" | "done" | "later">("ask");
  const [picked, setPicked] = useState<string[]>([]);
  const [score, setScore] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (q.data?.card && !card) setCard(q.data.card);
  }, [q.data]); // eslint-disable-line react-hooks/exhaustive-deps

  const voiceOn = ai.state === "listening" || ai.state === "waiting" || ai.state === "speaking";
  const ofAssessment = (c: LaterCard) => !!detailed || /^d\d/.test(c.id);
  const ask = (c: LaterCard) => (ofAssessment(c) ? askD(c.id, c.prompt, lang) : questionText({ questionId: c.id, prompt: c.prompt }, lang));
  const isNumber = (c: LaterCard) => c.answerType === "Number 0-10";
  const choice = (c: LaterCard, o: string) => (ofAssessment(c) ? optD(c.id, o, lang) : optionText({ questionId: c.id, prompt: c.prompt }, o, lang));
  // The join with Kynex's voice (lib/assistant/later.ts): while the card asks, the voice knows the question, the words
  // on each choice and on "Not now". It asks once when the line is open on Home and presses what the patient says.
  const showing = !!card && toured && stage === "ask";
  useEffect(() => {
    if (!showing || !card) return;
    laterQuestion.current = { question: ask(card), choices: isNumber(card) ? [] : card.options.map((o) => choice(card, o)), ...(isNumber(card) ? { slider_save: en ? "Save" : "सेव करें" } : {}), not_now: en ? "Not now" : "अभी नहीं" };
    return () => {
      laterQuestion.current = null;
    };
  }, [showing, card, lang]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!toured) return null;
  const slim = detailed && !detailed.done && <DetailedSlim state={detailed} lang={lang} />;
  if (!card)
    return slim ? (
      <section className="nx-g nx-dhome" aria-label={TD.title[lang]}>
        <p className="tp">{TD.title[lang]}</p>
        {slim}
      </section>
    ) : null;
  const many = card.answerType === "Multiple choice";
  async function run(work: () => Promise<unknown>, then: "done" | "later") {
    setBusy(true);
    setError(false);
    try {
      await work();
      setStage(then);
      // Answered or put off: coming back to Home must not show it again, and a scan just named may be offered to add.
      void qc.invalidateQueries({ queryKey: LATER_KEY });
      if (then === "done") void qc.invalidateQueries({ queryKey: SCANS_KEY });
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  const save = (picks: unknown) => {
    const value = card.answerType === "Goal picker" ? { choice: picks } : picks;
    void run(async () => (ofAssessment(card) ? qc.setQueryData(DETAILED_KEY, await saveDetailed(card.id, value)) : answerLater(card.id, value)), "done");
  };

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
        {voiceOn ? (en ? "Kynex is asking" : "Kynex पूछ रहा है") : ofAssessment(card) ? (en ? "Today’s question" : "आज का सवाल") : en ? "A question from Kynex" : "Kynex का एक सवाल"}
      </p>
      <h3>{ask(card)}</h3>
      {isNumber(card) && <PainSlider value={score} onChange={setScore} lang={lang} label={ask(card)} disabled={busy} />}
      <div className="nx-chips">
        {(isNumber(card) ? [] : card.options).map((o) => (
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
            {choice(card, o)}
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
        {(isNumber(card) ? score !== null : many && picked.length > 0) && (
          <button type="button" className="save" disabled={busy} onClick={() => save(isNumber(card) ? score : picked)}>
            {en ? "Save" : "सेव करें"}
          </button>
        )}
        <button type="button" disabled={busy} onClick={() => void run(laterNotNow, "later")}>
          {en ? "Not now" : "अभी नहीं"}
        </button>
      </div>
      {slim}
    </section>
  );
}
