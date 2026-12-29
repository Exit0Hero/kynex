import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { APPROVED_SCREENS } from "./approved-screens.ts";

/** Fails when an approved screen disappears from the app. See approved-screens.ts before changing anything here. */
const at = (file: string) => new URL(`./${file}`, import.meta.url);

describe("every approved screen is still in the app", () => {
  for (const { screen, in: files, forkPending } of APPROVED_SCREENS) {
    test(screen, forkPending ? { todo: forkPending } : {}, () => {
      for (const [file, parts] of Object.entries(files)) {
        assert.ok(existsSync(at(file)), `"${screen}": ${file} is gone`);
        const code = readFileSync(at(file), "utf8");
        for (const part of parts) assert.ok(code.includes(part), `"${screen}": ${file} no longer has ${JSON.stringify(part)}. Ask the project head before removing an approved screen.`);
      }
    });
  }
});
