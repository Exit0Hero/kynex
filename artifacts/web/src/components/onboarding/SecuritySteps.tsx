import { useEffect, useState, type ReactNode } from "react";
import { biometricOn, canUseBiometrics, checkPin, clearPin, enableBiometric, hasPin, isPin, isUnlocked, markPinDecided, markUnlocked, pinDecided, setPin, unlockWithBiometric } from "../../lib/pin.ts";

/** Shows the PIN offer, PIN set-up, fingerprint offer, lock screen and tour, in that order, once each. */
export function SecuritySteps({ children }: { children: ReactNode }) {
  const [, force] = useState(0);
  const again = () => force((n) => n + 1);

  if (!pinDecided()) return <PinOffer onDone={again} />;
  if (hasPin() && !isUnlocked()) return <PinLock onDone={again} />;
  if (!tourDone()) return <Tour onDone={again} />;
  return <>{children}</>;
}

const TOUR_KEY = "kynex.tour.done";
const tourDone = () => localStorage.getItem(TOUR_KEY) === "1";

const SHELL = "mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 px-5 py-10";
const CARD = "flex flex-col gap-4 rounded-3xl bg-white p-6 text-center shadow-soft";
const PRIMARY = "w-full rounded-xl bg-brand-700 px-4 py-3 font-medium text-white disabled:opacity-60";
const SECONDARY = "w-full rounded-xl px-4 py-3 font-medium text-ink-soft";

