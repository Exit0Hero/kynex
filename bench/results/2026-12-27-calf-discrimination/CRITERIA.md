# Calf raise vs step / lunge / foot lift: frozen rule and acceptance criteria (27 Dec 2026, before held-out data)

**Rule (fixed now, chosen by looking at existing recordings):** a counted calf raise must also have all of:
- **Ankle stays put sideways:** the largest sideways ankle movement during the raise is ≤ 0.25 shin lengths.
- **Hips rise with the heels:** hip rise is ≥ 0.5 × ankle rise.
- **Foot tilts:** when heel and toe are seen, the heel-to-toe angle changes by ≥ 12°.

**On the data it was chosen from** (`calf-features.ts`; NOT validation):
- 39 of 40 counted raises kept. The one rejected (27 Dec, 64 s) also had the foot shift 0.48 shin lengths, just before
  the person stepped away.
- 23 of 23 non-raise movements rejected, including the one lunge rep the app counted today.

**Held-out data:** the owner's coming physical test, plus the requested extra checks:
- 3 small, 3 halfway and 3 full raises;
- 3 knee bends with heels planted;
- one near-foot step;
- one whole-foot lift;
- the phone lowered and raised without turning.

**Pass needs all of:**
- **D1:** every full raise the owner confirms is kept.
- **D2:** the step, the foot lift and every knee bend is rejected or already not counted.
- **D3:** on the 14 replayable phone runs, at most 1 counted raise in total is lost, listed.
- **D4:** no change to non-calf exercises.

**Process:** only if it passes is it built into the engine, behind an off-by-default switch, for a phone check. The
camera-lowering check is not covered by this rule (the hips and ankles rise together); see camera movement.
