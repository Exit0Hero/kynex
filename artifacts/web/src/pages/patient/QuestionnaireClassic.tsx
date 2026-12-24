import {
  getGetMeQueryKey,
  getGetQuestionnaireQueryKey,
  useAnswerQuestion,
  useFinishQuestionnaire,
  useGetQuestionnaire,
  useStartAgain,
  type Me,
  type Question,
} from "@kynex/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { useAssistant } from "../../components/next/Assistant.tsx";
import { Flow, FlowFoot, RoundBack } from "../../components/next/Flow.tsx";
import { KynexAI } from "../../components/next/KynexAI.tsx";
import { NIco } from "../../components/next/NIco.tsx";
import { Ruler, type RulerKind } from "../../components/next/Ruler.tsx";
import { QuestionInput } from "../../components/questionnaire/QuestionInput.tsx";
import { SignOutButton } from "../../components/Shell.tsx";
import { Loading } from "../../components/ui.tsx";
import { VoiceMark } from "../../components/VoiceMark.tsx";
import { failed, ok } from "../../lib/api.ts";
import { ageFromBirth, goalLabel } from "../../lib/goals.ts";
import { chapterText, optionText, questionText } from "../../lib/questions-hi.ts";
import { FinishLater } from "../../components/FinishLater.tsx";
import { Page12 } from "../../components/signup12/parts.tsx";
import { moveOnFrom } from "../../lib/signup-flow.ts";
import { useTapPause } from "../../lib/use-tap-pause.ts";
import { useLang } from "../../lib/lang.ts";
import { replayIntro } from "../../lib/prefs.ts";
import { clearVideos } from "../../lib/videos.ts";
import { askBrowser, savePermission } from "../../lib/permissions.ts";

/** Answers that stop the questionnaire (call 112, or an urgent call from the physio) are checked once before saving. */
const STOPPING = /^Yes: (stop|show call 112)/;
/** Answer types where one tap is the whole answer, so the next question follows by itself. */
const ONE_TAP = ["Single choice", "Time of day", "Single choice (5-point)", "Yes / No toggle", "Single choice (cards)"];

type Info = "way" | "stats" | "tried";
/** "body" is the one screen that holds the age, height and weight scales together. */
type Page = { kind: "q"; question: Question } | { kind: "body"; questions: Question[] } | { kind: "info"; info: Info };

const SCALES: Record<string, RulerKind> = { "Number: age": "age", "Number: height": "height", "Number: weight": "weight" };
/** Where each scale starts before the patient moves it, and its range if the sheet gives none. */
const START: Record<RulerKind, { at: number; min: number; max: number }> = {
  age: { at: 40, min: 5, max: 100 },
  height: { at: 162, min: 120, max: 220 },
  weight: { at: 65, min: 30, max: 200 },
};
const holds = (p: Page, id: string) => (p.kind === "q" ? p.question.questionId === id : p.kind === "body" && p.questions.some((x) => x.questionId === id));
type Stage = "questions" | "summary" | "reminders" | "preparing" | "ready";

/**
 * THE SIGN-UP PEOPLE SEE TODAY (shown while the new-sign-up switch is off; see QuestionnairePage.tsx).
 *
 * The questions after sign-up, as approved on 11 Dec 2026 (next look): one question at a time with a progress
 * bar, short pages in between, a summary of what the physio will see, a look at the daily reminder, and
 * "Preparing your Kynex". The questions themselves are the published ones (Admin > Questions).
 */
