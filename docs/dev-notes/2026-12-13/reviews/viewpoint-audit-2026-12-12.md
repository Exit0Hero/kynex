# Viewpoint audit (12 Dec 2026), experimental engine at 249d466. Read-only; no thresholds changed.

Script: D:/dev/tmp/view-audit.mts. Inputs: 15 real phone runs of 12 Dec (each against its own exercise) and the cached
internet videos (marked *). "Completed at view return" = a rep or partial recorded within 150 ms of the view becoming
acceptable again after a wrong-view period.

## Confirmed findings
1. **Counting gate is 35 deg / 55 deg, not 60 deg.** tracker.ts:346-348: side exercises count from a body turn >= 35 deg,
   front exercises up to 55 deg. 60 deg exists only in reliability.ts (VIEW_SIDE_MIN, the per-rep reliability label) and
   view.ts (descriptive Lab classifier). So a side exercise can be counted at 35-60 deg while its own reliability label
   calls that view "diagonal / partly in depth". Inconsistency between the gate and the label.
2. **The warning is enforced.** While wrong-view, update() returns before the rep machines run (tracker.ts:802-805):
   nothing is counted during the warning.
3. **Rep state survives a wrong-view period.** The machines are frozen, not reset. A rep begun before the warning can be
   completed on the first frame after the view returns, with the movement in between unobserved. Angled lunge videos:
   6 of 8 rep/partial records completed exactly at a view return (e.g. commons-forward-lunge-63765016: 8.3 s at 39 deg,
   18.8 s at 65 deg).
4. **Body-turn estimate is unstable during some movements.** p10-p90 spread within one run: lunge videos up to 51 deg
   (24 view flips over 4 videos); 12 Dec phone calf raise 64 deg; shoulder flexion 28 deg with 8 flips; elbow flexion 38.
   Large-limb motion moves the 3D landmarks the turn estimate uses, so the gate flickers.
5. **Real phone sessions did not show finding 3.** 0 reps completed at a view return in the 15 runs. The mechanism is
   confirmed on internet videos only; its frequency in real use is unknown.

## Not concluded
- Whether the 4 lunge reps were real lunges: the videos have no labels and are not human-checked. Listed as potential
  false positives only.

## Possible improvements (proposals only, none implemented)
- Reset or mark "uncertain" any rep in progress when a wrong-view period starts (finding 3).
- Align the counting gate and the reliability label, or report gate-passed reps at 35-60 deg as partly-depth (finding 1).
- Smooth or freeze the body-turn estimate during the active movement phase (finding 4), so natural camera placement is
  judged on the setup posture rather than on the moving limbs.
