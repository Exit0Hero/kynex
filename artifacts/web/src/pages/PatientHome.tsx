import { getGetTodayQueryKey, getListMySessionsQueryKey, useGetToday, useListMySessions, type Me } from "@kynex/api-client-react";
import { useState } from "react";
import { Link } from "wouter";
import { OfferCard } from "../components/Booking.tsx";
import { PlanSheet } from "../components/PlanSheet.tsx";
import { Avatar, Ico, Ring } from "../components/icons.tsx";
import { bodyArt, streakDays } from "../lib/progress.ts";
import { Card, Shell } from "../components/Shell.tsx";
import { Badge, Loading } from "../components/ui.tsx";
import { failed, ok } from "../lib/api.ts";
import { dateTimeText, weekdaysText } from "../lib/format.ts";
import { useLang } from "../lib/lang.ts";
import { regionLabel } from "../lib/labels.ts";
import { SymptomForm } from "./patient/SessionPlayer.tsx";

/** The patient's day: today's exercises, the start button, visits and offers. */
export function PatientHome({ me }: { me: Me }) {
  const [lang] = useLang();
  const q = useGetToday({ query: { queryKey: getGetTodayQueryKey() } });
  const t = ok(q);
  const [symptom, setSymptom] = useState(false);
  const en = lang === "en";

  const hour = new Date().getHours();
  const greeting = en ? (hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening") : "नमस्ते";
  const firstName = me.displayName.split(/\s+/)[0] ?? me.displayName;
  const dateLine = new Date().toLocaleDateString(en ? "en-IN" : "hi-IN", { weekday: "long", day: "numeric", month: "long" });
  const todayItems = t?.plan ? t.plan.items.filter((i) => i.today || t.timesPerDay === 0) : [];
  const doneIds = t?.inProgress?.doneItemIds ?? [];
  const doneCount = todayItems.filter((i) => doneIds.includes(i.id)).length;
  const sessionsQ = useListMySessions({ query: { queryKey: getListMySessionsQueryKey() } });
  const sessions = ok(sessionsQ)?.sessions;
  const streak = sessions ? streakDays(sessions) : 0;
  const physio = t?.plan?.updatedByName;
  // Today's card (approved 3 Dec): about how long, which body areas, and the next exercise.
  const minutes = sessionMinutes(todayItems);
  const areas = [...new Set(todayItems.map((i) => regionLabel(i.exercise.region, lang)))];
  const next = todayItems.find((i) => !doneIds.includes(i.id));

  return (
    <Shell me={me} title={`${greeting}, ${firstName}`} subtitle={dateLine}>
      {me.onboarding.questionnaireNeeded && !me.onboarding.planPromptHidden && <PlanSheet />}
      {!t ? (
        failed(q) ? <p className="text-bad">{failed(q)}</p> : <Loading />
      ) : (
        <>
          {t.offers.map((o) => (
            <OfferCard key={o.id} entry={o} />
          ))}
          <div className="grid gap-4 lg:grid-cols-[1.55fr_1fr] lg:items-start lg:gap-5">
            <div className="flex flex-col gap-4">
              <section className="card-navy relative overflow-hidden p-5 lg:min-h-[280px] lg:p-7">
                <img src="/art/lowback34.webp" alt="" className="pointer-events-none absolute -bottom-16 right-6 hidden h-[360px] max-w-none opacity-95 drop-shadow-[0_0_30px_rgba(255,138,31,.35)] lg:block" />
                <div className="relative lg:max-w-[58%]">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="eyebrow !text-[#FFB15C]">{en ? "Today's session" : "आज का सेशन"}</p>
                      <h2 className="mt-1.5 text-[21px] font-bold tracking-tight lg:text-[30px]">
                        {!t.plan
                          ? en
                            ? "Your plan is on its way"
                            : "आपकी योजना आ रही है"
                          : t.timesPerDay === 0
                            ? en
                              ? "Rest day"
                              : "आराम का दिन"
                            : `${todayItems.length} ${en ? (todayItems.length === 1 ? "exercise" : "exercises") : "व्यायाम"}`}
                      </h2>
                      <p className="mt-1 text-sm text-[#B7C8D6]">
                        {!t.plan
                          ? en
                            ? "Your physio hasn't set your plan yet. It will appear here once they do."
                            : "आपके डॉक्टर ने अभी योजना नहीं बनाई है। बनते ही यहाँ दिखेगी।"
                          : t.timesPerDay === 0 || todayItems.length === 0
                            ? physio
                              ? en
                                ? `Set by ${physio}`
                                : `${physio} द्वारा`
                              : ""
                            : [en ? `About ${minutes} min` : `लगभग ${minutes} मिनट`, areas.join(" · ")].filter(Boolean).join(" · ")}
                      </p>
                      {t.plan && todayItems.length > 0 && (physio || t.timesPerDay > 1) && (
                        <p className="mt-0.5 text-xs text-[#B7C8D6]">
                          {[
                            physio ? (en ? `Set by ${physio}` : `${physio} द्वारा`) : "",
                            t.timesPerDay > 1 ? (en ? `${Math.min(t.sessionsDoneToday, t.timesPerDay)} of ${t.timesPerDay} sessions done today` : `आज ${Math.min(t.sessionsDoneToday, t.timesPerDay)} / ${t.timesPerDay} सेशन पूरे`) : "",
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                      )}
                    </div>
                    {t.plan && (
                      <Ring pct={todayItems.length ? doneCount / todayItems.length : 0} label={`${doneCount}/${todayItems.length}`} className="text-[#F7F5EF] lg:hidden" />
                    )}
                  </div>
                  {next && (
                    <div className="mt-4 rounded-2xl bg-white/10 px-4 py-3">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#FFB15C]">{en ? "Next" : "अगला"}</p>
                      <p className="mt-0.5 font-semibold">{next.exercise.name[lang]}</p>
                      <p className="text-sm text-[#B7C8D6]">
                        {next.sets} × {next.reps ? `${next.reps}${next.exercise.laterality === "unilateral" && next.side === "both" ? (en ? " each side" : " हर तरफ़") : en ? " reps" : " बार"}` : `${next.holdSeconds} ${en ? "s hold" : "सेकंड"}`}
                        {next.exercise.laterality === "unilateral" ? (next.side === "both" ? (en ? " · left, then right" : " · पहले बायाँ, फिर दायाँ") : ` · ${next.side === "left" ? (en ? "left side" : "बायाँ") : en ? "right side" : "दायाँ"}`) : ""}
                      </p>
                    </div>
                  )}
                  {t.plan?.note && <p className="mt-4 rounded-2xl bg-white/10 p-3 text-sm">{t.plan.note}</p>}
                  {t.plan && (
                    <Link href="/session" className="btn-primary mt-5 lg:w-60">
                      <Ico name="play" size={18} />
                      {t.inProgress
                        ? en
                          ? "Continue session"
                          : "सेशन जारी रखें"
                        : t.sessionsDoneToday >= t.timesPerDay && t.timesPerDay > 0
                          ? en
                            ? "Do an extra session"
                            : "एक और सेशन करें"
                          : en
                            ? "Start session"
                            : "सेशन शुरू करें"}
                    </Link>
                  )}
                </div>
              </section>
              {!t.plan && <PlanTracker me={me} en={en} />}

              {todayItems.length > 0 && (
                <section className="card px-4 py-1">
                  {todayItems.map((i) => {
                    const done = doneIds.includes(i.id);
                    return (
                      <div key={i.id} className="flex items-center gap-3.5 border-b border-[#EFEBE2] py-3 last:border-b-0">
                        <span className="flex h-[60px] w-[52px] shrink-0 justify-center overflow-hidden rounded-[14px] bg-[#F4EFE6]">
                          <img src={bodyArt(i.exercise.region)} alt="" className="-mt-1.5 h-[120px] max-w-none" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[15.5px] font-semibold tracking-tight">{i.exercise.name[lang]}</span>
                          <span className="block text-sm text-ink-soft">
                            {i.sets} × {i.reps ? `${i.reps} ${en ? "reps" : "बार"}` : `${i.holdSeconds} ${en ? "s hold" : "सेकंड"}`}
                            {i.side !== "both" ? ` · ${i.side}` : ""}
                          </span>
                        </span>
                        {done ? (
                          <span className="grid size-7 place-items-center rounded-full bg-good-soft text-good">
                            <Ico name="check" size={16} stroke={2.6} />
                          </span>
                        ) : (
                          <Link href={`/learn/${i.exercise.slug}`} aria-label={en ? "About this exercise" : "इस व्यायाम के बारे में"} className="text-[#9AA6AF]">
                            <Ico name="info" size={20} />
                          </Link>
                        )}
                      </div>
                    );
                  })}
                </section>
              )}

              {t.plan && (
                <Card title={en ? "My whole plan" : "मेरी पूरी योजना"}>
                  <ul className="mt-1 divide-y divide-[#EFEBE2] text-sm">
                    {t.plan.items.map((i) => (
                      <li key={i.id} className="flex justify-between gap-2 py-2.5">
                        <span className="font-medium">{i.exercise.name[lang]}</span>
                        <span className="text-ink-soft">{weekdaysText(i.weekdays, lang)}</span>
                      </li>
                    ))}
                  </ul>
                </Card>
              )}
            </div>

            <div className="flex flex-col gap-4">
              <div className="grid grid-cols-2 gap-3">
                <Link href="/progress" className="card p-4">
                  <span className="flex items-center gap-2 text-xs font-semibold text-ink-soft">
                    <Ico name="flame" size={18} className="text-accent-500" />
                    {en ? "Streak" : "लगातार"}
                  </span>
                  <span className="mt-2 block text-[30px] font-bold leading-none tracking-[-0.03em]">
                    {streak} <span className="text-sm font-medium text-ink-soft">{en ? (streak === 1 ? "day" : "days") : "दिन"}</span>
                  </span>
                  {t.lastSession?.reviewed && (
                    <span className="mt-2 block">
                      <Badge tone="good">{en ? "Doctor reviewed" : "डॉक्टर ने देखा"}</Badge>
                    </span>
                  )}
                </Link>
                <Link href="/visits" className="card p-4">
                  <span className="flex items-center gap-2 text-xs font-semibold text-ink-soft">
                    <Ico name="cal" size={18} className="text-accent-500" />
                    {en ? "Next visit" : "अगली विज़िट"}
                  </span>
                  {t.nextAppointment ? (
                    <>
                      <span className="mt-2 block text-[15px] font-semibold leading-snug">{dateTimeText(t.nextAppointment.startsAt, lang)}</span>
                      {t.nextAppointment.status === "booked" && (
                        <span className="mt-1 block text-xs font-semibold text-accent-600">{en ? "Waiting for the clinic" : "क्लिनिक की पुष्टि का इंतज़ार"}</span>
                      )}
                    </>
                  ) : (
                    <span className="mt-2 block text-sm text-ink-soft">{en ? "Book a visit" : "विज़िट बुक करें"}</span>
                  )}
                </Link>
              </div>

              <Link href="/progress/goal" className="card flex items-center gap-3.5 p-4 [background:radial-gradient(90%_120%_at_100%_0%,rgba(255,120,0,.18),transparent_55%),radial-gradient(80%_90%_at_0%_100%,rgba(255,217,181,.6),transparent_60%),#fff]">
                <span className="grid h-16 w-[86px] shrink-0 place-items-center rounded-2xl bg-[linear-gradient(180deg,#FFE3C4,#E9A877_70%,#5E7453_71%)] text-white">
                  <Ico name="mountain" size={26} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-semibold text-ink-soft">{en ? "Life Goal" : "जीवन लक्ष्य"}</span>
                  <span className="block truncate text-[16.5px] font-semibold">{en ? "See your goal" : "अपना लक्ष्य देखें"}</span>
                </span>
                <Ico name="chev" size={18} className="text-ink-faint" />
              </Link>

              <Link href="/care/chat" className="card flex items-center gap-3.5 p-4">
                <Avatar name={physio ?? me.clinic.name} size={42} />
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-semibold">{physio ?? (en ? "Your care team" : "आपकी देखभाल टीम")}</span>
                  <span className="block text-xs text-ink-soft">{physio ? (en ? "Your physio" : "आपके फ़िज़ियो") : me.clinic.name}</span>
                </span>
                <span className="grid size-10 place-items-center rounded-full border border-line bg-white">
                  <Ico name="chat" size={18} />
                </span>
              </Link>

              {symptom ? (
                <SymptomForm lang={lang} sessionId={null} onClose={() => setSymptom(false)} />
              ) : (
                <button type="button" className="btn-secondary" onClick={() => setSymptom(true)}>
                  <Ico name="alert" size={18} className="text-accent-600" />
                  {en ? "Report a symptom" : "लक्षण बताइए"}
                </button>
              )}
            </div>
          </div>
        </>
      )}
    </Shell>
  );
}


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
      d: answered ? (en ? `${who} is building your exercises` : `${who} आपके व्यायाम चुन रहे हैं`) : en ? "Starts once your answers are in" : "जवाब मिलने के बाद",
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
        <h2 className="text-[16.5px] font-semibold">{en ? "Your care plan" : "आपकी देखभाल योजना"}</h2>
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
                  {st.state === "done" && <Ico name="check" size={14} stroke={3} />}
                </span>
                {i < steps.length - 1 && <span className={`w-0.5 flex-1 ${st.state === "done" ? "bg-good" : "bg-field"}`} />}
              </span>
              <span className="min-w-0 flex-1 pb-4">
                <span className={`block text-[15px] font-semibold ${st.state === "next" ? "text-ink-soft" : ""}`}>{st.t}</span>
                <span className="block text-xs text-ink-soft">{st.d}</span>
              </span>
              {"href" in st && st.href && <Ico name="chev" size={18} className="mt-0.5 text-ink-faint" />}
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
function sessionMinutes(items: { sets: number; reps?: number | null; holdSeconds?: number | null; restSeconds: number; side: string; exercise: { laterality: string } }[]) {
  let s = 0;
  for (const i of items) {
    const sides = i.exercise.laterality === "unilateral" && i.side === "both" ? 2 : 1;
    const perSet = i.reps ? i.reps * 3.5 : (i.holdSeconds ?? 20) + 5;
    const sets = i.sets * sides;
    s += sets * perSet + Math.max(0, sets - 1) * i.restSeconds + 30;
  }
  return Math.max(1, Math.round(s / 60));
}
