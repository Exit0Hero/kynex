/** The body, front and back, as drawn in the approved look. The areas are marked on it and also named below it. */

const HALF =
  "M49.600 27L54.600 27C54.800 32 55 35.500 57.500 37C61.500 39.200 68 39.600 72 41.600C75.400 43.300 77.400 47 77.800 52C78.300 60 79.200 70 80.200 79C80.600 82.500 81.400 86 82 89C83.400 98 84.600 108 85.600 117C86.400 120.500 88 125 88.200 130C88.400 136 87.200 142.500 85.200 143.500C83.200 144.200 82.200 141 81.800 137C81.400 132 81.400 126 80.600 121C79.400 111 77.600 100 76.400 91C75.800 86 75 82 74.600 78C73.800 70 72.600 62 71.200 55.500C70.600 64 68.600 74 67 82C66 85.500 65.800 90 66.400 95C67.200 101 70 106 70.800 113C71.600 119 71.600 128 70.600 137C69.400 148 67.200 158 66.200 166C65.800 170 66.400 175 66.600 180C67 188 66.200 198 64.600 207C63.800 212 62.600 218 62.400 222C62.200 226 64.500 228.500 67 230.500C69 232.200 68 234.500 65 234.500L56 234.500C55 231.500 55.600 227 55.800 223C56 215 56.400 206 55.600 198C55 190 55.400 181 55.200 173C55 165 54 152 53 140C52.400 131 51.400 125 49.600 121.500Z";

type Dot = [number, number, number];
const both = (x: number, y: number, r: number): Dot[] => [
  [x, y, r],
  [100 - x, y, r],
];
const AREAS: Record<string, { f?: Dot[]; b?: Dot[] }> = {
  Head: { f: [[50, 14, 9]], b: [[50, 14, 9]] },
  Neck: { f: [[50, 33, 6]], b: [[50, 33, 6]] },
  Shoulder: { f: both(70, 47, 8), b: both(70, 47, 8) },
  "Upper back": { b: [[50, 54, 10]] },
  Chest: { f: [[50, 56, 11]] },
  Elbow: { f: both(78.5, 86, 6.5), b: both(78.5, 86, 6.5) },
  "Wrist or hand": { f: both(84, 127, 7), b: both(84, 127, 7) },
  "Lower back": { b: [[50, 93, 10.5]] },
  Hip: { f: both(63, 112, 8), b: both(63, 112, 8) },
  Buttock: { b: both(58, 122, 7) },
  Thigh: { f: both(61, 140, 8), b: both(61, 142, 8) },
  Knee: { f: both(60.5, 169, 7.5), b: both(60.5, 169, 7.5) },
  Calf: { b: both(60, 192, 7) },
  "Ankle or foot": { f: both(60, 226, 7), b: both(60, 226, 7) },
};

/** `only`: the places that can be picked (the 12-question sign-up offers nine). Left out, every area is offered. */
export function BodyFigure({ picked, onToggle, front, back, only }: { picked: string[]; onToggle: (area: string) => void; front: string; back: string; only?: string[] }) {
  const areas = Object.entries(AREAS).filter(([name]) => !only || only.includes(name));
  const shape = (
    <>
      <ellipse cx="50" cy="15" rx="9.8" ry="12.6" />
      <path d={HALF} />
      <path transform="translate(100,0) scale(-1,1)" d={HALF} />
    </>
  );
  return (
    <div className="nx-bodies">
      {(["f", "b"] as const).map((view) => (
        <figure key={view}>
          <svg viewBox="8 0 84 238" role="img" aria-label={view === "f" ? front : back}>
            <defs>
              <linearGradient id={`nxb${view}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#dfe7f4" />
                <stop offset="1" stopColor="#a7badb" />
              </linearGradient>
              <radialGradient id={`nxg${view}`}>
                <stop offset="0" stopColor="#f48020" stopOpacity=".95" />
                <stop offset=".55" stopColor="#f48020" stopOpacity=".5" />
                <stop offset="1" stopColor="#f48020" stopOpacity="0" />
              </radialGradient>
              <clipPath id={`nxc${view}`}>{shape}</clipPath>
            </defs>
            <g fill={`url(#nxb${view})`}>{shape}</g>
            <g clipPath={`url(#nxc${view})`}>
              {areas.flatMap(([name, a]) =>
                picked.includes(name) ? (a[view] ?? []).map((d, i) => <circle key={`${name}${i}`} cx={d[0]} cy={d[1]} r={d[2] * 1.8} fill={`url(#nxg${view})`} />) : [],
              )}
            </g>
            {areas.flatMap(([name, a]) =>
              (a[view] ?? []).map((d, i) => (
                <g key={`${name}${i}`} {...(only ? { role: "button", "aria-label": name, "aria-pressed": picked.includes(name) } : {})} onClick={() => onToggle(name)} style={{ cursor: "pointer" }}>
                  <circle cx={d[0]} cy={d[1]} r={picked.includes(name) ? 2.5 : 1.8} fill="#fff" stroke={picked.includes(name) ? "#f48020" : "rgba(40,64,93,.5)"} strokeWidth={picked.includes(name) ? 1.3 : 0.7} />
                  <circle cx={d[0]} cy={d[1]} r={d[2]} fill="transparent" />
                </g>
              )),
            )}
          </svg>
          <figcaption>{view === "f" ? front : back}</figcaption>
        </figure>
      ))}
    </div>
  );
}

/**
 * The small figure beside the sentence in the sign-up conversation: one view, nothing to tap, the places that hurt
 * glowing. It shows the back when a place can only be seen from behind (the lower back), otherwise the front.
 */
export function BodyMark({ picked, label, height = 150 }: { picked: string[]; label: string; height?: number }) {
  const view: "f" | "b" = picked.some((p) => AREAS[p] && !AREAS[p]!.f) || picked.length === 0 ? "b" : "f";
  const shape = (
    <>
      <ellipse cx="50" cy="15" rx="9.8" ry="12.6" />
      <path d={HALF} />
      <path transform="translate(100,0) scale(-1,1)" d={HALF} />
    </>
  );
  return (
    <svg className="nx-bodymark" viewBox="8 0 84 238" style={{ height }} role="img" aria-label={label}>
      <defs>
        <linearGradient id="nxbm" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#dfe7f4" />
          <stop offset="1" stopColor="#a7badb" />
        </linearGradient>
        <radialGradient id="nxgm">
          <stop offset="0" stopColor="#f48020" stopOpacity=".95" />
          <stop offset=".55" stopColor="#f48020" stopOpacity=".5" />
          <stop offset="1" stopColor="#f48020" stopOpacity="0" />
        </radialGradient>
        <clipPath id="nxcm">{shape}</clipPath>
      </defs>
      <g fill="url(#nxbm)">{shape}</g>
      <g clipPath="url(#nxcm)">
        {Object.entries(AREAS).flatMap(([name, a]) => (picked.includes(name) ? (a[view] ?? a.f ?? a.b ?? []).map((d, i) => <circle key={`${name}${i}`} cx={d[0]} cy={d[1]} r={d[2] * 1.9} fill="url(#nxgm)" />) : []))}
      </g>
    </svg>
  );
}
