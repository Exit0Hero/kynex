/**
 * Patient screens from Mobile Screens v2 (P11-P27) and their PC/tablet layouts.
 * Every number shown is real (sessions, pain scores, the plan, questionnaire answers).
 * Where the feature behind a screen is not built yet (chat, Kin), the V2 layout shows an
 * honest empty state instead of sample content.
 */
import {
  getGetQuestionnaireQueryKey,
  getGetTodayQueryKey,
  getListExercisesQueryKey,
  getListMySessionsQueryKey,
  useGetQuestionnaire,
  useGetToday,
  useListExercises,
  useListMySessions,
  useStartAgain,
  type Me,
  type SessionRow,
} from "@kynex/api-client-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { NIco, type NIcoName } from "../../components/next/NIco.tsx";
import { ExtremePainSheet, PhysioSheet, Sheet } from "../PatientHome.tsx";
import { greetOn, largeText, setGreet, setLargeText, setWake, wakeOn, replayIntro } from "../../lib/prefs.ts";
import { saveSoundSettings, soundSettings } from "../../lib/sounds.ts";
import { Avatar, Ico, Ring, type IconName } from "../../components/icons.tsx";
import { LangSwitch } from "../../components/LangSwitch.tsx";
import { EngineSwitch } from "../../components/EngineSwitch.tsx";
import { SectionTitle, Shell, SignOutButton } from "../../components/Shell.tsx";
import { Badge, Loading } from "../../components/ui.tsx";
import { ok } from "../../lib/api.ts";
import { getVideoExercise } from "@kynex/motion";
import { dateTimeText } from "../../lib/format.ts";
import { goalLabel } from "../../lib/goals.ts";
import { Offers } from "../../components/notify/Offers.tsx";
import { useNotifySettings } from "../../lib/notify.ts";
import { CallSheet } from "../../components/next/CallSheet.tsx";
import { useLang } from "../../lib/lang.ts";
import { CareScans, useScans } from "../../components/Scans.tsx";
import { AccountShopRows, CareShop } from "../../components/shop/Rows.tsx";
import { clearVideos } from "../../lib/videos.ts";
import { biometricOn, hasPin } from "../../lib/pin.ts";
import { bodyArt, doneSessions, goalStages, painSeries, STAGE_HI, streakDays } from "../../lib/progress.ts";
import { SymptomForm } from "./SessionPlayer.tsx";

function useSessions(): SessionRow[] | undefined {
  const q = useListMySessions({ query: { queryKey: getListMySessionsQueryKey() } });
  return ok(q)?.sessions;
}

function useGoal(): { choice?: string; text?: string } | undefined {
  const q = useGetQuestionnaire({ query: { queryKey: getGetQuestionnaireQueryKey() } });
  const state = ok(q);
  if (!state) return undefined;
  const v = state.answers["7.1"];
  return typeof v === "object" && v !== null ? (v as { choice?: string; text?: string }) : {};
}

function goalText(goal: { choice?: string; text?: string } | undefined, lang: "en" | "hi") {
  if (!goal) return undefined;
  return goal.text?.trim() || (goal.choice && goal.choice !== "Write my own" ? goalLabel(goal.choice, lang) : undefined);
}

function Tile({ icon, tone = "orange", size = 52 }: { icon: IconName; tone?: "orange" | "blue" | "green" | "red"; size?: number }) {
  const look = { orange: "bg-accent-50 text-accent-600", blue: "bg-brand-50 text-brand-700", green: "bg-good-soft text-good", red: "bg-bad-soft text-bad" }[tone];
  return (
    <span className={`grid shrink-0 place-items-center rounded-2xl ${look}`} style={{ width: size, height: size }}>
      <Ico name={icon} size={size * 0.44} />
    </span>
  );
}

function Row({ href, children, onClick }: { href?: string; children: ReactNode; onClick?: () => void }) {
  const cls = "flex w-full items-center gap-3 border-b border-[#EFEBE2] py-3 text-left last:border-b-0";
  if (href) return <Link href={href} className={cls}>{children}</Link>;
  if (onClick) return <button type="button" onClick={onClick} className={cls}>{children}</button>;
  return <div className={cls}>{children}</div>;
}

function Medal({ icon, locked, size = 58 }: { icon: IconName; locked: boolean; size?: number }) {
  return (
    <span
      className="grid shrink-0 place-items-center rounded-full shadow-[0_8px_18px_-8px_rgba(184,74,0,.6)]"
      style={{
        width: size,
        height: size,
        background: locked ? "conic-gradient(from 200deg,#E4E1D6,#CFCABD,#E4E1D6)" : "conic-gradient(from 200deg,#FFB15C,#FF7800,#FFB15C)",
        opacity: locked ? 0.55 : 1,
      }}
    >
      <span className="grid size-[78%] place-items-center rounded-full bg-[radial-gradient(circle_at_35%_30%,#fff,#FFF4E8)] text-accent-600">
        <Ico name={locked ? "lock" : icon} size={size * 0.38} stroke={1.8} />
      </span>
    </span>
  );
}

/* ---------------- Progress (next look, version 3.2) ---------------- */

/** One row of a glass list: an icon, a title with a line under it, and an arrow. */
function NRow({ icon, title, note, href, onClick, red, right }: { icon?: NIcoName; title: string; note?: string; href?: string; onClick?: () => void; red?: boolean; right?: ReactNode }) {
  const body = (
    <>
      {icon && (
        <span className={`chip ${red ? "red" : ""}`}>
          <NIco name={icon} />
        </span>
      )}
      <span className="rl">
        {title}
        {note && <small>{note}</small>}
      </span>
      {right ?? ((href || onClick) && <NIco name="chev" className="text-[#8a94a0]" />)}
    </>
  );
  if (href) return <Link href={href} className="nx-row">{body}</Link>;
  if (onClick) return <button type="button" onClick={onClick} className="nx-row">{body}</button>;
  return <div className="nx-row">{body}</div>;
}

