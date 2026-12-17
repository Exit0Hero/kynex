/** Local A/B options read once for a test-account camera run. */
export function phase2Motion(experimental: boolean, exercise: string, smoothing: boolean,
  read = () => localStorage.getItem("kynex-phase2-motion")) {
  const off = { adaptiveMeasurement: false, squatOnset: false };
  if (!experimental || !smoothing || (exercise !== "squat" && exercise !== "shoulder-abduction")) return off;
  try {
    const mode = read();
    return {
      adaptiveMeasurement: mode === "adaptive" || mode === "both",
      squatOnset: exercise === "squat" && (mode === "onset" || mode === "both"),
    };
  } catch { return off; }
}
