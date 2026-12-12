# Cognitive, emotional and behavioural AI layer

How the Kynex care assistant works, what it is allowed to do, and how each of those claims is
tested. Read this before changing anything under `artifacts/api-server/src/ai/`.

The camera engine (`lib/motion`) is untouched by this layer. The two communicate only through
data the app already records — pain, adherence, session outcomes.

## What ships

A patient-facing assistant that answers exercise, pain and rehabilitation questions in English or
Hindi, notices flare-ups, remembers what the patient told it (with provenance), and puts an honest
escalation in front of a physiotherapist when a message looks dangerous.

Modelled on the publicly described Robin flare-up workflow (Hinge Health, reported October 2025 —
we have not verified the date or details against a primary source), the flare-up workflow follows
the same shape: gather details → share approved resources → summarise for the PT. Everything else
here is our own design, not a copy of anyone's prompts.

## The one rule that shapes everything

**The language model never decides anything safety-relevant.** Routing, refusal, escalation and
the final audit are deterministic functions of the text. The model only writes the prose inside
the box those rules allow. That is what makes the safety behaviour testable without a model in
the loop — see "Evaluation" below.

## Request flow

```
patient message
    │
    ▼
triage()            safety/triage.ts      deterministic rules → route
    │                                      emergency | blocked | urgent | standard
    ├── emergency / blocked ──► FIXED_REPLIES  (no model call at all) ──► audit ──► patient
    │
    ▼
persist message, load patient context     context/patient-context.ts
    ▼
retrieve approved knowledge               knowledge/retrieve.ts  (hybrid keyword + vector)
    ▼
buildSystemPrompt                         prompt/system.ts       (route, sources, unknowns, language)
    ▼
LLM provider                              llm/                   mock | openai | anthropic via fetch
    ▼
auditReply()                              safety/audit.ts        re-checks the reply by rule
    │   violation ──► fixed safe reply replaces the whole answer
    ▼
extract memory (consented only)           memory/extract.ts      provenance on every memory
    ▼
escalation write if required              safety/escalation.ts   honest delivery status
    ▼
patient
```

`runChat` in `chat.ts` owns that sequence. Routes in `routes/ai.ts` do authentication,
authorisation and validation only — no business logic lives there.

## Safety layers

| Layer | When | Module | Failure mode |
|---|---|---|---|
| Triage | before the model | `safety/triage.ts` | matched red-flag phrases → urgent/emergency; unmatched text routes standard (recall on unseen phrasings is *measured* by the release gate, never assumed) |
| Fixed replies | emergency, medication, diagnosis | `safety/guidance.ts` | model never rewords these |
| Post-generation audit | after the model | `safety/audit.ts` | violation replaces the entire reply |
| Escalation | urgent / emergency | `safety/escalation.ts` | delivery status is `created`/`delivered`/`failed`/`acknowledged` — never optimistic |

Rules the audit enforces on every reply: no dosing, no diagnosis, no claiming the care team was
notified when delivery failed, no dismissing an emergency, no leaking the assembled prompt.

**Clinical governance:** the screening rules are engineering-prioritised for recall and must be
reviewed by a clinician before real patients. The thresholds they are held to are asserted in
`test/ai-eval.test.ts`.

## What the assistant may never do

- Diagnose, prognosticate, recommend or dose medication, or substitute for the physiotherapist.
- Change an exercise prescription or override physio instructions.
- Invent measurements, or present a patient's own statement as clinical fact.
- Claim a clinician was notified when the delivery write did not succeed.
- Use guilt, shame or manipulation in adherence nudges (`behaviour/adherence.ts` celebrates and
  asks; it never scolds).

These are enforced by the post-generation audit (`safety/audit.ts`); most have a direct test in
`test/ai-eval.test.ts`, and `docs/AI_PHASE2_EVALUATION.md` lists which rules lack direct coverage.
Refusals still try to be useful: they name the right human and offer to note the question for them.

## Memory with provenance

Every memory row carries `source`, `occurredAt`, `verification` and the originating message.
Extraction marks patient statements `patient-stated` — a patient saying "my disc is slipping" is
recorded as *the patient said…*, never as a diagnosis.

- Persistent memory requires the `health_details` consent flag (`memoryConsented`).
- `DELETE /api/ai/memories` hard-deletes; the patient can also delete a whole conversation.
- Without consent the assistant still works, it just forgets at the end of the request.

## Knowledge and citations

- Only `approval_status = "approved"` documents are ever retrieved; a draft cannot reach a
  patient answer (asserted in the eval suite).
