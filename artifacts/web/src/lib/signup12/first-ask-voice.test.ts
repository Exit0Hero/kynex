import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { clipsFor } from "../voice.ts";

test("the sign-up's first question has its Fola recording, exactly as the page asks it, in both languages", () => {
  const manifest = JSON.parse(readFileSync(new URL("../../../public/voice/manifest.json", import.meta.url), "utf8")) as Record<"en" | "hi", Record<string, string>>;
  const page = readFileSync(new URL("../../pages/patient/QuestionnaireTwelve.tsx", import.meta.url), "utf8");
  const line = {
    en: ["How would you like to take the assessment?", "You can talk to me, or tap your answers on the screen."],
    hi: ["आप ये assessment कैसे लेना चाहेंगे?", "आप मुझसे बात कर सकते हैं, या स्क्रीन पर जवाब चुन सकते हैं।"],
  };
  for (const lang of ["en", "hi"] as const) {
    for (const part of line[lang]) assert.ok(page.includes(part), `the page still says: ${part}`);
    assert.deepEqual(clipsFor(line[lang].join(" "), manifest[lang]), ["signup.first_ask"]);
  }
});
