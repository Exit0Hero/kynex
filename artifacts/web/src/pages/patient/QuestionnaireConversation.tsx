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
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "wouter";
import { Flow, FlowFoot, RoundBack } from "../../components/next/Flow.tsx";
import { NIco } from "../../components/next/NIco.tsx";
import { Conversation } from "../../components/signup/Conversation.tsx";
import { FirstPicture, HowUsed, ProfileView, SafetyCheck, Understood } from "../../components/signup/Pages.tsx";
import { CvBar, useCalm } from "../../components/signup/parts.tsx";
import { SignOutButton } from "../../components/Shell.tsx";
import { Loading } from "../../components/ui.tsx";
import { VoiceMark } from "../../components/VoiceMark.tsx";
import { failed, ok } from "../../lib/api.ts";
import { ageFromBirth } from "../../lib/goals.ts";
import { useLang } from "../../lib/lang.ts";
import { replayIntro } from "../../lib/prefs.ts";
import { fetchProfile, NO_PROFILE, PROFILE_KEY } from "../../lib/signup/api.ts";
import { finished, nextIn, partsFor, type MomentId, type Part } from "../../lib/signup/moments.ts";
import { setTestsState } from "../../lib/signup/tests.ts";
import { clearVideos } from "../../lib/videos.ts";
import { askBrowser, savePermission } from "../../lib/permissions.ts";

/** Answers that stop the questionnaire (call 112, or an urgent call from the physio) are checked once before saving. */
const STOPPING = /^Yes: (stop|show call 112)/;

type Info = "way" | "stats" | "tried";
/** The conversation, step by step: its six parts, with the short pages in between. */
type Step = { kind: "part"; id: MomentId } | { kind: "info"; info: Info };
type Stage = "talk" | "summary" | "profile" | "use" | "reminders" | "preparing" | "picture";

/**
 * THE EARLIER CONVERSATION (version 2 drawings). It was replaced by the project head's 12 questions
 * (QuestionnaireTwelve.tsx) before any patient saw it. It is reachable only when the server's KYNEX_NEW_SIGNUP is
 * "conversation", and is kept so its checks keep running. The stop screen and the "just checking" pop-up below are
 * shared with the 12.
 *
 * Sign-up as a conversation (approved 23 Dec 2026, version 2 drawings). Six parts: what is troubling you, your day,
 * the safety check, your health, about you, your goal. In each, Kynex asks one open question; whatever the patient
 * says or types in one go is understood and put where it belongs, in that part and the others, and is never asked
 * again. Every blank can also be filled by touch on the same screen. Then "Here's what I understood", the daily
 * reminder, "Preparing your Kynex" and "Here is your first picture".
 *
 * The questions themselves are still the published ones (Admin > Questions). The round Kynex button is on the
 * conversation screens, bottom right, as in the approved drawings.
 */
