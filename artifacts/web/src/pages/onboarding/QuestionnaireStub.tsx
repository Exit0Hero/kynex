import type { Me } from "@kynex/api-client-react";
import { Link } from "wouter";

/** Placeholder until the questionnaire is built (Sprint 1, PR 5). Keeps the Start button working. */
export function QuestionnaireStub({ me }: { me: Me }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 px-5 py-10 text-center">
      <h1 className="text-2xl font-semibold tracking-tight">Questionnaire</h1>
      <p className="text-sm text-ink-soft">
        {me.displayName}, the questionnaire opens here. It is built in the next update.
      </p>
      <Link href="/" className="text-brand-700 underline">
        Back to home
      </Link>
    </main>
  );
}