export function QuestionnaireClassic({ me }: { me: Me }) {
  const queryClient = useQueryClient();
  const [, navigate] = useLocation();
  const [lang] = useLang();
  const en = lang === "en";
  const q = useGetQuestionnaire({ query: { queryKey: getGetQuestionnaireQueryKey() } });
  const answer = useAnswerQuestion();
  const finish = useFinishQuestionnaire();
  const ai = useAssistant();
  const [stage, setStage] = useState<Stage>("questions");
  const [index, setIndex] = useState<number | null>(null);
  const [message, setMessage] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [confirming, setConfirming] = useState<{ question: Question; value: unknown }>();
  const advance = useRef<ReturnType<typeof setTimeout>>(undefined);

  const state = ok(q);
  const firstName = me.displayName.split(/\s+/)[0] ?? "";
  /** The question in the patient's language, with their first name put in. */
  const ask = (q: Question) => questionText(q, lang).replace("{first_name}", firstName);
  const answers = (state?.answers ?? {}) as Record<string, unknown>;
  const questions = [...(state?.questions ?? [])].sort((a, b) => a.screen - b.screen);
  const pages = buildPages(questions, answers);

  // Come back where you left off: the first question without an answer.
  useEffect(() => {
    if (index !== null || !state) return;
    const first = pages.findIndex((p) =>
      p.kind === "q" ? answers[p.question.questionId] === undefined : p.kind === "body" && p.questions.some((x) => answers[x.questionId] === undefined),
    );
    setIndex(first === -1 ? 0 : first);
    if (first === -1 && questions.length) setStage("summary");
  }, [state]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => clearTimeout(advance.current), []);
  // A second tap must never land on the page that comes next (lib/signup-flow.ts).
  useTapPause(`${stage}:${index}`);

  if (!state) return failed(q) ? <p className="p-6 text-bad">{failed(q)}</p> : <Loading />;
  if (state.stop) return <StopScreen kind={state.stop.kind} me={me} />;

  const go = (to: number) => {
    clearTimeout(advance.current);
    setMessage(undefined);
    window.scrollTo({ top: 0 });
    if (to >= pages.length) return setStage("summary");
    setStage("questions");
    setIndex(Math.max(0, to));
  };

  async function save(question: Question, value: unknown): Promise<boolean> {
    setMessage(undefined);
    setSaving(true);
    // A QUESTION IS NEVER SKIPPED (lib/signup-flow.ts). The screen moves on only from the page of the question that
    // was answered, and only once: an answer tapped and then changed used to move on twice.
    clearTimeout(advance.current);
    const answeredAt = pages.findIndex((p) => p.kind === "q" && p.question.questionId === question.questionId);
    try {
      const res = await answer.mutateAsync({ questionId: question.questionId, data: { value } });
      if (res.status === 200) {
        queryClient.setQueryData(getGetQuestionnaireQueryKey(), res);
        if (ONE_TAP.includes(question.answerType)) {
          clearTimeout(advance.current);
          advance.current = setTimeout(() => {
            setIndex((i) => {
              const next = moveOnFrom(i ?? 0, answeredAt, answeredAt + 1);
              if (next === (i ?? 0)) return i;
              // The answer just given can add or remove later questions, so the pages are worked out afresh.
              const fresh = res.data as { questions: Question[]; answers: Record<string, unknown> };
              const total = buildPages([...fresh.questions].sort((a, b) => a.screen - b.screen), fresh.answers).length;
              if (next >= total) {
                setStage("summary");
                return i;
              }
              return next;
            });
          }, 420);
        }
        return true;
      }
      setMessage(res.data.error);
    } catch {
      setMessage(en ? "Can't reach Kynex right now. Your answer wasn't saved." : "Kynex से अभी कनेक्ट नहीं हो पा रहा। आपका जवाब सेव नहीं हुआ।");
    } finally {
      setSaving(false);
    }
    return false;
  }

  /** The scales are saved together on "Next": what is shown is what is kept, moved or not. */
  async function saveBody(values: [Question, number][]) {
    for (const [question, value] of values) if (!(await save(question, value))) return;
    go(at + 1);
  }

  /** A "Yes" that would stop Kynex gets one check first, so a wrong tap can be put right. */
  function answerFor(question: Question, value: unknown) {
    if (value === "Yes" && STOPPING.test(question.safetyAction) && answers[question.questionId] !== "Yes") {
      setConfirming({ question, value });
      return;
    }
    void save(question, value);
  }

  /** "Preparing your Kynex": the answers are handed to the physio while the steps tick. */
  async function prepare() {
    setStage("preparing");
    const res = await finish.mutateAsync().catch(() => undefined);
    if (res?.status === 200) {
      queryClient.setQueryData(getGetQuestionnaireQueryKey(), res);
      return;
    }
    // A question still without an answer is opened straight away, named in its own words, never by a code.
    const missing = res && "error" in res.data ? (res.data as { missing?: string }).missing : undefined;
    const open = missing ? pages.findIndex((p) => (p.kind === "q" ? p.question.questionId === missing : p.kind === "body" && p.questions.some((x) => x.questionId === missing))) : -1;
    if (open >= 0) {
      go(open);
      setMessage(en ? "This question still needs an answer." : "इस सवाल का जवाब अभी बाकी है।");
      return;
    }
    setMessage(res && "error" in res.data ? res.data.error : en ? "The questionnaire didn't finish. Please try again." : "प्रश्नावली पूरी नहीं हुई। फिर कोशिश करें।");
    setStage("summary");
  }

  if (stage === "preparing") return <Preparing en={en} done={!!state.done} onReady={() => setStage("ready")} />;
  if (stage === "ready" || state.done) {
    const leave = (to: string) => {
      void queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() });
      navigate(to);
    };
    return (
      <Ready
        en={en}
        name={firstName}
        onGo={() => leave("/")}
      />
    );
  }

  if (stage === "reminders") {
    return (
      <Reminders
        en={en}
        name={firstName}
        onBack={() => setStage("summary")}
        onChoose={async (on) => {
          savePermission("notifications", on ? await askBrowser("notifications") : "off");
          void prepare();
        }}
      />
    );
  }

  if (stage === "summary") {
    const chapters = [...new Map(questions.map((x) => [x.chapterNo, x.chapter])).entries()].sort((a, b) => a[0] - b[0]);
    return (
      <Flow>
        <div className="flex min-h-[46px] items-center gap-2.5">
          <RoundBack label={en ? "Back" : "पीछे"} onClick={() => go(pages.length - 1)} />
          <div className="nx-segs">
            {chapters.map(([no]) => (
              <i key={no}>
                <b style={{ width: "100%" }} />
              </i>
            ))}
          </div>
        </div>
        <h1 className="nx-h2 mt-4">{en ? `Thank you, ${firstName}. This is what your physio will see.` : `धन्यवाद, ${firstName}। आपके फ़िज़ियो यह देखेंगे।`}</h1>
        <p className="nx-sub mt-1.5">{en ? "Tap any line to change it." : "बदलने के लिए किसी भी लाइन पर टैप करें।"}</p>
        {chapters.map(([no, title]) => (
          <div key={no}>
            <p className="nx-lbl">{chapterText(title, lang)}</p>
            <div className="nx-g px-4 py-1">
              {questions
                .filter((x) => x.chapterNo === no)
                .map((x) => (
                  <button key={x.questionId} type="button" className="flex w-full items-center gap-3 border-t border-[rgba(31,51,80,.09)] py-3 text-left first:border-t-0" onClick={() => go(pages.findIndex((p) => holds(p, x.questionId)))}>
                    <span className="min-w-0 flex-1 text-[14.5px]">{ask(x)}</span>
                    <span className="max-w-[46%] text-right text-[14.5px] font-semibold">{show(answers[x.questionId], en, SCALES[x.answerType], x)}</span>
                  </button>
                ))}
            </div>
          </div>
        ))}
        {message && (
          <p role="alert" className="mt-3 rounded-2xl bg-bad-soft px-4 py-3 text-sm text-bad">
            {message}
          </p>
        )}
        <FlowFoot>
          <button type="button" className="nx-pb" onClick={() => setStage("reminders")}>
            {en ? "Send to my physio" : "मेरे फ़िज़ियो को भेजें"}
          </button>
        </FlowFoot>
      </Flow>
    );
  }

  const at = Math.min(index ?? 0, pages.length - 1);
  const page = pages[at];
  const chapterNos = [...new Set(questions.map((x) => x.chapterNo))].sort((a, b) => a - b);
  const bar: ReactNode = (
    <div className="flex min-h-[46px] items-center gap-2.5">
      <RoundBack label={en ? "Back" : "पीछे"} onClick={() => (at === 0 ? navigate("/") : go(at - 1))} />
      <div className="nx-segs" role="progressbar" aria-valuemin={0} aria-valuemax={state.progress.total} aria-valuenow={state.progress.answered}>
        {chapterNos.map((no) => {
          const mine = questions.filter((x) => x.chapterNo === no);
          return (
            <i key={no}>
              <b style={{ width: `${(mine.filter((x) => answers[x.questionId] !== undefined).length / Math.max(1, mine.length)) * 100}%` }} />
            </i>
          );
        })}
      </div>
      <span className="whitespace-nowrap text-[12.5px] text-ink-soft">
        {state.progress.answered} {en ? "of" : "/"} {state.progress.total}
      </span>
    </div>
  );

  if (page?.kind === "info") {
    return (
      <Flow>
        {bar}
        <InfoPage info={page.info} en={en} name={firstName} />
        <FlowFoot>
          <button type="button" className="nx-pb" onClick={() => go(at + 1)}>
            {en ? "Continue" : "आगे बढ़ें"}
          </button>
        </FlowFoot>
      </Flow>
    );
  }
  if (!page) return <Loading />;

  if (page.kind === "body") {
    return (
      <BodyPage
        key={page.questions.map((x) => x.questionId).join()}
        bar={bar}
        questions={page.questions}
        answers={answers}
        age={ageFromBirth(me.dateOfBirth)}
        en={en}
        saving={saving}
        message={message}
        onNext={(values) => void saveBody(values)}
      />
    );
  }

  const question = page.question;
  const value = answers[question.questionId];
  const answered = value !== undefined && !(Array.isArray(value) && value.length === 0);
  return (
    <Flow>
      {bar}
      <FinishLater en={en} />
      <p className="nx-topic">{chapterText(question.chapter, lang)}</p>
      <div className="flex items-start gap-2.5" aria-busy={saving}>
        <VoiceMark className="mt-1 size-[30px] shrink-0" />
        <h1 className="nx-q">
          {ask(question)}
          {question.required ? null : <span className="ml-2 text-xs text-ink-faint">{en ? "Optional" : "वैकल्पिक"}</span>}
        </h1>
      </div>
      <div className="mt-[22px]">
        <QuestionInput key={question.questionId} question={question} value={value} onSave={(v) => answerFor(question, v)} lang={lang} age={ageFromBirth(me.dateOfBirth) ?? (typeof answers["1.3"] === "number" ? answers["1.3"] : undefined)} />
      </div>
      {ai.available && (
        <p className="mt-4 flex items-center gap-2 text-[13px] text-ink-soft">
          <span className="text-[#f48020]">
            <NIco name="wave" />
          </span>
          {ai.state === "off" ? (en ? "Or tap the button below and say it." : "या नीचे का बटन दबाकर बोलिए।") : en ? "Or just say it. Kynex is listening." : "या बस बोलिए। Kynex सुन रहा है।"}
        </p>
      )}
      {at === 0 && (
        <p className="mt-2 text-[13px] text-ink-soft">{en ? "You can also activate Kynex by just saying \u201cHey Kynex.\u201d" : "आप सिर्फ़ \u201cHey Kynex\u201d बोलकर भी Kynex को चालू कर सकते हैं।"}</p>
      )}
      {message && (
        <p role="alert" className="mt-3 rounded-2xl bg-bad-soft px-4 py-3 text-sm text-bad">
          {message}
        </p>
      )}
      {confirming && (
        <ConfirmStop
          prompt={ask(confirming.question)}
          en={en}
          onYes={() => {
            const c = confirming;
            setConfirming(undefined);
            void save(c.question, c.value);
          }}
          onNo={() => setConfirming(undefined)}
        />
      )}
      <FlowFoot clear>
        {(!ONE_TAP.includes(question.answerType) || answered) && (
          <button type="button" className="nx-pb" disabled={saving || (question.required && !answered)} onClick={() => go(at + 1)}>
            {en ? "Next" : "आगे"}
          </button>
        )}
      </FlowFoot>
      <KynexAI lang={lang} />
    </Flow>
  );
}

