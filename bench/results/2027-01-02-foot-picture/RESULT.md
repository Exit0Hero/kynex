# Foot check from the picture: result, 2 Jan 2027

**It tells whole feet from cut feet where two earlier attempts could not. It is not ready for patients, and not in the app.** Evidence: recorded video on a laptop. No phone run yet.

Final rule (attempt 2): before the first start, each picture passes if the ankles are at 90 % or higher (today's rule) **or** the person's outline shows floor under both shoes.

| Versions started | Today | New rule | No ankle line (points only) |
|---|---|---|---|
| Feet whole, 8 new people's sessions | 7 of 16 | **15 of 16** | 16 of 16 |
| Feet cut, same sessions | 0 of 32 | **0 of 32** | 23 of 32 |
| Feet whole, 1 Jan versions (final check, run once) | 6 of 24 | **23 of 24** | 24 of 24 |
| Feet cut, 1 Jan versions (final check, run once) | 0 of 48 | **0 of 48** | 33 of 48 |

| Limit | Result |
|---|---|
| P1 no cut version starts | **Met**, 0 of 80. Three squat sets filmed with the shoes really cut off (w00-1, w01-1, w01-2) were also refused |
| P2 at least 90 % of whole versions start | **Met**, 94 % and 96 %. Both misses had 1 % of floor left |
| P3 low-feet squat sets | **8 of 8** start before the second squat and count 10, as with the feet well inside. Today's rule: 1 of 8. **The sample is short of the planned 10**, so this is not yet met |
| No set gets worse, no false counts | **Met** here: every set that counts today still counts 10; 0 counts in 235 s of rest between sets |
| P4 at most 3 ms more per picture | **Open.** Laptop: 2.7 and 3.1 ms more. Only needed until the first start |
| P5 phone test both ways | **Open.** Page ready, see below |

**Attempt 1 failed** and is kept: it looked only at the lowest 20 % of the picture and refused a man standing further back (w11). Attempt 2 was written down before it ran; w00, w10 and w12 were new to it. No attempts are left.

## Limits of this evidence
- Most cut and low versions were made by cropping real video. Sessions may share people: they are not 8 proven different persons.
- Shoe positions were read by one reader (Claude). One reading was wrong: the first w11 "low" cut went through a shoe and the rule refused it. It was remade at the right height and then started.
- Counts are compared with today's engine on the same set, not with a human count.
- w05-2 has one picture row of floor below the shoe. The rule starts only after the last squat there. Listed apart, not counted in P3.
- Not tested: bare feet, long skirts, dark shoes on a dark floor, mirrors, a second person at the feet, dim light.
- The locked 45 were not scored. squat-12 and squat-13, where 8 real squats are lost, have this kind of low but visible feet, so a gain is plausible there and **unmeasured**.

## Repeat it
Video: MM-Fit, zenodo.org/records/7672767, CC BY 4.0, kept outside the repository. Scripts: `bench/camera/foot-picture` (`pick`, `make-cuts`, `make-sets`, `measure`, `score`). All numbers: [score.md](score.md).

## Phone test (about 5 minutes, with a helper)
```
node docs/design/skeleton-porcelain/serve-phone-test.mjs <certificates> <mockups folder> <result folder>
```
Open `https://<laptop address>:3446/foot`. The page says where to stand and asks what you saw. It sends numbers only.
Pass: no start in any step where a shoe was cut off, a start in every step where both were whole, and at most 3 ms more per picture.
The laptop rehearsal ran to the end, with a clip as the camera. After a pass, adding it to the frozen engine still needs the owner's decision.
