import type { Me } from "@kynex/api-client-react";
import { useState } from "react";
import { Card, Shell } from "../../components/Shell.tsx";
import { PERMISSION_HI } from "../../components/permissions/PermissionFlow.tsx";
import { useLang } from "../../lib/lang.ts";
import { PERMISSIONS, askBrowser, savePermission, stateOf, type PermissionId, type PermissionState } from "../../lib/permissions.ts";

const NAME: Record<PermissionId, string> = { camera: "Camera", microphone: "Microphone", contacts: "Contacts", notifications: "Notifications" };
const NAME_HI: Record<PermissionId, string> = { camera: "कैमरा", microphone: "माइक", contacts: "कॉन्टैक्ट्स", notifications: "नोटिफ़िकेशन" };

const NAME_HI: Record<PermissionId, string> = { camera: "कैमरा", microphone: "माइक", contacts: "कॉन्टैक्ट्स", notifications: "नोटिफ़िकेशन" };

const LABEL: Record<PermissionState, string> = {
  on: "On",
  off: "Off",
  not_asked: "Not asked yet",
  unavailable: "Only in the Kynex app",
};
const LABEL_HI: Record<PermissionState, string> = {
  on: "चालू",
  off: "बंद",
  not_asked: "अभी पूछा नहीं गया",
  unavailable: "सिर्फ़ Kynex ऐप में",
};

const LABEL_HI: Record<PermissionState, string> = {
  on: "चालू",
  off: "बंद",
  not_asked: "अभी पूछा नहीं गया",
  unavailable: "सिर्फ़ Kynex ऐप में",
};

/** Account > App permissions: what is on, what is off, and how to turn it on. */
export function PermissionsStatus({ me }: { me: Me }) {
  const [lang] = useLang();
  const en = lang === "en";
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
    <Shell me={me} title={en ? "App permissions" : "ऐप परमिशन"} back={{ href: "/account", label: en ? "Account" : "खाता" }}>
      <p className="-mt-2 text-sm text-ink-soft">
        {en
          ? "A feature that's off stops working until you turn it on. To turn a permission off, use your browser or phone settings."
          : "जो फ़ीचर बंद है, वह चालू करने तक काम नहीं करेगा। कोई परमिशन बंद करनी हो तो अपने ब्राउज़र या फ़ोन की सेटिंग्स में जाएँ।"}
      </p>
      <Card>
        <ul className="divide-y divide-line">
          {PERMISSIONS.filter((p) => p.id !== "contacts" || window.matchMedia("(pointer: coarse)").matches).map((p) => {
            const state = stateOf(p.id);
            return (
              <li key={p.id} className="flex flex-col gap-1 py-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-medium">{en ? NAME[p.id] : NAME_HI[p.id]}</span>
                  <span className={state === "on" ? "text-sm font-medium text-good" : "text-sm font-medium text-ink-soft"}>{en ? LABEL[state] : LABEL_HI[state]}</span>
                </div>
                {state !== "on" && state !== "unavailable" && (
                  <div className="flex items-center justify-between gap-3 text-xs text-ink-faint">
                    <span>{en ? p.wontWork : PERMISSION_HI[p.id].wontWork}</span>
                    <button type="button" disabled={busy === p.id} onClick={() => turnOn(p.id)} className="shrink-0 font-semibold text-accent-600 underline underline-offset-2 disabled:opacity-60">
                      {busy === p.id ? (en ? "Asking…" : "पूछ रहे हैं…") : en ? "Turn on" : "चालू करें"}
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
