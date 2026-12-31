-- Research neck measurement stored beside a mobility test (31 Dec 2026, docs/cervical/). Null = not measured.
-- Additive; safe to run again.
ALTER TABLE "mobility_tests" ADD COLUMN IF NOT EXISTS "cervical" jsonb;
