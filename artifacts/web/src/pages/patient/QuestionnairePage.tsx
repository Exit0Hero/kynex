import {
  getGetQuestionnaireQueryKey,
  useAnswerQuestion,
  useFinishQuestionnaire,
  useGetQuestionnaire,
  type Me,
  type Question,
} from "@kynex/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Link, useLocation } from "wouter";
import { QuestionInput } from "../../components/questionnaire/QuestionInput.tsx";
import { ok, failed } from "../../lib/api.ts";
import { useLang } from "../../lib/lang.ts";
import { Loading } from "../../components/ui.tsx";

/** The questionnaire, one screen at a time. Progress is the chapter bar and "Question n of m". */
export function QuestionnairePage({ me }: { me: Me }) {
  const queryClient = useQueryClient();
  const [, navigate] = useLocation();
  const [lang] = useLang();
  const en = lang === "en";
  const q = useGetQuestionnaire({ query: { queryKey: getGetQuestionnaireQueryKey() } });
  const answer = useAnswerQuestion();
  const finish = useFinishQuestionnaire();
  const [screenIndex, setScreenIndex] = useState(0);
  const [message, setMessage] = useState<string>();
  const [saving, setSaving] = useState<string>();

  const state = ok(q);
  const screens = useMemo(() => groupByScreen(state?.questions ?? []), [state]);

  if (!state) return failed(q) ? <p className="p-6 text-bad">{failed(q)}</p> : <Loading />;

  async function save(questionId: string, value: unknown) {
    setMessage(undefined);
    setSaving(questionId);
    try {
      const res = await answer.mutateAsync({ questionId, data: { value } });
      if (res.status === 200) {
        queryClient.setQueryData(getGetQuestionnaireQueryKey(), res);
      } else {
        setMessage(res.data.error);
      }
    } catch {
      setMessage(en ? "Can't reach Kynex right now. Your answer wasn't saved." : "Kynex से अभी संपर्क नहीं हो पा रहा। आपका जवाब सहेजा नहीं गया।");
    } finally {
      setSaving(undefined);
    }
  }

  async function finishNow() {
    setMessage(undefined);
    const res = await finish.mutateAsync().catch(() => undefined);
    if (res?.status === 200) {
      queryClient.setQueryData(getGetQuestionnaireQueryKey(), res);
      navigate("/");
      return;
    }
    setMessage(res && "error" in res.data ? res.data.error : en ? "The questionnaire didn't finish. Please try again." : "प्रश्नावली पूरी नहीं हुई। कृपया फिर कोशिश करें।");
  }

  if (state.stop) return <StopScreen kind={state.stop.kind} />;

  if (state.done) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 px-5 py-10 text-center">
        <h1 className="text-2xl font-semibold tracking-tight">{en ? "Thank you" : "धन्यवाद"}</h1>
        <p className="text-sm text-ink-soft">
          {en ? "Your answers are with your physio. They'll build your plan from them." : "आपके जवाब आपके फ़िज़ियो के पास हैं। वे इन्हीं से आपकी योजना बनाएँगे।"}
        </p>
        <Link href="/" className="rounded-xl bg-brand-700 px-4 py-3 font-medium text-white">
          {en ? "Back to home" : "होम पर वापस"}
        </Link>
      </main>
    );
  }

  const screen = screens[Math.min(screenIndex, screens.length - 1)];
  const last = screenIndex >= screens.length - 1;
  const chapter = screen?.[0]?.chapter ?? "";

  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col gap-5 px-5 py-6">
      <header className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <Link href="/" className="text-sm text-brand-700 underline">
            {en ? "Back to home" : "होम पर वापस"}
          </Link>
          <Link href="/" className="text-sm text-ink-soft underline">
            {en ? "Save and finish later" : "सहेजें और बाद में पूरा करें"}
          </Link>
        </div>
        <ChapterBar state={state} />
        <p className="text-sm text-ink-soft">
          {state.progress.answered >= state.progress.total
            ? en
              ? "All questions answered."
              : "सभी प्रश्नों के जवाब दे दिए गए हैं।"
            : en
              ? `Question ${state.progress.answered + 1} of ${state.progress.total} · about ${state.progress.minutesLeft} min left`
              : `प्रश्न ${state.progress.answered + 1} / ${state.progress.total} · लगभग ${state.progress.minutesLeft} मिनट बाकी`}
        </p>
        <p className="text-xs font-semibold uppercase tracking-wider text-accent-600">{chapter}</p>
      </header>

      {message && (
        <p role="alert" className="rounded-xl bg-bad-soft px-3 py-2 text-sm text-bad">
          {message}
        </p>
      )}

      <section className="flex flex-col gap-6 rounded-3xl bg-white p-6 shadow-soft">
        {(screen ?? []).map((question) => (
          <QuestionBlock
            key={question.questionId}
            question={question}
            value={state.answers[question.questionId]}
            busy={saving === question.questionId}
            lang={lang}
            firstName={me.displayName.split(" ")[0] ?? ""}
            onSave={(value) => save(question.questionId, value)}
          />
        ))}
        {(screen ?? []).length === 0 && <p className="text-sm text-ink-soft">{en ? "Nothing to answer on this screen." : "इस स्क्रीन पर कुछ नहीं।"}</p>}
      </section>

      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => setScreenIndex((i) => Math.max(0, i - 1))}
          disabled={screenIndex === 0}
          className="rounded-xl border border-line px-4 py-3 font-medium text-ink-soft disabled:opacity-40"
        >
          {en ? "Back" : "पीछे"}
        </button>
        {!last ? (
          <button type="button" onClick={() => setScreenIndex((i) => i + 1)} className="flex-1 rounded-xl bg-brand-700 px-4 py-3 font-medium text-white">
            {en ? "Next" : "आगे"}
          </button>
        ) : (
          <button
            type="button"
            onClick={finishNow}
            disabled={finish.isPending}
            className="flex-1 rounded-xl bg-brand-700 px-4 py-3 font-medium text-white disabled:opacity-60"
          >
            {finish.isPending ? (en ? "Finishing…" : "पूरा हो रहा है…") : en ? "Finish" : "पूरा करें"}
          </button>
        )}
      </div>
    </main>
  );
}