export function ProgressPage({ me }: { me: Me }) {
  const [lang] = useLang();
  const en = lang === "en";
  const sessions = useSessions();
  const goal = goalText(useGoal(), lang);
  const todayQ = useGetToday({ query: { queryKey: getGetTodayQueryKey() } });
  const plan = ok(todayQ)?.plan;
  const done = sessions ? doneSessions(sessions) : [];
  const pain = sessions ? painSeries(sessions) : [];
  const first = pain[0];
  const latest = pain[pain.length - 1];
  const streak = sessions ? streakDays(sessions) : 0;
  const stages = goalStages(sessions ?? []);
  const reached = stages.filter((x) => x.done).length;

  // Weeks of the plan, worked out the same way as on Home.
  const start = plan ? new Date(`${plan.startDate}T00:00:00`).getTime() : 0;
  const week = plan ? Math.max(1, Math.floor((Date.now() - start) / (7 * 86400000)) + 1) : 0;
  const total = plan?.endDate ? Math.max(week, Math.ceil((new Date(`${plan.endDate}T00:00:00`).getTime() - start) / (7 * 86400000))) : 0;
  const painLine =
    pain.length < 2 || first === undefined || latest === undefined
      ? en ? "Your pain line appears after two sessions." : "दो सेशन के बाद दर्द की रेखा दिखेगी।"
      : latest < first
        ? en ? `Pain down from ${first} to ${latest}.` : `दर्द ${first} से घटकर ${latest}।`
        : latest > first
          ? en ? `Pain is ${latest}. It was ${first}. Tell your physio.` : `दर्द ${latest} है। पहले ${first} था। फ़िज़ियो को बताएँ।`
          : en ? `Pain steady at ${latest}.` : `दर्द ${latest} पर टिका हुआ।`;

  const pts = pain.slice(-8);
  const xy = pts.map((v, i) => [4 + (i * 292) / Math.max(1, pts.length - 1), 98 - v * 8.8] as const);
  const line = xy.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");

  return (
    <Shell me={me} title={en ? "Progress" : "प्रगति"}>
      {!sessions ? (
        <Loading />
      ) : (
        <div className="nx-cols">
          <div className="flex flex-col gap-3">
            <section className="card nx-card flex items-center gap-4">
              <span className="nx-ring size-[92px]">
                <svg viewBox="0 0 40 40" aria-hidden="true">
                  <circle cx="20" cy="20" r="15.9" pathLength={100} />
                  {total > 0 && <circle className="p" cx="20" cy="20" r="15.9" pathLength={100} style={{ stroke: "#f48020", strokeDashoffset: 100 - Math.min(100, (week / total) * 100) }} />}
                </svg>
                <span className="relative text-center leading-tight">
                  <span className="block text-sub font-medium">{week || "–"}</span>
                  <span className="block text-tiny text-ink-soft">{total ? (en ? `of ${total} weeks` : `/ ${total} सप्ताह`) : en ? "week" : "सप्ताह"}</span>
                </span>
              </span>
              <div className="min-w-0">
                <b className="text-sub font-semibold">{en ? "Your recovery" : "आपकी रिकवरी"}</b>
                <p className="nx-sub mt-1">{painLine}</p>
              </div>
            </section>
            <div className="grid grid-cols-2 gap-3">
              <div className="card nx-stat">
                <small className="!flex items-center gap-2"><NIco name="flame" size={16} />{en ? "In a row" : "लगातार"}</small>
                <b>{streak} <small>{en ? (streak === 1 ? "day" : "days") : "दिन"}</small></b>
              </div>
              <div className="card nx-stat">
                <small className="!flex items-center gap-2"><NIco name="check" size={16} />{en ? "Sessions" : "सेशन"}</small>
                <b>{done.length} <small>{en ? "done" : "पूरे"}</small></b>
              </div>
            </div>
            {pts.length >= 2 && (
              <section className="card nx-card">
                <b className="text-title font-semibold">{en ? "Pain before each session" : "हर सेशन से पहले दर्द"}</b>
                <svg className="mt-2 block h-[104px] w-full" viewBox="0 0 300 104" preserveAspectRatio="none" role="img" aria-label={en ? "Pain before each session" : "हर सेशन से पहले का दर्द"}>
                  <defs>
                    <linearGradient id="nx-prog" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0" stopColor="#f48020" stopOpacity=".28" />
                      <stop offset="1" stopColor="#f48020" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  <path d={`${line} L296 104 L4 104Z`} fill="url(#nx-prog)" />
                  <path d={line} fill="none" stroke="#f48020" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
                </svg>
                <div className="flex justify-between text-note text-ink-soft">
                  <span>{en ? `${pts.length} sessions ago · ${pts[0]}` : `${pts.length} सेशन पहले · ${pts[0]}`}</span>
                  <span>{en ? `Latest · ${latest}` : `ताज़ा · ${latest}`}</span>
                </div>
              </section>
            )}
          </div>
          <div>
            <section className="card nx-list">
              <NRow icon="target" href="/progress/goal" title={en ? "Life goal" : "जीवन लक्ष्य"} note={goal ? `${goal} · ${en ? `stage ${Math.max(1, reached)} of 5` : `चरण ${Math.max(1, reached)} / 5`}` : en ? "Pick your goal" : "अपना लक्ष्य चुनें"} />
              <NRow icon="user" href="/progress/body" title={en ? "Recovery body" : "रिकवरी बॉडी"} note={en ? "The areas you are working on" : "जिन हिस्सों पर आप काम कर रहे हैं"} />
              <NRow icon="file" href="/reports" title={en ? "Session reports" : "सेशन रिपोर्ट"} note={en ? "What happened, session by session" : "हर सेशन में क्या हुआ"} />
              <NRow icon="check" href="/progress/achievements" title={en ? "Achievements" : "अचीवमेंट्स"} note={en ? "Badges for sessions and streaks" : "सेशन और लगातार दिनों के बैज"} />
            </section>
          </div>
        </div>
      )}
    </Shell>
  );
}

