import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { after, before, describe, test } from "node:test";
import { WAKE_ENTRIES } from "./wake-keywords.ts";

/**
 * "Hey Kynex" / "Hi Kynex" listener (17 Dec 2026). The sentences below run through the REAL listening code and model
 * in public/wake, the same way the browser worker runs them. They use computer voices, so they prove the wiring and
 * keep the words from being broken; they do not prove it works for real voices or accents (that needs a phone and a
 * person).
 */
const wake = new URL("../../../public/wake/", import.meta.url);
const bytes = (name: string) => readFileSync(new URL(name, wake));

const MODEL = {
  encoder: "encoder-epoch-12-avg-2-chunk-16-left-64.int8.onnx",
  decoder: "decoder-epoch-12-avg-2-chunk-16-left-64.int8.onnx",
  joiner: "joiner-epoch-12-avg-2-chunk-16-left-64.int8.onnx",
  tokens: "tokens.txt",
};

interface Spotter {
  processAudio(samples: Float32Array, rate: number): Array<{ label: string }>;
  reset(): void;
  dispose(): void;
}

/** 16-bit mono PCM wav to samples between -1 and 1. */
function readWav(url: URL): { rate: number; samples: Float32Array } {
  const b = readFileSync(url);
  const rate = b.readUInt32LE(24);
  let at = 12;
  while (at + 8 <= b.length && b.toString("ascii", at, at + 4) !== "data") at += 8 + b.readUInt32LE(at + 4);
  const length = Math.floor(Math.min(b.readUInt32LE(at + 4), b.length - at - 8) / 2);
  const samples = new Float32Array(length);
  for (let i = 0; i < length; i++) samples[i] = b.readInt16LE(at + 8 + i * 2) / 32768;
  return { rate, samples };
}

