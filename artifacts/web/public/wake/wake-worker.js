/*
 * Runs the "Hey Kynex" listener off the main thread, so the screen never stutters. A module worker served by
 * Kynex itself (the app's security policy only runs its own scripts).
 *
 * Page to worker:  {type:"init", keywords}  {type:"audio", samples, rate}  {type:"pause"}  {type:"resume"}  {type:"stop"}
 * Worker to page:  {type:"ready"}  {type:"wake", keyword}  {type:"error", message}  {type:"listeners", count}
 *
 * `keywords` is a list of {label, matches: [{tokens: [...]}], score, threshold} (see src/lib/assistant/wake-keywords.ts).
 */
import { createKeywordSpotter, initKWSModule } from "./kws-module.js";
import { createFreshListeners } from "./wake-fresh.js";

const MODEL = {
  encoder: "encoder-epoch-12-avg-2-chunk-16-left-64.int8.onnx",
  decoder: "decoder-epoch-12-avg-2-chunk-16-left-64.int8.onnx",
  joiner: "joiner-epoch-12-avg-2-chunk-16-left-64.int8.onnx",
  tokens: "tokens.txt",
};

let spotter = null;
let paused = false;
let stopped = false;
// How many listeners are running (fewer on a phone that cannot keep up): told to the page when it changes.
let listeners = 0;
function tellListeners() {
  if (!spotter || spotter.count === listeners) return;
  listeners = spotter.count;
  postMessage({ type: "listeners", count: listeners });
}

async function start(keywords) {
  const M = await initKWSModule();
  const paths = {};
  for (const [role, name] of Object.entries(MODEL)) {
    const res = await fetch(new URL(name, import.meta.url));
    if (!res.ok) throw new Error("Could not load " + name + " (" + res.status + ")");
    M.FS.writeFile("/" + name, new Uint8Array(await res.arrayBuffer()));
    paths[role] = "/" + name;
  }
  if (stopped) return;
  // More than one listener, restarted in turn, so one is always fresh (see wake-fresh.js for why).
  spotter = createFreshListeners(() => createKeywordSpotter(M, { model: paths, keywords }));
  postMessage({ type: "ready" });
  tellListeners();
}

self.onmessage = (e) => {
  const m = e.data;
  try {
    if (m.type === "init") {
      start(m.keywords).catch((err) => postMessage({ type: "error", message: String((err && err.message) || err) }));
    } else if (m.type === "audio") {
      if (!spotter || paused || stopped) return;
      const s = m.samples;
      for (let i = 0; i < s.length; i++) s[i] = s[i] > 1 ? 1 : s[i] < -1 ? -1 : s[i];
      const hits = spotter.processAudio(s, Math.round(m.rate));
      if (hits.length) postMessage({ type: "wake", keyword: hits[0].label });
      tellListeners();
    } else if (m.type === "pause") {
      paused = true;
    } else if (m.type === "resume") {
      if (spotter) spotter.reset();
      paused = false;
    } else if (m.type === "stop") {
      stopped = true;
      if (spotter) spotter.dispose();
      spotter = null;
      self.close();
    }
  } catch (err) {
    postMessage({ type: "error", message: String((err && err.message) || err) });
  }
};
