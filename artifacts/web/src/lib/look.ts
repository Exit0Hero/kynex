import { useSyncExternalStore } from "react";

/**
 * Which look the page wears (<html data-look="…">; styles.css does the rest).
 * "next" is the patient app's approved look (version 3.2, approved 11 Dec 2026, D-082): every patient
 * screen and the sign-in page. "current" stays for the doctor and admin screens, which have not been
 * redrawn. "consultant" was the phase 1 dark trial for test accounts; it is no longer offered, and a
 * saved choice of it is ignored. The dark version of the next look is not approved.
 */
export type Look = "current" | "consultant" | "next";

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
