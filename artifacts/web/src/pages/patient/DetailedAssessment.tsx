import { getListAppointmentsQueryKey, useListAppointments, type Me } from "@kynex/api-client-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { ElseRow, ManyRow, Mark, OneRow, RoundBar, RoundList } from "../../components/detailed/parts.tsx";
import { FinishLater } from "../../components/FinishLater.tsx";
import { useAssistant } from "../../components/next/Assistant.tsx";
import { KynexAI } from "../../components/next/KynexAI.tsx";
import { NIco } from "../../components/next/NIco.tsx";
import { PainSlider } from "../../components/next/PainSlider.tsx";
import { ScanSheets } from "../../components/Scans.tsx";
import { KynexLine, useCalm } from "../../components/signup/parts.tsx";
import { Message, Page12, SwitchWay } from "../../components/signup12/parts.tsx";
import { Loading } from "../../components/ui.tsx";
import { DETAILED_KEY, fetchDetailed, isOwn, saidDetailed, saveDetailed, type Detailed, type DQ, type Own } from "../../lib/detailed/api.ts";
import { backFrom, doneCount, firstOpenIn, forward, opensAt, partNow, type Where } from "../../lib/detailed/flow.ts";
import { aloudD, askD, choicesOf, hintD, howD, keptAs, keptLine, labelsD, optD, partDone, partOf, questionsIn, startPart, T } from "../../lib/detailed/words.ts";
import { ok } from "../../lib/api.ts";
import { CENTRE_VISIT, fetchJourney, JOURNEY_KEY } from "../../lib/centres/api.ts";
import { addDays, dateText, timeText, todayDay } from "../../lib/format.ts";
import { WRITE_OWN } from "../../lib/goals.ts";
import { useLang } from "../../lib/lang.ts";
import { fetchScans, offerText, scansNotNow, SCANS_KEY } from "../../lib/scans.ts";
import { LATER_KEY } from "../../lib/signup12/api.ts";
import { T as T12, type Lang } from "../../lib/signup12/words.ts";
import { moveOnFrom, safetyButton } from "../../lib/signup-flow.ts";
import { testsState } from "../../lib/signup/tests.ts";
import { signupVoice, tellVoice, type SignupHeard } from "../../lib/signup/voice.ts";
import { useSeenLast } from "../../lib/use-seen-last.ts";
import { useTapPause } from "../../lib/use-tap-pause.ts";

/** A number said aloud moves the slider, and the patient sees it there before the next question comes up. */
const SEE_IT_MS = 900;

/** The way chosen at sign-up is kept here, and can be changed here. */
const WAY_KEY = "kynex.signup.way";
type Way = "talk" | "tap";
function savedWay(): Way {
  try {
    return localStorage.getItem(WAY_KEY) === "talk" ? "talk" : "tap";
  } catch {
    return "tap";
  }
}
type Foot = (main?: ReactNode) => ReactNode;
const SCAN_WORDS = /x-?ray|mri|\bct\b|blood/i;

/**
 * THE DETAILED ASSESSMENT (approved by the project head on 26 Dec 2026: "Build as drawn"), after the 12 sign-up
 * questions: 22 questions in four short parts, by tapping or by talking, in the round style (D-194).
 *
 * It opens on the list of parts, then asks one question at a time. After each part the patient can carry on or finish
 * later, and it opens again at the next question. The answers are the same ones Home's question of the day fills in
 * (one list, two ways in), so nothing is asked twice. It ends with what happens next: the centre visit, or, for
 * someone looked after through the app only, the short movement test and a video call.
 *
 * The safety question is answered on the screen, line by line, and never taken from what was said. No algorithm:
 * nothing here names a condition, a score or a number of weeks, and nothing is blocked.
 */
