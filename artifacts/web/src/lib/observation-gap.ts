/** Session and practice use the same live engine. The frozen reference lacks both hooks. */
export function interruptObservation(tracker: object | null, coach: object): void {
  if (tracker && "miss" in tracker && typeof tracker.miss === "function") tracker.miss();
  if ("discardTechnique" in coach && typeof coach.discardTechnique === "function") coach.discardTechnique();
}
