import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

/**
 * Words that must never be in what a patient reads or hears.
 * The Hindi word for a repetition is written the same as the word for rape (Kynex Dev 1.0 and the user, 28 Dec 2026): Kynex says
 * "बार" or rewords the sentence. "थेरेपी" (therapy) contains the same letters inside a word and is fine, so only the word on its own
 * is caught (the letters at the start of a word, also inside longer forms such as the plural).
 * The word is spelled here with character codes so this file does not contain it.
 */
const BANNED = new RegExp(`(^|[^\\u0900-\\u097F])${"\u0930\u0947\u092A"}`, "u");
const repo = fileURLToPath(new URL("../../../", import.meta.url));
const PLACES = ["artifacts/web/src", "artifacts/api-server/src", "artifacts/api-server/seed", "lib/motion/src", "lib/motion-experimental/src"];
const TEXT = /\.(ts|tsx|json|csv|md)$/;

function* files(dir: string): Generator<string> {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* files(path);
    else if (TEXT.test(name)) yield path;
  }
}

test("the Hindi word that also means rape is in no patient text, on screen or spoken", () => {
  const found: string[] = [];
  for (const place of PLACES)
    for (const path of files(join(repo, place))) {
      readFileSync(path, "utf8")
        .split("\n")
        .forEach((line, i) => {
          if (BANNED.test(line)) found.push(`${path.slice(repo.length)}:${i + 1}`);
        });
    }
  assert.deepEqual(found, [], `use "बार" or reword: ${found.join(", ")}`);
});
