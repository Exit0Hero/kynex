import type { NotificationSettings } from "@kynex/api-client-react";
import { useState } from "react";
import { useLang } from "../../lib/lang.ts";
import { allowHere, askedHere, mayAsk, pushHere, rememberAsked, useSaveNotify } from "../../lib/notify.ts";
import { Sheet } from "../../pages/PatientHome.tsx";
import { NIco } from "../next/NIco.tsx";
import { HomeScreenSteps, TimePills } from "./parts.tsx";

/** Is Kynex's own question due on this device? */
export const askDue = (s: NotificationSettings | undefined) => !!s?.publicKey && mayAsk(s.ask, pushHere(), askedHere());

/**
 * "Shall I remind you each day?" (approved 26 Dec 2026): on Home after the first finished session, never in the
 * sign-up. Only a yes brings the phone's own question, because a no there can be undone only in the phone's settings.
 */
export function AskReminders({ settings, onDone }: { settings: NotificationSettings; onDone: () => void }) {
  const [lang] = useLang();
  const en = lang === "en";
  const { save, busy, error, setError } = useSaveNotify();
  const [time, setTime] = useState(settings.reminderMinute ?? 8 * 60);
  const [working, setWorking] = useState(false);
  const [steps, setSteps] = useState(false);

  async function yes() {
    const iphoneTab = pushHere() === "add_to_home_screen";
    setWorking(true);
    // The phone's question first: it must come straight from this tap.
    const allowed = iphoneTab ? null : allowHere(settings.publicKey!).catch(() => "failed" as const);
    const saved = save({ ask: "yes", reminderMinute: time });
    const here = await allowed;
    if (!(await saved)) return setWorking(false);
    setWorking(false);
    if (here === "failed") return setError(en ? "This did not turn on. Check your connection and try again." : "यह चालू नहीं हुआ। कनेक्शन देखकर फिर कोशिश कीजिए।");
    rememberAsked();
    if (iphoneTab) setSteps(true);
    else onDone();
  }
  async function notNow() {
    rememberAsked();
    if (settings.ask === "first") await save({ ask: "not_now" });
    onDone();
  }

  if (steps) return <HomeScreenSteps onClose={onDone} />;
  const wait = working || busy;
  return (
    <Sheet onClose={() => undefined} label={en ? "Daily reminder" : "रोज़ की याद"}>
      <div className="text-center">
        <span className="nt-bigic">
          <NIco name="bell" size={27} />
        </span>
        <h3 className="text-balance">{en ? "Shall I remind you each day?" : "क्या मैं आपको रोज़ याद दिलाऊँ?"}</h3>
        <p className="nx-sub mt-2">{en ? "At your time. And when your physio writes." : "आपके टाइम पर। और जब फ़िज़ियो का मैसेज आए।"}</p>
        <TimePills value={time} onPick={setTime} />
        {error && (
          <p role="alert" className="mb-3 text-sm text-bad">
            {error}
          </p>
        )}
        <button type="button" className="nx-pb" disabled={wait} onClick={() => void yes()}>
          {en ? "Yes, remind me" : "हाँ, याद दिलाइए"}
        </button>
        <button type="button" className="nx-txtb" disabled={wait} onClick={() => void notNow()}>
          {en ? "Not now" : "अभी नहीं"}
        </button>
      </div>
    </Sheet>
  );
}
