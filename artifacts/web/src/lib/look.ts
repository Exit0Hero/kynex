import { useSyncExternalStore } from "react";

/**
 * Phase 1 only: test accounts can try the consultant's dark look ("consultant") against the
 * current one, chosen on the sign-in page or in Account. Kept on this device; real patients
 * always get the current look. Removed (or one look kept) before go-live.
 */
export type Look = "current" | "consultant";

const KEY = "kynex-look";
const listeners = new Set<() => void>();

export function savedLook(): Look {
  try {
    return localStorage.getItem(KEY) === "consultant" ? "consultant" : "current";
  } catch {
    return "current";
  }
}

export function setSavedLook(look: Look): void {
  try {
    localStorage.setItem(KEY, look);
  } catch {
    /* private mode: just this page */
  }
  listeners.forEach((l) => l());
}

/** Puts the look on the page (<html data-look="…">); styles.css does the rest. */
export function applyLook(look: Look): void {
  if (document.documentElement.dataset.look !== look) document.documentElement.dataset.look = look;
}

export function useSavedLook(): [Look, (l: Look) => void] {
  const look = useSyncExternalStore(
    (cb) => (listeners.add(cb), () => listeners.delete(cb)),
    savedLook,
    () => "current" as Look,
  );
  return [look, setSavedLook];
}
