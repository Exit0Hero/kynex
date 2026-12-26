import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { patientSuggestions, patientSuggestionsKey, suggest, takeBack, useProducts } from "../../lib/shop/api.ts";
import { Sheet } from "../../pages/PatientHome.tsx";
import { NIco } from "../next/NIco.tsx";
import { Button, ErrorText, inputCls } from "../ui.tsx";
import "./shop.css";

/**
 * The physio's one small step (approved 26 Dec 2026), beside "Mark as reviewed" where the session note is written: tap a
 * product, add a few words if useful, done. The physio is never told whether the patient buys it.
 */
export function SuggestProduct({ patientId, sessionId }: { patientId: string; sessionId: string }) {
  const qc = useQueryClient();
  const products = useProducts().data;
  const key = patientSuggestionsKey(patientId);
  const all = useQuery({ queryKey: key, queryFn: () => patientSuggestions(patientId), retry: 0 }).data;
  const [open, setOpen] = useState(false);
  const [slug, setSlug] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!products?.length || !all) return null;
  const here = all.filter((s) => s.sessionId === sessionId);
  const run = async (work: () => Promise<unknown>) => {
    setBusy(true);
    setError("");
    try {
      await work();
      await qc.invalidateQueries({ queryKey: key });
      setOpen(false);
      setSlug("");
      setNote("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Button tone="plain" onClick={() => (setError(""), setOpen(true))}>
        Suggest a product
      </Button>
      {here.length > 0 && (
        <ul className="flex basis-full flex-col gap-1">
          {here.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center gap-x-3 text-sm text-ink-soft">
              <span>
                In the report: <b className="font-semibold text-ink">{s.product.name.en}</b>
              </span>
              <button type="button" className="min-h-11 underline underline-offset-2" disabled={busy} onClick={() => void run(() => takeBack(patientId, s.id))}>
                Take it out
              </button>
            </li>
          ))}
        </ul>
      )}
      {!open && error && <div className="basis-full"><ErrorText>{error}</ErrorText></div>}
      {open && (
        <Sheet label="Suggest a product" onClose={() => setOpen(false)}>
          <div className="flex items-center justify-between gap-3">
            <h3>Suggest a product</h3>
            <button type="button" aria-label="Close" className="grid size-11 place-items-center rounded-full bg-[rgb(31_51_80/0.06)]" onClick={() => setOpen(false)}>
              <NIco name="close" size={18} />
            </button>
          </div>
          <div role="radiogroup" aria-label="Product" className="sh-pick">
            {products.map((p) => (
              <button key={p.slug} type="button" role="radio" aria-checked={slug === p.slug} onClick={() => setSlug(p.slug)}>
                {p.name.en}
                {slug === p.slug && <NIco name="check" size={16} />}
              </button>
            ))}
          </div>
          <label className="mt-3.5 block text-sm">
            <span className="text-ink-soft">A few words (if you like)</span>
            <input className={`${inputCls} mt-1 w-full`} value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} />
          </label>
          {error && <div className="mt-3"><ErrorText>{error}</ErrorText></div>}
          <Button className="mt-4 min-h-[52px] w-full !text-[16px]" disabled={busy || !slug} onClick={() => void run(() => suggest(patientId, { product: slug, note: note.trim(), sessionId }))}>
            Add to the report
          </Button>
          <p className="mt-3 text-center text-[13px] text-ink-soft">The patient can say “Not now”. You are not told whether they buy it.</p>
        </Sheet>
      )}
    </>
  );
}
