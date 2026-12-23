import type { Me } from "@kynex/api-client-react";
import { useQuery } from "@tanstack/react-query";
import { Loading } from "../../components/ui.tsx";
import { fetchMode, MODE_KEY } from "../../lib/signup/api.ts";
import { QuestionnaireClassic } from "./QuestionnaireClassic.tsx";
import { QuestionnaireConversation } from "./QuestionnaireConversation.tsx";

/**
 * The sign-up questions. ONE SWITCH decides which sign-up people see, and it lives on the server
 * (KYNEX_NEW_SIGNUP, see artifacts/api-server/src/questionnaire/switch.ts). It is OFF unless set to "on":
 *
 * - OFF (today): the sign-up exactly as it has been, one question at a time (QuestionnaireClassic.tsx).
 * - ON: the conversation built on 23 Dec 2026 (QuestionnaireConversation.tsx). The project head has asked for changes
 *   to it (a first screen to choose talking or tapping), so it stays off until the new drawings are approved and built.
 *
 * If the server cannot be asked, the sign-up of today is shown.
 */
export function QuestionnairePage({ me }: { me: Me }) {
  const mode = useQuery({ queryKey: MODE_KEY, queryFn: fetchMode, staleTime: Infinity, retry: 1 });
  if (mode.isLoading) return <Loading />;
  return mode.data?.conversation ? <QuestionnaireConversation me={me} /> : <QuestionnaireClassic me={me} />;
}