describe("wake word: the words and the files", () => {
  test("every piece of every wake word is a piece the model knows", () => {
    const known = new Set(
      bytes(MODEL.tokens)
        .toString("utf8")
        .split("\n")
        .map((l) => l.split(" ")[0]),
    );
    for (const entry of WAKE_ENTRIES) for (const m of entry.matches) for (const piece of m.tokens) assert.ok(known.has(piece), `${piece} for ${entry.label}`);
  });

  test("both wake words are there", () => {
    assert.deepEqual(WAKE_ENTRIES.map((e) => e.label).sort(), ["hey", "hi"]);
    for (const e of WAKE_ENTRIES) assert.ok(e.matches.length >= 3, `${e.label} has several spellings`);
  });

  test("the files the browser loads are all there", () => {
    const names = readdirSync(wake);
    for (const f of ["kws-module.js", "kws.wasm", "wake-worker.js", "wake-fresh.js", "tokens.txt", "NOTICE.txt", "LICENSE-sherpa-onnx.txt", "LICENSE-sherpaw.txt", ...Object.values(MODEL)])
      assert.ok(names.includes(f), f);
  });

  test("the worker asks for exactly what the listener file offers, and the model files it loads exist", () => {
    const worker = bytes("wake-worker.js").toString("utf8");
    assert.match(worker, /import \{ createKeywordSpotter, initKWSModule \} from "\.\/kws-module\.js"/);
    for (const name of Object.values(MODEL)) assert.ok(worker.includes(`"${name}"`), name);
    assert.match(bytes("kws-module.js").toString("utf8"), /export \{ createKeywordSpotter, initKWSModule \};/);
    assert.match(readFileSync(new URL("./wake.ts", import.meta.url), "utf8"), /new Worker\(`\$\{this\.base\}wake-worker\.js`, \{ type: "module" \}\)/);
    // The app's listener is the fresh set (22 Dec 2026), not one listener left running.
    assert.match(worker, /import \{ createFreshListeners \} from "\.\/wake-fresh\.js"/);
    assert.match(worker, /spotter = createFreshListeners\(\(\) => createKeywordSpotter\(M, \{ model: paths, keywords \}\)\)/);
  });

  test("the listener makes no network requests of its own", () => {
    const glue = bytes("kws-module.js").toString("utf8");
    assert.doesNotMatch(glue, /https?:\/\//);
    assert.doesNotMatch(glue, /\bWebSocket\b|sendBeacon/);
    // The part that keeps it fresh only passes sound between listeners on the phone.
    assert.doesNotMatch(bytes("wake-fresh.js").toString("utf8"), /fetch\(|\bWebSocket\b|XMLHttpRequest|sendBeacon|import\(/);
  });
});

describe("wake word: listening to spoken sentences with the real model", () => {
  // One listener for all sentences (loading the model takes a moment).
  let spotter: Spotter;
  before(async () => {
    const { createKeywordSpotter, initKWSModule } = (await import(new URL("kws-module.js", wake).href)) as {
      createKeywordSpotter(m: unknown, c: unknown): Spotter;
      initKWSModule(): Promise<{ FS: { writeFile(p: string, d: Uint8Array): void } }>;
    };
    const M = await initKWSModule();
    const paths: Record<string, string> = {};
    for (const [role, name] of Object.entries(MODEL)) {
      M.FS.writeFile(`/${name}`, new Uint8Array(bytes(name)));
      paths[role] = `/${name}`;
    }
    spotter = createKeywordSpotter(M, { model: paths, keywords: WAKE_ENTRIES });
  });
  after(() => spotter?.dispose());

  /** Plays a sentence in as the microphone would give it: small blocks, then a second of quiet. */
  function hears(file: string): string[] {
    spotter.reset();
    const { rate, samples } = readWav(new URL(`./wake-samples/${file}`, import.meta.url));
    const heard: string[] = [];
    const block = Math.round(rate * 0.2);
    for (let i = 0; i < samples.length; i += block) heard.push(...spotter.processAudio(samples.slice(i, i + block), rate).map((h) => h.label));
    heard.push(...spotter.processAudio(new Float32Array(rate), rate).map((h) => h.label));
    return heard;
  }

  const spoken = readdirSync(new URL("./wake-samples/", import.meta.url)).filter((f) => f.endsWith(".wav"));
  for (const file of spoken.filter((f) => /^h(ey|i)-kynex/.test(f))) {
    test(`hears its name: ${file}`, () => {
      const heard = hears(file);
      assert.ok(heard.length > 0, "did not wake");
      const word = file.startsWith("hi-") ? "hi" : "hey";
      assert.ok(heard.every((h) => h === word), `woke as ${heard.join(", ")}`);
    });
  }
  for (const file of spoken.filter((f) => f.startsWith("other-"))) {
    test(`stays asleep for other words: ${file}`, () => {
      assert.deepEqual(hears(file), []);
    });
  }

  test("a restart forgets what was heard before it", () => {
    // Half of "Hey Kynex", then a restart, then the other half: it must not wake.
    const { rate, samples } = readWav(new URL("./wake-samples/hey-kynex-a.wav", import.meta.url));
    spotter.reset();
    const half = Math.floor(samples.length / 2);
    assert.deepEqual(spotter.processAudio(samples.slice(0, half), rate), []);
    spotter.reset();
    assert.deepEqual(spotter.processAudio(samples.slice(half), rate), []);
    spotter.processAudio(new Float32Array(rate), rate);
  });
});

/**
 * 22 Dec 2026: the project head reported that "Hey Kynex" was not being triggered. One cause: a listener left
 * running (as it is in the app, for minutes at a time) misses phrases that a just-started one hears, and every test
 * above starts it afresh. These run the way the app does: sound in the worklet's small blocks, a long quiet stretch
 * first, and the same "keep it fresh" code the worker uses (public/wake/wake-fresh.js).
 */
describe("wake word: left running, as it is in the app", () => {
  interface Fresh extends Spotter {
    readonly count: number;
  }
  let make: () => Spotter;
  let createFreshListeners: (make: () => Spotter, count?: number, seconds?: number, clock?: () => number) => Fresh;
  let LISTENERS = 0;
  before(async () => {
    const kws = (await import(new URL("kws-module.js", wake).href)) as {
      createKeywordSpotter(m: unknown, c: unknown): Spotter;
      initKWSModule(): Promise<{ FS: { writeFile(p: string, d: Uint8Array): void } }>;
    };
    ({ createFreshListeners, LISTENERS } = (await import(new URL("wake-fresh.js", wake).href)) as { createFreshListeners: typeof createFreshListeners; LISTENERS: number });
    const M = await kws.initKWSModule();
    const paths: Record<string, string> = {};
    for (const [role, name] of Object.entries(MODEL)) {
      M.FS.writeFile(`/${name}`, new Uint8Array(bytes(name)));
      paths[role] = `/${name}`;
    }
    make = () => kws.createKeywordSpotter(M, { model: paths, keywords: WAKE_ENTRIES });
  });

  const spoken = readdirSync(new URL("./wake-samples/", import.meta.url)).filter((f) => f.endsWith(".wav"));
  /** `quiet` seconds of silence, then the sentence, in blocks of 2048 samples like the phone's microphone gives. */
  function hearsAfterQuiet(listener: Spotter, file: string, quiet: number): boolean {
    const { rate, samples } = readWav(new URL(`./wake-samples/${file}`, import.meta.url));
    listener.reset();
    const all = new Float32Array(quiet * rate + samples.length + rate);
    all.set(samples, quiet * rate);
    let heard = false;
    for (let i = 0; i < all.length; i += 2048) if (listener.processAudio(all.slice(i, i + 2048), rate).length) heard = true;
    return heard;
  }

  test("after a quiet stretch it still hears its name", () => {
    // 13 seconds of quiet first: every listener in the set has been restarted at least twice by then.
    const names = spoken.filter((f) => /^h(ey|i)-kynex/.test(f));
    const fresh = createFreshListeners(make);
    const missed = names.filter((file) => !hearsAfterQuiet(fresh, file, 13));
    fresh.dispose();
    // Measured on 22 Dec 2026: all 11 are heard (one listener left running misses 1 to 5 of them, depending on
    // how long the quiet was). One miss is allowed so that a small change in timing does not fail the check.
    assert.ok(missed.length <= 1, `missed ${missed.join(", ")}`);
  });

  test("left running, it still stays asleep for other words", () => {
    const fresh = createFreshListeners(make);
    for (const file of spoken.filter((f) => f.startsWith("other-"))) assert.equal(hearsAfterQuiet(fresh, file, 3), false, file);
    fresh.dispose();
  });

  test("a phone that cannot keep up is given fewer listeners, never none, and gets them back", () => {
    // A pretend clock: `cost` is how long the phone seems to take over one block (a block is 43 thousandths of a second).
    let now = 0;
    let cost = 100;
    // The rule is about time only, so stand-in listeners that hear nothing are enough (and keep the check quick).
    const standIn = (): Spotter => ({ processAudio: () => [], reset() {}, dispose() {} });
    const set = createFreshListeners(standIn, LISTENERS, 6, () => (now += cost / 2));
    assert.equal(set.count, LISTENERS);
    const run = (blocks: number) => {
      for (let i = 0; i < blocks; i++) set.processAudio(new Float32Array(2048), 48000);
    };
    // Steadily slower than real time: listeners go, one at a time, down to one.
    run(1500);
    assert.equal(set.count, 1);
    // Easy going again for a few minutes: they come back.
    cost = 1;
    run(6000);
    assert.equal(set.count, LISTENERS);
    // One long hiccup (the phone was busy for two seconds) loses nothing.
    cost = 2000;
    run(1);
    cost = 1;
    run(300);
    assert.equal(set.count, LISTENERS);
    set.dispose();
  });
});