/** The questions in order, with the short pages in between. */
function buildPages(questions: Question[], answers: Record<string, unknown>): Page[] {
  const pages: Page[] = [];
  for (const question of questions) {
    const last = pages.at(-1);
    if (!SCALES[question.answerType]) pages.push({ kind: "q", question });
    else if (last?.kind === "body") last.questions.push(question);
    else pages.push({ kind: "body", questions: [question] });
  }
  // "The QI Spine way" follows "About you" (gender, then age, height and weight), as drawn.
  const body = pages.findIndex((p) => p.kind === "body");
  if (pages.length >= 3) pages.splice(body >= 0 ? body + 1 : Math.ceil(pages.length / 3), 0, { kind: "info", info: "way" });
  if (pages.length >= 7) pages.splice(Math.ceil((pages.length * 2) / 3) + 1, 0, { kind: "info", info: "stats" });
  // "You have already tried": for someone who has tried anything for this before (6.5, "What have you already tried?").
  const tried = answers["6.5"];
  if (Array.isArray(tried) && tried.some((t) => t !== "Nothing yet")) {
    const at = pages.findIndex((p) => holds(p, "6.5"));
    if (at >= 0) pages.splice(at + 1, 0, { kind: "info", info: "tried" });
  }
  return pages;
}

function show(value: unknown, en: boolean, scale?: RulerKind, question?: Question): string {
  const word = (v: string) => (question ? optionText(question, v, en ? "en" : "hi") : v);
  if (value === undefined || value === null || value === "") return en ? "Not answered" : "जवाब नहीं";
  if (Array.isArray(value)) return value.map((v) => (typeof v === "object" && v ? (v as { text?: string }).text : word(String(v)))).join(", ");
  if (typeof value === "object") {
    const o = value as { choice?: string; text?: string; steps?: number };
    return o.text || (o.choice ? goalLabel(o.choice, en ? "en" : "hi") : "") || (o.steps !== undefined ? String(o.steps) : "");
  }
  if (scale) return `${value} ${scale === "age" ? (en ? "years" : "साल") : scale === "height" ? "cm" : "kg"}`;
  return word(String(value));
}

