import type { Me } from "@kynex/api-client-react";
import { useEffect, useState } from "react";
import { PinSetup } from "../../components/onboarding/SecuritySteps.tsx";
import { Shell } from "../../components/Shell.tsx";
import { Ico } from "../../components/icons.tsx";
import { useLang } from "../../lib/lang.ts";
import { biometricOn, canUseBiometrics, clearPin, disableBiometric, enableBiometric, hasPin, markPinDecided } from "../../lib/pin.ts";

/** An on/off switch styled like the phone's own. */
function Switch({ on, onChange, label, disabled }: { on: boolean; onChange: (on: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className={`relative h-[30px] w-[52px] shrink-0 rounded-full transition-colors disabled:opacity-40 ${on ? "bg-accent-500" : "bg-field"}`}
    >
      <span className={`absolute top-[3px] size-6 rounded-full bg-white shadow transition-[left] ${on ? "left-[25px]" : "left-[3px]"}`} />
    </button>
  );
}

/** PIN and fingerprint (from Account): turn each on or off, or change the PIN. Kept on this device. */
export function SecurityPage({ me }: { me: Me }) {
  const [lang] = useLang();
  const en = lang === "en";
  const [, force] = useState(0);
  const refresh = () => force((n) => n + 1);
  const [settingPin, setSettingPin] = useState(false);
  const [bioAvailable, setBioAvailable] = useState<boolean>();
  const [message, setMessage] = useState<string>();
  useEffect(() => {
    canUseBiometrics().then(setBioAvailable);
  }, []);

  if (settingPin) {
    return (
      <PinSetup
        onSaved={() => (markPinDecided(), setSettingPin(false), setMessage(en ? "PIN saved." : "पिन सहेजा गया।"))}
        onCancel={() => setSettingPin(false)}
      />
    );
  }

  const pinOn = hasPin();
  const bioOn = biometricOn();

  return (
    <Shell me={me} title={en ? "PIN and fingerprint" : "पिन और फ़िंगरप्रिंट"} back={{ href: "/account", label: en ? "Account" : "खाता" }}>
      {message && (
        <p role="status" className="rounded-2xl bg-good-soft px-4 py-3 text-sm font-medium text-good">
          {message}
        </p>
      )}
      <section className="card px-4 py-1">
        <div className="flex items-center gap-3.5 border-b border-[#EFEBE2] py-3.5">
          <span className="grid size-10 place-items-center rounded-xl bg-brand-50 text-brand-700">
            <Ico name="lock" size={20} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-semibold">{en ? "Open with a PIN" : "पिन से खोलें"}</span>
            <span className="block text-xs text-ink-soft">{pinOn ? (en ? "On · asked each time you open Kynex" : "चालू · हर बार खोलने पर") : en ? "Off" : "बंद"}</span>
          </span>
          <Switch
            label={en ? "Open with a PIN" : "पिन से खोलें"}
            on={pinOn}
            onChange={(next) => {
              setMessage(undefined);
              if (next) setSettingPin(true);
              else (clearPin(), refresh(), setMessage(en ? "PIN turned off. Fingerprint is off too, as it unlocks the PIN." : "पिन बंद। फ़िंगरप्रिंट भी बंद।"));
            }}
          />
        </div>
        {pinOn && (
          <button type="button" onClick={() => setSettingPin(true)} className="flex w-full items-center gap-3.5 border-b border-[#EFEBE2] py-3.5 text-left">
            <span className="grid size-10 place-items-center rounded-xl bg-brand-50 text-brand-700">
              <Ico name="edit" size={20} />
            </span>
            <span className="flex-1 text-[15px] font-semibold">{en ? "Change PIN" : "पिन बदलें"}</span>
            <Ico name="chev" size={18} className="text-ink-faint" />
          </button>
        )}
        <div className="flex items-center gap-3.5 py-3.5">
          <span className="grid size-10 place-items-center rounded-xl bg-brand-50 text-brand-700">
            <Ico name="finger" size={20} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-semibold">{en ? "Fingerprint or face" : "फ़िंगरप्रिंट या चेहरा"}</span>
            <span className="block text-xs text-ink-soft">
              {bioAvailable === false
                ? en
                  ? "This device doesn't have fingerprint or face unlock"
                  : "इस डिवाइस पर उपलब्ध नहीं"
                : !pinOn
                  ? en
                    ? "Turn the PIN on first"
                    : "पहले पिन चालू करें"
                  : bioOn
                    ? en
                      ? "On · used instead of typing the PIN"
                      : "चालू"
                    : en
                      ? "Off"
                      : "बंद"}
            </span>
          </span>
          <Switch
            label={en ? "Fingerprint or face" : "फ़िंगरप्रिंट या चेहरा"}
            on={pinOn && bioOn}
            disabled={!pinOn || bioAvailable !== true}
            onChange={async (next) => {
              setMessage(undefined);
              if (next) {
                if (!(await enableBiometric())) setMessage(en ? "Fingerprint wasn't turned on. Try again." : "फ़िंगरप्रिंट चालू नहीं हुआ।");
              } else disableBiometric();
              refresh();
            }}
          />
        </div>
      </section>
      <p className="px-1 text-xs text-ink-faint">
        {en
          ? "Your PIN and fingerprint stay on this phone. Kynex never sees them. Forgot your PIN? Sign out and sign in again with your mobile number."
          : "आपका पिन और फ़िंगरप्रिंट इसी फ़ोन पर रहते हैं।"}
      </p>
    </Shell>
  );
}
