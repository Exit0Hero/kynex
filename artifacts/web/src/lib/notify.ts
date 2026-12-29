import {
  getGetNotificationSettingsQueryKey,
  getListNotificationsQueryKey,
  saveNotificationDevice,
  updateNotificationSettings,
  useGetNotificationSettings,
  useListNotifications,
  type NotificationSettings,
  type UpdateNotificationSettingsRequest,
} from "@kynex/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import { must, ok } from "./api.ts";
import { pushHere, turnOnPush, type PushHere } from "./push.ts";
import type { Lang } from "./voice.ts";

/** Notifications for the screens: the patient's choices, the list with its count, and the times in words. */

export function useNotifySettings(): NotificationSettings | undefined {
  return ok(useGetNotificationSettings({ query: { queryKey: getGetNotificationSettingsQueryKey(), staleTime: 60_000 } }));
}

/** The list, fetched only while notifications are switched on for this server. It looks again when the app comes back into view. */
export function useNotificationList() {
  const on = !!useNotifySettings()?.on;
  return useListNotifications({ query: { queryKey: getListNotificationsQueryKey(), enabled: on, staleTime: 30_000, refetchInterval: 120_000, refetchOnWindowFocus: true } });
}

export function useSaveNotify() {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = useCallback(
    async (change: UpdateNotificationSettingsRequest): Promise<boolean> => {
      setBusy(true);
      setError(null);
      try {
        const data = await must(updateNotificationSettings(change));
        qc.setQueryData(getGetNotificationSettingsQueryKey(), { status: 200, data });
        return true;
      } catch (e) {
        setError((e as Error).message);
        return false;
      } finally {
        setBusy(false);
      }
    },
    [qc],
  );
  return { save, busy, error, setError };
}

/**
 * Asks the phone's own question if needed, and saves this device. Call it straight from the tap, before anything is
 * awaited: an iPhone refuses the question otherwise.
 */
export async function allowHere(publicKey: string): Promise<PushHere> {
  const { state, device } = await turnOnPush(publicKey);
  if (device) await must(saveNotificationDevice(device));
  return state;
}

/* ---------------------------------------------------------------- may Home ask now? */

const ASKED_KEY = "kynex.push.asked";

/** This phone or browser has had its question, so "finish" does not come back on it. */
export function askedHere(): boolean {
  try {
    return localStorage.getItem(ASKED_KEY) === "1";
  } catch {
    return false;
  }
}
export function rememberAsked(): void {
  try {
    localStorage.setItem(ASKED_KEY, "1");
  } catch {
    // private mode: it may be asked once more
  }
}

/** The server decides when it is time; this device decides whether asking can lead anywhere. */
export function mayAsk(ask: NotificationSettings["ask"], here: PushHere, asked: boolean): boolean {
  if (ask === "none" || here === "blocked" || here === "unavailable") return false;
  return ask === "first" || !asked;
}

/* ---------------------------------------------------------------- times */

const part = (m: number) => (m < 12 * 60 ? "सुबह" : m < 16 * 60 ? "दोपहर" : m < 20 * 60 ? "शाम" : "रात");
const hour12 = (m: number) => ((Math.floor(m / 60) + 11) % 12) + 1;
const two = (n: number) => String(n).padStart(2, "0");

/** 8:00 am / सुबह 8 बजे */
export function clockText(minute: number, lang: Lang): string {
  const min = minute % 60;
  if (lang === "en") return `${hour12(minute)}:${two(min)} ${minute < 720 ? "am" : "pm"}`;
  return `${part(minute)} ${hour12(minute)}${min ? `:${two(min)}` : ""} बजे`;
}

/** 9 pm to 8 am / रात 9 से सुबह 8 */
export function rangeText(from: number, to: number, lang: Lang): string {
  const short = (m: number) => `${hour12(m)}${m % 60 ? `:${two(m % 60)}` : ""}`;
  if (lang === "en") return `${short(from)} ${from < 720 ? "am" : "pm"} to ${short(to)} ${to < 720 ? "am" : "pm"}`;
  return `${part(from)} ${short(from)} से ${part(to)} ${short(to)}`;
}

/** When a line in the list arrived: the time today, the day this week, the date before that. */
export function arrivedText(at: Date, now: Date, lang: Lang): { group: "today" | "week" | "earlier"; text: string } {
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  if (at.getTime() >= midnight) {
    const m = at.getHours() * 60 + at.getMinutes();
    const time = `${hour12(m)}:${two(m % 60)}`;
    return { group: "today", text: lang === "en" ? `${time} ${m < 720 ? "am" : "pm"}` : `${part(m)} ${time}` };
  }
  const locale = lang === "en" ? "en-IN" : "hi-IN";
  if (at.getTime() >= midnight - 6 * 86_400_000) return { group: "week", text: at.toLocaleDateString(locale, { weekday: "short" }) };
  return { group: "earlier", text: at.toLocaleDateString(locale, { day: "numeric", month: "short" }) };
}

export { pushHere };
