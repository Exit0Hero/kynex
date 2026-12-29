import {
  acceptOffer,
  bookAppointment,
  declineOffer,
  getGetSlotsQueryKey,
  getListVisitTypesQueryKey,
  joinWaitlist,
  leaveWaitlist,
  moveAppointment,
  setAppointmentStatus,
  useGetSlots,
  useListVisitTypes,
  type Appointment,
  type BookResult,
  type Me,
  type VisitType,
  type WaitlistEntry,
} from "@kynex/api-client-react";
import { useState } from "react";
import { must, ok, useAction } from "../lib/api.ts";
import { addDays, dateText, dateTimeText, dayOf, timeText, todayDay, weekdayOf, WEEKDAYS } from "../lib/format.ts";
import { useLang } from "../lib/lang.ts";
import { Badge, Button, ErrorText, Field, inputCls, Notice } from "./ui.tsx";

const MODE: Record<string, string> = { clinic: "At the clinic", video: "Video call", home: "Home visit" };
const MODE_HI: Record<string, string> = { clinic: "क्लिनिक में", video: "वीडियो कॉल", home: "घर पर विज़िट" };
const STATUS_HI: Record<Appointment["status"], string> = {
  booked: "क्लिनिक के कन्फ़र्म करने का इंतज़ार",
  confirmed: "कन्फ़र्म हो गया",
  arrived: "पहुँच गए",
  completed: "पूरा हुआ",
  "no-show": "नहीं आए",
  cancelled: "कैंसल",
};
const STATUS: Record<Appointment["status"], { text: string; tone: "brand" | "good" | "bad" | "warn" | "plain" }> = {
  booked: { text: "Waiting for the clinic to confirm", tone: "warn" },
  confirmed: { text: "Confirmed", tone: "good" },
  arrived: { text: "Arrived", tone: "brand" },
  completed: { text: "Completed", tone: "plain" },
  "no-show": { text: "No-show", tone: "bad" },
  cancelled: { text: "Cancelled", tone: "plain" },
};

export const statusBadge = (s: Appointment["status"], en = true) => <Badge tone={STATUS[s].tone}>{en ? STATUS[s].text : STATUS_HI[s]}</Badge>;

