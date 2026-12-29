import type { Me } from "@kynex/api-client-react";
import { useQuery } from "@tanstack/react-query";
import { Loading } from "../../components/ui.tsx";
import { fetchMode, MODE_KEY } from "../../lib/signup/api.ts";
import { QuestionnaireClassic } from "./QuestionnaireClassic.tsx";
import { QuestionnaireConversation } from "./QuestionnaireConversation.tsx";
import { QuestionnaireTwelve } from "./QuestionnaireTwelve.tsx";

/**
 * The sign-up questions. ONE SWITCH decides which sign-up people see, and it lives on the server
 * (KYNEX_NEW_SIGNUP, see artifacts/api-server/src/questionnaire/switch.ts):
 *
 * - Not set (today): the project head's 12 questions, by talking or by tapping (QuestionnaireTwelve.tsx), approved and
 *   switched on 23 Dec 2026.
 * - "off": the sign-up as it was before, one question at a time from the published sheet (QuestionnaireClassic.tsx).
 * - "conversation": the earlier conversation (QuestionnaireConversation.tsx), replaced by the 12 before any patient
 *   saw it and kept only so its checks keep running.
 *
 * If the server cannot be asked, the sign-up of before is shown, because it needs nothing the server may lack.
 */
export function QuestionnairePage({ me }: { me: Me }) {
  const mode = useQuery({ queryKey: MODE_KEY, queryFn: fetchMode, staleTime: Infinity, retry: 1 });
  if (mode.isLoading) return <Loading />;
  if (mode.data?.mode === "twelve") return <QuestionnaireTwelve me={me} />;
  return mode.data?.conversation ? <QuestionnaireConversation me={me} /> : <QuestionnaireClassic me={me} />;
}
