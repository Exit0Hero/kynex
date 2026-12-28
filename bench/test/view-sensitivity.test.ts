// The committed view-sensitivity table must match the exercise definitions and the tracker's view gate (regenerate with
// `node bench/camera/view-sensitivity.ts > docs/CAMERA_VIEW_SENSITIVITY.md`).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { sensitivityMarkdown } from "../camera/view-sensitivity.ts";

test("docs/CAMERA_VIEW_SENSITIVITY.md is up to date", () => {
  const committed = readFileSync(new URL("../../docs/CAMERA_VIEW_SENSITIVITY.md", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  assert.equal(committed, sensitivityMarkdown());
});
