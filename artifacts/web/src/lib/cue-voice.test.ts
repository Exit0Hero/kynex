import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { EXERCISES } from "@kynex/motion";
import { EXERCISES as EXPERIMENTAL } from "@kynex/motion-experimental";
import { clipsFor } from "./voice.ts";

const manifest = JSON.parse(readFileSync(new URL("../../public/voice/manifest.json", import.meta.url), "utf8")) as Record<"en" | "hi", Record<string, string>>;

// Two exercises can word the same mistake differently ("Keep your knee straight" / "Keep the knee straight"),
// so every cue is checked on its own wording, not once per mistake name.
for (const [engine, list] of [["original", EXERCISES], ["experimental", EXPERIMENTAL]] as const)
  test(`every form cue of every exercise has a Fola recording, alone and after "Not complete" (${engine} engine)`, () => {
    for (const e of list)
      for (const f of e.faults)
        for (const lang of ["en", "hi"] as const) {
          const cue = f.cue[lang];
          const redo = lang === "en" ? `Not complete. ${cue}, and do that one again.` : `पूरा नहीं हुआ। ${cue}, और वह फिर से कीजिए।`;
          assert.ok(clipsFor(cue, manifest[lang]), `${lang} ${e.id}/${f.id}: ${cue}`);
          assert.ok(clipsFor(redo, manifest[lang]), `${lang} ${e.id}/${f.id}: ${redo}`);
        }
  });
