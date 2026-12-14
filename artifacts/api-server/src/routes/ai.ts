import {
  AcknowledgeAiEscalationParams,
  AcknowledgeAiEscalationResponse,
  CreateAiConversationBody,
  CreateAiConversationResponse,
  CreateAiFlareupBody,
  CreateAiFlareupResponse,
  DeleteAiConversationParams,
  DeleteAiConversationResponse,
  DeleteAiMemoriesResponse,
  GetAiConversationParams,
  GetAiConversationResponse,
  GetAiPatientSummaryParams,
  GetAiPatientSummaryResponse,
  GetAiRecoveryResponse,
  GetAiStatusResponse,
  ListAiConversationsResponse,
  ListAiEscalationsResponse,
  ListAiMemoriesResponse,
  ListAiPatientConversationsResponse,
  SendAiMessageBody,
  SendAiMessageParams,
  SendAiMessageResponse,
} from "@kynex/api-zod";
import { getDb, schema } from "@kynex/db";
import { and, desc, eq } from "drizzle-orm";
import { Router, type NextFunction, type Request, type Response } from "express";
import { requireRole, type SignedInUser } from "../auth/sessions.ts";
import { patientFor } from "../care/access.ts";
import { createConversation, deleteConversation, getMessages, listConversations, runChat } from "../ai/chat.ts";
import { clinicianSummary } from "../ai/clinician.ts";
import { knowledgeCount } from "../ai/knowledge/ingest.ts";
import { eraseMemories, retrieveMemories } from "../ai/memory/store.ts";
import { recoveryEvents, recoverySummary } from "../ai/recovery.ts";
import { acknowledgeEscalation } from "../ai/safety/escalation.ts";
import { config } from "../config.ts";

const { aiConversations, aiEscalations } = schema;

/**
 * /api/ai — the cognitive care assistant. Everything under here answers 503 unless
 * AI_CARE_ENABLED=1, so the feature ships dark and can be turned on per environment.
 * Credentials never leave the server; responses carry no provider internals beyond names.
 */
export const aiRouter = Router();

/** Feature gate: off means "not available", never "broken". `/ai/status` stays reachable so a
 * client can discover the feature is off instead of treating 503 as a crash. */
function enabled(req: Request, res: Response, next: NextFunction) {
  if (!config.ai.enabled && !req.path.endsWith("/status")) {
    return void res.status(503).json({ error: "The care assistant isn't available yet." });
  }
  next();
}

aiRouter.use("/ai", enabled);

/** Who the AI routes act for: patients act for themselves, staff for a patient they can see. */
async function targetPatient(user: SignedInUser): Promise<string | null> {
  return user.role === "patient" ? user.id : null;
}

aiRouter.get("/ai/status", requireRole("patient", "clinician", "admin"), async (_req, res) => {
  const knowledge = await knowledgeCount();
  res.setHeader("Cache-Control", "private, max-age=60");
  res.json(
    GetAiStatusResponse.parse({
      enabled: config.ai.enabled,
      provider: config.ai.provider || "none",
      providerConfigured: !!config.ai.provider,
      language: config.ai.emergencyRegion,
      knowledge,
    }),
  );
});

// ---------------------------------------------------------------- conversations

aiRouter.get("/ai/conversations", requireRole("patient"), async (req, res) => {
  const patientId = await targetPatient(req.user!);
  if (!patientId) return void res.status(403).json({ error: "Your account can't open this." });
  res.setHeader("Cache-Control", "no-store");
  res.json(ListAiConversationsResponse.parse({ conversations: await listConversations(req.user!, patientId) }));
});

aiRouter.post("/ai/conversations", requireRole("patient"), async (req, res) => {
  const body = CreateAiConversationBody.safeParse(req.body);
  if (!body.success) return void res.status(400).json({ error: "Choose a conversation type." });
  const patientId = await targetPatient(req.user!);
  if (!patientId) return void res.status(403).json({ error: "Your account can't open this." });
  const id = await createConversation(req.user!, patientId, body.data.kind, body.data.title ?? "");
  res.status(201).json(CreateAiConversationResponse.parse({ conversationId: id }));
});

