# Working on this fork (Exit0Hero/kynex): two AI agents, one app

Two agents build on the same Kynex app. Keep to your own area, work on feature branches, and integrate into
`dev/kynex-integrated`, the one development build the owner tests on their phone.

| Area | Owner | Main places |
|---|---|---|
| Movement intelligence and camera: pose, rep counting, form checks, framing, camera lifecycle | Claude | `lib/motion-experimental/`, `artifacts/web/src/lib/{pose,engine,tilt}.ts`, `artifacts/web/src/components/ExerciseRun.tsx` |
| Cognitive, emotional and behavioural AI, the Robin-equivalent assistant | OpenCode | new modules of your own; coordinate before editing the files above |

Rules for both:
- `lib/motion/` is the original engine and the reference baseline. Do not change it. Engine changes go into
  `lib/motion-experimental/`, one evaluated change per commit. Test accounts choose the engine in Account > Motion engine;
  real patients always get the original.
- Keep existing UI, UX, the exercise library and patient workflows working. `pnpm check` must pass before you push.
- No merges into upstream (Illuminidli/kynex) main; upstream PRs stay in draft. No production deploys.
- Never commit credentials, patient data, restricted videos or APKs.
- Shared files (`App.tsx`, `V2Screens.tsx`, `api-server` routes, the database schema): keep edits small, and note them in the
  commit message so the other agent can merge them.

Run locally: `npx -y pnpm@10.20.0 install`, then `PORT=3000 DEMO_PASSWORD=<any> npx tsx artifacts/api-server/src/index.ts`
(development mode; local database in `.local-db/`). Test patients sign in with mobile +91 99999 00001..3 and code 123456.
