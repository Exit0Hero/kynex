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
import { useMemo, useState, type ReactNode } from "react";
import { Link } from "wouter";
import { Avatar, Ico, Ring, type IconName } from "../../components/icons.tsx";
import { LangSwitch } from "../../components/LangSwitch.tsx";
import { EngineSwitch } from "../../components/EngineSwitch.tsx";
import { LookSwitch } from "../../components/LookSwitch.tsx";
import { SectionTitle, Shell, SignOutButton } from "../../components/Shell.tsx";
import { Badge, Loading } from "../../components/ui.tsx";
import { ok } from "../../lib/api.ts";
import { dateTimeText } from "../../lib/format.ts";
import { useLang } from "../../lib/lang.ts";
import { biometricOn, hasPin } from "../../lib/pin.ts";
import { bodyArt, doneSessions, goalStages, painSeries, streakDays } from "../../lib/progress.ts";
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

function goalText(goal?: { choice?: string; text?: string }) {
  if (!goal) return undefined;
  return goal.text?.trim() || (goal.choice && goal.choice !== "Write my own" ? goal.choice : undefined);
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
  const cls = "flex w-full items-center gap-3.5 border-b border-[#EFEBE2] py-3.5 text-left last:border-b-0";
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

/* ---------------- Progress (P11) ---------------- */

export function ProgressPage({ me }: { me: Me }) {
  const [lang] = useLang();
  const en = lang === "en";
  const sessions = useSessions();
  const [tab, setTab] = useState<"pain" | "sessions">("pain");
  const done = sessions ? doneSessions(sessions) : [];
  const pain = sessions ? painSeries(sessions) : [];
  const latest = pain[pain.length - 1];
  const first = pain[0];
  const streak = sessions ? streakDays(sessions) : 0;

  return (
    <Shell me={me} title={en ? "Progress" : "प्रगति"} subtitle={sessions ? `${done.length} ${en ? (done.length === 1 ? "session done" : "sessions done") : "सेशन पूरे"}` : undefined}>
      <div className="flex rounded-full bg-cream p-1">
        {(["pain", "sessions"] as const).map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={tab === k}
            onClick={() => setTab(k)}
            className={`flex-1 rounded-full px-3 py-2.5 text-[15px] font-semibold ${tab === k ? "bg-white text-ink shadow-[0_1px_4px_rgba(0,0,0,.1)]" : "text-ink-soft"}`}
          >
            {k === "pain" ? (en ? "Pain" : "दर्द") : en ? "Sessions" : "सेशन"}
          </button>
        ))}
      </div>

      {!sessions ? (
        <Loading />
      ) : tab === "pain" ? (
        <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
          <div className="flex flex-col gap-4">
            <section className="card p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-ink-soft">{en ? "Pain before your last session" : "पिछले सेशन से पहले दर्द"}</p>
                  <p className="text-[34px] font-bold tracking-[-0.03em]">
                    {latest ?? "–"}
                    <span className="text-sm font-medium text-ink-soft">/10</span>
                  </p>
                </div>
                {first !== undefined && latest !== undefined && pain.length > 1 && (
                  <Badge tone={latest < first ? "good" : latest > first ? "bad" : "plain"}>
                    {latest < first ? (en ? `Down from ${first}` : `${first} से कम`) : latest > first ? (en ? `Up from ${first}` : `${first} से ज़्यादा`) : en ? "No change" : "कोई बदलाव नहीं"}
                  </Badge>
                )}
              </div>
              <PainChart points={pain} />
              {pain.length < 2 && (
                <p className="mt-2 text-sm text-ink-soft">
                  {en ? "Your pain line appears here after two or more sessions." : "दो या ज़्यादा सेशन के बाद दर्द की रेखा यहाँ दिखेगी।"}
                </p>
              )}
            </section>
            <div className="grid grid-cols-2 gap-3">
              <Stat icon="flame" label={en ? "Streak" : "लगातार"} value={streak} unit={en ? "days" : "दिन"} />
              <Stat icon="check" label={en ? "Sessions" : "सेशन"} value={done.length} unit={en ? "done" : "पूरे"} />
            </div>
          </div>
          <div className="flex flex-col gap-4">
            <Link href="/progress/body" className="card flex items-center gap-4 p-4">
              <span className="flex h-[170px] w-[110px] shrink-0 justify-center overflow-hidden rounded-2xl bg-[#F4EFE6]">
                <img src="/art/lowback.webp" alt="" className="h-[170px] max-w-none" />
              </span>
              <span className="flex flex-col gap-2">
                <span className="text-[16.5px] font-semibold">{en ? "Recovery Body" : "रिकवरी बॉडी"}</span>
                <span className="text-sm text-ink-soft">{en ? "See the areas you're working on, on the 3D body." : "जिन हिस्सों पर आप काम कर रहे हैं, 3D शरीर पर देखें।"}</span>
                <Ico name="chev" size={18} className="text-ink-faint" />
              </span>
            </Link>
            <Link href="/progress/achievements" className="card-navy flex items-center gap-4 p-4">
              <Medal icon="star" locked={done.length === 0} size={52} />
              <span className="flex-1">
                <span className="block text-xs font-bold text-[#FFB15C]">{en ? "ACHIEVEMENTS" : "उपलब्धियाँ"}</span>
                <span className="block text-[15.5px] font-semibold">{en ? "Badges for sessions and streaks" : "सेशन और लगातार दिनों के बैज"}</span>
              </span>
              <Ico name="chev" size={18} className="text-[#FFB15C]" />
            </Link>
            <Link href="/progress/goal" className="card flex items-center gap-4 p-4">
              <Tile icon="mountain" />
              <span className="flex-1">
                <span className="block text-xs font-semibold text-ink-soft">{en ? "Life Goal" : "जीवन लक्ष्य"}</span>
                <span className="block text-[15.5px] font-semibold">{en ? "See your goal and its stages" : "अपना लक्ष्य और उसके चरण देखें"}</span>
              </span>
              <Ico name="chev" size={18} className="text-ink-faint" />
            </Link>
          </div>
        </div>
      ) : !sessions.length ? (
        <p className="card p-5 text-sm text-ink-soft">{en ? "No sessions yet. Your report appears here after each session." : "अभी कोई सेशन नहीं। हर सेशन के बाद रिपोर्ट यहाँ दिखेगी।"}</p>
      ) : (
        <section className="card px-4 py-1">
          {sessions.map((s) => (
            <Row key={s.id} href={`/reports/${s.id}`}>
              <Tile icon={s.status === "red-flag" ? "alert" : "check"} tone={s.status === "red-flag" ? "red" : "green"} size={44} />
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-semibold">{dateTimeText(s.startedAt, lang)}</span>
                <span className="block text-sm text-ink-soft">
                  {s.status === "red-flag"
                    ? en
                      ? "Stopped at the check-in"
                      : "जाँच पर रोका गया"
                    : `${s.exercises} ${en ? "exercises" : "व्यायाम"} · ${s.repsFull} ${en ? "full reps" : "पूरे रेप"} · ${en ? "pain" : "दर्द"} ${s.painBefore ?? "–"} → ${s.painAfter ?? "–"}`}
                </span>
              </span>
              {s.reviewed && <Badge tone="good">{en ? "Reviewed" : "देखा गया"}</Badge>}
              <Ico name="chev" size={18} className="text-ink-faint" />
            </Row>
          ))}
        </section>
      )}
    </Shell>
  );
}

