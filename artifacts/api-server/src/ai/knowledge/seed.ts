import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { config } from "../../config.ts";
import { ingestRaw } from "./ingest.ts";

/**
 * Load every bundled markdown document into the knowledge base at start-up. Idempotent:
 * ingesting the same source + title + version again just replaces the row and its chunks, so
 * this can run on every boot. Problems are reported by file name, never swallowed — a bad file
 * fails the start-up step rather than leaving the corpus half-seeded.
 */
export async function seedKnowledge(folder = config.knowledgeSeed): Promise<{ documents: number; chunks: number; errors: string[] }> {
  const errors: string[] = [];
  let documents = 0;
  let chunks = 0;
  let files: string[];
  try {
    files = (await readdir(folder)).filter((f) => f.endsWith(".md")).sort();
  } catch {
    return { documents: 0, chunks: 0, errors: [`knowledge folder missing: ${folder}`] };
  }
  for (const file of files) {
    try {
      const raw = await readFile(path.join(folder, file), "utf8");
      const result = await ingestRaw(raw);
      if (result.errors.length) errors.push(`${file}: ${result.errors.join("; ")}`);
      else {
        documents += 1;
        chunks += result.chunks;
      }
    } catch (err) {
      errors.push(`${file}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  return { documents, chunks, errors };
}
