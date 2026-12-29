import { useEffect, useState } from "react";

const QUERY = "(min-width: 1024px)";

/** True on a computer: the same width at which the pages turn to two columns (Tailwind's `lg`). */
export function useWide(): boolean {
  const [wide, setWide] = useState(() => window.matchMedia(QUERY).matches);
  useEffect(() => {
    const m = window.matchMedia(QUERY);
    const on = () => setWide(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return wide;
}
