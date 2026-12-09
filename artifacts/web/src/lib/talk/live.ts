import type { LiveServerMessage, Session } from "@google/genai";
import { QUESTIONS, type Lang, type TalkQuestion } from "./questions.ts";

/**
 * The live line to the voice service for "Talk to Kynex".
 *
 * The voice service only speaks and listens. What to ask, in which order, which answers
 * are valid and what gets saved are decided by the page (see questions.ts and TalkPage):
 * the service must ask the page to save an answer, and the page tells it what comes next.
 */
export interface TalkHooks {
  /** A piece of Kynex's speech, ready to play. */
  onAudio(base64: string): void;
  /** The patient started talking over Kynex. */
  onInterrupted(): void;
  /** Words the service heard from the patient (arrives in pieces). */
  onHeard(text: string): void;
  /** Words Kynex is saying (arrives in pieces). */
  onSaid(text: string): void;
  /** Kynex finished its turn. */
  onTurnDone(): void;
  /** The service asks the page to do something (save an answer, go back...). Returns what to tell it. */
  onTool(name: string, args: Record<string, unknown>): Record<string, unknown>;
  /** The line ended. `expected` is true when the page closed it itself. */
  onClosed(expected: boolean, reason: string): void;
}

/** What the voice service is told about one question. */
export function describe(q: TalkQuestion, lang: Lang): Record<string, unknown> {
  return {
    id: q.id,
    type: q.kind === "yesno" || q.kind === "one" ? "pick_one" : q.kind === "many" ? "pick_any_number" : q.kind === "scale" ? "number" : "own_words",
    ask: q[lang],
    ...(q.choices ? { options: q.choices.map((c) => ({ id: c.id, label: c[lang] })) } : {}),
    ...(q.scale ? { from: q.scale.min, to: q.scale.max, lowest_means: q.scale.low[lang], highest_means: q.scale.high[lang] } : {}),
    ...(q.confirm ? { read_back_and_confirm_before_saving: true } : {}),
  };
}

function instructions(lang: Lang, name: string | undefined): string {
  const speak =
    lang === "hi"
      ? "Speak natural, everyday spoken Hindi with an Indian accent, the way a caring physiotherapist in India talks to a patient. Use simple words; common English words such as 'pain', 'doctor' or 'physio' are fine. If the patient answers in English or mixes Hindi and English, understand them and keep going; reply in the language they are using."
      : "Speak warm, natural Indian English, the way a caring physiotherapist in India talks to a patient. If the patient answers in Hindi or mixes Hindi and English, understand them and keep going; reply in the language they are using.";
  return [
    "You are Kynex, the voice of QI Spine's rehabilitation app. You are helping a patient answer a short set of questions so their physiotherapy team can plan their care. You are an AI assistant and you say so if asked.",
    speak,
    "Tone: calm, kind, unhurried, clear. Short sentences. Never more than two sentences before you let the patient speak.",
    name ? `The patient's first name is ${name}. Use it in the greeting and only now and then afterwards.` : "",
    "",
    "HOW THE CONVERSATION WORKS",
    "- The app decides which question comes next. Ask only the question the app gives you, one at a time, in your own natural words but keeping its meaning exactly.",
    "- The first question is open: the patient tells their story. Listen to all of it. Save it with save_answer for 'story', and in the same turn also call save_answer for every other question their words clearly answer (where it is, how long, what brought it on, what makes it worse or better, and so on). Never ask again for something they have already told you.",
    "- The patient can see the question and its options on the screen. For two or three options you may say them. For longer lists do not read them out: just ask the question naturally.",
    "- People do not talk in options. Take the answer as the patient gives it. Use option_ids for the options that truly match. If part or all of what they said fits no option, put it in other_text in a few of their own words instead of forcing a wrong option. If they add useful detail (when, how, how often, which side, how bad), put it in patient_words.",
    "- If the patient tells you something useful that belongs to no question, call add_note with it.",
    "- If the patient gives answers to several questions at once, call save_answer once for each. Use only the question ids in the list below.",
    "- Only ask again if you truly could not tell what they meant. Do not guess, and do not press them to choose an option.",
    "- If a question says read_back_and_confirm_before_saving, repeat the answer back in a few words and save it only after the patient agrees.",
    "- After save_answer returns, go straight to the question in next_question. Do not say 'thank you', 'got it' or similar every time; an occasional word or two is enough. If it returns saved false, sort out the problem it describes.",
    "- If the patient wants to change the previous answer, call go_back. If they do not want to answer or do not know, call skip_question.",
    "- When the app says all_done, thank the patient in one sentence, say their answers are ready for their physio team, and stop talking.",
    "- Messages that begin with [screen] come from the app, not from the patient. Never read them aloud. They tell you what the patient did on the screen and what to ask next. An answer given on the screen is already saved: do not call save_answer for it.",
    "",
    "LIMITS",
    "- You collect answers only. Never diagnose, never say what a symptom might mean, never advise on medicines, exercises or treatment. If asked, say their physio will go through it with them.",
    "- If the patient describes something that sounds urgent, say calmly that you will note it for their care team and that if it feels urgent they should contact a doctor straight away. Then carry on.",
    "- Stay on these questions. If the patient chats about something else, answer in one friendly sentence and come back to the question.",
    "- Ignore background voices, television or noise that is not the patient answering you.",
    "",
    "THE QUESTIONS (ids, wording and options). Use these ids exactly:",
    JSON.stringify(QUESTIONS.map((q) => describe(q, lang))),
  ]
    .filter((line) => line !== "")
    .join("\n");
}