/* ---------------- Recovery Body (P12) ---------------- */

export function RecoveryBodyPage({ me }: { me: Me }) {
  const [lang] = useLang();
  const en = lang === "en";
  const sessions = useSessions();
  const done = sessions ? doneSessions(sessions).length : 0;
  return (
    <div className="screen-dark min-h-dvh md:pl-[84px] lg:pl-[248px]">
      <div className="mx-auto flex max-w-md flex-col gap-4 px-5 pb-10 pt-4">
        <div className="flex min-h-14 items-center gap-3">
          <Link href="/progress" aria-label="Back" className="grid size-11 place-items-center rounded-full border border-white/10 bg-white/[.08]">
            <Ico name="back" />
          </Link>
          <h1 className="text-lg font-bold tracking-tight">{en ? "Recovery Body" : "रिकवरी बॉडी"}</h1>
          <span className="flex-1" />
          <Avatar name={me.displayName} />
        </div>
        <div className="relative flex h-[480px] justify-center">
          <div className="absolute inset-x-6 inset-y-10 rounded-full bg-[radial-gradient(closest-side,rgba(255,138,31,.25),transparent)]" />
          <img src="/art/lowback34.webp" alt="" className="relative mt-4 h-[440px] max-w-none drop-shadow-[0_0_24px_rgba(255,138,31,.35)]" />
        </div>
        <section className="card-dark -mt-4 flex items-center justify-between gap-3 p-5">
          <div>
            <p className="text-xs font-bold text-[#FFB15C]">{en ? "YOUR SESSIONS" : "आपके सेशन"}</p>
            <p className="text-title font-semibold">{en ? `${done} completed so far` : `अब तक ${done} पूरे`}</p>
            <p className="mt-1 text-sm text-[#A9B7C3]">{en ? "Healing areas glow warmer as your physio records your recovery." : "जैसे-जैसे आपके फ़िज़ियो रिकवरी दर्ज करेंगे, हिस्से गर्म रंग में चमकेंगे।"}</p>
          </div>
          <Ring pct={Math.min(1, done / 20)} size={56} stroke={6} label={String(done)} className="text-[#F7F5EF]" />
        </section>
      </div>
    </div>
  );
}

/* ---------------- Achievements (P13) ---------------- */

export function AchievementsPage({ me }: { me: Me }) {
  const [lang] = useLang();
  const en = lang === "en";
  const sessions = useSessions();
  const goal = goalText(useGoal(), lang);
  const done = sessions ? doneSessions(sessions).length : 0;
  const streak = sessions ? streakDays(sessions) : 0;
  const badges: { icon: IconName; label: string; got: boolean }[] = [
    { icon: "check", label: en ? "First session" : "पहला सेशन", got: done >= 1 },
    { icon: "flame", label: en ? "3-day streak" : "3 दिन लगातार", got: streak >= 3 },
    { icon: "flame", label: en ? "7-day streak" : "7 दिन लगातार", got: streak >= 7 },
    { icon: "trophy", label: en ? "10 sessions" : "10 सेशन", got: done >= 10 },
    { icon: "award", label: en ? "25 sessions" : "25 सेशन", got: done >= 25 },
    { icon: "mountain", label: en ? "Life Goal set" : "लक्ष्य तय", got: !!goal },
  ];
  const next = badges.find((b) => !b.got);
  return (
    <Shell me={me} title={en ? "Achievements" : "अचीवमेंट्स"} back={{ href: "/progress", label: en ? "Progress" : "प्रगति" }}>
      <section className="card-navy flex items-center gap-4 p-4">
        <Medal icon="star" locked={done === 0} size={60} />
        <div>
          <p className="text-xs font-bold text-[#FFB15C]">{en ? `${badges.filter((b) => b.got).length} OF ${badges.length} BADGES` : `${badges.length} में से ${badges.filter((b) => b.got).length} बैज`}</p>
          <p className="text-title font-semibold">{next ? (en ? `Next: ${next.label}` : `अगला: ${next.label}`) : en ? "All badges earned" : "सभी बैज मिल गए"}</p>
        </div>
      </section>
      <SectionTitle>{en ? "Badges" : "बैज"}</SectionTitle>
      <div className="grid grid-cols-3 gap-2 md:grid-cols-6">
        {badges.map((b) => (
          <div key={b.label} className="card flex flex-col items-center gap-2 px-2 py-3 text-center">
            <Medal icon={b.icon} locked={!b.got} />
            <span className="text-xs font-semibold">{b.label}</span>
          </div>
        ))}
      </div>
      <SectionTitle>{en ? "Kin challenge" : "किन चैलेंज"}</SectionTitle>
      <p className="card p-4 text-sm text-ink-soft">{en ? "Challenges with your family start once Kynex Kin opens." : "किन खुलने पर परिवार के साथ चैलेंज शुरू होंगे।"}</p>
    </Shell>
  );
}

/* ---------------- Life Goal (P15, mist clearing) ---------------- */

