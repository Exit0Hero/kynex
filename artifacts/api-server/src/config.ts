import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const isProduction = process.env.NODE_ENV === "production";

export const config = {
  port: Number(process.env.PORT ?? 3000),
  isProduction,
  /**
   * Running inside the Replit editor (not a published deployment). Replit shows the
   * app in a frame on replit.com, so framing is allowed for Replit's own sites only.
   */
  inReplitEditor: !!process.env.REPL_ID && process.env.REPLIT_DEPLOYMENT !== "1",
  /** The web app folder. Works from both src/ (dev) and dist/ (production), which sit at the same depth. */
  webRoot: path.resolve(here, "../../web"),
  /** SQL files that create and change the tables, applied in order at start-up. */
  migrationsFolder: path.resolve(here, "../../../lib/db/migrations"),
  /** Copy of the Questions sheet, published at start-up when the database has none. */
  questionsSeed: path.resolve(here, "../seed/questions.csv"),
  /** The bundled, Kynex-authored clinical knowledge documents (markdown + front matter).
   * Override with AI_KNOWLEDGE_SEED to point at another folder. */
  knowledgeSeed: process.env.AI_KNOWLEDGE_SEED
    ? path.resolve(process.env.AI_KNOWLEDGE_SEED)
    : path.resolve(here, "../seed/knowledge"),
  /** India Post's All India Pincode Directory (data.gov.in), for "Where do you live?". Optional. */
  pincodesFile: path.resolve(here, "../seed/pincodes.csv.gz"),
  /** What is new in each version, one file each (docs/NOTIFICATIONS.md, "App updates"). */
  updatesFolder: path.resolve(here, "../updates"),
  version: process.env.npm_package_version ?? "0.1.0",

  /**
   * Cognitive care AI (feat/cognitive-care-ai). Everything under /api/ai answers 503 unless
   * AI_CARE_ENABLED=1, so the feature ships dark. Credentials stay server-side only; without a
   * configured provider (production) the routes say "not configured" instead of inventing replies.
   * Development and tests default to the deterministic mock provider so the app works offline.
   */
  ai: {
    enabled: process.env.AI_CARE_ENABLED === "1",
    provider: (process.env.AI_LLM_PROVIDER ?? (isProduction ? "" : "mock")) as "" | "mock" | "openai" | "anthropic",
    model: process.env.AI_LLM_MODEL ?? "",
    apiKey: process.env.AI_LLM_API_KEY ?? "",
    baseUrl: process.env.AI_LLM_BASE_URL ?? "",
    timeoutMs: Number(process.env.AI_LLM_TIMEOUT_MS ?? 15_000),
    /** Emergency and crisis numbers depend on where the patient is; the clinic is in India. */
    emergencyRegion: process.env.AI_EMERGENCY_REGION ?? "IN",
  },
};
