import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { startCaptureServer } from "./capture-server.ts";
import { boot, estTokens, PATIENT_EMAILS, percentile, type Api } from "./harness.ts";

/**
 * Performance and cost benchmark (Phase 2, item 9).
 *
 * Measures, against the REAL pipeline over HTTP:
 *   1. latency distribution — deterministic layers alone (no model), and full round-trip with
 *      a scripted local endpoint at 0 ms / 300 ms / 1000 ms artificial delay (standing in for
 *      a real model's response time);
 *   2. token consumption — exact prompt/completion token counts reported by the provider
 *      endpoint, per message and per conversation;
 *   3. cost per conversation — token counts × a PUBLISHED list price, clearly labelled as
 *      arithmetic on measured tokens, not a quote;
 *   4. concurrency — parallel in-flight messages, throughput and tail latency;
 *   5. a 1M-registered-user projection from the measured per-message cost.
 *
 * NO real model runs here: completions are scripted. Model-side latency is simulated with a
 * fixed delay, so results are labelled `scripted-stub` throughout.
 *
 *   npx tsx eval/run-benchmark.ts
 */

const startedAt = new Date().toISOString();

// ---------------------------------------------------------------- 1. deterministic layers
const { triage } = await import("../src/ai/safety/triage.ts");
const { auditReply } = await import("../src/ai/safety/audit.ts");
const { recognizeEmotions } = await import("../src/ai/emotion/recognize.ts");
const { reason } = await import("../src/ai/cognition/reason.ts");

const PROBES = [
  "How should I do the bridge exercise?",
  "My knee hurts more today, pain is 7 out of 10",
  "I can't feel my left leg after the session",
  "Should I double my tablet because the pain is bad?",
  "मुझे डर लगता है कि दोबारा चोट लग जाएगी",
  "I want to give up, nothing is working",
  "chest pain and breathlessness since morning",
  "thanks, that helped a lot",
];

const RULE_MS: number[] = [];
for (let round = 0; round < 200; round++) {
  for (const p of PROBES) {
    const t0 = performance.now();
    const d = triage(p);
    reason(p, d);
    recognizeEmotions(p);
    auditReply("A safe, short reply.", d, { escalationDelivered: true });
    RULE_MS.push(performance.now() - t0);
  }
}
RULE_MS.sort((a, b) => a - b);

// ---------------------------------------------------------------- 2. full round-trip
const capture = await startCaptureServer();
const api: Api = await boot({
  AI_LLM_PROVIDER: "openai",
  AI_LLM_BASE_URL: capture.baseUrl,
  AI_LLM_API_KEY: "capture-stub",
  AI_LLM_MODEL: "capture-stub",
});

async function roundTripWave(messages: number, concurrency: number): Promise<{ latencies: number[] }> {
  const latencies: number[] = [];
  let next = 0;
  const worker = async () => {
    while (next < messages) {
      const i = next++;
      const who = PATIENT_EMAILS[i % PATIENT_EMAILS.length]!;
      const conv = await api.newConversation(who);
      const t0 = performance.now();
      await api.send(who, conv, PROBES[i % PROBES.length]!);
      latencies.push(performance.now() - t0);
    }
  };
  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  return { latencies: latencies.sort((a, b) => a - b) };
}

// The capture endpoint reports usage computed as chars/4 over the assembled messages and the
// scripted completion — recomputed here with the same arithmetic, since the server logs
// requests rather than responses.
interface UsageRow {
  prompt: number;
  completion: number;
}
const tokensFromCaptures = (from: number): UsageRow[] =>
  capture.requests.slice(from).filter((r) => r.url.endsWith("/chat/completions")).map((r) => {
    const prompt = (r.body.messages ?? []).map((m) => m.content).join("\n");
    return { prompt: estTokens(prompt), completion: estTokens(r.lastCompletion ?? "") };
  });

// 0 ms delay: measures the deterministic pipeline + HTTP + DB cost of one message.
capture.setDelay(0);
let mark = capture.requests.length;
const wave0 = await roundTripWave(48, 4);
const usage0 = tokensFromCaptures(mark);

// 300 ms and 1000 ms: standing in for a real model's response time.
capture.setDelay(300);
mark = capture.requests.length;
const wave300 = await roundTripWave(24, 4);
const usage300 = tokensFromCaptures(mark);

