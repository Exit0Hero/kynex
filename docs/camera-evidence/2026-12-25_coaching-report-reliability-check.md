# Coaching, report, PDF and session reliability check (25 Dec 2026)

Tier: **INTEGRATION**. The real built app, a test account, a separate local server with its own database, headless
Chrome with GPU, and a fake camera playing a recorded squat video (`sq4`). The scripts and outputs are private test
files outside the repository. Build: PR #60 at 41ee085.

## Coaching to report to PDF (English and Hindi)

| Check | English | Hindi |
|---|---|---|
| Reps counted on screen / saved | 10 of 10 / 10 | 10 of 10 / 10 |
| Live correction shown | "Push your knees out over your toes" | "घुटनों को पैरों की उँगलियों के ऊपर बाहर रखिए" |
| Per-rep correction lines | "Rep n: Knees are falling inward" | "रेप n: घुटने अंदर की ओर जा रहे हैं" |
| Corrections in diagnostics | knee-valgus ×2 | knee-valgus ×2 |
| Session finished (pain slider, report button) | yes | yes |
| Report page | Completed, 10/10, pain 2 → 8, form problems 10 | पूरा हुआ, 10/10, दर्द 2 → 0 |
| PDF | 5 pages, 20 KB | 26 KB |
| Page errors | none | none |

The PDF was read page by page against the screen and the saved data:
- The totals match: 10 complete reps, 0 partial; pain before and after; the second exercise stopped at 0.
- All 10 reps are listed, each with its peak angle and confidence.
- The 13 saved form events appear as 13 "knees falling inward" moments on the same reps. Reps 2, 5 and 8 each have two
  moments.
- The "estimates, not a diagnosis; no flag does not establish correct form" note is present.
- The PDF is English only. The screen says so in both languages.

A squat-only video was used for both exercises, so the glute bridge saved as stopped with 0 reps, as it should.

Not verified here:
- **Recap video ("Moments to improve").** It needs the exercise video kept on the phone, and the headless test keeps
  none.
- **Whether the knee-inward flags are true for this video.** Nobody has annotated it, so there is no ground truth. This
  check covers the chain from detection to screen, saved data, report and PDF, not form accuracy.

## Session reliability (repeat of the 23 Dec scenarios on today's build)

| Scenario | Result |
|---|---|
| Camera fails mid-set (4 reps counted) | Error shown at once. "Count by tapping instead" keeps the 4 and adds taps (7 = 4 camera + 3 taps). Saved as stopped with the reason. |
| Duplicate save (same request replayed) | Same exercise id returned; still one exercise in the session. |
| Page reload after 2 camera reps | Returns to "Exercise stopped" with both reps and both corrections kept; one save, key matches. |
| Page reload after camera failure and 2 taps | Returns with 2 camera + 2 taps = 4 kept, reason saved; replay creates no duplicate. |
| Page errors | none |

Harness note: the first runs today counted 0 because the old scripts used an older video and the CPU path. With the
same video and GPU as the coaching test, they pass. No app change was needed.
