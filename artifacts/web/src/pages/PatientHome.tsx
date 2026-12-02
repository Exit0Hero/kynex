import { getGetTodayQueryKey, useGetToday, type Me } from "@kynex/api-client-react";
import { useState } from "react";
import { Link } from "wouter";
import { OfferCard } from "../components/Booking.tsx";
import { PlanSheet } from "../components/PlanSheet.tsx";
import { Ico, Ring } from "../components/icons.tsx";
import { Card, Shell } from "../components/Shell.tsx";
import { Badge, Loading } from "../components/ui.tsx";
import { failed, ok } from "../lib/api.ts";
import { dateTimeText, weekdaysText } from "../lib/format.ts";
import { useLang } from "../lib/lang.ts";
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
          {!t.plan ? (
            <section className="card-navy p-5">
              <p className="eyebrow !text-[#FFB15C]">{en ? "Today's session" : "आज का सेशन"}</p>
              <h2 className="mt-1.5 text-[21px] font-bold tracking-tight">{en ? "Your plan is on its way" : "आपकी योजना आ रही है"}</h2>
              <p className="mt-1 text-sm text-[#B7C8D6]">
                {en ? "Your physio hasn't set your plan yet. It will appear here once they do." : "आपके डॉक्टर ने अभी योजना नहीं बनाई है। बनते ही यहाँ दिखेगी।"}
              </p>
            </section>
          ) : (
            <section className="card-navy p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="eyebrow !text-[#FFB15C]">{en ? "Today's session" : "आज का सेशन"}</p>
                  <h2 className="mt-1.5 text-[21px] font-bold tracking-tight">
                    {t.timesPerDay === 0 ? (en ? "Rest day" : "आराम का दिन") : `${todayItems.length} ${en ? (todayItems.length === 1 ? "exercise" : "exercises") : "व्यायाम"}`}
                  </h2>
                  <p className="mt-1 text-sm text-[#B7C8D6]">
                    {en
                      ? `${Math.min(t.sessionsDoneToday, t.timesPerDay)} of ${t.timesPerDay} session${t.timesPerDay === 1 ? "" : "s"} done today`
                      : `${Math.min(t.sessionsDoneToday, t.timesPerDay)} / ${t.timesPerDay} सेशन पूरे`}
                  </p>
                </div>
                <Ring pct={todayItems.length ? doneCount / todayItems.length : 0} label={`${doneCount}/${todayItems.length}`} className="text-[#F7F5EF]" />
              </div>
              {t.plan.note && <p className="mt-4 rounded-2xl bg-white/10 p-3 text-sm">{t.plan.note}</p>}
              <Link href="/session" className="btn-primary mt-5">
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
              <p className="mt-3 text-xs text-[#B7C8D6]">
                {en ? "The camera counts your reps. Your video stays on this phone." : "कैमरा आपके रेप गिनता है। आपका वीडियो इसी फ़ोन पर रहता है।"}
              </p>
            </section>
          )}

          {todayItems.length > 0 && (
            <section className="card px-4 py-1">
              {todayItems.map((i) => {
                const done = doneIds.includes(i.id);
                return (
                  <div key={i.id} className="flex items-center gap-3.5 border-b border-[#EFEBE2] py-3 last:border-b-0">
                    <span className={`grid size-11 place-items-center rounded-2xl ${done ? "bg-good-soft text-good" : "bg-accent-50 text-accent-600"}`}>
                      <Ico name={done ? "check" : "dumbbell"} size={20} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15.5px] font-semibold tracking-tight">{i.exercise.name[lang]}</span>
                      <span className="block text-sm text-ink-soft">
                        {i.sets} × {i.reps ? `${i.reps} ${en ? "reps" : "बार"}` : `${i.holdSeconds} ${en ? "s hold" : "सेकंड"}`}
                        {i.side !== "both" ? ` · ${i.side}` : ""}
                      </span>
                    </span>
                  </div>
                );
              })}
            </section>
          )}

          <div className="grid grid-cols-2 gap-3">
            <Link href={t.lastSession ? `/reports/${t.lastSession.id}` : "/reports"} className="card p-4">
              <span className="flex items-center gap-2 text-xs font-semibold text-ink-soft">
                <Ico name="flame" size={18} className="text-accent-500" />
                {en ? "Last session" : "पिछला सेशन"}
              </span>
              {t.lastSession ? (
                <>
                  <span className="mt-2 block text-[30px] font-bold leading-none tracking-[-0.03em]">
                    {t.lastSession.repsFull} <span className="text-sm font-medium text-ink-soft">{en ? "reps" : "रेप"}</span>
                  </span>
                  <span className="mt-1 block text-xs text-ink-soft">{dateTimeText(t.lastSession.startedAt, lang)}</span>
                  {t.lastSession.reviewed && <Badge tone="good">{en ? "Doctor reviewed" : "डॉक्टर ने देखा"}</Badge>}
                </>
              ) : (
                <span className="mt-2 block text-sm text-ink-soft">{en ? "No sessions yet" : "अभी कोई सेशन नहीं"}</span>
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
                  <span className="mt-1 block text-xs text-ink-soft">{t.nextAppointment.visitType.name}</span>
                  {t.nextAppointment.status === "booked" && (
                    <span className="mt-1 block text-xs font-semibold text-accent-600">{en ? "Waiting for the clinic" : "क्लिनिक की पुष्टि का इंतज़ार"}</span>
                  )}
                </>
              ) : (
                <span className="mt-2 block text-sm text-ink-soft">{en ? "Book a visit" : "विज़िट बुक करें"}</span>
              )}
            </Link>
          </div>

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

          {symptom ? (
            <SymptomForm lang={lang} sessionId={null} onClose={() => setSymptom(false)} />
          ) : (
            <button type="button" className="btn-secondary" onClick={() => setSymptom(true)}>
              <Ico name="alert" size={18} className="text-accent-600" />
              {en ? "Report a symptom to my clinic" : "क्लिनिक को लक्षण बताइए"}
            </button>
          )}
        </>
      )}
    </Shell>
  );
}
