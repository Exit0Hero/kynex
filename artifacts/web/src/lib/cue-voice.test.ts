import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { EXERCISES } from "@kynex/motion";
import { AWAITING_CLIPS, EXERCISES as EXPERIMENTAL, NEAR_MISS, NEAR_MISS_TIP, placeText, RANGE_AGAIN, RANGE_FIRST, RANGE_NOW_COUNT, RANGE_OTHER_SIDE } from "@kynex/motion-experimental";
import { clipsFor } from "./voice.ts";

const manifest = JSON.parse(readFileSync(new URL("../../public/voice/manifest.json", import.meta.url), "utf8")) as Record<"en" | "hi", Record<string, string>>;

// Since 18 Dec 2026 a fault cue is said as a small tip after a rep that counts (never as a reason a rep did not).
// Two exercises can word the same mistake differently ("Keep your knee straight" / "Keep the knee straight"),
// so every cue is checked on its own wording, not once per mistake name.
for (const [engine, list] of [["original", EXERCISES], ["experimental", EXPERIMENTAL]] as const)
  test(`every form cue of every exercise has a Fola recording, alone and after "That one counts. One small tip:" (${engine} engine)`, () => {
    for (const e of list)
      for (const f of e.faults)
        for (const lang of ["en", "hi"] as const) {
          const cue = f.cue[lang];
          const redo = lang === "en" ? `That one counts. One small tip: ${cue}` : `यह गिना गया। एक छोटी सी बात: ${cue}`;
          // A tip that is written but not recorded yet is on the coach's AWAITING_CLIPS list: the coach does not say it
          // (the card still shows it). It must come off the list the moment its clip exists, so the list cannot go stale.
          if (AWAITING_CLIPS.has(f.cue.en)) {
            assert.equal(clipsFor(cue, manifest[lang]), null, `${lang} ${e.id}/${f.id}: recorded now, take it off AWAITING_CLIPS: ${cue}`);
            continue;
          }
          assert.ok(clipsFor(cue, manifest[lang]), `${lang} ${e.id}/${f.id}: ${cue}`);
          assert.ok(clipsFor(redo, manifest[lang]), `${lang} ${e.id}/${f.id}: ${redo}`);
        }
  });

// First-rep range and the near-miss tip (28 Dec 2026). Every line the coach can choose has a Fola recording; a line still
// waiting for its recording is on AWAITING_CLIPS and is not chosen. The two must agree, in both directions.
test("the coach's first-rep and near-miss lines: recorded, or on the waiting list, never both and never neither", () => {
  // "In the right place" reasons that are not about the picture's edges (28 Dec 2026): the same rule.
  const place = (["too-far", "turn-side", "face-camera", "get-in-position", "hold-still"] as const).map((r) => placeText(r, null));
  for (const line of [NEAR_MISS_TIP, RANGE_FIRST, RANGE_OTHER_SIDE, RANGE_NOW_COUNT, RANGE_AGAIN, ...place])
    for (const lang of ["en", "hi"] as const) {
      const has = clipsFor(line[lang], manifest[lang]) !== null;
      assert.equal(has, !AWAITING_CLIPS.has(line.en), `${lang}: ${line[lang]} (${has ? "has a clip: take it off AWAITING_CLIPS" : "no clip: it must be on AWAITING_CLIPS"})`);
    }
  for (const lang of ["en", "hi"] as const) {
    assert.ok(clipsFor(NEAR_MISS[lang], manifest[lang]), "the near-miss line itself is recorded");
    if (!AWAITING_CLIPS.has(NEAR_MISS_TIP.en)) assert.ok(clipsFor(`${NEAR_MISS[lang]} ${NEAR_MISS_TIP[lang]}`, manifest[lang]));
  }
});
