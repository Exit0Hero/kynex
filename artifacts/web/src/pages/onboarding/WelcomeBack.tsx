import { useStartAgain, type Me } from "@kynex/api-client-react";
import { useState } from "react";
import { replayIntro } from "../../lib/prefs.ts";
import { Flow, FlowFoot } from "../../components/next/Flow.tsx";
import { useLang } from "../../lib/lang.ts";
import { HOME_PICTURE } from "../../lib/pictures.ts";
import { clearVideos } from "../../lib/videos.ts";
import { Sheet } from "../PatientHome.tsx";

const KEY = "kynex-welcome-back";

/** Called as someone signs in: if their assessment is already saved, the app first asks what they want to do. */
export function askOnReturn(me: Me): void {
  if (!me.testAccount || !me.assessmentDoneAt || !me.onboarding.consented || !me.onboarding.profileDone) return;
  try {
    sessionStorage.setItem(KEY, me.id);
  } catch {
    /* private mode: straight to Home */
  }
}

export function shouldAsk(me: Me): boolean {
  try {
    return sessionStorage.getItem(KEY) === me.id && !!me.assessmentDoneAt;
  } catch {
    return false;
  }
}

function answered(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* nothing to clear */
  }
}

/**
 * Test app (D-094): someone who has already done the assessment signs in again. Go to Home with everything
 * saved, or wipe it all and start the assessment again. Touch only: Kynex AI is not on this page.
 */
export function WelcomeBack({ me, onHome }: { me: Me; onHome: () => void }) {
  const [lang] = useLang();
  const en = lang === "en";
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const startAgain = useStartAgain();
  const name = me.displayName.split(/\s+/)[0] ?? me.displayName;
  const hour = new Date().getHours();
  const hello = en ? (hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening") : "नमस्ते";
  const day = new Date(me.assessmentDoneAt ?? Date.now()).toLocaleDateString(en ? "en-IN" : "hi-IN", { day: "numeric", month: "long" });

  async function restart() {
    setError(null);
    const res = await startAgain.mutateAsync().catch(() => null);
    if (res?.status !== 200) {
      setError(en ? "Nothing was deleted. Check your connection and try again." : "कुछ नहीं मिटाया गया। कनेक्शन देखकर फिर कोशिश कीजिए।");
      return;
    }
    // The exercise videos are kept on this phone, not on the server, so they are cleared here.
    await clearVideos();
    answered();
    replayIntro(true);
    window.location.assign("/");
  }

  return (
    <Flow>
      <p className="mt-3.5 text-center text-[13px] uppercase tracking-[.08em] text-ink-soft">{en ? "Welcome back" : "वापसी पर स्वागत है"}</p>
      <h1 className="nx-h2 mt-6">
        {hello}, {name}
        {en ? "." : "।"}
        <br />
        {en ? "Your answers are saved." : "आपके जवाब सुरक्षित हैं।"}
      </h1>
      <p className="nx-sub mt-2">{en ? `You finished your assessment on ${day}.` : `आपने ${day} को अपना आकलन पूरा किया था।`}</p>
      <div className="nx-g mt-5 overflow-hidden rounded-[28px] p-2">
        <img src={HOME_PICTURE} alt="" className="block h-[230px] w-full rounded-[22px] object-cover" style={{ objectPosition: "30% 40%" }} />
      </div>
      <FlowFoot>
        <button
          type="button"
          className="nx-pb"
          onClick={() => {
            answered();
            onHome();
          }}
        >
          {en ? "Go to Home" : "होम पर जाएँ"}
        </button>
        <button type="button" className="nx-sb mt-2.5" onClick={() => setConfirm(true)}>
          {en ? "Restart assessment" : "आकलन फिर से शुरू करें"}
        </button>
      </FlowFoot>
      {confirm && (
        <Sheet onClose={() => !startAgain.isPending && setConfirm(false)} label={en ? "Restart your assessment?" : "आकलन फिर से शुरू करें?"}>
          <h3>{en ? "Restart your assessment?" : "आकलन फिर से शुरू करें?"}</h3>
          <p className="nx-sub mt-2">
            {en
              ? "Your answers, pain scores, exercise results and reports will be deleted. This cannot be undone."
              : "आपके जवाब, दर्द के स्कोर, व्यायाम के नतीजे और रिपोर्ट मिटा दिए जाएँगे। इसे वापस नहीं लाया जा सकता।"}
          </p>
          {error && (
            <p role="alert" className="mt-2 font-medium text-bad">
              {error}
            </p>
          )}
          <button type="button" className="nx-pb red mt-[18px]" disabled={startAgain.isPending} onClick={() => void restart()}>
            {startAgain.isPending ? (en ? "Deleting…" : "मिटा रहे हैं…") : en ? "Yes, delete and restart" : "हाँ, मिटाकर शुरू करें"}
          </button>
          <button type="button" className="nx-sb grey mt-2.5" disabled={startAgain.isPending} onClick={() => setConfirm(false)}>
            {en ? "No, keep my data" : "नहीं, मेरा डेटा रखें"}
          </button>
        </Sheet>
      )}
    </Flow>
  );
}
