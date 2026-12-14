import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { framingText } from "@kynex/motion-experimental";
import { clipsFor } from "./voice.ts";

const manifest = JSON.parse(readFileSync(new URL("../../public/voice/manifest.json", import.meta.url), "utf8")) as Record<"en" | "hi", Record<string, string>>;
/** One landmark per body part the camera guidance can name: head, shoulders, hips, knees, feet. */
const PARTS = [0, 11, 23, 25, 27];
type Issue = Parameters<typeof framingText>[0];

test("every camera position message has a Fola recording, for every mix of body parts, in both languages", () => {
  const edges: Issue["edges"][] = [["top"], ["bottom"], ["left"], ["right"], ["top", "bottom"], ["left", "right"]];
  for (let mask = 1; mask < 1 << PARTS.length; mask++) {
    const missing = PARTS.filter((_, i) => mask & (1 << i));
    for (const e of edges)
      for (const view of ["front", "side"] as const) {
        const line = framingText({ missing, edges: e, view });
        for (const lang of ["en", "hi"] as const) assert.ok(clipsFor(line[lang], manifest[lang]), `${lang}: ${line[lang]}`);
      }
  }
});
