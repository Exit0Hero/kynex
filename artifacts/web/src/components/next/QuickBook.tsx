import { bookAppointment, getGetSlotsQueryKey, getListVisitTypesQueryKey, useGetSlots, useListVisitTypes } from "@kynex/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "wouter";
import { must, ok } from "../../lib/api.ts";
import { addDays, dateText, timeText, todayDay, weekdayOf } from "../../lib/format.ts";
import { NIco } from "./NIco.tsx";

/** The next three days a clinic is usually open (not a Sunday), starting tomorrow. */
function nextDays(): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(todayDay(), i + 1))
    .filter((d) => weekdayOf(d) !== 0)
    .slice(0, 3);
}

/**
 * Booking inside the "Talk to your physio" pop-up, as drawn: which day, which time, "Booked".
 * Three taps. Other days and everything else about visits stay on the Visits page.
 */
export function QuickBook({ mode, en, onDone }: { mode: "video" | "clinic"; en: boolean; onDone: () => void }) {
  const lang = en ? "en" : "hi";
  const queryClient = useQueryClient();
  const [day, setDay] = useState<string | null>(null);
  const [booked, setBooked] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const typesQ = useListVisitTypes({ query: { queryKey: getListVisitTypesQueryKey() } });
  const types = ok(typesQ)?.visitTypes ?? [];
  const type = types.find((t) => t.code === (mode === "video" ? "video" : "follow-up")) ?? types.find((t) => t.mode === mode);
  const params = { visitTypeId: type?.id ?? "", date: day ?? todayDay() };
  const slotsQ = useGetSlots(params, { query: { queryKey: getGetSlotsQueryKey(params), enabled: !!type && !!day } });
  const slots = ok(slotsQ);
  const name = mode === "video" ? (en ? "Video call" : "वीडियो कॉल") : en ? "Clinic visit" : "क्लिनिक विज़िट";

  async function book(startsAt: string) {
    if (!type || busy) return;
    setBusy(true);
    setError(null);
    try {
      await must(bookAppointment({ visitTypeId: type.id, startsAt }));
      setBooked(startsAt);
      void queryClient.invalidateQueries();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (booked) {
    return (
      <>
        <span className="nx-ring mx-auto block size-[112px]">
          <svg viewBox="0 0 40 40">
            <circle cx="20" cy="20" r="15.9" pathLength={100} />
            <circle className="p" cx="20" cy="20" r="15.9" pathLength={100} />
          </svg>
          <b className="size-full">
            <NIco name="check" />
          </b>
        </span>
        <h3 className="mt-3.5 text-center">{en ? "Booked" : "बुक हो गया"}</h3>
        <p className="nx-sub mt-1.5 text-center">
          {name}, {dateText(booked, lang)}, {timeText(booked, lang, true)}. {en ? "The clinic will confirm it." : "क्लिनिक इसे पक्का करेगा।"}
        </p>
        <button type="button" className="nx-pb mt-4" onClick={onDone}>
          {en ? "Done" : "हो गया"}
        </button>
      </>
    );
  }
  return (
    <>
      <h3 className="pr-10">
        {name}. {day ? (en ? "What time suits you?" : "कौन सा समय ठीक रहेगा?") : en ? "Which day suits you?" : "कौन सा दिन ठीक रहेगा?"}
      </h3>
      <div className="nx-chips mt-4">
        {nextDays().map((d) => (
          <button key={d} type="button" aria-pressed={day === d} onClick={() => setDay(d)}>
            {dateText(d, lang)}
          </button>
        ))}
      </div>
      {day && (
        <div className="nx-chips mt-3 max-h-[210px] overflow-y-auto border-t border-[rgba(31,51,80,.09)] pt-3">
          {slots?.slots.map((s) => (
            <button key={s.startsAt} type="button" disabled={busy} onClick={() => void book(s.startsAt)}>
              {timeText(s.startsAt, lang, true)}
            </button>
          ))}
          {slots && slots.slots.length === 0 && <p className="nx-sub">{en ? "No free times that day. Pick another day." : "उस दिन कोई समय खाली नहीं। दूसरा दिन चुनिए।"}</p>}
        </div>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm text-bad">
          {error}
        </p>
      )}
      <Link href="/visits" className="nx-txtb !pb-0">
        {en ? "Other days, and your visits" : "और दिन, और आपकी विज़िट"}
      </Link>
    </>
  );
}