export function DetailedPage({ me }: { me: Me }) {
  useCalm();
  const qc = useQueryClient();
  const [, navigate] = useLocation();
  const [lang] = useLang();
  const en = lang === "en";
  const ai = useAssistant();
  const q = useQuery({ queryKey: DETAILED_KEY, queryFn: fetchDetailed });
  const state = q.data;

  const [way, setWayState] = useState<Way>(savedWay);
  const [at, setAt] = useState<Where | null>(null);
  /** The part on the screen was already finished: the patient is looking through it, or changing an answer. */
  const [again, setAgain] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string>();
  /** The last thing the patient said, and which answers were kept from it. */
  const [turn, setTurn] = useState<{ said: string; ack: string; kept: string[] } | null>(null);
  const [kept, setKept] = useState<Way | null>(null);
  /** Where to go once the reports have been offered. */
  const [offer, setOffer] = useState<Where | null>(null);
  const fromVoice = useRef(false);
  const safetyLine = useRef<string | null>(null);
  /** Lines ticked and not yet sent: an answer said aloud joins them instead of replacing them. */
  const draft = useRef<(string | Own)[]>([]);
  /** Where the pain slider stands, for the question it belongs to. Not saved until Next, or until it was said aloud. */
  const [slid, setSlid] = useState<{ id: string; n: number } | null>(null);
  useTapPause(`${way}:${at}:${offer}`);

  useEffect(() => {
    if (at === null && state) setAt(opensAt(state));
  }, [state]); // eslint-disable-line react-hooks/exhaustive-deps

  const cur = state && at ? state.questions.find((x) => x.id === at) : undefined;
  const voiceOn = ai.state === "listening" || ai.state === "waiting" || ai.state === "speaking" || ai.state === "connecting";
  const canTalk = ai.available && ai.state !== "nomic";
  const talking = way === "talk" && canTalk;
  const live = !!state && state.open && !offer && !!cur;
  const breakAt = typeof at === "string" && at.startsWith("break") ? Number(at.slice(5)) : 0;
  const put = (s: Detailed) => {
    qc.setQueryData(DETAILED_KEY, s);
    void qc.invalidateQueries({ queryKey: LATER_KEY });
  };
  const top = () => window.scrollTo({ top: 0 });
  const go = (to: Where) => {
    setMessage(undefined);
    setTurn(null);
    draft.current = [];
    top();
    setAt(to);
  };
  const setWay = (w: Way) => {
    setWayState(w);
    try {
      localStorage.setItem(WAY_KEY, w);
    } catch {
      /* private mode: asked again next time */
    }
  };
  const startMic = () => {
    if (ai.available && !voiceOn) void ai.start();
  };

  /** Scans or tests were just named: the reports can be added straight away, in the steps approved on 24 Dec 2026. */
  async function offersReports(id: string, value: unknown): Promise<boolean> {
    if (id !== "6.1" || !Array.isArray(value) || !value.some((v) => SCAN_WORDS.test(String(v)))) return false;
    try {
      const scans = await qc.fetchQuery({ queryKey: SCANS_KEY, queryFn: fetchScans, staleTime: 0 });
      return !!scans.offer;
    } catch {
      return false; // Home offers it instead.
    }
  }

  /** The patient's own words, handed over by the voice: understood on the server, saved, and the screen moves on. */
  async function said(text: string, heard?: string): Promise<SignupHeard> {
    const none = (note: string): SignupHeard => ({ ok: false, understood: [], not_sure: null, next_question: null, note });
    if (!state || !cur) return none("No question is on the screen now.");
    if (cur.safety) return none("This is a safety question. Read the line being asked exactly as written, and press the Yes or No button only on a clear yes or no. Never infer an answer. None of these is pressed by the patient's own hand.");
    let res;
    try {
      const ticked = draft.current.filter((v) => !isOwn(v) || v.other.trim());
      if (ticked.length && !talking) await saveDetailed(cur.id, ticked);
      res = await saidDetailed(text, lang, cur.id, labelsD(cur, state.age, lang));
    } catch {
      return none("The Kynex server could not be reached. Ask the patient to tap the answer on the screen.");
    }
    const s = res.state;
    const got = res.heard.keys.length > 0;
    const shown = heard && heard.trim().length >= text.length * 0.6 ? heard.trim() : text;
    const answered = res.heard.keys.includes(cur.id);
    put(s);
    const next = answered ? forward(s, cur.id, again) : cur.id;
    fromVoice.current = true;
    if (answered && (await offersReports(cur.id, s.answers[cur.id]))) {
      setOffer(next);
      return { ok: true, understood: [cur.prompt], not_sure: null, next_question: null, note: "The screen now offers to add the reports. Ask, in a few words, whether they would like to, and press Add a report or Not now with tap as they choose." };
    }
    draft.current = [];
    const onward = () => {
      setTurn({ said: shown, ack: res.heard.ack, kept: res.heard.keys });
      setAt((c) => moveOnFrom(c, cur.id, next));
    };
    const told = s.answers[cur.id];
    if (answered && cur.kind === "number" && typeof told === "number") {
      setSlid({ id: cur.id, n: told });
      setBusy(true);
      // Kynex waits here too: it only hears the next question once that question is on the screen.
      await new Promise((r) => window.setTimeout(r, SEE_IT_MS));
      setBusy(false);
    }
    onward();
    const nextQ = s.questions.find((x) => x.id === next);
    return {
      ok: got,
      understood: res.heard.keys.map((k) => s.questions.find((x) => x.id === k)?.prompt ?? k),
      not_sure: null,
      next_question: !nextQ || nextQ.safety ? null : aloudD(nextQ.id, nextQ.prompt, lang),
      note: !got
        ? "Nothing could be saved from those words. Ask the same question again in a few words, or suggest answering on the screen."
        : nextQ?.safety
          ? "The next question is a safety question: wait for the screen's message, then read each line exactly as written and wait for a clear yes or no."
          : !nextQ
            ? "This part is finished. Wait for the screen's message."
            : "",
    };
  }
  const saidRef = useRef(said);
  saidRef.current = said;

  // The join with Kynex's voice (lib/signup/voice.ts), the same one the sign-up questions use.
  useEffect(() => {
    if (!live || !state || !cur) {
      signupVoice.current = null;
      return;
    }
    const part = state.parts[cur.part - 1]!;
    signupVoice.current = {
      said: (text, heard) => saidRef.current(text, heard),
      now: () => ({
        moment: cur.safety ? "Safety check" : `Detailed assessment, part ${cur.part} of 4`,
        question: cur.safety ? (safetyLine.current ?? askD(cur.id, cur.prompt, lang)) : aloudD(cur.id, cur.prompt, lang),
        answered: part.ids.filter((id) => state.answers[id] !== undefined).map((id) => state.questions.find((x) => x.id === id)!.prompt),
        still_to_ask: part.ids.filter((id) => state.answers[id] === undefined).map((id) => state.questions.find((x) => x.id === id)!.prompt),
        safety: cur.safety,
        kind: talking ? "talk" : "tap",
      }),
    };
    // On this computer only, so the talk way can be walked through by a script exactly as the voice drives it.
    if (/^(localhost|127\.0\.0\.1)$/.test(window.location.hostname)) (window as unknown as { __kynexSignupVoice?: typeof signupVoice }).__kynexSignupVoice = signupVoice;
  });
  useEffect(
    () => () => {
      signupVoice.current = null;
    },
    [],
  );

  // If the microphone is on, Kynex is told what to say whenever the screen moves.
  const told = useRef<string | null>(null);
  useEffect(() => {
    const key = `${at}:${offer}:${talking}`;
    const changed = told.current !== key;
    told.current = key;
    if (!voiceOn || !changed || !state || !at || !talking) return;
    const byVoice = fromVoice.current;
    fromVoice.current = false;
    if (offer) return byVoice ? undefined : tellVoice(ai, "[screen] The screen offers to add the reports. Ask, in a few words, whether they would like to, and press Add a report or Not now with tap as they choose.");
    if (breakAt) return tellVoice(ai, `[screen] Part ${breakAt} of the detailed assessment is done. Say thank you, ask whether to carry on now or finish later, and wait. Press the button they choose with tap.`);
    if (at === "end") return tellVoice(ai, "[screen] The detailed assessment is finished. Say thank you, read out what happens next as the screen has it, and wait. Press a button only when they ask for it.");
    if (!cur || cur.safety || byVoice) return;
    tellVoice(ai, `[screen] The detailed assessment has moved on. Ask this, once, then wait: "${aloudD(cur.id, cur.prompt, lang)}"`);
  }, [at, offer, talking, voiceOn]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!state || at === null) return q.isError ? <p className="p-6 text-bad">{(q.error as Error).message}</p> : <Loading />;
  if (!state.open) {
    return (
      <Page12 round top={null} foot={<Link href="/" className="nx-pb">{T.home[lang]}</Link>}>
        <h1 className="nx-q mt-6">{en ? "This opens once your sign-up is finished." : "यह आपका sign-up पूरा होने के बाद खुलेगा।"}</h1>
        <KynexAI lang={lang} />
      </Page12>
    );
  }

  const change = (to: Way) => {
    setWay(to);
    setKept(to);
    setTurn(null);
    if (to === "talk") startMic();
  };
  const switcher = <SwitchWay to={talking ? "tap" : "talk"} lang={lang} onClick={() => change(talking ? "tap" : "talk")} />;
  const foot: Foot = (main) => (
    <>
      {main}
      {switcher}
    </>
  );
  // Talking was asked for and the microphone is not there: the screen way carries on, and the page says so plainly.
  const noMic = way === "talk" && !canTalk && (
    <p className="nx-s12-kept off" role="status">
      <NIco name="wave" />
      <span>
        {en ? "Kynex cannot use the microphone right now, so we will use the screen. " : "Kynex अभी माइक इस्तेमाल नहीं कर पा रहा, इसलिए हम स्क्रीन पर करेंगे। "}
        <Link href="/permissions" className="underline">{en ? "How to turn it on" : "माइक कैसे चालू करें"}</Link>
      </span>
    </p>
  );
  const keptLineTop = kept && kept === (talking ? "talk" : "tap") && (
    <p className="nx-s12-kept">
      <NIco name="check" />
      {kept === "tap" ? (en ? "You are now answering on the screen. Your answers so far are kept." : "अब आप स्क्रीन पर जवाब दे रहे हैं। अब तक के जवाब सेव हैं।") : en ? "You are now talking to Kynex. Your answers so far are kept." : "अब आप Kynex से बात कर रहे हैं। अब तक के जवाब सेव हैं।"}
    </p>
  );
  const partsBar = (onBack: () => void) => <RoundBar fill={state.parts.map((p) => (p.done ? 1 : 0))} label={en ? `${doneCount(state)} of 4 done` : `4 में से ${doneCount(state)} पूरे`} what={T.yours[lang]} en={en} onBack={onBack} />;
  const openPart = (n: number) => {
    setAgain(state.parts[n - 1]!.done);
    if (talking) startMic();
    go(firstOpenIn(state, n));
  };
  const partRows = (
    <RoundList label={T.yours[lang]}>
      {state.parts.map((p) => (
        <button key={p.n} type="button" className={`nx-s12-opt ${p.done ? "on" : ""}`} onClick={() => openPart(p.n)}>
          <span>
            {partOf(p.n, lang)}
            <small>{p.done ? T.done[lang] : questionsIn(p.ids.length, lang)}</small>
          </span>
          <Mark />
        </button>
      ))}
    </RoundList>
  );
  const nowPart = partNow(state);

  // Reports: the steps approved on 24 Dec 2026, straight after "any scans or tests".
  if (offer) {
    return (
      <Reports
        lang={lang}
        top={partsBar(() => setOffer(null))}
        onDone={() => {
          const to = offer;
          setOffer(null);
          go(to);
        }}
      />
    );
  }

  if (at === "overview" || (breakAt && nowPart)) {
    const n = nowPart?.n ?? 1;
    const partBegun = !!nowPart && nowPart.ids.some((id) => state.answers[id] !== undefined);
    const main = (
      <button type="button" className="nx-pb" onClick={() => (nowPart ? openPart(n) : go("end"))}>
        {nowPart ? startPart(n, partBegun && !breakAt, lang) : en ? "Continue" : "आगे बढ़ें"}
      </button>
    );
    return (
      <Page12
        round
        top={partsBar(() => (breakAt ? go("overview") : navigate("/")))}
        foot={
          breakAt ? (
            <>
              {main}
              <button type="button" className="nx-sb" onClick={() => navigate("/")}>
                {T.finishLater[lang]}
              </button>
            </>
          ) : (
            foot(main)
          )
        }
      >
        {noMic}
        <KynexLine topic="" text={breakAt ? partDone(breakAt, lang) : T.yours[lang]} sub={(breakAt ? T.carryOn : T.fourParts)[lang]} />
        <div className="mt-4">{partRows}</div>
        <KynexAI lang={lang} />
      </Page12>
    );
  }

  if (at === "end" || !cur) return <End me={me} state={state} lang={lang} top={partsBar(() => go("overview"))} onGo={navigate} />;

  const part = state.parts[cur.part - 1]!;
  const n = part.ids.indexOf(cur.id) + 1;
  const topic = en ? `${partOf(cur.part, lang)} · ${n} of ${part.ids.length}` : `${partOf(cur.part, lang)} · ${n} / ${part.ids.length}`;
  const head = (
    <>
      <RoundBar fill={part.ids.map((id) => (id === cur.id ? 0.5 : state.answers[id] !== undefined ? 1 : 0))} label={en ? `Part ${cur.part} of 4` : `Part ${cur.part} / 4`} what={partOf(cur.part, lang)} en={en} onBack={() => go(backFrom(state, cur.id))} />
      <FinishLater en={en} />
      {keptLineTop}
      {noMic}
    </>
  );
  /** Saves, then moves on: only from the question that was answered, and only once. */
  const save = async (value: unknown) => {
    setMessage(undefined);
    setBusy(true);
    try {
      const s = await saveDetailed(cur.id, value);
      const next = forward(s, cur.id, again);
      const reports = await offersReports(cur.id, value);
      put(s);
      setTurn(null);
      draft.current = [];
      top();
      if (reports) setOffer(next);
      else setAt((c) => moveOnFrom(c, cur.id, next));
    } catch (e) {
      setMessage(en ? (e as Error).message : T12.cantReach.hi);
    } finally {
      setBusy(false);
    }
  };
  const text = askD(cur.id, cur.prompt, lang);
  // Pain, 0 to 10: the same slider and the same Next on both ways. Nothing is chosen until it is moved or a number is said.
  const saved = state.answers[cur.id];
  const pain = cur.kind !== "number" ? null : slid?.id === cur.id ? slid.n : typeof saved === "number" ? saved : null;
  const slider = cur.kind === "number" && (
    <div className="nx-g rl-pain mt-4">
      <PainSlider value={pain} onChange={(n) => setSlid({ id: cur.id, n })} lang={lang} label={text} disabled={busy} />
    </div>
  );
  const painNext = cur.kind === "number" && (
    <button type="button" className="nx-pb" disabled={busy || pain === null} onClick={() => void save(pain)}>
      {T12.next[lang]}
    </button>
  );

  if (cur.safety) {
    return (
      <Safety
        key={`${cur.id}:${talking}`}
        q={cur}
        value={state.answers[cur.id]}
        talking={talking}
        lang={lang}
        busy={busy}
        top={head}
        topic={topic}
        text={text}
        message={message}
        foot={foot}
        voiceOn={voiceOn}
        onLine={(line, first) => {
          safetyLine.current = line;
          if (!voiceOn || !talking) return;
          if (line) tellVoice(ai, `[screen] Safety check. Ask exactly this, once, then wait for a clear yes or no and press the Yes or No button: "${first ? `${text} ` : ""}${line}"`);
          else tellVoice(ai, "[screen] Every line of this safety question is answered. Say thank you in a few words; the patient presses Continue.");
        }}
        onSave={(v) => void save(v)}
      />
    );
  }

  // Talking: what was heard, the answers kept from it, and Kynex's next question. Nothing else is on the screen.
  if (talking) {
    const ask = aloudD(cur.id, cur.prompt, lang);
    const keptNow = (turn?.kept ?? []).map((id) => state.questions.find((x) => x.id === id)).filter((x): x is DQ => !!x);
    const hearing = !!ai.heard && voiceOn;
    return (
      <Page12 round top={head} foot={foot(painNext)}>
        <KynexLine topic={topic} text={turn ? `${turn.ack} ${ask}` : ask} />
        <div className="nx-g nx-heardc" aria-live="polite">
          <small>{hearing ? (en ? "You are saying" : "आप कह रहे हैं") : turn ? (en ? "You said" : "आपने कहा") : voiceOn ? (en ? "Kynex is listening" : "Kynex सुन रहा है") : en ? "To answer by talking" : "बोलकर जवाब देने के लिए"}</small>
          {hearing ? `“${ai.heard}”` : turn ? `“${turn.said}”` : <span className="text-ink-soft">{voiceOn ? hintD(cur, state.age, lang) : en ? "Tap the round Kynex button, then speak." : "गोल Kynex बटन दबाइए, फिर बोलिए।"}</span>}
        </div>
        {keptNow.length > 0 && !hearing ? (
          <>
            <p className="rl-lab">{keptLine(keptNow.length, lang)}</p>
            <RoundList>
              {keptNow.map((x) => (
                <div key={x.id} className="nx-s12-opt on">
                  <span>{keptAs(x, state.answers[x.id], lang)}</span>
                  <Mark />
                </div>
              ))}
            </RoundList>
          </>
        ) : (
          (turn || hearing) && <p className="nx-or">{hintD(cur, state.age, lang)}</p>
        )}
        {slider}
        <Message>{message}</Message>
        <KynexAI lang={lang} />
      </Page12>
    );
  }

  if (cur.kind === "number") {
    return (
      <Page12 round top={head} foot={foot(painNext)}>
        <KynexLine topic={topic} text={text} />
        {slider}
        <Message>{message}</Message>
        <KynexAI lang={lang} />
      </Page12>
    );
  }

  return (
    <Ask
      key={cur.id}
      q={cur}
      age={state.age}
      value={state.answers[cur.id]}
      lang={lang}
      busy={busy}
      top={head}
      topic={topic}
      text={text}
      message={message}
      foot={foot}
      onMic={canTalk ? startMic : undefined}
      onDraft={(d) => {
        draft.current = d;
      }}
      onSave={(v) => void save(v)}
      onSkip={() => go(forward(state, cur.id, again))}
    />
  );
}