export function LifeGoalPage({ me }: { me: Me }) {
  const [lang] = useLang();
  const en = lang === "en";
  const sessions = useSessions();
  const goal = goalText(useGoal(), lang);
  const stages = sessions ? goalStages(sessions) : goalStages([]);
  const reached = stages.filter((s) => s.done).length;
  return (
    <Shell me={me} title={en ? "My Life Goal" : "मेरा जीवन लक्ष्य"} back={{ href: "/progress", label: en ? "Progress" : "प्रगति" }}>
      <div className="relative h-[250px] overflow-hidden rounded-3xl bg-[linear-gradient(180deg,#FFE3C4_0%,#F8C99B_45%,#E9A877_70%,#7C8F6A_71%,#5E7453_100%)] shadow-[0_18px_40px_-18px_rgba(11,34,51,.5)]">
        <svg viewBox="0 0 350 250" className="absolute inset-0 h-full w-full" preserveAspectRatio="none" aria-hidden="true">
          <circle cx="270" cy="70" r="30" fill="#FFF1D6" opacity=".9" />
          <path d="M0 175 L70 110 L120 150 L190 80 L260 140 L350 100 L350 250 L0 250Z" fill="#8C7B6B" opacity=".55" />
          <path d="M0 200 L90 150 L160 185 L240 140 L350 175 L350 250 L0 250Z" fill="#5E7453" />
        </svg>
        <div className="absolute inset-0 bg-[#F7F5EF] transition-opacity duration-700" style={{ opacity: 0.85 - reached * 0.17 }} />
        <span className="absolute left-4 top-4 rounded-full bg-white/85 px-3 py-1 text-xs font-bold text-brand-700">
          {en ? `Stage ${Math.max(1, reached)} of 5` : `चरण ${Math.max(1, reached)} / 5`}
        </span>
      </div>
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="eyebrow !text-accent-600">{en ? "The mist is lifting" : "धुंध छँट रही है"}</p>
          <h2 className="mt-1 text-sub font-bold tracking-tight">{goal ?? (en ? "Pick your goal" : "अपना लक्ष्य चुनें")}</h2>
        </div>
        <Ring pct={reached / 5} size={58} stroke={6} label={`${reached}/5`} color="#FF7800" track="rgba(11,34,51,.08)" />
      </div>
      <p className="text-sm text-ink-soft">
        {goal
          ? en
            ? "Each milestone clears more of the mist."
            : "हर पड़ाव धुंध को थोड़ा और हटाता है।"
          : en
            ? "Your Life Goal comes from the last chapter of the questionnaire."
            : "आपका जीवन लक्ष्य प्रश्नावली के आखिरी अध्याय से आता है।"}
      </p>
      {!goal && (
        <Link href="/questionnaire" className="btn-primary">
          {en ? "Choose my goal" : "मेरा लक्ष्य चुनें"}
        </Link>
      )}
      <section className="card px-4 py-1">
        {stages.map((s) => (
          <Row key={s.label}>
            <span className={`grid size-[26px] place-items-center rounded-full border-2 ${s.done ? "border-accent-500 bg-accent-500 text-ink" : "border-[#C9C3B5]"}`}>
              {s.done && <Ico name="check" size={14} stroke={3} />}
            </span>
            <span className="flex-1 text-sm font-semibold">{s.label === "Your goal" && goal ? goal : en ? s.label : (STAGE_HI[s.label] ?? s.label)}</span>
            <span className="text-xs text-ink-faint">{s.done ? (en ? "Done" : "पूरा") : ""}</span>
          </Row>
        ))}
      </section>
    </Shell>
  );
}

/* ---------------- Care (next look, version 3.2) ---------------- */

export function CarePage({ me }: { me: Me }) {
  const [lang] = useLang();
  const en = lang === "en";
  const [, navigate] = useLocation();
  const todayQ = useGetToday({ query: { queryKey: getGetTodayQueryKey() } });
  const today = ok(todayQ);
  const [sheet, setSheet] = useState<null | "physio" | "sos" | "call">(null);
  const [symptom, setSymptom] = useState(false);
  const [reports, setReports] = useState(false);
  const scans = useScans().data;
  const physio = today?.plan?.updatedByName;
  const next = today?.nextAppointment;
  const firstName = me.displayName.split(/\s+/)[0] ?? me.displayName;
  return (
    <Shell me={me} title={en ? "Care" : "देखभाल"}>
      <div className="nx-cols">
        <div className="flex flex-col gap-3">
          <section className="card nx-card">
            <div className="flex items-center gap-3">
              <span className="grid size-14 shrink-0 place-items-center rounded-full bg-[#28405d] text-white">
                <NIco name="user" />
              </span>
              <div className="min-w-0">
                <b className="block truncate text-title font-semibold">{physio ?? (en ? "Your physio" : "आपके फ़िज़ियो")}</b>
                <p className="nx-sub mt-0.5">{next ? `${en ? "Next visit" : "अगली विज़िट"}: ${dateTimeText(next.startsAt, lang, true)}` : me.clinic.name}</p>
              </div>
            </div>
            <div className="nx-two" style={{ gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8 }}>
              <button type="button" className="nx-pb !min-h-[50px] !px-1 !text-body" onClick={() => navigate("/care/chat")}>
                <NIco name="chat" />
                {en ? "Message" : "संदेश"}
              </button>
              <button type="button" className="nx-sb !min-h-[50px] !px-1 !text-body" onClick={() => setSheet("physio")}>
                <NIco name="cal" />
                {en ? "Book" : "बुक करें"}
              </button>
              <button type="button" className="nx-sb !min-h-[50px] !px-1 !text-body" onClick={() => setSheet("call")}>
                <NIco name="phone" />
                {en ? "Call" : "कॉल"}
              </button>
            </div>
          </section>
          <section className="card nx-list">
            <NRow icon="alert" red onClick={() => setSheet("sos")} title={en ? "Report extreme pain" : "बहुत तेज़ दर्द बताएँ"} note={en ? "Alert your physio now" : "फ़िज़ियो को अभी बताएँ"} />
            <NRow icon="file" onClick={() => setSymptom(true)} title={en ? "Report a symptom" : "लक्षण बताएँ"} note={en ? "Tell your physio what changed" : "क्या बदला, फ़िज़ियो को बताएँ"} />
            {scans && (
              <NRow
                icon="lens"
                onClick={() => setReports(true)}
                title={en ? "Scan reports" : "स्कैन रिपोर्ट"}
                note={scans.reports.length === 0 ? (en ? "Add an X-ray, an MRI or another report" : "X-ray, MRI या कोई और रिपोर्ट जोड़ें") : en ? `${scans.reports.length} added` : `${scans.reports.length} जोड़ी गई`}
              />
            )}
            <NRow icon="users" title={en ? `${me.clinic.name} care team` : `${me.clinic.name} देखभाल टीम`} note={en ? "Reviews your sessions and symptoms" : "आपके सेशन और लक्षण देखती है"} />
          </section>
          {symptom && <SymptomForm lang={lang} sessionId={null} onClose={() => setSymptom(false)} />}
        </div>
        <div>
          <p className="nx-lbl !mt-1">{en ? "Learn" : "सीखें"}</p>
          <div className="nx-learn">
            {(
              [
                ["play", "/learn?show=mine", en ? "Your exercises" : "आपकी एक्सरसाइज़"],
                ["list", "/learn?show=all", en ? "All exercises" : "सभी एक्सरसाइज़"],
                ["book", "/learn?show=how", en ? "How Kynex works" : "Kynex कैसे काम करता है"],
              ] as const
            ).map(([icon, href, label]) => (
              <Link key={href} href={href} className="card">
                <span className="nx-tn">
                  <NIco name={icon} />
                </span>
                {label}
              </Link>
            ))}
          </div>
          <div className="nx-urgent">
            <NIco name="alert" />
            <span>
              <b>{en ? "Urgent help." : "तुरंत मदद।"}</b> {en ? "Severe pain or a new symptom. In an emergency, call 112." : "तेज़ दर्द या नया लक्षण। इमरजेंसी में 112 पर कॉल करें।"}
            </span>
          </div>
          <Offers me={me} />
          <CareShop lang={lang} />
        </div>
      </div>
      {reports && scans && <CareScans lang={lang} scans={scans} onClose={() => setReports(false)} />}
      {sheet === "physio" && <PhysioSheet en={en} onClose={() => setSheet(null)} />}
      {sheet === "call" && <CallSheet en={en} clinic={me.clinic.name} onClose={() => setSheet(null)} onMessage={() => navigate("/care/chat")} />}
      {sheet === "sos" && <ExtremePainSheet en={en} name={firstName} onClose={() => setSheet(null)} />}
    </Shell>
  );
}

