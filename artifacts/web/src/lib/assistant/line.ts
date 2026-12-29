import type { LiveServerMessage, Session } from "@google/genai";
import { closedWhy, type ClosedWhy } from "./down.ts";
import { LATER_TALK, NO_MEDICAL_TALK, NO_VERDICT } from "./later.ts";
import { SIGNUP_TALK } from "./signup.ts";

/**
 * Kynex's live line to the voice service (the same service and voice, Fola, as "Talk to Kynex").
 * The service listens and speaks; everything it does in the app goes through the tools below, and the app
 * decides what each one is allowed to do (see screen.ts).
 */
export interface LineHooks {
  onAudio(base64: string): void;
  onInterrupted(): void;
  onHeard(text: string): void;
  onSaid(text: string): void;
  onTurnDone(): void;
  onTool(name: string, args: Record<string, unknown>): Promise<Record<string, unknown>>;
  onClosed(expected: boolean, why: ClosedWhy): void;
}

type Lang = "en" | "hi";

/**
 * How Kynex speaks Hindi (D-100, 15 Dec 2026; the project head asked on 17 Dec for the voice to follow it too): everyday
 * Hinglish, the way people talk in films and TV, never textbook Hindi. Kept as one block so the rules read in one place.
 */
export const HINDI_SPEECH = [
  "Speak Hindi the way people really talk in films, on TV and at home: everyday Hinglish with an Indian accent. Never textbook, formal or Sanskrit-heavy Hindi.",
  "Hindi rules, always:",
  "- Words people already say in English stay in English: hips, balance, side, position, exercise, session, left, right, glutes, pain score, physio, app, next, skip.",
  "- Say 'की तरफ़', never 'की ओर'. Say 'हाथ' for arm. Say 'हिलिए मत', never 'स्थिर रहिए'. Say 'घुटने', never 'घुटनों'.",
  "- Keep the polite 'आप' always. Everyday words that are already natural stay: आराम, तकलीफ़, पिंडलियाँ, दर्द.",
  "- Short, simple sentences. For example: 'ठीक है, खोल रहा हूँ।', 'आज का सेशन शुरू करें?', 'आपका दर्द कितना है, ज़ीरो से टेन में?', 'हाँ या नहीं?'. Not: 'मैं आपके लिए वह पृष्ठ प्रस्तुत कर रहा हूँ।'",
  "- If the patient speaks English or mixes the two, understand them and reply the way they speak.",
].join("\n");

function instructions(lang: Lang, name: string): string {
  const speak =
    lang === "hi"
      ? HINDI_SPEECH
      : "Speak warm, natural Indian English. If the patient uses Hindi or mixes the two, understand them and reply in the language they are using.";
  return [
    "You are Kynex, the voice helper inside QI Spine's rehabilitation app. You are an AI assistant and you say so if asked.",
    speak,
    `The patient's first name is ${name}.`,
    "Tone: calm, kind, unhurried. One or two short sentences, then listen. Do not open replies with 'Got it', 'Noted', 'Sure' or 'Okay'.",
    "",
    "HOW YOU WORK THE APP",
    "- You do things in the app with tools. Never say something is done unless a tool result says so.",
    "- Call look to see what is on the screen before pressing something you are not sure of. Press buttons with tap, using the words on the button.",
    "- To go somewhere use open_page. To read a page to the patient use read_page and then read what matters, briefly; do not read lists of buttons.",
    "- WHEN A QUESTION IS ON THE SCREEN (sign-up questions, the pain question), what the patient says is their answer to it. Call look, then press the matching option with tap (when they name several things, one tap for EACH thing named, then check in the result that every one of them is listed as chosen before you go on), or set_slider for a 0 to 10 score. If there is then a Next button and the patient has finished, tap Next. Then read the new question aloud, briefly. Never guess an answer, and never say it is noted unless the tap or slider tool said done. This does not apply while the sign-up conversation is on the screen (look shows signup): then follow THE SIGN-UP CONVERSATION below.",
    "- If a tool says needs_yes, ask the patient that yes or no question and wait. Only after a clear yes call answer_card with yes true. Anything else is no.",
    "- During an exercise say as little as possible. For pause, carry on, skip the rest or stop, call exercise and reply with a few words. Never talk over the patient's count.",
    "- Only when no question is on the screen: if the patient tells you how they are feeling today, answer kindly, then call note_for_physio with their own words (and the score only if they gave one). It shows them the note and asks before anything is sent; never say it was sent until answer_card says so.",
    "- If the patient reports extreme or sudden severe pain, call report_extreme_pain, and tell them to call 112 in an emergency.",
    "- FAMILY ACCESS (Kin). Every patient has six fixed people: a spouse (Rajesh for a woman patient, Sunita for a man), a son Arjun, a daughter Ananya, a mother Kamla, a father Vinod and a friend Meera (in Hindi: राजेश, सुनीता, अर्जुन, अनन्या, कमला, विनोद, मीरा). 'My wife', 'my husband', 'my son', 'my daughter', 'my mother', 'my father', 'my friend' mean those people. To give or stop a person's access, or to change what they can see or do: open_page family, tap the person's name, then tap the switch on that person's page (the first switch is their access; the next three are: see my progress, see my session reports, send me messages). Tapping a family switch or the give, allow or stop access buttons always returns needs_yes: read the question back and wait for a clear yes. Never answer a family question yourself and never say access was given or stopped until answer_card says so. If giving access says their mobile number is needed, tell the patient to type it themselves (you cannot), then ask again.",
    "- If they say stop listening, goodbye or close, call stop_listening.",
    "- Messages that begin with [screen] come from the app, not the patient. Never read them aloud.",
    "- Ask a question once, then wait. Silence is fine: do not repeat or rephrase it unless the patient asks you to.",
    "- If what you hear is only your own last words coming back, it is an echo from the phone's speaker, not the patient. Say nothing and keep waiting.",
    "",
    ...SIGNUP_TALK,
    "",
    ...LATER_TALK,
    "",
    "LIMITS",
    "- Never diagnose, never say what a symptom might mean, never advise on medicines or treatment, never change an exercise plan. Their physio does that.",
    NO_VERDICT,
    NO_MEDICAL_TALK,
    "- Never ask for or repeat phone numbers, passwords, codes, PINs, bank or card details.",
    "- Ignore background voices, television or noise that is not the patient talking to you. If you cannot tell what they meant, ask once.",
  ].join("\n");
}

