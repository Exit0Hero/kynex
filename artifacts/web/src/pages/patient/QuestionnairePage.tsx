import {
  getGetQuestionnaireQueryKey,
  useAnswerQuestion,
  useFinishQuestionnaire,
  useGetQuestionnaire,
  useStartAgain,
  type Me,
  type Question,
} from "@kynex/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Ico } from "../../components/icons.tsx";
import { Link, useLocation } from "wouter";
import { QuestionInput } from "../../components/questionnaire/QuestionInput.tsx";
import { VoiceMark } from "../../components/VoiceMark.tsx";
import { ok, failed } from "../../lib/api.ts";
import { useLang } from "../../lib/lang.ts";
import { ageFromBirth } from "../../lib/goals.ts";
import { Loading } from "../../components/ui.tsx";
import { SignOutButton } from "../../components/Shell.tsx";

/** Answers that stop the questionnaire (call 112, or an urgent call from the physio) are checked once before saving. */
const STOPPING = /^Yes: (stop|show call 112)/;

/** The questionnaire, one screen at a time. Progress is the chapter bar and "Question n of m". */
export function QuestionnairePage({ me }: { me: Me }) {
  const queryClient = useQueryClient();
  const [, navigate] = useLocation();
  const [lang] = useLang();
  const en = lang === "en";
  const q = useGetQuestionnaire({ query: { queryKey: getGetQuestionnaireQueryKey() } });
  const answer = useAnswerQuestion();
  const finish = useFinishQuestionnaire();
  const [started, setStarted] = useState(false);
  const [screenIndex, setScreenIndex] = useState(0);
  const [message, setMessage] = useState<string>();
  const [saving, setSaving] = useState<string>();
  const [confirming, setConfirming] = useState<{ question: Question; value: unknown }>();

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

  /** A "Yes" that would stop Kynex gets one check first, so a wrong tap can be put right. */
  function answerFor(question: Question, value: unknown) {
    if (value === "Yes" && STOPPING.test(question.safetyAction) && state?.answers[question.questionId] !== "Yes") {
      setConfirming({ question, value });
      return;
    }
    void save(question.questionId, value);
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

  if (state.stop) return <StopScreen kind={state.stop.kind} me={me} />;

  if (state.done) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-4 px-5 py-10 text-center">
        <span className="relative grid size-[150px] place-items-center rounded-full border-8 border-accent-500 text-accent-500">
          <Ico name="check" size={64} stroke={2.4} />
        </span>
        <h1 className="h-display mt-4">{en ? "All your answers are in." : "आपके सभी जवाब मिल गए।"}</h1>
        <p className="text-base text-ink-soft">
          {en ? "Your physio team reviews them and builds your plan." : "आपकी फ़िज़ियो टीम इन्हें देखकर आपकी योजना बनाएगी।"}
        </p>
        <Link href="/" className="btn-primary mt-6 w-full">
          {en ? "Back to Today" : "आज पर वापस"}
        </Link>
      </main>
    );
  }

  if (!started && state.progress.answered === 0) {
    const options = [
      { icon: "hand" as const, t: en ? "Tap through the questions" : "सवालों पर टैप करें", d: en ? "Fastest for most people" : "ज़्यादातर लोगों के लिए सबसे तेज़", on: true },
      { icon: "mic" as const, t: en ? "Talk to Kynex" : "काइनेक्स से बात करें", d: en ? "Kynex asks aloud and you answer by speaking. Trial: a short set of questions" : "काइनेक्स बोलकर पूछेगा, आप बोलकर जवाब देंगे। ट्रायल: कुछ ही सवाल", on: false, href: "/talk" },
      { icon: "phone" as const, t: en ? "Get a call from our team" : "हमारी टीम से कॉल", d: en ? "A QI Spine team member asks the questions on a call (coming soon)" : "QI Spine टीम का सदस्य कॉल पर सवाल पूछेगा (जल्द)", on: false },
    ];
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-4 px-5 pb-8 pt-6">
        <div className="flex items-center gap-2.5">
          <span className="size-[38px] rounded-full bg-[radial-gradient(circle_at_35%_30%,#FFD0A0,#FF7800_55%,#B84A00)] shadow-[0_0_0_5px_rgba(255,120,0,.16),0_0_24px_rgba(255,120,0,.45)]" />
          <span className="text-[16.5px] font-semibold">Kynex</span>
        </div>
        <h1 className="h-display mt-3 text-[28px]">{en ? "A few questions so your physio can plan for you" : "कुछ सवाल ताकि आपके फ़िज़ियो आपकी योजना बना सकें"}</h1>
        <p className="text-ink-soft">{en ? "About 9 minutes. You can stop and come back any time." : "लगभग 9 मिनट। आप कभी भी रुककर लौट सकते हैं।"}</p>
        <h2 className="mt-3 text-[16.5px] font-semibold">{en ? "How would you like to answer?" : "आप कैसे जवाब देना चाहेंगे?"}</h2>
        <div className="flex flex-col gap-2.5">
          {options.map((o) => {
            const inner = (
              <>
                <span className={`grid size-[50px] shrink-0 place-items-center rounded-2xl ${o.on ? "bg-accent-50 text-accent-600" : "bg-brand-50 text-brand-700"}`}>
                  <Ico name={o.icon} size={24} />
                </span>
                <span className="flex-1">
                  <span className="block text-[16.5px] font-semibold">{o.t}</span>
                  <span className="block text-sm text-ink-soft">{o.d}</span>
                </span>
              </>
            );
            // "Talk to Kynex" opens the voice trial; the other choices that aren't ready stay greyed out.
            return "href" in o && o.href ? (
              <Link key={o.t} href={o.href} className="card flex items-center gap-3.5 p-4">
                <VoiceMark className="size-[50px]" />
                <span className="flex-1">
                  <span className="block text-[16.5px] font-semibold">{o.t}</span>
                  <span className="block text-sm text-ink-soft">{o.d}</span>
                </span>
                <Ico name="chev" size={18} className="text-ink-faint" />
              </Link>
            ) : (
              <div key={o.t} className={`card flex items-center gap-3.5 p-4 ${o.on ? "!border-2 !border-accent-500 !bg-[#FFF6EC]" : "opacity-60"}`}>
                {inner}
              </div>
            );
          })}
        </div>
        <div className="flex-1" />
        <button type="button" onClick={() => setStarted(true)} className="btn-primary">
          {en ? "Start" : "शुरू करें"}
        </button>
      </main>
    );
  }

  /** Moves between screens: clears the last screen's message and starts the new one at the top. */
  const go = (to: number) => {
    setMessage(undefined);
    setScreenIndex(Math.max(0, to));
    window.scrollTo({ top: 0 });
  };
  const screen = screens[Math.min(screenIndex, screens.length - 1)];
  const last = screenIndex >= screens.length - 1;
  const chapter = screen?.[0]?.chapter ?? "";
  const chapterNos = [...new Set(state.questions.map((q) => q.chapterNo))].sort((a, b) => a - b);
  const chapterCount = chapterNos.length;
  const chapterPos = Math.max(1, chapterNos.indexOf(screen?.[0]?.chapterNo ?? chapterNos[0] ?? 1) + 1);

  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col gap-5 px-5 pb-8 pt-4">
      <header className="flex flex-col gap-3">
        <div className="flex min-h-13 items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => (screenIndex === 0 ? navigate("/") : go(screenIndex - 1))}
            aria-label={en ? "Back" : "पीछे"}
            className="grid size-10 place-items-center rounded-full border border-line bg-white active:bg-cream"
          >
            <Ico name="back" size={20} />
          </button>
          <div className="min-w-0 text-center">
            <p className="eyebrow !text-[11px]">
              {en ? `Chapter ${chapterPos} of ${chapterCount}` : `अध्याय ${chapterPos} / ${chapterCount}`}
            </p>
            <p className="truncate text-[15px] font-semibold tracking-tight">{chapter}</p>
          </div>
          <Link href="/" className="w-10 text-right text-xs font-semibold text-ink-soft">
            {en ? "Save" : "सहेजें"}
          </Link>
        </div>
        <ChapterBar state={state} />
        <p className="text-center text-[13px] font-medium text-ink-soft">
          {state.progress.answered >= state.progress.total
            ? en
              ? "All questions answered."
              : "सभी प्रश्नों के जवाब दे दिए गए हैं।"
            : en
              ? `Question ${state.progress.answered + 1} of ${state.progress.total} · about ${state.progress.minutesLeft} min left`
              : `प्रश्न ${state.progress.answered + 1} / ${state.progress.total} · लगभग ${state.progress.minutesLeft} मिनट बाकी`}
        </p>
      </header>

      {message && (
        <p role="alert" className="rounded-xl bg-bad-soft px-3 py-2 text-sm text-bad">
          {message}
        </p>
      )}

      <section className="flex flex-col gap-6 card p-6">
        {(screen ?? []).map((question) => (
          <QuestionBlock
            key={question.questionId}
            question={question}
            value={state.answers[question.questionId]}
            busy={saving === question.questionId}
            lang={lang}
            firstName={me.displayName.split(" ")[0] ?? ""}
            age={ageFromBirth(me.dateOfBirth)}
            onSave={(value) => answerFor(question, value)}
          />
        ))}
        {(screen ?? []).length === 0 && <p className="text-sm text-ink-soft">{en ? "Nothing to answer on this screen." : "इस स्क्रीन पर कुछ नहीं।"}</p>}
      </section>

      {confirming && (
        <ConfirmStop
          prompt={confirming.question.prompt.replace("{first_name}", me.displayName.split(" ")[0] ?? "")}
          en={en}
          onYes={() => {
            const c = confirming;
            setConfirming(undefined);
            void save(c.question.questionId, c.value);
          }}
          onNo={() => setConfirming(undefined)}
        />
      )}

      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => go(screenIndex - 1)}
          disabled={screenIndex === 0}
          className="btn-secondary disabled:opacity-40"
        >
          {en ? "Back" : "पीछे"}
        </button>
        {!last ? (
          <button type="button" onClick={() => go(screenIndex + 1)} className="flex-1 btn-primary">
            {en ? "Next" : "आगे"}
          </button>
        ) : (
          <button
            type="button"
            onClick={finishNow}
            disabled={finish.isPending}
            className="flex-1 btn-primary"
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
        <div key={no} className="h-[5px] flex-1 overflow-hidden rounded-full bg-[rgba(11,34,51,.1)]">
          <div className="h-full rounded-full bg-accent-500 transition-[width] duration-500" style={{ width: `${Math.round((c.answered / c.total) * 100)}%` }} />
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
  age,
  onSave,
}: {
  question: Question;
  value: unknown;
  busy: boolean;
  lang: "en" | "hi";
  firstName: string;
  age?: number;
  onSave: (value: unknown) => void;
}) {
  return (
    <div className="flex flex-col gap-3" aria-busy={busy}>
      <h2 className="text-[19px] font-bold leading-snug tracking-tight">
        {question.prompt.replace("{first_name}", firstName)}
        {question.required ? "" : <span className="ml-2 text-xs font-normal text-ink-faint">{lang === "en" ? "Optional" : "वैकल्पिक"}</span>}
      </h2>
      <QuestionInput question={question} value={value} onSave={onSave} lang={lang} age={age} />
    </div>
  );
}