/** "Your age, height and weight": touch only, so Kynex is not on this screen (D-083). */
export function BodyPage({
  bar,
  questions,
  answers,
  age,
  en,
  saving,
  message,
  onNext,
}: {
  bar: ReactNode;
  questions: Question[];
  answers: Record<string, unknown>;
  age?: number;
  en: boolean;
  saving: boolean;
  message?: string;
  onNext: (values: [Question, number][]) => void;
}) {
  const [values, setValues] = useState<Record<string, number>>(() =>
    Object.fromEntries(
      questions.map((q) => {
        const kind = SCALES[q.answerType]!;
        const saved = answers[q.questionId];
        return [q.questionId, typeof saved === "number" ? saved : kind === "age" && age !== undefined ? age : START[kind].at];
      }),
    ),
  );
  const words: Record<RulerKind, string> = en ? { age: "Age", height: "Height", weight: "Weight" } : { age: "उम्र", height: "कद", weight: "वज़न" };
  const hasAge = questions.some((q) => SCALES[q.answerType] === "age");
  return (
    <Page12
      top={bar}
      foot={
        <button type="button" className="nx-pb" disabled={saving} onClick={() => onNext(questions.map((q) => [q, values[q.questionId]!]))}>
          {en ? "Next" : "आगे"}
        </button>
      }
    >
      <p className="nx-topic">{questions[0]!.chapter}</p>
      <div className="flex items-start gap-2.5" aria-busy={saving}>
        <VoiceMark className="mt-1 size-[30px] shrink-0" />
        <h1 className="nx-q">{hasAge ? (en ? "Your age, height and weight" : "आपकी उम्र, कद और वज़न") : en ? "Your height and weight" : "आपका कद और वज़न"}</h1>
      </div>
      <div className="nx-s12-rulers mt-4 flex flex-col gap-2.5">
        {questions.map((q) => {
          const kind = SCALES[q.answerType]!;
          return (
            <Ruler
              key={q.questionId}
              kind={kind}
              caption={words[kind]}
              min={q.minValue ?? START[kind].min}
              max={q.maxValue ?? START[kind].max}
              value={values[q.questionId]!}
              onChange={(v) => setValues((all) => ({ ...all, [q.questionId]: v }))}
              label={q.prompt}
            />
          );
        })}
      </div>
      <p className="mt-2.5 text-[13px] text-ink-soft">{en ? "This helps your physio set the right plan for your body." : "इससे आपके फ़िज़ियो आपके शरीर के लिए सही योजना बनाते हैं।"}</p>
      {message && (
        <p role="alert" className="mt-3 rounded-2xl bg-bad-soft px-4 py-3 text-sm text-bad">
          {message}
        </p>
      )}
    </Page12>
  );
}

