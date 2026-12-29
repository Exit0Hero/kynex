import { getGetWhatsNewQueryKey, saveUpdateSeen, useGetWhatsNew, type WhatsNew } from "@kynex/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useState } from "react";
import type { VoiceState } from "../components/next/Assistant.tsx";
import { ok } from "./api.ts";

/**
 * "What is new in Kynex": when the pop-up may open on Home (drawings and rules approved 28 Dec 2026). The server decides
 * what is new for this person; here it is decided whether this is the moment. It is the last in the line of pop-ups, and
 * comes at most once each time the app is opened: if anything else came first, it waits for the next time.
 */

/** The newest version whose points were built into this page ("" when there is none). */
const PAGE = typeof __KYNEX_UPDATE__ === "string" ? __KYNEX_UPDATE__ : "";
const RELOADED_KEY = "kynex.update.reloaded";
/** Time for the microphone question to come first when it is due (it looks after 1.2 seconds: Assistant.tsx). */
const LAST_IN_LINE_MS = 2500;

export interface Moment {
  /** The newest version with points for this person, or null. */
  version: string | null;
  page: string;
  /** This page was reloaded for that version already. */
  reloaded: boolean;
  /** Something else was up since the app was opened. */
  cameFirst: boolean;
  /** Another pop-up is open now, or an exercise session is waiting to be finished. */
  busy: boolean;
  voice: VoiceState;
}

/** show, reload (a phone may hold a page from before the update: never list what it does not have), wait, or none for now. */
export function decideNews(m: Moment): "show" | "reload" | "wait" | "none" {
  if (!m.version || m.cameFirst) return "none";
  if (m.busy || m.voice === "connecting" || m.voice === "waiting" || m.voice === "speaking") return "wait";
  if (m.version > m.page) return m.reloaded ? "none" : "reload";
  return "show";
}

/** Since the app was opened (or brought back into view): did another question come first? Shared by every visit to Home. */
let cameFirst = false;
const reloadedFor = () => {
  try {
    return sessionStorage.getItem(RELOADED_KEY);
  } catch {
    return null;
  }
};

export function useWhatsNewOnHome({ enabled, busy, other, voice }: { enabled: boolean; busy: boolean; other: boolean; voice: VoiceState }) {
  const qc = useQueryClient();
  const q = useGetWhatsNew({ query: { queryKey: getGetWhatsNewQueryKey(), enabled, retry: false, staleTime: 60_000, refetchOnWindowFocus: true } });
  const news = ok(q);
  const [shown, setShown] = useState<WhatsNew | null>(null);
  const [, look] = useState(0);
  if (other) cameFirst = true;

  // Brought back into view: that is opening the app again.
  useEffect(() => {
    const back = () => {
      if (document.visibilityState !== "visible") return;
      cameFirst = false;
      look((n) => n + 1);
    };
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, []);

  const version = enabled ? (news?.version ?? null) : null;
  const next = decideNews({ version, page: PAGE, reloaded: reloadedFor() === version, cameFirst, busy: busy || other, voice });
  useEffect(() => {
    if (shown || !news?.points.length || (next !== "show" && next !== "reload")) return;
    const id = setTimeout(() => {
      // Whatever else covers the page (the tour, a call, a question of Kynex) stays alone.
      if (document.querySelector('[role="dialog"], [role="alertdialog"], [aria-modal="true"]')) {
        cameFirst = true;
        return look((n) => n + 1);
      }
      if (next === "show") return setShown(news);
      try {
        sessionStorage.setItem(RELOADED_KEY, news.version!);
      } catch {
        return; // it could reload for ever
      }
      window.location.reload();
    }, LAST_IN_LINE_MS);
    return () => clearTimeout(id);
  }, [next, news, shown]);

  const done = useCallback(() => {
    const read = shown?.version;
    setShown(null);
    cameFirst = true;
    if (!read) return;
    qc.setQueryData(getGetWhatsNewQueryKey(), { status: 200, data: { version: null, points: [] } });
    // Not saved (no connection): it comes once more next time.
    void saveUpdateSeen({ version: read }).catch(() => undefined);
  }, [shown, qc]);

  return {
    shown,
    done,
    /** Kynex's own greeting waits: one thing at a time. */
    holdGreeting: !!shown || (enabled && q.isPending) || next === "show" || next === "reload",
  };
}
