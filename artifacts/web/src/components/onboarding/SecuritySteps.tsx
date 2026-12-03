import { useEffect, useLayoutEffect, useState, type ReactNode } from "react";
import { biometricOn, canUseBiometrics, checkPin, clearPin, enableBiometric, hasPin, isPin, isUnlocked, markPinDecided, markUnlocked, pinDecided, setPin, unlockWithBiometric } from "../../lib/pin.ts";

/** Shows the PIN offer, PIN set-up, fingerprint offer, lock screen and tour, in that order, once each. */
export function SecuritySteps({ children }: { children: ReactNode }) {
  const [, force] = useState(0);
  const again = () => force((n) => n + 1);

  if (!pinDecided()) return <PinOffer onDone={again} />;
  if (hasPin() && !isUnlocked()) return <PinLock onDone={again} />;
  if (!tourDone())
    return (
      <>
        {children}
        <Tour onDone={again} />
      </>
    );
  return <>{children}</>;
}

// V2 tour (3 Dec 2026). A new key, so people who saw the earlier card tour see this one once.
const TOUR_KEY = "kynex.tour.v2.done";
const tourDone = () => localStorage.getItem(TOUR_KEY) === "1";

const SHELL = "mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 px-5 py-10";
const CARD = "flex flex-col items-stretch gap-4 text-center";
const PRIMARY = "w-full btn-primary";
const SECONDARY = "w-full btn-ghost";