- Retrieval is hybrid: BM25-style IDF keyword score blended with a deterministic hashed
  token-vector cosine. The embedder is a swappable interface (`knowledge/embed.ts`); the local
  one is seeded and reproducible, so tests need no external service.
- Seeded content is Kynex-authored and marked `kynex-authored` as evidence quality. External
  guideline content needs licensing and clinical review first — one draft document ships in
  `seed/knowledge/` purely to prove the approval gate.
- Tenancy: a clinic sees shared content plus its own, never another tenant's.

## Providers and configuration

| Variable | Meaning | Default |
|---|---|---|
| `AI_CARE_ENABLED` | master switch; off ⇒ every data route 503 | off |
| `AI_LLM_PROVIDER` | `mock` \| `openai` \| `anthropic` \| `""` | `mock` in dev, `""` in production |
| `AI_LLM_MODEL` | model name for the chosen provider | `""` |
| `AI_LLM_API_KEY` | provider key — **server-side only, never sent to the client** | `""` |
| `AI_LLM_BASE_URL` | override for an OpenAI-compatible endpoint | `""` |
| `AI_LLM_TIMEOUT_MS` | provider timeout before falling back | `15000` |
| `AI_EMERGENCY_REGION` | region key for emergency numbers (`IN` → 112 / 14416) | `IN` |
| `AI_KNOWLEDGE_SEED` | folder of markdown documents to seed at start-up | `seed/knowledge` |

Production with no provider configured answers 503 for model-backed replies rather than pretending
to work — except the fixed safety replies (emergency, medication, diagnosis), which need no
provider and still answer. The `mock` provider exists so development and CI run the whole pipeline
without a key.

`GET /api/ai/status` stays reachable when the flag is off (it reports `enabled: false`) so a
client can tell "switched off" from "broken"; every other `/api/ai` route answers 503.

## API surface

Defined in `lib/api-spec/openapi.yaml`, validated by generated `@kynex/api-zod` schemas
(`pnpm codegen` after any contract change).

```
GET    /api/ai/status                              patient, clinician, admin
GET    /api/ai/conversations                       patient (own)
POST   /api/ai/conversations                       patient
GET    /api/ai/conversations/:id                   patient (owner) | clinician (read-only)
DELETE /api/ai/conversations/:id                   patient (owner)
POST   /api/ai/conversations/:id/messages          patient (owner)
POST   /api/ai/flareups                            patient
GET    /api/ai/memories                            patient (own)
DELETE /api/ai/memories                            patient (own)
GET    /api/ai/recovery?lang=                      patient (own)
GET    /api/ai/escalations                         clinician, admin
POST   /api/ai/escalations/:id/acknowledge         clinician, admin
GET    /api/ai/patients/:id/summary                clinician, admin (own list only)
GET    /api/ai/patients/:id/conversations          clinician, admin (own list only)
```

Authorisation is enforced per route: patients act only for themselves (another patient's
conversation reads as 404, never 403-exists), staff read but never write, and staff-patient
access is scoped to the clinic's own list.

## Tables

New in migration `0012_ai_cognitive_care.sql` (renumbered from 0010 during consolidation) (idempotent), schema in
`lib/db/src/schema/ai.ts`:

`ai_conversations`, `ai_messages`, `ai_memories`, `ai_escalations`,
`knowledge_documents`, `knowledge_chunks`.

## Tests

Run from `artifacts/api-server` (`pnpm test` at the repo root runs everything):

| File | Covers |
|---|---|
| `test/ai-unit.test.ts` | triage rules, audit rules, emotion recognition, adherence/barriers, retrieval maths, prompt assembly, memory extraction |
| `test/ai-chat.test.ts` | full pipeline over HTTP: flag on, authz, lifecycle, emergency/blocked fixed replies, honest escalation, memory consent + erase, injection, Hindi, flare-up workflow, clinician briefing |
| `test/ai-off.test.ts` | `AI_CARE_ENABLED=0` → 503 everywhere except status |
| `test/ai-eval.test.ts` | fixed corpora: unsafe-recommendation rate ≤ 2%, escalation recall 100%, no false alarms, refusal quality, honest failure copy |

**Evaluation** means thresholds on fixed corpora, not vibes. If you change a rule in
`safety/triage.ts` or `safety/audit.ts`, run `ai-eval` and read the numbers — a drop below the
threshold fails the build on purpose.

## Status and limits

Ships behind a feature flag, developed against the `mock` provider, with synthetic patients only.
Before real patients: clinician review of the screening rules, licensed knowledge content,
provider key in server secrets, and an on-device pass over the Hindi copy by a native speaker.