/** One check before an answer that pauses Kynex. "No" leaves the answer as it was. */
function ConfirmStop({ prompt, en, onYes, onNo }: { prompt: string; en: boolean; onYes: () => void; onNo: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-[rgba(11,34,51,.45)] md:items-center">
      <div role="alertdialog" aria-labelledby="confirm-stop-title" className="flex w-full max-w-md flex-col gap-4 rounded-t-[28px] bg-canvas px-5 pb-[max(env(safe-area-inset-bottom),20px)] pt-5 md:rounded-[28px] md:pb-5">
        <h2 id="confirm-stop-title" className="text-xl font-bold">{en ? "Just checking" : "बस एक बार पक्का कर लें"}</h2>
        <p className="text-[15px]">
          {en ? "You answered Yes to:" : "आपने इस पर हाँ कहा:"} <b>{prompt}</b>
        </p>
        <p className="text-sm text-ink-soft">
          {en
            ? "If that's right, Kynex will pause and ask you to get help now. Your clinic will be told."
            : "अगर यह सही है, तो काइनेक्स रुक जाएगा और आपसे अभी मदद लेने को कहेगा। आपके क्लिनिक को बताया जाएगा।"}
        </p>
        <button type="button" onClick={onYes} className="flex min-h-14 items-center justify-center rounded-full bg-bad px-6 font-bold text-white">
          {en ? "Yes, that's right" : "हाँ, यह सही है"}
        </button>
        <button type="button" onClick={onNo} className="btn-secondary">
          {en ? "No, change my answer" : "नहीं, जवाब बदलें"}
        </button>
      </div>
    </div>
  );
}

