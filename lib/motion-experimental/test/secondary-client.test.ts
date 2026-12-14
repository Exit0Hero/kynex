import assert from "node:assert/strict";
import { test } from "node:test";
import { SecondaryClient, type FromSecondary, type SecondaryTransport, type ToSecondary } from "../src/secondary/client.ts";

/** Fake worker + manual clock. */
function rig(opts: { failLoad?: boolean } = {}) {
  const timers: { at: number; fn: () => void; id: number }[] = [];
  let now = 0, tid = 0;
  const workers: { sent: ToSecondary[]; cb: (m: FromSecondary) => void; terminated: boolean; loads: number }[] = [];
  const make = (): SecondaryTransport => {
    const w = { sent: [] as ToSecondary[], cb: (_: FromSecondary) => {}, terminated: false, loads: 0 };
    workers.push(w);
    return {
      post: (m) => { w.sent.push(m); if (m.type === "load") { w.loads++; queueMicrotask(() => w.cb(opts.failLoad ? { type: "load-error", kind: m.kind, session: m.session, message: "boom" } : { type: "loaded", kind: m.kind, session: m.session, loadMs: 5, backend: "fake" })); } },
      onMessage: (cb) => { w.cb = cb; },
      terminate: () => { w.terminated = true; },
    };
  };
  const client = new SecondaryClient(make, {
    timeoutMs: 100, hardTimeoutMs: 1000,
    setTimer: (fn, ms) => { const id = ++tid; timers.push({ at: now + ms, fn, id }); return id; },
    clearTimer: (h) => { const i = timers.findIndex((x) => x.id === h); if (i >= 0) timers.splice(i, 1); },
  });
  const advance = (ms: number) => { now += ms; for (;;) { const due = timers.filter((x) => x.at <= now).sort((a, b) => a.at - b.at)[0]; if (!due) break; timers.splice(timers.indexOf(due), 1); due.fn(); } };
  const reply = (w: (typeof workers)[number], over: Partial<FromSecondary> = {}) => {
    const last = [...w.sent].reverse().find((m) => m.type === "infer") as Extract<ToSecondary, { type: "infer" }>;
    w.cb({ type: "result", kind: last.kind, id: last.id, session: last.session, t: last.t, inferMs: 12, width: 640, height: 480, keypoints: new Float32Array(51), ...over } as FromSecondary);
  };
  return { client, workers, advance, reply };
}
const img = () => { const o = { closed: false, close() { o.closed = true; } }; return o; };

test("loads once and reuses the model; concurrent loads share one request", async () => {
  const { client, workers, reply } = rig();
  client.begin();
  const [a, b] = await Promise.all([client.load("movenet-lightning"), client.load("movenet-lightning")]);
  assert.ok(a.ok && b.ok);
  for (let k = 0; k < 3; k++) { const p = client.infer("movenet-lightning", k, img())!; reply(workers[0]!); assert.equal((await p).status, "ok"); }
  assert.equal(workers.length, 1);
  assert.equal(workers[0]!.loads, 1);
});

test("no overlapping requests: busy returns null and releases the image", async () => {
  const { client, workers, reply } = rig();
  client.begin(); await client.load("movenet-lightning");
  const p = client.infer("movenet-lightning", 1, img())!;
  const i2 = img();
  assert.equal(client.infer("movenet-lightning", 2, i2), null);
  assert.ok(i2.closed);
  reply(workers[0]!);
  assert.equal((await p).status, "ok");
  assert.equal(client.stats.busyRejects, 1);
});

test("timeout resolves, keeps the client busy until the late reply, which is discarded", async () => {
  const { client, workers, advance, reply } = rig();
  client.begin(); await client.load("movenet-lightning");
  const p = client.infer("movenet-lightning", 1, img())!;
  advance(150);
  assert.equal((await p).status, "timeout");
  assert.ok(client.busy, "still busy: the worker is still computing");
  assert.equal(client.infer("movenet-lightning", 2, img()), null);
  reply(workers[0]!);
  assert.ok(!client.busy);
  assert.equal(client.stats.lateDiscarded, 1);
});

test("hung worker: terminated after the hard limit, recreated on the next load", async () => {
  const { client, workers, advance } = rig();
  client.begin(); await client.load("movenet-lightning");
  void client.infer("movenet-lightning", 1, img());
  advance(1100);
  assert.ok(workers[0]!.terminated);
  assert.ok(!client.busy);
  assert.ok(!client.isReady("movenet-lightning"));
  assert.ok((await client.load("movenet-lightning")).ok);
  assert.equal(workers.length, 2);
});

test("replies from another request or session are discarded", async () => {
  const { client, workers, reply } = rig();
  client.begin(); await client.load("movenet-lightning");
  const p = client.infer("movenet-lightning", 1, img())!;
  reply(workers[0]!, { id: 999 });
  reply(workers[0]!, { session: 42 });
  assert.ok(client.busy);
  reply(workers[0]!);
  assert.equal((await p).status, "ok");
  assert.equal(client.stats.foreignDiscarded, 2);
});

test("end() terminates the worker and settles a pending request; a new session starts clean", async () => {
  const { client, workers } = rig();
  const s1 = client.begin(); await client.load("movenet-lightning");
  const p = client.infer("movenet-lightning", 1, img())!;
  const s2 = client.begin();
  assert.notEqual(s1, s2);
  assert.equal((await p).status, "ended");
  assert.ok(workers[0]!.terminated);
  assert.equal((await client.infer("movenet-lightning", 2, img()))!.status, "not-loaded");
});

test("load failure resolves ok:false (never throws) and can be retried", async () => {
  const { client } = rig({ failLoad: true });
  client.begin();
  const r = await client.load("movenet-lightning");
  assert.equal(r.ok, false);
  assert.equal(r.message, "boom");
  assert.equal((await client.load("movenet-lightning")).ok, false);
});
