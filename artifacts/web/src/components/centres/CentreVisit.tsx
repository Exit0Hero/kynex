import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { bookVisit, cancelVisit, fetchJourney, fetchTimes, JOURNEY_KEY, NotDone, type Centre, type Day, type Journey } from "../../lib/centres/api.ts";
import { bookButton, centreTitle, longDay, monthName, moveButton, nameOf, nowLine, PARTS, partOf, partTime, pill, say, V, WEEK, whyNot } from "../../lib/centres/visit-words.ts";
import { readAsk, readWhen } from "../../lib/centres/when.ts";
import { L, type Lang } from "../../lib/centres/words.ts";
import { agrees, yesOrNo } from "../../lib/assistant/yes-no.ts";
import { addDays, todayDay, weekdayOf } from "../../lib/format.ts";
import { signupVoice, tellVoice, type SignupHeard } from "../../lib/signup/voice.ts";
import { useTapPause } from "../../lib/use-tap-pause.ts";
import { useWide } from "../../lib/use-wide.ts";
import { Sheet } from "../../pages/PatientHome.tsx";
import { useAssistant } from "../next/Assistant.tsx";
import { RoundBack } from "../next/Flow.tsx";
import { KynexAI } from "../next/KynexAI.tsx";
import { NIco } from "../next/NIco.tsx";
import { Page12 } from "../signup12/parts.tsx";

type Slot = { day: string; minute: number; startsAt: string };
const monday = (day: string) => addDays(day, -((weekdayOf(day) + 6) % 7));
const firstOf = (day: string) => `${day.slice(0, 8)}01`;
const nextMonth = (day: string) => firstOf(addDays(firstOf(day), 31));
/** The phone shows two weeks at a time, the computer a whole month, always from a Monday. */
function daysShown(at: string, wide: boolean): string[] {
  const start = wide ? monday(firstOf(at)) : at;
  const n = wide ? Math.ceil((Date.parse(nextMonth(at)) - Date.parse(start)) / (7 * 86_400_000)) * 7 : 14;
  return Array.from({ length: n }, (_, i) => addDays(start, i));
}

/**
 * THE BOOKING CALENDAR (drawings approved 26 Dec 2026). A day, then a time, then one button that says exactly what will
 * be booked. Sundays, past times and taken times stay in sight but cannot be tapped. Once booked, the same page shows
 * the visit, with Directions, Change the time and Cancel; the old time is kept until the new one is booked.
 *
 * It opens from "I'd like to visit" in sign-up (`signup`) and, on its own page, from every "Book my visit" and from the
 * visit's reminders. By voice it works the same way, and books only after a clear yes to the day, time and centre.
 */
