// Puts the "What is new" points of one version into the app: checks the file, then copies it to artifacts/api-server/updates.
//   node scripts/add-update.mjs path/to/2026-12-29.json
// Refuses points the project head has not read yet ("approved": true), and never writes over a version that is there already.
import { copyFileSync, existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { problemsWith } from "../artifacts/api-server/src/updates/files.ts";

const stop = (line) => {
  console.error(line);
  process.exit(1);
};
const from = process.argv[2];
if (!from || !existsSync(from)) stop("Which file? For example: node scripts/add-update.mjs path/to/2026-12-29.json");
let data;
try {
  data = JSON.parse(readFileSync(from, "utf8"));
} catch {
  stop("NOT ADDED: the file is not valid JSON.");
}
const name = path.basename(from, ".json");
const wrong = problemsWith(name, data);
if (wrong.length) stop(`NOT ADDED:\n- ${wrong.join("\n- ")}`);
if (data.approved !== true) stop('NOT ADDED: "approved" is false. The project head reads the points first.');
const to = fileURLToPath(new URL(`../artifacts/api-server/updates/${name}.json`, import.meta.url));
if (existsSync(to)) stop(`NOT ADDED: ${name} is in the app already. Use the next name, ${name.length === 10 ? `${name}-2` : "one higher at the end"}.`);
copyFileSync(from, to);
console.log(`Added ${name}: ${data.points.length} points. Commit artifacts/api-server/updates/${name}.json.`);
