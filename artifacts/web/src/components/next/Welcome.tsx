import { useState } from "react";
import { useLang } from "../../lib/lang.ts";
import { VoiceMark } from "../VoiceMark.tsx";
import { Flow, FlowFoot, RoundBack } from "./Flow.tsx";
import { NIco } from "./NIco.tsx";

/**
 * The first screens a person sees (next look, version 3.3): the welcome, then three short pages on what they
 * get: the service, the camera, Kynex AI. Then sign-in by mobile number.
 */
export function WelcomeIntro({ onStart, onClinic }: { onStart: () => void; /** Not given to someone already signed in: the sign-in and clinic choices are left out. */ onClinic?: () => void }) {
  const [lang] = useLang();
  const en = lang === "en";
  const [slide, setSlide] = useState<number | null>(null);

  if (slide === null) {
    return (
      <Flow>
        <div className="flex flex-1 flex-col items-center justify-center text-center">
          <p className="nx-logo">
            Kyn<span>ex</span>
          </p>
          <p className="nx-sub mt-2.5 !text-[17px]">
            {en ? "From pain to " : "दर्द से "}
            <span className="nx-em">{en ? "recovery" : "आराम"}</span>
            {en ? ", with your QI Spine physio." : " तक, आपके QI Spine फ़िज़ियो के साथ।"}
          </p>
          <p className="nx-sub mt-10 max-w-[280px]">{en ? "“Hello. I am Kynex AI. I will help you through your recovery.”" : "“नमस्ते। मैं Kynex AI हूँ। ठीक होने के सफ़र में मैं आपके साथ हूँ।”"}</p>
        </div>
        <FlowFoot>
          <button type="button" className="nx-pb" onClick={() => setSlide(0)}>
            {en ? "Let us begin" : "आइए शुरू करें"}
          </button>
          {onClinic && (
            <>
              <button type="button" className="nx-txtb" onClick={onStart}>
                {en ? "Already have an account? Sign in" : "पहले से खाता है? साइन इन करें"}
              </button>
              <button type="button" className="nx-g flex w-full items-center gap-3 p-4 text-left" onClick={onClinic}>
                <span className="grid size-11 shrink-0 place-items-center rounded-full bg-[rgba(244,128,32,.12)] text-[#b3540d]">
                  <NIco name="home" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-semibold">{en ? "Coming from a QI Spine clinic?" : "QI Spine क्लिनिक से आ रहे हैं?"}</span>
                  <span className="block text-sm text-ink-soft">{en ? "Sign in with the code your clinic sent you" : "क्लिनिक के भेजे कोड से साइन इन करें"}</span>
                </span>
                <NIco name="chev" />
              </button>
            </>
          )}
        </FlowFoot>
      </Flow>
    );
  }

  const slides = [
    {
      h: en ? "Your own physio, with you every day" : "आपके अपने फ़िज़ियो, हर दिन साथ",
      p: en ? "A QI Spine physio sets your plan, sees every session and changes it as you get better." : "QI Spine के फ़िज़ियो आपकी योजना बनाते हैं, हर सेशन देखते हैं और सुधार के साथ बदलते हैं।",
      art: (
        <div className="nx-g w-[262px] p-4 text-left">
          <div className="flex items-center gap-3.5">
            <span className="nx-av !size-[52px]">
              <NIco name="user" />
            </span>
            <div>
              <b className="font-semibold">{en ? "Your physio" : "आपके फ़िज़ियो"}</b>
              <p className="nx-sub">QI Spine</p>
            </div>
          </div>
          <p className="mt-3.5 rounded-[18px_18px_18px_6px] bg-[rgba(31,51,80,.06)] px-3.5 py-3">{en ? "“Lovely work this week. Keep the squats slow.”" : "“इस हफ़्ते बहुत अच्छा। स्क्वैट धीरे करें।”"}</p>
        </div>
      ),
    },
    {
      h: en ? "The camera counts and corrects" : "कैमरा गिनता और सुधारता है",
      p: en ? "Stand your phone on the floor. Kynex watches each movement, counts for you and shows what to change." : "फ़ोन ज़मीन पर रखें। Kynex हर हरकत देखता है, गिनता है और बताता है क्या बदलना है।",
      art: <img src="/art/next/squats-on-foam-pad.jpg" alt="" className="h-[230px] w-[270px] rounded-[30px] object-cover" />,
    },
    {
      h: en ? "Just talk to Kynex AI" : "बस Kynex AI से बात करें",
      p: en ? "Ask for anything in your own words. It listens, waits for you to finish, and does it." : "अपने शब्दों में कुछ भी कहें। वह सुनता है, आपके पूरा करने का इंतज़ार करता है, और कर देता है।",
      art: (
        <div className="flex flex-col items-center gap-4">
          <VoiceMark mood="listening" className="size-[96px]" />
          <p className="nx-sub max-w-[260px]">{en ? "One button, bottom right, once you are in the app." : "ऐप के अंदर, नीचे राइट की तरफ़ एक बटन।"}</p>
        </div>
      ),
    },
  ];
  const s = slides[slide]!;
  return (
    <Flow>
      <div className="flex min-h-[46px] items-center gap-2.5">
        <RoundBack label={en ? "Back" : "पीछे"} onClick={() => setSlide(slide ? slide - 1 : null)} />
        <span className="flex-1" />
        <button type="button" className="nx-txtb !w-auto !px-1.5" onClick={onStart}>
          {en ? "Skip" : "छोड़ें"}
        </button>
      </div>
      <div className="flex flex-1 flex-col items-center justify-center text-center">
        <div className="flex min-h-[262px] items-center justify-center">{s.art}</div>
        <h1 className="nx-q mt-6">{s.h}</h1>
        <p className="nx-sub mt-1.5 max-w-[310px]">{s.p}</p>
        <div className="nx-dots">
          {slides.map((_, i) => (
            <i key={i} className={i === slide ? "on" : ""} />
          ))}
        </div>
      </div>
      <FlowFoot>
        <button type="button" className="nx-pb" onClick={() => (slide < 2 ? setSlide(slide + 1) : onStart())}>
          {slide < 2 ? (en ? "Next" : "आगे") : en ? "Get started" : "शुरू करें"}
        </button>
      </FlowFoot>
    </Flow>
  );
}