export function InfoPage({ info, en, name }: { info: Info; en: boolean; name: string }) {
  const list = (items: string[], icon: "close" | "check") =>
    items.map((x) => (
      <p key={x}>
        <NIco name={icon} />
        {x}
      </p>
    ));
  if (info === "way") {
    return (
      <>
        <h1 className="nx-q mt-4">
          {en ? "The " : ""}
          <span className="nx-em">QI Spine</span>
          {en ? " way" : " का तरीका"}
        </h1>
        <p className="nx-sub mt-1.5">{en ? "Why this is different from what you may have tried before." : "यह पहले आज़माए तरीकों से अलग क्यों है।"}</p>
        <div className="nx-g nx-cmp no">
          <h4>{en ? "What often happens" : "अक्सर क्या होता है"}</h4>
          {list(en ? ["Painkillers and rest, then the pain returns", "A sheet of exercises, and nobody checks", "You stop as soon as it eases a little", "Surgery starts to feel like the only answer"] : ["दर्द की दवा और आराम, फिर दर्द लौट आता है", "एक्सरसाइज़ का एक कागज़, कोई जाँचता नहीं", "थोड़ा आराम होते ही आप रुक जाते हैं", "सर्जरी ही एकमात्र रास्ता लगने लगती है"], "close")}
        </div>
        <div className="nx-g nx-cmp yes">
          <h4>{en ? "With QI Spine and Kynex" : "QI Spine और Kynex के साथ"}</h4>
          {list(en ? ["A physio who knows your case, with you every day", "The camera checks each movement and counts for you", "Your plan changes as you get better", "Your family can follow and cheer you on"] : ["आपका मामला जानने वाले फ़िज़ियो, हर दिन साथ", "कैमरा हर हरकत जाँचता और गिनता है", "सुधार के साथ आपकी योजना बदलती है", "आपका परिवार साथ दे सकता है"], "check")}
        </div>
      </>
    );
  }
  if (info === "stats") {
    // QI Spine's own figures (its website): patients treated, and surgery avoided. QI Spine confirms them before launch.
    const tiles = en
      ? [["8 in 10", "people have back pain at some time in their life"], ["1.2 lakh+", "patients have been treated at QI Spine"], ["9 in 10", "who were advised surgery avoided it with QI Spine"], ["3 a week", "sessions is where steady recovery begins"]]
      : [["10 में 8", "लोगों को कभी न कभी कमर दर्द होता है"], ["1.2 लाख+", "मरीज़ों का इलाज QI Spine में हो चुका है"], ["10 में 9", "जिन्हें सर्जरी की सलाह मिली थी, उन्होंने QI Spine के साथ सर्जरी टाल दी"], ["हफ़्ते में 3", "सेशन से लगातार सुधार शुरू होता है"]];
    return (
      <>
        <h1 className="nx-q mt-4">{en ? `You are not alone, ${name}` : `आप अकेले नहीं हैं, ${name}`}</h1>
        <p className="nx-sub mt-1.5">{en ? "Back pain that comes and goes is one of the most common reasons people see a doctor." : "आता-जाता कमर दर्द डॉक्टर के पास जाने के सबसे आम कारणों में से है।"}</p>
        <div className="mt-4 grid grid-cols-2 gap-2.5">
          {tiles.map(([n, t], i) => (
            <div key={n} className="nx-g !rounded-3xl p-3.5">
              <b className="block text-[29px] font-normal" style={{ color: ["#3f6ea5", "#3d8f5e", "#e2761b", "#7b62c9"][i] }}>{n}</b>
              <small className="mt-1 block text-[13.5px] leading-snug text-ink-soft">{t}</small>
            </div>
          ))}
        </div>
        <p className="mt-3 text-[13px] text-[#6f7b89]">{en ? "Patient and surgery figures are QI Spine's own." : "मरीज़ों और सर्जरी के आँकड़े QI Spine के अपने हैं।"}</p>
      </>
    );
  }
  return (
    <div className="flex flex-col items-center pt-6 text-center">
      <span className="grid size-[76px] place-items-center rounded-full bg-[rgba(244,128,32,.13)] text-[#f48020]">
        <NIco name="heart" size={38} />
      </span>
      <h1 className="nx-q mt-4">{en ? "You have already tried. That takes effort." : "आप पहले कोशिश कर चुके हैं। इसमें हिम्मत लगती है।"}</h1>
      <p className="nx-sub mt-1.5 max-w-[310px]">{en ? "Many people come to QI Spine after seeing someone else. Please do not lose heart. This time you are not doing it alone." : "बहुत लोग कहीं और दिखाने के बाद QI Spine आते हैं। हिम्मत मत हारिए। इस बार आप अकेले नहीं हैं।"}</p>
      <div className="nx-g nx-cmp yes w-full">
        {list(en ? ["Your physio looks at every session", "Kynex is here whenever you want to talk", "Small steps, every day"] : ["आपके फ़िज़ियो हर सेशन देखते हैं", "जब बात करनी हो, Kynex यहाँ है", "छोटे कदम, हर दिन"], "check")}
      </div>
    </div>
  );
}

