# Dataset benchmark tooling (reusable code only)

No datasets, recordings or derived landmarks are in git. The local layout expected by the scripts is
`D:/dev/kynex-datasets/` (downloads at its top level, `derived/` for outputs). Copy the tooling there or adjust the paths.

| Path | What |
|---|---|
| `tools/benchmark/SCHEMA.md` | kynex-obs/1 common observation format |
| `tools/benchmark/inventory.py` | read-only inventory of downloads (zip listings; extracts only README/licence text) |
| `tools/benchmark/metrics.mts` (+ `.test.mts`) | 2D error/PCK, MPJPE (absolute and root-aligned), joint angles, limb CV, stationary-period jitter, availability, rep precision/recall, count error |
| `tools/benchmark/adapter-uiprmd.mts`, `ui-prmd/` | UI-PRMD (ODC PDDL) adapter with forward kinematics; read the CORRECTION in MAPPING.md |
| `tools/benchmark/adapter_c3d.py` | dependency-free C3D reader (Intel and DEC); markers stay markers |
| `tools/benchmark/pilot-uiprmd.mts` | pilot: reference quality + both engines' rep counts vs the protocol count |
| `tools/benchmark/person-tracking.mts` | runs the live person-selection layer over converted sequences |
| `tools/replay.mts` | replays cached frames through either engine as a live session would |
| `registry.json` | licence decisions (ACCEPTED / QUARANTINED) |
| `reports/benchmark-pilot-2026-12-13.md` | pilot results |

Run (Git Bash): `export TEMP=D:/dev/tmp TMP=D:/dev/tmp; node <repo>/node_modules/.pnpm/node_modules/tsx/dist/cli.mjs tools/benchmark/pilot-uiprmd.mts <repo> <outDir>`
Tests: `node --test tools/benchmark/metrics.test.mts`.
