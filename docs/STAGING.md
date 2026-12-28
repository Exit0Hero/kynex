# Kynex private staging (PR #60 branch)

**Status (28 Dec 2026):** the code side is ready; the Render account is not set up yet. Not production. Production stays on
Replit from the original repository's `main`, and nothing here changes it.

## What it is
- **The link:** one permanent link, `https://kynex-staging.onrender.com` (Render may add a suffix if the name is taken).
  It needs no laptop servers, relays or tunnels.
- **What it runs:** the whole app (pages, server, sign-in, camera engine, models and videos), built from
  `consolidate/camera-reconciliation-2026-12-19`.
- **When it updates:** after every push to that branch whose GitHub checks pass (`autoDeployTrigger: checksPass`).
  A push that fails the checks is never deployed.
- **Its own database:** a separate PostgreSQL database (`kynex-staging-db`), reachable only from the staging server, in
  Singapore. It starts empty; test accounts are created at start-up.

## Protection, in three layers
1. **Staging gate:** every page and file asks for a name and password first (`STAGING_BASIC_AUTH`). Only `/healthz`
   (answers "ok") is open, so Render can check the server is alive. Search engines are told not to index it.
2. **The app's own sign-in.** No SMS is set up on staging, so only the test accounts can sign in:
   - email test accounts (`DEMO_PASSWORD`);
   - the listed demo test mobile numbers (`TEST_SIGN_IN_CODE`).
3. **The camera test switches** (`?camdiag=1`, `?camcr=1`, `?cam1p=0`, `?camworker=0` …) work only for signed-in test
   accounts, as on the laptop.

## Which version am I testing?
- **Camera screen:** with `?camdiag=1` on a test account, the Camera intelligence panel shows `Build <commit> <branch> <time>`.
- **Saved camera diagnostics file:** includes `appBuild`.
- **Every server response:** carries `X-Kynex-Commit`.
- **Render's Events page:** lists each deploy with its commit.

## Camera diagnostics
- **Where the file goes:** "Save camera diagnostics" downloads the file to the phone only, as now. Nothing is uploaded to
  the staging server.
- **Getting it to the laptop:** send it as before, then keep it outside the repository (`kynex-lab/data/...`).
- **No server-side storage:** saving diagnostics on the server would put identifiable movement data on a hosted
  service. That needs the owner's explicit approval first.

## Rollback
- **How:** in Render, open the service, then Events, then choose an earlier deploy, then "Rollback". The earlier build
  is served again within a minute.
- **The database is not rolled back.** Staging data is test data only.
- **To pause automatic deploys:** set Auto-Deploy to Off in the service settings.

## Setting it up (owner, once, about 15 minutes)
1. Sign in to render.com with GitHub. Allow Render to read **Exit0Hero/kynex** only.
2. New, then **Blueprint**, then choose `Exit0Hero/kynex`. Render reads `render.yaml`.
3. When asked, type the three secrets. Keep them in a password manager, never in chat or git.
   - `STAGING_BASIC_AUTH`: `name:password`, password 12+ characters.
   - `DEMO_PASSWORD`: 10+ characters.
   - `TEST_SIGN_IN_CODE`: the test sign-in code.
4. Check the price Render shows before confirming. As planned it is about US$7 a month for the server (Starter) and
   US$6 for the database (Basic 256 MB).
5. Wait for the first deploy (about 5–10 minutes). Then open the link on the phone, enter the gate name and password,
   and sign in with a test account.

## Costs and limits
- **Starter server:** always on (no sleeping), 512 MB memory.
- **If the first build runs out of memory:** raise the plan to Standard for builds.
- **Not covered:** the voice assistant and Kynex AI stay off on staging (no keys set).
