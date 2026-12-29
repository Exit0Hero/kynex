import { getDb, schema } from "@kynex/db";
import { and, desc, eq, exists, inArray, isNull, lte, sql } from "drizzle-orm";
import { clock } from "../care/time.ts";
import { config } from "../config.ts";
import { enqueueAll } from "../notify/queue.ts";
import { readUpdates, type AppUpdate, type UpdatePoint } from "./files.ts";

const { appUpdates, appUpdateSeen, consents, pushDevices, users } = schema;

/** Nobody is told in the first half hour, so a bad version can be taken back first. */
export const WAIT_MS = 30 * 60_000;
/** A version that has been running this long is no longer news (the notifications were switched on later, for example). */
const NEWS_MS = 48 * 3_600_000;
const MOST_POINTS = 5;

/** The approved versions this server carries, newest first. They only change with a new version of the app. */
let files: AppUpdate[] | undefined;
let recorded: Promise<void> | undefined;
export const carried = (): AppUpdate[] => (files ??= readUpdates(config.updatesFolder, (line) => console.error(line)));
/** Tests put other files in place of the app's own. */
export function carryInstead(list: AppUpdate[] | undefined): void {
  files = list && [...list].sort((a, b) => (a.version < b.version ? 1 : -1));
  recorded = undefined;
}

/**
 * Notes when each version was first seen running. "Insert, or leave the row that is there", so a restart, or two servers
 * starting together, keep the first time. Done once per start; if the database was away, it is done at the next look.
 */
export function recordUpdates(): Promise<void> {
  recorded ??= (async () => {
    const versions = carried().map((u) => u.version);
    if (!versions.length) return;
    const { db } = await getDb();
    await db.insert(appUpdates).values(versions.map((version) => ({ version, liveAt: clock.now() }))).onConflictDoNothing();
  })().catch((err: unknown) => {
    recorded = undefined;
    throw err;
  });
  return recorded;
}

/**
 * When this patient's sign-up ended; empty while it is not finished. Someone added by a centre has no questions to
 * finish, so for them it is the day they agreed to use Kynex.
 */
const joinedAt = sql<Date | null>`case when ${users.origin} = 'direct' then ${users.questionnaireDoneAt} else (select min(${consents.grantedAt}) from ${consents} where ${consents.userId} = ${users.id}) end`;

/** What this patient should see now: everything since their sign-up and the last version they read, newest first, one list. */
export async function whatsNew(userId: string): Promise<{ version: string | null; points: UpdatePoint[] }> {
  const mine = carried();
  if (!mine.length) return { version: null, points: [] };
  await recordUpdates();
  const { db } = await getDb();
  const rows = await db
    .select({ version: appUpdates.version })
    .from(appUpdates)
    .innerJoin(users, eq(users.id, userId))
    .leftJoin(appUpdateSeen, eq(appUpdateSeen.userId, users.id))
    .where(and(inArray(appUpdates.version, mine.map((u) => u.version)), sql`${appUpdates.liveAt} > ${joinedAt}`, sql`${appUpdates.version} collate "C" > coalesce(${appUpdateSeen.version}, '')`));
  const due = new Set(rows.map((r) => r.version));
  const list = mine.filter((u) => due.has(u.version));
  return { version: list[0]?.version ?? null, points: list.flatMap((u) => u.points).slice(0, MOST_POINTS) };
}

/** They pressed OK. Never goes back to an older version, whichever device answers last. False: there is no such version. */
export async function saveSeen(userId: string, version: string): Promise<boolean> {
  const { db } = await getDb();
  const [known] = await db.select({ version: appUpdates.version }).from(appUpdates).where(eq(appUpdates.version, version));
  if (!known) return false;
  await db
    .insert(appUpdateSeen)
    .values({ userId, version, seenAt: clock.now() })
    .onConflictDoUpdate({ target: appUpdateSeen.userId, set: { version, seenAt: clock.now() }, setWhere: sql`${appUpdateSeen.version} collate "C" < ${version}` });
  return true;
}

/** Only the published app may tell anyone. Replit sets this there and nowhere else, not when Run is pressed. */
const published = () => process.env.REPLIT_DEPLOYMENT === "1";

/**
 * Queues the one notification of a new version, for every patient with a phone or browser that may be notified and who
 * had finished signing up before it. Only the newest version is announced; older ones not announced yet are passed over.
 * The queue refuses the same version twice for one person, and `queued_at` is written last, so a stop half way is
 * simply done again.
 */
export async function announceUpdates(now: Date): Promise<number> {
  if (!published() || !carried().length) return 0;
  await recordUpdates();
  const { db } = await getDb();
  const [newest] = await db.select().from(appUpdates).orderBy(desc(sql`${appUpdates.version} collate "C"`)).limit(1);
  if (!newest || newest.queuedAt) return 0;
  // An older version was put back: its server does not have the newest one, and says nothing.
  if (carried()[0]!.version !== newest.version) return 0;
  let queued = 0;
  if (now.getTime() - newest.liveAt.getTime() < NEWS_MS) {
    const people = await db
      .select({ userId: users.id, clinicId: users.clinicId })
      .from(users)
      .where(and(eq(users.role, "patient"), sql`${joinedAt} < ${newest.liveAt.toISOString()}::timestamptz`, exists(db.select({ one: sql`1` }).from(pushDevices).where(eq(pushDevices.userId, users.id)))));
    const sendAfter = new Date(newest.liveAt.getTime() + WAIT_MS);
    queued = await enqueueAll(people.map((p) => ({ ...p, kind: "app_update" as const, key: `update:${newest.version}`, params: { version: newest.version }, link: "/", sendAfter })));
  }
  await db.update(appUpdates).set({ queuedAt: now }).where(and(isNull(appUpdates.queuedAt), lte(sql`${appUpdates.version} collate "C"`, newest.version)));
  return queued;
}

/**
 * Looked at again when a notification's turn comes. `stale`: they have read it, or a newer version is running and has its
 * own. `later`: this server does not carry that version (it was taken back, or an older server is still finishing).
 */
export async function checkUpdates(rows: { id: string; userId: string; version: string }[]): Promise<{ stale: Set<string>; later: Set<string> }> {
  if (!rows.length) return { stale: new Set(), later: new Set() };
  const { db } = await getDb();
  const [seen, [newest]] = await Promise.all([
    db.select().from(appUpdateSeen).where(inArray(appUpdateSeen.userId, rows.map((r) => r.userId))),
    db.select({ version: appUpdates.version }).from(appUpdates).orderBy(desc(sql`${appUpdates.version} collate "C"`)).limit(1),
  ]);
  const last = new Map(seen.map((s) => [s.userId, s.version]));
  const here = new Set(carried().map((u) => u.version));
  const stale = new Set(rows.filter((r) => (last.get(r.userId) ?? "") >= r.version || (newest && newest.version > r.version)).map((r) => r.id));
  return { stale, later: new Set(rows.filter((r) => !stale.has(r.id) && !here.has(r.version)).map((r) => r.id)) };
}