function Stat({ icon, label, value, unit }: { icon: IconName; label: string; value: number | string; unit: string }) {
  return (
    <div className="card p-4">
      <span className="flex items-center gap-2 text-xs font-semibold text-ink-soft">
        <Ico name={icon} size={18} className="text-accent-500" />
        {label}
      </span>
      <span className="mt-2 block text-[30px] font-bold leading-none tracking-[-0.03em]">
        {value} <span className="text-sm font-medium text-ink-soft">{unit}</span>
      </span>
    </div>
  );
}

function PainChart({ points }: { points: number[] }) {
  if (points.length < 2) return null;
  const w = 360;
  const h = 110;
  const step = (w - 40) / (points.length - 1);
  const xy = points.map((v, i) => [20 + i * step, 100 - v * 9] as const);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="mt-2 block h-[110px] w-full" role="img" aria-label="Pain before each session">
      <polyline points={xy.map(([x, y]) => `${x},${y}`).join(" ")} fill="none" stroke="#FF7800" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
      {xy.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={3.5} fill="#fff" stroke="#FF7800" strokeWidth={2} />
      ))}
    </svg>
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
            <p className="text-[16.5px] font-semibold">{en ? `${done} completed so far` : `अब तक ${done} पूरे`}</p>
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
  const goal = goalText(useGoal());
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
    <Shell me={me} title={en ? "Achievements" : "उपलब्धियाँ"} back={{ href: "/progress", label: en ? "Progress" : "प्रगति" }}>
      <section className="card-navy flex items-center gap-4 p-4">
        <Medal icon="star" locked={done === 0} size={60} />
        <div>
          <p className="text-xs font-bold text-[#FFB15C]">{en ? `${badges.filter((b) => b.got).length} OF ${badges.length} BADGES` : `${badges.length} में से ${badges.filter((b) => b.got).length} बैज`}</p>
          <p className="text-[16.5px] font-semibold">{next ? (en ? `Next: ${next.label}` : `अगला: ${next.label}`) : en ? "All badges earned" : "सभी बैज मिल गए"}</p>
        </div>
      </section>
      <SectionTitle>{en ? "Badges" : "बैज"}</SectionTitle>
      <div className="grid grid-cols-3 gap-2.5 md:grid-cols-6">
        {badges.map((b) => (
          <div key={b.label} className="card flex flex-col items-center gap-2 px-2 py-3.5 text-center">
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
  const goal = goalText(useGoal());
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
          <h2 className="mt-1 text-[21px] font-bold tracking-tight">{goal ?? (en ? "Pick your goal" : "अपना लक्ष्य चुनें")}</h2>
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
            <span className="flex-1 text-sm font-semibold">{s.label === "Your goal" && goal ? goal : s.label}</span>
            <span className="text-xs text-ink-faint">{s.done ? (en ? "Done" : "पूरा") : ""}</span>
          </Row>
        ))}
      </section>
    </Shell>
  );
}