export function CentreVisit({ centre, lang, signup = false, onBack, onDone }: { centre: Centre; lang: Lang; signup?: boolean; onBack: () => void; onDone: () => void | Promise<void> }) {
  const ai = useAssistant();
  const qc = useQueryClient();
  const wide = useWide();
  const visit = useQuery({ queryKey: JOURNEY_KEY, queryFn: fetchJourney }).data?.visit ?? null;
  // Another centre chosen while a visit is booked: the visit moves there once a time is booked.
  const elsewhere = !!visit && visit.centre.id !== centre.id;
  const [changing, setChanging] = useState(false);
  const moving = !!visit && (changing || elsewhere);
  const where = elsewhere ? centre : (visit?.centre ?? centre);
  const booked = !!visit && !moving;

  /** Any day of the weeks or the month on the screen. Null: from today. */
  const [at, setAt] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [tab, setTab] = useState<0 | 1 | 2 | null>(null);
  const [slot, setSlot] = useState<Slot | null>(null);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string>();
  /** A free time Kynex offered aloud, waiting for a yes. */
  const offered = useRef<Slot | null>(null);
  useTapPause(`visit:${booked}:${moving}`);

  const today = todayDay();
  const view = at ?? (wide ? today : monday(today));
  const cells = daysShown(view, wide);
  const inView = (d: string) => !wide || d.slice(0, 7) === view.slice(0, 7);
  const from = cells.find((d) => d >= today && inView(d)) ?? today;
  const to = cells.filter(inView).at(-1)!;
  const times = useQuery({ queryKey: ["centre-times", where.id, from, to], queryFn: () => fetchTimes(where.id, from, to), enabled: !booked, staleTime: 20_000 });
  const days = new Map<string, Day>(times.data?.days.map((d) => [d.day, d]) ?? []);
  const day = picked && days.get(picked)?.open ? picked : (times.data?.days.find((d) => d.open)?.day ?? null);
  const slots = (day && days.get(day)?.slots) || [];
  const part = tab ?? partOf(slots.find((s) => s.state === "free")?.minute ?? 0);
  const first = wide ? view.slice(0, 7) <= today.slice(0, 7) : view <= monday(today);
  const last = !times.data || to >= times.data.lastDay;
  const step = (n: 1 | -1) => {
    setPicked(null);
    setSlot(null);
    setTab(null);
    setAt(wide ? (n > 0 ? nextMonth(view) : firstOf(addDays(firstOf(view), -1))) : addDays(view, 14 * n));
  };
  // The last evening of a month: nothing is left on the first page, so the next one opens by itself.
  const emptyStart = at === null && !!times.data && !last && !times.data.days.some((d) => d.open);
  useEffect(() => {
    if (emptyStart) step(1);
  }, [emptyStart]); // eslint-disable-line react-hooks/exhaustive-deps

  const show = (d: string) => {
    setAt(wide ? firstOf(d) : addDays(monday(today), 14 * Math.floor((Date.parse(d) - Date.parse(monday(today))) / (14 * 86_400_000))));
    setPicked(d);
  };
  const choose = (s: Slot) => {
    offered.current = null;
    setNote(undefined);
    show(s.day);
    setTab(partOf(s.minute));
    setSlot(s);
  };
  const change = () => {
    setAsking(false);
    setNote(undefined);
    setSlot(null);
    setTab(null);
    setPicked(null);
    setAt(null);
    setChanging(true);
  };
  const keep = (j: Journey) => {
    qc.setQueryData(JOURNEY_KEY, j);
    // The visit also shows on Care, among the visits and in the reminders.
    void qc.invalidateQueries({ predicate: (q) => q.queryKey[0] !== JOURNEY_KEY[0] && q.queryKey[0] !== "centre-times" });
    void qc.invalidateQueries({ queryKey: ["centre-times"] });
  };
  const said = (e: unknown, minute: number) => (e instanceof NotDone ? (e.why ? whyNot(e.why, minute, lang) : lang === "en" ? e.message : V.offline.hi) : V.offline[lang]);

  /** Books the time, or moves the visit to it. False: it was refused, and the page says why. */
  async function book(s: Slot): Promise<Journey | NotDone | null> {
    if (busy) return null;
    setBusy(true);
    setNote(undefined);
    try {
      const j = await bookVisit(where.id, s.startsAt);
      setChanging(false);
      setSlot(null);
      setTab(null);
      window.scrollTo({ top: 0 });
      keep(j);
      return j;
    } catch (e) {
      setNote(said(e, s.minute));
      setSlot(null);
      show(s.day);
      setTab(partOf(s.minute));
      await qc.invalidateQueries({ queryKey: ["centre-times"] });
      return e instanceof NotDone ? e : null;
    } finally {
      setBusy(false);
    }
  }
  async function cancel(): Promise<boolean> {
    if (busy) return false;
    setBusy(true);
    try {
      keep(await cancelVisit());
      setAsking(false);
      setChanging(false);
      setSlot(null);
      setPicked(null);
      setTab(null);
      setAt(null);
      setNote(V.cancelled[lang]);
      return true;
    } catch (e) {
      setAsking(false);
      setNote(said(e, visit?.minute ?? 0));
      return false;
    } finally {
      setBusy(false);
    }
  }

  // ---- By talking -------------------------------------------------------------------------------------------------
  const question = asking && visit ? say.cancel(visit.day, visit.minute, lang) : booked ? say.booked(visit.centre, visit.day, visit.minute, lang, signup) : slot ? say.confirm(where, slot.day, slot.minute, lang) : moving ? say.again(visit.day, visit.minute, lang) : say.when(where, lang);
  const byVoice = useRef(false);
  /** The nearest free time of that day, looked up fresh. */
  async function nearest(d: string, minute: number): Promise<Slot | null> {
    const free = (await fetchTimes(where.id, d, d)).days[0]?.slots.filter((s) => s.state === "free") ?? [];
    const s = free.sort((a, b) => Math.abs(a.minute - minute) - Math.abs(b.minute - minute) || b.minute - a.minute)[0];
    return s ? { day: d, minute: s.minute, startsAt: s.startsAt } : null;
  }
  async function heard(words: string): Promise<SignupHeard> {
    byVoice.current = true;
    const next = (next_question: string | null, note = "", ok = true): SignupHeard => ({ ok, understood: ok ? ["the visit"] : [], not_sure: null, next_question, note });
    // Everyday agreement ("Okay", "That works") is enough to look at an offered time or to carry on. Booking the visit
    // and cancelling it rest on the strict reading only.
    const yn = yesOrNo(words);
    const fine = agrees(words);
    const ask = readAsk(words);
    const offer = async (d: string, minute: number, just: boolean) => {
      const s = await nearest(d, minute);
      offered.current = s;
      show(d);
      if (s) setTab(partOf(s.minute));
      return next(say.taken(minute, just, s?.minute ?? null, lang));
    };
    const failed = "It could not be done just now, and nothing was changed. Tell the patient so in one short sentence and ask them to use the screen.";
    try {
      if (asking && visit) {
        if (ask === "change") return change(), next(say.again(visit.day, visit.minute, lang));
        if (yn === "yes" || ask === "cancel") return (await cancel()) ? next(say.cancelled(lang)) : next(null, failed, false);
        if (yn === "no") return setAsking(false), next(null, "The visit is kept, as it was. Say so in a few words.");
        return next(say.cancel(visit.day, visit.minute, lang));
      }
      if (booked) {
        if (ask === "cancel") return setAsking(true), next(say.cancel(visit.day, visit.minute, lang));
        const w = readWhen(words, today, addDays(today, 60));
        if (ask === "change" && w.minute === undefined && !w.day) return change(), next(say.again(visit.day, visit.minute, lang));
        if (signup && (fine === "yes" || ask === "next")) return void onDone(), next(null, "Say only a few words, such as all right: a [screen] message gives you what comes next.");
        if (ask !== "change") return next(null, signup ? "The visit is booked. They can say change, cancel, or continue." : "The visit is booked. They can change or cancel it. If they asked for something else in the app, help them with that.");
        change();
      }
      if (ask === "cancel" && visit && !elsewhere) {
        setChanging(false);
        setSlot(null);
        setAsking(true);
        return next(say.cancel(visit.day, visit.minute, lang));
      }
      const w = readWhen(words, today, times.data?.lastDay ?? addDays(today, 60));
      const nothing = !w.day && w.minute === undefined && w.part === undefined;
      if (nothing && yn !== "no" && (yn === "yes" || ask === "book" || (!slot && fine === "yes"))) {
        const s = slot ?? offered.current;
        if (!s) return next(question);
        if (!slot) return choose(s), next(say.confirm(where, s.day, s.minute, lang));
        const r = await book(s);
        if (r && !(r instanceof NotDone) && r.visit) return next(say.booked(r.visit.centre, r.visit.day, r.visit.minute, lang, signup));
        if (r instanceof NotDone && r.why === "taken") return offer(s.day, s.minute, true);
        return r instanceof NotDone && r.why ? next(whyNot(r.why, s.minute, lang)) : next(null, failed, false);
      }
      if (nothing && (yn === "no" || (!slot && fine === "no") || ask === "change")) {
        setSlot(null);
        offered.current = null;
        return next(moving ? say.again(visit.day, visit.minute, lang) : say.when(where, lang));
      }
      if (nothing && slot && fine === "yes") return next(question, "Booking needs their clear yes. Ask this once more, then wait.");
      if (nothing) return next(null, "That was not a day or a time. Ask them once, in one short sentence, for a day and a time. Never suggest one yourself. If they asked for something else in the app, help them with that.", false);
      setNote(undefined);
      const d = w.day ?? slot?.day ?? offered.current?.day ?? day;
      if (!d) return next(question);
      const minute = w.minute ?? (w.day && slot ? slot.minute : undefined);
      const known = (await fetchTimes(where.id, d, d)).days[0];
      if (!known?.open) return setSlot(null), next(say.dayGone(d, lang));
      if (minute === undefined) {
        setSlot(null);
        show(d);
        setTab(w.part ?? null);
        return next(say.time(d, lang));
      }
      const s = known.slots.find((x) => x.minute === minute);
      if (s?.state !== "free") return setSlot(null), offer(d, minute, false);
      choose({ day: d, minute, startsAt: s.startsAt });
      return next(say.confirm(where, d, minute, lang));
    } catch {
      return next(null, failed, false);
    }
  }
  const heardRef = useRef(heard);
  heardRef.current = heard;
  useEffect(() => {
    if (signup) return; // In sign-up this page is by tapping only: nothing speaks or listens before the choice.
    signupVoice.current = { said: (t) => heardRef.current(t), now: () => ({ moment: "Your visit", question, answered: [], still_to_ask: [], safety: false, kind: "talk" }) };
    // On this computer only, so the talk way can be walked through by a script exactly as the voice drives it.
    if (/^(localhost|127\.0\.0\.1)$/.test(window.location.hostname)) (window as unknown as { __kynexSignupVoice?: typeof signupVoice }).__kynexSignupVoice = signupVoice;
  });
  useEffect(
    () => () => {
      signupVoice.current = null;
    },
    [],
  );
  // When the page moves by touch, or the microphone comes on, Kynex is told what to ask.
  const voiceOn = ai.state === "listening" || ai.state === "waiting" || ai.state === "speaking" || ai.state === "connecting";
  const told = useRef<string | null>(null);
  const key = `${booked ? visit.startsAt : ""}:${asking}:${moving}:${slot?.startsAt ?? ""}`;
  useEffect(() => {
    if (signup || !voiceOn || told.current === key) return;
    told.current = key;
    const own = byVoice.current;
    byVoice.current = false;
    if (!own) tellVoice(ai, `[screen] The page about the visit to the centre is on the screen. Say this, once, then wait: "${question}"`);
  }, [key, voiceOn]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- The pages --------------------------------------------------------------------------------------------------
  const bar = (back: () => void, title: string, pin = false) => (
    <div className="nx-vtop">
      <RoundBack label={V.back[lang]} onClick={back} />
      <span>
        {pin && <NIco name="pin" />}
        {title}
      </span>
    </div>
  );
  const notice = note && (
    <p role="alert" className="nx-vnote">
      {note}
    </p>
  );

  if (booked) {
    const c = visit.centre;
    return (
      <Page12
        top={bar(onBack, V.yours[lang])}
        foot={
          <>
            <button type="button" className="nx-pb" disabled={busy} onClick={() => void onDone()}>
              {(signup ? V.carryOn : V.home)[lang]}
            </button>
          </>
        }
      >
        <div className="nx-vok">
          <NIco name="check" />
        </div>
        <h1 className="nx-q text-center">{V.booked[lang]}</h1>
        {notice}
        <div className="nx-g nx-vcard">
          <div>
            <span className="nx-s12-chip">
              <NIco name="cal" />
            </span>
            <span>
              <b>{longDay(visit.day, lang)}</b>
              <b className="at">{partTime(visit.minute, lang)}</b>
            </span>
          </div>
          <div>
            <span className="nx-s12-chip">
              <NIco name="pin" />
            </span>
            <span>
              <b className="pl">{nameOf(c, lang)}</b>
              <small>
                {c.address}, {c.pin}
              </small>
            </span>
          </div>
          <a className="nx-sb" href={c.mapsUrl} target="_blank" rel="noopener noreferrer">
            <NIco name="go" />
            {L.directions[lang]}
          </a>
        </div>
        {visit.test && <p className="nx-vtest">{V.test[lang]}</p>}
        <div className="nx-vlinks">
          <button type="button" onClick={change}>
            {V.change[lang]}
          </button>
          <button type="button" onClick={() => setAsking(true)}>
            {V.cancel[lang]}
          </button>
        </div>
        {asking && (
          <Sheet onClose={() => setAsking(false)} label={V.cancelAsk[lang]}>
            <button type="button" onClick={() => setAsking(false)} aria-label={L.close[lang]} className="absolute right-3.5 top-3.5 grid size-11 place-items-center rounded-full bg-[rgba(31,51,80,.06)]">
              <NIco name="close" />
            </button>
            <h3 className="pr-12">{V.cancelAsk[lang]}</h3>
            <p className="nx-sub mb-4 mt-2">
              <b className="text-ink">
                {longDay(visit.day, lang)}, {partTime(visit.minute, lang)}
              </b>
              <br />
              {nameOf(c, lang)}
            </p>
            <button type="button" className="nx-pb" onClick={() => setAsking(false)}>
              {V.keep[lang]}
            </button>
            <button type="button" className="nx-sb mt-2" disabled={busy} onClick={() => void cancel()}>
              {V.yesCancel[lang]}
            </button>
            <button type="button" className="nx-txtb" onClick={change}>
              {V.changeInstead[lang]}
            </button>
          </Sheet>
        )}
        {!signup && <KynexAI lang={lang} />}
      </Page12>
    );
  }

  const pills = (p: 0 | 1 | 2) => (
    <div className="nx-vslots" role="group" aria-label={PARTS[lang][p]}>
      {slots
        .filter((s) => partOf(s.minute) === p)
        .map((s) => (
          <button
            key={s.minute}
            type="button"
            disabled={s.state !== "free" || busy}
            aria-pressed={slot?.startsAt === s.startsAt}
            aria-label={`${partTime(s.minute, lang)}${s.state === "free" ? "" : `, ${V.taken[lang]}`}`}
            onClick={() => choose({ day: day!, minute: s.minute, startsAt: s.startsAt })}
          >
            {pill(s.minute, lang)}
          </button>
        ))}
    </div>
  );
  const legend = (
    <p className="nx-vleg">
      <i />
      {V.free[lang]}
      <i className="nf" />
      {V.taken[lang]}
    </p>
  );
  const calendar = (
    <div className="nx-g nx-vcal">
      <div className="mh">
        <button type="button" aria-label={V.before[lang]} disabled={first} onClick={() => step(-1)}>
          <NIco name="back" />
        </button>
        <b aria-live="polite">{monthName(day ?? from, lang)}</b>
        <button type="button" aria-label={V.after[lang]} disabled={last} onClick={() => step(1)}>
          <NIco name="chev" />
        </button>
      </div>
      <div className="wk" aria-hidden>
        {WEEK[lang].map((w) => (
          <small key={w}>{w}</small>
        ))}
      </div>
      <div className="wk">
        {cells.map((d) =>
          inView(d) ? (
            <button
              key={d}
              type="button"
              disabled={!days.get(d)?.open}
              aria-pressed={d === day}
              aria-label={`${longDay(d, lang)}${days.get(d)?.open ? "" : `, ${V.taken[lang]}`}`}
              onClick={() => (setPicked(d), setSlot(null), setTab(null), setNote(undefined))}
            >
              {Number(d.slice(8))}
            </button>
          ) : (
            <span key={d} />
          ),
        )}
      </div>
    </div>
  );
  const failed = times.isError && (
    <p role="alert" className="nx-vnote">
      {V.offline[lang]}
    </p>
  );
  return (
    <div className="nx-cwide">
      <Page12
        top={bar(moving && !elsewhere ? () => (setChanging(false), setSlot(null), setNote(undefined)) : onBack, centreTitle(where, lang), true)}
        foot={
          <button type="button" className="nx-pb nx-vbook" disabled={!slot || busy} onClick={() => slot && void book(slot)}>
            {!slot ? V.pick[lang] : moving ? moveButton(slot.day, slot.minute, lang) : bookButton(slot.day, slot.minute, lang)}
          </button>
        }
      >
        <h1 className="nx-ch nx-vti">{V.title[lang]}</h1>
        {moving && (
          <p className="nx-vnow">
            <NIco name="cal" />
            {nowLine(visit.day, visit.minute, lang)}
          </p>
        )}
        {notice}
        {failed}
        {wide ? (
          <div className="nx-vcols">
            <div>
              {calendar}
              {legend}
            </div>
            <div>
              {day && <b className="dn">{longDay(day, lang)}</b>}
              {day &&
                ([0, 1, 2] as const).map((p) => (
                  <div key={p}>
                    <p className="nx-clbl">{PARTS[lang][p]}</p>
                    {pills(p)}
                  </div>
                ))}
            </div>
          </div>
        ) : (
          <>
            {calendar}
            <div className="nx-vtabs" role="group" aria-label={timesOf(day, lang)}>
              {([0, 1, 2] as const).map((p) => (
                <button key={p} type="button" aria-pressed={p === part} onClick={() => setTab(p)}>
                  {PARTS[lang][p]}
                </button>
              ))}
            </div>
            {pills(part)}
            {legend}
          </>
        )}
        {!signup && <KynexAI lang={lang} />}
      </Page12>
    </div>
  );
}
const timesOf = (day: string | null, lang: Lang) => (day ? longDay(day, lang) : V.pick[lang]);
