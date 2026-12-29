import type { Me } from "@kynex/api-client-react";
import { useQuery } from "@tanstack/react-query";
import { Redirect, useLocation } from "wouter";
import { CentreVisit } from "../../components/centres/CentreVisit.tsx";
import { LocationStep } from "../../components/centres/LocationStep.tsx";
import { useAssistant } from "../../components/next/Assistant.tsx";
import { RoundBack } from "../../components/next/Flow.tsx";
import { fetchJourney, JOURNEY_KEY } from "../../lib/centres/api.ts";
import { V } from "../../lib/centres/visit-words.ts";
import { useLang } from "../../lib/lang.ts";

/**
 * "Book my visit" (approved 26 Dec 2026), at /visit: the calendar of the patient's centre, or their booked visit. Only
 * for people on the centre journey. Anyone else goes to the clinic's own calls and visits. Someone whose centre is not
 * known yet (an account from before the location step, or added by the clinic) finds their centre first.
 */
export function CentreVisitPage(_: { me: Me }) {
  const [lang] = useLang();
  const [, navigate] = useLocation();
  const ai = useAssistant();
  const q = useQuery({ queryKey: JOURNEY_KEY, queryFn: fetchJourney });
  const back = () => (window.history.length > 1 ? window.history.back() : navigate("/"));
  if (q.isError)
    return (
      <main className="nx-page mx-auto max-w-[560px] px-4 py-5">
        <RoundBack label={V.back[lang]} onClick={back} />
        <p role="alert" className="nx-vnote mt-4">
          {V.offline[lang]}
        </p>
      </main>
    );
  if (!q.data) return null;
  const { way, centre, visit } = q.data;
  const at = visit?.centre ?? centre;
  if (at) return <CentreVisit centre={at} lang={lang} onBack={back} onDone={() => navigate("/")} />;
  if (way !== "centre") return <Redirect to="/visits" replace />;
  const talking = ai.state === "listening" || ai.state === "waiting" || ai.state === "speaking" || ai.state === "connecting";
  return (
    <LocationStep
      lang={lang}
      way={talking ? "talk" : "tap"}
      head={(onBack) => (
        <div className="flex min-h-[46px] items-center">
          <RoundBack label={V.back[lang]} onClick={onBack ?? back} />
        </div>
      )}
      foot={(main) => main}
      onDone={async (chosen) => {
        if (!chosen) navigate("/");
      }}
    />
  );
}