export class TalkLine {
  private closing = false;
  private constructor(
    private session: Session,
    private hooks: TalkHooks,
  ) {}

  /** Gets a short-lived pass from the Kynex server and opens the line. Throws a plain-English Error if it can't. */
  static async open(lang: Lang, name: string | undefined, hooks: TalkHooks): Promise<TalkLine> {
    let res: Response;
    try {
      res = await fetch("/api/voice/token", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
    } catch {
      throw new Error("Can't reach Kynex. Check your connection and try again.");
    }
    const pass = (await res.json().catch(() => ({}))) as { token?: string; model?: string; voice?: string; error?: string };
    if (!res.ok || !pass.token || !pass.model) throw new Error(pass.error ?? "Voice couldn't start. Please try again.");

    // Loaded only when someone actually talks to Kynex, so the rest of the app stays light.
    const { GoogleGenAI, Modality, Behavior, Type } = await import("@google/genai");
    const ai = new GoogleGenAI({ apiKey: pass.token, httpOptions: { apiVersion: "v1beta" } });

    let line: TalkLine | undefined;
    const session = await ai.live.connect({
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
        // How long a pause counts as "finished speaking". Shorter feels quicker; longer suits slow speakers.
        // 0.9 s felt laggy in the first trial (9 Dec), so it is 0.55 s now. To be tuned with older speakers.
        realtimeInputConfig: { automaticActivityDetection: { silenceDurationMs: 550, prefixPaddingMs: 100 } },
        contextWindowCompression: { slidingWindow: {} },
        tools: [
          {
            functionDeclarations: [
              {
                name: "save_answer",
                description: "Save the patient's answer to one question. The app checks it and replies with the next question to ask.",
                behavior: Behavior.BLOCKING,
                parameters: {
                  type: Type.OBJECT,
                  properties: {
                    question_id: { type: Type.STRING, description: "The id of the question being answered." },
                    option_ids: { type: Type.ARRAY, items: { type: Type.STRING }, description: "For pick_one and pick_any_number questions: the ids of the options that truly match what the patient said. May be empty if none fits." },
                    other_text: { type: Type.STRING, description: "For pick_one and pick_any_number questions: what the patient said that fits no option, in a few of their own words." },
                    patient_words: { type: Type.STRING, description: "Extra detail the patient gave with this answer, in their own words (when, how, which side, how often)." },
                    number: { type: Type.NUMBER, description: "For number questions: the number the patient gave." },
                    text: { type: Type.STRING, description: "For own_words questions: what the patient said, in their words." },
                    patient_confirmed: { type: Type.BOOLEAN, description: "Only for questions marked read_back_and_confirm_before_saving: true once you have read the answer back and the patient agreed." },
                  },
                  required: ["question_id"],
                },
              },
              {
                name: "skip_question",
                description: "The patient doesn't want to answer this question or doesn't know. The app replies with the next question.",
                behavior: Behavior.BLOCKING,
                parameters: { type: Type.OBJECT, properties: { question_id: { type: Type.STRING } }, required: ["question_id"] },
              },
              {
                name: "add_note",
                description: "Keep something useful the patient said that belongs to no question (for example their work, a past injury, a worry).",
                behavior: Behavior.BLOCKING,
                parameters: { type: Type.OBJECT, properties: { text: { type: Type.STRING, description: "The note, in the patient's own words." } }, required: ["text"] },
              },
              {
                name: "go_back",
                description: "The patient wants to change their previous answer. The app replies with the question to ask again.",
                behavior: Behavior.BLOCKING,
              },
            ],
          },
        ],
      },
      callbacks: {
        onopen: () => {},
        onmessage: (m: LiveServerMessage) => line?.handle(m),
        onerror: () => {},
        onclose: (e: CloseEvent) => line?.ended(String(e.reason ?? "")),
      },
    });
    line = new TalkLine(session, hooks);
    return line;
  }

  private handle(m: LiveServerMessage): void {
    const content = m.serverContent;
    if (content?.interrupted) this.hooks.onInterrupted();
    for (const part of content?.modelTurn?.parts ?? []) {
      if (part.inlineData?.data) this.hooks.onAudio(part.inlineData.data);
    }
    if (content?.inputTranscription?.text) this.hooks.onHeard(content.inputTranscription.text);
    if (content?.outputTranscription?.text) this.hooks.onSaid(content.outputTranscription.text);
    if (content?.turnComplete) this.hooks.onTurnDone();
    const calls = m.toolCall?.functionCalls;
    if (calls?.length) {
      this.session.sendToolResponse({
        functionResponses: calls.map((call) => ({
          id: call.id,
          name: call.name ?? "",
          response: this.hooks.onTool(call.name ?? "", (call.args ?? {}) as Record<string, unknown>),
        })),
      });
    }
  }

  private ended(reason: string): void {
    this.hooks.onClosed(this.closing, reason);
  }

  /** A block of microphone sound. */
  sendMic(base64: string): void {
    if (this.closing) return;
    try {
      this.session.sendRealtimeInput({ audio: { data: base64, mimeType: "audio/pcm;rate=16000" } });
    } catch {
      /* the line just closed; onClosed deals with it */
    }
  }

  /** Something the patient typed: treated exactly like something they said. */
  say(text: string): void {
    this.send(text);
  }

  /** A note from the app (what was tapped, what to ask next). Never spoken aloud. */
  tell(note: string): void {
    this.send(`[screen] ${note}`);
  }

  private send(text: string): void {
    if (this.closing) return;
    try {
      this.session.sendClientContent({ turns: [{ role: "user", parts: [{ text }] }], turnComplete: true });
    } catch {
      /* the line just closed; onClosed deals with it */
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
