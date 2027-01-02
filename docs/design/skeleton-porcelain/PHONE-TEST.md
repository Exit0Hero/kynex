# Concept E on a phone: test and limits, fixed 2 Jan 2027 before any phone run

> **Paused by the owner, 2 Jan 2027.** Do not run this test; the redesign is on hold.

> The foot check uses the same server, at `/foot`: see `bench/results/2027-01-02-foot-picture/RESULT.md`.

**Question:** can a phone draw the Porcelain skeleton without slowing the camera's work?

`phone-test.html` runs the live camera and the app's pose model, and draws either today's skeleton or E on top. Order: today, E, E, today (1 minute each), then
E for 5 minutes for heat. About 10 minutes. It sends timings only to the laptop, never pictures or body points. It does not count and is not connected to the app.

```
node docs/design/skeleton-porcelain/serve-phone-test.mjs <certificates> <mockups folder> <result folder>
```
Then open `https://<laptop address>:3446/` on the phone, on the same Wi-Fi. Stop the server afterwards.

| Measure | E passes if |
|---|---|
| Camera results a second | no more than 5 % below today's drawing |
| Drawing time, slowest 5 % | at most 8 ms |
| Camera to drawn, slowest 5 % | at most 10 ms more than today's drawing |
| Heat | in the 5-minute run, minute 5 gives at least 95 % of minute 1 |
| Result on the owner's phone **and** one older phone | both pass |

- One run per phone, repeated once only if it was interrupted.
- Drawing time is what the page waits for. Hidden graphics-chip work shows up in the first and third rows.
- If E fails: simplify the shapes or draw at a lower resolution, as a new, separately recorded version. Today's skeleton stays either way.
- **A pass is about speed only.** Looks need the owner's approval, and the app needs phone and computer mock-ups first.
- Not covered: the app's own work (counting, voice, screens) runs beside the drawing in real use. That is measured only if integration is approved.
- The page draws the model's **raw** points, without the app's safeguards, so a limb can jump for a moment. Judge speed here, not steadiness.

## Laptop rehearsal, 2 Jan 2027 (a clip played as the camera; not a phone result)
The page ran from start to finish, 5 s per part. Drawing, middle / slowest 5 %: today 0.1 / 0.3 ms, E 1.3 / 2.0 ms. Results a second: today 22.7 and 24.2, E 23.9 and 23.1.
The bones followed the body in 12 of 12 later captures; one earlier capture showed a leg drawn on a hand.
