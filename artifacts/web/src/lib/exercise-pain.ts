/**
 * Pain reported while an exercise runs (the user, 28 Dec 2026, through Kynex Dev 1.0): nobody in pain is asked for a second
 * first rep. The camera screen registers here; the extreme-pain step calls exercisePain(), and the screen tells the counter
 * to stop asking (the counter then takes the safe minimum range at once).
 */
let handler: (() => void) | null = null;

/** The camera screen registers while it is up; the returned function unregisters it. */
export function onExercisePain(h: () => void): () => void {
  handler = h;
  return () => {
    if (handler === h) handler = null;
  };
}

/** Called by the pain step. Does nothing when no exercise is running. */
export function exercisePain(): void {
  handler?.();
}
