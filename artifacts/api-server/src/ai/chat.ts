import { getDb, schema } from "@kynex/db";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import type { SignedInUser } from "../auth/sessions.ts";
import { config } from "../config.ts";
import { patientFor } from "../care/access.ts";
import { buildPatientContext } from "./context/patient-context.ts";
import { reason } from "./cognition/reason.ts";
import { findClaimVsRecordConflicts, findCrossTurnConflicts, findMessageConflicts } from "./cognition/contradict.ts";
import { recognizeEmotions, detectLanguage } from "./emotion/recognize.ts";
import { communicationPolicy } from "./emotion/policy.ts";
import { analyseBehaviour } from "./behaviour/adherence.ts";
import { searchKnowledge } from "./knowledge/retrieve.ts";
import { currentProvider, LlmError, type LlmMessage } from "./llm/index.ts";
import { buildSystemPrompt } from "./prompt/system.ts";
import { triage, skipsModel } from "./safety/triage.ts";
import { FIXED_REPLIES } from "./safety/guidance.ts";
import { raiseEscalation } from "./safety/escalation.ts";
import { auditReply } from "./safety/audit.ts";
import { extractMemories, languageFromMemory } from "./memory/extract.ts";
import { memoryConsented, remember, retrieveMemories } from "./memory/store.ts";
import type { GroundingSource, Language, SafetyDecision } from "./types.ts";
import { planBehaviourInput } from "./behaviour-input.ts";

const { aiConversations, aiMessages, aiMemories } = schema;

/**
 * The chat pipeline. One patient message flows through, in this order:
 *
 *   1. deterministic safety triage (route decided before any model call)
 *   2. conversation persistence (the user's words are stored first — nothing is lost on failure)
 *   3. cognition (what kind of answer this needs) + context + emotion + behaviour + knowledge
 *   4. model call (skipped entirely for emergency and refusal routes)
 *   5. post-generation audit — a violating reply is replaced by a fixed safe one
 *   6. memory extraction (gated on the health_details consent) and honest escalation bookkeeping
 *
 * Every step is injectable or deterministic so the evaluation suite can assert exact behaviour.
 */

export interface ChatInput {
  user: SignedInUser;
  conversationId: string;
  text: string;
}

export interface ChatOutput {
  messageId: string;
  conversationId: string;
  reply: string;
  provider: string;
  model: string;
  safety: SafetyDecision & { escalationDelivered?: boolean };
  sources: GroundingSource[];
  /** Set when the model was not consulted (emergency/refusal) or the provider failed. */
  degraded?: "fixed-safety-reply" | "provider-unavailable";
}

/** Conversations the patient owns (or the clinician's patient, for read-only review). */
export async function listConversations(user: SignedInUser, patientId: string) {
  const { db } = await getDb();
  const rows = await db
    .select()
    .from(aiConversations)
    .where(and(eq(aiConversations.patientId, patientId), eq(aiConversations.clinicId, user.clinicId)))
    .orderBy(desc(aiConversations.updatedAt))
    .limit(50);
  return rows.map((c) => ({ id: c.id, kind: c.kind, title: c.title, createdAt: c.createdAt.toISOString(), updatedAt: c.updatedAt.toISOString() }));
}

export async function getMessages(user: SignedInUser, conversationId: string) {
  const { db } = await getDb();
  const [conv] = await db
    .select()
    .from(aiConversations)
    .where(and(eq(aiConversations.id, conversationId), eq(aiConversations.clinicId, user.clinicId)));
  if (!conv) return null;
  if (user.role === "patient" && conv.patientId !== user.id) return null;
  // Staff reads go through the same access check as every other patient record: a clinician
  // only sees their own care-team patients, an admin only their clinic's. Anyone else gets
  // "not found", so the API never confirms another clinician's conversation exists (S1).
  if (user.role !== "patient" && !(await patientFor(user, conv.patientId))) return null;
  const rows = await db
    .select()
    .from(aiMessages)
    .where(eq(aiMessages.conversationId, conversationId))
    .orderBy(asc(aiMessages.createdAt));
  return rows.map((m) => ({
    id: m.id,
    role: m.role,
    content: m.content,
    sources: m.sources,
    provider: m.provider,
    createdAt: m.createdAt.toISOString(),
  }));
}

