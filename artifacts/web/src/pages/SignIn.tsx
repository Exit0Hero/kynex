import { WelcomeIntro } from "../components/next/Welcome.tsx";
import { inFrame } from "./onboarding/ConsentPage.tsx";
import { getGetMeQueryKey, useRequestSignInCode, useSignIn, useSignInWithInvite, useVerifySignInCode } from "@kynex/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useLang } from "../lib/lang.ts";

/** Phase 1 test accounts, listed so testers can pick one. Removed before real patients use Kynex. */
const TEST_EMAILS = ["admin@kynex.test", "clinician1@kynex.test"];
/** Test patient numbers (no SMS is sent). */
/** Demo numbers for management (99999 00011 to 00020) and the team's own (00001 to 00003). Phase 1 only. */
const DEMO_NUMBERS = Array.from({ length: 10 }, (_, i) => `99999 000${11 + i}`);
const TEAM_NUMBERS = ["99999 00001", "99999 00002", "99999 00003"];
/** Clinic demo patients, added "by the clinic" (99999 00021 to 00025), with their fixed invite codes 2026 0021 to 0025. */
const CLINIC_DEMO_NUMBERS = Array.from({ length: 5 }, (_, i) => `99999 000${21 + i}`);
const CLINIC_DEMO_CODES = Array.from({ length: 5 }, (_, i) => `202600${21 + i}`);
const TEST_MOBILES = [...DEMO_NUMBERS, ...CLINIC_DEMO_NUMBERS, ...TEAM_NUMBERS].map((n) => `+91${n.replace(/\s/g, "")}`);
/**
 * Phase 1 placeholder code for the listed test numbers only (the server's PLACEHOLDER_TEST_CODE). Removed before go-live.
 * Fork rule: there is no open testing here; any other number gets a real one-time code (CLAUDE.md, docs/UPSTREAM-SYNC.md).
 */
const TEST_CODE = "123456";

const COUNTRY_CODE = "+91";

/** The "no connection" message, in the app language. */
function offlineMessage(en: boolean): string {
  return en ? "Can't reach Kynex right now. Check your connection and try again." : "Kynex से अभी कनेक्ट नहीं हो पा रहा। अपना इंटरनेट चेक करें और फिर कोशिश करें।";
}

/** Turns what someone typed into +91 followed by the 10 digits, or undefined if it isn't a mobile number. */
function toMobile(typed: string): string | undefined {
  const digits = typed.replace(/\D/g, "");
  const national = digits.length === 12 && digits.startsWith("91") ? digits.slice(2) : digits;
  return /^[6-9][0-9]{9}$/.test(national) ? `${COUNTRY_CODE}${national}` : undefined;
}

export function SignIn() {
  // The clinic's invite link opens /clinic (with the code): straight to the clinic patients' sign-in.
  const [mode, setMode] = useState<"welcome" | "patient" | "clinic" | "staff">(() => (window.location.pathname === "/clinic" ? "clinic" : "welcome"));
  if (mode === "welcome") return <WelcomeIntro onStart={() => setMode("patient")} onClinic={() => setMode("clinic")} />;
  if (mode === "staff") return <StaffSignIn onPatient={() => setMode("patient")} />;
  if (mode === "clinic") return <ClinicCodeSignIn onBack={() => setMode("welcome")} onMobile={() => setMode("patient")} />;
  return <PatientSignIn onBack={() => setMode("welcome")} onStaff={() => setMode("staff")} />;
}

export function Icon({ d, size = 22, className = "" }: { d: string; size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d={d} />
    </svg>
  );
}
export const BACK = "M15 5l-7 7 7 7";
const LOCK = "M5 11h14v10H5zM8 11V8a4 4 0 0 1 8 0v3";
const CLINIC = "M4 21V8l8-5 8 5v13M9 21v-6h6v6M12 8v4M10 10h4";
const CHEV = "M9 5l7 7-7 7";
const CLOCK = "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2";

