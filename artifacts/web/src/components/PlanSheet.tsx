import { getGetMeQueryKey, useDismissPlanPrompt } from "@kynex/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "wouter";
import { useLang } from "../lib/lang.ts";

/**
 * The sheet on the dashboard for direct customers who haven't built their plan yet.
 * Shown over the home page; "Remind me later" hides it for a day.
 */
export function PlanSheet() {
  const queryClient = useQueryClient();
  const [lang] = useLang();
  const dismiss = useDismissPlanPrompt();
  const en = lang === "en";

  async function later() {
    const res = await dismiss.mutateAsync();
    if (res.status === 200) queryClient.setQueryData(getGetMeQueryKey(), res);
  }

  return (
    <>
      <div className="fixed inset-0 z-20 bg-ink/40" aria-hidden="true" />
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="plan-sheet-title"
        className="fixed inset-x-0 bottom-0 z-30 mx-auto flex max-w-xl flex-col gap-3 rounded-t-3xl bg-white p-6 pb-8 shadow-soft"
      >
        <div className="mx-auto h-1.5 w-12 rounded-full bg-line" aria-hidden="true" />
        <h2 id="plan-sheet-title" className="text-xl font-semibold tracking-tight">
          {en ? "Let's build your plan" : "आइए आपकी योजना बनाएँ"}
        </h2>
        <p className="text-sm text-ink-soft">
          {en
            ? "A few questions so your physio can plan exactly what you need. About 9 minutes; you can stop and come back."
            : "कुछ सवाल ताकि आपके फ़िज़ियो ठीक वही योजना बना सकें जो आपको चाहिए। लगभग 9 मिनट; बीच में रुककर बाद में लौट सकते हैं।"}
        </p>
        <Link href="/questionnaire" className="rounded-xl bg-brand-700 px-4 py-3 text-center font-medium text-white">
          {en ? "Start" : "शुरू करें"}
        </Link>
        <button
          type="button"
          onClick={later}
          disabled={dismiss.isPending}
          className="rounded-xl px-4 py-3 text-center font-medium text-ink-soft disabled:opacity-60"
        >
          {en ? "Remind me later" : "बाद में याद दिलाएँ"}
        </button>
      </section>
    </>
  );
}