/** Seven segments, one per chapter, each filling as that chapter's questions are answered. */
function ChapterBar({ state }: { state: { questions: Question[]; answers: Record<string, unknown> } }) {
  const chapters = useMemo(() => {
    const map = new Map<number, { total: number; answered: number }>();
    for (const q of state.questions) {
      const c = map.get(q.chapterNo) ?? { total: 0, answered: 0 };
      c.total += 1;
      if (state.answers[q.questionId] !== undefined) c.answered += 1;
      map.set(q.chapterNo, c);
    }
    return [...map.entries()].sort(([a], [b]) => a - b);
  }, [state]);
  return (
    <div role="progressbar" aria-label="Progress through the chapters" aria-valuemin={0} aria-valuemax={100}
      aria-valuenow={Math.round((state.questions.filter((q) => state.answers[q.questionId] !== undefined).length / Math.max(1, state.questions.length)) * 100)}
      className="flex gap-1.5">
      {chapters.map(([no, c]) => (
        <div key={no} className="h-2 flex-1 overflow-hidden rounded-full bg-line">
          <div className="h-full rounded-full bg-brand-700 transition-[width] duration-500" style={{ width: `${Math.round((c.answered / c.total) * 100)}%` }} />
        </div>
      ))}
    </div>
  );
}

function QuestionBlock({
  question,
  value,
  busy,
  lang,
  firstName,
  onSave,
}: {
  question: Question;
  value: unknown;
  busy: boolean;
  lang: "en" | "hi";
  firstName: string;
  onSave: (value: unknown) => void;
}) {
  return (
    <div className="flex flex-col gap-3" aria-busy={busy}>
      <h2 className="text-lg font-semibold leading-snug">
        {question.prompt.replace("{first_name}", firstName)}
        {question.required ? "" : <span className="ml-2 text-xs font-normal text-ink-faint">{lang === "en" ? "Optional" : "वैकल्पिक"}</span>}
      </h2>
      <QuestionInput question={question} value={value} onSave={onSave} lang={lang} />
    </div>
  );
}

function StopScreen({ kind }: { kind: string }) {
  const explain =
    kind === "call_112"
      ? "Please call 112 now. Kynex can't carry on with this answer."
      : "Your answers need your physio to look at them before you go on. Your clinic has been told and will call you.";
  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center gap-5 px-5 py-6">
      <section role="alert" className="flex flex-col gap-4 rounded-3xl border-2 border-bad bg-bad-soft p-6">
        <h2 className="text-xl font-semibold text-bad">{kind === "call_112" ? "Call 112 now" : "Please call your clinic"}</h2>
        <p className="text-sm">{explain}</p>
        {kind === "call_112" && (
          <a href="tel:112" className="rounded-xl bg-bad px-4 py-3 text-center font-medium text-white">
            Call 112
          </a>
        )}
        <Link href="/" className="rounded-xl border border-line bg-white px-4 py-3 text-center font-medium text-ink-soft">
          Back to home
        </Link>
      </section>
    </div>
  );
}

function groupByScreen(questions: Question[]): Question[][] {
  const map = new Map<number, Question[]>();
  for (const q of questions) map.set(q.screen, [...(map.get(q.screen) ?? []), q]);
  return [...map.entries()].sort(([a], [b]) => a - b).map(([, list]) => list);
}