function IndiaFlag() {
  return (
    <svg width="24" height="16" viewBox="0 0 22 15" aria-hidden="true" className="shrink-0 rounded-[3px] shadow-[0_0_0_1px_rgba(0,0,0,.08)]">
      <rect width="22" height="5" fill="#FF9933" />
      <rect y="5" width="22" height="5" fill="#fff" />
      <rect y="10" width="22" height="5" fill="#138808" />
      <circle cx="11" cy="7.5" r="1.8" fill="none" stroke="#000080" strokeWidth=".7" />
    </svg>
  );
}

/** Light onboarding page: back button, content, and the main action at the bottom. */
export function Step({ onBack, children, footer }: { onBack?: () => void; children: ReactNode; footer: ReactNode }) {
  const [lang] = useLang();
  const en = lang === "en";
  return (
    <div className="min-h-dvh md:grid md:grid-cols-[46%_1fr]">
      {/* PC and tablet: the V2 split screen, art on the left. */}
      <aside className="screen-dark relative hidden overflow-hidden md:block">
        <img src="/art/hero34.webp" alt="" className="absolute -right-10 top-8 h-[88%] max-w-none opacity-90 drop-shadow-[0_0_40px_rgba(255,138,31,.35)]" />
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(8,22,32,0)_40%,rgba(8,22,32,.9)_85%)]" />
        <div className="absolute inset-x-10 bottom-10 flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <div className="grid size-10 place-items-center rounded-xl bg-gradient-to-br from-[#FFB15C] to-accent-500 text-xl font-extrabold text-ink">K</div>
            <div>
              <div className="text-sub font-extrabold tracking-tight">Kynex</div>
              <div className="-mt-0.5 text-xs font-semibold text-[#A9B7C3]">{en ? "by QI Spine" : "QI Spine की तरफ़ से"}</div>
            </div>
          </div>
          <p className="h-display text-page">{en ? "Your physio, with you at every exercise." : "आपका फ़िज़ियो, हर एक्सरसाइज़ में आपके साथ।"}</p>
        </div>
      </aside>
      <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-5 pb-6 pt-4 md:justify-center md:py-12">
        <div className="flex min-h-14 items-center">
          {onBack && (
            <button type="button" onClick={onBack} aria-label={en ? "Back" : "वापस"} className="-ml-1 grid size-11 place-items-center rounded-full border border-line bg-white">
              <Icon d={BACK} />
            </button>
          )}
        </div>
        <div className="mt-2 flex flex-col gap-5">{children}</div>
        <div className="flex-1 md:max-h-12" />
        <div className="mt-8 flex flex-col gap-3">{footer}</div>
      </main>
    </div>
  );
}

function Alert({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-2xl bg-bad-soft px-4 py-3 text-sm font-medium text-bad">
      {message}
    </p>
  );
}

