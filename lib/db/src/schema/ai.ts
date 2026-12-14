import { date, index, integer, jsonb, pgTable, real, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { clinics } from "./clinics.ts";
import { users } from "./users.ts";

/**
 * The cognitive-care AI layer (branch feat/cognitive-care-ai): conversations, longitudinal
 * memory with provenance, safety escalations and the versioned clinical knowledge base.
 *
 * Rules this layer adds on top of the table rules in docs/ARCHITECTURE.md:
 * - Every memory records where it came from (source, source id, when it happened) and whether
 *   anyone has confirmed it. A patient's own words are `patient-stated`, never clinical fact.
 * - Nothing is ever updated in place when a newer fact replaces an older one: the old row is
 *   pointed at the new one (`superseded_by`) so history stays auditable.
 * - Escalation delivery status is honest: `failed` stays `failed`; nothing claims a clinician
 *   was told when the write did not go through.
 */

export const AI_CONVERSATION_KINDS = ["chat", "flareup"] as const;
export type AiConversationKind = (typeof AI_CONVERSATION_KINDS)[number];

export const AI_MESSAGE_ROLES = ["user", "assistant"] as const;
export type AiMessageRole = (typeof AI_MESSAGE_ROLES)[number];

export const AI_MEMORY_LAYERS = ["working", "episodic", "knowledge", "preference", "clinical", "timeline"] as const;
export type AiMemoryLayer = (typeof AI_MEMORY_LAYERS)[number];

/** How much a memory can be trusted. Patient words are never silently promoted to fact. */
export const AI_VERIFICATIONS = ["patient-stated", "observed", "clinician-confirmed", "derived"] as const;
export type AiVerification = (typeof AI_VERIFICATIONS)[number];

/** Where a memory row came from (the table or conversation it was read from). */
export const AI_SOURCES = [
  "patient-message",
  "session",
  "symptom-report",
  "plan",
  "clinician-note",
  "activity",
  "derived",
  "system",
] as const;
export type AiSource = (typeof AI_SOURCES)[number];

export const AI_ESCALATION_TRIGGERS = [
  "emergency",
  "red-flag",
  "severe-distress",
  "flare-up",
  "unsafe-request",
  "sustained-disengagement",
] as const;
export type AiEscalationTrigger = (typeof AI_ESCALATION_TRIGGERS)[number];

export const AI_ESCALATION_SEVERITIES = ["emergency", "urgent", "soon", "info"] as const;
export type AiEscalationSeverity = (typeof AI_ESCALATION_SEVERITIES)[number];

/**
 * `created` = written locally. `delivered` = the clinician-facing feed accepted it.
 * `failed` = delivery did not happen; the patient is told plainly and no claim is made.
 * `acknowledged` = a clinician has read it.
 */
export const AI_ESCALATION_STATUSES = ["created", "delivered", "failed", "acknowledged"] as const;
export type AiEscalationStatus = (typeof AI_ESCALATION_STATUSES)[number];

/** One conversation (chat thread or flare-up workflow) with a patient. */
export const aiConversations = pgTable(
  "ai_conversations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id),
    patientId: uuid("patient_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: text("kind").$type<AiConversationKind>().notNull().default("chat"),
    /** Short human label for the patient's conversation list (first question, capped). */
    title: text("title").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("ai_conversations_patient_idx").on(t.patientId, t.updatedAt)],
);

/** One message in a conversation, with the safety decision and grounding sources at the time. */
export const aiMessages = pgTable(
  "ai_messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => aiConversations.id, { onDelete: "cascade" }),
    /** Denormalised so "delete everything about me" and access checks never need a join. */
    patientId: uuid("patient_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: text("role").$type<AiMessageRole>().notNull(),
    content: text("content").notNull(),
    /** SafetyDecision snapshot: route, matched rule ids, escalation id (if one was raised). */
    safety: jsonb("safety").$type<Record<string, unknown>>().notNull().default({}),
    /** Knowledge sources the assistant cited, as [{ documentId, title, source, url }]. */
    sources: jsonb("sources").$type<Record<string, unknown>[]>().notNull().default([]),
    /** Which engine produced the text: "mock" | "openai" | "anthropic" | "rules" (fixed replies). */
    provider: text("provider").notNull().default(""),
    model: text("model").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("ai_messages_conversation_idx").on(t.conversationId, t.createdAt)],
);

/**
 * Longitudinal memory: one fact per row, with provenance and verification status.
 * Layer meanings (see docs/AI_ARCHITECTURE.md): working = current thread, episodic = past
 * events, knowledge = verified patient info, preference = how to talk to the patient,
 * clinical = clinician-approved instructions, timeline = chronological recovery record.
 */
export const aiMemories = pgTable(
  "ai_memories",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id),
    patientId: uuid("patient_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    layer: text("layer").$type<AiMemoryLayer>().notNull(),
    /** Compact type, e.g. preference.language, barrier.time, goal, concern, pain.report. */
    kind: text("kind").notNull(),
    /** Human-readable one-liner used directly in prompts. */
    text: text("text").notNull(),
    detail: jsonb("detail").$type<Record<string, unknown>>().notNull().default({}),
    source: text("source").$type<AiSource>().notNull(),
    /** Id of the row this came from (session id, symptom id...), when there is one. */
    sourceId: text("source_id"),
    verification: text("verification").$type<AiVerification>().notNull(),
    /** When this happened in the patient's world (a session day, a message time). */
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
    /** When Kynex recorded it. */
    recordedAt: timestamp("recorded_at", { withTimezone: true }).notNull().defaultNow(),
    /** Set when a newer memory of the same key replaces this one; never deleted silently. */
    supersededBy: uuid("superseded_by"),
  },
  (t) => [
    index("ai_memories_patient_layer_idx").on(t.patientId, t.layer, t.recordedAt),
    index("ai_memories_patient_kind_idx").on(t.patientId, t.kind),
  ],
);

