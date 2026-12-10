import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { soundSettings } from "../../lib/sounds.ts";
import { NIco } from "./NIco.tsx";
import { VoiceMark } from "../VoiceMark.tsx";

type Lang = "en" | "hi";

/** One thing the bubble can say on its own (the Home greeting, the offer after a session). */
export interface KynexPrompt {
  /** Shown once per key on this phone per day. */
  key: string;
  text: string;
  choices: { label: string; href?: string }[];
}

let ctx: AudioContext | null = null;
/** The short sound when the bubble drops. A plain tone made in the page, not a voice (D-074 covers speech only). */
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

/**
 * Kynex AI (next look, version 3.2): one fixed button, bottom right, on every patient screen except the
 * camera screens. Tapping it gives a short sound and drops a dark bubble from the top of the screen.
 *
 * What works today: the bubble offers the common requests and each one is done by a tap. Hearing a
 * spoken request is not connected here yet (it waits for the voice navigation work), so the bubble never
 * says it is listening. "Talk to Kynex AI" opens the voice trial, where speaking does work.
 */
export function KynexAI({ lang, prompt }: { lang: Lang; prompt?: KynexPrompt | null }) {
  const [, navigate] = useLocation();
  const [open, setOpen] = useState<null | "menu" | "prompt">(null);
  const en = lang === "en";

  useEffect(() => {
    if (!prompt || seenToday(prompt.key)) return;
    const key = prompt.key;
    const show = setTimeout(() => {
      markSeen(key);
      setOpen("prompt");
    }, 700);
    const hide = setTimeout(() => setOpen((o) => (o === "prompt" ? null : o)), 15700);
    return () => {
      clearTimeout(show);
      clearTimeout(hide);
    };
  }, [prompt?.key]); // eslint-disable-line react-hooks/exhaustive-deps

  const go = (href?: string) => {
    setOpen(null);
    if (href) navigate(href);
  };
  const menu: { label: string; href: string }[] = [
    { label: en ? "Start today's session" : "आज का सेशन शुरू करें", href: "/session" },
    { label: en ? "Talk to my physio" : "फ़िज़ियो से बात करें", href: "/care" },
    { label: en ? "Book a visit" : "विज़िट बुक करें", href: "/visits" },
    { label: en ? "How is my progress?" : "मेरी प्रगति कैसी है?", href: "/progress" },
    { label: en ? "Show my family" : "मेरा परिवार दिखाएँ", href: "/kin" },
    { label: en ? "Talk to Kynex AI" : "Kynex AI से बात करें", href: "/talk" },
  ];
  const showing = open === "prompt" && prompt ? prompt : null;

  return (
    <>
      <button
        type="button"
        className="nx-orb"
        aria-label="Kynex AI"
        aria-expanded={open !== null}
        onClick={() => {
          tapSound();
          setOpen((o) => (o ? null : "menu"));
        }}
      >
        <VoiceMark className="size-full" />
      </button>
      {open && (
        <div className="nx-vb" role="dialog" aria-label="Kynex AI">
          <div className="nx-vbl">
            <span>
              <b>Kynex AI</b>
            </span>
            <button type="button" aria-label={en ? "Close" : "बंद करें"} onClick={() => setOpen(null)}>
              <NIco name="close" size={17} />
            </button>
          </div>
          <p className="nx-vbq">{showing ? showing.text : en ? "What would you like to do?" : "आप क्या करना चाहेंगे?"}</p>
          <div className="nx-vbc">
            {(showing ? showing.choices : menu).map((c) => (
              <button key={c.label} type="button" onClick={() => go(c.href)}>
                {c.label}
              </button>
            ))}
          </div>
          {!showing && <p className="nx-vbs">{en ? "Tap what you need. Asking by voice comes next." : "जो चाहिए उस पर टैप करें। बोलकर कहना जल्द आएगा।"}</p>}
        </div>
      )}
    </>
  );
}
