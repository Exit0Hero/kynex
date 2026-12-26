import { getListAppointmentsQueryKey, getListWaitlistQueryKey, useListAppointments, useListWaitlist, type Appointment, type Me } from "@kynex/api-client-react";
import { useEffect, useState } from "react";
import { useLocation, useSearch } from "wouter";
import { AppointmentCard, BookingForm, OfferCard, WaitlistForm, WaitlistRow } from "../../components/Booking.tsx";
import { Card, Shell } from "../../components/Shell.tsx";
import { Button, Loading, Notice } from "../../components/ui.tsx";
import { Ico } from "../../components/icons.tsx";
import { ok } from "../../lib/api.ts";
import { CENTRE_VISIT } from "../../lib/centres/api.ts";
import { useJourney } from "../../lib/centres/use-journey.ts";
import { addDays, dateText, todayDay } from "../../lib/format.ts";
import { useLang } from "../../lib/lang.ts";

/**
 * The patient's calls and visits with their doctor: upcoming and past, booking, moving, cancelling and the waiting list.
 * A visit to a clinic is offered only to someone on the centre journey (project head, 26 Dec 2026), and is booked on
 * their centre's calendar. Everyone can book a video call here, and still sees, moves and cancels what they have.
 */
type Visit = { startsAt: string; endsAt: string; status: string };
type FilterId = "all" | "upcoming" | "completed" | "missed" | "cancelled";
const ended = (a: Visit, now: number) => new Date(a.endsAt).getTime() <= now;
/** Visit filters (idea from the QI Spine app). A past visit nobody marked done counts as missed. */
const FILTERS: { id: FilterId; label: string; hi: string; test: (a: Visit, now: number) => boolean }[] = [
  { id: "all", label: "All", hi: "सभी", test: () => true },
  { id: "upcoming", label: "Upcoming", hi: "आने वाली", test: (a, now) => !ended(a, now) && a.status !== "cancelled" },
  { id: "completed", label: "Completed", hi: "पूरी हुई", test: (a, now) => a.status === "completed" || (a.status === "arrived" && ended(a, now)) },
  { id: "missed", label: "Missed", hi: "छूटी", test: (a, now) => a.status === "no-show" || (ended(a, now) && (a.status === "booked" || a.status === "confirmed")) },
  { id: "cancelled", label: "Cancelled", hi: "कैंसल", test: (a) => a.status === "cancelled" },
];
const EMPTY: Record<FilterId, string> = {
  all: "No visits yet.",
  upcoming: "No visits booked.",
  completed: "No completed visits yet.",
  missed: "No missed visits.",
  cancelled: "No cancelled visits.",
};

const EMPTY_HI: Record<FilterId, string> = {
  all: "अभी कोई विज़िट नहीं।",
  upcoming: "कोई विज़िट बुक नहीं है।",
  completed: "अभी कोई विज़िट पूरी नहीं हुई।",
  missed: "कोई विज़िट छूटी नहीं।",
  cancelled: "कोई विज़िट कैंसल नहीं हुई।",
};