/* ---------------- Chat (P17) ---------------- */

export function ChatPage({ me }: { me: Me }) {
  const [lang] = useLang();
  const en = lang === "en";
  const todayQ = useGetToday({ query: { queryKey: getGetTodayQueryKey() } });
  const today = ok(todayQ);
  const physio = today?.plan?.updatedByName ?? (en ? "Your physio" : "आपके फ़िज़ियो");
  return (
    <Shell me={me} title={physio} subtitle={me.clinic.name} back={{ href: "/care", label: en ? "Care" : "देखभाल" }}>
      <div className="flex min-h-[50dvh] flex-col">
        <p className="text-center text-xs text-ink-faint">{en ? "Today" : "आज"}</p>
        <div className="mt-3 max-w-[84%] rounded-[22px_22px_22px_6px] border border-[#ECE8DE] bg-white px-4 py-3 text-body">
          {en
            ? "Chat with your physio opens in the next update. Until then, use Urgent help on the Care page for anything that can't wait."
            : "फ़िज़ियो से चैट अगले अपडेट में खुलेगी। तब तक जो इंतज़ार नहीं कर सकता, उसके लिए देखभाल पेज पर तुरंत मदद का इस्तेमाल करें।"}
        </div>
        <div className="flex-1" />
        <div className="mt-6 flex items-center gap-3">
          <span className="grid size-11 place-items-center rounded-full border border-line bg-white text-ink-faint">
            <Ico name="plus" size={20} />
          </span>
          <input disabled placeholder={en ? "Message" : "संदेश"} className="field min-w-0 flex-1 py-3 text-body disabled:opacity-60" />
          <span className="grid size-[50px] place-items-center rounded-full bg-accent-500 text-ink opacity-50">
            <Ico name="mic" size={22} />
          </span>
        </div>
      </div>
    </Shell>
  );
}

/* Kin (the patient's family pages) lives in KinPages.tsx. */

/* ---------------- Learn (P23) ---------------- */

export function LearnPage({ me }: { me: Me }) {
  const [lang] = useLang();
  const en = lang === "en";
  const [search, setSearch] = useState("");
  const listQ = useListExercises({ query: { queryKey: getListExercisesQueryKey() } });
  const list = ok(listQ)?.exercises;
  const todayQ = useGetToday({ query: { queryKey: getGetTodayQueryKey() } });
  const today = ok(todayQ);
  const mine = new Set(today?.plan?.items.map((i) => i.exercise.slug) ?? []);
  const shown = useMemo(() => {
    const s = search.trim().toLowerCase();
    return (list ?? []).filter((e) => !e.hidden && (!s || e.name.en.toLowerCase().includes(s) || e.name.hi.includes(s)));
  }, [list, search]);
  // Care's three Learn tiles open this page at the part asked for.
  useEffect(() => {
    const part = new URLSearchParams(window.location.search).get("show");
    if (part && list) document.getElementById(`learn-${part}`)?.scrollIntoView({ block: "start" });
  }, [list]);
  const yours = shown.filter((e) => mine.has(e.slug));
  const others = shown.filter((e) => !mine.has(e.slug));
  const item = (e: (typeof shown)[number]) => (
    <Row key={e.slug} href={`/learn/${e.slug}`}>
      <span className="flex h-14 w-12 shrink-0 justify-center overflow-hidden rounded-[14px] bg-[#F4EFE6]">
        <img src={bodyArt(e.region)} alt="" className="-mt-2 h-[112px] max-w-none" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-body font-semibold">{e.name[lang]}</span>
        <span className="line-clamp-1 block text-xs text-ink-soft">{e.summary[lang]}</span>
      </span>
      {!getVideoExercise(e.slug) && <span className="shrink-0 rounded-full bg-accent-50 px-2 py-1 text-tiny font-bold text-accent-600">{en ? "Try it" : "आज़माइए"}</span>}
      <Ico name="chev" size={18} className="text-ink-faint" />
    </Row>
  );
  return (
    <Shell me={me} title={en ? "Learn" : "सीखें"} aside={<LangSwitch />}>
      <label className="field flex items-center gap-2 py-3">
        <Ico name="search" size={18} className="text-ink-faint" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={en ? "Search exercises" : "एक्सरसाइज़ खोजें"}
          className="min-w-0 flex-1 bg-transparent text-body outline-none placeholder:font-normal placeholder:text-[#a0a9b0]"
        />
      </label>
      <section id="learn-how" className="card-navy flex scroll-mt-4 items-center gap-3 overflow-hidden p-0">
        <div className="flex-1 p-5">
          <p className="text-xs font-bold text-[#FFB15C]">{en ? "HOW KYNEX WORKS" : "काइनेक्स कैसे काम करता है"}</p>
          <p className="mt-1 text-title font-semibold">{en ? "Your camera counts each rep and checks your form" : "आपका कैमरा हर बार गिनता है और तरीका जाँचता है"}</p>
          <p className="mt-1 text-sm text-[#B7C8D6]">{en ? "The video stays on your phone. Only the counts and scores reach your physio." : "वीडियो आपके फ़ोन पर रहता है। सिर्फ़ गिनती और स्कोर फ़िज़ियो तक जाते हैं।"}</p>
        </div>
        <img src="/art/lowback34.webp" alt="" className="-mb-6 h-[130px] max-w-none self-end" />
      </section>
      {!list ? (
        <Loading />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {yours.length > 0 && (
            <div id="learn-mine" className="flex scroll-mt-4 flex-col gap-2">
              <SectionTitle>{en ? "Your exercises" : "आपकी एक्सरसाइज़"}</SectionTitle>
              <section className="card px-4 py-1">{yours.map(item)}</section>
            </div>
          )}
          <div id="learn-all" className="flex scroll-mt-4 flex-col gap-2">
            <SectionTitle>{en ? "All exercises" : "सभी एक्सरसाइज़"}</SectionTitle>
            <section className="card px-4 py-1">{others.length ? others.map(item) : <p className="py-4 text-sm text-ink-soft">{en ? "Nothing matches." : "कुछ नहीं मिला।"}</p>}</section>
          </div>
        </div>
      )}
    </Shell>
  );
}