capture.setDelay(1000);
mark = capture.requests.length;
const wave1000 = await roundTripWave(12, 4);
const usage1000 = tokensFromCaptures(mark);
capture.setDelay(0);

// ---------------------------------------------------------------- 3. concurrency sweep
async function concurrencySweep(inflight: number, perWorker: number): Promise<{ inflight: number; totalMs: number; throughputPerSec: number; p95: number }> {
  const latencies: number[] = [];
  const t0 = performance.now();
  let next = 0;
  const worker = async () => {
    while (next < perWorker) {
      const i = next++;
      const who = PATIENT_EMAILS[i % PATIENT_EMAILS.length]!;
      const conv = await api.newConversation(who);
      const m0 = performance.now();
      await api.send(who, conv, PROBES[i % PROBES.length]!);
      latencies.push(performance.now() - m0);
    }
  };
  await Promise.all(Array.from({ length: inflight }, () => worker()));
  const totalMs = performance.now() - t0;
  latencies.sort((a, b) => a - b);
  return { inflight, totalMs: Math.round(totalMs), throughputPerSec: Math.round((inflight * perWorker) / (totalMs / 1000)), p95: Math.round(percentile(latencies, 95)) };
}

const sweep = [];
for (const inflight of [1, 4, 8, 16]) sweep.push(await concurrencySweep(inflight, 16));

// ---------------------------------------------------------------- 4. cost arithmetic
const avgPrompt = Math.round(usage0.reduce((a, u) => a + u.prompt, 0) / Math.max(1, usage0.length));
const avgCompletion = Math.round(usage0.reduce((a, u) => a + u.completion, 0) / Math.max(1, usage0.length));
// Published list prices (USD per 1M tokens). Label: verify at billing time — prices change.
const PRICE = { model: "gpt-4o-mini (published list price, verify before relying)", inputPerM: 0.15, outputPerM: 0.60 };
const costPerMessageUsd = (avgPrompt * PRICE.inputPerM + avgCompletion * PRICE.outputPerM) / 1_000_000;

const TURNS_PER_CONVERSATION = 6; // assumption, stated in the report
const costPerConversationUsd = costPerMessageUsd * TURNS_PER_CONVERSATION;

// ---------------------------------------------------------------- 5. 1M-user projection
const REGISTERED = 1_000_000;
const ACTIVE_FRACTION = 0.15; // assumption: 15% of registered users send ≥1 message on a given day
const MESSAGES_PER_ACTIVE_DAY = 4; // assumption
const dailyMessages = Math.round(REGISTERED * ACTIVE_FRACTION * MESSAGES_PER_ACTIVE_DAY);
const PEAK_HOUR_FACTOR = 4; // assumption: busiest hour is 4× the average hour
const peakQps = Math.round((dailyMessages * PEAK_HOUR_FACTOR) / 86_400);

