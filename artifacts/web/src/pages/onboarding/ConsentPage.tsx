import { getGetMeQueryKey, useAcceptConsent } from "@kynex/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Icon, Step } from "../SignIn.tsx";

/** The three ticks, Option A from Mobile Screens v2. Wording stays here until Legal signs it off (due 9 Dec). */
const TICKS = [
  { key: "terms", text: "I agree to the Terms, Privacy Policy and Communications Notice." },
  { key: "healthDetails", text: "My health details are accurate and may be used to personalise my care." },
  { key: "improveKynex", text: "Allow QI Spine to use my exercise videos and progress data to improve Kynex." },
] as const;

type TickKey = (typeof TICKS)[number]["key"];

const CHECK = "M5 12l5 5 9-10";
const INFO = "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v6M12 7.5v.5";

export function ConsentPage() {
  const queryClient = useQueryClient();
  const [ticked, setTicked] = useState<Record<TickKey, boolean>>({ terms: false, healthDetails: false, improveKynex: false });
  const [message, setMessage] = useState<string>();
  const [signedOut, setSignedOut] = useState(false);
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
      if (res.status === 401) {
        // The sign-in didn't stick in this browser (e.g. inside Replit's preview pane): go back to sign-in instead of a dead end.
        setSignedOut(true);
        return;
      }
      setMessage(res.data.error);
    } catch {
      setMessage("Can't reach Kynex right now. Check your connection and try again.");
    }
  }

  return (
    <form onSubmit={submit}>
      <Step
        footer={
          <button type="submit" disabled={!allTicked || accept.isPending} className="btn-primary">
            {accept.isPending ? "Saving…" : "Continue"}
          </button>
        }
      >
        <div className="eyebrow">Step 2 of 4</div>
        <h1 className="h-display">Before we begin</h1>
        <div>
          <div className="card divide-y divide-[#EFEBE2] px-4 py-1">
            {TICKS.map((t) => (
              <label key={t.key} className="flex cursor-pointer items-start gap-3 py-3 text-[15px] leading-snug">
                <input
                  type="checkbox"
                  checked={ticked[t.key]}
                  onChange={(e) => setTicked((prev) => ({ ...prev, [t.key]: e.target.checked }))}
                  className="peer sr-only"
                />
                <span
                  aria-hidden="true"
                  className={`tick mt-px peer-focus-visible:ring-4 peer-focus-visible:ring-accent-500/20 ${ticked[t.key] ? "!border-accent-500 !bg-accent-500 text-ink" : ""}`}
                >
                  {ticked[t.key] && <Icon d={CHECK} size={16} className="[stroke-width:3]" />}
                </span>
                <span className="flex-1">{t.text}</span>
              </label>
            ))}
          </div>
          <p className="mt-3 flex items-start gap-2 px-1 text-[12.5px] leading-snug text-ink-soft">
            <Icon d={INFO} size={16} className="shrink-0 text-brand-700" />
            Kynex gives guidance, not a diagnosis. In an emergency, call 112.
          </p>
        </div>
        {message && (
          <p role="alert" className="rounded-2xl bg-bad-soft px-4 py-3 text-sm font-medium text-bad">
            {message}
          </p>
        )}
        {signedOut && (
          <div role="alert" className="rounded-2xl bg-bad-soft px-4 py-3 text-sm font-medium text-bad">
            <p>
              Your sign-in didn't stay on this browser, so this couldn't be saved.
              {inFrame() ? " Kynex is open inside another page (like a preview); open it in its own tab and sign in there." : " Please sign in again."}
            </p>
            <button type="button" className="mt-2 font-semibold underline underline-offset-2" onClick={() => window.location.assign("/")}>
              Back to sign in
            </button>
          </div>
        )}
      </Step>
    </form>
  );
}

/** True when Kynex is shown inside another page (e.g. Replit's preview pane), where browsers drop sign-in cookies. */
export function inFrame(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}
