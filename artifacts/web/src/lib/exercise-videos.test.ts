import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { describe, test } from "node:test";
import { getExercise, getVideoExercise, VIDEO_EXERCISES } from "@kynex/motion";
import { CAMERA_VIDEOS, hasVideo, STARTER_VIDEOS, videoSrc } from "./exercise-videos.ts";

/**
 * The exercise videos (15 Dec 2026): every exercise with a video has its English and Hindi file and its picture, the
 * Hindi one plays when the app is in Hindi, and the ten starters keep their camera counting.
 */
const pub = (p: string) => new URL(`../../public${p}`, import.meta.url);
const all = [...VIDEO_EXERCISES.map((e) => e.id), ...CAMERA_VIDEOS, ...STARTER_VIDEOS];

describe("exercise videos", () => {
  test("all 25 exercises have an English and a Hindi video and a picture, each a light file", () => {
    assert.equal(all.length, 25);
    for (const id of all) {
      assert.ok(hasVideo(id), id);
      for (const src of [videoSrc(id, "en"), videoSrc(id, "hi"), `/art/ex/${id}.jpg`]) {
        assert.ok(existsSync(pub(src)), `missing ${src}`);
        assert.ok(statSync(pub(src)).size < 6_000_000, `${src} is too big for phones`);
      }
    }
  });

  test("the Hindi video is chosen by the app's language", () => {
    assert.equal(videoSrc("squat", "en"), "/exercise-videos/squat.mp4");
    assert.equal(videoSrc("squat", "hi"), "/exercise-videos/squat-hi.mp4");
  });

  test("the ten starters keep camera counting: they are camera exercises, not video-only ones", () => {
    for (const id of STARTER_VIDEOS) {
      assert.ok(getExercise(id), `${id} is a camera exercise`);
      assert.equal(getVideoExercise(id), undefined, `${id} must not become a tap-counted video exercise`);
    }
  });

  test("the eleven exercises moved to the camera (18 Dec 2026) are camera exercises with a video, not tap-counted ones", () => {
    assert.equal(CAMERA_VIDEOS.length, 11);
    for (const id of CAMERA_VIDEOS) {
      assert.ok(getExercise(id), `${id} is a camera exercise`);
      assert.equal(getVideoExercise(id), undefined, `${id} is no longer a tap-counted video exercise`);
    }
    assert.deepEqual(VIDEO_EXERCISES.map((e) => e.id).sort(), ["diaphragmatic-breathing", "hip-abduction-gluteus-medius", "hip-abduction-gluteus-minimus", "pelvic-tilts-ball"]);
  });

  test("the starter videos are the same ten exercises as the open test app's starter plan", () => {
    const server = readFileSync(new URL("../../../api-server/src/care/starter.ts", import.meta.url), "utf8");
    const list = server.slice(server.indexOf("STARTER_EXERCISES = ["), server.indexOf("];", server.indexOf("STARTER_EXERCISES = [")));
    assert.deepEqual([...list.matchAll(/"([a-z-]+)"/g)].map((m) => m[1]), [...STARTER_VIDEOS]);
  });

  test("an exercise without a video has none", () => {
    assert.equal(hasVideo("no-such-exercise"), false);
  });
});