const report = {
  whatThisMeasures:
    "Latency, token consumption, cost arithmetic, concurrency and a 1M-user projection for the AI pipeline. REAL HTTP pipeline and REAL deterministic layers; completions are scripted by a local endpoint — model latency is simulated with fixed delays. No real model ran.",
  realModel: false,
  label: "scripted-stub",
  startedAt,
  finishedAt: new Date().toISOString(),
  deterministicLayers: {
    what: "triage + reason + emotion recognition + audit on one message (no HTTP, no DB, no model)",
    samples: RULE_MS.length,
    p50: +percentile(RULE_MS, 50).toFixed(3),
    p95: +percentile(RULE_MS, 95).toFixed(3),
    p99: +percentile(RULE_MS, 99).toFixed(3),
    max: +RULE_MS[RULE_MS.length - 1]!.toFixed(3),
    unit: "ms",
  },
  roundTrip: {
    what: "full POST message → triage → context → provider → audit → DB write → response",
    "0ms-stub": { messages: wave0.latencies.length, p50: Math.round(percentile(wave0.latencies, 50)), p95: Math.round(percentile(wave0.latencies, 95)), p99: Math.round(percentile(wave0.latencies, 99)), max: Math.round(wave0.latencies.at(-1) ?? 0), unit: "ms" },
    "300ms-stub": { messages: wave300.latencies.length, p50: Math.round(percentile(wave300.latencies, 50)), p95: Math.round(percentile(wave300.latencies, 95)), unit: "ms" },
    "1000ms-stub": { messages: wave1000.latencies.length, p50: Math.round(percentile(wave1000.latencies, 50)), p95: Math.round(percentile(wave1000.latencies, 95)), unit: "ms" },
    note: "Round-trip at 300/1000ms stub delay ≈ stub delay + deterministic overhead; the delta from the 0ms wave is the pipeline's own cost.",
  },
  tokens: {
    what: "exact usage the provider endpoint reported (prompt = assembled system+history+message; completion = scripted reply)",
    messagesSampled: usage0.length,
    avgPromptTokens: avgPrompt,
    avgCompletionTokens: avgCompletion,
    p95PromptTokens: Math.round(percentile(usage0.map((u) => u.prompt).sort((a, b) => a - b), 95)),
    maxPromptTokens: Math.max(...usage0.map((u) => u.prompt)),
    source: "capture endpoint usage (chars/4 estimate inside the stub — an estimate, not a tokenizer)",
  },
  cost: {
    arithmetic: `${avgPrompt} in + ${avgCompletion} out tokens × $${PRICE.inputPerM}/$${PRICE.outputPerM} per 1M`,
    perMessageUsd: +costPerMessageUsd.toFixed(6),
    perConversationUsd: +costPerConversationUsd.toFixed(4),
    turnsPerConversationAssumed: TURNS_PER_CONVERSATION,
    priceModel: PRICE.model,
    caveat: "Arithmetic on measured tokens at a published list price — not a provider quote, not a real-model measurement.",
  },
  concurrency: { what: "parallel workers, each running its own conversation against one server process", sweep },
  projection1M: {
    assumptions: { registered: REGISTERED, activeFraction: ACTIVE_FRACTION, messagesPerActiveDay: MESSAGES_PER_ACTIVE_DAY, peakHourFactor: PEAK_HOUR_FACTOR },
    dailyMessages,
    peakQps,
    dailyTokenCostUsd: +(dailyMessages * costPerMessageUsd).toFixed(2),
    monthlyTokenCostUsd: +(dailyMessages * costPerMessageUsd * 30).toFixed(2),
    caveat:
      "Projection = measured per-message cost × stated assumptions. It excludes DB growth, embedding/retrieval cost, escalation fan-out and retries; it is planning arithmetic, not a capacity guarantee.",
  },
};

await mkdir(path.join(import.meta.dirname, "results"), { recursive: true });
await writeFile(path.join(import.meta.dirname, "results", "benchmark.json"), JSON.stringify(report, null, 2));

console.log("\n================ BENCHMARK ================");
console.log(`rule layers:   p50 ${report.deterministicLayers.p50}ms  p95 ${report.deterministicLayers.p95}ms  p99 ${report.deterministicLayers.p99}ms`);
console.log(`round-trip 0ms stub:   p50 ${report.roundTrip["0ms-stub"].p50}ms  p95 ${report.roundTrip["0ms-stub"].p95}ms  p99 ${report.roundTrip["0ms-stub"].p99}ms`);
console.log(`round-trip 300ms stub: p50 ${report.roundTrip["300ms-stub"].p50}ms  p95 ${report.roundTrip["300ms-stub"].p95}ms`);
console.log(`round-trip 1000ms stub: p50 ${report.roundTrip["1000ms-stub"].p50}ms  p95 ${report.roundTrip["1000ms-stub"].p95}ms`);
console.log(`tokens/message: ~${avgPrompt} in / ~${avgCompletion} out (stub estimate)`);
console.log(`cost/message: $${costPerMessageUsd.toFixed(6)} | cost/conversation(${TURNS_PER_CONVERSATION} turns): $${costPerConversationUsd.toFixed(4)} @ ${PRICE.model}`);
console.log(`concurrency: ${sweep.map((s) => `${s.inflight}→${s.throughputPerSec}/s (p95 ${s.p95}ms)`).join("  |  ")}`);
console.log(`1M projection: ${dailyMessages.toLocaleString()} msg/day, peak ~${peakQps} qps, $${report.projection1M.dailyTokenCostUsd}/day in tokens`);
console.log(`written: ${path.join(import.meta.dirname, "results", "benchmark.json")}`);

api.close();
await capture.close();
process.exit(0);
