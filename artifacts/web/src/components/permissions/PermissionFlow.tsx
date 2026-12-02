import { useState } from "react";
import { Ico, type IconName } from "../icons.tsx";
import { askBrowser, permissionsAskedHere, savePermission, type PermissionId, type PermissionState } from "../../lib/permissions.ts";

/**
 * One pop-up per permission, in order. Each one says why before the browser or phone asks.
 * Continue asks; Not now leaves the feature off (the same pop-up comes back when it's needed).
 */
export function PermissionFlow({ onDone }: { onDone: () => void }) {
  const steps = permissionsAskedHere();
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
  const ICON: Record<string, IconName> = { camera: "cam", microphone: "mic", contacts: "users", notifications: "bell" };
  const refused = notice?.id === step.id;

  return (
    <main className="fixed inset-0 z-30 flex flex-col justify-center bg-[rgba(8,22,32,.55)] px-5 py-10">
      <div className="mx-auto flex w-full max-w-sm flex-col items-center gap-3 rounded-[28px] bg-white px-6 pb-4 pt-7 text-center shadow-[0_20px_60px_rgba(0,0,0,.3)]" role="dialog" aria-labelledby="perm-title">
        <span className="grid size-16 place-items-center rounded-[20px] bg-brand-50 text-brand-700">
          <Ico name={ICON[step.id] ?? "info"} size={30} />
        </span>
        <div className="flex gap-1.5" aria-label={`Permission ${index + 1} of ${steps.length}`}>
          {steps.map((s, i) => (
            <span key={s.id} className={`h-[7px] rounded-full ${i === index ? "w-[18px] bg-accent-500" : "w-[7px] bg-field"}`} />
          ))}
        </div>
        <h1 id="perm-title" className="mt-1 text-[21px] font-bold tracking-tight">
          {step.title}
        </h1>
        <p className="text-sm text-[#33475A]">{step.why}</p>
        <p className="text-xs text-ink-faint">{step.wontWork}</p>
        {refused && (
          <p role="status" className="rounded-2xl bg-bad-soft px-4 py-3 text-sm font-medium text-bad">
            {notice.state === "unavailable"
              ? "This isn't available in this browser. You can use the Kynex app on your phone for it."
              : `${step.wontWork} You can turn it on later in Account > App permissions.`}
          </p>
        )}
        {!refused && (
          <>
            <button type="button" disabled={busy} onClick={ask} className="btn-primary mt-3 w-full">
              {busy ? "Asking…" : "Continue"}
            </button>
            <button type="button" disabled={busy} onClick={() => next(step.id, "off")} className="btn-ghost w-full">
              Not now
            </button>
          </>
        )}
        {refused && (
          <button type="button" onClick={() => next(step.id, notice.state)} className="w-full btn-primary">
            Continue
          </button>
        )}
      </div>
    </main>
  );
}
