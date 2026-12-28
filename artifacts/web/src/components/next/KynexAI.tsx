import { useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { CENTRE_VISIT } from "../../lib/centres/api.ts";
import { useJourney } from "../../lib/centres/use-journey.ts";
import { soundSettings } from "../../lib/sounds.ts";
import { speak, stopSpeaking } from "../../lib/voice.ts";
import { VoiceMark, type VoiceMood } from "../VoiceMark.tsx";
import { useAssistant } from "./Assistant.tsx";
import { NIco } from "./NIco.tsx";

type Lang = "en" | "hi";

/** One thing the bubble can say on its own (the Home greeting, the offer after a session). */
export interface KynexPrompt {
  /** Shown once per key on this phone per day. */
  key: string;
  text: string;
  choices: { label: string; href?: string }[];
  /** Said aloud when the phone allows it; nothing is written twice on the page. */
  aloud?: string;
  /** Without a voice this greeting would only repeat the page, so it is not shown as a silent box. */
  voiceOnly?: boolean;
  /**
   * `aloud` has a recorded Fola clip (lib/voice.ts). It is played whenever the live voice cannot ask, that is, when the
   * microphone has not been allowed yet: the question is heard without the phone asking for anything.
   */
  recorded?: boolean;
}

let ctx: AudioContext | null = null;
/** The short sound when the bubble drops. A plain tone made in the page, not a voice. */
function tapSound() {
  if (!soundSettings().on) return;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === "suspended") void ctx.resume();
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "sine";
    o.frequency.value = 620;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.15, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
    o.connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + 0.13);
  } catch {
    /* no sound on this device */
  }
}

const today = () => new Date().toDateString();
function seenToday(key: string): boolean {
  try {
    return localStorage.getItem(`kynex-ai-${key}`) === today();
  } catch {
    return false;
  }
}
function markSeen(key: string): void {
  try {
    localStorage.setItem(`kynex-ai-${key}`, today());
  } catch {
    /* private mode: shown each time */
  }
}

/** Said only by people on the centre journey (project head, 26 Dec 2026). */
const VISIT_SAY = ["Book a visit", "विज़िट बुक करो"];
const SAY: { en: [string, string[]]; hi: [string, string[]] }[] = [
  { en: ["Move around", ["Open my progress", "Show my family"]], hi: ["कहीं भी जाएँ", ["मेरी प्रगति दिखाओ", "मेरा परिवार दिखाओ"]] },
  { en: ["Today", ["Start today's session", "My pain is four"]], hi: ["आज", ["आज का सेशन शुरू करो", "मेरा दर्द चार है"]] },
  { en: ["During exercise", ["Pause", "Skip the rest", "Stop"]], hi: ["एक्सरसाइज़ के समय", ["रुको", "आराम छोड़ो", "बंद करो"]] },
  { en: ["Your physio", [VISIT_SAY[0]!, "I have extreme pain"]], hi: ["आपके फ़िज़ियो", [VISIT_SAY[1]!, "बहुत तेज़ दर्द है"]] },
  { en: ["Reading", ["Read this page to me"]], hi: ["पढ़कर सुनाएँ", ["यह पेज पढ़कर सुनाओ"]] },
  { en: ["Microphone", ["Stop listening"]], hi: ["माइक", ["सुनना बंद करो"]] },
];

/**
 * Kynex: one fixed button, bottom right. Tapping it gives a short sound, turns the microphone on and
 * drops a dark bubble from the top that shows what is said. After an answer the bubble goes and the button
 * keeps listening until it is tapped again, "X" is pressed, or the patient says "stop listening".
 *
 * `compact` is for the camera screen: no bubble from the top (the top bar must stay), just a short dark
 * line above the button.
 *
 * `inPage`: the page itself shows what is asked and what was heard (sign-up, while talking), so the bubble does not
 * drop over the question to say it twice. A problem with the microphone or the internet still shows.
 */