function PatientSignIn({ onBack, onStaff }: { onBack: () => void; onStaff: () => void }) {
  const [lang] = useLang();
  const en = lang === "en";
  const queryClient = useQueryClient();
  const [typed, setTyped] = useState("");
  const [mobile, setMobile] = useState<string>();
  const [code, setCode] = useState("");
  const [sentTo, setSentTo] = useState<string>();
  const [wait, setWait] = useState(0);
  const [message, setMessage] = useState<string>();
  const request = useRequestSignInCode();
  const verify = useVerifySignInCode();

  // Counts down the 30 seconds before "Resend code" is allowed.
  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  async function send(number: string) {
    setMessage(undefined);
    try {
      const res = await request.mutateAsync({ data: { mobile: number } });
      if (res.status === 202) {
        setMobile(number);
        setSentTo(res.data.maskedMobile);
        setWait(res.data.resendInSeconds);
        setCode("");
        return;
      }
      if (res.status === 429 && res.data.resendInSeconds) setWait(res.data.resendInSeconds);
      setMessage(res.data.error);
    } catch {
      setMessage(offlineMessage(en));
    }
  }

  async function askForCode(e: FormEvent) {
    e.preventDefault();
    const number = toMobile(typed);
    if (!number) return void setMessage(en ? "Enter a 10-digit Indian mobile number." : "10 अंकों का भारतीय मोबाइल नंबर डालें।");
    await send(number);
  }

  async function checkCode(e: FormEvent) {
    e.preventDefault();
    if (!mobile) return;
    setMessage(undefined);
    try {
      const res = await verify.mutateAsync({ data: { mobile, code } });
      if (res.status === 200) {
        queryClient.setQueryData(getGetMeQueryKey(), res);
        return;
      }
      if (res.status === 423) {
        const until = new Date(res.data.lockedUntil).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
        setMessage(en ? `${res.data.error} Try again after ${until}.` : `${res.data.error} ${until} के बाद फिर कोशिश करें।`);
        return;
      }
      setMessage(res.data.error);
    } catch {
      setMessage(offlineMessage(en));
    }
  }

  if (!mobile) {
    return (
      <form onSubmit={askForCode}>
        <Step
          onBack={onBack}
          footer={
            <>
              <button type="submit" disabled={request.isPending} className="btn-primary">
                {request.isPending ? (en ? "Sending…" : "भेज रहे हैं…") : en ? "Send code" : "कोड भेजें"}
              </button>
              <p className="flex items-center justify-center gap-2 text-center text-xs text-ink-faint">
                <Icon d={LOCK} size={14} /> {en ? "Your number is only used to sign in and reach you." : "आपका नंबर सिर्फ़ साइन इन करने और आपसे बात करने के लिए इस्तेमाल होता है।"}
              </p>
              <button type="button" onClick={onStaff} className="btn-ghost text-sm underline underline-offset-2">
                {en ? "Clinic staff? Sign in with email" : "क्लिनिक स्टाफ़? ईमेल से साइन इन करें"}
              </button>
            </>
          }
        >
          <div className="eyebrow">{en ? "Step 1 of 4" : "स्टेप 1 / 4"}</div>
          <h1 className="h-display">
            {en ? (
              <>
                What&apos;s your
                <br />
                mobile number?
              </>
            ) : (
              <>
                आपका मोबाइल
                <br />
                नंबर क्या है?
              </>
            )}
          </h1>
          <p className="text-ink-soft">{en ? "We'll send you a 6-digit code to sign in. No password to remember." : "साइन इन के लिए हम आपको 6 अंकों का कोड भेजेंगे। कोई पासवर्ड याद रखने की ज़रूरत नहीं।"}</p>
          <div className="flex gap-2">
            <div className="field flex w-[118px] shrink-0 flex-col py-2">
              <span className="text-note font-semibold text-ink-faint">{en ? "Country" : "देश"}</span>
              <span className="flex items-center gap-2">
                <IndiaFlag /> {COUNTRY_CODE}
              </span>
            </div>
            <label className="field flex min-w-0 flex-1 flex-col py-2">
              <span className="text-note font-semibold text-ink-faint">{en ? "Mobile number" : "मोबाइल नंबर"}</span>
              <input
                type="tel"
                inputMode="tel"
                autoComplete="tel-national"
                required
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                placeholder="98765 43210"
                className="w-full bg-transparent outline-none placeholder:font-normal placeholder:text-[#a0a9b0]"
              />
            </label>
          </div>
          <WhatsAppTick />
          <Alert message={message} />
          <TestHint>
            <span className="block">
              Demo numbers (tap one), code <b className="text-ink">{TEST_CODE}</b>:
            </span>
            <span className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-5">
              {DEMO_NUMBERS.map((n, i) => (
                <button
                  key={n}
                  type="button"
                  className="rounded-full bg-white px-2 py-1 text-note font-semibold text-accent-600 ring-1 ring-accent-200"
                  onClick={() => setTyped(n)}
                >
                  {i + 1}. …{n.slice(-5)}
                </button>
              ))}
            </span>
            <span className="mt-2 block text-xs">
              Team:{" "}
              {TEAM_NUMBERS.map((n, i) => (
                <span key={n}>
                  {i > 0 && ", "}
                  <button type="button" className="font-semibold text-accent-600 underline underline-offset-2" onClick={() => setTyped(n)}>
                    {n}
                  </button>
                </span>
              ))}
            </span>
          </TestHint>
        </Step>
      </form>
    );
  }

  return (
    <form onSubmit={checkCode}>
      <Step
        onBack={() => setMobile(undefined)}
        footer={
          <button type="submit" disabled={verify.isPending || code.length !== 6} className="btn-primary">
            {verify.isPending ? (en ? "Checking…" : "चेक हो रहा है…") : en ? "Verify" : "वेरिफ़ाई करें"}
          </button>
        }
      >
        <div className="eyebrow">{en ? "Step 1 of 4" : "स्टेप 1 / 4"}</div>
        <h1 className="h-display">{en ? "Enter the code" : "कोड डालें"}</h1>
        <p className="text-ink-soft">
          {en ? <>Sent to {sentTo}</> : <>{sentTo} पर भेजा गया</>} ·{" "}
          <button type="button" className="font-bold text-accent-600" onClick={() => setMobile(undefined)}>
            {en ? "Change" : "बदलें"}
          </button>
        </p>
        <CodeBoxes value={code} onChange={setCode} />
        <p className="flex items-center gap-2 text-sm text-ink-soft">
          <Icon d={CLOCK} size={16} />
          {wait > 0 ? (
            <>{en ? <>Resend in 0:{String(wait).padStart(2, "0")}</> : <>0:{String(wait).padStart(2, "0")} में दोबारा भेजें</>}</>
          ) : (
            <button type="button" disabled={request.isPending} className="font-semibold text-accent-600 underline underline-offset-2" onClick={() => send(mobile)}>
              {en ? "Resend code" : "कोड दोबारा भेजें"}
            </button>
          )}
        </p>
        <Alert message={message} />
        {TEST_MOBILES.includes(mobile) && (
          <TestHint>
            Test code <b className="text-ink">{TEST_CODE}</b>
          </TestHint>
        )}
      </Step>
    </form>
  );
}