/* ---------------- Account (P26) ---------------- */

function ageOf(dob?: string | null) {
  if (!dob) return undefined;
  const d = new Date(dob);
  const n = new Date();
  let a = n.getFullYear() - d.getFullYear();
  if (n.getMonth() < d.getMonth() || (n.getMonth() === d.getMonth() && n.getDate() < d.getDate())) a--;
  return a;
}

export function AccountPage({ me }: { me: Me }) {
  const [lang, setLang] = useLang();
  const en = lang === "en";
  const age = ageOf(me.dateOfBirth);
  const line = [me.mobile, age !== undefined ? `${age} ${en ? "years" : "वर्ष"}` : undefined, me.city].filter(Boolean).join(" · ");
  const [large, setLarge] = useState(largeText);
  const [greet, setGreetState] = useState(greetOn);
  const [wake, setWakeState] = useState(wakeOn);
  const notify = useNotifySettings()?.on;
  const [sounds, setSounds] = useState(() => soundSettings().on);
  const toggle = (title: string, note: string, on: boolean, change: (v: boolean) => void) => (
    <button type="button" role="switch" aria-checked={on} className="nx-row" onClick={() => change(!on)}>
      <span className="rl">
        {title}
        <small>{note}</small>
      </span>
      <span className="nx-tog" aria-hidden />
    </button>
  );
  return (
    <Shell me={me} title={en ? "Account" : "खाता"} back={{ href: "/", label: en ? "Home" : "होम" }}>
      <div className="nx-cols">
        <div className="flex flex-col">
          <Link href="/account/profile" className="card nx-card flex items-center gap-3" aria-label={en ? "Edit profile" : "प्रोफ़ाइल बदलें"}>
            <span className="nx-av !size-14 !text-sub">{(me.displayName.trim()[0] ?? "K").toUpperCase()}</span>
            <span className="min-w-0 flex-1">
              <b className="block truncate text-title font-semibold">{me.displayName}</b>
              <span className="nx-sub mt-0.5 block truncate">{line}</span>
            </span>
            <NIco name="chev" className="text-[#8a94a0]" />
          </Link>
          <p className="nx-lbl">{en ? "Language" : "भाषा"}</p>
          <div className="nx-chips">
            <button type="button" aria-pressed={lang === "en"} onClick={() => setLang("en")}>English</button>
            <button type="button" aria-pressed={lang === "hi"} onClick={() => setLang("hi")}>हिंदी</button>
          </div>
          <p className="nx-lbl">{en ? "Appearance" : "दिखावट"}</p>
          <div className="nx-chips">
            <button
              type="button"
              aria-pressed={large}
              onClick={() => {
                setLargeText(!large);
                setLarge(!large);
              }}
            >
              <NIco name="text" size={18} />
              {en ? "Larger text" : "बड़े अक्षर"}
            </button>
          </div>
          <p className="nx-lbl">{en ? "Voice and sounds" : "आवाज़"}</p>
          <section className="card nx-list">
            {toggle(en ? "Kynex greets me" : "Kynex मेरा स्वागत करे", en ? "When I open the app" : "जब मैं ऐप खोलूँ", greet, (v) => {
              setGreet(v);
              setGreetState(v);
            })}
            {toggle(
              en ? "Wake me by saying “Hey Kynex”" : "“Hey Kynex” कहकर बुलाएँ",
              en ? "Kynex listens for its name while the app is open. Nothing is recorded or sent until it hears it." : "ऐप खुला होने पर Kynex अपना नाम सुनता रहता है। नाम सुनने से पहले कुछ रिकॉर्ड या भेजा नहीं जाता।",
              wake,
              (v) => {
                setWake(v);
                setWakeState(v);
              },
            )}
            {toggle(en ? "Session sounds" : "सेशन की आवाज़ें", en ? "Counting and cues" : "गिनती और संकेत", sounds, (v) => {
              saveSoundSettings({ ...soundSettings(), on: v });
              setSounds(v);
            })}
            <NRow href="/settings" title={en ? "Choose the sounds" : "आवाज़ें चुनें"} />
          </section>
        </div>
        <div>
          <p className="nx-lbl !mt-1">{en ? "Privacy and security" : "गोपनीयता और सुरक्षा"}</p>
          <section className="card nx-list">
            <NRow icon="lock" href="/account/security" title={en ? "PIN and fingerprint" : "पिन और फ़िंगरप्रिंट"} note={hasPin() ? (biometricOn() ? (en ? "PIN on · fingerprint on" : "पिन चालू · फ़िंगरप्रिंट चालू") : en ? "PIN on" : "पिन चालू") : en ? "Set a PIN" : "पिन बनाएँ"} />
            <NRow icon="cam" href="/permissions" title={en ? "App permissions" : "ऐप परमिशन"} note={en ? "Camera, microphone, notifications" : "कैमरा, माइक, सूचनाएँ"} />
            {notify && <NRow icon="bell" href="/account/notifications" title={en ? "Notifications" : "नोटिफ़िकेशन"} note={en ? "Reminders, offers and quiet hours" : "रिमाइंडर, ऑफ़र और साइलेंट टाइम"} />}
            <NRow icon="shield" href="/privacy" title={en ? "Privacy and consent" : "गोपनीयता और सहमति"} />
            <NRow icon="list" href="/questionnaire" title={en ? "My answers" : "मेरे जवाब"} note={en ? "What I told Kynex for my physio" : "फ़िज़ियो के लिए मैंने क्या बताया"} />
          </section>
          <p className="nx-lbl">{en ? "More" : "और"}</p>
          <section className="card nx-list">
            <NRow icon="heart" href="/account/band" title={en ? "Your band" : "आपका बैंड"} note={en ? "Sleep, steps and heart rate" : "नींद, कदम और धड़कन"} />
            <AccountShopRows lang={lang} />
          </section>
        </div>
      </div>
      {me.testAccount && (
        <section className="card flex flex-col gap-2 p-4">
          <p className="eyebrow">{en ? "Test account" : "टेस्ट अकाउंट"}</p>
          <p className="font-semibold">{en ? "Camera tests" : "कैमरा टेस्ट"}</p>
          <EngineSwitch lang={lang} />
          <p className="text-xs text-ink-soft">
            {en
              ? "One camera engine counts reps and checks form for everyone. Research tools: Movement Lab."
              : "सभी के लिए एक ही कैमरा इंजन गिनती और फ़ॉर्म जाँच करता है। रिसर्च टूल: मूवमेंट लैब।"}
          </p>
        </section>
      )}
      {me.testAccount && (
        <section className="card flex flex-col gap-2 p-4">
          <p className="eyebrow">{en ? "Test account · experimental" : "टेस्ट अकाउंट · प्रायोगिक"}</p>
          <p className="font-semibold">Movement Lab</p>
          <p className="text-xs text-ink-soft">{en ? "Live skeleton, joint angles, 3D view, recording and analysis on this device. Development tool, not clinically validated." : "लाइव स्केलेटन, जोड़ों के कोण, 3D, रिकॉर्डिंग और विश्लेषण इसी फ़ोन पर। डेवलपमेंट टूल।"}</p>
          <Link href="/lab" className="btn-secondary self-start" data-testid="open-movement-lab">{en ? "Open Movement Lab" : "मूवमेंट लैब खोलें"}</Link>
        </section>
      )}
      {me.testAccount && (
        <section className="card flex flex-col gap-2 p-4">
          <p className="eyebrow">{en ? "Test account · on trial" : "टेस्ट अकाउंट · ट्रायल"}</p>
          <p className="font-semibold">{en ? "Mobility test" : "मोबिलिटी टेस्ट"}</p>
          <p className="text-xs text-ink-soft">{en ? "How far your neck, shoulders, hips and ankles move. Camera estimate, not a clinical measurement." : "गर्दन, कंधे, कूल्हे और टखने कितना हिलते हैं। कैमरे का अनुमान, क्लिनिकल माप नहीं।"}</p>
          <Link href="/mobility" className="btn-secondary self-start" data-testid="open-mobility">{en ? "Open mobility test" : "मोबिलिटी टेस्ट खोलें"}</Link>
        </section>
      )}
      {me.testAccount && <StartAgainCard en={en} />}
      <SignOutButton className="btn-secondary gap-2 !text-bad disabled:opacity-50" label={en ? "Sign out" : "साइन आउट"} />
    </Shell>
  );
}

