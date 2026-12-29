import { useEffect, useState } from "react";

/** The first tour of Home keeps its own key (SecuritySteps.tsx). */
function tourSeen(): boolean {
  try {
    return localStorage.getItem("kynex.tour.v2.done") === "1";
  } catch {
    return true;
  }
}

/** One thing at a time: true once the first tour of Home is over, so nothing is asked while it is still showing. */
export function useToured(): boolean {
  const [toured, setToured] = useState(tourSeen);
  useEffect(() => {
    if (toured) return;
    const t = setInterval(() => tourSeen() && setToured(true), 1500);
    return () => clearInterval(t);
  }, [toured]);
  return toured;
}
