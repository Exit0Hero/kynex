import { getVideoExercise } from "@kynex/motion";
import { getGetTodayQueryKey, getListMySessionsQueryKey, reportSymptom, useGetToday, useListMySessions, type Me, type Plan, type SessionRow } from "@kynex/api-client-react";
import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { OfferCard } from "../components/Booking.tsx";
import { PlanSheet } from "../components/PlanSheet.tsx";
import { KynexAsks } from "../components/Scans.tsx";
import { QuickBook } from "../components/next/QuickBook.tsx";
import type { KynexPrompt } from "../components/next/KynexAI.tsx";
import { NIco } from "../components/next/NIco.tsx";
import { askDue, AskReminders } from "../components/notify/AskReminders.tsx";
import { WhatsNewPopUp } from "../components/notify/WhatsNewPopUp.tsx";
import { useAssistant } from "../components/next/Assistant.tsx";
import { Shell } from "../components/Shell.tsx";
import { Badge, Loading } from "../components/ui.tsx";
import { failed, must, ok } from "../lib/api.ts";
import { CENTRE_VISIT, visitPath } from "../lib/centres/api.ts";
import { useJourney } from "../lib/centres/use-journey.ts";
import { useDetailed } from "../lib/detailed/api.ts";
import { useLang } from "../lib/lang.ts";
import { HOME_PICTURE } from "../lib/pictures.ts";
import { greetOn } from "../lib/prefs.ts";
import { useNotifySettings } from "../lib/notify.ts";
import { doneSessions, painSeries } from "../lib/progress.ts";
import { useWide } from "../lib/use-wide.ts";
import { useWhatsNewOnHome } from "../lib/whats-new.ts";

/** Set when a session has just been finished, so Home's Kynex offers a booking once (see SessionPlayer). */
export const JUST_FINISHED_KEY = "kynex-just-finished";

/**
 * Home (next look, version 3.2, approved 11 Dec 2026): the recovery plan's week, today's session as one
 * picture card with one Start button, two actions (talk to your physio, report extreme pain) and the pain
 * level. Nothing else: no question card, no check-in, no feed.
 */
