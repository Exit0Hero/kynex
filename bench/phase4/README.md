# Phase 4 form evidence

Run `node bench/phase4/compare.mjs` from the root. Supply a path to the experimental src directory at 68523528 to reproduce the comparison. Run `node --test bench/phase4/form.test.mjs` for the regression checks.

Generated squats at 10, 15, 20, 30 and 60 fps included clean motion, a sustained inward knee signal, a short signal, a suspect knee, skipped frames, occlusion, wrong view and reacquisition. The last five scenarios produced 25 correction events before and zero after. All five sustained signals still triggered and all 40 movements counted in both runs. The 216-sequence synthetic run from `node bench/phase2/compare.mjs both 831 1` matched the saved Phase 2 additionalCandidate aggregate.

These are tracker events on generated poses. Phone audio, real patient technique, and clinical validity remain unverified. Form requires fresh evidence within 200 ms between samples. Very slow inference or incomplete face and torso landmarks may withhold usable corrections. Check side-view lunge, bridge and trunk signals on independently annotated recordings before integration. Existing technique messages and movement thresholds are unchanged.