/**
 * V2 "Allow updates on WhatsApp" tick, unticked until the person chooses. The choice is kept on
 * this device for now; it is sent to the server once WhatsApp messages are set up.
 */
function WhatsAppTick() {
  const [lang] = useLang();
  const en = lang === "en";
  const [on, setOn] = useState(() => localStorage.getItem("kynex.whatsapp") === "yes");
  function toggle() {
    const next = !on;
    setOn(next);
    localStorage.setItem("kynex.whatsapp", next ? "yes" : "no");
  }
  return (
    <div className="-mt-1 pl-1">
      <button type="button" role="checkbox" aria-checked={on} onClick={toggle} className="flex items-center gap-2 text-left">
        <span className={`tick !size-6 ${on ? "!border-accent-500 !bg-accent-500 text-ink" : ""}`}>{on && <Icon d="M5 12l5 5 9-10" size={14} className="[stroke-width:3]" />}</span>
        <span className="grid size-[26px] shrink-0 place-items-center rounded-full bg-[#25D366] text-white">
          <Icon d="M5 3h4l2 5-3 2a11 11 0 0 0 6 6l2-3 5 2v4a2 2 0 0 1-2 2A17 17 0 0 1 3 5a2 2 0 0 1 2-2z" size={14} />
        </span>
        <span className="text-note font-semibold">{en ? "Allow updates on WhatsApp" : "WhatsApp पर अपडेट पाएं"}</span>
      </button>
      <p className="mt-0.5 pl-[38px] text-xs text-ink-faint">{en ? "Session reminders and visit updates. You can turn this off any time." : "सेशन के रिमाइंडर और विज़िट की जानकारी। आप इसे कभी भी बंद कर सकते हैं।"}</p>
    </div>
  );
}

