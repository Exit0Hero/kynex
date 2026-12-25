# COOP / COEP headers: compatibility investigation (25 Dec 2026)

**Owner instruction:** "Investigate the required COOP and COEP security headers before changing production
configuration … Do not introduce global production changes until compatibility is established."

**Result:** no production setting was changed. Everything below was measured through a local proxy that adds the
header in front of the unchanged app.

## Why the headers matter

- Multi-threaded WebAssembly (the person detector with 4 threads) needs a "cross-origin isolated" page.
- Isolation needs two headers on the page:
  - `Cross-Origin-Opener-Policy: same-origin` (COOP);
  - `Cross-Origin-Embedder-Policy: require-corp` or `credentialless` (COEP).
- Without isolation, the detector runs on 1 thread. On the laptop that is about 45 ms per check instead of about
  40 ms (dry run below), so isolation matters less than expected.

## What production sends today (SOURCE: `artifacts/api-server/src/security.ts`)

| Header | Today |
|---|---|
| COOP | `same-origin`, **already sent** (helmet default) |
| Cross-Origin-Resource-Policy | `same-origin`, already sent |
| COEP | **not sent**: `crossOriginEmbedderPolicy: false` is set explicitly |
| Content-Security-Policy | default-src self; scripts self + wasm; connect self + `wss://generativelanguage.googleapis.com`; images self/data/blob; media self/blob; workers self/blob; frame-ancestors none |
| Permissions-Policy | camera=(self), microphone=(self) |

**So only one header is missing: COEP.**

## What the app loads from other sites (SOURCE: search of `artifacts/web/src`, `index.html`, manifest)

- **No third-party scripts, fonts, images, videos or iframes.** The CSP already forbids them.
- **Exercise videos, Fola voice clips, pictures and models** are all served from the app's own origin. COEP never
  blocks same-origin files.
- **Links that leave the app** are ordinary navigations, which COEP does not affect:
  - WhatsApp invite (`wa.me`);
  - the Google Meet link a physio types in Booking.
- **Voice assistant / Talk:** `@google/genai` Live, over a **WebSocket** to Google. COEP does not apply to WebSockets.
  This could not be exercised here (it needs a live token); see the gaps below.
- **Android app (Capacitor):** loads the same server URL in a WebView, so it gets the same headers. This was not
  tested on a device.

## Measured (INTEGRATION: built app, headless Chrome, signed-in test account, fake camera)

Script: `bench/camera/coep/coep-check.mjs` (a local proxy on port 8097 adds the header; nothing leaves the machine).

| Check | No COEP (today) | COEP `require-corp` | COEP `credentialless` |
|---|---|---|---|
| Page isolated | no | **yes** | **yes** |
| Home, Progress, Care, Kin, Library, Learn, Reports, Account, Talk | load, 0 failed requests | load, 0 failed requests | load, 0 failed requests |
| Fola clip plays | yes | yes | yes |
| Exercise video plays | (not run) | yes (t = 1.5 s, fully ready) | yes |
| Camera session starts, pose runs | yes | yes | yes |
| Detector threads | 1 | **4** | **4** |
| Console errors | only a 401 on the signed-out home page (existing; the "who am I" check), plus detector-model warnings | the same | the same |

- **Detector model warnings:** ONNX Runtime prints "Initializer … appears in graph inputs" for the NanoDet file.
  Harmless, and present with and without the header.
- **A real fault found by this test:** in one isolated run the hybrid turned itself off at once. That was a timing
  bug in the hybrid gate (the silence clock started before the detector had loaded), not a header problem. It is
  fixed; see `2026-12-25_hybrid-detector-criteria.md`.

## Not established (needed before any production change)

1. **Voice assistant and Talk with the header**, on a real signed-in session. A WebSocket should be unaffected, but
   `@google/genai` might also make an HTTPS request, which COEP would need to allow.
2. **Android WebView** (Capacitor) on the owner's phone.
3. **iPhone Safari:**
   - `require-corp` is supported (Safari 15.2+); `credentialless` is not.
   - Use `require-corp` if anything ships.
4. **Report PDF download and share sheet.**
5. **The Replit editor preview:**
   - it embeds the app in an iframe (the CSP allows Replit origins in development);
   - an isolated page inside a non-isolated frame needs the parent to allow it, so the preview could stop working
     there.
6. **Any future third-party embed** (a YouTube video, a payment page, analytics) would need CORP or CORS headers from
   that provider.

## Recommendation (no change made)

- **There is no reason to change production now.** The only feature that benefits is the 4-thread detector, and it
  belongs to the hybrid, which failed its frozen gates (`2026-12-25_hybrid-detector-criteria.md`).
- **If it is ever needed:**
  - send COEP only on the patient app's page responses, behind an environment switch, `require-corp`;
  - first close gaps 1–5 on the test server;
  - roll out only with the owner's approval.
- **The phone session** runs on the laptop's own test server with the headers on, so it measures 1 and 4 threads
  without touching production.