export function QuestionnaireConversation({ me }: { me: Me }) {
  useCalm();
  const queryClient = useQueryClient();
  const [, navigate] = useLocation();
  const [lang] = useLang();
  const en = lang === "en";
  const q = useGetQuestionnaire({ query: { queryKey: getGetQuestionnaireQueryKey() } });
  const known = useQuery({ queryKey: PROFILE_KEY, queryFn: fetchProfile });
  const answer = useAnswerQuestion();
  const finish = useFinishQuestionnaire();
  const [stage, setStage] = useState<Stage>("talk");
  /**
   * Where the conversation is, by the step's own name ("part:health", "info:tried"), not its number: an answer can add
   * or remove a step (the walking-aid question, "You have already tried"), and the screen must not jump when it does.
   */
  const [where, setWhere] = useState<string | null>(null);
  const lastAt = useRef(0);
  /** A part opened to change one thing goes back to where it was opened from. */
  const [returnTo, setReturnTo] = useState<Stage | null>(null);
  /** Where "What Kynex knows so far" was opened from. */
  const [profileFrom, setProfileFrom] = useState<Stage>("talk");
  const [message, setMessage] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [confirming, setConfirming] = useState<{ question: Question; value: unknown }>();

  const state = ok(q);
  const profile = known.data ?? NO_PROFILE;
  const firstName = me.displayName.split(/\s+/)[0] ?? "";
  const answers = (state?.answers ?? {}) as Record<string, unknown>;
  // Only the parts this patient has questions in are shown.
  const parts = partsFor(state?.questions ?? [], answers, lang).filter((p) => p.questions.length > 0);
  const steps = stepsFor(parts, answers);
  const age = ageFromBirth(me.dateOfBirth) ?? (typeof answers["1.3"] === "number" ? answers["1.3"] : undefined);

  /** The first part with something that must still be asked (a question that may be left out does not count). */
  const unfinished = () =>
    steps.findIndex((s) => {
      if (s.kind !== "part") return false;
      const p = parts.find((x) => x.moment.id === s.id)!;
      return !finished(p, answers) || (s.id === "trouble" && nextIn(p, answers, profile) === "x.side");
    });

  // Come back where you left off, once both the answers and what Kynex was told have arrived.
  useEffect(() => {
    if (where !== null || !state || known.isLoading) return;
    if (state.done) {
      setWhere(keyOf(steps[0]));
      setStage("profile");
      return;
    }
    setTestsState("none");
    const first = unfinished();
    setWhere(keyOf(steps[first === -1 ? 0 : first]));
    if (first === -1 && parts.length) setStage("summary");
  }, [state, known.isLoading]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!state) return failed(q) ? <p className="p-6 text-bad">{failed(q)}</p> : <Loading />;
  if (state.stop) return <StopScreen kind={state.stop.kind} me={me} />;

  const go = (to: number) => {
    setMessage(undefined);
    window.scrollTo({ top: 0 });
    if (to >= steps.length) return setStage("summary");
    setStage("talk");
    setWhere(keyOf(steps[Math.max(0, to)]));
  };
  const show = (to: Stage) => {
    setMessage(undefined);
    window.scrollTo({ top: 0 });
    setStage(to);
  };

  async function save(question: Question, value: unknown): Promise<boolean> {
    setMessage(undefined);
    setSaving(true);
    try {
      const res = await answer.mutateAsync({ questionId: question.questionId, data: { value } });
      if (res.status === 200) {
        queryClient.setQueryData(getGetQuestionnaireQueryKey(), res);
        // A choice picked by touch replaces the words an earlier spoken answer came from.
        if (profile.said[question.questionId]) void queryClient.invalidateQueries({ queryKey: PROFILE_KEY });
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
    setMessage(res && "error" in res.data ? res.data.error : en ? "The questionnaire didn't finish. Please try again." : "प्रश्नावली पूरी नहीं हुई। फिर कोशिश करें।");
    setStage("summary");
  }

  const leave = (to: string) => {
    void queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() });
    navigate(to);
  };
  // If the step the patient was on has gone (its question no longer applies), they stay at the same place in the order.
  const here = steps.findIndex((s) => keyOf(s) === where);
  const at = here >= 0 ? here : Math.min(lastAt.current, Math.max(0, steps.length - 1));
  lastAt.current = at;
  const step = steps[at];
  /** Where the conversation was, to come back to from the profile. */
  const back = (to: Stage | null) => {
    setReturnTo(null);
    show(to ?? (state.done ? "profile" : "talk"));
  };
  const openPart = (id: MomentId, from: Stage) => {
    const to = steps.findIndex((s) => s.kind === "part" && s.id === id);
    if (to < 0) return;
    setReturnTo(from);
    go(to);
  };

  if (stage === "preparing") return <Preparing en={en} done={!!state.done} onReady={() => setStage("picture")} />;
  if (stage === "picture") return <FirstPicture lang={lang} name={firstName} state={state} profile={profile} onTests={() => leave("/movement-tests")} onLater={() => leave("/")} />;

  if (stage === "reminders") {
    return (
      <Reminders
        en={en}
        name={firstName}
        onBack={() => show("summary")}
        onChoose={async (on) => {
          savePermission("notifications", on ? await askBrowser("notifications") : "off");
          void prepare();
        }}
      />
    );
  }

  if (stage === "use") return <HowUsed lang={lang} state={state} profile={profile} onBack={() => show("profile")} />;

  if (stage === "profile") {
    return (
      <>
        <ProfileView
          lang={lang}
          state={state}
          profile={profile}
          parts={parts}
          age={age}
          saving={saving}
          message={message}
          finishedAll={!!state.done}
          onBack={() => (state.done ? navigate("/account") : show(profileFrom))}
          onUse={() => show("use")}
          onSafety={() => openPart("safety", "profile")}
          onTests={() => leave("/movement-tests")}
          save={save}
        />
      </>
    );
  }

  if (stage === "summary") {
    return (
      <>
        <Understood
          lang={lang}
          state={state}
          profile={profile}
          parts={parts}
          message={message}
          onBack={() => go(steps.length - 1)}
          onPart={(i) => openPart(parts[i]!.moment.id, "summary")}
          onYes={() => {
            // Changing an answer can bring a new question with it (the walking aid, for worst pain of 7 or more).
            const open = unfinished();
            const s = open >= 0 ? steps[open] : undefined;
            if (s?.kind === "part") {
              openPart(s.id, "summary");
              setMessage(en ? "One more thing to ask before we go on." : "आगे बढ़ने से पहले एक बात और पूछनी है।");
            } else show("reminders");
          }}
          onChange={() => (setProfileFrom("summary"), show("profile"))}
        />
      </>
    );
  }

  if (!step) return <Loading />;
  // A part opened to change one thing goes straight back; otherwise the conversation carries on.
  const onNext = () => (returnTo ? back(returnTo) : state.done ? show("profile") : go(at + 1));
  const onBack = () => (returnTo ? back(returnTo) : state.done ? show("profile") : at === 0 ? navigate("/") : go(at - 1));
  const shown = parts;
  const partIndex = (id: MomentId) => shown.findIndex((p) => p.moment.id === id);
  const confirm = confirming && (
    <ConfirmStop
      prompt={confirming.question.prompt}
      en={en}
      onYes={() => {
        const c = confirming;
        setConfirming(undefined);
        void save(c.question, c.value);
      }}
      onNo={() => setConfirming(undefined)}
    />
  );

  if (step.kind === "info") {
    // The bar stays on the part just finished.
    const before = [...steps.slice(0, at)].reverse().find((s) => s.kind === "part") as { id: MomentId } | undefined;
    return (
      <Flow>
        <CvBar parts={shown} index={Math.max(0, before ? partIndex(before.id) : 0)} en={en} onBack={onBack} />
        <InfoPage info={step.info} en={en} name={firstName} />
        <FlowFoot>
          <button type="button" className="nx-pb" onClick={onNext}>
            {en ? "Continue" : "आगे बढ़ें"}
          </button>
        </FlowFoot>
      </Flow>
    );
  }

  if (step.id === "safety") {
    return (
      <>
        <SafetyCheck key="safety" lang={lang} state={state} parts={shown} index={partIndex("safety")} saving={saving} message={message} onBack={onBack} onNext={onNext} save={save} answerFor={answerFor} />
        {confirm}
      </>
    );
  }

  return (
    <>
      <Conversation
        key={step.id}
        lang={lang}
        state={state}
        profile={profile}
        parts={shown}
        index={partIndex(step.id)}
        age={age}
        saving={saving}
        message={message}
        first={at === 0}
        onBack={onBack}
        onNext={onNext}
        onProfile={() => (setProfileFrom("talk"), show("profile"))}
        save={save}
      />
      {confirm}
    </>
  );
}

