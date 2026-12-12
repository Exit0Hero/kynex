import { schema, getDb } from "@kynex/db";
import { and, desc, eq, gt, isNull } from "drizzle-orm";
import { createHash, randomInt, randomUUID } from "node:crypto";
import { config } from "../config.ts";
import { openTesting } from "./open-testing.ts";
import { TEST_ACCOUNTS } from "./test-accounts.ts";

const { signInCodes } = schema;

/** A new code can be asked for at most once every 30 seconds. */
export const RESEND_SECONDS = 30;
/** Codes expire after 5 minutes. */
const CODE_MINUTES = 5;
/** At most 5 codes per number per hour, so nobody can flood someone's phone. */
const CODES_PER_HOUR = 5;
/** Five wrong entries lock the number for 15 minutes. */
export const MAX_WRONG_CODES = 5;
export const CODE_LOCK_MINUTES = 15;

/** Thrown when codes can't be sent yet (no SMS provider on a live server). Becomes a 503. */
export class CodesNotReadyError extends Error {}
/** Thrown when the last code was sent less than RESEND_SECONDS ago. */
export class TooSoonError extends Error {
  constructor(readonly waitSeconds: number) {
    super("Wait before asking for another code.");
  }
}
/** Thrown while the number is locked after too many wrong codes. */
export class LockedError extends Error {
  constructor(readonly lockedUntil: Date) {
    super("This number is locked for a while.");
  }
}
/** Thrown after CODES_PER_HOUR codes for one number. */
export class TooManyCodesError extends Error {}

/**
 * Test numbers never receive an SMS. They use the fixed code in TEST_SIGN_IN_CODE (a secret),
 * so testers can sign in without a phone that can receive texts. Live numbers never get it.
 */
export function testMobileNumbers(): Set<string> {
  const extra = (process.env.TEST_MOBILE_NUMBERS ?? "").split(",").map((n) => n.trim()).filter(Boolean);
  const fromAccounts = TEST_ACCOUNTS.map((a) => a.mobile).filter((m): m is string => !!m);
  return new Set([...fromAccounts, ...extra]);
}

/** Phase 1 placeholder: shown on the sign-in screen so testers can sign in. Remove before go-live. */
export const PLACEHOLDER_TEST_CODE = "123456";

/**
 * In open testing the code is always 123456, as the sign-in page says. Otherwise TEST_SIGN_IN_CODE overrides
 * the placeholder; test numbers only, never live numbers.
 */
export function fixedTestCode(): string {
  if (openTesting()) return PLACEHOLDER_TEST_CODE;
  const code = process.env.TEST_SIGN_IN_CODE?.trim();
  return code && /^[0-9]{6}$/.test(code) ? code : PLACEHOLDER_TEST_CODE;
}

/** Only the SHA-256 of the code is stored, salted with the row id so equal codes don't look alike. */
export function hashCode(rowId: string, code: string): string {
  return createHash("sha256").update(`${rowId}:${code}`).digest("base64url");
}

/** "+919876543210" becomes "•••• 3210". */
export function maskMobile(mobile: string): string {
  return `•••• ${mobile.slice(-4)}`;
}

/**
 * Sends the code by SMS. Until an SMS provider is connected (DLT registration first),
 * live servers refuse, and development prints the code to the console.
 */
export async function sendSmsCode(mobile: string, code: string): Promise<void> {
  if (process.env.SMS_PROVIDER) {
    // Provider wiring arrives with DLT approval; it must not be enabled before then.
    throw new CodesNotReadyError("SMS provider is not wired up yet.");
  }
  if (config.isProduction) throw new CodesNotReadyError("SMS is not set up on this server yet.");
  console.log(`[dev only] sign-in code for ${maskMobile(mobile)}: ${code}`);
}

/** Creates a new code for this number and sends it. Throws TooSoonError or TooManyCodesError when it must not. */
export async function issueCode(mobile: string): Promise<void> {
  const { db } = await getDb();
  const [latest] = await db
    .select()
    .from(signInCodes)
    .where(eq(signInCodes.mobile, mobile))
    .orderBy(desc(signInCodes.createdAt))
    .limit(1);
  const now = Date.now();
  if (latest?.lockedUntil && latest.lockedUntil.getTime() > now) throw new LockedError(latest.lockedUntil);
  const sinceLast = latest ? (now - latest.createdAt.getTime()) / 1000 : Infinity;
  // Nothing is sent in open testing, so there is no phone to protect from repeated messages.
  const open = openTesting();
  if (!open && sinceLast < RESEND_SECONDS) throw new TooSoonError(Math.ceil(RESEND_SECONDS - sinceLast));

  const hourAgo = new Date(now - 60 * 60_000);
  const recent = await db
    .select({ id: signInCodes.id })
    .from(signInCodes)
    .where(and(eq(signInCodes.mobile, mobile), gt(signInCodes.createdAt, hourAgo)));
  if (!open && recent.length >= CODES_PER_HOUR) throw new TooManyCodesError();

  const isTest = open || testMobileNumbers().has(mobile);
  let code: string;
  if (isTest) {
    code = fixedTestCode();
  } else {
    code = randomInt(0, 1_000_000).toString().padStart(6, "0");
  }

  const id = randomUUID();
  await db.insert(signInCodes).values({
    id,
    mobile,
    codeHash: hashCode(id, code),
    expiresAt: new Date(now + CODE_MINUTES * 60_000),
  });
  if (!isTest) await sendSmsCode(mobile, code); // if this throws, the unsent row just expires
}

/** The newest code that can still be used for this number, or undefined. */
export async function activeCode(mobile: string) {
  const { db } = await getDb();
  const [row] = await db
    .select()
    .from(signInCodes)
    .where(and(eq(signInCodes.mobile, mobile), isNull(signInCodes.usedAt), gt(signInCodes.expiresAt, new Date())))
    .orderBy(desc(signInCodes.createdAt))
    .limit(1);
  return row;
}
