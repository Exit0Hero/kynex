import { getGetMeQueryKey, useAcceptConsent } from "@kynex/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";

/** The three ticks. Wording lives here until the consent text is signed off by Legal (due 9 Dec). */
const TICKS = [
  { key: "terms", text: "I agree to the Kynex terms of use." },
  { key: "healthDetails", text: "I'll give accurate health details." },
  { key: "improveKynex", text: "Kynex may use my exercise videos and progress data to improve Kynex." },
] as const;

type TickKey = (typeof TICKS)[number]["key"];

export function ConsentPage() {
  const queryClient = useQueryClient();
  const [ticked, setTicked] = useState<Record<TickKey, boolean>>({ terms: false, healthDetails: false, improveKynex: false });
  const [message, setMessage] = useState<string>();
  const accept = useAcceptConsent();
  const allTicked = TICKS.every((t) => ticked[t.key]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!allTicked) return;
    setMessage(undefined);
    try {
      const res = await accept.mutateAsync({ data: { terms: true, healthDetails: true, improveKynex: true } });
      if (res.status === 200) {
        queryClient.setQueryData(getGetMeQueryKey(), res);
        return;
      }
      setMessage(res.data.error);
    } catch {
      setMessage("Can't reach Kynex right now. Check your connection and try again.");
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 px-5 py-10">
      <header>
        <p className="text-xs font-semibold uppercase tracking-wider text-accent-600">Welcome to Kynex</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">Before we start</h1>
      </header>
      <form onSubmit={submit} className="flex flex-col gap-4 rounded-3xl bg-white p-6 shadow-soft">
        {TICKS.map((t) => (
          <label key={t.key} className="flex items-start gap-3 text-sm leading-relaxed">
            <input
              type="checkbox"
              checked={ticked[t.key]}
              onChange={(e) => setTicked((prev) => ({ ...prev, [t.key]: e.target.checked }))}
              className="mt-1 size-5 shrink-0 accent-brand-700"
            />
            <span>{t.text}</span>
          </label>
        ))}
        <p className="rounded-xl bg-canvas px-3 py-2 text-xs text-ink-soft">
          Kynex supports the plan your physio sets. It doesn't replace medical advice.
        </p>
        {message && (
          <p role="alert" className="rounded-xl bg-bad-soft px-3 py-2 text-sm text-bad">
            {message}
          </p>
        )}
        <button type="submit" disabled={!allTicked || accept.isPending} className="rounded-xl bg-brand-700 px-4 py-3 font-medium text-white disabled:opacity-50">
          {accept.isPending ? "Saving…" : "Continue"}
        </button>
      </form>
    </main>
  );
}
