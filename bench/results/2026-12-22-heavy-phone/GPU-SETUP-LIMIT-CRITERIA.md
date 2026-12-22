# Time limit on the camera model's GPU set-up: frozen criteria (22 Dec 2026, written before the change)

Owner request (22 Dec): "add the limit". Evidence for the problem: `README.md` in this folder. GPU set-up of
Pose Full hung on the owner's phone twice in the bench page, with no error; the app's main-thread loader
(`artifacts/web/src/lib/pose.ts`, `loadLandmarker`) waits for GPU set-up with no time limit and uses the CPU only after
an error. The worker path (test switch only) already gives up after 20 s (`pose-worker.ts`, `INIT_TIMEOUT_MS`).

## Change (one, app only; engine and `lib/motion` untouched)

GPU set-up in `loadLandmarker` gets the same 20 s limit as the worker path. Past it, the loader uses the CPU, exactly
as it already does after a GPU error. A GPU model that arrives after the limit is closed, not leaked; a late GPU error
is swallowed. No screen, text, layout or exercise behaviour changes.

20 s is chosen from evidence, not tuned: the slowest successful set-up measured on the phone was Heavy at 16.6 s
(Full: 3.6 s and 2.5 s); 20 s matches the existing worker limit.

## Pass rules

1. A GPU set-up that finishes inside the limit returns that GPU model unchanged (unit test).
2. A GPU set-up that never finishes leads to the CPU model within the limit (unit test with a short limit).
3. A GPU model that arrives late is closed; a late GPU error raises no unhandled rejection (unit tests).
4. A GPU error before the limit still falls back to the CPU as before (unit test).
5. `pnpm check` passes (all packages, build); the replay identity check is not affected (no engine change).
6. PHYSICAL, separate and pending: on the owner's phone the real app's camera starts, on GPU normally. A real hang
   cannot be forced on demand; until one is seen inside the app, the fallback is verified at unit level only.

Not covered: a hang that freezes the whole page (seen once on the bench page for ~40 s) cannot be ended by a timer;
the first model run after GPU set-up (shader compile, ~1.1 s on the phone) is synchronous and is not limited.
