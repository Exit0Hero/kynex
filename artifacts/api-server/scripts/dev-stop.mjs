// Stops a local Kynex development server gracefully: writes the stop request next to its database and waits until the
// server has closed the database and released the lock. Development only.
//   node artifacts/api-server/scripts/dev-stop.mjs [database dir]   (default: LOCAL_DB_DIR or <repo>/.local-db)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const dir = (process.argv[2] ?? process.env.LOCAL_DB_DIR ?? path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../.local-db")).replace(/[\/]+$/, "");
const lock = `${dir}.lock`;
if (!fs.existsSync(lock)) {
  console.log(`No server holds ${dir} (no lock file).`);
  process.exit(0);
}
const { pid } = JSON.parse(fs.readFileSync(lock, "utf8"));
fs.writeFileSync(`${dir}.stop`, String(Date.now()));
const until = Date.now() + 15_000;
while (Date.now() < until) {
  await new Promise((r) => setTimeout(r, 250));
  if (!fs.existsSync(lock)) {
    console.log(`Server ${pid} stopped and released ${dir}.`);
    process.exit(0);
  }
}
console.error(`Server ${pid} did not stop within 15 s; the lock is still held. Check the process before doing anything else.`);
process.exit(1);
