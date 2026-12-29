import { getDb, schema } from "@kynex/db";
import { and, asc, count, eq, max, sql, sum } from "drizzle-orm";
import express, { Router, type ErrorRequestHandler, type Request, type Response } from "express";
import { requireRole } from "../auth/sessions.ts";
import { isTestAccount } from "../auth/reset-journey.ts";
import { keep, loadState } from "./questionnaire.ts";

const { consents, scanReportFiles, scanReports, signupSaid } = schema;

/**
 * Scan and test reports the patient adds (drawings approved by the project head on 24 Dec 2026).
 *
 * - Only the patient who added a report can open or remove it here. The care team's own view is not built yet
 *   (D-106: no doctor screens for now). Family never sees a report.
 * - Nothing is read by an AI service. A file is kept as it was sent, and what kind of file it is comes from the
 *   file's own first bytes, never from what the phone called it.
 * - Nothing can be added before the patient has agreed ("Before you add a report"), kept in consents with its wording.
 */
export const scansRouter = Router();

/** The wording of "Before you add a report" the patient agreed to. Change it whenever those words change. */
const CONSENT = { purpose: "scan_reports", version: "2026-12-24" } as const;
const TYPES = ["xray", "mri", "ct", "blood", "other"] as const;
type ScanType = (typeof TYPES)[number];
const isType = (v: unknown): v is ScanType => (TYPES as readonly unknown[]).includes(v);

const MAX_FILE = 10 * 1024 * 1024;
const MAX_FILES = 20;
const MAX_REPORTS = 20;
const MAX_TOTAL = 60 * 1024 * 1024;

/** The Home question "Have you had any scans or tests?" and its choices, in the published sheet. */
const SCANS_QUESTION = "6.1";
const FROM_ANSWER: [RegExp, ScanType][] = [
  [/x-?ray/i, "xray"],
  [/\bmri\b/i, "mri"],
  [/\bct\b/i, "ct"],
  [/blood/i, "blood"],
];
const NOT_NOW = "scans.notnow";

