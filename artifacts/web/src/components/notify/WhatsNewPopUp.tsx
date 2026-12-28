import type { WhatsNew } from "@kynex/api-client-react";
import { useLayoutEffect, useRef, useState } from "react";
import { useLang } from "../../lib/lang.ts";
import { Sheet } from "../../pages/PatientHome.tsx";
import { NIco } from "../next/NIco.tsx";

/**
 * "What is new in Kynex" (approved 28 Dec 2026): 3 to 5 short points and one button, once per person. Only OK closes it, by
 * touch or by saying it to Kynex. With larger text on a small phone the list scrolls, so the button is always in view.
 */
export function WhatsNewPopUp({ news, onDone }: { news: WhatsNew; onDone: () => void }) {
  const [lang] = useLang();
  const title = lang === "en" ? "What is new in Kynex" : "Kynex में नया क्या है";
  // The fade at the foot says "there is more below", and goes once the last point is in view.
  const list = useRef<HTMLUListElement>(null);
  const [more, setMore] = useState(false);
  const look = () => list.current && setMore(list.current.scrollHeight - list.current.scrollTop - list.current.clientHeight > 4);
  useLayoutEffect(() => {
    look();
    window.addEventListener("resize", look);
    return () => window.removeEventListener("resize", look);
  }, []);
  return (
    <Sheet onClose={() => undefined} label={title}>
      <h3 className="text-center text-balance">{title}</h3>
      <ul ref={list} onScroll={look} className={`nt-news ${more ? "more" : ""}`} tabIndex={more ? 0 : undefined} aria-label={title}>
        {news.points.map((p) => (
          <li key={p.en}>
            <i>
              <NIco name={p.icon} />
            </i>
            <span>{p[lang]}</span>
          </li>
        ))}
      </ul>
      <button type="button" className="nx-pb" onClick={onDone}>
        {lang === "en" ? "OK" : "ठीक है"}
      </button>
    </Sheet>
  );
}