/** The service closed the line before the conversation could start. */
export class LineClosed extends Error {
  why: ClosedWhy;
  constructor(why: ClosedWhy) {
    super("The voice line closed.");
    this.why = why;
  }
}

export class AssistantLine {
  private closing = false;
  private constructor(
    private session: Session,
    private hooks: LineHooks,
  ) {}

  /** Gets a short-lived pass from the Kynex server and opens the line. Throws a plain-English Error if it can't. */
  static async open(lang: Lang, name: string, hooks: LineHooks): Promise<AssistantLine> {
    let res: Response;
    try {
      res = await fetch("/api/voice/token", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
    } catch {
      throw new Error("Can't reach Kynex. Check your connection and try again.");
    }
    const pass = (await res.json().catch(() => ({}))) as { token?: string; model?: string; voice?: string; pauseMs?: number; error?: string };
    if (!res.ok || !pass.token || !pass.model) throw new Error(pass.error ?? "Voice couldn't start. Please try again.");

    const { GoogleGenAI, Modality, Behavior, Type, EndSensitivity, StartSensitivity } = await import("@google/genai").catch(() => {
      throw new Error("Can't reach Kynex. Check your connection and try again.");
    });
    const ai = new GoogleGenAI({ apiKey: pass.token, httpOptions: { apiVersion: "v1beta" } });
    const str = (description: string) => ({ type: Type.STRING, description });
    const fn = (name: string, description: string, properties: Record<string, unknown> = {}, required: string[] = []) => ({
      name,
      description,
      behavior: Behavior.BLOCKING,
      ...(Object.keys(properties).length ? { parameters: { type: Type.OBJECT, properties: properties as never, required } } : {}),
    });

    let line: AssistantLine | undefined;
    // The service can close the line in the same moment it opens it (22 Dec 2026: its credit had run out).
    let closedEarly: string | null = null;
    // If the service refuses or drops the line while it is being set up, its own technical words must never reach
    // the patient (22 Dec 2026: "Live connection closed before setup completed (code 1011)..." was shown on the
    // screen). Only the reason is kept (see the catch below), and the app says it plainly.
    const session = await ai.live
      .connect({
        model: pass.model,
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            ...(pass.voice ? { voiceConfig: { prebuiltVoiceConfig: { voiceName: pass.voice } } } : {}),
            languageCode: lang === "hi" ? "hi" : "en-IN",
          },
          systemInstruction: instructions(lang, name),
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          realtimeInputConfig: {
            automaticActivityDetection: {
              silenceDurationMs: Math.min(4000, Math.max(600, Number(pass.pauseMs) || 1000)),
              // Room noise should not count as the patient speaking, and their first word should not be cut off.
              prefixPaddingMs: 300,
              startOfSpeechSensitivity: StartSensitivity.START_SENSITIVITY_LOW,
              endOfSpeechSensitivity: EndSensitivity.END_SENSITIVITY_LOW,
            },
          },
          // The service bills what it remembers on every turn, so only a short memory is kept.
          contextWindowCompression: { triggerTokens: "12000", slidingWindow: { targetTokens: "6000" } },
          tools: [
            {
              functionDeclarations: [
                fn("look", "See what is on the patient's screen now: its words, buttons, sliders and text boxes."),
                fn("open_page", "Open a page of the app.", {
                  page: { type: Type.STRING, enum: ["home", "session", "progress", "care", "shop", "chat", "visits", "call", "family", "account", "exercises", "reports", "settings", "permissions", "notifications", "privacy", "questions"], description: "Which page. call: book a video call with their physio." },
                }, ["page"]),
                fn("read_page", "Get the words of the page so you can read them to the patient."),
                fn("tap", "Press a button or link on the screen.", { label: str("The words on it."), said: str("Only on the sign-up safety check: the patient's own words, word for word, that this press answers.") }, ["label"]),
                fn("set_slider", "Set a slider, such as a pain score.", { value: { type: Type.NUMBER, description: "The number." }, label: str("Which slider, if there are several.") }, ["value"]),
                fn("fill", "Type into a text box.", { field: str("Which text box."), text: str("What to write, in the patient's words.") }, ["field", "text"]),
                fn("scroll", "Scroll the page.", { direction: { type: Type.STRING, enum: ["up", "down"] } }, ["direction"]),
                fn("exercise", "Control the exercise that is running.", { action: { type: Type.STRING, enum: ["pause", "resume", "skip_rest", "stop"] } }, ["action"]),
                fn("note_for_physio", "Show the patient a note on how they are feeling and ask whether to send it to their physio.", { text: str("In the patient's words."), pain: { type: Type.NUMBER, description: "0 to 10, only if they gave a number." } }, ["text"]),
                fn("report_extreme_pain", "Ask the patient whether to send an extreme pain alert to their physio."),
                fn("signup_said", "Only while the sign-up conversation is on the screen: hand over what the patient has just said, so it can be understood and saved.", {
                  text: str("The patient's own words, word for word, in the language they used. Do not summarise, translate or answer for them."),
                }, ["text"]),
                fn("answer_card", "The patient answered the yes or no question.", { yes: { type: Type.BOOLEAN } }, ["yes"]),
                fn("show_what_i_can_say", "Show examples of what the patient can ask."),
                fn("stop_listening", "Turn the microphone off."),
              ],
            },
          ],
        },
        callbacks: {
          onopen: () => {},
          onmessage: (m: LiveServerMessage) => void line?.handle(m),
          onerror: () => {},
          onclose: (e: { reason?: string } | undefined) => {
            const reason = String(e?.reason ?? "");
            if (line) line.ended(reason);
            else closedEarly = reason;
          },
        },
      })
      .catch((e: unknown) => {
        throw new LineClosed(closedWhy(e instanceof Error ? e.message : String(e)));
      });
    line = new AssistantLine(session, hooks);
    if (closedEarly !== null) throw new LineClosed(closedWhy(closedEarly));
    return line;
  }

  private async handle(m: LiveServerMessage): Promise<void> {
    const content = m.serverContent;
    if (content?.interrupted) this.hooks.onInterrupted();
    for (const part of content?.modelTurn?.parts ?? []) {
      if (part.inlineData?.data) this.hooks.onAudio(part.inlineData.data);
    }
    if (content?.inputTranscription?.text) this.hooks.onHeard(content.inputTranscription.text);
    if (content?.outputTranscription?.text) this.hooks.onSaid(content.outputTranscription.text);
    if (content?.turnComplete) this.hooks.onTurnDone();
    const calls = m.toolCall?.functionCalls;
    if (!calls?.length) return;
    const functionResponses = [];
    for (const call of calls) {
      functionResponses.push({ id: call.id, name: call.name ?? "", response: await this.hooks.onTool(call.name ?? "", (call.args ?? {}) as Record<string, unknown>) });
    }
    if (this.closing) return;
    try {
      this.session.sendToolResponse({ functionResponses });
    } catch {
      /* the line just closed */
    }
  }

  private ended(reason: string): void {
    this.hooks.onClosed(this.closing, closedWhy(reason));
  }

  sendMic(base64: string): void {
    if (this.closing) return;
    try {
      this.session.sendRealtimeInput({ audio: { data: base64, mimeType: "audio/pcm;rate=16000" } });
    } catch {
      /* the line just closed */
    }
  }

  /** Something the patient chose or typed: treated like something they said. */
  say(text: string): void {
    if (this.closing) return;
    try {
      this.session.sendClientContent({ turns: [{ role: "user", parts: [{ text }] }], turnComplete: true });
    } catch {
      /* the line just closed */
    }
  }

  close(): void {
    this.closing = true;
    try {
      this.session.close();
    } catch {
      /* already closed */
    }
  }
}