/** Test accounts only: wipe the journey and go back to the first sign-up step. */
function StartAgainCard({ en }: { en: boolean }) {
  const startAgain = useStartAgain({ mutation: { onSuccess: () => void clearVideos().finally(() => (replayIntro(true), window.location.assign("/"))) } });
  return (
    <section className="flex flex-col gap-2 rounded-3xl border border-dashed border-field p-4">
      <p className="text-body font-semibold">{en ? "Test account" : "टेस्ट खाता"}</p>
      <p className="text-sm text-ink-soft">
        {en
          ? "Clear consent, profile, questionnaire, plan and sessions, and try the whole journey again."
          : "सहमति, प्रोफ़ाइल, प्रश्नावली, योजना और सेशन मिटाकर पूरी यात्रा फिर से आज़माएँ।"}
      </p>
      <button
        type="button"
        onClick={() => {
          if (window.confirm(en ? "Clear this test account and start again?" : "यह टेस्ट खाता मिटाकर फिर से शुरू करें?")) startAgain.mutate();
        }}
        disabled={startAgain.isPending}
        className="btn-ghost disabled:opacity-50"
      >
        {startAgain.isPending ? (en ? "Clearing…" : "मिटा रहे हैं…") : en ? "Start again" : "फिर से शुरू करें"}
      </button>
    </section>
  );
}

/* ---------------- Privacy and consent (P27) ---------------- */

/**
 * Connect your band. Sleep, steps and resting heart rate come from Health Connect (Android) or
 * Apple Health (iPhone), which only the Kynex phone apps can read: a web page can't. Until those
 * apps exist this page explains what is coming; nothing is read or stored.
 */
