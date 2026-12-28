import type { PlanItem } from "@kynex/api-client-react";
import { getExercise, type ExerciseDefinition } from "@kynex/motion";
import { useMemo, useState } from "react";
import { Link, useLocation } from "wouter";
import { ExerciseRun, type RunOutput } from "../components/ExerciseRun.tsx";
import { repTally } from "../lib/halves.ts";
import { useLang } from "../lib/lang.ts";
import { DoneRing, Flow } from "./patient/SessionPlayer.tsx";

/**
 * "Try it with the camera": practice only, nothing saved. The camera opens straight away on the same exercise screen as a
 * session (the same counter, the first rep that learns the range, the get-into-place step and the phone level), marked
 * "Practice · not saved" and with the lines on the body and their key (the project head, 28 Dec 2026). Staff open it from the
 * library; a patient from an exercise in Care > Learn.
 */
export function TryItPage({ slug, patient = false }: { slug: string; patient?: boolean }) {
  const def = getExercise(slug);
  if (!def) {
    return (
      <main className="grid min-h-dvh place-items-center p-6 text-center">
        <div>
          <p className="font-medium">No exercise with that name.</p>
          <Link href="/library" className="mt-3 inline-block font-semibold text-accent-600 underline underline-offset-2">
            Back to the library
          </Link>
        </div>
      </main>
    );
  }
  return <Practice def={def} home={patient ? `/learn/${def.id}` : `/library/${def.id}`} />;
}

function Practice({ def, home }: { def: ExerciseDefinition; home: string }) {
  const [lang] = useLang();
  const [, navigate] = useLocation();
  const [voiceOn, setVoiceOn] = useState(true);
  const [run, setRun] = useState(0);
  const [out, setOut] = useState<RunOutput | null>(null);
  // The usual dose: one set, both sides for a one-side exercise (only what the camera screen reads).
  const item = useMemo(
    () => ({ id: `practice-${def.id}`, sets: 1, reps: def.kind === "reps" ? (def.dose.reps ?? 10) : null, holdSeconds: def.dose.holdSeconds ?? null, restSeconds: def.dose.restSeconds, side: "both" }) as unknown as PlanItem,
    [def],
  );
  if (out) return <PracticeEnd def={def} out={out} lang={lang} onAgain={() => (setOut(null), setRun((n) => n + 1))} onBack={() => navigate(home)} />;
  return <ExerciseRun key={run} def={def} item={item} mode="camera" practice facing="user" lang={lang} voiceOn={voiceOn} setVoiceOn={setVoiceOn} onFinish={setOut} />;
}

/** After a practice: what was done, and that nothing is saved. */
function PracticeEnd({ def, out, lang, onAgain, onBack }: { def: ExerciseDefinition; out: RunOutput; lang: "en" | "hi"; onAgain: () => void; onBack: () => void }) {
  const en = lang === "en";
  const r = out.result;
  const reps = def.kind === "reps";
  const t = reps ? repTally(r.reps, def.laterality === "alternating") : { done: r.holdsDone, flawed: r.holds.filter((h) => h.completed && h.faults.length > 0).length, short: 0 };
  return (
    <Flow lang={lang} slim>
      <div className="flex flex-1 flex-col items-center pt-6 text-center">
        <DoneRing done={t.done > 0} />
        <h1 className="nx-h2 mt-4">{en ? "Nice practice" : "बढ़िया प्रैक्टिस"}</h1>
        <p className="nx-sub mt-1.5">{en ? `${def.name.en} · practice, not saved` : `${def.name.hi} · प्रैक्टिस, सेव नहीं हुई`}</p>
        {t.done > 0 && (
          <div className="nx-g nx-sum w-full">
            <p className="nx-sumnum">
              <b>{t.done}</b>
              <small>{reps ? (en ? (t.done === 1 ? "rep done" : "reps done") : "बार किया") : en ? (t.done === 1 ? "hold done" : "holds done") : "होल्ड पूरे"}</small>
            </p>
            {t.flawed > 0 && <span className="nx-needchip">{en ? (t.flawed === 1 ? "1 needs a correction" : `${t.flawed} need a correction`) : `${t.flawed} में सुधार चाहिए`}</span>}
          </div>
        )}
        <p className="mt-3.5 text-[15px] text-ink-soft">{en ? "Nothing is saved. Your physio will not see this." : "कुछ भी सेव नहीं हुआ। आपके फ़िज़ियो यह नहीं देखेंगे।"}</p>
        <div className="mt-auto flex w-full flex-col items-center gap-3 pt-8">
          <button type="button" onClick={onAgain} className="btn-primary w-full">
            {en ? "Try again" : "फिर से कीजिए"}
          </button>
          <button type="button" onClick={onBack} className="text-[15px] text-ink underline underline-offset-2">
            {en ? "Back to the exercise" : "एक्सरसाइज़ पर वापस"}
          </button>
        </div>
      </div>
    </Flow>
  );
}