export function PatientVisits({ me }: { me: Me }) {
  const [lang] = useLang();
  const en = lang === "en";
  const from = addDays(todayDay(), -30);
  const to = addDays(todayDay(), 60);
  const q = useListAppointments({ from, to }, { query: { queryKey: getListAppointmentsQueryKey({ from, to }) } });
  const waitQ = useListWaitlist({ query: { queryKey: getListWaitlistQueryKey() } });
  const visits = ok(q)?.appointments;
  const waiting = ok(waitQ)?.entries ?? [];
  const [mode, setMode] = useState<"list" | "book" | "call" | "wait">("list");
  // Asked for aloud: "/visits?book=call" opens the video call form.
  const asked = new URLSearchParams(useSearch()).get("book") === "call";
  useEffect(() => {
    if (asked) setMode("call");
  }, [asked]);
  const [moving, setMoving] = useState<Appointment | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const now = Date.now();
  const upcoming = visits?.filter((a) => new Date(a.endsAt).getTime() > now && a.status !== "cancelled") ?? [];
  const [, navigate] = useLocation();
  const centre = useJourney()?.way === "centre";
  /** A clinic visit already booked with their doctor: booking stays on this page, next to the one they can move. */
  const atClinic = upcoming.some((a) => a.visitType.mode === "clinic");
  const [filter, setFilter] = useState<FilterId>("all");
  const active = FILTERS.find((f) => f.id === filter)!;
  // Upcoming soonest first; everything else newest first.
  const shown = filter === "upcoming" ? upcoming : (visits?.filter((a) => active.test(a, now)) ?? []).slice().sort((x, y) => {
    const ux = upcoming.includes(x), uy = upcoming.includes(y);
    if (ux !== uy) return ux ? -1 : 1;
    return ux ? +new Date(x.startsAt) - +new Date(y.startsAt) : +new Date(y.startsAt) - +new Date(x.startsAt);
  });
  const done = (msg: string) => {
    setNotice(msg);
    setMode("list");
    setMoving(null);
  };

  if (mode !== "list") {
    return (
      <Shell me={me} title={moving ? (en ? `Move your visit of ${dateText(moving.startsAt)}` : `${dateText(moving.startsAt, lang)} की विज़िट बदलें`) : mode === "book" ? (en ? "Book a visit" : "विज़िट बुक करें") : mode === "call" ? (en ? "Video call" : "वीडियो कॉल") : en ? "Join the waiting list" : "वेटिंग लिस्ट में जुड़ें"} back={{ onClick: () => (setMode("list"), setMoving(null)), label: en ? "My visits" : "मेरी विज़िट" }}>
        <Card>
          {mode === "wait" ? <WaitlistForm me={me} callsOnly={!centre} onDone={done} /> : <BookingForm me={me} moving={moving ?? undefined} callsOnly={mode === "call"} onDone={done} />}
        </Card>
      </Shell>
    );
  }

  return (
    <Shell me={me} title={en ? "My visits" : "मेरी विज़िट"} back={{ href: "/care", label: en ? "Care" : "देखभाल" }}>
      {notice && <Notice>{notice}</Notice>}
      {waiting
        .filter((w) => w.status === "offered")
        .map((w) => (
          <OfferCard key={w.id} entry={w} />
        ))}
      <div className="flex flex-wrap gap-2">
        {centre && <Button onClick={() => (atClinic ? setMode("book") : navigate(CENTRE_VISIT))}>{en ? "Book a visit" : "विज़िट बुक करें"}</Button>}
        <Button tone={centre ? "plain" : undefined} onClick={() => setMode("call")}>
          {en ? "Video call" : "वीडियो कॉल"}
        </Button>
        <Button tone="plain" onClick={() => setMode("wait")}>
          {en ? "Wait for an earlier slot" : "जल्दी का स्लॉट खाली होने का इंतज़ार करें"}
        </Button>
      </div>
      {!visits ? (
        <Loading />
      ) : (
        <>
          <div role="tablist" aria-label={en ? "Show visits" : "विज़िट दिखाएँ"} className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {FILTERS.map((f) => {
              const n = visits.filter((a) => f.test(a, now)).length;
              return (
                <button
                  key={f.id}
                  type="button"
                  role="tab"
                  aria-selected={filter === f.id}
                  onClick={() => setFilter(f.id)}
                  className={`shrink-0 rounded-full border-[1.5px] px-4 py-2 text-sm font-semibold ${filter === f.id ? "border-accent-500 bg-accent-500 text-ink" : "border-field bg-white text-ink-soft"}`}
                >
                  {en ? f.label : f.hi} <span className="opacity-60">{n}</span>
                </button>
              );
            })}
          </div>
          {waiting.some((w) => w.status === "waiting") && (filter === "all" || filter === "upcoming") && (
            <Card title={en ? "On the waiting list" : "वेटिंग लिस्ट में"}>
              <ul className="mt-1 divide-y divide-line">
                {waiting
                  .filter((w) => w.status === "waiting")
                  .map((w) => (
                    <WaitlistRow key={w.id} entry={w} />
                  ))}
              </ul>
            </Card>
          )}
          <div className="flex flex-col gap-2">
            {shown.length === 0 && (
              <div className="card flex flex-col items-center gap-2 p-6 text-center">
                <Ico name="cal" size={30} className="text-ink-faint" />
                <p className="font-semibold">{en ? EMPTY[filter] : EMPTY_HI[filter]}</p>
              </div>
            )}
            {shown.map((a) => (
              <AppointmentCard key={a.id} a={a} me={me} onMove={upcoming.includes(a) ? (x) => (setMoving(x), setMode("book")) : undefined} />
            ))}
          </div>
          <p className="text-xs text-ink-faint">
            {en ? "You can move or cancel a visit up to 12 hours before it. After that, please call the clinic." : "विज़िट से 12 घंटे पहले तक आप उसे बदल या कैंसल कर सकते हैं। उसके बाद क्लिनिक को फ़ोन करें।"}
          </p>
        </>
      )}
    </Shell>
  );
}
