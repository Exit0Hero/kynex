/**
 * The Kynex voice button (design option A, chosen 9 Dec 2026): the QI Spine dot plus sign on
 * deep navy. `mood` changes how it moves: the dots ripple like a voice while Kynex speaks, a ring
 * spreads out while it listens, and it goes grey when the voice is off. Styles are in styles.css.
 */
const ACROSS = [3.6, 7.8, 12, 16.2, 20.4];
const DOWN = [3.6, 7.8, 16.2, 20.4];

export function VoiceMark({ mood = "idle", className = "" }: { mood?: "speaking" | "listening" | "idle" | "off"; className?: string }) {
  return (
    <span className={`kx-voice ${mood === "speaking" ? "is-speaking" : mood === "listening" ? "is-listening" : mood === "off" ? "is-off" : ""} ${className}`} aria-hidden="true">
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
