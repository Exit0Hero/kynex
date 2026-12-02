import { getGetMeQueryKey, useDismissPlanPrompt } from "@kynex/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "wouter";
import { useLang } from "../lib/lang.ts";
import { Ico } from "./icons.tsx";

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
      <div className="fixed inset-0 z-30 bg-[rgba(8,22,32,.55)]" aria-hidden="true" />
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="plan-sheet-title"
        className="fixed inset-x-0 bottom-0 z-40 mx-auto flex max-w-xl flex-col gap-2 rounded-t-[30px] bg-white px-6 pb-[max(env(safe-area-inset-bottom),30px)] pt-3 shadow-[0_-20px_50px_rgba(11,34,51,.18)]"
      >
        <div className="mx-auto mb-4 h-[5px] w-11 rounded-full bg-[#DDD7CA]" aria-hidden="true" />
        <span className="grid size-[54px] place-items-center rounded-[17px] bg-accent-50 text-accent-600">
          <Ico name="list" size={26} />
        </span>
        <h2 id="plan-sheet-title" className="mt-3 text-[21px] font-bold tracking-tight">
          {en ? "Let's build your plan" : "आइए आपकी योजना बनाएँ"}
        </h2>
        <p className="text-sm text-ink-soft">
          {en
            ? "A few questions so your physio can plan exactly what you need. About 9 minutes; you can stop and come back."
            : "कुछ सवाल ताकि आपके फ़िज़ियो ठीक वही योजना बना सकें जो आपको चाहिए। लगभग 9 मिनट; बीच में रुककर बाद में लौट सकते हैं।"}
        </p>
        <Link href="/questionnaire" className="btn-primary mt-4">
          {en ? "Start" : "शुरू करें"}
        </Link>
        <button
          type="button"
          onClick={later}
          disabled={dismiss.isPending}
          className="btn-ghost disabled:opacity-60"
        >
          {en ? "Remind me later" : "बाद में याद दिलाएँ"}
        </button>
      </section>
    </>
  );
}