const keyOf = (s: Step | undefined): string | null => (!s ? null : s.kind === "part" ? `part:${s.id}` : `info:${s.info}`);

/** The six parts in order, with the short pages in between ("The QI Spine way", "You have already tried", "You are not alone"). */
function stepsFor(parts: Part[], answers: Record<string, unknown>): Step[] {
  const steps: Step[] = [];
  const tried = answers["6.5"];
  for (const p of parts) {
    steps.push({ kind: "part", id: p.moment.id });
    if (p.moment.id === "day") steps.push({ kind: "info", info: "way" });
    // "You have already tried": for someone who has tried anything for this before (6.5, "What have you already tried?").
    if (p.moment.id === "health" && Array.isArray(tried) && tried.some((t) => t !== "Nothing yet")) steps.push({ kind: "info", info: "tried" });
    if (p.moment.id === "about") steps.push({ kind: "info", info: "stats" });
  }
  return steps;
}

function InfoPage({ info, en, name }: { info: Info; en: boolean; name: string }) {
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

/** One check before an answer that pauses Kynex. "No" leaves the answer as it was. */
export function ConfirmStop({ prompt, en, onYes, onNo }: { prompt: string; en: boolean; onYes: () => void; onNo: () => void }) {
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

export function StopScreen({ kind, me }: { kind: string; me: Me }) {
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
