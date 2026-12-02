import { schema, getDb } from "@kynex/db";
import { and, eq } from "drizzle-orm";

/**
 * The wording version people agree to. Change it when the consent text changes, and everyone
 * is asked again. Keep the text itself in the sheets, not here.
 */
export const CONSENT_VERSION = "2026-12-02";

/** Each tick is stored as its own row. All three are needed to finish consent. */
export const CONSENT_PURPOSES = ["terms", "health_details", "improve_kynex"] as const;

/** Writes the three ticks at the current wording. Re-ticking the same wording does nothing. */
export async function recordConsent(userId: string, clinicId: string): Promise<void> {
  const { db } = await getDb();
  await db
    .insert(schema.consents)
    .values(CONSENT_PURPOSES.map((purpose) => ({ userId, clinicId, purpose, version: CONSENT_VERSION })))
    .onConflictDoNothing();
}

/** True when every tick is on for the current wording. */
export async function hasFullConsent(userId: string): Promise<boolean> {
  const { db } = await getDb();
  const rows = await db
    .select({ purpose: schema.consents.purpose })
    .from(schema.consents)
    .where(and(eq(schema.consents.userId, userId), eq(schema.consents.version, CONSENT_VERSION)));
  return CONSENT_PURPOSES.every((p) => rows.some((r) => r.purpose === p));
}
