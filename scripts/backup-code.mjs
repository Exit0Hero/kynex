// Makes a backup of the whole code as it is on GitHub's main branch, for Google Drive (D-095).
//   node scripts/backup-code.mjs [folder]      (default: ../kynex-backups)
// Writes two files named with the date and version:
//   kynex-code-...zip       every file of that version, to open or run
//   kynex-history-...bundle main with its full history; restore with: git clone -b backup-main <file> kynex
// Only committed files go in, so .env files and keys never do.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.resolve(process.argv[2] ?? path.join(root, "..", "kynex-backups"));
const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();

mkdirSync(out, { recursive: true });
git("fetch", "-q", "origin");
git("branch", "-f", "backup-main", "origin/main"); // a bundle needs a named branch
const version = git("rev-parse", "--short", "origin/main");
const now = new Date();
const two = (n) => String(n).padStart(2, "0");
const stamp = `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}-${two(now.getHours())}${two(now.getMinutes())}-${version}`;

const zip = path.join(out, `kynex-code-${stamp}.zip`);
const bundle = path.join(out, `kynex-history-${stamp}.bundle`);
git("archive", "--format=zip", "--prefix=kynex/", "-o", zip, "backup-main");
git("bundle", "create", "-q", bundle, "backup-main");
git("bundle", "verify", "-q", bundle);
git("branch", "-D", "-q", "backup-main");

// Google Drive's connector takes at most about 7 MB a file, so the zip is also cut into parts for it. They go in this
// project's .backup-upload folder (ignored by git; delete it after uploading).
// Join again on Windows: copy /b kynex.zip.part1+kynex.zip.part2+... kynex.zip
const parts = path.join(root, ".backup-upload");
rmSync(parts, { recursive: true, force: true });
mkdirSync(parts);
const whole = readFileSync(zip);
const PART = 6_700_000;
const files = [zip, bundle];
for (let i = 0; i * PART < whole.length; i++) {
  const file = path.join(parts, `kynex.zip.part${i + 1}`);
  writeFileSync(file, whole.subarray(i * PART, (i + 1) * PART));
  files.push(file);
}
for (const file of files) {
  const hash = createHash("sha256").update(readFileSync(file)).digest("hex");
  console.log(`${(statSync(file).size / 1048576).toFixed(1)} MB  sha256:${hash}  ${file.replaceAll("\\", "/")}`);
}