/** What the daily reminder will look like, before asking to allow it. */
function Reminders({ en, name, onBack, onChoose }: { en: boolean; name: string; onBack: () => void; onChoose: (on: boolean) => void }) {
  return (
    <Flow>
      <div className="flex min-h-[46px] items-center">
        <RoundBack label={en ? "Back" : "पीछे"} onClick={onBack} />
      </div>
      <div className="flex flex-1 flex-col items-center justify-center text-center">
        <div className="nx-lock">
          <p className="text-[13px] opacity-80">{new Date().toLocaleDateString(en ? "en-IN" : "hi-IN", { weekday: "long", day: "numeric", month: "long" })}</p>
          <p className="text-[54px] font-light leading-tight">8:00</p>
          <div className="mt-4 flex items-start gap-2.5 rounded-[18px] bg-white/20 p-2.5 text-left text-[12.5px] leading-snug">
            <VoiceMark className="size-[34px] shrink-0" />
            <span>
              <b>Kynex</b>
              <br />
              {en ? `Good morning, ${name}. Your session is ready.` : `नमस्ते, ${name}। आपका सेशन तैयार है।`}
            </span>
          </div>
        </div>
        <h1 className="nx-q mt-5">{en ? "A gentle reminder each day?" : "हर दिन एक हल्की याद?"}</h1>
        <p className="nx-sub mt-1.5 max-w-[300px]">{en ? "One reminder for your session, and a note when your physio writes. Nothing else." : "सेशन की एक याद, और जब फ़िज़ियो लिखें तब सूचना। और कुछ नहीं।"}</p>
      </div>
      <FlowFoot>
        <button type="button" className="nx-pb" onClick={() => onChoose(true)}>
          <NIco name="bell" />
          {en ? "Turn on reminders" : "याद दिलाना चालू करें"}
        </button>
        <button type="button" className="nx-txtb" onClick={() => onChoose(false)}>
          {en ? "Not now" : "अभी नहीं"}
        </button>
      </FlowFoot>
    </Flow>
  );
}

