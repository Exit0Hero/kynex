# The one candidate, frozen before any verification video was read

2 January 2027. Limits: `CRITERIA.md` (commit 51e85928). This is the one elbow attempt (B) and the one learned correction (A).

- Recipe: `bench/camera/reference/depth-training/final.py`, 1400 steps, seed 0, 160 recordings of the nine development people plus marker recordings filmed by virtual cameras (COMFI and UL-RED, CC BY 4.0). No verification person is in it.
- Weights file, kept outside the repository: 3,834,907 bytes, sha256 `93ca98d76f6b8b0240239099eff621ab031da56a9159dbcc1a7da2eaab6341f8`.
- App-side code: `lib/motion-experimental/src/depth-net.ts`. Nothing loads it. It is not connected to the tracker, so it cannot detect, count or refuse.
- Scoring: `bench/camera/reference/depth-net.ts`, nine verification people, every recording that has arrived. Limb lengths (P4) with `lengths.py`: limb directions from the network, each limb held at its running median length.
- Full curl: 110 degrees or more, the top tenth of the pictures of one bend, the same rule for laboratory, today's engine and the correction. A curl is a laboratory bend over 60 degrees.
- Only for elbow curl, arm raise, squat, sit-to-stand, side leg raise and marching (`DEPTH_TRAINED_FOR`).

Development result, each person scored by a version that never saw them: 16.4 to 7.1 degrees on average; elbow bent over 90, 52.5 to 17.9.
Known before verification: on a movement left out of training it is no better than the pose model (19.4 against 18.0) and does not know it.
Verification runs once. Whatever comes out is kept.
