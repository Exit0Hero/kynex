import { getListAppointmentsQueryKey, getListWaitlistQueryKey, useListAppointments, useListWaitlist, type Appointment, type Me } from "@kynex/api-client-react";
import { useState } from "react";
import { AppointmentCard, BookingForm, OfferCard, WaitlistForm, WaitlistRow } from "../../components/Booking.tsx";
import { Card, Shell } from "../../components/Shell.tsx";
import { Button, Loading, Notice } from "../../components/ui.tsx";
import { Ico } from "../../components/icons.tsx";
import { ok } from "../../lib/api.ts";
import { addDays, dateText, todayDay } from "../../lib/format.ts";

/** The patient's visits: upcoming and past, booking, moving, cancelling and the waiting list. */
type Visit = { startsAt: string; endsAt: string; status: string };
type FilterId = "all" | "upcoming" | "completed" | "missed" | "cancelled";
const ended = (a: Visit, now: number) => new Date(a.endsAt).getTime() <= now;
/** Visit filters (idea from the QI Spine app). A past visit nobody marked done counts as missed. */
const FILTERS: { id: FilterId; label: string; test: (a: Visit, now: number) => boolean }[] = [
  { id: "all", label: "All", test: () => true },
  { id: "upcoming", label: "Upcoming", test: (a, now) => !ended(a, now) && a.status !== "cancelled" },
  { id: "completed", label: "Completed", test: (a, now) => a.status === "completed" || (a.status === "arrived" && ended(a, now)) },
  { id: "missed", label: "Missed", test: (a, now) => a.status === "no-show" || (ended(a, now) && (a.status === "booked" || a.status === "confirmed")) },
  { id: "cancelled", label: "Cancelled", test: (a) => a.status === "cancelled" },
];
const EMPTY: Record<FilterId, string> = {
  all: "No visits yet.",
  upcoming: "No visits booked.",
  completed: "No completed visits yet.",
  missed: "No missed visits.",
  cancelled: "No cancelled visits.",
};

export function PatientVisits({ me }: { me: Me }) {
  const from = addDays(todayDay(), -30);
  const to = addDays(todayDay(), 60);
  const q = useListAppointments({ from, to }, { query: { queryKey: getListAppointmentsQueryKey({ from, to }) } });
  const waitQ = useListWaitlist({ query: { queryKey: getListWaitlistQueryKey() } });
  const visits = ok(q)?.appointments;
  const waiting = ok(waitQ)?.entries ?? [];
  const [mode, setMode] = useState<"list" | "book" | "wait">("list");
  const [moving, setMoving] = useState<Appointment | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const now = Date.now();
  const upcoming = visits?.filter((a) => new Date(a.endsAt).getTime() > now && a.status !== "cancelled") ?? [];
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
      <Shell me={me} title={moving ? `Move your visit of ${dateText(moving.startsAt)}` : mode === "book" ? "Book a visit" : "Join the waiting list"} back={{ onClick: () => (setMode("list"), setMoving(null)), label: "My visits" }}>
        <Card>
          {mode === "book" ? <BookingForm me={me} moving={moving ?? undefined} onDone={done} /> : <WaitlistForm me={me} onDone={done} />}
        </Card>
      </Shell>
    );
  }

  return (
    <Shell me={me} title="My visits" back={{ href: "/care", label: "Care" }}>
      {notice && <Notice>{notice}</Notice>}
      {waiting
        .filter((w) => w.status === "offered")
        .map((w) => (
          <OfferCard key={w.id} entry={w} />
        ))}
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => setMode("book")}>Book a visit</Button>
        <Button tone="plain" onClick={() => setMode("wait")}>
          Wait for an earlier slot
        </Button>
      </div>
      {!visits ? (
        <Loading />
      ) : (
        <>
          <div role="tablist" aria-label="Show visits" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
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
                  {f.label} <span className="opacity-60">{n}</span>
                </button>
              );
            })}
          </div>
          {waiting.some((w) => w.status === "waiting") && (filter === "all" || filter === "upcoming") && (
            <Card title="On the waiting list">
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
                <p className="font-semibold">{EMPTY[filter]}</p>
              </div>
            )}
            {shown.map((a) => (
              <AppointmentCard key={a.id} a={a} me={me} onMove={upcoming.includes(a) ? (x) => (setMoving(x), setMode("book")) : undefined} />
            ))}
          </div>
          <p className="text-xs text-ink-faint">You can move or cancel a visit up to 12 hours before it. After that, please call the clinic.</p>
        </>
      )}
    </Shell>
  );
}
