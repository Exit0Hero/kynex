import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const panel=readFileSync(new URL("../../pages/lab/LiveIntelligencePanel.tsx",import.meta.url),"utf8");
test("live intelligence observes the reviewed patient camera, not independent inference",()=>{
 assert.match(panel,/motionEngine\(false\)/);
 assert.match(panel,/useCamera\(onFrame,engine,\[\],focus\)/);
 assert.doesNotMatch(panel,/runLiveOrchestration|getUserMedia|createAdapters/);
 assert.match(panel,/previewPose\(frame,display,timing,now,true\)/);
 assert.match(panel,/drawPose\(canvas.current,video,drawing.frame,/);
 assert.match(panel,/timing.primaryObservation,checked\)/);
 assert.match(panel,/unifiedCameraIntelligence\(frames,view,orchestration\)/);
});

test("Movement Lab uses the gated test patient engine and its selected exercise anchor", () => {
  const lab = readFileSync(new URL("../../pages/lab/MovementLabPage.tsx", import.meta.url), "utf8");
  assert.match(lab, /motionEngine\(true\)/);
  assert.match(lab, /engine\.framingFor\(def\) === "head" \? "head-shoulders" : "torso"/);
  assert.match(lab, /useCamera\(onFrame, engine, .*subjectAnchor\)/);
  assert.doesNotMatch(lab, /resolveSwitches\(|engine as never|navigator\.mediaDevices\.getUserMedia/);
});
