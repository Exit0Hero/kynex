import { getDb, schema } from "@kynex/db";
import { and, eq, gt, isNull } from "drizzle-orm";
import { createHash, randomInt } from "node:crypto";
import { CLINIC_DEMO_MOBILES } from "./test-accounts.ts";

const { inviteCodes } = schema;

/** An invite code works once, within 7 days. */
export const INVITE_DAYS = 7;

/** Only the SHA-256 is stored. Codes are random and short-lived, so no salt is needed to find them. */
export const hashInvite = (code: string) => createHash("sha256").update(`invite:${code}`).digest("base64url");

/** "12345678" becomes "1234 5678", the way it's shown in the message. */
export const formatInvite = (code: string) => `${code.slice(0, 4)} ${code.slice(4)}`;

/**
 * Phase 1 placeholder: fixed codes for the five clinic demo patients (+91 99999 00021 to 25),
 * so management can try the clinic sign-in. They never expire and can be used again.
 * 2026 0021 to 2026 0025. Remove before go-live, with the 123456 test code.
 */
export const DEMO_INVITE_CODES = new Map(CLINIC_DEMO_MOBILES.map((mobile) => [`20260${mobile.slice(-3)}`, mobile]));

/** Makes a new code for the patient and cancels any earlier unused one. Returns the code itself (shown once). */
export async function issueInvite(patientId: string, clinicId: string, createdBy: string): Promise<{ code: string; expiresAt: Date }> {
  const { db } = await getDb();
  const now = new Date();
  await db
    .update(inviteCodes)
    .set({ usedAt: now })
    .where(and(eq(inviteCodes.patientId, patientId), isNull(inviteCodes.usedAt)));
  const expiresAt = new Date(now.getTime() + INVITE_DAYS * 24 * 3600_000);
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = String(randomInt(10_000_000, 100_000_000));
    if (DEMO_INVITE_CODES.has(code)) continue;
    const inserted = await db
      .insert(inviteCodes)
      .values({ clinicId, patientId, codeHash: hashInvite(code), expiresAt, createdBy })
      .onConflictDoNothing()
      .returning({ id: inviteCodes.id });
    if (inserted.length) return { code, expiresAt };
  }
  throw new Error("Could not make a unique invite code.");
}

/**
 * Uses the code: returns the patient's id, or null when the code is wrong, used or expired.
 * The update only succeeds once, so two people entering the same code can't both get in.
 */
export async function redeemInvite(code: string): Promise<string | null> {
  const { db } = await getDb();
  const now = new Date();
  const [used] = await db
    .update(inviteCodes)
    .set({ usedAt: now })
    .where(and(eq(inviteCodes.codeHash, hashInvite(code)), isNull(inviteCodes.usedAt), gt(inviteCodes.expiresAt, now)))
    .returning({ patientId: inviteCodes.patientId });
  return used?.patientId ?? null;
}
