import { useCallback, useEffect, useRef, useState } from "react";
import { lastLineSeen } from "./signup-flow.ts";

/**
 * Knows when the end of a list has been on the screen (see lib/signup-flow.ts, rule 3). Put `endRef` on an empty
 * element straight after the last line. `seen` turns true the first time that point is inside the part of the page
 * that shows, and stays true. `showRest` scrolls further down the list.
 *
 * It measures the page itself, so it holds on a small phone, on a computer, and with larger text switched on.
 */
export function useSeenLast<T extends HTMLElement>() {
  const endRef = useRef<T>(null);
  const [seen, setSeen] = useState(false);
  const box = () => endRef.current?.closest<HTMLElement>(".nx-s12-mid") ?? null;
  useEffect(() => {
    if (seen) return;
    const end = endRef.current;
    const view = box();
    if (!end || !view) return;
    const check = () => {
      if (lastLineSeen(end.getBoundingClientRect().bottom, view.getBoundingClientRect().bottom)) setSeen(true);
    };
    check();
    view.addEventListener("scroll", check, { passive: true });
    window.addEventListener("resize", check);
    // The list can change height after it is drawn (fonts arriving, a line ticked): look again when it does.
    const watch = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(check);
    watch?.observe(view);
    return () => {
      view.removeEventListener("scroll", check);
      window.removeEventListener("resize", check);
      watch?.disconnect();
    };
  }, [seen]);
  const showRest = useCallback(() => {
    const view = box();
    view?.scrollBy({ top: Math.max(120, view.clientHeight * 0.8), behavior: "smooth" });
  }, []);
  return { endRef, seen, showRest };
}
