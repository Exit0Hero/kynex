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
- **Its own database:** a separate free PostgreSQL database on Neon (project `kynex-staging`, Singapore if offered),
  used by nothing else. It starts empty; test accounts are created at start-up. The connection link is a secret
  (`DATABASE_URL`) and is encrypted in transit (`sslmode=require`).
  Unlike a database inside Render, a Neon database is reachable from the internet to anyone holding that link, so the
  link is treated like a password.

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
- **How far back:** on the free plan, only the two most recent earlier deploys (five on a paid plan). To go back further,
  push a revert commit.
- **The database is not rolled back.** Staging data is test data only.
- **To pause automatic deploys:** set Auto-Deploy to Off in the service settings.

## Setting it up (owner, once, about 15 minutes)
1. **Database:** sign in to neon.com (free plan, no card).
   - Create a project `kynex-staging`, region Singapore (`aws-ap-southeast-1`) if listed, otherwise the nearest one.
   - Copy its connection link (Connect, then the pooled link).
2. Sign in to render.com with GitHub. Allow Render to read **Exit0Hero/kynex** only.
3. New, then **Blueprint**, then choose `Exit0Hero/kynex`. Render reads `render.yaml`.
4. When asked, type the four secrets. Keep them in a password manager, never in chat or git.
   - `DATABASE_URL`: the Neon connection link from step 1.
   - `STAGING_BASIC_AUTH`: `name:password`, password 12+ characters.
     On Render the server will not start without it (30 Dec 2026), so staging can never be left open by mistake.
     All four secrets need a value: a key with an empty value counts as missing (the first deploys failed with
     "DATABASE_URL is not set" for that reason).
   - `DEMO_PASSWORD`: 10+ characters.
   - `TEST_SIGN_IN_CODE`: the test sign-in code.
5. Check that Render shows the **Free** plan and US$0 before confirming.
6. Wait for the first deploy (about 5–10 minutes). Then open the link on the phone, enter the gate name and password,
   and sign in with a test account.

## Costs and limits (free set-up)
- **Server sleeps:** it stops after 15 minutes with no visits. The next visit waits about a minute while it wakes
  (camera page included), then it is normal. 750 free hours a month, enough for one always-used service.
- **Database:** Neon free, 1 GB and 100 compute hours a month, no expiry. It pauses after 5 minutes idle; the first
  query then takes about a second.
- **Memory:** 512 MB. If the first build runs out of memory, the free plan cannot be used; Starter (US$7 a month) is the
  fix. Change `plan: free` to `plan: starter`.
- **To remove the sleep:** Starter, US$7 a month, always on.
- **Not covered:** the voice assistant and Kynex AI stay off on staging (no keys set).
