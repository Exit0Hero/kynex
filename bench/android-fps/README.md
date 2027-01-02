# Camera rate test (Android). Not part of Kynex

A stand-alone test app for one experiment: `bench/results/2027-01-02-android-30fps/CRITERIA.md`. It has no internet permission and saves body points and timings, never pictures.

**Build:** GitHub Actions, "Camera rate test build". Open the finished run while signed in to GitHub and download `camera-rate-test`.

**On the phone** (the owner installs it; Android will warn that it is not from the Play Store)
1. Charge to at least 60 %, unplug, take the case off, fix the brightness, close other apps. Phone 3 m away, lens about 1 m high, upright and level. Stand so that both feet are well inside the picture.
2. Open the app and allow the camera. **The first screen shows which rates the phone offers. If it says "Fixed 30: NO", stop: that is the result.**
3. Run test 1 in normal light, then test 2 in dim light. Follow the words and the beep. Do between 5 and 12 movements per set, a different number each time.
4. A helper writes down the count of every set, without the app's help: `normal  1  squat  8`.
5. Let the phone cool to its starting temperature. Run test 3, cool again, run test 4.
6. Copy the `camera-rate-...json.gz` files from Downloads to the laptop by USB. They describe a person's movement, so they stay out of this repository.

Time: about 60 minutes of a person's time, cooling included.

**Score:** `node bench/android-fps/analyse.ts counts.tsv <files>` (tab-separated counts).
