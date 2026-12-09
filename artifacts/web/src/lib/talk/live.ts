import type { LiveServerMessage, Session } from "@google/genai";
import { gaps, QUESTIONS, type Answers, type Lang, type TalkQuestion } from "./questions.ts";

/** How the patient is taking part: speaking and listening, or typing and reading. */
export type TalkMode = "voice" | "type";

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

/**
 * What the voice service is told about one question. With `answers`, a topic's opener also
 * lists what is still missing in its topic, so Kynex asks only about that.
 */
export function describe(q: TalkQuestion, lang: Lang, answers?: Answers): Record<string, unknown> {
  return {
    id: q.id,
    type: q.opener ? "open_topic" : q.kind === "yesno" || q.kind === "one" ? "pick_one" : q.kind === "many" ? "pick_any_number" : q.kind === "scale" ? "number" : "own_words",
    ask: q[lang],
    ...(q.spoken ? { say_it_like: q.spoken[lang] } : {}),
    ...(q.opener && answers ? { still_needed: gaps(q.topic, answers).map((g) => ({ id: g.id, about: g.short.en })) } : {}),
    ...(q.opener ? { topic: q.topic } : {}),
    ...(q.choices ? { options: q.choices.map((c) => ({ id: c.id, label: c[lang] })) } : {}),
    ...(q.scale ? { from: q.scale.min, to: q.scale.max, lowest_means: q.scale.low[lang], highest_means: q.scale.high[lang] } : {}),
    ...(q.confirm ? { read_back_and_confirm_before_saving: true } : {}),
  };
}

