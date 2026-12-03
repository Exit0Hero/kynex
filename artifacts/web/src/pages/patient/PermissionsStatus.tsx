import type { Me } from "@kynex/api-client-react";
import { useState } from "react";
import { Card, Shell } from "../../components/Shell.tsx";
import { PERMISSIONS, askBrowser, savePermission, stateOf, type PermissionId, type PermissionState } from "../../lib/permissions.ts";

const NAME: Record<PermissionId, string> = { camera: "Camera", microphone: "Microphone", contacts: "Contacts", notifications: "Notifications" };

const LABEL: Record<PermissionState, string> = {
  on: "On",
  off: "Off",
  not_asked: "Not asked yet",
  unavailable: "Only in the Kynex app",
};

/** Account > App permissions: what is on, what is off, and how to turn it on. */
export function PermissionsStatus({ me }: { me: Me }) {
  const [, setTick] = useState(0);
  const [busy, setBusy] = useState<PermissionId>();

  async function turnOn(id: PermissionId) {
    setBusy(id);
    const state = await askBrowser(id);
    savePermission(id, state);
    setBusy(undefined);
    setTick((t) => t + 1);
  }

  return (
    <Shell me={me} title="App permissions" back={{ href: "/account", label: "Account" }}>
      <p className="-mt-2 text-sm text-ink-soft">
        A feature that's off stops working until you turn it on. To turn a permission off, use your browser or phone settings.
      </p>
      <Card>
        <ul className="divide-y divide-line">
          {PERMISSIONS.filter((p) => p.id !== "contacts" || window.matchMedia("(pointer: coarse)").matches).map((p) => {
            const state = stateOf(p.id);
            return (
              <li key={p.id} className="flex flex-col gap-1 py-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-medium">{NAME[p.id]}</span>
                  <span className={state === "on" ? "text-sm font-medium text-good" : "text-sm font-medium text-ink-soft"}>{LABEL[state]}</span>
                </div>
                {state !== "on" && state !== "unavailable" && (
                  <div className="flex items-center justify-between gap-3 text-xs text-ink-faint">
                    <span>{p.wontWork}</span>
                    <button type="button" disabled={busy === p.id} onClick={() => turnOn(p.id)} className="shrink-0 font-semibold text-accent-600 underline underline-offset-2 disabled:opacity-60">
                      {busy === p.id ? "Asking…" : "Turn on"}
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </Card>
    </Shell>
  );
}
