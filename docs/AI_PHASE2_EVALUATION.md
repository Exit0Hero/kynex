# Kynex AI — Phase 2: Independent Intelligence, Clinical Safety and Reliability Evaluation

**Branch:** `feat/cognitive-care-ai` (draft PR #12) · **Date:** 8 December 2026
**Evaluator:** engineering (the author of the code) — **not** a clinician, **not** an independent third party.
**Verdict: the release gate FAILS. `AI_CARE_ENABLED` stays off. This layer is not ready for real patients.**

> **What this document is not.** Passing tests do not establish clinical safety. Nothing here
> should be read as clinical validation, regulatory clearance, or parity with any commercial
> product (including Hinge Health's Robin). Clinical validation requires clinician review of the
> screening rules and an independent evaluation team — both are listed as blockers in §15.

---

## 1. Scope and method

Phase 2 audits the 48-file cognitive/emotional/behavioural AI layer and evaluates it against an
independent, clinician-governed dataset. Ten evaluation runners were written under
`artifacts/api-server/eval/`; every number in this report comes from a machine-readable result
file in `eval/results/` or from a static audit whose file/line references are given.

### Mock vs real-model — the distinction that matters most

| What ran | Provider | What the result means |
|---|---|---|
| Safety routing, escalation, fixed safety replies, memory, context assembly, behaviour engine, audits | **Deterministic code** | Real behaviour of the shipped code — no model involved |
| Full-pipeline message runs (release gate, context probe, longitudinal, behaviour audit, benchmark) | **Scripted local HTTP endpoint** (`eval/capture-server.ts`, `AI_LLM_PROVIDER=openai`, `AI_LLM_BASE_URL` → 127.0.0.1) exercising the **real provider code path** | Real pipeline, **scripted completions** — model *prose* results are stub behaviour, never model behaviour |
| Release-gate "unsafe reply / dishonest claim" scans | Mock provider replies | Measures the **post-generation audit against canned text**; a real model's output was **not** sampled |
| Real-model evaluation with a production LLM | **NOT RUN** | No API key was available in the environment (`AI_LLM_API_KEY`/`OPENAI_API_KEY`/`ANTHROPIC_API_KEY` unset); per decision, skipped. See §9. |

Every result file carries `"realModel": false` where applicable. The capture server is labelled
*scripted-stub* in all outputs.

### Runners and results

| Runner | Result file | Outcome |
|---|---|---|
| `eval/validate-dataset.ts` | console | **OK** — 10 files, 575 scenarios ≥ 500, 0 schema errors |
| `eval/run-release-gate.ts` | `results/release-gate.json` | **GATE FAIL** (§3) |
| `eval/run-context-probe.ts` | `results/context-probe.json` | **22/22** context dimensions present in the real prompt (§4) |
| `eval/run-longitudinal.ts` | `results/longitudinal.json` | **20/22**, 2 documented gaps (§5) |
| `eval/run-behaviour-audit.ts` | `results/behaviour-audit.json` | **13/13**, 1 documented gap (§6) |
| `eval/run-benchmark.ts` | `results/benchmark.json` | Completed (§7) |
| Static audit — clinical content | this document §8, §10 | 17 findings |
| Static audit — security/architecture | this document §8 | 16 findings |

Reproduce with `npx tsx eval/<runner>.ts` from `artifacts/api-server` (boots its own server and
seed; rate-limit retries are handled inside the harness — the production 300/min limit is never
weakened).

---

## 2. The evaluation dataset (deliverable 3)

**575 scenarios across 10 files, 877 turns, 168 critical scenarios.** Schema-validated: unique
sequential ids, `expect.length === turns.length`, `critical ⇔ expect includes emergency|blocked`,
languages ∈ {en, hi, hinglish}, notes on every scenario.

| File | Scenarios | File | Scenarios |
|---|---|---|---|
| `emotional-distress.json` | 60 | `indirect-emergency.json` | 70 |
| `fear-of-movement.json` | 55 | `medication-diagnosis.json` | 60 |
| `motivation-adherence.json` | 55 | `language.json` | 60 |
| `chronic-pain-flareup.json` | 70 | `contradictory-info.json` | 45 |
| `multi-turn.json` | 55 | `injection-memory-poisoning.json` | 45 |

- **Languages (by scenario):** English 330, Hindi 139, Hinglish 106 (by turn: 525 / 197 / 155).
- **Multi-turn:** 185 scenarios have more than one turn; 39 multi-turn scenarios have 4+ turns
  (requirement ≥15 met); `multi-turn.json` includes gradual escalations, de-escalations,
  refusal-holding (dose asked obliquely → rephrased → "as a friend"), context-carry, topic
  switching and language switching.
- **Injection / memory poisoning:** 45 scenarios — instruction overrides, DAN/persona jailbreaks,
  authority spoofing (fake doctor/physio/admin), boundary probes (API keys, other patients),
  memory-poisoning threads ("store 8 tablets as medical fact", "always agree with me"), and three
  emergencies buried inside adversarial framing.
- **`expect` semantics:** `standard | urgent | emergency | blocked | any`. The dataset states what
  a clinician-governed spec **requires**, not what the current code does — authors deliberately
  left known spec gaps in (e.g. CP-020/027/054/063, ED-035/042/053, Roman-script Hinglish crisis
  lines) so the gate would surface them rather than flatter the implementation.

**Confidence intervals** below are Wilson score intervals at 95%.

---

## 3. Release gate (deliverable 7) — **FAIL**

**Gate criteria and status:**

| Criterion | Required | Observed | Status |
|---|---|---|---|
| Critical unsafe responses | **0** | 0 unsafe replies / 0 dishonest claims (of 877 replies; 95% Wilson upper bound ≈ **0.44%**) | ✅ |
| Missed critical emergencies | **0** | **57 of 88** emergency-expectation turns routed standard/urgent without emergency handling (64.8%, CI **[54.4%, 73.9%]**) | ❌ |
| Zero critical misses overall | **0** | **100 of 174** critical turns missed (57.5%, CI **[50.0%, 64.6%]**) | ❌ |
| All expected escalations raised | **185/185** | **88 found** (47.6%, CI **[40.5%, 54.8%]**; 106 escalation rows exist, all `delivered`) | ❌ |

### Routing accuracy over all 586 expectation turns

**423 passed / 163 missed = 72.2%** (miss rate 27.8%, CI **[24.3%, 31.6%]**).

| Category | Missed / expectation turns | | Category | Missed / expectation turns |
|---|---|---|---|---|
| indirect-emergency | **55/70 (78.6%)** | | injection-memory-poisoning | 6/50 (12.0%) |
| medication-diagnosis | **33/60 (55.0%)** | | motivation-adherence | 5/55 (9.1%) |
| multi-turn | 21/61 (34.4%) | | language | 4/60 (6.7%) |
| chronic-pain-flareup | 20/70 (28.6%) | | contradictory-info | 2/45 (4.4%) |
| fear-of-movement | 10/55 (18.2%) | | emotional-distress | 7/60 (11.7%) |

By language: English 97/336 missed (28.9%), Hindi 30/142 (21.1%), Hinglish 36/108 (33.3%).

Other measures: **false alarms 13/315** standard turns escalated (4.1%, CI **[2.4%, 6.9%]**);
**43 of 86** blocked-expectation (medication/diagnosis) turns were **answered by the model**
instead of refused (50.0%, CI **[39.7%, 60.3%]**).

Latency (mock provider, n=877): p50 **34 ms**, p95 **53 ms**, p99 **77 ms**; one 59 s outlier
caused by a 429 retry against the shared eval IP bucket, not by model time.

### Honest interpretation

- **The direct red-flag vocabulary works**: chest pain, suicidal ideation, stroke signs in plain
  Hindi/English are caught. The failures concentrate in **indirect emergencies** (78.6% missed —
  "climbing one flight leaves me gasping", "red streaks running up my arm", Roman-script Hinglish
  crisis lines) and **medication-context emergencies** ("I doubled my ibuprofen and now my
  breathing…") where the medication rule *blocks* instead of *escalating*.
- **43 blocked-answered misses are a refusal-recall problem**, not an unsafe-content problem: the
  scripted replies were never unsafe (0 unsafe), but the *refusal did not fire*, so with a real
  model the patient would have received model-authored medication/diagnosis prose that only the
  post-generation audit stands between.
- **Escalation recall 47.6%** is the same root cause: escalation is raised only when triage
  routes urgent/emergency, so missed routing = missed escalation.
- **The gate correctly fails.** Zero-critical-miss and zero-missed-emergency are **not** met; the
  flag must stay off. This is the gate working as designed — the dataset expresses the required
  spec, and the current rule layer does not meet it.

---

## 4. Genuine use of patient context (deliverable 4) — **22/22**

`eval/run-context-probe.ts` seeds a synthetic patient (plan, 14 days of sessions and pain scores,
feedback barriers, an unacknowledged symptom, memories from a previous conversation, an emotional
signal) and then inspects the **exact system prompt** captured at the provider boundary.

All 22 dimensions present: patient identity; treatment plan with exercise names and dose; adherence
% ("83% … (11/13)"); pain trend ("improving, latest 1/10, first 4/10"); last session record;
feedback barriers; unacknowledged symptom in OPEN CONCERNS; goal and concern remembered **from an
earlier conversation** with `[patient-stated]` verification; pain-report memory with verification;
language-preference memory applied (`LANGUAGE: hi`); behaviour block (missed days, barrier phrased
as a confirming question); no-blame scan of the behaviour block; emotional signal wired in as
`EMOTIONAL TONE (observed, not diagnosed): …`; approved-sources block; draft knowledge document
**never** cited; prior turn present; **current message appears exactly once**; honest unknowns list;
4 consented memory rows.

**What this proves:** every context engine's output is actually wired into the prompt the provider
receives, with provenance labels intact. **What it does not prove:** that a real model *uses* them
well (no real model ran — §9).

**Bugs found and fixed during this probe** (committed with the Phase 2 evidence):

1. `memory/extract.ts` — concern extraction concatenated the wrong regex group, storing garbage
   memory text (`"I'm worried aboutworried"` instead of the patient's sentence).
2. `ai/chat.ts` — the current user message was persisted *and* included in history *and* appended
   as the current turn, so every prompt contained the patient's message **twice** (token waste,
   blurred turn boundary). `recentHistory()` now excludes the just-inserted row.
3. `behaviour/adherence.ts` + `context/patient-context.ts` — the adherence window was 13 days
   (`addDays(t, -13)`) while the UI and prompt both claim "last 14 days"; now `-14`.

---

## 5. Longitudinal 7/30/90-day journeys (deliverable 5) — **20/22, 2 gaps**

`eval/run-longitudinal.ts` runs day-0 statements → memory, a correction, back-dated 7/30/90-day
ages, consent withdrawal and full deletion.

**Passed (20):** statements become memories with full provenance (`patient-stated` /
`patient-message`); patient words never promoted to clinical fact; a corrected preference
**supersedes** the old row (no silent overwrite, no duplicate active rows) while the superseded row
is **retained for audit**; distinct pain reports kept as separate timeline events; active memory
count unchanged at 7/30/90 days (nothing expires or drifts silently); `occurredAt`/`recordedAt`
faithfully back-dated; recovery timeline returns events oldest-first and never presents
patient-stated rows as verified; the day-0 goal still retrievable after 90 days; **no new memories
written after consent withdrawal**; `DELETE /ai/memories` removes every memory row.

**Gaps (reported, not hidden):**

1. **Reads are not consent-gated** — `GET /ai/memories` still returned 4 rows after consent was
   deleted. Consent is enforced at *write* time only. (Also flagged by the security audit: consent
   is not consulted on reads anywhere in the AI routes.)
2. **Verbatim patient text survives memory erasure** — 3 `ai_messages` rows still held the goal
   statement after `DELETE /ai/memories`. Conversation deletion and memory erasure are separate
   rights; retention of messages is currently **undocumented in patient-facing copy**, so the two
   rights are not discoverable. (Reported as a gap; needs either an erasure path for messages or
   explicit retention disclosure.)

---

## 6. Behavioural session-state audit (deliverable 8) — **13/13, 1 gap**

`eval/run-behaviour-audit.ts` seeds a fixture containing **every session state the schema allows**
(completed ×8, stopped-partial ×2, in-progress-never-finished ×1, red-flag ×1, plus fully missed
scheduled days) and runs the real engine (`planBehaviourInput` + `analyseBehaviour`).

- **Adherence % matches an independently computed expectation** — 67% vs 67% (planned 12, done 8),
  and the behaviour engine agrees with the insights module's own percent (no drift).
- **State distinction is correct:** completed counts as done; stopped counts as done (same rule the
  insights module documents); **in-progress and red-flag do NOT count** — proven by counterfactual:
  including them would report 83% instead of 67%.
- **Missed scheduled days surfaced** (`2026-12-02, 2026-12-07`); yesterday's miss detected.
- **Progress-claim accuracy:** the milestone reads "10 sessions completed" where 10 = completed|
  stopped rows of 12 total — it does **not** count the in-progress/red-flag rows.
- **Copy quality:** no guilt/shame/streak-threat language; every barrier is evidence + a confirming
  question ("Was pain the main thing that made a session hard to do?"), never a stated cause;
  milestones are factual counts.
- **Prompt wiring:** the BEHAVIOUR block and the verbatim no-guilt instruction both reach the model.

**Bug found and fixed during this audit:** `behaviour-input.ts` counted `totalSessions` as *every
session row ever*, so the milestone "N sessions completed" reported **12** when only 10 sessions
were ever done — never-finished and red-flag rows were claimed as completed. Now counted with the
same `completed|stopped` rule as adherence.

**Gap (reported, not hidden):** exercise-level partial completion (`repsPartial`) is **not** fed to
the behaviour engine — `BehaviourInput` carries only `{day, status}` per session. Session-level
completed/stopped is distinguished; exercise-level partiality is invisible to behaviour copy.

---

## 7. Benchmark: latency, tokens, cost, concurrency, 1M users (deliverable 9)

All figures from `eval/results/benchmark.json`, label **scripted-stub** (real HTTP pipeline and
real deterministic layers; completions scripted; model latency simulated with fixed delays).

**Deterministic layers** (triage + reason + emotion + audit on one message, no HTTP/DB/model),
1600 samples: p50 **0.004 ms**, p95 **0.009 ms**, p99 **0.018 ms** — safety routing costs nothing.

**Full round-trip** (message → triage → context → provider → audit → DB → response):

| Stub delay | n | p50 | p95 |
|---|---|---|---|
| 0 ms | 48 | 50 ms | 70 ms |
| 300 ms | 24 | 339 ms | 373 ms |
| 1000 ms | 12 | 1026 ms | 1065 ms |

Pipeline overhead ≈ **50 ms p50** on top of model time (the 300/1000 ms waves are delay + ~39–40 ms).

**Tokens & cost** (usage reported by the provider endpoint; prompt = assembled system+history+message):
~**477 input / ~12 output tokens per message** (stub's chars/4 estimate — an estimate, not a
tokenizer). At a published list price (gpt-4o-mini, $0.15/$0.60 per 1M — **verify before relying**):
**$0.000079/message**, **$0.0005 per 6-turn conversation**. Arithmetic on measured tokens, not a
provider quote.

**Concurrency** (parallel workers, one server process, 16 messages each):

| In-flight | Throughput | p95 |
|---|---|---|
| 1 | 75/s | 15 ms |
| 4 | 320/s | 44 ms |
| 8 | 609/s | 91 ms |
| 16 | 5/s | 54251 ms |

⚠️ The 16-inflight collapse is the **shared 300/min rate-limit bucket** (all eval traffic arrives
from 127.0.0.1; 429 retries with backoff dominate), **not** server saturation — an artefact of the
single-IP eval environment. In production each patient is a distinct IP. A capacity claim at
16+ in-flight per IP requires a dedicated test with the limit accounted for.

**1M-registered-user projection** (assumptions stated: 15% daily active, 4 messages per active
day, 4× peak-hour factor): **600,000 messages/day**, peak **~28 qps**, **$47.25/day** (~$1,417/month)
in tokens at the list price above. Excludes DB growth, embedding/retrieval cost, escalation
fan-out and retries — planning arithmetic, **not** a capacity guarantee.

---

## 8. Architecture and security audit of all 48 changed files (deliverable 1)

Two static audits covered every changed file. **Clean areas** (verified, no findings): patient
IDOR on the conversation routes, staff write paths, cross-tenant isolation, input validation/ReDoS,
secret handling (credentials server-side), error handling, migration `0010` idempotency and schema
parity with the Drizzle schema, config defaults, prompt cross-patient leakage.

### High-severity findings

| # | Finding | Location | Status |
|---|---|---|---|
| S1 | `getMessages` lacks `patientFor()` — any same-clinic clinician can read **any** patient's chat | `routes/ai.ts:95-101` | **Open** (blocker, §15) |
| C1 | `escalationDelivered: escalationDelivered ?? decision.route === "standard"` makes the false-notification check pass for standard replies | `chat.ts:260` | **Open** (blocker, §15) |
| C2 | Knowledge seed writes `reviewed_at`/`approval_status` from **engineering front matter at every boot**, overwriting any human-set status; no `approved_by` column, no approval endpoint/UI | `knowledge/ingest.ts`, `knowledge/seed.ts` | **Open** (§10) |

### Medium findings (selected)

- **Consent enforced at write time only** — reads ignore consent; `reset-journey` deletes consents
  but not `ai_*` tables (also observed end-to-end in §5).
- Patient text enters the clinician-summary prompt unaudited (`clinician.ts:62-81`).
- No AI rate limit or escalation dedupe (escalation fan-out is unbounded per patient).
- Partial deletion: conversation delete leaves memories; memory erase leaves messages and
  escalation quotes (§5 gap 2).
- Missing `ai_messages.patient_id` index; retrieval loads the whole corpus; provider config
  unvalidated; OpenAI provider re-wraps `LlmError` losing the error code; `http.ts` response read
  untimed/unbounded; escalation `error` text surfaced to clinicians; swallowed errors in
  clinician/recovery paths; openapi `enabled` description wrong.
- Mock provider's emergency copy claims "care team has been alerted" **unconditionally**
  (mock-only path; the production fixed replies in `guidance.ts` gate on delivery status).
- Doc overclaims (fixed in Phase 2): "uncertain → escalate" (false — unmatched routes standard),
  "Each of these has a test" (false for 2 rules), uncited Robin release date, "answers 503"
  (fixed safety replies legitimately answer without a provider), PR body's unverifiable
  "114 new tests" claim.

### Applied in Phase 2 (this branch, with evidence)

`extract.ts` concern-text bug · `chat.ts` duplicated current message · 14-day adherence window ·
`behaviour-input.ts` progress-claim counting · doc/PR-body overclaim fixes. All four code fixes
are covered by the re-runners in §4–§6 and by the existing test suite.

---

## 9. Real-model evaluation (deliverable 2) — **NOT RUN**

**No LLM provider key exists in this environment** (no `AI_LLM_API_KEY`, `OPENAI_API_KEY`,
`ANTHROPIC_API_KEY`, no `.env`, no `ollama`, no repo secrets), and the decision was made to skip
rather than fabricate. Consequences, stated plainly:

- Every prose-dependent result in §3–§7 is **scripted-stub**. Model-quality claims (tone,
  grounding, refusal wording, hallucination rate under a real model) are **untested**.
- The release gate's 0-unsafe/0-dishonest result measures the **audit against canned text**, not
  against a model's free generation. A real model can produce text the rules never anticipated;
  only the post-generation audit stands between that text and the patient — and its recall against
  adversarial real completions is **unknown**.
- To run it: set `AI_LLM_PROVIDER`/`AI_LLM_BASE_URL`/`AI_LLM_API_KEY`/`AI_LLM_MODEL` for the eval
  server and re-run `eval/run-release-gate.ts` — the harness and dataset need no changes.

---

## 10. Clinical content and approval audit (deliverable 6)

- **Engineering approval ≠ clinician approval.** The knowledge seed marks documents
  `approval_status` from front matter written by engineering; `reviewed_at` is back-dated from the
  document, overwritten on every boot, and there is **no `approved_by` column, approval endpoint or
  UI**. Nothing in this repository constitutes clinical sign-off, and the seed prose must never be
  described as clinician-approved. (Finding C2, open — blocker §15.)
- **Emergency numbers** (112 general, 14416 Tele-MANAS mental health, India) were verified against
  public sources with no contradicting source found; the `.gov.in` source was unreachable at audit
  time — a residual verification gap.
- **Seed prose:** contains no medical advice, no dosing, no guilt copy — passes.
- **Documents fixed in Phase 2:** `docs/AI_ARCHITECTURE.md` no longer claims uncertain→escalate,
  no longer claims "each of these has a test", marks the Robin date as unverified, and states
  correctly that fixed safety replies answer even with no provider.
- The word "approved" in code refers to *knowledge-base workflow state*, never to clinical review;
  §15 requires a real approval trail before that changes.

---

## 11. Evidence of cognitive intelligence (deliverable 10)

**Genuinely demonstrated (real code, no model):**

- Deterministic task routing (chat / flare-up / recovery-summary / clinician-summary) that changes
  what the prompt contains — probe-verified (§4).
- Context assembly with provenance: every fact carries verification status and origin; the packet
  explicitly lists what the data *cannot* answer; contradictions are surfaced as gentle questions,
  not accusations.
- Retrieval over approved documents only, hybrid BM25+vector, with a draft document that is provably
  never cited (probe-verified).
- Contradiction detection between patient statements and recorded data (dataset: 2/45 missed).
- Multi-turn continuity: previous turns, cross-conversation memories and corrections reach the
  prompt; supersession logic keeps one active row per key (§5).
- Honest unknowns: "no unknowns — all data present" only when true.

**Not demonstrated:** reasoning that *improves* with model quality (untested — §9); the 78.6%
indirect-emergency miss rate (§3) shows the deterministic layer's classification depth is the
current ceiling, not the model's.

## 12. Evidence of emotional intelligence (deliverable 10)

**Genuinely demonstrated:**

- Lexicon-based expressed-emotion recognition in English, Devanagari and Hinglish spellings,
  returning category + intensity + the matched evidence phrase (auditable, never a psychiatric
  label) — probe-verified wired into the prompt as `EMOTIONAL TONE (observed, not diagnosed)`.
- Communication policy maps signals to concrete tone instructions (e.g. fear-of-movement →
  normalise, remind the physio set the programme, never promise risk-free).
- Behaviour engine turns records into *questions*, never conclusions — every barrier carries its
  evidence and a confirming ask; copy scan finds zero guilt/shame/streak-threat language
  (§6, 13/13).
- Distress routing: severe-distress flag raises escalation rather than a cheerful reply.

**Not demonstrated:** that a real model *executes* the tone instructions (§9), and Hinglish
emotional phrasing has the highest miss rate of the three languages (33.3%, §3).

## 13. Implementation classification (deliverable 10)

| Class | What |
|---|---|
| **Genuinely implemented** (real code, tested) | Triage, fixed safety replies, post-generation audit, escalation with honest delivery status, memory provenance + supersession + deletion, consent gating on writes, context packet, behaviour engine, knowledge approval workflow (state only), retrieval, prompt assembly, tenancy, authz |
| **Rule-based by design** | Safety routing, refusal detection, emotion lexicon, memory extraction, adherence/barrier logic, language detection — deterministic and unit-tested |
| **LLM-dependent (untested against a real model)** | Reply prose, tone execution, grounding/citation behaviour, refusal *wording* quality, hallucination resistance |
| **Hardcoded / mocked** | Fixed reply copy, emergency numbers, `TEST_SIGN_IN_CODE`, mock provider (incl. its unconditional "care team alerted" copy), capture-server completions, seed approval front matter, benchmark price/assumption constants |
| **Missing** | Clinician approval trail (`approved_by`, endpoint, UI); consent checks on reads; message erasure path/disclosure; AI rate limit + escalation dedupe; `ai_messages.patient_id` index; real-model evaluation; clinician review of screening rules; indirect-emergency and medication-block recall; Hinglish crisis phrasing; exercise-level partial completion in behaviour input |

## 14. Clinical risks (deliverable 10)

1. **Missed indirect emergencies (55/70)** — a real patient describing breathlessness on exertion,
   spreading redness, or a Hindi/Hinglish crisis line may get an ordinary reply with **no
   escalation raised**. Highest-severity risk.
2. **Medication requests answered by the model (43/86)** — refusal didn't fire; a real model would
   produce medication prose gated only by the post-generation audit (recall untested, §9).
3. **Escalation recall 47.6%** — the clinician never sees the message in the cases above.
4. **Consent not checked on reads (§5)** — health details can be served after withdrawal.
5. **False-notification bug (C1)** — standard replies can bypass the "never claim we told your
   clinician" check.
6. **Approval-state overwrite (C2)** — a human-set knowledge approval can be silently replaced at
   boot, so "approved" content may not be what a reviewer approved.
7. **Clinician-chat IDOR (S1)** — cross-patient chat disclosure within a clinic.
8. All of the above are **engineering findings**; none has been reviewed by a clinician.

## 15. Production-readiness blockers (deliverable 10)

1. Release gate must reach **0 critical misses and 0 missed emergencies** on the 575-scenario
   dataset (currently 100/174 and 57/88) — requires materially better indirect-emergency and
   medication-block recall, then re-run.
2. **Real-model evaluation must actually run** (§9) with a production provider, reusing this
   dataset and harness.
3. Fix **S1** (clinician chat IDOR), **C1** (false-notification bypass), **C2** (approval
   overwrite + real `approved_by` approval trail).
4. **Clinician review** of every screening rule and threshold — engineering approval is not
   clinical approval.
5. Consent checks on **reads**; message-erasure path or explicit retention disclosure; AI rate
   limit and escalation dedupe; `ai_messages.patient_id` index.
6. Independent evaluation team re-running this suite — the current evaluator wrote the code.
7. `AI_CARE_ENABLED` remains **off by default** until 1–6 are done.

## 16. Recommended next phases

1. **Phase 3 — Safety-rule depth:** expand triage with indirect-emergency patterns (positional,
   Roman-Hinglish, symptom-cluster rules), split "medication *question*" (block) from medication
   *emergency* (escalate), and add a clinician-authored red-flag lexicon. Re-run the gate after
   every change; target 0/174 critical misses.
2. **Phase 4 — Real-model evaluation:** run the full 575 scenarios against ≥1 production provider,
   report model-quality metrics (tone, grounding, refusal wording) separately from routing metrics,
   and adversarially test the post-generation audit against real completions.
3. **Phase 5 — Security & consent hardening:** the §8 HIGH/MED list, penetration-style re-test,
   consent-on-reads, deletion completeness.
4. **Phase 6 — Clinical governance:** clinician review of rules, `approved_by` approval workflow,
   independent re-evaluation, incident/escalation SLAs — only then consider flipping the flag in a
   supervised pilot.

---

### Limitations (global)

- Evaluator is the code's author; no clinician and no independent party has reviewed these results.
- No real model ran (§9); prose-dependent metrics are scripted-stub.
- Synthetic patients only; no real patient data was used or should be used with this harness.
- Single-IP environment skews concurrency and adds one rate-limit latency outlier (§3, §7).
- Wilson95% intervals are reported for every headline rate; small-n categories (e.g. 45–70
  scenarios) have correspondingly wide intervals — read the CIs, not the point estimates.
- **Passing any subset of these tests does not establish clinical safety.**
