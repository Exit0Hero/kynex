import { getGetMeQueryKey, useRequestSignInCode, useSignIn, useVerifySignInCode } from "@kynex/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";

/** Phase 1 test accounts, listed so testers can pick one. Removed before real patients use Kynex. */
const TEST_EMAILS = ["admin@kynex.test", "clinician1@kynex.test"];
/** Test patient numbers (no SMS is sent). The code is the TEST_SIGN_IN_CODE secret. */
const TEST_MOBILES = ["+919999900001", "+919999900002"];

const COUNTRY_CODE = "+91";

/** Turns what someone typed into +91 followed by the 10 digits, or undefined if it isn't a mobile number. */
function toMobile(typed: string): string | undefined {
  const digits = typed.replace(/\D/g, "");
  const national = digits.length === 12 && digits.startsWith("91") ? digits.slice(2) : digits;
  return /^[6-9][0-9]{9}$/.test(national) ? `${COUNTRY_CODE}${national}` : undefined;
}

export function SignIn() {
  const [mode, setMode] = useState<"patient" | "staff">("patient");
  return mode === "patient" ? <PatientSignIn onStaff={() => setMode("staff")} /> : <StaffSignIn onPatient={() => setMode("patient")} />;
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 px-5 py-10">
      <header className="flex items-center gap-3">
        <img src="/icon.svg" alt="" className="size-11 rounded-2xl shadow-soft" />
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Kynex</h1>
          <p className="text-sm text-ink-soft">Sign in to continue</p>
        </div>
      </header>
      {children}
      <a href="/status" className="text-center text-xs text-ink-faint underline">
        Platform status
      </a>
    </main>
  );
}

function PatientSignIn({ onStaff }: { onStaff: () => void }) {
  const queryClient = useQueryClient();
  const [typed, setTyped] = useState("");
  const [mobile, setMobile] = useState<string>();
  const [code, setCode] = useState("");
  const [sentTo, setSentTo] = useState<string>();
  const [wait, setWait] = useState(0);
  const [message, setMessage] = useState<string>();
  const request = useRequestSignInCode();
  const verify = useVerifySignInCode();

  // Counts down the 30 seconds before "Send again" is allowed.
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
      setMessage("Can't reach Kynex right now. Check your connection and try again.");
    }
  }

  async function askForCode(e: FormEvent) {
    e.preventDefault();
    const number = toMobile(typed);
    if (!number) return void setMessage("Enter a 10-digit Indian mobile number.");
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
        setMessage(`${res.data.error} Try again after ${until}.`);
        return;
      }
      setMessage(res.data.error);
    } catch {
      setMessage("Can't reach Kynex right now. Check your connection and try again.");
    }
  }

  const field = "rounded-xl border border-line px-3 py-2.5 text-base font-normal outline-none focus:border-brand-500";
  const button = "rounded-xl bg-brand-700 px-4 py-3 font-medium text-white disabled:opacity-60";

  return (
    <Shell>
      {!mobile ? (
        <form onSubmit={askForCode} className="flex flex-col gap-4 rounded-3xl bg-white p-6 shadow-soft">
          <label className="flex flex-col gap-1 text-sm font-medium">
            Mobile number
            <span className="flex gap-2">
              <span className="flex items-center rounded-xl border border-line bg-canvas px-3 text-base font-normal text-ink-soft">{COUNTRY_CODE}</span>
              <input
                type="tel"
                inputMode="tel"
                autoComplete="tel-national"
                required
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                placeholder="98765 43210"
                className={`${field} flex-1`}
              />
            </span>
          </label>
          {message && (
            <p role="alert" className="rounded-xl bg-bad-soft px-3 py-2 text-sm text-bad">
              {message}
            </p>
          )}
          <button type="submit" disabled={request.isPending} className={button}>
            {request.isPending ? "Sending…" : "Send code"}
          </button>
        </form>
      ) : (
        <form onSubmit={checkCode} className="flex flex-col gap-4 rounded-3xl bg-white p-6 shadow-soft">
          <p className="text-sm">
            We sent a 6-digit code to <span className="font-semibold">{sentTo}</span>.
          </p>
          <label className="flex flex-col gap-1 text-sm font-medium">
            Code
            <input
              inputMode="numeric"
              autoComplete="one-time-code"
              required
              maxLength={6}
              pattern="[0-9]{6}"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              className={`${field} text-center text-2xl tracking-[0.4em]`}
            />
          </label>
          {message && (
            <p role="alert" className="rounded-xl bg-bad-soft px-3 py-2 text-sm text-bad">
              {message}
            </p>
          )}
          <button type="submit" disabled={verify.isPending || code.length !== 6} className={button}>
            {verify.isPending ? "Checking…" : "Sign in"}
          </button>
          <div className="flex items-center justify-between text-sm">
            <button type="button" className="text-brand-700 underline" onClick={() => setMobile(undefined)}>
              Change number
            </button>
            <button
              type="button"
              disabled={wait > 0 || request.isPending}
              className="text-brand-700 underline disabled:text-ink-faint disabled:no-underline"
              onClick={() => mobile && send(mobile)}
            >
              {wait > 0 ? `Send again in ${wait}s` : "Send again"}
            </button>
          </div>
        </form>
      )}

      <button type="button" onClick={onStaff} className="text-center text-sm text-ink-soft underline">
        Clinic staff? Sign in with email
      </button>

      <details className="rounded-3xl border border-line bg-white/60 p-5 text-sm text-ink-soft">
        <summary className="cursor-pointer font-medium text-ink">Test numbers (phase 1)</summary>
        <p className="mt-2">These get no SMS. Use the test code shared with you.</p>
        <ul className="mt-2 grid grid-cols-1 gap-1">
          {TEST_MOBILES.map((n) => (
            <li key={n}>
              <button type="button" className="text-brand-700 underline" onClick={() => setTyped(n.slice(3))}>
                {n}
              </button>
            </li>
          ))}
        </ul>
      </details>
    </Shell>
  );
}