function StopScreen({ kind, me }: { kind: string; me: Me }) {
  const [lang] = useLang();
  const en = lang === "en";
  const startAgain = useStartAgain({ mutation: { onSuccess: () => window.location.assign("/") } });
  const call = kind === "call_112";
  const title = call ? (en ? "Call 112 now" : "अभी 112 पर कॉल करें") : en ? "Please call your clinic" : "कृपया अपने क्लिनिक को कॉल करें";
  const explain = call
    ? en
      ? "Your answer may mean you need urgent help. Please call 112 now."
      : "आपके जवाब का मतलब हो सकता है कि आपको तुरंत मदद चाहिए। कृपया अभी 112 पर कॉल करें।"
    : en
      ? "Your answers need your physio to look at them before you go on."
      : "आगे बढ़ने से पहले आपके फ़िज़ियो को आपके जवाब देखने होंगे।";
  const paused = en
    ? `${me.clinic.name} has been told. Kynex is paused until your physio has spoken to you. They'll reopen it, and can change an answer if it was a mistake.`
    : `${me.clinic.name} को बता दिया गया है। जब तक आपके फ़िज़ियो आपसे बात नहीं कर लेते, काइनेक्स रुका रहेगा। वे इसे फिर से खोलेंगे, और गलती से दिया गया जवाब बदल सकते हैं।`;
  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center gap-5 px-5 py-6">
      <section role="alert" className="flex flex-col gap-4 rounded-3xl border-2 border-bad bg-bad-soft p-6">
        <h2 className="text-xl font-semibold text-bad">{title}</h2>
        <p className="text-[15px]">{explain}</p>
        <p className="text-sm text-ink-soft">{paused}</p>
        {call && (
          <a href="tel:112" className="flex min-h-14 items-center justify-center rounded-full bg-bad px-6 font-bold text-white">
            {en ? "Call 112" : "112 पर कॉल करें"}
          </a>
        )}
        <Link href="/" className="btn-secondary">
          {en ? "Back to home" : "होम पर वापस"}
        </Link>
      </section>
      {me.testAccount && (
        <section className="flex flex-col gap-2 rounded-3xl border border-dashed border-field p-4 text-center">
          <p className="text-sm text-ink-soft">{en ? "Test account: clear everything and try the journey again." : "टेस्ट खाता: सब कुछ मिटाकर फिर से शुरू करें।"}</p>
          <button type="button" onClick={() => startAgain.mutate()} disabled={startAgain.isPending} className="btn-ghost disabled:opacity-50">
            {startAgain.isPending ? (en ? "Clearing…" : "मिटा रहे हैं…") : en ? "Start again" : "फिर से शुरू करें"}
          </button>
        </section>
      )}
      <SignOutButton className="btn-ghost gap-2 !text-bad disabled:opacity-50" label={en ? "Sign out" : "साइन आउट"} />
    </div>
  );
}

function groupByScreen(questions: Question[]): Question[][] {
  const map = new Map<number, Question[]>();
  for (const q of questions) map.set(q.screen, [...(map.get(q.screen) ?? []), q]);
  return [...map.entries()].sort(([a], [b]) => a - b).map(([, list]) => list);
}
