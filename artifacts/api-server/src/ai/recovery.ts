import { buildPatientContext } from "./context/patient-context.ts";
import { analyseBehaviour } from "./behaviour/adherence.ts";
import { planBehaviourInput } from "./behaviour-input.ts";
import { currentProvider, type LlmMessage } from "./llm/index.ts";
import { buildSystemPrompt } from "./prompt/system.ts";
import { recoveryTimeline } from "./memory/store.ts";
import type { Language, PatientContext } from "./types.ts";

/**
 * The patient's own recovery summary: a plain-language, numbers-only account of where things
 * stand, built from the context packet (never from impressions). Used by "how am I doing?"
 * and by the flare-up workflow's recap.
 */
export async function recoverySummary(patientId: string, clinicId: string, language: Language): Promise<{ text: string; context: PatientContext }> {
  const context = await buildPatientContext(patientId, clinicId);
  context.language = language;

  const system = buildSystemPrompt({
    task: "recovery-summary",
    language,
    safety: { route: "standard", flags: [] },
    context,
    behaviour: analyseBehaviour(await planBehaviourInput(patientId, clinicId)),
    extra: [
      "RECOVERY SUMMARY FORMAT: 3-5 short bullets — consistency, pain trend, function, one thing worth celebrating, one thing to ask the physiotherapist. Every number must come from the context packet; if a number is unknown, say so.",
    ],
  });

  const provider = currentProvider();
  if (!provider) return { text: "", context };

  const messages: LlmMessage[] = [
    { role: "system", content: system },
    { role: "user", content: language === "hi" ? "मेरी अब तक की प्रगति का सारांश दीजिए।" : "Give me a summary of my progress so far." },
  ];
  try {
    const result = await provider.complete({ messages, maxTokens: 500 });
    return { text: result.text.trim(), context };
  } catch {
    // Honest fallback: no invented summary when the model is unreachable.
    return { text: "", context };
  }
}

/** The chronological recovery timeline from memory (oldest first), for the patient to review. */
export async function recoveryEvents(patientId: string, limit = 30) {
  const rows = await recoveryTimeline(patientId, limit);
  return rows.map((r) => ({
    id: r.id,
    kind: r.kind,
    text: r.text,
    verification: r.verification,
    source: r.source,
    at: r.occurredAt.slice(0, 10),
  }));
}