export function PatientHome({ me }: { me: Me }) {
  const [lang] = useLang();
  const q = useGetToday({ query: { queryKey: getGetTodayQueryKey() } });
  const t = ok(q);
  const sessionsQ = useListMySessions({ query: { queryKey: getListMySessionsQueryKey() } });
  const sessions = ok(sessionsQ)?.sessions;
  const [sheet, setSheet] = useState<null | "physio" | "sos">(null);
  const journey = useJourney();
  const en = lang === "en";

  const hour = new Date().getHours();
  const greeting = en ? (hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening") : "नमस्ते";
  const firstName = me.displayName.split(/\s+/)[0] ?? me.displayName;
  const dateLine = new Date().toLocaleDateString(en ? "en-IN" : "hi-IN", { weekday: "long", day: "numeric", month: "long" });
  const todayItems = t?.plan ? t.plan.items.filter((i) => i.today || t.timesPerDay === 0) : [];
  const minutes = sessionMinutes(todayItems);
  const doneToday = !!t && t.timesPerDay > 0 && t.sessionsDoneToday >= t.timesPerDay && !t.inProgress;

  // Kynex speaks first on Home: a greeting once a day, and after a session an offer to book the physio.
  const [justFinished] = useState(() => {
    try {
      return !!sessionStorage.getItem(JUST_FINISHED_KEY);
    } catch {
      return false;
    }
  });
  useEffect(() => {
    try {
      sessionStorage.removeItem(JUST_FINISHED_KEY);
    } catch {
      /* nothing to clear */
    }
  }, []);
  const [offerKey] = useState(() => `offer-${Date.now()}`);
  const prompt: KynexPrompt = justFinished
    ? {
        key: offerKey,
        text: en ? `Well done today, ${firstName}. Would you like to book a session with your physio?` : `आज बहुत बढ़िया, ${firstName}। क्या आप अपने फ़िज़ियो के साथ सेशन बुक करना चाहेंगे?`,
        choices: [{ label: en ? "Yes please" : "हाँ, ज़रूर", href: visitPath(journey) }, { label: en ? "Not now" : "अभी नहीं" }],
      }
    : {
        // The page already says "Good morning, Joel", so this is only asked aloud, never shown as a silent box.
        key: "hello",
        voiceOnly: true,
        aloud: en ? `How are you feeling today, ${firstName}?` : `${firstName}, आज आप कैसा महसूस कर रहे हैं?`,
        text: en ? `${greeting}, ${firstName}. What would you like to do today?` : `नमस्ते, ${firstName}। आज आप क्या करना चाहेंगे?`,
        choices: [
          { label: en ? "Start today's session" : "आज का सेशन शुरू करें", href: "/session" },
          { label: en ? "Talk to my physio" : "फ़िज़ियो से बात करें", href: "/care" },
          { label: en ? "Not now" : "अभी नहीं" },
        ],
      };

  // One thing at a time: while the "build your plan" prompt is up, Kynex does not also speak.
  // The detailed assessment, until it is done, stands first on a phone (approved 26 Dec 2026). On a computer, and for
  // everything else Kynex asks, the card is at the top of the right-hand side.
  const wide = useWide();
  const detailed = useDetailed(!me.onboarding.questionnaireNeeded).data;
  const asksFirst = !wide && !!detailed?.open && !detailed.done;
  const planPrompt = me.onboarding.questionnaireNeeded && !me.onboarding.planPromptHidden;

  // After the first finished session: "Shall I remind you each day?". Never while another question is up.
  const notify = useNotifySettings();
  const [askedNow, setAskedNow] = useState(false);
  // Once up it stays until the patient is through it: saving the yes ends "due", but an iPhone still has its steps to show.
  const [due, setDue] = useState(false);
  if (!due && askDue(notify)) setDue(true);
  const { micPopup, state: voice } = useAssistant();
  const asking = !askedNow && !!t && !t.inProgress && !planPrompt && !sheet && !micPopup && due;

  // "What is new in Kynex", the last in the line: never with another question, a visit offered, an unfinished session or Kynex talking.
  const news = useWhatsNewOnHome({
    enabled: !me.onboarding.questionnaireNeeded,
    busy: !t || !!t.inProgress,
    other: planPrompt || !!sheet || micPopup || asking || justFinished || !!t?.offers.length,
    voice,
  });

  return (
    <Shell me={me} title={`${greeting},\n${firstName}`} subtitle={dateLine} prompt={t && !planPrompt && !asking && !news.holdGreeting && (justFinished || greetOn()) ? prompt : null}>
      {planPrompt && <PlanSheet />}
      {!t ? (
        failed(q) ? <p className="text-bad">{failed(q)}</p> : <Loading />
      ) : (
        <>
          {t.offers.map((o) => (
            <OfferCard key={o.id} entry={o} />
          ))}
          {!planPrompt && asksFirst && (
            <div className="mb-3 empty:hidden">
              <KynexAsks lang={lang} />
            </div>
          )}
          <div className="grid gap-3 lg:mt-3 lg:grid-cols-[1.15fr_1fr] lg:items-start lg:gap-4">
            <div className="flex flex-col gap-3">
              {t.plan && <WeekCard plan={t.plan} sessions={sessions ?? []} en={en} />}
              <section className="card nx-hero">
                <img src={HOME_PICTURE} alt={en ? "A person doing a wall push-up" : "दीवार पुश-अप करता व्यक्ति"} />
                <div className="nx-hp">
                  <h3>
                    {en ? "Today's" : "आज का"}
                    <span>{en ? "session" : "सेशन"}</span>
                  </h3>
                  {!t.plan ? (
                    <p className="!items-start">{en ? "Your physio is setting your plan. It will appear here." : "आपके फ़िज़ियो आपकी योजना बना रहे हैं। वह यहाँ दिखेगी।"}</p>
                  ) : doneToday ? (
                    <p className="ok">
                      <NIco name="check" />
                      {en ? `Done. Well done, ${firstName}.` : `पूरा हुआ। बहुत बढ़िया, ${firstName}।`}
                    </p>
                  ) : todayItems.length === 0 ? (
                    <p>{en ? "Rest day" : "आराम का दिन"}</p>
                  ) : (
                    <>
                      <p>
                        <NIco name="list" />
                        {todayItems.length} {en ? (todayItems.length === 1 ? "exercise" : "exercises") : "एक्सरसाइज़"}
                      </p>
                      <p>
                        <NIco name="clock" />
                        {minutes} {en ? "min" : "मिनट"}
                      </p>
                      <p>
                        <NIco name="cam" />
                        {todayItems.length > 0 && todayItems.every((i) => getVideoExercise(i.exercise.slug)) ? (en ? "Video guided" : "वीडियो के साथ") : en ? "Camera guided" : "कैमरे के साथ"}
                      </p>
                    </>
                  )}
                  {t.plan &&
                    (doneToday && t.lastSession ? (
                      <Link href={`/reports/${t.lastSession.id}`} className="nx-pb">
                        {en ? "See result" : "नतीजा देखें"}
                      </Link>
                    ) : (
                      todayItems.length > 0 && (
                        <Link href="/session" className="nx-pb">
                          <NIco name="play" />
                          {t.inProgress ? (en ? "Continue" : "जारी रखें") : en ? "Start session" : "सेशन शुरू करें"}
                        </Link>
                      )
                    ))}
                </div>
              </section>
              {doneToday && (
                <Link href="/session" className="nx-txtb !py-1">
                  {en ? "Do an extra session" : "एक और सेशन करें"}
                </Link>
              )}
              {!t.plan && <PlanTracker me={me} en={en} />}
            </div>

            <div className="flex flex-col gap-3">
              {/* The detailed assessment, one question from Kynex (at most one a day), or its offer to add scan reports. */}
              {!planPrompt && !asksFirst && <KynexAsks lang={lang} />}
              <div className="grid grid-cols-2 gap-2">
                <button type="button" className="nx-g nx-act" onClick={() => setSheet("physio")}>
                  <span className="t">
                    <NIco name="chat" />
                  </span>
                  <span>
                    <b>{en ? "Talk to your physio" : "फ़िज़ियो से बात करें"}</b>
                    <small>{journey?.way === "centre" ? (en ? "Chat, video call or visit" : "चैट, वीडियो कॉल या विज़िट") : en ? "Chat or video call" : "चैट या वीडियो कॉल"}</small>
                  </span>
                </button>
                <button type="button" className="nx-g nx-act sos" onClick={() => setSheet("sos")}>
                  <span className="t">
                    <NIco name="alert" />
                  </span>
                  <span>
                    <b>{en ? "Report extreme pain" : "बहुत तेज़ दर्द बताएँ"}</b>
                    <small>{en ? "Alert your physio now" : "फ़िज़ियो को अभी बताएँ"}</small>
                  </span>
                </button>
              </div>
              <PainCard sessions={sessions ?? []} en={en} />
            </div>
          </div>
        </>
      )}
      {asking && notify && <AskReminders settings={notify} onDone={() => setAskedNow(true)} />}
      {news.shown && <WhatsNewPopUp news={news.shown} onDone={news.done} />}
      {sheet === "physio" && <PhysioSheet en={en} onClose={() => setSheet(null)} />}
      {sheet === "sos" && <ExtremePainSheet en={en} name={firstName} onClose={() => setSheet(null)} />}
    </Shell>
  );
}

/* ------------------------------------------------------------------ the week */

function ymd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** This week, Monday to Sunday: done, due, rest. All from the real plan and the sessions done. */
function WeekCard({ plan, sessions, en }: { plan: Plan; sessions: SessionRow[]; en: boolean }) {
  const now = new Date();
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
  const didDays = new Set(doneSessions(sessions).map((s) => s.day));
  const planned = new Set(plan.items.flatMap((i) => i.weekdays));
  const today = ymd(now);
  const letters = en ? ["M", "T", "W", "T", "F", "S", "S"] : ["सो", "मं", "बु", "गु", "शु", "श", "र"];
  const days = letters.map((letter, n) => {
    const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + n);
    const key = ymd(d);
    const did = didDays.has(key);
    const state = did ? "did" : !planned.has(d.getDay()) ? "rest" : key >= today ? "due" : "";
    return { letter, key, state, now: key === today };
  });
  const doneThisWeek = days.filter((d) => d.state === "did").length;
  const start = new Date(`${plan.startDate}T00:00:00`);
  const week = Math.max(1, Math.floor((now.getTime() - start.getTime()) / (7 * 86400000)) + 1);
  const total = plan.endDate ? Math.max(week, Math.ceil((new Date(`${plan.endDate}T00:00:00`).getTime() - start.getTime()) / (7 * 86400000))) : null;
  const weekText = en ? `Week ${week}${total ? ` of ${total}` : ""}` : `सप्ताह ${week}${total ? ` / ${total}` : ""}`;
  const doneText = en ? `${doneThisWeek} ${doneThisWeek === 1 ? "session" : "sessions"} this week` : `इस सप्ताह ${doneThisWeek} सेशन`;
  return (
    <section className="card p-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <b className="text-title font-semibold">{en ? "Your recovery plan" : "आपकी रिकवरी योजना"}</b>
          <p className="nx-sub mt-0.5">
            {weekText} · {doneText}
          </p>
        </div>
        <Link href="/progress" aria-label={en ? "Open progress" : "प्रगति खोलें"} className="grid size-11 place-items-center text-[#8a94a0]">
          <NIco name="chev" />
        </Link>
      </div>
      <div className="mt-3 flex justify-between">
        {days.map((d) => (
          <div key={d.key} className={`nx-day ${d.state} ${d.now ? "now" : ""}`}>
            {d.letter}
            <i>{d.state === "did" && <NIco name="check" />}</i>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ pain level */

function PainCard({ sessions, en }: { sessions: SessionRow[]; en: boolean }) {
  const all = painSeries(sessions);
  const pts = all.slice(-8);
  const first = pts[0];
  const last = pts[pts.length - 1];
  const sub =
    pts.length < 2 || first === undefined || last === undefined
      ? en
        ? "Your pain before each session shows here."
        : "हर सेशन से पहले का दर्द यहाँ दिखेगा।"
      : last < first
        ? en
          ? `Down from ${first} to ${last}`
          : `${first} से घटकर ${last}`
        : last > first
          ? en
            ? `Now ${last}. It was ${first}.`
            : `अभी ${last}। पहले ${first} था।`
          : en
            ? `Steady at ${last}`
            : `${last} पर टिका हुआ`;
  // 0 (no pain) sits at the bottom of the chart, 10 (extreme) at the top.
  const xy = pts.map((v, i) => [4 + (i * 292) / Math.max(1, pts.length - 1), 98 - v * 8.8] as const);
  const line = xy.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
  return (
    <Link href="/progress" className="card block p-4">
      <span className="flex items-center justify-between gap-2">
        <span>
          <b className="text-title font-semibold">{en ? "Your pain level" : "आपके दर्द का स्तर"}</b>
          <span className="nx-sub mt-0.5 block">{sub}</span>
        </span>
        <span className="text-[#8a94a0]">
          <NIco name="chev" />
        </span>
      </span>
      {pts.length >= 2 && (
        <>
          <span className="relative mt-2 block">
            <svg className="block h-[104px] w-full" viewBox="0 0 300 104" preserveAspectRatio="none" role="img" aria-label={en ? "Pain before each session" : "हर सेशन से पहले का दर्द"}>
              <defs>
                <linearGradient id="nx-pain" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#f48020" stopOpacity=".26" />
                  <stop offset="1" stopColor="#f48020" stopOpacity="0" />
                </linearGradient>
              </defs>
              <path d="M0 10H300M0 98H300" fill="none" stroke="currentColor" strokeOpacity=".16" strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />
              <path d={`${line} L296 104 L4 104Z`} fill="url(#nx-pain)" />
              <path d={line} fill="none" stroke="#f48020" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            </svg>
            <span className="absolute right-0 top-3.5 text-tiny text-[#8a94a0]">{en ? "Extreme" : "बहुत तेज़"}</span>
            <span className="absolute bottom-2 right-0 text-tiny text-[#8a94a0]">{en ? "No pain" : "दर्द नहीं"}</span>
          </span>
          <span className="flex justify-between text-note text-ink-soft">
            <span>{en ? `${pts.length} sessions ago` : `${pts.length} सेशन पहले`}</span>
            <span>{en ? "Latest" : "ताज़ा"}</span>
          </span>
        </>
      )}
    </Link>
  );
}

/* ------------------------------------------------------------------ pop-ups */

export function Sheet({ onClose, children, label }: { onClose: () => void; children: ReactNode; label: string }) {
  return (
    <div className="nx-dim" role="dialog" aria-modal="true" aria-label={label} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="nx-sheet">{children}</div>
    </div>
  );
}

function CloseX({ onClose, en }: { onClose: () => void; en: boolean }) {
  return (
    <button type="button" onClick={onClose} aria-label={en ? "Close" : "बंद करें"} className="absolute right-3.5 top-3.5 grid size-10 place-items-center rounded-full bg-[rgba(31,51,80,.06)]">
      <NIco name="close" />
    </button>
  );
}

/** "Talk to your physio": chat, video call or clinic visit. Chat opens the chat, a call is booked right here, a visit on the centre's calendar. */
export function PhysioSheet({ en, onClose }: { en: boolean; onClose: () => void }) {
  const [, navigate] = useLocation();
  const [booking, setBooking] = useState(false);
  const journey = useJourney();
  const opts = [
    { icon: "chat", t: en ? "Chat" : "चैट", d: en ? "Write to your physio" : "फ़िज़ियो को लिखें", mode: null },
    { icon: "video", t: en ? "Video call" : "वीडियो कॉल", d: en ? "Pick a day and time" : "दिन और समय चुनें", mode: "video" },
    // A visit is only for people on the centre journey (project head, 26 Dec 2026), on their centre's calendar.
    ...(journey?.way === "centre" ? [{ icon: "cal", t: en ? "Visit the clinic" : "क्लिनिक आएँ", d: en ? "Pick a day and time" : "दिन और समय चुनें", mode: "clinic" } as const] : []),
  ] as const;
  if (booking) {
    return (
      <Sheet onClose={onClose} label={en ? "Talk to your physio" : "फ़िज़ियो से बात करें"}>
        <CloseX onClose={onClose} en={en} />
        <QuickBook mode="video" en={en} onBack={() => setBooking(false)} onDone={onClose} />
      </Sheet>
    );
  }
  return (
    <Sheet onClose={onClose} label={en ? "Talk to your physio" : "फ़िज़ियो से बात करें"}>
      <CloseX onClose={onClose} en={en} />
      <h3 className="pr-10">{en ? "How would you like to reach your physio?" : "आप अपने फ़िज़ियो से कैसे बात करना चाहेंगे?"}</h3>
      <div className="mt-4">
        {opts.map((o) => (
          <button key={o.t} type="button" className="nx-opt" onClick={() => (o.mode === "video" ? setBooking(true) : navigate(o.mode ? CENTRE_VISIT : "/care/chat"))}>
            <span className="nx-tn">
              <NIco name={o.icon} />
            </span>
            <span className="min-w-0 flex-1">
              {o.t}
              <small>{o.d}</small>
            </span>
            <span className="text-[#8a94a0]">
              <NIco name="chev" />
            </span>
          </button>
        ))}
      </div>
    </Sheet>
  );
}

/** "Report extreme pain": one yes or no, then the alert goes to the clinic as a symptom report with pain 10. */
export function ExtremePainSheet({ en, name, onClose }: { en: boolean; name: string; onClose: () => void }) {
  const [state, setState] = useState<"ask" | "busy" | "sent">("ask");
  const [error, setError] = useState<string | null>(null);
  const send = async () => {
    setState("busy");
    setError(null);
    try {
      await must(reportSymptom({ pain: 10, text: "Extreme pain reported from the Home screen (alert button).", sessionId: null }));
      setState("sent");
    } catch (e) {
      setError((e as Error).message);
      setState("ask");
    }
  };
  if (state === "sent") {
    return (
      <Sheet onClose={onClose} label={en ? "Sent" : "भेज दिया"}>
        <span className="nx-ring mx-auto block size-[112px]">
          <svg viewBox="0 0 40 40">
            <circle cx="20" cy="20" r="15.9" pathLength={100} />
            <circle className="p" cx="20" cy="20" r="15.9" pathLength={100} />
          </svg>
          <b className="size-full">
            <NIco name="check" />
          </b>
        </span>
        <h3 className="mt-3 text-center">{en ? "Sent to your physio" : "आपके फ़िज़ियो को भेज दिया"}</h3>
        <p className="nx-sub mt-2 text-center">
          {en ? "Your physio and the care team can see it now. If it gets worse, call 112." : "आपके फ़िज़ियो और देखभाल टीम इसे अभी देख सकते हैं। अगर बढ़ जाए, तो 112 पर कॉल करें।"}
        </p>
        <button type="button" className="nx-pb mt-4" onClick={onClose}>
          {en ? "Close" : "बंद करें"}
        </button>
      </Sheet>
    );
  }
  return (
    <Sheet onClose={onClose} label={en ? "Report extreme pain" : "बहुत तेज़ दर्द बताएँ"}>
      <span className="mb-3 grid size-[60px] place-items-center rounded-full bg-[rgba(214,69,69,.12)] text-[#d64545]">
        <NIco name="alert" size={30} />
      </span>
      <h3>{en ? "Shall I send this alert to your physio now?" : "क्या मैं यह अलर्ट अभी आपके फ़िज़ियो को भेज दूँ?"}</h3>
      <p className="nx-sub mt-2">
        {en ? `"${name} is reporting extreme pain." Your physio and the care team see it at once.` : `"${name} बहुत तेज़ दर्द बता रहे हैं।" आपके फ़िज़ियो और देखभाल टीम इसे तुरंत देखेंगे।`}
      </p>
      {error && <p className="mt-2 text-sm text-bad">{error}</p>}
      <div className="mt-3 flex gap-2">
        <button type="button" className="nx-pb red flex-1" disabled={state === "busy"} onClick={send}>
          {en ? "Yes, send" : "हाँ, भेजें"}
        </button>
        <button type="button" className="nx-sb grey flex-1" onClick={onClose}>
          {en ? "No" : "नहीं"}
        </button>
      </div>
      <p className="mt-3 text-center text-note text-[#6f7b89]">{en ? "In an emergency, call 112." : "इमरजेंसी में 112 पर कॉल करें।"}</p>
    </Sheet>
  );
}

/* ------------------------------------------------------------------ before the plan arrives */

/**
 * Where the care plan stands, until it arrives (idea from the QI Spine app): what's done,
 * what the physio is doing now, and what comes next.
 */
function PlanTracker({ me, en }: { me: Me; en: boolean }) {
  const centre = me.origin === "centre";
  const answered = centre || !me.onboarding.questionnaireNeeded;
  const who = me.physioName ?? (en ? "Your physio" : "आपके फ़िज़ियो");
  const steps = [
    {
      t: centre ? (en ? `Seen at ${me.clinic.name}` : `${me.clinic.name} में जाँच`) : en ? "Your answers sent" : "आपके जवाब भेजे गए",
      d: centre ? (en ? "Your physio has your details" : "फ़िज़ियो के पास आपकी जानकारी है") : answered ? (en ? "Questionnaire complete" : "प्रश्नावली पूरी") : en ? "Answer the questions so your physio can plan" : "सवालों के जवाब दें",
      state: answered ? "done" : "now",
      href: answered ? undefined : "/questionnaire",
    },
    {
      t: en ? "Plan being prepared" : "योजना बन रही है",
      d: answered ? (en ? `${who} is building your exercises` : `${who} आपकी एक्सरसाइज़ चुन रहे हैं`) : en ? "Starts once your answers are in" : "जवाब मिलने के बाद",
      state: answered ? "now" : "next",
    },
    {
      t: en ? "Plan shared with you" : "योजना आपके साथ साझा",
      d: en ? "It appears here, and we'll let you know" : "यहीं दिखेगी, हम आपको बताएँगे",
      state: "next",
    },
  ] as const;
  return (
    <section className="card p-5" aria-label={en ? "Your care plan" : "आपकी देखभाल योजना"}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-title font-semibold">{en ? "Your care plan" : "आपकी देखभाल योजना"}</h2>
        <Badge tone="warn">{en ? "In progress" : "जारी"}</Badge>
      </div>
      <ol className="mt-3 flex flex-col">
        {steps.map((st, i) => {
          const body = (
            <>
              <span className="flex flex-col items-center self-stretch">
                <span
                  className={`grid size-6 shrink-0 place-items-center rounded-full ${st.state === "done" ? "bg-good text-white" : st.state === "now" ? "border-[3px] border-accent-500 bg-white" : "border-2 border-field bg-white"}`}
                >
                  {st.state === "done" && <NIco name="check" size={14} />}
                </span>
                {i < steps.length - 1 && <span className={`w-0.5 flex-1 ${st.state === "done" ? "bg-good" : "bg-field"}`} />}
              </span>
              <span className="min-w-0 flex-1 pb-4">
                <span className={`block text-body font-semibold ${st.state === "next" ? "text-ink-soft" : ""}`}>{st.t}</span>
                <span className="block text-xs text-ink-soft">{st.d}</span>
              </span>
              {"href" in st && st.href && <NIco name="chev" className="mt-0.5 text-[#8a94a0]" />}
            </>
          );
          return (
            <li key={st.t}>
              {"href" in st && st.href ? (
                <Link href={st.href} className="flex gap-3">
                  {body}
                </Link>
              ) : (
                <div className="flex gap-3">{body}</div>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** Rough length of today's exercises: reps about 3.5 s each, holds as set, rests, and half a minute to set up each. */
export function sessionMinutes(items: { sets: number; reps?: number | null; holdSeconds?: number | null; restSeconds: number; side: string; exercise: { laterality: string } }[]) {
  let s = 0;
  for (const i of items) {
    const sides = i.exercise.laterality === "unilateral" && i.side === "both" ? 2 : 1;
    const perSet = i.reps ? i.reps * 3.5 : (i.holdSeconds ?? 20) + 5;
    const sets = i.sets * sides;
    s += sets * perSet + Math.max(0, sets - 1) * i.restSeconds + 30;
  }
  return Math.max(1, Math.round(s / 60));
}