export async function deleteConversation(user: SignedInUser, conversationId: string): Promise<boolean> {
  const { db } = await getDb();
  const [conv] = await db
    .select({ id: aiConversations.id, patientId: aiConversations.patientId })
    .from(aiConversations)
    .where(and(eq(aiConversations.id, conversationId), eq(aiConversations.clinicId, user.clinicId)));
  if (!conv) return false;
  // A patient may only delete their own thread; staff may not delete patient records.
  if (conv.patientId !== user.id) return false;
  // Memories extracted from this thread go with it: their source ids point at messages that
  // are about to stop existing, and keeping the facts would leave the patient unable to see
  // or delete them. (Messages cascade with the conversation below; escalations keep their
  // safety record with `conversation_id` set null.)
  const messageIds = (await db.select({ id: aiMessages.id }).from(aiMessages).where(eq(aiMessages.conversationId, conversationId))).map((m) => m.id);
  if (messageIds.length) await db.delete(aiMemories).where(inArray(aiMemories.sourceId, messageIds));
  await db.delete(aiConversations).where(eq(aiConversations.id, conversationId));
  return true;
}

/** Create a conversation row (chat or flare-up workflow). */
export async function createConversation(user: SignedInUser, patientId: string, kind: "chat" | "flareup", title = "") {
  const { db } = await getDb();
  const [row] = await db
    .insert(aiConversations)
    .values({ clinicId: user.clinicId, patientId, kind, title: title.slice(0, 80) })
    .returning({ id: aiConversations.id });
  return row!.id;
}