/**
 * A safety or care event raised by the deterministic triage (never by the LLM alone).
 * Status honestly records whether the clinician feed accepted the write.
 */
export const aiEscalations = pgTable(
  "ai_escalations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id),
    patientId: uuid("patient_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    conversationId: uuid("conversation_id").references(() => aiConversations.id, { onDelete: "set null" }),
    trigger: text("trigger").$type<AiEscalationTrigger>().notNull(),
    severity: text("severity").$type<AiEscalationSeverity>().notNull(),
    /** One plain sentence for the clinician's review list. */
    summary: text("summary").notNull(),
    detail: jsonb("detail").$type<Record<string, unknown>>().notNull().default({}),
    status: text("status").$type<AiEscalationStatus>().notNull().default("created"),
    deliveredAt: timestamp("delivered_at", { withTimezone: true }),
    /** Why delivery failed, when it did. Kept so nothing pretends it was sent. */
    error: text("error"),
    acknowledgedBy: uuid("acknowledged_by").references(() => users.id, { onDelete: "set null" }),
    acknowledgedAt: timestamp("acknowledged_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("ai_escalations_clinic_time_idx").on(t.clinicId, t.createdAt),
    index("ai_escalations_patient_idx").on(t.patientId),
    index("ai_escalations_status_idx").on(t.status),
  ],
);

export const AI_EVIDENCE_QUALITIES = ["high", "moderate", "low", "expert-consensus", "kynex-authored"] as const;
export type AiEvidenceQuality = (typeof AI_EVIDENCE_QUALITIES)[number];

export const AI_APPROVAL_STATUSES = ["draft", "approved", "retired"] as const;
export type AiApprovalStatus = (typeof AI_APPROVAL_STATUSES)[number];

/** A versioned knowledge document. Patient-facing answers may only cite `approved` rows. */
export const knowledgeDocuments = pgTable(
  "knowledge_documents",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** null = shared by every clinic. */
    clinicId: uuid("clinic_id").references(() => clinics.id, { onDelete: "cascade" }),
    /** e.g. kynex, nice, apta, pedro, cochrane, pubmed, clinician. */
    source: text("source").notNull(),
    title: text("title").notNull(),
    url: text("url"),
    evidenceQuality: text("evidence_quality").$type<AiEvidenceQuality>().notNull(),
    approvalStatus: text("approval_status").$type<AiApprovalStatus>().notNull().default("draft"),
    /** Content version, e.g. "1.0"; a new version is a new row, history is kept. */
    version: text("version").notNull().default("1.0"),
    /** When a clinician last reviewed the content. */
    reviewedAt: date("reviewed_at", { mode: "string" }),
    content: text("content").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("knowledge_documents_approval_idx").on(t.approvalStatus),
    index("knowledge_documents_source_idx").on(t.source),
    unique("knowledge_documents_source_title_version").on(t.source, t.title, t.version),  ],
);

/** One retrievable chunk of a knowledge document. */
export const knowledgeChunks = pgTable(
  "knowledge_chunks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    documentId: uuid("document_id")
      .notNull()
      .references(() => knowledgeDocuments.id, { onDelete: "cascade" }),
    idx: integer("idx").notNull(),
    text: text("text").notNull(),
    /** Normalised keyword tokens for keyword retrieval (computed at ingest). */
    terms: text("terms").array().notNull().default([]),
    /**
     * Deterministic hashed token-vector (unit length) for similarity retrieval. Swappable for a
     * real embedding model through the Embedder interface without changing this table.
     */
    embedding: real("embedding").array().notNull().default([]),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("knowledge_chunks_document_idx").on(t.documentId)],
);