/* ---------------- Care (P16) ---------------- */

export function CarePage({ me }: { me: Me }) {
  const [lang] = useLang();
  const en = lang === "en";
  const todayQ = useGetToday({ query: { queryKey: getGetTodayQueryKey() } });
  const today = ok(todayQ);
  const [urgent, setUrgent] = useState(false);
  const physio = today?.plan?.updatedByName;
  return (
    <Shell me={me} title={en ? "Care" : "देखभाल"}>
      <div className="grid grid-cols-2 gap-3">
        <Link href="/care/chat" className="card p-4 [background:radial-gradient(90%_120%_at_100%_0%,rgba(255,120,0,.18),transparent_55%),radial-gradient(80%_90%_at_0%_100%,rgba(255,217,181,.6),transparent_60%),#fff]">
          <Tile icon="chat" />
          <span className="mt-2.5 block text-[16.5px] font-semibold">{en ? "Chat" : "चैट"}</span>
          <span className="block text-xs text-ink-soft">{en ? "Message your physio" : "अपने फ़िज़ियो को लिखें"}</span>
        </Link>
        <Link href="/visits" className="card p-4">
          <Tile icon="video" tone="blue" />
          <span className="mt-2.5 block text-[16.5px] font-semibold">{en ? "Visits" : "विज़िट"}</span>
          <span className="block text-xs text-ink-soft">
            {today?.nextAppointment ? dateTimeText(today.nextAppointment.startsAt, lang) : en ? "Book a visit" : "विज़िट बुक करें"}
          </span>
        </Link>
      </div>
      <SectionTitle>{en ? "Your care team" : "आपकी देखभाल टीम"}</SectionTitle>
      <section className="card px-4 py-1">
        <Row>
          <Avatar name={physio ?? "QI Spine"} size={48} />
          <span className="flex-1">
            <span className="block text-[15.5px] font-semibold">{physio ?? (en ? "Your physio" : "आपके फ़िज़ियो")}</span>
            <span className="block text-sm text-ink-soft">{physio ? (en ? `Your physio · ${me.clinic.name}` : `आपके फ़िज़ियो · ${me.clinic.name}`) : en ? "Appears here once your plan is set" : "योजना बनते ही यहाँ दिखेंगे"}</span>
          </span>
        </Row>
        <Row>
          <Avatar name="Care Team" size={48} />
          <span className="flex-1">
            <span className="block text-[15.5px] font-semibold">{en ? `${me.clinic.name} care team` : `${me.clinic.name} देखभाल टीम`}</span>
            <span className="block text-sm text-ink-soft">{en ? "Reviews your sessions and symptoms" : "आपके सेशन और लक्षण देखती है"}</span>
          </span>
        </Row>
      </section>
      {urgent ? (
        <SymptomForm lang={lang} sessionId={null} onClose={() => setUrgent(false)} />
      ) : (
        <button type="button" onClick={() => setUrgent(true)} className="card flex items-center gap-3.5 !border-[#F3C7C7] p-4 text-left">
          <Tile icon="alert" tone="red" />
          <span className="flex-1">
            <span className="block text-[15px] font-semibold">{en ? "Urgent help" : "तुरंत मदद"}</span>
            <span className="block text-xs text-ink-soft">{en ? "Severe pain or a new symptom" : "तेज़ दर्द या नया लक्षण"}</span>
          </span>
          <Ico name="chev" size={18} className="text-ink-faint" />
        </button>
      )}
      <p className="text-center text-xs text-ink-faint">{en ? "In an emergency, call 112." : "आपात स्थिति में 112 पर कॉल करें।"}</p>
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
        <div className="mt-3 max-w-[84%] rounded-[22px_22px_22px_6px] border border-[#ECE8DE] bg-white px-4 py-3 text-[15.5px]">
          {en
            ? "Chat with your physio opens in the next update. Until then, use Urgent help on the Care page for anything that can't wait."
            : "फ़िज़ियो से चैट अगले अपडेट में खुलेगी। तब तक जो इंतज़ार नहीं कर सकता, उसके लिए देखभाल पेज पर तुरंत मदद का उपयोग करें।"}
        </div>
        <div className="flex-1" />
        <div className="mt-6 flex items-center gap-3">
          <span className="grid size-11 place-items-center rounded-full border border-line bg-white text-ink-faint">
            <Ico name="plus" size={20} />
          </span>
          <input disabled placeholder={en ? "Message" : "संदेश"} className="field min-w-0 flex-1 py-3 text-[15px] disabled:opacity-60" />
          <span className="grid size-[50px] place-items-center rounded-full bg-accent-500 text-ink opacity-50">
            <Ico name="mic" size={22} />
          </span>
        </div>
      </div>
    </Shell>
  );
}