/** What a file really is, from its first bytes. Only a PDF or an ordinary picture is accepted. */
export function kindOf(b: Uint8Array): "application/pdf" | "image/jpeg" | "image/png" | "image/webp" | null {
  const is = (at: number, ...x: number[]) => x.every((v, i) => b[at + i] === v);
  if (is(0, 0x25, 0x50, 0x44, 0x46, 0x2d)) return "application/pdf";
  if (is(0, 0xff, 0xd8, 0xff)) return "image/jpeg";
  if (is(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "image/png";
  if (is(0, 0x52, 0x49, 0x46, 0x46) && is(8, 0x57, 0x45, 0x42, 0x50)) return "image/webp";
  return null;
}

async function agreed(userId: string): Promise<boolean> {
  const { db } = await getDb();
  const rows = await db
    .select({ id: consents.id })
    .from(consents)
    .where(and(eq(consents.userId, userId), eq(consents.purpose, CONSENT.purpose), eq(consents.version, CONSENT.version)));
  return rows.length > 0;
}

async function view(req: Request) {
  const userId = req.user!.id;
  const { db } = await getDb();
  // The files themselves are never loaded for the list.
  const rows = await db
    .select({ id: scanReports.id, type: scanReports.type, addedAt: scanReports.createdAt, n: scanReportFiles.n, mime: scanReportFiles.mime })
    .from(scanReports)
    .innerJoin(scanReportFiles, eq(scanReportFiles.reportId, scanReports.id))
    .where(eq(scanReports.userId, userId))
    .orderBy(asc(scanReports.createdAt), asc(scanReportFiles.n));
  const reports: { id: string; type: string; addedAt: Date; files: { n: number; pdf: boolean }[] }[] = [];
  for (const r of rows) {
    let report = reports.find((x) => x.id === r.id);
    if (!report) reports.push((report = { id: r.id, type: r.type, addedAt: r.addedAt, files: [] }));
    report.files.push({ n: r.n, pdf: r.mime === "application/pdf" });
  }
  // Kynex offers once: when a scan or test was ticked, nothing has been added, and "Not now" was not pressed.
  const sheet = await loadState(userId);
  const answer = sheet.answers[SCANS_QUESTION];
  const said = Array.isArray(answer) ? answer.map(String).join(" ") : "";
  const had = FROM_ANSWER.filter(([re]) => re.test(said)).map(([, t]) => t);
  const [putOff] = await db.select({ id: signupSaid.id }).from(signupSaid).where(and(eq(signupSaid.userId, userId), eq(signupSaid.key, NOT_NOW)));
  return {
    agreed: await agreed(userId),
    reports,
    offer: sheet.done && had.length > 0 && reports.length === 0 && !putOff ? had : null,
    /** The test app has an open sign-in, so the page asks for a sample picture, never a real report. */
    testApp: isTestAccount(req.user!.mobile),
  };
}

const who = requireRole("patient");
const noStore = (res: Response) => res.setHeader("Cache-Control", "no-store");
const send = async (req: Request, res: Response) => {
  noStore(res);
  res.json(await view(req));
};

scansRouter.get("/scans", who, send);

scansRouter.post("/scans/agree", who, async (req, res) => {
  const { db } = await getDb();
  await db.insert(consents).values({ clinicId: req.user!.clinicId, userId: req.user!.id, ...CONSENT }).onConflictDoNothing();
  await send(req, res);
});

scansRouter.post("/scans/not-now", who, async (req, res) => {
  await keep({ userId: req.user!.id, clinicId: req.user!.clinicId }, { key: NOT_NOW, kind: "later", text: "scans", words: "" });
  await send(req, res);
});

const file = express.raw({ type: () => true, limit: MAX_FILE });
const tooLarge: ErrorRequestHandler = (err, _req, res, next) => {
  if ((err as { type?: string }).type === "entity.too.large") return void res.status(413).json({ error: "That file is too large. The most is 10 MB." });
  next(err);
};

/** Checks the file and the room left, before anything is saved. Answers the request itself when something is wrong. */
async function accept(req: Request, res: Response): Promise<{ content: Uint8Array; mime: string } | null> {
  const no = (status: number, error: string) => (res.status(status).json({ error }), null);
  if (!(await agreed(req.user!.id))) return no(409, "Please read and agree before adding a report.");
  const content = req.body as unknown;
  if (!Buffer.isBuffer(content) || content.length === 0) return no(400, "That file is empty. Please choose another.");
  const mime = kindOf(content);
  if (!mime) return no(415, "Please choose a PDF or a picture.");
  const { db } = await getDb();
  const [used] = await db
    .select({ bytes: sum(scanReportFiles.size) })
    .from(scanReportFiles)
    .innerJoin(scanReports, eq(scanReports.id, scanReportFiles.reportId))
    .where(eq(scanReports.userId, req.user!.id));
  if (Number(used?.bytes ?? 0) + content.length > MAX_TOTAL) return no(409, "There is no more room for reports. Remove one first.");
  return { content, mime };
}

/** A new report, with its first page or file as the body. */
scansRouter.post("/scans/new/:type", who, file, async (req, res) => {
  const type = req.params.type;
  if (!isType(type)) return void res.status(400).json({ error: "Pick which report this is." });
  const ok = await accept(req, res);
  if (!ok) return;
  const { db } = await getDb();
  const mine = { userId: req.user!.id, clinicId: req.user!.clinicId };
  const [have] = await db.select({ n: count() }).from(scanReports).where(eq(scanReports.userId, mine.userId));
  if ((have?.n ?? 0) >= MAX_REPORTS) return void res.status(409).json({ error: "There is no more room for reports. Remove one first." });
  const id = await db.transaction(async (tx) => {
    const [r] = await tx.insert(scanReports).values({ ...mine, type }).returning({ id: scanReports.id });
    await tx.insert(scanReportFiles).values({ clinicId: mine.clinicId, reportId: r!.id, n: 1, mime: ok.mime, size: ok.content.length, content: ok.content });
    return r!.id;
  });
  noStore(res);
  res.status(201).json({ id, state: await view(req) });
});

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
/** The patient's own report, or null. Someone else's looks exactly like one that does not exist. */
async function own(req: Request): Promise<string | null> {
  const id = String(req.params.id);
  if (!UUID.test(id)) return null;
  const { db } = await getDb();
  const [r] = await db.select({ id: scanReports.id }).from(scanReports).where(and(eq(scanReports.id, id), eq(scanReports.userId, req.user!.id)));
  return r?.id ?? null;
}
const GONE = { error: "That report isn't there any more." };

/** The next page of a report. */
scansRouter.post("/scans/:id/files", who, file, async (req, res) => {
  const id = await own(req);
  if (!id) return void res.status(404).json(GONE);
  const ok = await accept(req, res);
  if (!ok) return;
  const { db } = await getDb();
  const full = await db.transaction(async (tx) => {
    // One page at a time for a report, so two sent together never take the same number.
    await tx.execute(sql`select id from scan_reports where id = ${id} for update`);
    const [last] = await tx.select({ n: max(scanReportFiles.n) }).from(scanReportFiles).where(eq(scanReportFiles.reportId, id));
    const n = (last?.n ?? 0) + 1;
    if (n > MAX_FILES) return true;
    await tx.insert(scanReportFiles).values({ clinicId: req.user!.clinicId, reportId: id, n, mime: ok.mime, size: ok.content.length, content: ok.content });
    return false;
  });
  if (full) return void res.status(409).json({ error: `A report can have up to ${MAX_FILES} pages.` });
  noStore(res);
  res.status(201).json({ id, state: await view(req) });
});

scansRouter.get("/scans/:id/files/:n", who, async (req, res) => {
  const id = await own(req);
  const n = Number(req.params.n);
  if (!id || !Number.isInteger(n) || n < 1 || n > MAX_FILES) return void res.status(404).json(GONE);
  const { db } = await getDb();
  const [f] = await db.select().from(scanReportFiles).where(and(eq(scanReportFiles.reportId, id), eq(scanReportFiles.n, n)));
  if (!f) return void res.status(404).json(GONE);
  noStore(res);
  res.setHeader("Content-Type", f.mime);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Content-Disposition", `inline; filename="report-${n}.${f.mime === "application/pdf" ? "pdf" : f.mime.slice(6)}"`);
  res.end(Buffer.from(f.content));
});

scansRouter.delete("/scans/:id", who, async (req, res) => {
  const id = await own(req);
  if (!id) return void res.status(404).json(GONE);
  const { db } = await getDb();
  await db.delete(scanReports).where(eq(scanReports.id, id));
  await send(req, res);
});

scansRouter.use(tooLarge);
