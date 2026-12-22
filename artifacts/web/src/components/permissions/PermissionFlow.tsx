import { useState } from "react";
import { Ico, type IconName } from "../icons.tsx";
import { useLang } from "../../lib/lang.ts";
import { PERMISSIONS, askBrowser, permissionsAskedHere, savePermission, type PermissionId, type PermissionState } from "../../lib/permissions.ts";

/** Hindi for the pop-up copy in lib/permissions.ts (English stays there). Also used by the App permissions page. */
export const PERMISSION_HI: Record<PermissionId, { title: string; why: string; wontWork: string }> = {
  camera: {
    title: "Kynex को आपका कैमरा चाहिए",
    why: "आपका फ़ॉर्म देखने और एक्सरसाइज़ के रेप्स गिनने के लिए।",
    wontWork: "इसके बिना एक्सरसाइज़ सेशन शुरू नहीं हो पाएँगे।",
  },
  microphone: {
    title: "Kynex को आपका माइक चाहिए",
    why: "ताकि आप Kynex से बात कर सकें, बोलकर जवाब दे सकें और अपने फ़िज़ियो के साथ वीडियो विज़िट कर सकें।",
    wontWork: "इसके बिना बोलकर जवाब और वीडियो विज़िट नहीं चल पाएँगे।",
  },
  contacts: {
    title: "Kynex को आपके कॉन्टैक्ट्स चाहिए",
    why: "ताकि आप अपने कॉन्टैक्ट्स से परिवार के लोग चुनकर Kin में जोड़ सकें।",
    wontWork: "इसके बिना कॉन्टैक्ट्स से परिवार चुनना नहीं हो पाएगा।",
  },
  notifications: {
    title: "Kynex आपको नोटिफ़िकेशन भेजना चाहता है",
    why: "सेशन के रिमाइंडर और आपके फ़िज़ियो के मैसेज के लिए।",
    wontWork: "इसके बिना आपको रिमाइंडर या मैसेज अलर्ट नहीं मिलेंगे।",
  },
};

/**
 * One pop-up per permission, in order. Each one says why before the browser or phone asks.
 * Continue asks; Not now leaves the feature off (the same pop-up comes back when it's needed).
 *
 * `only` shows one of the pop-ups by itself, over the page the patient is on (22 Dec 2026: the microphone pop-up
 * comes back once for "Hey Kynex"). Its words and buttons are the same; only the row of progress dots is left out.
 */
export function PermissionFlow({ onDone, only }: { onDone: () => void; only?: PermissionId }) {
  const [lang] = useLang();
  const en = lang === "en";
  const steps = only ? PERMISSIONS.filter((p) => p.id === only) : permissionsAskedHere();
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
  const hi = PERMISSION_HI[step.id];
  const title = en || !hi ? step.title : hi.title;
  const why = en || !hi ? step.why : hi.why;
  const wontWork = en || !hi ? step.wontWork : hi.wontWork;

  return (
    <main className={`fixed inset-0 ${only ? "z-[60]" : "z-30"} flex flex-col justify-center bg-[rgba(8,22,32,.55)] px-5 py-10`}>
      <div className="mx-auto flex w-full max-w-sm flex-col items-center gap-3 rounded-[28px] bg-white px-6 pb-4 pt-7 text-center shadow-[0_20px_60px_rgba(0,0,0,.3)]" role="dialog" aria-labelledby="perm-title">
        <span className="grid size-16 place-items-center rounded-[20px] bg-brand-50 text-brand-700">
          <Ico name={ICON[step.id] ?? "info"} size={30} />
        </span>
        {steps.length > 1 && (
          <div className="flex gap-1.5" aria-label={en ? `Permission ${index + 1} of ${steps.length}` : `परमिशन ${index + 1} / ${steps.length}`}>
            {steps.map((s, i) => (
              <span key={s.id} className={`h-[7px] rounded-full ${i === index ? "w-[18px] bg-accent-500" : "w-[7px] bg-field"}`} />
            ))}
          </div>
        )}
        <h1 id="perm-title" className="mt-1 text-[21px] font-bold tracking-tight">
          {title}
        </h1>
        <p className="text-sm text-[#33475A]">{why}</p>
        <p className="text-xs text-ink-faint">{wontWork}</p>
        {refused && (
          <p role="status" className="rounded-2xl bg-bad-soft px-4 py-3 text-sm font-medium text-bad">
            {notice.state === "unavailable"
              ? en
                ? "This isn't available in this browser. You can use the Kynex app on your phone for it."
                : "यह इस ब्राउज़र में उपलब्ध नहीं है। इसके लिए अपने फ़ोन पर Kynex ऐप इस्तेमाल करें।"
              : en
                ? `${wontWork} You can turn it on later in Account > App permissions.`
                : `${wontWork} आप इसे बाद में खाता > ऐप परमिशन में चालू कर सकते हैं।`}
          </p>
        )}
        {!refused && (
          <>
            <button type="button" disabled={busy} onClick={ask} className="btn-primary mt-3 w-full">
              {busy ? (en ? "Asking…" : "पूछ रहे हैं…") : en ? "Continue" : "आगे बढ़ें"}
            </button>
            <button type="button" disabled={busy} onClick={() => next(step.id, "off")} className="btn-ghost w-full">
              {en ? "Not now" : "अभी नहीं"}
            </button>
          </>
        )}
        {refused && (
          <button type="button" onClick={() => next(step.id, notice.state)} className="w-full btn-primary">
            {en ? "Continue" : "आगे बढ़ें"}
          </button>
        )}
      </div>
    </main>
  );
}