aiRouter.get("/ai/conversations/:conversationId", requireRole("patient", "clinician", "admin"), async (req, res) => {
  const params = GetAiConversationParams.safeParse(req.params);
  const messages = params.success ? await getMessages(req.user!, params.data.conversationId) : null;
  if (!messages) return void res.status(404).json({ error: "No such conversation." });
  res.setHeader("Cache-Control", "no-store");
  res.json(GetAiConversationResponse.parse({ messages }));
});

aiRouter.delete("/ai/conversations/:conversationId", requireRole("patient"), async (req, res) => {
  const params = DeleteAiConversationParams.safeParse(req.params);
  const ok = params.success ? await deleteConversation(req.user!, params.data.conversationId) : false;
  if (!ok) return void res.status(404).json({ error: "No such conversation." });
  res.json(DeleteAiConversationResponse.parse({ deleted: true }));
});

/** Send one message through the full pipeline (triage → context → model → audit → memory). */
aiRouter.post("/ai/conversations/:conversationId/messages", requireRole("patient"), async (req, res) => {
  const params = SendAiMessageParams.safeParse(req.params);
  const body = SendAiMessageBody.safeParse(req.body);
  if (!params.success || !body.success) return void res.status(400).json({ error: "Write a message first." });
  const out = await runChat({ user: req.user!, conversationId: params.data.conversationId, text: body.data.text });
  if ("error" in out) return void res.status(out.status).json({ error: out.error });
  res.setHeader("Cache-Control", "no-store");
  res.json(
    SendAiMessageResponse.parse({
      messageId: out.messageId,
      conversationId: out.conversationId,
      reply: out.reply,
      provider: out.provider,
      model: out.model,
      safety: out.safety,
      sources: out.sources,
      degraded: out.degraded ?? null,
    }),
  );
});

/** The flare-up workflow: gather details, share an approved resource, summarise for the PT. */
aiRouter.post("/ai/flareups", requireRole("patient"), async (req, res) => {
  const body = CreateAiFlareupBody.safeParse(req.body);
  if (!body.success) return void res.status(400).json({ error: "Tell me what happened first." });
  const patientId = await targetPatient(req.user!);
  if (!patientId) return void res.status(403).json({ error: "Your account can't open this." });
  const conversationId = await createConversation(req.user!, patientId, "flareup", body.data.text.slice(0, 60));
  const out = await runChat({ user: req.user!, conversationId, text: body.data.text });
  if ("error" in out) return void res.status(out.status).json({ error: out.error });
  res.setHeader("Cache-Control", "no-store");
  res.json(
    CreateAiFlareupResponse.parse({
      conversationId,
      reply: out.reply,
      safety: out.safety,
      sources: out.sources,
      degraded: out.degraded ?? null,
    }),
  );
});

// ---------------------------------------------------------------- memory & recovery

aiRouter.get("/ai/memories", requireRole("patient"), async (req, res) => {
  const patientId = await targetPatient(req.user!);
  if (!patientId) return void res.status(403).json({ error: "Your account can't open this." });
  const rows = await retrieveMemories(patientId, { limit: 100 });
  res.setHeader("Cache-Control", "no-store");
  res.json(
    ListAiMemoriesResponse.parse({
      memories: rows.map((m) => ({
        id: m.id,
        layer: m.layer,
        kind: m.kind,
        text: m.text,
        verification: m.verification,
        source: m.source,
        occurredAt: m.occurredAt,
        recordedAt: m.recordedAt,
      })),
    }),
  );
});

/** The patient's erasure right: every memory row for them is really deleted. */
aiRouter.delete("/ai/memories", requireRole("patient"), async (req, res) => {
  const patientId = await targetPatient(req.user!);
  if (!patientId) return void res.status(403).json({ error: "Your account can't open this." });
  const count = await eraseMemories(patientId);
  res.json(DeleteAiMemoriesResponse.parse({ deleted: true, count }));
});