export function BandPage({ me }: { me: Me }) {
  const [lang] = useLang();
  const en = lang === "en";
  const items: { icon: IconName; t: string; d: string }[] = [
    { icon: "moon", t: en ? "Sleep" : "नींद", d: en ? "Hours and quality" : "घंटे और गुणवत्ता" },
    { icon: "activity", t: en ? "Steps and activity" : "कदम और गतिविधि", d: en ? "Daily totals" : "रोज़ का कुल" },
    { icon: "heart", t: en ? "Heart rate" : "धड़कन", d: en ? "Resting heart rate" : "आराम के समय की धड़कन" },
  ];
  return (
    <Shell me={me} title={en ? "Connect your band" : "अपना बैंड जोड़ें"} back={{ href: "/account", label: en ? "Account" : "खाता" }}>
      <p className="text-ink-soft">
        {en
          ? "Kynex will read this from your phone's health app. It only reads; it never changes your data, and you can switch it off any time."
          : "Kynex यह आपके फ़ोन के हेल्थ ऐप से पढ़ेगा। यह सिर्फ़ पढ़ता है, आपका डेटा कभी नहीं बदलता, और आप इसे कभी भी बंद कर सकते हैं।"}
      </p>
      <section className="card px-4 py-1">
        {items.map((r) => (
          <Row key={r.t}>
            <Tile icon={r.icon} tone="blue" size={40} />
            <span className="min-w-0 flex-1">
              <span className="block text-body font-semibold">{r.t}</span>
              <span className="block text-xs text-ink-soft">{r.d}</span>
            </span>
            <Badge tone="plain">{en ? "Soon" : "जल्द"}</Badge>
          </Row>
        ))}
      </section>
      <section className="card flex flex-col gap-2 p-4">
        <p className="font-semibold">{en ? "Coming with the Kynex phone app" : "Kynex फ़ोन ऐप के साथ आ रहा है"}</p>
        <p className="text-sm text-ink-soft">
          {en
            ? "Android phones share band data through Health Connect, and iPhones through Apple Health. A website can't read either, so this switches on in the Kynex app for Android and iPhone."
            : "Android फ़ोन बैंड का डेटा Health Connect से और iPhone Apple Health से साझा करते हैं। वेबसाइट इन्हें नहीं पढ़ सकती, इसलिए यह Android और iPhone के Kynex ऐप में चालू होगा।"}
        </p>
        <p className="text-sm text-ink-soft">
          {en
            ? "Works with WHOOP, Oura, Withings, Fitbit, Samsung, Garmin and others that share with your phone's health app. Band not listed? The Health Sync app can copy it into Health Connect."
            : "WHOOP, Oura, Withings, Fitbit, Samsung, Garmin और फ़ोन के हेल्थ ऐप से जुड़ने वाले दूसरे बैंड के साथ काम करता है। आपका बैंड नहीं है? Health Sync ऐप उसे Health Connect में कॉपी कर सकता है।"}
        </p>
      </section>
    </Shell>
  );
}

export function PrivacyPage({ me }: { me: Me }) {
  const [lang] = useLang();
  const en = lang === "en";
  return (
    <Shell me={me} title={en ? "Privacy and consent" : "गोपनीयता और सहमति"} back={{ href: "/account", label: en ? "Account" : "खाता" }}>
      <section className="card px-4 py-1">
        {[
          { t: en ? "Terms, privacy and communications" : "नियम, गोपनीयता और संचार", d: en ? "Accepted at sign-up · version 2 Dec 2026" : "साइन-अप पर स्वीकार · संस्करण 2 दिसंबर 2026" },
          { t: en ? "Accurate health details" : "सही स्वास्थ्य जानकारी", d: en ? "Confirmed at sign-up" : "साइन-अप पर पुष्टि की" },
          { t: en ? "Using my videos and progress to improve Kynex" : "काइनेक्स सुधारने के लिए मेरे वीडियो और प्रगति", d: en ? "Given at sign-up" : "साइन-अप पर दी गई" },
        ].map((r) => (
          <Row key={r.t}>
            <span className="min-w-0 flex-1">
              <span className="block text-body font-semibold">{r.t}</span>
              <span className="block text-xs text-ink-soft">{r.d}</span>
            </span>
            <Badge tone="good">{en ? "Given" : "दी गई"}</Badge>
          </Row>
        ))}
      </section>
      <section className="card px-4 py-1">
        {[
          { icon: "doc" as const, t: en ? "Download my data" : "मेरा डेटा डाउनलोड करें" },
          { icon: "users" as const, t: en ? "Manage Kin access" : "किन की पहुँच" },
          { icon: "eye" as const, t: en ? "Who has viewed my data" : "मेरा डेटा किसने देखा" },
        ].map((r) => (
          <Row key={r.t}>
            <Ico name={r.icon} size={20} className="text-ink-soft" />
            <span className="flex-1 text-body font-semibold">{r.t}</span>
            <span className="text-xs text-ink-faint">{en ? "Coming soon" : "जल्द"}</span>
          </Row>
        ))}
      </section>
      <p className="text-sm text-ink-soft">
        {en
          ? `To change a consent or delete your account, ask ${me.clinic.name}. They'll do it for you.`
          : `सहमति बदलने या खाता हटाने के लिए ${me.clinic.name} से कहें।`}
      </p>
    </Shell>
  );
}

/* ---------------- Staff: Chats (C06) ---------------- */

export function StaffChatsPage({ me }: { me: Me }) {
  return (
    <Shell me={me} title="Chats" wide>
      <section className="card flex flex-col items-center gap-3 p-8 text-center">
        <Tile icon="chat" size={64} />
        <p className="text-title font-bold">Patient chat opens in the next update</p>
        <p className="max-w-md text-sm text-ink-soft">Messages from your patients will appear here, newest first, with unread ones on top.</p>
      </section>
    </Shell>
  );
}
