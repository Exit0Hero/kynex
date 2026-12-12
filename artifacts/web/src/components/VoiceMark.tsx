/**
 * The Kynex voice button (design option A, chosen 9 Dec 2026): the QI Spine dot plus sign on
 * deep navy. It is completely still when it is not in use (project head, 12 Dec 2026). `mood` says what it is
 * doing, each with its own clear movement: a green ring spreads while it listens, the dots grow with the
 * patient's own voice while they talk, a light runs round it while it works out what was said, and the dots
 * ripple in orange while it speaks. Grey when the voice is off. Styles are in styles.css.
 */
export type VoiceMood = "speaking" | "listening" | "hearing" | "thinking" | "idle" | "off";
const ACROSS = [3.6, 7.8, 12, 16.2, 20.4];
const DOWN = [3.6, 7.8, 16.2, 20.4];

export function VoiceMark({ mood = "idle", className = "" }: { mood?: VoiceMood; className?: string }) {
  return (
    <span className={`kx-voice ${mood === "idle" ? "" : `is-${mood}`} ${className}`} aria-hidden="true">
      <svg className="kx-voice-mark" viewBox="0 0 24 24">
        {ACROSS.map((x, i) => (
          <circle key={`h${x}`} className={`hb ${i === 2 ? "r0" : i === 1 || i === 3 ? "r1" : "r2"}`} style={{ ["--i" as string]: i }} cx={x} cy={12} r={1.65} />
        ))}
        {DOWN.map((y, i) => (
          <circle key={`v${y}`} className={`v ${i === 1 || i === 2 ? "r1" : "r2"}`} cx={12} cy={y} r={1.65} />
        ))}
      </svg>
    </span>
  );
}