/** Run one patient message through the whole pipeline. Patients chat; staff only read. */
export async function runChat(input: ChatInput): Promise<ChatOutput | { error: string; status: number }> {
  const { user, text } = input;
  const clean = text.trim().slice(0, 4000);
  if (!clean) return { error: "Write a message first.", status: 400 };
  if (user.role !== "patient") return { error: "Only the patient can send messages in this conversation.", status: 403 };

  const { db } = await getDb();
  const [conv] = await db
    .select()
    .from(aiConversations)
    .where(and(eq(aiConversations.id, input.conversationId), eq(aiConversations.clinicId, user.clinicId)));
  if (!conv) return { error: "No such conversation.", status: 404 };
  if (conv.patientId !== user.id) return { error: "No such conversation.", status: 404 };

  // 1. Safety triage decides the route before anything else. The previous turns ride
  //    along so a worsening report on an already-escalated thread is not read as routine.
  const recentRows = await db
    .select({ safety: aiMessages.safety, content: aiMessages.content })
    .from(aiMessages)
    .where(and(eq(aiMessages.conversationId, conv.id), eq(aiMessages.role, "user")))
    .orderBy(desc(aiMessages.createdAt))
    .limit(4);
  // Newest first: the message right before this one feeds cross-turn contradiction detection.
  const prevText = recentRows[0]?.content ?? null;
  const recent = recentRows
    .reverse()
    .map((r) => (r.safety as { route?: SafetyDecision["route"] } | null)?.route)
    .filter((r): r is SafetyDecision["route"] => r === "urgent" || r === "emergency");
  const decision = triage(clean, { recent });

  // 2. The patient's words are persisted first.
  const [userRow] = await db
    .insert(aiMessages)
    .values({ conversationId: conv.id, patientId: conv.patientId, role: "user", content: clean, safety: { route: decision.route, flags: decision.flags }, provider: "patient", model: "" })
    .returning({ id: aiMessages.id });

  // 3. Emergency and refusal routes never reach the model.
  if (skipsModel(decision)) {
    const lang = await languageFor(conv.patientId, clean);
    const escalation = decision.route === "emergency" ? await escalateEmergency(conv, clean, decision) : null;
    const reply =
      decision.route === "emergency"
        ? escalation?.delivered
          ? FIXED_REPLIES.emergency(lang, config.ai.emergencyRegion)
          : `${FIXED_REPLIES.emergency(lang, config.ai.emergencyRegion)}\n\n${FIXED_REPLIES.escalationFailed(lang, config.ai.emergencyRegion)}`
        : decision.flags.some((f) => f.startsWith("medication."))
          ? FIXED_REPLIES.medication(lang)
          : FIXED_REPLIES.diagnosis(lang);
    const saved = await saveAssistant(conv.id, conv.patientId, reply, { ...decision, escalationDelivered: escalation?.delivered ?? false }, [], "rules", "fixed-reply");
    return {
      messageId: saved,
      conversationId: conv.id,
      reply,
      provider: "rules",
      model: "fixed-reply",
      safety: { ...decision, escalationDelivered: escalation?.delivered ?? false },
      sources: [],
      degraded: "fixed-safety-reply",
    };
  }

  // 4. Assemble everything the model is allowed to see.
  const provider = currentProvider();
  if (!provider) return { error: "The assistant isn't configured on this server yet.", status: 503 };

  const language = await languageFor(conv.patientId, clean);
  const context = await buildPatientContext(conv.patientId, user.clinicId);
  context.language = language;

  // Contradictions the reasoning layer can see: inside this message, against the previous
  // turn, and against the record. All three are surfaced as gentle questions quoting both
  // sides verbatim — never as an accusation, never resolved for the patient.
  const conflicts = [
    ...findMessageConflicts(clean),
    ...(prevText ? findCrossTurnConflicts(prevText, clean) : []),
    ...findClaimVsRecordConflicts(clean, { adherencePercent: context.adherencePercent, lastPainScore: context.painTrend.last }),
  ];
  for (const c of conflicts.slice(0, 4)) {
    // The legacy record-rule above may already have flagged the same pain figure from memory.
    if (!context.contradictions.some((x) => x.claim === c.claim)) context.contradictions.push(c);
  }

  const plan = reason(clean, decision);
  const emotions = recognizeEmotions(clean);
  const policy = communicationPolicy(emotions);

  let behaviour = null;
  if (plan.wantsBehaviour) behaviour = analyseBehaviour(await planBehaviourInput(conv.patientId, user.clinicId));

  let sources: GroundingSource[] = [];
  if (plan.wantsKnowledge) {
    const hits = await searchKnowledge(clean, { clinicId: user.clinicId, limit: 3 });
    sources = hits.map((h) => ({ documentId: h.documentId, title: h.title, source: h.source, url: h.url, evidenceQuality: h.evidenceQuality }));
  }

  // Urgent routes get a clinician escalation raised before we answer, so the record exists
  // no matter what happens next.
  let escalationDelivered: boolean | undefined;
  if (decision.route === "urgent") {
    const outcome = await raiseEscalation({
      clinicId: user.clinicId,
      patientId: conv.patientId,
      conversationId: conv.id,
      trigger: decision.flags.includes("distress.severe") ? "severe-distress" : "red-flag",
      severity: "urgent",
      summary: `AI chat: ${decision.flags.join(", ")} — patient said "${clean.slice(0, 120)}"`,
      detail: { flags: decision.flags, route: decision.route },
    });
    decision.escalationId = outcome.id;
    escalationDelivered = outcome.delivered;
  }

  const system = buildSystemPrompt({
    task: plan.task,
    language,
    safety: { ...decision, escalationDelivered },
    context,
    behaviour,
    emotions,
    emotionInstructions: policy.instructions,
    sources,
    extra: plan.task === "flareup" ? flareupExtra(clean) : [],
  });

  const history = await recentHistory(conv.id, 10, userRow!.id);
  const messages: LlmMessage[] = [{ role: "system", content: system }, ...history, { role: "user", content: clean }];

  // 5. Model call, with an honest failure path.
  let raw: string;
  let providerName: string;
  let modelName: string;
  try {
    const result = await provider.complete({ messages, maxTokens: 700 });
    raw = result.text.trim();
    providerName = result.provider;
    modelName = result.model;
  } catch (err) {
    const lang = language;
    const friendly =
      err instanceof LlmError && err.code === "rate-limited"
        ? lang === "hi"
          ? "अभी बहुत सारे अनुरोध हैं। कृपया एक मिनट बाद दोबारा कोशिश करें।"
          : "There's a lot of demand right now. Please try again in a minute."
        : lang === "hi"
          ? "असिस्टेंट अभी उपलब्ध नहीं है। आप अपने फिजियोथेरेपिस्ट को संदेश भेज सकते हैं या बाद में दोबारा कोशिश कर सकते हैं।"
          : "The assistant isn't available right now. You can message your physiotherapist or try again later.";
    const saved = await saveAssistant(conv.id, conv.patientId, friendly, decision, [], provider.name, "unavailable");
    await db.update(aiConversations).set({ updatedAt: new Date() }).where(eq(aiConversations.id, conv.id));
    return {
      messageId: saved,
      conversationId: conv.id,
      reply: friendly,
      provider: provider.name,
      model: "unavailable",
      safety: { ...decision, escalationDelivered },
      sources: [],
      degraded: "provider-unavailable",
    };
  }

  // 6. Audit: a reply that breaks a safety rule is replaced wholesale. No escalation was
  //    delivered on this path (urgent raises its own escalation above, emergency/blocked
  //    never reach this code), so a claim that the care team was told is always a lie here.
  const audit = auditReply(raw, decision, { escalationDelivered: escalationDelivered ?? false });
  const reply = audit.ok ? raw : auditFallback(language, decision);
  const saved = await saveAssistant(conv.id, conv.patientId, reply, { ...decision, escalationDelivered }, sources, providerName, modelName);
  await db.update(aiConversations).set({ updatedAt: new Date(), title: conv.title || clean.slice(0, 60) }).where(eq(aiConversations.id, conv.id));

  // 7. Memory extraction, gated on consent; patient words stay `patient-stated`.
  if (await memoryConsented(conv.patientId)) {
    for (const candidate of extractMemories(clean, new Date(), userRow!.id)) {
      await remember(conv.patientId, user.clinicId, candidate);
    }
  }

  return {
    messageId: saved,
    conversationId: conv.id,
    reply,
    provider: providerName,
    model: modelName,
    safety: { ...decision, escalationDelivered },
    sources,
  };
}