aiRouter.get("/ai/recovery", requireRole("patient"), async (req, res) => {
  const patientId = await targetPatient(req.user!);
  if (!patientId) return void res.status(403).json({ error: "Your account can't open this." });
  const language = /[\u0900-\u097F]/.test(String(req.query.lang ?? "")) ? "hi" : "en";
  const { text } = await recoverySummary(patientId, req.user!.clinicId, language);
  const events = await recoveryEvents(patientId);
  res.setHeader("Cache-Control", "no-store");
  res.json(GetAiRecoveryResponse.parse({ summary: text, events }));
});

// ---------------------------------------------------------------- clinician side

aiRouter.get("/ai/escalations", requireRole("clinician", "admin"), async (req, res) => {
  const { db } = await getDb();
  const rows = await db
    .select()
    .from(aiEscalations)
    .where(eq(aiEscalations.clinicId, req.user!.clinicId))
    .orderBy(desc(aiEscalations.createdAt))
    .limit(100);
  res.setHeader("Cache-Control", "no-store");
  res.json(
    ListAiEscalationsResponse.parse({
      escalations: rows.map((e) => ({
        id: e.id,
        patientId: e.patientId,
        trigger: e.trigger,
        severity: e.severity,
        summary: e.summary,
        status: e.status,
        error: e.error,
        createdAt: e.createdAt.toISOString(),
        acknowledgedAt: e.acknowledgedAt?.toISOString() ?? null,
      })),
    }),
  );
});

aiRouter.post("/ai/escalations/:escalationId/acknowledge", requireRole("clinician", "admin"), async (req, res) => {
  const params = AcknowledgeAiEscalationParams.safeParse(req.params);
  if (!params.success) return void res.status(404).json({ error: "No such escalation." });
  const { db } = await getDb();
  const [row] = await db
    .select({ id: aiEscalations.id })
    .from(aiEscalations)
    .where(and(eq(aiEscalations.id, params.data.escalationId), eq(aiEscalations.clinicId, req.user!.clinicId)));
  if (!row) return void res.status(404).json({ error: "No such escalation." });
  await acknowledgeEscalation(row.id, req.user!.id);
  res.json(AcknowledgeAiEscalationResponse.parse({ acknowledged: true }));
});

/** The AI layer's briefing about one patient, for the physiotherapist. */
aiRouter.get("/ai/patients/:patientId/summary", requireRole("clinician", "admin"), async (req, res) => {
  const params = GetAiPatientSummaryParams.safeParse(req.params);
  const patient = params.success ? await patientFor(req.user!, params.data.patientId) : null;
  if (!patient) return void res.status(404).json({ error: "No such patient in your list." });
  const summary = await clinicianSummary(patient.id, patient.clinicId);
  if (!summary) return void res.status(404).json({ error: "No such patient in your list." });
  res.setHeader("Cache-Control", "no-store");
  res.json(GetAiPatientSummaryResponse.parse(summary));
});

/** Conversations belonging to one patient, for the clinician's read-only view. */
aiRouter.get("/ai/patients/:patientId/conversations", requireRole("clinician", "admin"), async (req, res) => {
  const params = GetAiPatientSummaryParams.safeParse(req.params);
  const patient = params.success ? await patientFor(req.user!, params.data.patientId) : null;
  if (!patient) return void res.status(404).json({ error: "No such patient in your list." });
  const { db } = await getDb();
  const rows = await db
    .select({ id: aiConversations.id, kind: aiConversations.kind, title: aiConversations.title, updatedAt: aiConversations.updatedAt })
    .from(aiConversations)
    .where(and(eq(aiConversations.patientId, patient.id), eq(aiConversations.clinicId, patient.clinicId)))
    .orderBy(desc(aiConversations.updatedAt))
    .limit(50);
  res.setHeader("Cache-Control", "no-store");
  res.json(
    ListAiPatientConversationsResponse.parse({
      conversations: rows.map((c) => ({ id: c.id, kind: c.kind, title: c.title, createdAt: c.updatedAt.toISOString(), updatedAt: c.updatedAt.toISOString() })),
    }),
  );
});