function PinOffer({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState<"offer" | "setup" | "bio">("offer");
  if (step === "setup") return <PinSetup onSaved={() => setStep("bio")} />;
  if (step === "bio") return <BiometricOffer onDone={() => { markPinDecided(); onDone(); }} />;
  return (
    <main className={SHELL}>
      <div className={CARD}>
        <h1 className="text-xl font-semibold tracking-tight">Open Kynex with a PIN</h1>
        <p className="text-sm text-ink-soft">Set a 4-digit PIN so you can open the app quickly, without waiting for a code each time.</p>
        <button type="button" onClick={() => setStep("setup")} className={PRIMARY}>
          Set up a PIN
        </button>
        <button
          type="button"
          onClick={() => {
            markPinDecided();
            onDone();
          }}
          className={SECONDARY}
        >
          Not now
        </button>
      </div>
    </main>
  );
}

function PinSetup({ onSaved }: { onSaved: () => void }) {
  const [first, setFirst] = useState("");
  const [confirm, setConfirm] = useState<string>();
  const [message, setMessage] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function next() {
    if (!isPin(first)) return setMessage("Enter four digits.");
    if (confirm === undefined) {
      setConfirm("");
      setMessage(undefined);
      return;
    }
    if (confirm !== first) {
      setMessage("Those don't match. Try the same four digits again.");
      setConfirm("");
      return;
    }
    setBusy(true);
    await setPin(first);
    setBusy(false);
    onSaved();
  }

  const current = confirm === undefined ? first : confirm;
  const set = confirm === undefined ? setFirst : setConfirm;

  return (
    <main className={SHELL}>
      <div className={CARD}>
        <h1 className="text-xl font-semibold tracking-tight">{confirm === undefined ? "Create a 4-digit PIN" : "Type the PIN again"}</h1>
        <p className="text-sm text-ink-soft">Any four digits you'll remember. Only this phone or computer keeps it.</p>
        <PinDots value={current} />
        <Keypad onDigit={(d) => current.length < 4 && set(current + d)} onBack={() => set(current.slice(0, -1))} />
        {message && (
          <p role="alert" className="rounded-xl bg-bad-soft px-3 py-2 text-sm text-bad">
            {message}
          </p>
        )}
        <button type="button" disabled={current.length !== 4 || busy} onClick={next} className={PRIMARY}>
          {confirm === undefined ? "Next" : "Save PIN"}
        </button>
      </div>
    </main>
  );
}

function BiometricOffer({ onDone }: { onDone: () => void }) {
  const [available, setAvailable] = useState<boolean>();
  useEffect(() => {
    canUseBiometrics().then(setAvailable);
  }, []);
  useEffect(() => {
    if (available === false) onDone(); // no fingerprint or face on this device: nothing to offer
  }, [available, onDone]);
  if (available !== true) return null;
  return (
    <main className={SHELL}>
      <div className={CARD}>
        <h1 className="text-xl font-semibold tracking-tight">Use your fingerprint or face</h1>
        <p className="text-sm text-ink-soft">Open Kynex with your fingerprint or face instead of typing the PIN. Your PIN still works.</p>
        <button
          type="button"
          onClick={async () => {
            await enableBiometric();
            onDone();
          }}
          className={PRIMARY}
        >
          Turn on
        </button>
        <button type="button" onClick={onDone} className={SECONDARY}>
          Not now
        </button>
      </div>
    </main>
  );
}

function PinLock({ onDone }: { onDone: () => void }) {
  const [pin, setPinValue] = useState("");
  const [message, setMessage] = useState<string>();
  const [tries, setTries] = useState(0);
  const [busy, setBusy] = useState(false);

  async function submit(value: string) {
    setBusy(true);
    const ok = await checkPin(value);
    setBusy(false);
    if (ok) {
      markUnlocked();
      onDone();
      return;
    }
    const count = tries + 1;
    setTries(count);
    setPinValue("");
    if (count >= 5) {
      // Five wrong PINs: forget the PIN and sign out, so the next sign-in is with a code.
      clearPin();
      await fetch("/api/auth/sign-out", { method: "POST" });
      window.location.assign("/");
      return;
    }
    setMessage(count === 4 ? "Wrong PIN. One more try, then you'll sign in with a code." : "Wrong PIN. Try again.");
  }

  async function biometric() {
    if (!biometricOn()) return;
    if (await unlockWithBiometric()) {
      markUnlocked();
      onDone();
    }
  }

  return (
    <main className={SHELL}>
      <div className={CARD}>
        <h1 className="text-xl font-semibold tracking-tight">Enter your PIN</h1>
        <PinDots value={pin} />
        <Keypad
          onDigit={(d) => {
            if (pin.length >= 4 || busy) return;
            const next = pin + d;
            setPinValue(next);
            if (next.length === 4) void submit(next);
          }}
          onBack={() => setPinValue(pin.slice(0, -1))}
        />
        {message && (
          <p role="alert" className="rounded-xl bg-bad-soft px-3 py-2 text-sm text-bad">
            {message}
          </p>
        )}
        {biometricOn() && (
          <button type="button" onClick={biometric} className={SECONDARY}>
            Use fingerprint or face
          </button>
        )}
      </div>
    </main>
  );
}

const TOUR_STEPS = [
  { title: "Today", text: "Your exercises for the day are here, with the time you need." },
  { title: "Progress", text: "See how your sessions and pain are going over the weeks." },
  { title: "Kin", text: "Add family who can see your progress, with your approval." },
  { title: "Learn", text: "Watch how each exercise is done, with a voice guide." },
];

function Tour({ onDone }: { onDone: () => void }) {
  const [i, setI] = useState(0);
  const step = TOUR_STEPS[i]!;
  const finish = () => {
    localStorage.setItem(TOUR_KEY, "1");
    onDone();
  };
  return (
    <main className={SHELL}>
      <div className={CARD}>
        <p className="text-xs text-ink-faint">
          {i + 1} of {TOUR_STEPS.length}
        </p>
        <h1 className="text-xl font-semibold tracking-tight">{step.title}</h1>
        <p className="text-sm text-ink-soft">{step.text}</p>
        <button type="button" onClick={() => (i >= TOUR_STEPS.length - 1 ? finish() : setI(i + 1))} className={PRIMARY}>
          {i >= TOUR_STEPS.length - 1 ? "Start" : "Next"}
        </button>
        <button type="button" onClick={finish} className={SECONDARY}>
          Skip the tour
        </button>
      </div>
    </main>
  );
}

function PinDots({ value }: { value: string }) {
  return (
    <div className="flex justify-center gap-3" aria-label={`${value.length} of 4 digits`}>
      {[0, 1, 2, 3].map((n) => (
        <span key={n} className={`size-3.5 rounded-full ${n < value.length ? "bg-brand-700" : "bg-line"}`} />
      ))}
    </div>
  );
}

function Keypad({ onDigit, onBack }: { onDigit: (d: string) => void; onBack: () => void }) {
  const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "⌫"];
  return (
    <div className="grid grid-cols-3 gap-3">
      {keys.map((k, i) =>
        k === "" ? (
          <span key={i} />
        ) : (
          <button
            key={i}
            type="button"
            aria-label={k === "⌫" ? "Delete" : k}
            onClick={() => (k === "⌫" ? onBack() : onDigit(k))}
            className="rounded-2xl border border-line bg-white py-4 text-2xl font-medium active:bg-brand-50"
          >
            {k}
          </button>
        ),
      )}
    </div>
  );
}