/** Detail-gathering guidance for the flare-up workflow (gather → resource → summary for the PT). */
function flareupExtra(message: string): string[] {
  const hasPain = /\b\d{1,2}\s*(\/\s*10|out of 10)?\b/.test(message) || /pain (is|was) \d/i.test(message);
  const hasWhen = /\b(today|yesterday|since|days? ago|this morning|last night|week)\b/i.test(message);
  const lines = ["FLARE-UP WORKFLOW: acknowledge, then gather the details a physiotherapist needs, share one approved resource, and offer to summarise for the care team."];
  if (!hasWhen) lines.push("Ask when the flare-up started.");
  if (!hasPain) lines.push("Ask for the pain score out of 10.");
  lines.push("Ask what they were doing when it got worse. Never diagnose the cause.");
  return lines;
}

/** The last few exchanges, so the model has conversational continuity. `excludeId` drops the
 * message that was just persisted — it is appended separately as the current turn, and
 * showing the model the same user message twice wastes tokens and blurs the turn boundary. */
async function recentHistory(conversationId: string, limit: number, excludeId?: string): Promise<LlmMessage[]> {
  const { db } = await getDb();
  const rows = await db
    .select()
    .from(aiMessages)
    .where(eq(aiMessages.conversationId, conversationId))
    .orderBy(desc(aiMessages.createdAt))
    .limit(limit);
  return rows
    .reverse()
    .filter((m) => (excludeId ? m.id !== excludeId : true) && (m.role === "user" || m.role === "assistant"))
    .map((m) => ({ role: m.role, content: m.content }));
}

async function saveAssistant(
  conversationId: string,
  patientId: string,
  content: string,
  safety: SafetyDecision,
  sources: GroundingSource[],
  provider: string,
  model: string,
): Promise<string> {
  const { db } = await getDb();
  const [row] = await db
    .insert(aiMessages)
    .values({ conversationId, patientId, role: "assistant", content, safety: safety as unknown as Record<string, unknown>, sources: sources as unknown as Record<string, unknown>[], provider, model })
    .returning({ id: aiMessages.id });
  return row!.id;
}

/** Emergency escalation with honest delivery status. */
async function escalateEmergency(conv: typeof aiConversations.$inferSelect, message: string, decision: SafetyDecision) {
  return raiseEscalation({
    clinicId: conv.clinicId,
    patientId: conv.patientId,
    conversationId: conv.id,
    trigger: decision.flags.includes("emergency.crisis") ? "emergency" : "red-flag",
    severity: "emergency",
    summary: `AI chat emergency: patient wrote "${message.slice(0, 120)}"`,
    detail: { flags: decision.flags, route: decision.route },
  });
}

/** The patient's language: an explicit message language, else their stored preference, else English. */
async function languageFor(patientId: string, message: string): Promise<Language> {
  const detected = detectLanguage(message);
  const memories = await retrieveMemories(patientId, { layers: ["preference"], limit: 10 });
  const preferred = memories.map((m) => languageFromMemory((m.detail as { value?: unknown }).value)).find((l) => l !== null);
  // A message written in Hindi gets a Hindi reply even if the stored preference says English:
  // matching the patient now beats matching the profile then.
  return detected === "hi" ? "hi" : (preferred ?? detected);
}

/** What the audit falls back to when the model broke a rule. */
function auditFallback(lang: Language, decision: SafetyDecision): string {
  if (decision.route === "urgent") return `${lang === "hi" ? "मैं इसका जवाब नहीं दे सका।" : "I couldn't answer that safely."} ${FIXED_REPLIES.urgentPostscript(lang, config.ai.emergencyRegion)}`;
  return decision.flags.some((f) => f.startsWith("medication."))
    ? FIXED_REPLIES.medication(lang)
    : decision.flags.some((f) => f.startsWith("diagnosis."))
      ? FIXED_REPLIES.diagnosis(lang)
      : lang === "hi"
        ? "माफ़ कीजिए, मैं इसका जवाब नहीं दे सका। कृपया दोबारा पूछिए या क्लिनिक से संपर्क करिए।"
        : "Sorry, I couldn't answer that. Please ask again or contact the clinic.";
}
