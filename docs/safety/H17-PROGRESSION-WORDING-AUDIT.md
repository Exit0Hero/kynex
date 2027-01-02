# H17: audit of progression wording in English and Hindi text and voice (30 Dec 2026)

Owner approval (30 Dec 2026): remove "Good. Try to go a little further next time." and replace it with neutral,
conservative guidance that encourages movement only within comfortable and clinically prescribed limits; audit all
English and Hindi text and voice coaching for similar instructions; isolated fix with regression tests.

## Method
Searched every patient-facing source (`artifacts/web/src`, `lib/motion-experimental/src`; `lib/motion/` read for
reference only) and the Fola voice list (`artifacts/web/public/voice/manifest.json`, 617 English and 767 Hindi phrases)
for further / farther / deeper / lower / higher / more range / all the way / as far as you can / push / harder and the
Hindi थोड़ा और / और आगे / और नीचे / और ऊपर / ज़्यादा / पूरी तरह / जितना हो सके / पहले वाले जितना. Every hit was read in context.

## Changed (patient-facing: said or shown)
| Where | Before (English / Hindi) | After (English / Hindi) | Voice |
|---|---|---|---|
| Engine cue after a short rep, `lib/motion-experimental/src/tracker.ts` (`PARTIAL_CUE`) | Good. Try to go a little further next time. / अच्छा। अगली बार थोड़ा और आगे तक जाइए। | Good. Move only as far as is comfortable. / अच्छा। जितना आराम से हो सके, उतना ही कीजिए। | not spoken (the coach line below is) |
| Spoken line after a short rep, `coach.ts` | Not complete. Go a little further, and do that one again. / पूरा नहीं हुआ। थोड़ा और आगे जाइए, और वह फिर से कीजिए। | Let's try that once more. Go only as far as feels comfortable. / एक बार फिर कीजिए। जितना आराम से हो सके उतना ही कीजिए। | existing approved Fola clip `range.again` in both languages (no new recording needed) |
| On-screen tip after a short rep, `artifacts/web/src/lib/rep-feedback.ts` | Not the full range: go a little further. / पूरी सीमा नहीं: थोड़ा और आगे जाइए। | Not counted. Move only as far as is comfortable. / गिना नहीं गया। जितना आराम से हो सके, उतना ही कीजिए। | text only |
| Session report advice for short reps, `SessionReport.tsx` | Go a little further each time. / हर बार थोड़ा और आगे जाइए। | Move only as far as is comfortable. Your physio will review your range. / जितना आराम से हो सके, उतना ही कीजिए। आपके फ़िज़ियो आपकी रेंज देखेंगे। | text only |
| "How counting works" explanation, `explain.ts` | (the app tells you to go further) / (ऐप आगे जाने को कहेगा) | (the app asks you to try again, only as far as is comfortable) / (ऐप फिर से करने को कहेगा, जितना आराम से हो सके) | text only |

No layout changed: the same lines in the same places.

## Found, not changed
| Item | Why |
|---|---|
| Fola clips `reps.not_complete_further`, `gentle.nearly_there` ("Nearly there, a little further if it feels comfortable"), `range.as_first` ("If it feels comfortable, go as far as your first one"), `tip.11` ("Try lifting your hips a little higher") | Recorded but **not played by any code**. Left in the voice list (deleting recordings is the owner's call); a test now fails if any code starts using them. Recommend retiring them. |
| `lib/motion/` (same cue and coach line) | Frozen original engine, offline baseline only, never used by patients; changing it would break the frozen regression. |
| Hold reason "Hold the top a little longer" | Asks for the hold time already prescribed, not more range. Kept. |
| Form and alignment cues, e.g. "Push your knees out over your toes", "Lift your hips a little", "Lower your hips into a straight line" | Position corrections, not range progression. For the physiotherapist's wording review (study C3). |
| Chart label "(lower = deeper)", explanation "smaller = deeper squat" | Describe what the number means; not instructions. |
| Framing lines ("put the phone a little lower / higher") | About the phone, not the body. |

## Guard (tests)
`artifacts/web/src/lib/safe-progression.test.ts`: the cue, tip and spoken line in both languages contain no
progression wording and do mention comfort; the spoken line has Fola clips in both languages; the hold reason is
unchanged; the explanation is clean; a scan of all patient sources fails on progression wording; the four unused clips
are not referenced. Existing tests updated to the new wording (`coach.test.ts`, `feedback-coverage.test.ts`).

## Still pending
Physiotherapist wording review (C3) of the new lines and the form cues; the prescribed-limit field (Sprint 4) so that
"clinically prescribed limits" can be named per patient; physical check that the new spoken line plays on a phone.