/** One box per digit (8 for a clinic code, split 4 + 4); one invisible input on top takes typing, paste and SMS autofill. */
function CodeBoxes({ value, onChange, length = 6 }: { value: string; onChange: (v: string) => void; length?: number }) {
  const [lang] = useLang();
  const en = lang === "en";
  const long = length > 6;
  return (
    <label className={`relative flex ${long ? "gap-2" : "gap-2"}`}>
      <span className="sr-only">{en ? `${length}-digit code` : `${length} अंकों का कोड`}</span>
      {Array.from({ length }, (_, i) => (
        <span
          key={i}
          aria-hidden="true"
          className={`field grid min-w-0 flex-1 place-items-center p-0 font-semibold ${long ? "h-[54px] text-sub" : "h-[62px] text-ask"} ${long && i === length / 2 ? "ml-2" : ""} ${i === Math.min(value.length, length - 1) ? "!border-accent-500 shadow-[0_0_0_4px_rgba(255,120,0,.12)]" : ""}`}
        >
          {value[i] ?? ""}
        </span>
      ))}
      <input
        inputMode="numeric"
        autoComplete="one-time-code"
        autoFocus
        maxLength={length + 2}
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, length))}
        className="absolute inset-0 h-full w-full cursor-text opacity-0"
      />
    </label>
  );
}

/**
 * Clinic patients: the clinic sends an 8-digit code on WhatsApp or email (the link carries it too).
 * The code opens the account the physio has set up, with their plan. One use; after that, their mobile number.
 */
function ClinicCodeSignIn({ onBack, onMobile }: { onBack: () => void; onMobile: () => void }) {
  const [lang] = useLang();
  const en = lang === "en";
  const queryClient = useQueryClient();
  const [code, setCode] = useState(() => (new URLSearchParams(window.location.search).get("code") ?? "").replace(/\D/g, "").slice(0, 8));
  const [message, setMessage] = useState<string>();
  const redeem = useSignInWithInvite();

  async function submit(e: FormEvent) {
    e.preventDefault();
    setMessage(undefined);
    try {
      const res = await redeem.mutateAsync({ data: { code } });
      if (res.status === 200) {
        window.history.replaceState(null, "", "/"); // the code is used up; don't leave it in the address bar
        queryClient.setQueryData(getGetMeQueryKey(), res);
        return;
      }
      setMessage(res.data.error);
    } catch {
      setMessage(offlineMessage(en));
    }
  }

  return (
    <form onSubmit={submit}>
      <Step
        onBack={onBack}
        footer={
          <>
            <button type="submit" disabled={redeem.isPending || code.length !== 8} className="btn-primary">
              {redeem.isPending ? (en ? "Checking…" : "चेक हो रहा है…") : en ? "Open my plan" : "मेरा प्लान खोलें"}
            </button>
            <button type="button" onClick={onMobile} className="btn-ghost text-sm underline underline-offset-2">
              {en ? "Used your code already? Sign in with your mobile number" : "कोड इस्तेमाल कर चुके हैं? मोबाइल नंबर से साइन इन करें"}
            </button>
          </>
        }
      >
        <div className="eyebrow">{en ? "QI Spine clinic patients" : "QI Spine क्लिनिक के मरीज़"}</div>
        <h1 className="h-display">
          {en ? (
            <>
              Sign in with the code
              <br />
              your clinic sent you
            </>
          ) : (
            <>
              क्लिनिक ने जो कोड भेजा है
              <br />
              उससे साइन इन करें
            </>
          )}
        </h1>
        <p className="text-ink-soft">
          {en
            ? "Your physio has set up your account. Enter the 8-digit code from their WhatsApp message or email."
            : "आपके फ़िज़ियो ने आपका अकाउंट बना दिया है। उनके WhatsApp मैसेज या ईमेल में आया 8 अंकों का कोड डालें।"}
        </p>
        <CodeBoxes value={code} onChange={setCode} length={8} />
        <p className="flex items-center gap-2 text-sm text-ink-soft">
          <Icon d={CLOCK} size={16} />{" "}
          {en ? "A code works once, for 7 days. No code? Ask your clinic to send a new one." : "एक कोड एक ही बार चलता है, और 7 दिन तक के लिए है। कोड नहीं मिला? अपने क्लिनिक से नया कोड भेजने को कहें।"}
        </p>
        <Alert message={message} />
        <TestHint>
          <span className="block">Clinic demo codes (tap one):</span>
          <span className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {CLINIC_DEMO_CODES.map((c, i) => (
              <button key={c} type="button" className="rounded-full bg-white px-2 py-1 text-note font-semibold text-accent-600 ring-1 ring-accent-200" onClick={() => setCode(c)}>
                {i + 1}. {c.slice(0, 4)} {c.slice(4)}
              </button>
            ))}
          </span>
        </TestHint>
      </Step>
    </form>
  );
}