/** One question on the screen, in the round style. */
function Ask({ q, age, value, lang, busy, top, topic, text, message, foot, onMic, onDraft, onSave, onSkip }: { q: DQ; age: number | null; value: unknown; lang: Lang; busy: boolean; top: ReactNode; topic: string; text: string; message?: string; foot: Foot; onMic?: () => void; onDraft: (d: (string | Own)[]) => void; onSave: (v: unknown) => void; onSkip: () => void }) {
  const goal = q.kind === "goal" ? (value as { choice?: string; text?: string } | undefined) : undefined;
  const had: (string | Own)[] = goal ? (goal.choice === WRITE_OWN ? [{ other: goal.text ?? "" }] : goal.choice ? [goal.choice] : []) : Array.isArray(value) ? (value as (string | Own)[]) : value === undefined ? [] : [value as string | Own];
  const choices = choicesOf(q, age);
  const [picked, setPicked] = useState<string[]>(had.filter((v): v is string => typeof v === "string" && (choices.includes(v) || v === q.none)));
  /** "Something else": null while closed. */
  const [own, setOwn] = useState<string | null>(had.find(isOwn)?.other ?? null);
  const many = q.kind === "many";
  const mine = own?.trim() ? [{ other: own.trim() }] : [];
  const all = [...picked, ...mine];
  useEffect(() => {
    if (many) onDraft(all);
  }, [picked, own]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = (o: string) => {
    if (o === q.none) {
      setOwn(null);
      return setPicked(picked.includes(o) ? [] : [o]);
    }
    const rest = picked.filter((p) => p !== q.none);
    setPicked(rest.includes(o) ? rest.filter((p) => p !== o) : [...rest, o]);
  };
  const send = () => {
    if (many) return onSave(all);
    if (mine[0]) onSave(q.kind === "goal" ? { choice: WRITE_OWN, text: mine[0].other } : mine[0]);
    else onSkip();
  };
  const pickOne = (o: string) => {
    setPicked([o]);
    setOwn(null);
    onSave(q.kind === "goal" ? { choice: o } : o);
  };
  // "Choose one" moves on by itself. Next is there for the patient's own words, and to pass an answer already given.
  const next = (many || own !== null || value !== undefined) && (
    <button type="button" className="nx-pb" disabled={busy || (many ? all.length === 0 : own !== null && !mine.length)} onClick={send}>
      {T12.next[lang]}
    </button>
  );
  return (
    <Page12 round top={top} foot={foot(next)}>
      <KynexLine topic={topic} text={text} sub={howD(q, lang) || undefined} />
      <div className="mt-4">
        <RoundList label={text}>
            {choices.map((o) => (many ? <ManyRow key={o} text={optD(q.id, o, lang)} on={picked.includes(o)} busy={busy} onToggle={() => toggle(o)} /> : <OneRow key={o} text={optD(q.id, o, lang)} on={picked.includes(o)} busy={busy} onPick={() => pickOne(o)} />))}
            {(q.other || (q.kind === "goal" && q.options.includes(WRITE_OWN))) && (
              <ElseRow
                label={T.else[lang]}
                hint={T.yourWords[lang]}
                value={own}
                busy={busy}
                micLabel={lang === "en" ? "Say it instead" : "बोलकर बताइए"}
                onMic={onMic}
                onDone={send}
                onChange={(v) => {
                  setOwn(v);
                  if (v !== null) setPicked(many ? picked.filter((p) => p !== q.none) : []);
                }}
              />
            )}
            {q.none && (
              <>
                <i className="gap" aria-hidden />
                <ManyRow text={optD(q.id, q.none, lang)} on={picked.includes(q.none)} busy={busy} onToggle={() => toggle(q.none!)} />
              </>
            )}
        </RoundList>
      </div>
      <Message>{message}</Message>
      <KynexAI lang={lang} />
    </Page12>
  );
}

/**
 * The safety question. On the screen way: choose all that apply, or "None of these". On the talk way each line is asked
 * in turn and answered Yes or No. Either way it is answered on the screen, "None of these" is only ever pressed by
 * hand, and nothing is sent before the last line has been on the screen (lib/signup-flow.ts, rule 3).
 */
function Safety({ q, value, talking, lang, busy, top, topic, text, message, foot, voiceOn, onLine, onSave }: { q: DQ; value: unknown; talking: boolean; lang: Lang; busy: boolean; top: ReactNode; topic: string; text: string; message?: string; foot: Foot; voiceOn: boolean; onLine: (line: string | null, first: boolean) => void; onSave: (v: string[]) => void }) {
  const en = lang === "en";
  const lines = q.options.filter((o) => o !== q.none);
  const had = Array.isArray(value) ? (value as string[]) : null;
  const [picked, setPicked] = useState<string[]>(had ?? []);
  const [yn, setYn] = useState<Record<string, boolean>>(had ? Object.fromEntries(lines.map((l) => [l, had.includes(l)])) : {});
  const { endRef, seen, showRest } = useSeenLast<HTMLSpanElement>();
  const current = talking ? lines.find((l) => yn[l] === undefined) : undefined;
  const curRow = useRef<HTMLDivElement>(null);
  useEffect(() => {
    curRow.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [current]);
  const line = current ? optD(q.id, current, lang) : null;
  useEffect(() => {
    onLine(line, current === lines[0]);
  }, [line, talking, voiceOn]); // eslint-disable-line react-hooks/exhaustive-deps
  const yes = lines.filter((l) => yn[l]);
  const rest = (
    <button type="button" className="nx-pb" onClick={showRest}>
      {en ? "See the rest" : "बाकी देखें"}
    </button>
  );
  const title = <KynexLine topic={topic} text={text} sub={talking ? (en ? "I ask everyone, and I ask each one directly." : "मैं यह सबसे पूछता हूँ, और हर बात सीधे पूछता हूँ।") : howD(q, lang)} />;

  if (talking) {
    return (
      <Page12
        round
        top={top}
        foot={foot(
          safetyButton(seen, 0) === "rest" ? (
            rest
          ) : current ? (
            <button type="button" className="nx-sb" disabled={busy} onClick={() => onSave(yes.length ? yes : [q.none!])}>
              {yes.length ? (en ? "None of the others" : "बाकी में से कुछ नहीं") : T12.none[lang]}
            </button>
          ) : (
            <button type="button" className="nx-pb" disabled={busy} onClick={() => onSave(yes.length ? yes : [q.none!])}>
              {en ? "Continue" : "आगे बढ़ें"}
            </button>
          ),
        )}
      >
        {title}
        <div className="nx-g mt-4 px-4 py-1">
          {lines.map((l) => {
            const v = yn[l];
            const isCur = l === current;
            return (
              <div key={l} ref={isCur ? curRow : undefined} className={`nx-srow ${isCur ? "cur" : v !== undefined ? "done" : ""}`}>
                <span className="rl">
                  {isCur && <small>{en ? "Kynex is asking" : "Kynex पूछ रहा है"}</small>}
                  {optD(q.id, l, lang)}
                </span>
                {isCur ? (
                  <span className="yn">
                    <button type="button" className="nx-cb" disabled={busy} onClick={() => setYn({ ...yn, [l]: true })}>
                      {en ? "Yes" : "हाँ"}
                    </button>
                    <button type="button" className="nx-cb" disabled={busy} onClick={() => setYn({ ...yn, [l]: false })}>
                      {en ? "No" : "नहीं"}
                    </button>
                  </span>
                ) : v !== undefined ? (
                  <button type="button" className={`ans ${v ? "yes" : ""}`} aria-label={`${optD(q.id, l, lang)}: ${v ? (en ? "Yes" : "हाँ") : en ? "No" : "नहीं"}. ${en ? "Change" : "बदलें"}`} disabled={busy} onClick={() => setYn(Object.fromEntries(Object.entries(yn).filter(([k]) => k !== l)))}>
                    <NIco name="check" />
                    {v ? (en ? "Yes" : "हाँ") : en ? "No" : "नहीं"}
                  </button>
                ) : null}
              </div>
            );
          })}
        </div>
        <span ref={endRef} aria-hidden className="block h-px" />
        <p className="nx-or">
          <NIco name="wave" />
          {en ? "Answer each one aloud: yes or no." : "हर एक का जवाब बोलकर दीजिए: हाँ या नहीं।"}
        </p>
        <Message>{message}</Message>
        <KynexAI lang={lang} />
      </Page12>
    );
  }

  const toggle = (o: string) => {
    if (o === q.none) return setPicked(picked.includes(o) ? [] : [o]);
    const others = picked.filter((p) => p !== q.none);
    setPicked(others.includes(o) ? others.filter((p) => p !== o) : [...others, o]);
  };
  return (
    <Page12
      round
      top={top}
      foot={foot(
        !seen ? (
          rest
        ) : (
          <button type="button" className="nx-pb" disabled={busy || picked.length === 0} onClick={() => onSave(picked)}>
            {T12.next[lang]}
          </button>
        ),
      )}
    >
      {title}
      <div className="mt-4">
        <RoundList label={text}>
          {lines.map((o) => (
            <ManyRow key={o} text={optD(q.id, o, lang)} on={picked.includes(o)} busy={busy} onToggle={() => toggle(o)} />
          ))}
          <span ref={endRef} aria-hidden className="block" />
          <i className="gap" aria-hidden />
          <ManyRow text={optD(q.id, q.none!, lang)} on={picked.includes(q.none!)} busy={busy} onToggle={() => toggle(q.none!)} />
        </RoundList>
      </div>
      <Message>{message}</Message>
      <KynexAI lang={lang} />
    </Page12>
  );
}

/** "Would you like to add your MRI report?" The steps themselves are the ones Home uses (components/Scans.tsx). */
function Reports({ lang, top, onDone }: { lang: Lang; top: ReactNode; onDone: () => void }) {
  const en = lang === "en";
  const qc = useQueryClient();
  const scans = useQuery({ queryKey: SCANS_KEY, queryFn: fetchScans, staleTime: 60_000, retry: 0 }).data;
  const [open, setOpen] = useState(false);
  // The words stay as they were asked, also once a report is in and the offer is over.
  const [had] = useState(scans?.offer ?? null);
  const mine = (scans?.reports.length ?? 0) > 0;
  const notNow = () => {
    // Home does not offer the same reports again. If this cannot be saved, the only loss is that it does.
    void scansNotNow().then((s) => qc.setQueryData(SCANS_KEY, s), () => {});
    onDone();
  };
  return (
    <Page12
      round
      top={top}
      foot={
        <>
          <button type="button" className="nx-pb" onClick={() => (mine ? onDone() : setOpen(true))}>
            {!mine && <NIco name="file" />}
            {mine ? (en ? "Continue" : "आगे बढ़ें") : en ? "Add a report" : "रिपोर्ट जोड़ें"}
          </button>
          <button type="button" className="nx-sb" onClick={() => (mine ? setOpen(true) : notNow())}>
            {mine ? (en ? "Add another" : "एक और जोड़ें") : en ? "Not now" : "अभी नहीं"}
          </button>
        </>
      }
    >
      <KynexLine topic="" text={mine ? (en ? "Your report is added. Thank you." : "आपकी रिपोर्ट जुड़ गई है। शुक्रिया।") : had ? offerText(had, lang) : ""} sub={en ? "Your physio can then read them before your next session." : "फिर आपके फ़िज़ियो अगले सेशन से पहले इन्हें पढ़ सकते हैं।"} />
      {open && scans && <ScanSheets scans={scans} lang={lang} open={{ step: "add" }} onClose={() => setOpen(false)} />}
      <KynexAI lang={lang} />
    </Page12>
  );
}

/**
 * "That is everything", and what happens next: a visit to the centre, or the movement test and a video call.
 *
 * "Book my visit" is only for a patient who goes to a QI Spine centre (project head, 26 Dec 2026: "It cannot show up for
 * everybody"). Everyone else does the movement test, then goes Home. The server says which (`journey`). Once a visit is
 * booked, this page shows it instead of offering to book.
 */
function End({ me, state, lang, top, onGo }: { me: Me; state: Detailed; lang: Lang; top: ReactNode; onGo: (to: string) => void }) {
  const en = lang === "en";
  const app = state.journey === "app";
  const tested = testsState() !== "none";
  const days = { from: todayDay(), to: addDays(todayDay(), 60) };
  const visitsQ = useListAppointments(days, { query: { queryKey: getListAppointmentsQueryKey(days), enabled: !app } });
  const visits = ok(visitsQ)?.appointments ?? [];
  // A visit in person that is still to come. One with a meeting link is a video call.
  const booked = visits.filter((a) => (a.status === "booked" || a.status === "confirmed") && !a.meetingLink && new Date(a.endsAt).getTime() > Date.now()).sort((a, b) => a.startsAt.localeCompare(b.startsAt))[0];
  // A visit booked at the centre itself (lib/centres/api.ts) comes first, with the centre's name.
  const atCentre = useQuery({ queryKey: JOURNEY_KEY, queryFn: fetchJourney, enabled: !app }).data?.visit ?? null;
  const visit = atCentre ?? booked;
  const name = me.displayName.split(/\s+/)[0] ?? "";
  const rows: { t: string; s: string; on?: boolean }[] = app
    ? [
        { t: en ? "Your answers are saved" : "आपके जवाब सेव हैं", s: en ? "Your physio can read them" : "आपके फ़िज़ियो इन्हें पढ़ सकते हैं", on: true },
        { t: en ? "A short movement test" : "एक छोटा movement test", s: en ? "With your camera, about 2 minutes" : "आपके कैमरे से, लगभग 2 मिनट", on: tested },
        { t: en ? "A video call with your physio" : "आपके फ़िज़ियो के साथ video call", s: en ? "They go through your answers with you" : "वे आपके साथ आपके जवाब देखेंगे" },
      ]
    : [
        { t: en ? "Your answers are saved" : "आपके जवाब सेव हैं", s: en ? "Your physio can read them before you meet" : "मिलने से पहले आपके फ़िज़ियो इन्हें पढ़ सकते हैं", on: true },
        ...(visit ? [{ t: en ? "Your visit is booked" : "आपकी विज़िट बुक है", s: `${dateText(visit.startsAt, lang)}, ${timeText(visit.startsAt, lang, true)}${atCentre ? ` · ${en ? atCentre.centre.name : atCentre.centre.nameHi}` : ""}`, on: true }] : []),
        { t: visit ? (en ? "At your visit" : "विज़िट पर") : en ? "Your visit to the centre" : "सेंटर पर आपकी विज़िट", s: en ? "Your physio checks how you move, your strength and your reflexes" : "आपके फ़िज़ियो देखेंगे कि आप कैसे चलते-फिरते हैं, आपकी ताकत और reflexes" },
      ];
  const main = !app ? { to: atCentre || !booked ? CENTRE_VISIT : "/visits", text: visit ? (en ? "See my visit" : "मेरी विज़िट देखें") : en ? "Book my visit" : "मेरी विज़िट बुक करें" } : tested ? null : { to: "/movement-tests", text: en ? "Do the movement test" : "Movement test कीजिए" };
  return (
    <Page12
      round
      top={top}
      foot={
        <>
          {main && (
            <button type="button" className="nx-pb" onClick={() => onGo(main.to)}>
              {main.text}
            </button>
          )}
          <button type="button" className={main ? "nx-sb" : "nx-pb"} onClick={() => onGo("/")}>
            {T.home[lang]}
          </button>
        </>
      }
    >
      <KynexLine topic="" text={en ? `Thank you, ${name}. That is everything.` : `शुक्रिया, ${name}। सब पूरा हो गया।`} sub={T.next[lang]} />
      <div className="mt-4">
        <RoundList>
          {rows.map((r) => (
            <div key={r.t} className={`nx-s12-opt ${r.on ? "on" : ""}`}>
              <span>
                {r.t}
                <small>{r.s}</small>
              </span>
              <Mark />
            </div>
          ))}
        </RoundList>
      </div>
      <KynexAI lang={lang} />
    </Page12>
  );
}