function PinOffer({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState<"offer" | "setup" | "bio">("offer");
  if (step === "setup") return <PinSetup onSaved={() => setStep("bio")} />;
  if (step === "bio") return <BiometricOffer onDone={() => { markPinDecided(); onDone(); }} />;
  return (
    <main className={SHELL}>
      <div className={CARD}>
        <h1 className="h-display text-[27px]">Open Kynex with a PIN</h1>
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

/** Create (or change) the PIN: type it, then type it again. */
export function PinSetup({ onSaved, onCancel }: { onSaved: () => void; onCancel?: () => void }) {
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
        <h1 className="h-display text-[27px]">{confirm === undefined ? "Create a 4-digit PIN" : "Type the PIN again"}</h1>
        <p className="text-sm text-ink-soft">Any four digits you'll remember. Only this phone or computer keeps it.</p>
        <PinDots value={current} />
        <Keypad onDigit={(d) => current.length < 4 && set(current + d)} onBack={() => set(current.slice(0, -1))} />
        {message && (
          <p role="alert" className="rounded-2xl bg-bad-soft px-4 py-3 text-sm font-medium text-bad">
            {message}
          </p>
        )}
        <button type="button" disabled={current.length !== 4 || busy} onClick={next} className={PRIMARY}>
          {confirm === undefined ? "Next" : "Save PIN"}
        </button>
        {onCancel && (
          <button type="button" onClick={onCancel} className={SECONDARY}>
            Cancel
          </button>
        )}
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
        <h1 className="h-display text-[27px]">Use your fingerprint or face</h1>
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
        <h1 className="h-display text-[27px]">Enter your PIN</h1>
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
          <p role="alert" className="rounded-2xl bg-bad-soft px-4 py-3 text-sm font-medium text-bad">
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

/** V2 guided tour: each bottom tab in turn (side menu on a tablet or computer), then the account button. */
const TOUR_STEPS = [
  { target: "Today", title: "Your plan for today", text: "Start your session here. Your streak and Life Goal live on this screen too." },
  { target: "Progress", title: "See yourself improve", text: "Pain, movement and strength over time, on your 3D body." },
  { target: "Care", title: "Your care team", text: "Chat with your physio, book visits, or get help fast." },
  { target: "Kin", title: "Bring your family in", text: "Invite family to cheer you on. You decide what they can see." },
  { target: "Learn", title: "Know your body", text: "Short reads and every exercise explained, in your language." },
  { target: "account", title: "Your account", text: "Profile, language, PIN and privacy. Tap your initials any time." },
];
const TAB_STEPS = TOUR_STEPS.length - 1;

/** The on-screen spot for a tour step: the copy of the button that is showing (bottom tab, side menu or top bar). */
function findTarget(name: string): DOMRect | null {
  for (const el of document.querySelectorAll(`[data-tour="${name}"]`)) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) return r;
  }
  return null;
}

function Tour({ onDone }: { onDone: () => void }) {
  const [i, setI] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [view, setView] = useState({ w: window.innerWidth, h: window.innerHeight });
  const step = TOUR_STEPS[i]!;
  const last = i === TOUR_STEPS.length - 1;

  useLayoutEffect(() => {
    let frame = 0;
    const measure = () => {
      setView({ w: window.innerWidth, h: window.innerHeight });
      const r = findTarget(step.target);
      setRect(r);
      if (!r) frame = requestAnimationFrame(measure); // the page is still drawing: look again next frame
    };
    measure();
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [step.target]);

  const finish = () => {
    localStorage.setItem(TOUR_KEY, "1");
    onDone();
  };

  const PAD = 6;
  const width = Math.min(340, view.w - 36);
  let tip: React.CSSProperties = { left: 18, width, bottom: 120 };
  let arrow: React.CSSProperties | undefined;
  if (rect) {
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const side = view.w >= 768 && rect.right < 300 && step.target !== "account"; // side menu on a tablet or computer
    if (side) {
      const top = Math.max(18, Math.min(view.h - 260, cy - 60));
      tip = { left: rect.right + PAD + 18, top, width };
      arrow = { left: -8, top: cy - top - 8 };
    } else {
      const left = Math.max(18, Math.min(view.w - width - 18, cx - width / 2));
      const below = cy < view.h / 2;
      tip = below ? { left, top: rect.bottom + PAD + 16, width } : { left, bottom: view.h - rect.top + PAD + 16, width };
      arrow = below ? { top: -8, left: cx - left - 8 } : { bottom: -8, left: cx - left - 8 };
    }
  }

  return (
    <div className="fixed inset-0 z-[60]" role="dialog" aria-modal="true" aria-label={step.title}>
      {/* Dim everything except a rounded hole over the button. */}
      <svg aria-hidden className="absolute inset-0 size-full" width={view.w} height={view.h}>
        <defs>
          <mask id="kynex-tour-hole">
            <rect width="100%" height="100%" fill="white" />
            {rect && <rect x={rect.left - PAD} y={rect.top - PAD} width={rect.width + PAD * 2} height={rect.height + PAD * 2} rx={18} fill="black" />}
          </mask>
        </defs>
        <rect width="100%" height="100%" fill="rgba(8,22,32,.62)" mask="url(#kynex-tour-hole)" />
      </svg>
      {rect && (
        <div
          aria-hidden
          className="pointer-events-none absolute rounded-[18px] border-[3px] border-accent-500 shadow-[0_0_26px_6px_rgba(255,120,0,.55)]"
          style={{ left: rect.left - PAD, top: rect.top - PAD, width: rect.width + PAD * 2, height: rect.height + PAD * 2 }}
        />
      )}
      <div className="absolute rounded-[24px] bg-white px-[18px] pb-4 pt-[18px] shadow-[0_20px_50px_rgba(0,0,0,.3)] transition-all duration-300" style={tip}>
        {arrow && <span aria-hidden className="absolute size-4 rotate-45 rounded-[3px] bg-white" style={arrow} />}
        {!last && (
          <div className="flex items-center justify-between">
            <span className="eyebrow !text-accent-600">
              {i + 1} of {TAB_STEPS}
            </span>
            <button type="button" onClick={finish} className="text-sm font-semibold text-ink-soft">
              Skip tour
            </button>
          </div>
        )}
        <h2 className={`text-[21px] font-bold tracking-tight ${last ? "" : "mt-2"}`}>{step.title}</h2>
        <p className="mt-1.5 text-sm text-ink-soft">{step.text}</p>
        <div className="mt-3.5 flex items-center justify-between gap-3">
          {!last ? (
            <div className="flex gap-1.5">
              {Array.from({ length: TAB_STEPS }, (_, j) => (
                <i key={j} className={`h-[7px] rounded-full ${j === i ? "w-5 bg-accent-500" : "w-[7px] bg-field"}`} />
              ))}
            </div>
          ) : (
            <span />
          )}
          <button type="button" onClick={() => (last ? finish() : setI(i + 1))} className={`btn-primary !min-h-0 !px-5 !py-2.5 !text-sm ${last ? "w-full" : ""}`}>
            {last ? "Got it" : "Next"}
          </button>
        </div>
      </div>
    </div>
  );
}

function PinDots({ value }: { value: string }) {
  return (
    <div className="flex justify-center gap-3" aria-label={`${value.length} of 4 digits`}>
      {[0, 1, 2, 3].map((n) => (
        <span key={n} className={`size-[18px] rounded-full ${n < value.length ? "bg-ink" : "border-2 border-[#C9C3B5]"}`} />
      ))}
    </div>
  );
}

function Keypad({ onDigit, onBack }: { onDigit: (d: string) => void; onBack: () => void }) {
  const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "⌫"];
  return (
    <div className="grid grid-cols-3 gap-x-3.5 gap-y-2.5">
      {keys.map((k, i) =>
        k === "" ? (
          <span key={i} />
        ) : (
          <button
            key={i}
            type="button"
            aria-label={k === "⌫" ? "Delete" : k}
            onClick={() => (k === "⌫" ? onBack() : onDigit(k))}
            className="h-16 rounded-[20px] bg-white text-[27px] font-medium shadow-[0_1px_2px_rgba(11,34,51,.06)] active:bg-accent-50"
          >
            {k}
          </button>
        ),
      )}
    </div>
  );
}