/** One visit, with the actions this person may take. */
export function AppointmentCard({ a, me, showPatient = false, onMove }: { a: Appointment; me: Me; showPatient?: boolean; onMove?: (a: Appointment) => void }) {
  const act = useAction();
  const [lang] = useLang();
  const staff = me.role !== "patient";
  const en = lang === "en" || staff;
  const set = (status: "confirmed" | "arrived" | "completed" | "no-show" | "cancelled") => {
    let reason: string | undefined;
    if (status === "cancelled") {
      const r = window.prompt(staff ? "Reason for cancelling (the patient sees this):" : en ? "Cancel this visit? You can add a reason (optional):" : "इस विज़िट को कैंसल करें? चाहें तो कारण लिख सकते हैं (ज़रूरी नहीं):", "");
      if (r === null) return;
      reason = r.trim() || undefined;
    }
    return act.run(() => must(setAppointmentStatus(a.id, { status, ...(reason ? { reason } : {}) })));
  };
  const live = a.status === "booked" || a.status === "confirmed" || a.status === "arrived";
  // Arrived / completed / no-show can be marked from the day of the visit on.
  const onTheDay = dayOf(new Date(a.startsAt)) <= todayDay();
  return (
    <div className={`flex flex-col gap-2 rounded-2xl border border-line bg-white p-4 ${a.status === "cancelled" ? "opacity-60" : ""}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-semibold">
            {dateText(a.startsAt, en ? "en" : "hi")} · {timeText(a.startsAt, en ? "en" : "hi", true)}–{timeText(a.endsAt, en ? "en" : "hi", true)}
          </p>
          <p className="text-sm text-ink-soft">
            {a.visitType.name} · {(en ? MODE : MODE_HI)[a.visitType.mode]} · {showPatient ? a.patient.displayName : a.clinician.displayName}
          </p>
        </div>
        {statusBadge(a.status, en)}
      </div>
      {a.note && <p className="text-sm text-ink-soft">{en ? "Note" : "नोट"}: {a.note}</p>}
      {a.meetingLink && live && (
        <a href={a.meetingLink} target="_blank" rel="noreferrer noopener" className="text-sm font-medium font-semibold text-accent-600 underline underline-offset-2">
          {en ? "Open the video call link" : "वीडियो कॉल का लिंक खोलें"}
        </a>
      )}
      {a.cancelReason && a.status === "cancelled" && <p className="text-sm text-ink-soft">{en ? "Reason" : "कारण"}: {a.cancelReason}</p>}
      {a.seriesId && <p className="text-xs text-ink-faint">{en ? "Part of a repeating series" : "यह बार-बार होने वाली विज़िट का हिस्सा है"}</p>}
      <ErrorText>{act.error}</ErrorText>
      {live && (
        <div className="flex flex-wrap gap-2">
          {staff && a.status === "booked" && (
            <Button disabled={act.busy} onClick={() => set("confirmed")}>
              Confirm
            </Button>
          )}
          {staff && onTheDay && a.status !== "arrived" && (
            <Button tone="plain" disabled={act.busy} onClick={() => set("arrived")}>
              Arrived
            </Button>
          )}
          {staff && onTheDay && (
            <Button tone="plain" disabled={act.busy} onClick={() => set("completed")}>
              Completed
            </Button>
          )}
          {staff && onTheDay && a.status !== "arrived" && (
            <Button tone="plain" disabled={act.busy} onClick={() => set("no-show")}>
              No-show
            </Button>
          )}
          {a.canChange && onMove && (
            <Button tone="plain" disabled={act.busy} onClick={() => onMove(a)}>
              {en ? "Move" : "बदलें"}
            </Button>
          )}
          {a.canChange && (
            <Button tone="danger" disabled={act.busy} onClick={() => set("cancelled")}>
              {en ? "Cancel" : "कैंसल करें"}
            </Button>
          )}
          {!staff && !a.canChange && a.status !== "arrived" && <p className="text-xs text-ink-faint">{en ? "Within 12 hours of the visit: please call the clinic to change it." : "विज़िट में 12 घंटे से कम बचे हैं। बदलाव के लिए क्लिनिक को फ़ोन करें।"}</p>}
        </div>
      )}
    </div>
  );
}

/**
 * Book a visit (or move one). Patients book for themselves; the doctor and admin choose the
 * patient and can book a repeating series, previewing clashes first.
 */
export function BookingForm({
  me,
  patients,
  patientId: fixedPatient,
  moving,
  callsOnly = false,
  onDone,
}: {
  me: Me;
  /** Everything but a visit to a clinic. A booking being moved keeps its own type. */
  callsOnly?: boolean;
  patients?: { id: string; displayName: string }[];
  patientId?: string;
  moving?: Appointment;
  onDone: (message: string) => void;
}) {
  const staff = me.role !== "patient";
  const [uiLang] = useLang();
  const en = uiLang === "en" || staff;
  const lang = en ? "en" : "hi";
  const typesQ = useListVisitTypes({ query: { queryKey: getListVisitTypesQueryKey() } });
  const types = (ok(typesQ)?.visitTypes ?? []).filter((t) => moving || !callsOnly || t.mode !== "clinic");
  const [typeId, setTypeId] = useState<string>(moving?.visitType.id ?? "");
  const [patientId, setPatientId] = useState(fixedPatient ?? moving?.patient.id ?? "");
  const [day, setDay] = useState(addDays(todayDay(), 1));
  const [slot, setSlot] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [link, setLink] = useState("");
  const [repeat, setRepeat] = useState(false);
  const [weekdays, setWeekdays] = useState<number[]>([]);
  const [weeks, setWeeks] = useState(4);
  const [preview, setPreview] = useState<BookResult | null>(null);
  const act = useAction();

  const type: VisitType | undefined = types.find((t) => t.id === (typeId || types[0]?.id));
  const needPatient = staff && !patientId;
  const params = {
    visitTypeId: type?.id ?? "",
    date: day,
    ...(staff && patientId ? { patientId } : {}),
    ...(moving ? { ignoreAppointmentId: moving.id } : {}),
  };
  const slotsQ = useGetSlots(params, { query: { queryKey: getGetSlotsQueryKey(params), enabled: !!type && !needPatient } });
  const slots = ok(slotsQ);

  const days = Array.from({ length: 14 }, (_, i) => addDays(todayDay(), i));
  const body = () => ({
    visitTypeId: type!.id,
    startsAt: slot!,
    ...(staff ? { patientId } : {}),
    ...(note.trim() ? { note: note.trim() } : {}),
    ...(type?.mode === "video" && link.trim() ? { meetingLink: link.trim() } : {}),
    ...(repeat && weekdays.length ? { repeat: { weekdays, weeks } } : {}),
  });

  async function submit() {
    if (!type || !slot) return;
    if (moving) {
      const done = await act.run(() => must(moveAppointment(moving.id, { startsAt: slot })));
      if (done) onDone(en ? `Moved to ${dateTimeText(slot)}.` : `विज़िट ${dateTimeText(slot, lang, true)} पर बदल दी गई।`);
      return;
    }
    const res = await act.run(() => must(bookAppointment(body())));
    if (res) {
      const skipped = res.planned.filter((p) => !p.ok).length;
      onDone(
        en
          ? res.booked.length > 1
            ? `Booked ${res.booked.length} visits${skipped ? `; ${skipped} date${skipped > 1 ? "s were" : " was"} skipped because of clashes` : ""}.`
            : `Booked: ${type.name}, ${dateTimeText(slot)}.${staff ? "" : " The clinic will confirm it."}`
          : res.booked.length > 1
            ? `${res.booked.length} विज़िट बुक हो गईं${skipped ? `; टकराव के कारण ${skipped} तारीख़ें छूटीं` : ""}।`
            : `बुक हो गया: ${type.name}, ${dateTimeText(slot, lang, true)}। क्लिनिक इसे पक्का करेगा।`,
      );
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {staff && !fixedPatient && !moving && (
        <Field label="Patient">
          <select className={inputCls} value={patientId} onChange={(e) => setPatientId(e.target.value)}>
            <option value="">Choose…</option>
            {patients?.map((p) => (
              <option key={p.id} value={p.id}>
                {p.displayName}
              </option>
            ))}
          </select>
        </Field>
      )}
      {!moving && (
        <Field label={en ? "Type of visit" : "विज़िट का प्रकार"}>
          <div className="grid gap-2 sm:grid-cols-2">
            {types.map((t) => (
              <button
                key={t.id}
                type="button"
                aria-pressed={type?.id === t.id}
                onClick={() => {
                  setTypeId(t.id);
                  setSlot(null);
                  setPreview(null);
                }}
                className={`rounded-xl border p-3 text-left ${type?.id === t.id ? "border-accent-500 bg-accent-50" : "border-line bg-white"}`}
              >
                <span className="block font-semibold">{t.name}</span>
                <span className="text-sm text-ink-soft">
                  {t.minutes} {en ? "min" : "मिनट"} · {(en ? MODE : MODE_HI)[t.mode]}
                </span>
              </button>
            ))}
          </div>
        </Field>
      )}

      <Field label={en ? "Day" : "दिन"}>
        <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
          {days.map((d) => (
            <button
              key={d}
              type="button"
              aria-pressed={day === d}
              onClick={() => {
                setDay(d);
                setSlot(null);
                setPreview(null);
              }}
              className={`flex w-14 shrink-0 flex-col items-center rounded-xl border py-2 text-sm ${day === d ? "border-accent-500 bg-accent-50 text-accent-700 font-semibold" : "border-line bg-white"}`}
            >
              <span className="text-xs">{WEEKDAYS[lang][weekdayOf(d)]}</span>
              <span className="text-lg font-semibold">{Number(d.slice(8))}</span>
            </button>
          ))}
        </div>
        <input type="date" className={`${inputCls} mt-1 w-48`} value={day} min={todayDay()} max={addDays(todayDay(), 60)} onChange={(e) => e.target.value && (setDay(e.target.value), setSlot(null))} aria-label={en ? "Or pick a date" : "या तारीख़ चुनें"} />
      </Field>

      <Field label={en ? "Time" : "समय"}>
        {needPatient ? (
          <p className="text-sm text-ink-faint">{en ? "Choose the patient first." : "पहले मरीज़ चुनें।"}</p>
        ) : slotsQ.isPending ? (
          <p className="text-sm text-ink-faint">{en ? "Finding free times…" : "खाली समय देख रहे हैं…"}</p>
        ) : slots?.closed && !slots.slots.length ? (
          <p className="text-sm text-ink-soft">{slots.closed}</p>
        ) : (
          <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-6">
            {slots?.slots.map((s) => (
              <button
                key={s.startsAt}
                type="button"
                aria-pressed={slot === s.startsAt}
                onClick={() => {
                  setSlot(s.startsAt);
                  setPreview(null);
                }}
                className={`rounded-lg border py-2 text-sm font-medium ${slot === s.startsAt ? "border-accent-500 bg-accent-50 text-accent-700 font-semibold" : "border-line bg-white"}`}
              >
                {timeText(s.startsAt, lang, true)}
              </button>
            ))}
          </div>
        )}
      </Field>

      {!moving && (
        <>
          {type?.mode === "video" && (
            <Field label={en ? "Video call link (optional)" : "वीडियो कॉल का लिंक (ज़रूरी नहीं)"} hint={en ? "Made in Google Meet, Zoom or similar; starts with https://" : "Google Meet, Zoom या ऐसे किसी ऐप में बनाएँ; https:// से शुरू होता है"}>
              <input className={inputCls} value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://meet.google.com/…" />
            </Field>
          )}
          <Field label={type?.mode === "home" ? (en ? "Address and note" : "पता और नोट") : en ? "Note (optional)" : "नोट (ज़रूरी नहीं)"}>
            <input className={inputCls} value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
          </Field>
          {staff && (
            <div className="flex flex-col gap-2 rounded-xl bg-canvas p-3">
              <label className="flex items-center gap-2 text-sm font-medium">
                <input type="checkbox" checked={repeat} onChange={(e) => (setRepeat(e.target.checked), setPreview(null))} />
                Repeat this visit
              </label>
              {repeat && (
                <>
                  <div className="flex flex-wrap gap-1.5">
                    {[1, 2, 3, 4, 5, 6].map((d) => (
                      <button
                        key={d}
                        type="button"
                        aria-pressed={weekdays.includes(d)}
                        onClick={() => (setWeekdays((w) => (w.includes(d) ? w.filter((x) => x !== d) : [...w, d])), setPreview(null))}
                        className={`rounded-lg border px-3 py-1.5 text-sm ${weekdays.includes(d) ? "border-accent-500 bg-accent-50 text-accent-700 font-semibold" : "border-line bg-white"}`}
                      >
                        {WEEKDAYS.en[d]}
                      </button>
                    ))}
                  </div>
                  <Field label="For how many weeks">
                    <select className={`${inputCls} w-32`} value={weeks} onChange={(e) => (setWeeks(Number(e.target.value)), setPreview(null))}>
                      {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => (
                        <option key={n} value={n}>
                          {n} week{n > 1 ? "s" : ""}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Button tone="plain" disabled={!slot || !weekdays.length || act.busy} onClick={async () => setPreview((await act.run(() => must(bookAppointment({ ...body(), preview: true })))) ?? null)}>
                    Check the dates
                  </Button>
                  {preview && (
                    <ul className="flex flex-col gap-1 text-sm">
                      {preview.planned.map((p) => (
                        <li key={p.startsAt} className={p.ok ? "" : "text-bad"}>
                          {p.ok ? "✓" : "✕"} {dateTimeText(p.startsAt)}
                          {p.reason ? ` — ${p.reason}` : ""}
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}
            </div>
          )}
        </>
      )}
      <ErrorText>{act.error}</ErrorText>
      <Button disabled={!slot || act.busy || (repeat && !preview)} onClick={submit}>
        {moving ? (en ? "Move the visit" : "विज़िट बदलें") : repeat && preview ? `Book ${preview.planned.filter((p) => p.ok).length} visits` : en ? "Book" : "बुक करें"}
      </Button>
      {repeat && !preview && <p className="text-xs text-ink-faint">Check the dates first: clashes are skipped, never double-booked.</p>}
    </div>
  );
}

/** Join the waiting list for an earlier or a free slot. */
export function WaitlistForm({ me, patientId, callsOnly = false, onDone }: { me: Me; patientId?: string; callsOnly?: boolean; onDone: (msg: string) => void }) {
  const typesQ = useListVisitTypes({ query: { queryKey: getListVisitTypesQueryKey() } });
  const types = (ok(typesQ)?.visitTypes ?? []).filter((t) => !callsOnly || t.mode !== "clinic");
  const [typeId, setTypeId] = useState("");
  const [from, setFrom] = useState(todayDay());
  const [to, setTo] = useState(addDays(todayDay(), 14));
  const [when, setWhen] = useState<"any" | "morning" | "afternoon">("any");
  const act = useAction();
  const [uiLang] = useLang();
  const en = uiLang === "en" || me.role !== "patient";
  const vt = typeId || types[1]?.id || types[0]?.id;
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-ink-soft">
        {en
          ? "If a visit is cancelled in these dates, you're offered the slot in the app first. You have up to 12 hours to take it."
          : "इन तारीख़ों में कोई विज़िट कैंसल हुई तो वह स्लॉट सबसे पहले आपको ऐप में दिखेगा। उसे लेने के लिए आपके पास 12 घंटे हैं।"}
      </p>
      <Field label={en ? "Type of visit" : "विज़िट का प्रकार"}>
        <select className={inputCls} value={vt} onChange={(e) => setTypeId(e.target.value)}>
          {types.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name} ({t.minutes} {en ? "min" : "मिनट"})
            </option>
          ))}
        </select>
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label={en ? "From" : "इस दिन से"}>
          <input type="date" className={inputCls} value={from} min={todayDay()} onChange={(e) => setFrom(e.target.value)} />
        </Field>
        <Field label={en ? "To" : "इस दिन तक"}>
          <input type="date" className={inputCls} value={to} min={from} max={addDays(todayDay(), 60)} onChange={(e) => setTo(e.target.value)} />
        </Field>
      </div>
      <Field label={en ? "Time of day" : "दिन का समय"}>
        <select className={inputCls} value={when} onChange={(e) => setWhen(e.target.value as typeof when)}>
          <option value="any">{en ? "Any time" : "कोई भी समय"}</option>
          <option value="morning">{en ? "Morning (before 1 pm)" : "सुबह (दोपहर 1 बजे से पहले)"}</option>
          <option value="afternoon">{en ? "Afternoon" : "दोपहर के बाद"}</option>
        </select>
      </Field>
      <ErrorText>{act.error}</ErrorText>
      <Button
        disabled={act.busy || !vt}
        onClick={async () => {
          const r = await act.run(() => must(joinWaitlist({ visitTypeId: vt!, fromDate: from, toDate: to, timeOfDay: when, ...(me.role !== "patient" && patientId ? { patientId } : {}) })));
          if (r) onDone(en ? "Added to the waiting list." : "वेटिंग लिस्ट में जोड़ दिया गया।");
        }}
      >
        {en ? "Join the waiting list" : "वेटिंग लिस्ट में जुड़ें"}
      </Button>
    </div>
  );
}

/** A slot offered from the waiting list. */
export function OfferCard({ entry }: { entry: WaitlistEntry }) {
  const act = useAction();
  const [done, setDone] = useState<string | null>(null);
  const [lang] = useLang();
  const en = lang === "en";
  if (done) return <Notice>{done}</Notice>;
  return (
    <div className="flex flex-col gap-2 rounded-2xl border-2 border-accent-500 bg-accent-50 p-4">
      <p className="font-semibold">{en ? "A slot opened up for you" : "आपके लिए एक स्लॉट खाली हुआ है"}</p>
      <p className="text-sm">
        {en
          ? `${entry.visitType.name} on ${dateTimeText(entry.offerStartsAt!)}. Held for you until ${dateTimeText(entry.offerExpiresAt!)}.`
          : `${entry.visitType.name}, ${dateTimeText(entry.offerStartsAt!, lang, true)}। यह ${dateTimeText(entry.offerExpiresAt!, lang, true)} तक आपके लिए रखा है।`}
      </p>
      <ErrorText>{act.error}</ErrorText>
      <div className="flex gap-2">
        <Button tone="accent" disabled={act.busy} onClick={async () => (await act.run(() => must(acceptOffer(entry.id)))) && setDone(en ? "Booked. See it under Visits." : "बुक हो गया। इसे विज़िट में देखें।")}>
          {en ? "Take it" : "ले लें"}
        </Button>
        <Button tone="plain" disabled={act.busy} onClick={async () => (await act.run(() => must(declineOffer(entry.id)))) && setDone(en ? "No problem: you're still on the waiting list." : "कोई बात नहीं: आप अभी भी वेटिंग लिस्ट में हैं।")}>
          {en ? "No thanks" : "नहीं, रहने दें"}
        </Button>
      </div>
    </div>
  );
}

/** A waiting-list entry with a remove button. */
export function WaitlistRow({ entry, showPatient }: { entry: WaitlistEntry; showPatient?: boolean }) {
  const act = useAction();
  const [uiLang] = useLang();
  const en = uiLang === "en" || !!showPatient;
  const lang = en ? "en" : "hi";
  const when = entry.timeOfDay === "any" ? (en ? "any time" : "कोई भी समय") : en ? entry.timeOfDay : entry.timeOfDay === "morning" ? "सुबह" : "दोपहर के बाद";
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
      <span>
        {showPatient && <b>{entry.patient.displayName}: </b>}
        {entry.visitType.name}, {dateText(entry.fromDate, lang)} – {dateText(entry.toDate, lang)} ({when})
        {entry.status === "offered" && entry.offerStartsAt && <Badge tone="warn">{en ? "Offered" : "ऑफ़र"} {dateTimeText(entry.offerStartsAt, lang, true)}</Badge>}
      </span>
      <Button tone="quiet" disabled={act.busy} onClick={() => act.run(() => must(leaveWaitlist(entry.id)))}>
        {en ? "Remove" : "हटाएँ"}
      </Button>
    </li>
  );
}
