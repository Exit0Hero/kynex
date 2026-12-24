import { useEffect } from "react";
import { TAP_PAUSE_MS } from "./signup-flow.ts";

/**
 * Ignores taps for a moment after the page changes (see lib/signup-flow.ts, rule 2). `page` is anything that names the
 * page on the screen; when it changes, nothing on the screen can be pressed for TAP_PAUSE_MS.
 */
export function useTapPause(page: unknown): void {
  useEffect(() => {
    const body = document.body;
    body.style.pointerEvents = "none";
    const t = setTimeout(() => {
      body.style.pointerEvents = "";
    }, TAP_PAUSE_MS);
    return () => {
      clearTimeout(t);
      body.style.pointerEvents = "";
    };
  }, [page]);
}