function StaffSignIn({ onPatient }: { onPatient: () => void }) {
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
        setMessage(`${res.data.error} Try again after ${until}.`);
        return;
      }
      setMessage(res.data.error);
    } catch {
      setMessage("Can't reach Kynex right now. Check your connection and try again.");
    }
  }

  return (
    <Shell>
      <form onSubmit={submit} className="flex flex-col gap-4 rounded-3xl bg-white p-6 shadow-soft">
        <label className="flex flex-col gap-1 text-sm font-medium">
          Email
          <input
            type="email"
            autoComplete="username"
            inputMode="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="rounded-xl border border-line px-3 py-2.5 text-base font-normal outline-none focus:border-brand-500"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          Password
          <input
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="rounded-xl border border-line px-3 py-2.5 text-base font-normal outline-none focus:border-brand-500"
          />
        </label>
        {message && (
          <p role="alert" className="rounded-xl bg-bad-soft px-3 py-2 text-sm text-bad">
            {message}
          </p>
        )}
        <button type="submit" disabled={signIn.isPending} className="rounded-xl bg-brand-700 px-4 py-3 font-medium text-white disabled:opacity-60">
          {signIn.isPending ? "Signing in…" : "Sign in"}
        </button>
      </form>

      <button type="button" onClick={onPatient} className="text-center text-sm text-ink-soft underline">
        Patient? Sign in with your mobile number
      </button>

      <details className="rounded-3xl border border-line bg-white/60 p-5 text-sm text-ink-soft">
        <summary className="cursor-pointer font-medium text-ink">Staff test accounts (phase 1)</summary>
        <p className="mt-2">All use the shared test password. Tap one to fill it in.</p>
        <ul className="mt-2 grid grid-cols-1 gap-1">
          {TEST_EMAILS.map((testEmail) => (
            <li key={testEmail}>
              <button type="button" className="text-brand-700 underline" onClick={() => setEmail(testEmail)}>
                {testEmail}
              </button>
            </li>
          ))}
        </ul>
      </details>
    </Shell>
  );
}