/* ---------------- Kin (P20) ---------------- */

export function KinPage({ me }: { me: Me }) {
  const [lang] = useLang();
  const en = lang === "en";
  return (
    <Shell me={me} title="Kynex Kin">
      <section className="card p-5 [background:radial-gradient(90%_120%_at_100%_0%,rgba(255,120,0,.18),transparent_55%),radial-gradient(80%_90%_at_0%_100%,rgba(255,217,181,.6),transparent_60%),#fff]">
        <div className="flex items-center gap-3">
          <Tile icon="users" />
          <div>
            <p className="text-[16.5px] font-semibold">{en ? "No one cheering yet" : "अभी कोई साथ नहीं"}</p>
            <p className="text-sm text-ink-soft">{en ? "You decide what each person can see" : "हर व्यक्ति क्या देख सकता है, आप तय करते हैं"}</p>
          </div>
        </div>
      </section>
      <section className="card px-4 py-1">
        {[
          { icon: "check" as const, t: en ? "Streak and sessions done" : "लगातार दिन और पूरे सेशन" },
          { icon: "mountain" as const, t: en ? "Life Goal progress" : "जीवन लक्ष्य की प्रगति" },
          { icon: "heart" as const, t: en ? "Cheers and video messages" : "शाबाशी और वीडियो संदेश" },
        ].map((r) => (
          <Row key={r.t}>
            <Tile icon={r.icon} tone="blue" size={40} />
            <span className="flex-1 text-[15px] font-semibold">{r.t}</span>
          </Row>
        ))}
      </section>
      <button type="button" disabled className="btn-secondary opacity-60">
        <Ico name="plus" size={18} /> {en ? "Invite family (coming soon)" : "परिवार को बुलाएँ (जल्द)"}
      </button>
    </Shell>
  );
}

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
  const yours = shown.filter((e) => mine.has(e.slug));
  const others = shown.filter((e) => !mine.has(e.slug));
  const item = (e: (typeof shown)[number]) => (
    <Row key={e.slug} href={`/learn/${e.slug}`}>
      <span className="flex h-14 w-12 shrink-0 justify-center overflow-hidden rounded-[14px] bg-[#F4EFE6]">
        <img src={bodyArt(e.region)} alt="" className="-mt-1.5 h-[112px] max-w-none" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold">{e.name[lang]}</span>
        <span className="line-clamp-1 block text-xs text-ink-soft">{e.summary[lang]}</span>
      </span>
      <Ico name="chev" size={18} className="text-ink-faint" />
    </Row>
  );
  return (
    <Shell me={me} title={en ? "Learn" : "सीखें"} aside={<LangSwitch />}>
      <label className="field flex items-center gap-2.5 py-3">
        <Ico name="search" size={18} className="text-ink-faint" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={en ? "Search exercises" : "व्यायाम खोजें"}
          className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:font-normal placeholder:text-[#a0a9b0]"
        />
      </label>
      <section className="card-navy flex items-center gap-3.5 overflow-hidden p-0">
        <div className="flex-1 p-5">
          <p className="text-xs font-bold text-[#FFB15C]">{en ? "HOW KYNEX WORKS" : "काइनेक्स कैसे काम करता है"}</p>
          <p className="mt-1 text-[16.5px] font-semibold">{en ? "Your camera counts each rep and checks your form" : "आपका कैमरा हर रेप गिनता है और तरीका जाँचता है"}</p>
          <p className="mt-1 text-sm text-[#B7C8D6]">{en ? "The video stays on your phone. Only the counts and scores reach your physio." : "वीडियो आपके फ़ोन पर रहता है। केवल गिनती और स्कोर फ़िज़ियो तक जाते हैं।"}</p>
        </div>
        <img src="/art/lowback34.webp" alt="" className="-mb-6 h-[130px] max-w-none self-end" />
      </section>
      {!list ? (
        <Loading />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {yours.length > 0 && (
            <div className="flex flex-col gap-2">
              <SectionTitle>{en ? "Your exercises" : "आपके व्यायाम"}</SectionTitle>
              <section className="card px-4 py-1">{yours.map(item)}</section>
            </div>
          )}
          <div className="flex flex-col gap-2">
            <SectionTitle>{en ? "All exercises" : "सभी व्यायाम"}</SectionTitle>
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
  const [lang] = useLang();
  const en = lang === "en";
  const age = ageOf(me.dateOfBirth);
  const line = [me.mobile, age !== undefined ? `${age} ${en ? "years" : "वर्ष"}` : undefined, me.city].filter(Boolean).join(" · ");
  const rows: { icon: IconName; t: string; d: string; href?: string; right?: ReactNode }[] = [
    { icon: "user", t: en ? "Edit profile" : "प्रोफ़ाइल बदलें", d: [me.displayName, me.city].filter(Boolean).join(", "), href: "/account/profile" },
    { icon: "globe", t: en ? "Language" : "भाषा", d: en ? "English or Hindi" : "अंग्रेज़ी या हिंदी", right: <LangSwitch /> },
    { icon: "speaker", t: en ? "Session sounds" : "सेशन की आवाज़ें", d: en ? "Rep counts and cues" : "रेप गिनती और संकेत", href: "/settings" },
    { icon: "lock", t: en ? "PIN and fingerprint" : "पिन और फ़िंगरप्रिंट", d: hasPin() ? (biometricOn() ? (en ? "PIN on · fingerprint on" : "पिन चालू · फ़िंगरप्रिंट चालू") : en ? "PIN on · fingerprint off" : "पिन चालू · फ़िंगरप्रिंट बंद") : en ? "Set a PIN" : "पिन बनाएँ", href: "/account/security" },
    { icon: "activity", t: en ? "Your band" : "आपका बैंड", d: en ? "Sleep, steps and heart rate" : "नींद, कदम और धड़कन", href: "/account/band" },
    { icon: "cam", t: en ? "App permissions" : "ऐप अनुमतियाँ", d: en ? "Camera, microphone, contacts, notifications" : "कैमरा, माइक, संपर्क, सूचनाएँ", href: "/permissions" },
    { icon: "shield", t: en ? "Privacy and consent" : "गोपनीयता और सहमति", d: en ? "Consents given at sign-up" : "साइन-अप पर दी गई सहमति", href: "/privacy" },
    { icon: "doc", t: en ? "My questionnaire" : "मेरी प्रश्नावली", d: en ? "Your answers for your physio" : "फ़िज़ियो के लिए आपके जवाब", href: "/questionnaire" },
  ];
  return (
    <Shell me={me} title={en ? "Account" : "खाता"} back={{ href: "/", label: en ? "Today" : "आज" }}>
      <div className="flex items-center gap-3.5">
        <Avatar name={me.displayName} size={72} />
        <div className="min-w-0">
          <p className="truncate text-[21px] font-bold tracking-tight">{me.displayName}</p>
          <p className="truncate text-sm text-ink-soft">{line}</p>
        </div>
      </div>
      <section className="card px-4 py-1">
        {rows.map((r) => (
          <Row key={r.t} href={r.href}>
            <Tile icon={r.icon} tone="blue" size={40} />
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-semibold">{r.t}</span>
              <span className="block truncate text-xs text-ink-soft">{r.d}</span>
            </span>
            {r.right ?? (r.href ? <Ico name="chev" size={18} className="text-ink-faint" /> : null)}
          </Row>
        ))}
      </section>
      {me.testAccount && (
        <section className="card flex flex-col gap-2 p-4">
          <p className="eyebrow">{en ? "Test account" : "टेस्ट अकाउंट"}</p>
          <p className="font-semibold">{en ? "Which look?" : "कौन-सा रूप?"}</p>
          <LookSwitch lang={lang} />
          <p className="mt-2 font-semibold">{en ? "Motion engine" : "मोशन इंजन"}</p>
          <EngineSwitch lang={lang} />
          <p className="text-xs text-ink-soft">
            {en
              ? "Development build: which engine counts reps and checks form. Applies from the next exercise."
              : "डेवलपमेंट बिल्ड: कौन-सा इंजन गिनती और फ़ॉर्म जाँच करता है। अगले व्यायाम से लागू।"}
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
      {me.testAccount && <StartAgainCard en={en} />}
      <SignOutButton className="btn-secondary gap-2 !text-bad disabled:opacity-50" label={en ? "Sign out" : "साइन आउट"} />
    </Shell>
  );
}

/** Test accounts only: wipe the journey and go back to the first sign-up step. */
function StartAgainCard({ en }: { en: boolean }) {
  const startAgain = useStartAgain({ mutation: { onSuccess: () => window.location.assign("/") } });
  return (
    <section className="flex flex-col gap-2 rounded-3xl border border-dashed border-field p-4">
      <p className="text-[15px] font-semibold">{en ? "Test account" : "टेस्ट खाता"}</p>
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
              <span className="block text-[15px] font-semibold">{r.t}</span>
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
              <span className="block text-[15px] font-semibold">{r.t}</span>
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
            <span className="flex-1 text-[15px] font-semibold">{r.t}</span>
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
        <p className="text-[18px] font-bold">Patient chat opens in the next update</p>
        <p className="max-w-md text-sm text-ink-soft">Messages from your patients will appear here, newest first, with unread ones on top.</p>
      </section>
    </Shell>
  );
}