function Preparing({ en, done, onReady }: { en: boolean; done: boolean; onReady: () => void }) {
  const steps = en ? ["Saving your answers", "Sending them to your physio", "Setting up your home page", "Getting Kynex ready"] : ["आपके जवाब सेव कर रहे हैं", "फ़िज़ियो को भेज रहे हैं", "आपका होम पेज बना रहे हैं", "Kynex तैयार हो रहा है"];
  const [n, setN] = useState(0);
  useEffect(() => {
    if (n >= steps.length) {
      if (!done) return;
      const id = setTimeout(onReady, 700);
      return () => clearTimeout(id);
    }
    const id = setTimeout(() => setN(n + 1), 750);
    return () => clearTimeout(id);
  }, [n, done]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Flow>
      <div className="flex flex-1 flex-col items-center justify-center text-center">
        <span className="nx-ring size-[150px]">
          <svg viewBox="0 0 40 40">
            <circle cx="20" cy="20" r="15.9" pathLength={100} />
            <circle className="p" cx="20" cy="20" r="15.9" pathLength={100} style={{ strokeDashoffset: 100 - n * 25, stroke: "#f48020" }} />
          </svg>
          <b className="!text-[34px] !font-light !text-ink">{n * 25}%</b>
        </span>
        <h1 className="nx-q mt-6">{en ? "Preparing your Kynex" : "आपका Kynex तैयार हो रहा है"}</h1>
        <div className="mt-3.5 text-left">
          {steps.map((s, i) => (
            <p key={s} className={`nx-bst ${n > i ? "on" : ""}`}>
              <i>{n > i && <NIco name="check" size={13} />}</i>
              {s}
            </p>
          ))}
        </div>
      </div>
    </Flow>
  );
}

