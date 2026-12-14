import { getDb, schema } from "@kynex/db";
import type { AiEscalationSeverity, AiEscalationTrigger } from "@kynex/db";
import { eq } from "drizzle-orm";
import { logActivity } from "../../care/activity.ts";

const { aiEscalations } = schema;

/**
 * Escalation with an honest delivery record. The row is always written first (nothing is lost),
 * then the clinician feed is notified. Status only says `delivered` when that write actually
 * succeeded — the patient is never told "we alerted your care team" when we did not.
 *
 * `deliver` is injectable so tests can prove the failure path without breaking the database.
 */

export interface EscalationInput {
  clinicId: string;
  patientId: string;
  conversationId?: string | null;
  trigger: AiEscalationTrigger;
  severity: AiEscalationSeverity;
  /** One plain sentence for the clinician's list. */
  summary: string;
  detail?: Record<string, unknown>;
}

export interface EscalationOutcome {
  id: string;
  /** True only when the clinician-facing feed accepted the notification. */
  delivered: boolean;
  error: string | null;
}

type Deliver = (input: EscalationInput & { escalationId: string }) => Promise<void>;

/** Default delivery: write to the activity log, which is what the clinician dashboards read. */
const defaultDeliver: Deliver = async ({ clinicId, patientId, escalationId, trigger, severity, summary }) => {
  await logActivity({
    user: { id: null, clinicId },
    patientId,
    kind: "ai.escalation",
    summary,
    detail: { escalationId, trigger, severity },
  });
};

export async function raiseEscalation(input: EscalationInput, deliver: Deliver = defaultDeliver): Promise<EscalationOutcome> {
  const { db } = await getDb();
  const [row] = await db
    .insert(aiEscalations)
    .values({
      clinicId: input.clinicId,
      patientId: input.patientId,
      conversationId: input.conversationId ?? null,
      trigger: input.trigger,
      severity: input.severity,
      summary: input.summary,
      detail: input.detail ?? {},
      status: "created",
    })
    .returning({ id: aiEscalations.id });
  const id = row!.id;
  try {
    await deliver({ ...input, escalationId: id });
    await db
      .update(aiEscalations)
      .set({ status: "delivered", deliveredAt: new Date(), error: null })
      .where(eq(aiEscalations.id, id));
    return { id, delivered: true, error: null };
  } catch (err) {
    const message = err instanceof Error ? err.message.slice(0, 300) : String(err).slice(0, 300);
    await db.update(aiEscalations).set({ status: "failed", error: message }).where(eq(aiEscalations.id, id));
    return { id, delivered: false, error: message };
  }
}

/** A clinician has read the escalation. */
export async function acknowledgeEscalation(escalationId: string, clinicianId: string): Promise<boolean> {
  const { db } = await getDb();
  const [row] = await db
    .update(aiEscalations)
    .set({ status: "acknowledged", acknowledgedBy: clinicianId, acknowledgedAt: new Date() })
    .where(eq(aiEscalations.id, escalationId))
    .returning({ id: aiEscalations.id });
  return !!row;
}
