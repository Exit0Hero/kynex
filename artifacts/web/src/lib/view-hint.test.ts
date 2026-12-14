import { test } from "node:test";
import assert from "node:assert/strict";
import { ViewHint, SHOW_MS, CLEAR_MS } from "./view-hint.ts";

/** Feeds reasons every 33 ms; returns when the hint showed / was spoken. */
function feed(h: ViewHint, from: number, to: number, why: (t: number) => string | null) {
  const out: { t: number; show: string | null; speak: boolean }[] = [];
  for (let t = from; t < to; t += 33) out.push({ t, ...h.update(why(t), t) });
  return out;
}

test("side-on squat with a flickering reason: one hint after the wrong view persists, spoken once", () => {
  const h = new ViewHint();
  // As seen in the app: "needs a front view" alternating with "body points not seen: 26,28" every few hundred ms.
  const r = feed(h, 0, 20000, (t) => (Math.floor(t / 300) % 2 ? "needs a front view" : "body points not seen: 26,28"));
  const firstShow = r.find((x) => x.show)!;
  assert.equal(firstShow.show, "front");
  assert.ok(firstShow.t >= SHOW_MS && firstShow.t < SHOW_MS + 1000, `shown at ${firstShow.t}`);
  assert.equal(r.filter((x) => x.speak).length, 1, "spoken once in a 20 s episode");
  assert.ok(r.slice(r.indexOf(firstShow)).every((x) => x.show === "front"), "no flicker once shown");
});

test("a brief wrong-view moment does not show a hint", () => {
  const h = new ViewHint();
  const r = feed(h, 0, 5000, (t) => (t < 800 ? "needs a front view" : null));
  assert.ok(r.every((x) => !x.show && !x.speak));
});

test("cleared after the person turns; a new episode is spoken again", () => {
  const h = new ViewHint();
  feed(h, 0, 4000, () => "needs a side-on view");
  const turned = feed(h, 4000, 4000 + CLEAR_MS + 500, () => null);
  assert.equal(turned.at(-1)!.show, null);
  const again = feed(h, 8000, 11000, () => "needs a side-on view");
  assert.equal(again.filter((x) => x.speak).length, 1);
  assert.equal(again.at(-1)!.show, "side");
});

test("other reasons never produce a view hint", () => {
  const h = new ViewHint();
  const r = feed(h, 0, 10000, () => "body points not seen: 26,28");
  assert.ok(r.every((x) => !x.show));
});
