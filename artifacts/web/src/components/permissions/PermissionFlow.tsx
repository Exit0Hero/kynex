import { useState } from "react";
import { PERMISSIONS, askBrowser, savePermission, type PermissionId, type PermissionState } from "../../lib/permissions.ts";

/** Phones and tablets have a touch screen; a computer doesn't, and has no contacts list. */
const isPhoneOrTablet = () => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;

/**
 * One pop-up per permission, in order. Each one says why before the browser or phone asks.
 * Continue asks; Not now leaves the feature off (the same pop-up comes back when it's needed).
 */
export function PermissionFlow({ onDone }: { onDone: () => void }) {
  const steps = PERMISSIONS.filter((p) => p.id !== "contacts" || isPhoneOrTablet());
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ id: PermissionId; state: PermissionState }>();
  const step = steps[index];

  async function next(id: PermissionId, state: PermissionState) {
    savePermission(id, state);
    if (index >= steps.length - 1) return onDone();
    setNotice(undefined);
    setIndex(index + 1);
  }

  async function ask() {
    if (!step) return;
    setBusy(true);
    const state = await askBrowser(step.id);
    setBusy(false);
    if (state === "on" || state === "unavailable") return next(step.id, state);
    // Refused: say what won't work, then move on. Account > App permissions shows it later.
    setNotice({ id: step.id, state });
  }

  if (!step) return null;
  const refused = notice?.id === step.id;

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-5 py-10">
      <div className="flex flex-col items-center gap-5 rounded-3xl bg-white p-7 text-center shadow-soft" role="dialog" aria-labelledby="perm-title">
        <div className="flex gap-1.5" aria-label={`Permission ${index + 1} of ${steps.length}`}>
          {steps.map((s, i) => (
            <span key={s.id} className={`h-1.5 rounded-full ${i === index ? "w-5 bg-accent-500" : "w-1.5 bg-line"}`} />
          ))}
        </div>
        <h1 id="perm-title" className="text-xl font-semibold tracking-tight">
          {step.title}
        </h1>
        <p className="text-sm text-ink-soft">{step.why}</p>
        <p className="text-xs text-ink-faint">{step.wontWork}</p>
        {refused && (
          <p role="status" className="rounded-xl bg-bad-soft px-3 py-2 text-sm text-bad">
            {notice.state === "unavailable"
              ? "This isn't available in this browser. You can use the Kynex app on your phone for it."
              : `${step.wontWork} You can turn it on later in Account > App permissions.`}
          </p>
        )}
        {!refused && (
          <>
            <button type="button" disabled={busy} onClick={ask} className="w-full rounded-xl bg-brand-700 px-4 py-3 font-medium text-white disabled:opacity-60">
              {busy ? "Asking…" : "Continue"}
            </button>
            <button type="button" disabled={busy} onClick={() => next(step.id, "off")} className="w-full rounded-xl px-4 py-3 font-medium text-ink-soft">
              Not now
            </button>
          </>
        )}
        {refused && (
          <button type="button" onClick={() => next(step.id, notice.state)} className="w-full rounded-xl bg-brand-700 px-4 py-3 font-medium text-white">
            Continue
          </button>
        )}
      </div>
    </main>
  );
}