function Ready({ en, name, onGo }: { en: boolean; name: string; onGo: () => void }) {
  const rows = [
    { icon: "user", t: en ? "Your own physio" : "आपके अपने फ़िज़ियो", d: en ? "Sets your plan and changes it as you improve" : "योजना बनाते और सुधार के साथ बदलते हैं" },
    { icon: "cam", t: en ? "Camera-guided sessions" : "कैमरे के साथ सेशन", d: en ? "Counts and corrects, on your phone" : "आपके फ़ोन पर गिनती और सुधार" },
    { icon: "wave", t: "Kynex", d: en ? "Talk to it. It runs the app for you" : "बोलिए, वह ऐप चलाता है" },
    { icon: "users", t: en ? "Family with you" : "परिवार साथ", d: en ? "They see only what you allow" : "वे वही देखते हैं जो आप चाहें" },
  ] as const;
  return (
    <Flow>
      <div className="flex flex-1 flex-col items-center pt-2.5 text-center">
        <span className="nx-ring mt-2 size-[112px]">
          <svg viewBox="0 0 40 40">
            <circle cx="20" cy="20" r="15.9" pathLength={100} />
            <circle className="p" cx="20" cy="20" r="15.9" pathLength={100} />
          </svg>
          <b>
            <NIco name="check" />
          </b>
        </span>
        <h1 className="nx-h2 mt-[18px]">{en ? `Thank you for trusting us, ${name}` : `हम पर भरोसा करने के लिए धन्यवाद, ${name}`}</h1>
        <p className="nx-sub mt-1.5 max-w-[320px]">{en ? "Your answers are with your physio. Your plan appears on your home page as soon as they set it." : "आपके जवाब आपके फ़िज़ियो के पास हैं। योजना बनते ही आपके होम पेज पर दिखेगी।"}</p>
        <div className="nx-g mt-4 w-full px-4 py-1 text-left">
          {rows.map((r) => (
            <div key={r.t} className="flex items-center gap-3 border-t border-[rgba(31,51,80,.09)] py-3 first:border-t-0">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[rgba(31,51,80,.06)]">
                <NIco name={r.icon} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15.5px]">{r.t}</span>
                <small className="block text-[13px] text-ink-soft">{r.d}</small>
              </span>
            </div>
          ))}
        </div>
      </div>
      <FlowFoot>
        <button type="button" className="nx-pb" onClick={onGo}>
          {en ? "Go to my home" : "मेरे होम पर जाएँ"}
        </button>
      </FlowFoot>
    </Flow>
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
  const startAgain = useStartAgain({ mutation: { onSuccess: () => void clearVideos().finally(() => (replayIntro(true), window.location.assign("/"))) } });
  const call = kind === "call_112";
  const title = call ? (en ? "Call 112 now" : "अभी 112 पर कॉल करें") : en ? "Please call your clinic" : "अपने क्लिनिक को कॉल करें";
  const explain = call
    ? en
      ? "Your answer may mean you need urgent help. Please call 112 now."
      : "आपके जवाब का मतलब हो सकता है कि आपको तुरंत मदद चाहिए। अभी 112 पर कॉल करें।"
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
