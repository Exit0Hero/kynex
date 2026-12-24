import type { Lang } from "./signup12/words.ts";

/**
 * Scan and test reports the patient adds (drawings approved 24 Dec 2026): the words, and the calls to the Kynex
 * server (routes/scans.ts). A report is only ever sent to Kynex's own server, never to an AI service.
 */
export type ScanType = "xray" | "mri" | "ct" | "blood" | "other";
export const SCAN_TYPES: ScanType[] = ["xray", "mri", "ct", "blood", "other"];
export interface Report {
  id: string;
  type: ScanType;
  addedAt: string;
  files: { n: number; pdf: boolean }[];
}
export interface Scans {
  agreed: boolean;
  reports: Report[];
  /** What the patient said they have had, while Kynex may still offer to add it. */
  offer: ScanType[] | null;
  testApp: boolean;
}

export const SCANS_KEY = ["scans"] as const;

async function call<T>(path: string, method: "GET" | "POST" | "DELETE", body?: Blob): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, { method, headers: body ? { "Content-Type": "application/octet-stream" } : undefined, body });
  } catch {
    throw new Error("Can't reach Kynex. Check your connection and try again.");
  }
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error ?? "Something went wrong. Please try again.");
  return data;
}
export const fetchScans = () => call<Scans>("/scans", "GET");
export const agreeScans = () => call<Scans>("/scans/agree", "POST");
export const scansNotNow = () => call<Scans>("/scans/not-now", "POST");
export const newReport = (type: ScanType, file: Blob) => call<{ id: string; state: Scans }>(`/scans/new/${type}`, "POST", file);
export const addPage = (id: string, file: Blob) => call<{ id: string; state: Scans }>(`/scans/${id}/files`, "POST", file);
export const removeReport = (id: string) => call<Scans>(`/scans/${id}`, "DELETE");
export const fileUrl = (id: string, n: number) => `/api/scans/${id}/files/${n}`;

const NAME: Record<ScanType, { en: string; hi: string }> = {
  xray: { en: "X-ray", hi: "X-ray" },
  mri: { en: "MRI", hi: "MRI" },
  ct: { en: "CT", hi: "CT" },
  blood: { en: "Blood tests", hi: "ब्लड टेस्ट" },
  other: { en: "Another report", hi: "कोई और रिपोर्ट" },
};
/** The choice, as it reads under "Which report is this?". */
export const typeName = (t: ScanType, lang: Lang) => NAME[t][lang];

/** The report by name: "MRI report". */
export function reportName(t: ScanType, lang: Lang): string {
  if (t === "other") return lang === "en" ? "report" : "रिपोर्ट";
  if (t === "blood") return lang === "en" ? "blood test report" : "ब्लड टेस्ट रिपोर्ट";
  return lang === "en" ? `${NAME[t].en} report` : `${NAME[t].hi} रिपोर्ट`;
}
export const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "Would you like to add your X-ray and MRI reports?" */
export function offerText(had: ScanType[], lang: Lang): string {
  const en = lang === "en";
  // A hyphen that never breaks, so "X-ray" stays on one line.
  const words = had.map((t) => (t === "blood" ? (en ? "blood test" : "ब्लड टेस्ट") : NAME[t][lang].replace("-", "\u2011")));
  const list = words.length < 2 ? (words[0] ?? "") : `${words.slice(0, -1).join(", ")} ${en ? "and" : "और"} ${words[words.length - 1]}`;
  return en ? `Would you like to add your ${list} ${had.length > 1 ? "reports" : "report"}?` : `क्या आप अपनी ${list} रिपोर्ट जोड़ना चाहेंगे?`;
}

/** "2 pages · added today" */
export function reportNote(r: Report, lang: Lang, now = new Date()): string {
  const en = lang === "en";
  const n = r.files.length;
  const pdfs = r.files.filter((f) => f.pdf).length;
  const what =
    pdfs === 0 ? (n === 1 ? (en ? "1 picture" : "1 तस्वीर") : en ? `${n} pages` : `${n} पेज`)
    : pdfs === n ? (n === 1 ? "PDF" : `${n} PDF`)
    : en ? `${n} files` : `${n} फ़ाइलें`;
  const added = new Date(r.addedAt);
  const today = added.toDateString() === now.toDateString();
  const day = added.toLocaleDateString(en ? "en-IN" : "hi-IN", { day: "numeric", month: "short" });
  return `${what} · ${en ? `added ${today ? "today" : `on ${day}`}` : today ? "आज जोड़ी" : `${day} को जोड़ी`}`;
}

/** The longest side a photo is sent at: small print stays readable, and it goes quickly on a phone's connection. */
const LONGEST = 2400;

/**
 * Gets a file ready to send. A PDF goes as it is. A picture is redrawn as an ordinary JPEG, which makes it smaller
 * and leaves behind what a phone hides in a photo, such as the place it was taken.
 */
export async function prepare(file: File): Promise<Blob> {
  if (file.type === "application/pdf" || /\.pdf$/i.test(file.name)) return file;
  const bad = new Error("PICTURE");
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw bad;
  }
  const k = Math.min(1, LONGEST / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(bmp.width * k));
  c.height = Math.max(1, Math.round(bmp.height * k));
  const g = c.getContext("2d");
  if (!g) throw bad;
  g.fillStyle = "#fff";
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(bad)), "image/jpeg", 0.86));
}
