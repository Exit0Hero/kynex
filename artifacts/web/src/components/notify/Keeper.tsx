import { getListNotificationsQueryKey, type Me } from "@kynex/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { useLocation } from "wouter";
import { useLang } from "../../lib/lang.ts";
import { allowHere, pushHere, useNotifySettings, useSaveNotify } from "../../lib/notify.ts";
import { onNotificationOpened } from "../../lib/push.ts";

/** Pages a tapped notification must never take the patient away from. */
export const busyPage = (path: string) => path === "/session" || path === "/movement-tests" || path.endsWith("/try") || path.startsWith("/questionnaire");

/**
 * Nothing to see. While a patient is signed in it keeps this phone's address up to date, keeps the messages in the
 * app's language, and opens the right page when a notification is tapped. It never asks the phone's question.
 */
export function NotificationsKeeper({ me }: { me: Me }) {
  const s = useNotifySettings();
  const { save } = useSaveNotify();
  const qc = useQueryClient();
  const [lang] = useLang();
  const [, navigate] = useLocation();
  const saved = useRef<string>(me.language);
  const tried = useRef(false);

  useEffect(() => onNotificationOpened(navigate, () => busyPage(window.location.pathname)), [navigate]);

  useEffect(() => {
    if (!s?.on || saved.current === lang) return;
    saved.current = lang;
    void save({ language: lang }).then(() => qc.invalidateQueries({ queryKey: getListNotificationsQueryKey() }));
  }, [s?.on, lang, save, qc]);

  // Signed in again on a phone that already said yes: save its address again, without a question.
  useEffect(() => {
    if (!s?.publicKey || !s.saidYes || s.deviceSaved || tried.current || pushHere() !== "on") return;
    tried.current = true;
    void allowHere(s.publicKey).then(() => save({ language: lang }), () => undefined);
  }, [s, save, lang]);
  return null;
}
