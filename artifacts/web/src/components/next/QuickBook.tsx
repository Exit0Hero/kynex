import { bookAppointment, getGetSlotsQueryKey, getListAppointmentsQueryKey, getListVisitTypesQueryKey, useGetSlots, useListVisitTypes } from "@kynex/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "wouter";
import { failed, must, ok } from "../../lib/api.ts";
import { addDays, dateText, timeText, todayDay, weekdayOf } from "../../lib/format.ts";
import { NIco } from "./NIco.tsx";

function nextDays(): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(todayDay(), i))
    .filter((d) => weekdayOf(d) !== 0)
    .slice(0, 3);
}

/** A short booking path using live clinic slots; the full visit page remains available for other dates. */
export function QuickBook({ mode, en, onBack, onDone }: { mode: "video" | "clinic"; en: boolean; onBack: () => void; onDone: () => void }) {
  const lang = en ? "en" : "hi";
  const queryClient = useQueryClient();
  const [day, setDay] = useState<string | null>(null);
  const [booked, setBooked] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const typesQ = useListVisitTypes({ query: { queryKey: getListVisitTypesQueryKey() } });
  const types = ok(typesQ)?.visitTypes;
  const type = types?.find((t) => t.code === (mode === "video" ? "video" : "follow-up")) ?? types?.find((t) => t.mode === mode);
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
      void queryClient.invalidateQueries({ queryKey: getListAppointmentsQueryKey() });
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
      <button type="button" className="nx-txtb !pb-0" onClick={onBack}>
        {en ? "Back" : "पीछे"}
      </button>
      <h3 className="pr-10">
        {type ? `${name}. ${day ? (en ? "What time suits you?" : "कौन सा समय ठीक रहेगा?") : en ? "Which day suits you?" : "कौन सा दिन ठीक रहेगा?"}` : name}
      </h3>
      {failed(typesQ) ? (
        <p role="alert" className="nx-sub mt-3 text-bad">{failed(typesQ)}</p>
      ) : !types ? (
        <p className="nx-sub mt-3">{en ? "Loading available visits…" : "खाली विज़िट देख रहे हैं…"}</p>
      ) : !type ? (
        <p className="nx-sub mt-3">
          {en ? "This visit type is not available for online booking." : "इस विज़िट के लिए ऑनलाइन बुकिंग उपलब्ध नहीं है।"}
        </p>
      ) : (
        <>
          <div className="nx-chips mt-4">
            {nextDays().map((d) => (
              <button key={d} type="button" aria-pressed={day === d} onClick={() => setDay(d)}>
                {dateText(d, lang)}
              </button>
            ))}
          </div>
          {day && (
            <div className="nx-chips mt-3 max-h-[210px] overflow-y-auto border-t border-[rgba(31,51,80,.09)] pt-3">
              {slotsQ.isPending && <p className="nx-sub">{en ? "Finding free times…" : "खाली समय देख रहे हैं…"}</p>}
              {failed(slotsQ) && <p role="alert" className="nx-sub text-bad">{failed(slotsQ)}</p>}
              {slots?.slots.map((slot) => (
                <button key={slot.startsAt} type="button" disabled={busy} onClick={() => void book(slot.startsAt)}>
                  {timeText(slot.startsAt, lang, true)}
                </button>
              ))}
              {slots && slots.slots.length === 0 && <p className="nx-sub">{en ? "No free times that day. Pick another day." : "उस दिन कोई समय खाली नहीं। दूसरा दिन चुनिए।"}</p>}
            </div>
          )}
        </>
      )}
      {error && <p role="alert" className="mt-2 text-sm text-bad">{error}</p>}
      <Link href="/visits" className="nx-txtb !pb-0">
        {en ? "Other days, and your visits" : "और दिन, और आपकी विज़िट"}
      </Link>
    </>
  );
}
