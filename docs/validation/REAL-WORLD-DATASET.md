# Independent real-world test set, and the head-to-head

Status: tools ready; **no recordings and no human counts exist yet**. Until then every accuracy figure we quote is a development figure.

## Part 1, this week: check our existing clips (about an hour each for two people)
1. Two people who have not seen any app's result each open `bench/human-count/index.html` in Chrome, choose the 36 clips, and count alone.
2. Each saves a small file of counts. The videos never leave the computer.
3. A third person, ideally the physiotherapist, settles the clips where they differ.
   Each movement is marked **complete** or **partial/wrong**, so movements seen and complete movements get separate scores. The physiotherapist approves the
   exercise card first. The ready pack is outside the repository: `kynex-lab/data/human-count-pack` (36 clips, and the owner's nine apart).
4. `node bench/human-count/score.ts A.tsv B.tsv agreed.tsv current=results.tsv ...` prints both people's agreement and each app's score.

This replaces Claude's counts. It does not make the clips independent: we developed on them.

## Part 2: the independent set
| Item | Plan |
|---|---|
| People | 10 consenting adults not involved in the project; varied height, build, skin tone and clothing |
| Exercises | squat, forward lunge, calf raise, arm raise to the front, arm raise to the side |
| Set-ups | one good (3 m, plain light) and one ordinary home corner |
| Clips | 100. Each person chooses freely between 4 and 12 movements, so the count cannot be guessed |
| Must include | feet near the bottom edge, a dim room, loose clothes, a small range, a pause mid-set, and no movement at all |
| Phones | at least two models, one of them older |
| Counting | two people, separately, before any app runs; a third settles differences |
| Angles | a physiotherapist's goniometer at held positions, on a subset |

**Rules**
- Written consent (`CONSENT-DRAFT.md`, not approved yet) for recording, storage place, who may watch, and deletion date. The owner approves the wording. No patients.
- Stored outside the repository, never uploaded. File names carry a number, not a name.
- Sealed: nobody tunes on it. Each build is frozen and named first, then run once. Every result is published, including failures.
- A clip the app refuses to start counts as missed. It is never left out.

## Part 3: comparison with the colleague's camera
**Needed from the colleague:** a build or link, whether it runs in a browser, phone model used, exercise list, and how it reports a count.

1. **Same videos.** Browser build: start Chrome with the video as its camera (`--use-fake-device-for-media-stream
   --use-file-for-fake-video-capture=<file>`; our `bench/camera/run-exercise.mjs` already does this). Native build: it must be able to read a file;
   otherwise skip to step 3. Check first that both apps receive the same frame rate.
2. **One line per clip** in each app's results file: clip name, count, seconds until ready, delay in ms (blank if unknown).
3. **Live.** Same phone model, side by side, same person and light, slow-motion film for delay, 15 minutes for heat and battery.
4. **Score** with the command in Part 1; both apps go into the same table.

**Decision rule, fixed now:** starting and counting come first (clips exact, then missed plus invented). The better one wins if its
delay is no more than 50 ms worse. If each wins one part, take the better capture and the better counter. If they differ by fewer
than 5 of 100 clips, call it a tie and keep the simpler one.

## Checked 2 Jan 2027, after the extraction audit
- All 45 videos in the pack are byte-identical to their originals (SHA-256), so the counters see the right clips.
- The camera's results from **clean** readings are ready in `kynex-lab/data/human-count-scoring`, kept outside the pack so that the
  counters cannot see them: `camera-downloaded.tsv` (36) and `camera-owner.tsv` (9).
- Still needed: the physiotherapist's approval of the exercise card, then two people, about 90 minutes each.
- Scoring, once both files are back:
  `node bench/human-count/score.ts A.tsv B.tsv - camera=<path>/camera-downloaded.tsv`, and the same with the owner's nine.
- These counts replace Claude's labels as the reference. The engine is not tuned on the result.
