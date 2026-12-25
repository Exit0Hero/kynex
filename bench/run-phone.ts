/** Read the test account's complete phone export locally. Print aggregate timing, never body points. */
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { phoneTiming, type DiagRunJson } from "./src/diag.ts";

const files = process.argv.slice(2);
if (!files.length) throw Error("Usage: node bench/run-phone.ts <diagnostics.json[.gz]> ...");
for (const [i, file] of files.entries()) {
  const bytes = readFileSync(file);
  const doc = JSON.parse((bytes[0] === 31 && bytes[1] === 139 ? gunzipSync(bytes) : bytes).toString("utf8"));
  const runs: DiagRunJson[] = doc.runs ?? [doc.run ?? doc];
  if (!Array.isArray(runs) || !runs.length) throw Error("Empty camera diagnostics");
  for (const [j, run] of runs.entries()) {
    if (!Array.isArray(run?.frames) || !Array.isArray(run?.events)) throw Error("Expected a Kynex camera diagnostic run");
    const summary = phoneTiming(run);
    if (!summary) process.exitCode = 1;
    console.log(JSON.stringify({ fileNumber: i + 1, runNumber: j + 1, summary }, null, 2));
  }
}