export function KynexAI({ lang, prompt, compact = false, inPage = false, line }: { inPage?: boolean; lang: Lang; prompt?: KynexPrompt | null; compact?: boolean; line?: string | null }) {
  const [, navigate] = useLocation();
  const ai = useAssistant();
  const journey = useJourney();
  const en = lang === "en";
  const [open, setOpen] = useState<null | "menu" | "prompt">(null);
  const [talk, setTalk] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [note, setNote] = useState(false);
  const noted = useRef(false);
  const [hint, setHint] = useState(false);
  const orb = useRef<HTMLButtonElement>(null);
  const [hearing, setHearing] = useState(false);
  // From the moment the patient stops talking until it answers (or it was only a noise).
  const [working, setWorking] = useState(false);
  const [path] = useLocation();
  // On a question page the bubble must not hide the question.
  const asking = path.startsWith("/questionnaire") || path === "/session";
  const on = ai.state !== "off" && ai.state !== "nomic" && ai.state !== "offline" && ai.state !== "error";

  useEffect(() => {
    if (!prompt || compact) return;
    const key = prompt.key;
    const seen = seenToday(key);
    // A recorded question is asked every time its screen opens; everything else once a day.
    if (seen && !prompt.recorded) return;
    let gone = false;
    const playClip = () => soundSettings().on && speak(prompt.aloud ?? prompt.text, lang);
    const later: ReturnType<typeof setTimeout>[] = [];
    later.push(
      setTimeout(() => {
        if (seen) return void playClip();
        markSeen(key);
        void ai.greet(prompt.aloud ?? prompt.text).then((spoken) => {
          if (gone || (spoken && prompt.voiceOnly)) return;
          if (prompt.recorded) playClip();
          if (prompt.voiceOnly) {
            setHint(true);
            later.push(setTimeout(() => setHint(false), 8000));
          } else {
            setOpen("prompt");
            later.push(setTimeout(() => setOpen((o) => (o === "prompt" ? null : o)), 15000));
          }
        });
      }, 700),
    );
    return () => {
      gone = true;
      later.forEach(clearTimeout);
      if (prompt.recorded) stopSpeaking();
    };
  }, [prompt?.key]); // eslint-disable-line react-hooks/exhaustive-deps

  // The bubble shows while something is being said, then goes; the button keeps listening.
  useEffect(() => {
    if (ai.heard || ai.said) {
      setTalk(true);
      setHint(false);
      setOpen((o) => (o === "prompt" ? o : null));
    }
  }, [ai.heard, ai.said]);

  // The button moves with the real sound: the patient's voice while they talk, its own while it speaks.
  useEffect(() => {
    if (!on) return setHearing(false), setWorking(false);
    let raf = 0;
    let shown = 0;
    let talking = 0;
    let since = 0;
    let was = false;
    const draw = (now: number) => {
      const { mic, voice } = ai.levels();
      const level = Math.min(1, Math.max(mic, voice) * 2.6);
      shown += (level - shown) * (level > shown ? 0.5 : 0.14);
      orb.current?.style.setProperty("--lv", shown.toFixed(3));
      if (mic > 0.05) talking = now;
      const is = talking > 0 && now - talking < 500;
      if (is && !was) since = now;
      if (is !== was) setWorking(!is && now - since > 1100);
      was = is;
      setHearing(is);
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [on]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!talk || ai.state !== "listening" || ai.reading || expanded) return;
    const id = setTimeout(() => {
      setTalk(false);
      if (!noted.current) {
        noted.current = true;
        setNote(true);
        setTimeout(() => setNote(false), 7000);
      }
    }, asking ? 1800 : 4000);
    return () => clearTimeout(id);
  }, [talk, asking, ai.state, ai.said, ai.heard, ai.reading, expanded]);
  useEffect(() => {
    if (ai.state === "off") {
      setTalk(false);
      setNote(false);
      noted.current = false;
    }
  }, [ai.state]);

  // While a page is read aloud, its first card is outlined so the patient can follow.
  useEffect(() => {
    if (!ai.reading) return;
    const block = document.querySelector("main .card, main .nx-g");
    block?.classList.add("nx-reading");
    return () => block?.classList.remove("nx-reading");
  }, [ai.reading]);

  useEffect(() => {
    if (!working) return;
    if (ai.state === "speaking") return setWorking(false);
    const id = setTimeout(() => setWorking(false), 5000);
    return () => clearTimeout(id);
  }, [working, ai.state]);

  const close = () => {
    setOpen(null);
    setTalk(false);
    setExpanded(false);
    ai.stop();
  };
  const press = () => {
    tapSound();
    // The recorded question gives way: the live voice must not start on top of it.
    if (prompt?.recorded) stopSpeaking();
    if (on) return close();
    if (!ai.available) return setOpen((o) => (o ? null : "menu"));
    setHint(false);
    if (!asking) setOpen("menu");
    void ai.start();
  };
  const go = (href?: string) => {
    setOpen(null);
    if (href) navigate(href);
  };

  const menu: { label: string; href: string }[] = [
    { label: en ? "Start today's session" : "आज का सेशन शुरू करें", href: "/session" },
    { label: en ? "Talk to my physio" : "फ़िज़ियो से बात करें", href: "/care" },
    // A visit is only for people on the centre journey (project head, 26 Dec 2026).
    ...(journey?.way === "centre" ? [{ label: en ? "Book a visit" : "विज़िट बुक करें", href: CENTRE_VISIT }] : []),
    { label: en ? "My progress" : "मेरी प्रगति", href: "/progress" },
    { label: en ? "My family" : "मेरा परिवार", href: "/kin" },
  ];
  const problem = ai.state === "nomic" || ai.state === "offline" || ai.state === "error";
  const showing = open === "prompt" && prompt && !talk ? prompt : null;
  const bubble = !compact && !ai.card && (problem || (talk && !inPage) || open !== null);
  const mood: VoiceMood = problem ? "off" : !on ? "idle" : ai.state === "speaking" ? "speaking" : ai.state === "connecting" ? "thinking" : hearing ? "hearing" : ai.state === "waiting" || working ? "thinking" : "listening";
  const label =
    ai.state === "connecting" ? (en ? "starting" : "शुरू हो रहा है")
    : ai.reading ? (en ? "reading this page" : "पेज पढ़ रहा है")
    : mood === "speaking" ? (en ? "speaking" : "बोल रहा है")
    : mood === "hearing" ? (en ? "hearing you" : "आपको सुन रहा है")
    : mood === "thinking" ? (en ? "understanding" : "समझ रहा है")
    : on ? (en ? "listening" : "सुन रहा है")
    : "";
  // While they talk: one short line of the newest words. The rest is one tap away, on the handle.
  const brief = talk && !expanded && !showing && !problem;
  const words = ai.said || ai.heard;
  const newest = (max: number) => (words.length <= max ? words : `…${words.slice(words.indexOf(" ", words.length - max) + 1)}`);

  return (
    <div data-kynex-ai>
      <button ref={orb} type="button" className="nx-orb" aria-label={on ? (en ? "Kynex, listening. Tap to close." : "Kynex सुन रहा है। बंद करने के लिए टैप करें।") : "Kynex"} aria-expanded={bubble} onClick={press}>
        <VoiceMark mood={mood} className="size-full" />
        {problem && (
          <span className="absolute -right-0.5 -top-0.5 grid size-5 place-items-center rounded-full bg-[#d64545] text-white">
            <NIco name="close" size={11} />
          </span>
        )}
      </button>

      {compact && (line || ai.said || ai.heard) && (
        <p className="nx-cline" role="status">
          {line ?? ai.said ?? ai.heard}
        </p>
      )}
      {!compact && on && !bubble && (
        <p className={`nx-note is-${mood}`} role="status">
          {note && !asking && mood === "listening" ? (en ? "Listening. Tap to close." : "सुन रहा है। बंद करने के लिए टैप करें।") : label.charAt(0).toUpperCase() + label.slice(1)}
        </p>
      )}
      {!compact && hint && !on && !bubble && <p className="nx-note">{en ? "Tap to talk to me" : "मुझसे बात करने के लिए टैप करें"}</p>}

      {bubble && (
        <div
          className={`nx-vb is-${mood} ${brief ? "brief" : ""}`}
          role="dialog"
          aria-label="Kynex"
          onClick={(e) => {
            // A tap on it while it talks: "let me answer now".
            if (ai.state === "speaking" && !(e.target as HTMLElement).closest("button")) ai.hush();
          }}
        >
          <div className="nx-vbl">
            <span>
              <b>Kynex</b>
              {label && ` · ${label}`}
            </span>
            <button type="button" aria-label={en ? "Close" : "बंद करें"} onClick={close}>
              <NIco name="close" size={17} />
            </button>
          </div>
          {problem ? (
            <>
              <p className="nx-vbq">
                {ai.state === "nomic"
                  ? en ? "I cannot hear you. The microphone is turned off for Kynex." : "मैं आपको सुन नहीं पा रहा। Kynex के लिए माइक बंद है।"
                  : ai.state === "offline"
                    ? en ? "No internet. I will be back as soon as you are connected." : "इंटरनेट नहीं है। जुड़ते ही मैं लौट आऊँगा।"
                    : ai.error}
              </p>
              <div className="nx-vbc">
                <button type="button" onClick={() => void ai.start()}>{en ? "Try again" : "फिर कोशिश करें"}</button>
                {ai.state === "nomic" && <button type="button" onClick={() => (close(), navigate("/permissions"))}>{en ? "How to turn it on" : "कैसे चालू करें"}</button>}
                <button type="button" onClick={close}>{en ? "Use touch for now" : "अभी टच से करें"}</button>
              </div>
            </>
          ) : brief ? (
            <>
              <p className={`nx-vbq ${ai.said ? "" : "you"}`}>{newest(asking ? 64 : 110)}</p>
              <button type="button" className="nx-vbh" onClick={() => setExpanded(true)} aria-label={en ? "Show what was said" : "क्या कहा गया, देखें"}>
                <i />
              </button>
            </>
          ) : (
            <>
              <p className="nx-vbq">
                {showing ? showing.text : ai.said || ai.heard || (ai.state === "connecting" ? (en ? "One moment…" : "एक पल…") : en ? "What would you like to do?" : "आप क्या करना चाहेंगे?")}
              </p>
              {ai.said && ai.heard && <p className="nx-vbs">“{ai.heard}”</p>}
              <div className="nx-vbc">
                {ai.reading && <button type="button" onClick={ai.stopReading}>{en ? "Stop reading" : "पढ़ना बंद करें"}</button>}
                {!showing && ai.available && <button type="button" onClick={() => ai.setShowSay(true)}>{en ? "What can I say?" : "मैं क्या कह सकता हूँ?"}</button>}
                {showing && ai.available && <button type="button" onClick={() => (setOpen("menu"), void ai.start(`[screen] The patient wants to answer your greeting by voice. Say: "${showing.text}" and wait.`))}>{en ? "Answer by voice" : "बोलकर जवाब दें"}</button>}
                {(showing ? showing.choices : menu).map((c) => (
                  <button key={c.label} type="button" onClick={() => go(c.href)}>
                    {c.label}
                  </button>
                ))}
              </div>
              {!ai.available && !showing && <p className="nx-vbs">{en ? "Voice is on for test accounts only for now." : "आवाज़ अभी सिर्फ़ टेस्ट खातों पर है।"}</p>}
              {expanded && (
                <div className="nx-vlog">
                  {ai.log.length === 0 && <p>{en ? "What you and Kynex say is kept here." : "आप और Kynex जो कहते हैं, वह यहाँ रहेगा।"}</p>}
                  {ai.log.map((x, i) => (
                    <p key={i} className={x.who === "you" ? "u" : ""}>{x.text}</p>
                  ))}
                </div>
              )}
              {ai.available && (
                <button type="button" className="nx-vbh" onClick={() => setExpanded((v) => !v)} aria-label={en ? "Show what was said" : "क्या कहा गया, देखें"}>
                  <i />
                </button>
              )}
            </>
          )}
        </div>
      )}

      {ai.card && (
        <div className="nx-dim" role="dialog" aria-modal="true" aria-label={ai.card.question}>
          <div className="nx-sheet">
            <h3 className={ai.card.done ? "text-center" : ""}>{ai.card.question}</h3>
            {ai.card.detail && <p className="nx-sub mt-2">{ai.card.detail}</p>}
            {ai.card.done ? (
              <button type="button" className="nx-pb mt-4" onClick={ai.closeCard}>{en ? "Close" : "बंद करें"}</button>
            ) : (
              <>
                <div className="mt-3 flex gap-2">
                  <button type="button" className="nx-pb flex-1" onClick={() => ai.answerCard(true)}>{en ? "Yes" : "हाँ"}</button>
                  <button type="button" className="nx-sb grey flex-1" onClick={() => ai.answerCard(false)}>{en ? "No" : "नहीं"}</button>
                </div>
                <p className="mt-3 text-center text-note text-[#6f7b89]">{en ? "Press, or just say yes or no." : "दबाइए, या हाँ या नहीं कहिए।"}</p>
              </>
            )}
          </div>
        </div>
      )}

      {ai.showSay && (
        <div className="nx-dim" role="dialog" aria-modal="true" aria-label={en ? "What can I say?" : "मैं क्या कह सकता हूँ?"} onClick={(e) => e.target === e.currentTarget && ai.setShowSay(false)}>
          <div className="nx-sheet max-h-[86dvh] overflow-y-auto">
            <h3>{en ? "What can I say?" : "मैं क्या कह सकता हूँ?"}</h3>
            {SAY.map((g) => (
              <div key={g.en[0]}>
                <p className="nx-lbl !mb-2 !mt-4">{g[lang][0]}</p>
                <div className="flex flex-wrap gap-2">
                  {g[lang][1].filter((s) => journey?.way === "centre" || !VISIT_SAY.includes(s)).map((s) => (
                    <button key={s} type="button" className="rounded-full bg-white px-3 py-2 text-sm shadow-sm" onClick={() => ai.ask(s)}>
                      “{s}”
                    </button>
                  ))}
                </div>
              </div>
            ))}
            <button type="button" className="nx-pb mt-5" onClick={() => ai.setShowSay(false)}>{en ? "Close" : "बंद करें"}</button>
          </div>
        </div>
      )}
    </div>
  );
}