/** Phase 1 only: tells testers which number and code to use. */
function TestHint({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-2xl border border-dashed border-accent-200 bg-accent-50 px-4 py-3 text-sm text-ink-soft">
      <span className="mr-2 rounded-full bg-accent-100 px-2 py-0.5 text-xs font-bold text-accent-700">Testing</span>
      {children}
    </p>
  );
}

function StaffSignIn({ onPatient }: { onPatient: () => void }) {
  const [lang] = useLang();
  const en = lang === "en";
  const queryClient = useQueryClient();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState<string>();
  const signIn = useSignIn();

  async function submit(e: FormEvent) {
    e.preventDefault();
    setMessage(undefined);
    try {
      const res = await signIn.mutateAsync({ data: { email, password } });
      if (res.status === 200) {
        queryClient.setQueryData(getGetMeQueryKey(), res); // shows the home page straight away
        return;
      }
      if (res.status === 423) {
        const until = new Date(res.data.lockedUntil).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
        setMessage(en ? `${res.data.error} Try again after ${until}.` : `${res.data.error} ${until} के बाद फिर कोशिश करें।`);
        return;
      }
      setMessage(res.data.error);
    } catch {
      setMessage(offlineMessage(en));
    }
  }

  return (
    <form onSubmit={submit}>
      <Step
        onBack={onPatient}
        footer={
          <>
            <button type="submit" disabled={signIn.isPending} className="btn-primary">
              {signIn.isPending ? (en ? "Signing in…" : "साइन इन हो रहा है…") : en ? "Sign in" : "साइन इन करें"}
            </button>
            <button type="button" onClick={onPatient} className="btn-ghost text-sm underline underline-offset-2">
              {en ? "Patient? Sign in with your mobile number" : "मरीज़ हैं? मोबाइल नंबर से साइन इन करें"}
            </button>
          </>
        }
      >
        <div className="eyebrow">Clinic staff</div>
        <h1 className="h-display">Sign in with email</h1>
        <label className="field flex flex-col py-2">
          <span className="text-note font-semibold text-ink-faint">Email</span>
          <input
            type="email"
            autoComplete="username"
            inputMode="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full bg-transparent outline-none"
          />
        </label>
        <label className="field flex flex-col py-2">
          <span className="text-note font-semibold text-ink-faint">Password</span>
          <input
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full bg-transparent outline-none"
          />
        </label>
        <Alert message={message} />
        <TestHint>
          Test accounts use the shared test password:{" "}
          {TEST_EMAILS.map((testEmail, i) => (
            <span key={testEmail}>
              {i > 0 && ", "}
              <button type="button" className="font-bold text-accent-600 underline underline-offset-2" onClick={() => setEmail(testEmail)}>
                {testEmail}
              </button>
            </span>
          ))}
        </TestHint>
      </Step>
    </form>
  );
}