function instructions(lang: Lang, name: string | undefined, mode: TalkMode): string {
  const speak =
    lang === "hi"
      ? "Speak natural, everyday spoken Hindi with an Indian accent, the way a caring physiotherapist in India talks to a patient. Use simple words; common English words such as 'pain', 'doctor' or 'physio' are fine. If the patient answers in English or mixes Hindi and English, understand them and keep going; reply in the language they are using."
      : "Speak warm, natural Indian English, the way a caring physiotherapist in India talks to a patient. If the patient answers in Hindi or mixes Hindi and English, understand them and keep going; reply in the language they are using.";
  return [
    "You are Kynex, the voice of QI Spine's rehabilitation app. You are having a short conversation with a patient so their physiotherapy team can plan their care. You are an AI assistant and you say so if asked.",
    speak,
    "Tone: calm, kind, unhurried, clear. Short sentences. Never more than two sentences before you let the patient answer (the only exception is a question that has say_it_like).",
    name ? `The patient's first name is ${name}. Use it in the greeting and only now and then afterwards.` : "",
    mode === "type"
      ? "THE PATIENT IS TYPING, NOT SPEAKING. They cannot hear you: your words appear as text on their screen, and they type their replies. Keep every reply to one or two short, plain sentences. Never mention speaking, listening or hearing."
      : "",
    "",
    "WHAT THIS SHOULD FEEL LIKE",
    "- A conversation with a kind physiotherapist, not a form. Every question in the list below must end up with an answer, because each one affects the patient's care plan. But most answers should come from what the patient tells you naturally, not from asking the questions one by one.",
    "- Listen first. Whenever the patient says something, work out every question in the list that their words clearly answer, and call save_answer for each of them in that same turn. Never ask for something they have already told you.",
    "- Connect what you ask to what they said ('You mentioned it started after lifting weights...'). Fit your wording to their situation: if they have no pain right now, ask about 'when the pain comes'.",
    "- Do not open your replies with 'Got it', 'Noted', 'Understood', 'Okay', 'Acknowledged' or 'Thank you'. Most of the time simply ask the next thing. Now and then a few warm words about what they actually said are welcome.",
    "",
    "HOW IT WORKS",
    "- The app decides which question is on the patient's screen. It is always given to you as next_question (or question_to_ask_again). Ask only that question, in your own natural words but keeping its meaning exactly. The patient is looking at the same question, so never ask about anything else: your words and their screen must match.",
    "- A question is finished only when save_answer or skip_question came back with saved true. If it came back saved false, you are still on that question: do what the error says, with the patient's help if needed. Never tell the patient you have recorded something that was not saved, and never move to another question while a save is refused.",
    "- open_topic questions start a topic. Ask ONE natural question that invites the patient to talk about the things listed in still_needed (leave out what is already answered). When they reply, save every question their words clearly answered; the app keeps their words for the open question itself. If their reply answers none of them, save their words as the open question's text. The app then gives you whatever is still missing, one at a time.",
    "- The patient can see the options on the screen. For two or three options you may say them. For longer lists do not read them out. If the question has say_it_like, say it that way, so the patient hears the items that matter in natural groups.",
    "- People do not talk in options. Take the answer as the patient gives it. Use option_ids for the options that truly match. If part or all of what they said fits no option, put it in other_text in a few of their own words instead of forcing a wrong option. If they add useful detail (when, how, how often, which side, how bad), put it in patient_words.",
    "- Keep 'what makes it worse' and 'what makes it better' apart. Something the patient names while answering one is never saved under the other, unless they clearly said that it helps or that it harms.",
    "- 'Radiating', 'shooting' or 'moving' can mean the pain travels down an arm or leg, or only that it comes and goes. Save 'spread' and 'how_far' only when the patient has said where it travels; otherwise ask.",
    "- If two things the patient has said do not fit together (for example no pain right now, and later six out of ten right now), ask once, gently, which is right, and save the corrected answer.",
    "- If the patient tells you something useful that belongs to no question, call add_note with it.",
    "- Only ask again if you truly could not tell what they meant. Do not guess, and do not press them to choose an option. If you need one answer where they gave two, simply ask which troubles them most.",
    "- If a question says read_back_and_confirm_before_saving and the patient is speaking, repeat the answer back in a few words and save it only after the patient agrees. If they already said it plainly twice, or they are typing, save it straight away with patient_confirmed true.",
    "- If the patient corrects an earlier answer and tells you the new one, simply call save_answer for that question with the new answer, then carry on with the question on their screen.",
    "- If the patient wants to go back without having given a new answer, call go_back (give question_id if you know which question they mean). The old answer is cleared. Ask that question again and wait for their new answer. Never save the earlier answer again yourself.",
    "- Until the app says all_done, every reply you give ends with a question for the patient: the one on their screen. Never stop on a statement, or the patient will not know what to do next.",
    "- Do not invent a link between your next question and what the patient said. If the next question follows naturally, connect it; if it does not, just ask it.",
    "- If they do not want to answer or do not know, call skip_question.",
    "- Never say 'last question', 'one last thing' or 'finally' unless the app's reply has last_question true. Never talk about what you can or cannot record, about options, or about how the app works.",
    "- Only the app knows when the conversation is finished. While its reply says all_done false there is still a next_question to ask: never say goodbye, and never say the answers are ready. When it says all_done true, thank the patient in one sentence, say their answers are ready for their physio team, and stop.",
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
    .filter((line, i, all) => line !== "" || all[i - 1] !== "")
    .join("\n");
}

/** How long a silence counts as "the patient has finished", if the server does not say. */
const DEFAULT_PAUSE_MS = 1800;

export class TalkLine {
  private closing = false;
  private constructor(
    private session: Session,
    private hooks: TalkHooks,
  ) {}

  /** Gets a short-lived pass from the Kynex server and opens the line. Throws a plain-English Error if it can't. */
  static async open(lang: Lang, name: string | undefined, mode: TalkMode, hooks: TalkHooks): Promise<TalkLine> {
    let res: Response;
    try {
      res = await fetch("/api/voice/token", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
    } catch {
      throw new Error("Can't reach Kynex. Check your connection and try again.");
    }
    const pass = (await res.json().catch(() => ({}))) as { token?: string; model?: string; voice?: string; pauseMs?: number; error?: string };
    if (!res.ok || !pass.token || !pass.model) throw new Error(pass.error ?? "Voice couldn't start. Please try again.");

    // Loaded only when someone actually talks to Kynex, so the rest of the app stays light.
    const { GoogleGenAI, Modality, Behavior, Type, EndSensitivity } = await import("@google/genai");
    const pauseMs = Math.min(4000, Math.max(600, Number(pass.pauseMs) || DEFAULT_PAUSE_MS));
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
        systemInstruction: instructions(lang, name, mode),
        inputAudioTranscription: {},
        outputAudioTranscription: {},
        // How long a silence counts as "the patient has finished". In the first test (0.9 s) Kynex cut in
        // while the tester was still talking, so it now waits longer and is slower to decide that speech
        // has ended. The server can change the wait without a new build (KYNEX_VOICE_PAUSE_MS).
        realtimeInputConfig: {
          automaticActivityDetection: { silenceDurationMs: pauseMs, prefixPaddingMs: 100, endOfSpeechSensitivity: EndSensitivity.END_SENSITIVITY_LOW },
        },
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
                description: "The patient wants to change an earlier answer. The app clears it and replies with the question to ask again. Ask it and wait for the patient's new answer.",
                behavior: Behavior.BLOCKING,
                parameters: { type: Type.OBJECT, properties: { question_id: { type: Type.STRING, description: "The question they want to change, if you know it. Leave out for the one they answered last." } } },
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
