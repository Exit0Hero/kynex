import { useId, type ReactNode } from "react";
import { Link } from "wouter";
import { rupees, T, type Lang } from "../../lib/shop/words.ts";
import { RoundBack } from "../next/Flow.tsx";
import { KynexAI } from "../next/KynexAI.tsx";
import { NIco, type NIcoName } from "../next/NIco.tsx";
import "./shop.css";

/** The pieces the shop, the physio's suggestion and the plan share (drawings approved 26 Dec 2026). */

/** Plain drawings, so nobody takes a sample for the real product. The company's photos go here later. */
export function ProductArt({ slug, className = "" }: { slug: string; className?: string }) {
  const id = useId();
  const fill = `url(#${id})`;
  const art: Record<string, ReactNode> = {
    "lower-back-cushion": (
      <>
        <path d="M34 30c10-7 42-7 52 0 8 6 11 50 4 62-6 8-54 8-60 0-7-12-4-56 4-62z" fill={fill} />
        <path d="M42 40c9-5 27-5 36 0M38 60c12-5 32-5 44 0M39 79c12-4 30-4 42 0" stroke="#fff" strokeOpacity=".55" strokeWidth="3" fill="none" strokeLinecap="round" />
        <path d="M27 58c-9 1-13 4-13 7M93 58c9 1 13 4 13 7" stroke="#28405d" strokeWidth="5" fill="none" strokeLinecap="round" />
      </>
    ),
    "neck-pillow": (
      <>
        <path d="M12 72c-2-22 8-34 24-32 10 1 14 8 24 8s14-7 24-8c16-2 26 10 24 32-1 12-10 15-22 14-9-1-17-3-26-3s-17 2-26 3c-12 1-21-2-22-14z" fill={fill} />
        <path d="M24 62c3-8 8-10 14-9M96 62c-3-8-8-10-14-9M44 66c10 3 22 3 32 0" stroke="#fff" strokeOpacity=".6" strokeWidth="3" fill="none" strokeLinecap="round" />
      </>
    ),
    "resistance-bands": (
      <g fill="none" strokeWidth="9">
        <ellipse cx="46" cy="52" rx="28" ry="24" stroke="#f9b27a" />
        <ellipse cx="66" cy="64" rx="28" ry="24" stroke={fill} />
        <ellipse cx="56" cy="80" rx="28" ry="20" stroke="#28405d" />
      </g>
    ),
    "foam-pad": (
      <>
        <path d="M16 62l44-22 44 22-44 22z" fill={fill} />
        <path d="M16 62v14l44 22V84z" fill="#5f86bb" />
        <path d="M104 62v14L60 98V84z" fill="#46699b" />
        <path d="M34 62l26-13M46 68l26-13M58 74l26-13" stroke="#fff" strokeOpacity=".5" strokeWidth="2.5" strokeLinecap="round" />
      </>
    ),
  };
  if (!art[slug]) return <NIco name="bag" className={className} />;
  return (
    <svg viewBox="0 0 120 120" className={className} aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#a9c6ee" />
          <stop offset="1" stopColor="#5f86bb" />
        </linearGradient>
      </defs>
      {art[slug]}
    </svg>
  );
}
export const Thumb = ({ slug, large }: { slug: string; large?: boolean }) => (
  <span className={`sh-th ${large ? "lg" : ""}`}>
    <ProductArt slug={slug} />
  </span>
);

/** A price, or plainly that there is none yet. */
export function Price({ paise, lang, none = "samplePrice" }: { paise: number | null; lang: Lang; none?: "samplePrice" | "notDecided" }) {
  const text = rupees(paise);
  return text ? <b className="sh-price">{text}</b> : <span className="sh-sp">{T[none][lang]}</span>;
}

/** Always beside a test payment, so it can never be taken for a real one. The words come from the server. */
export function TestNote({ notice, lang }: { notice: { en: string; hi: string } | null; lang: Lang }) {
  if (!notice) return null;
  return (
    <p className="sh-tst" role="note">
      <NIco name="shield" />
      <span>{notice[lang]}</span>
    </p>
  );
}

export function Quantity({ value, name, busy, min = 1, lang, onChange }: { value: number; name: string; busy?: boolean; min?: 0 | 1; lang: Lang; onChange: (n: number) => void }) {
  const en = lang === "en";
  return (
    <span className="sh-qt">
      <button type="button" disabled={busy || value <= min} aria-label={en ? `One less: ${name}` : `एक कम: ${name}`} onClick={() => onChange(value - 1)}>
        <NIco name="minus" size={16} />
      </button>
      <b aria-live="polite">{value}</b>
      <button type="button" disabled={busy || value >= 10} aria-label={en ? `One more: ${name}` : `एक और: ${name}`} onClick={() => onChange(value + 1)}>
        <NIco name="plus" size={16} />
      </button>
    </span>
  );
}

/** Lines of a sum. The last one is the total. */
export function Sums({ rows, total = false }: { rows: [string, ReactNode][]; total?: boolean }) {
  return (
    <dl>
      {rows.map(([a, b], i) => (
        <div key={a} className={`sh-sm ${total && i === rows.length - 1 ? "tot" : ""}`}>
          <dt>{a}</dt>
          <dd>{b}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Address, Check, Done. */
export function Steps({ at, lang }: { at: number; lang: Lang }) {
  return (
    <ol className="sh-stp">
      {T.steps[lang].map((s, i) => (
        <li key={s} className={i < at ? "d" : i === at ? "n" : ""} aria-current={i === at ? "step" : undefined}>
          <i>{i < at ? <NIco name="check" size={13} /> : i + 1}</i>
          {s}
        </li>
      ))}
    </ol>
  );
}

export function LinkRow({ icon, title, note, href, onClick }: { icon: NIcoName; title: string; note?: string; href?: string; onClick?: () => void }) {
  const body = (
    <>
      <span className="chip">
        <NIco name={icon} />
      </span>
      <span className="rl">
        {title}
        {note && <small>{note}</small>}
      </span>
      {(href || onClick) && <NIco name="chev" className="text-[#8a94a0]" />}
    </>
  );
  if (href) return <Link href={href} className="nx-row">{body}</Link>;
  if (onClick) return <button type="button" className="nx-row" onClick={onClick}>{body}</button>;
  return <div className="nx-row">{body}</div>;
}

/** The round basket at the top right, with how many things are in it. */
export function BasketButton({ count, lang }: { count: number; lang: Lang }) {
  return (
    <Link href="/care/shop/basket" className="nx-rb nx-g sh-bk" aria-label={`${T.basket[lang]}, ${count}`}>
      <NIco name="bag" />
      {count > 0 && <i>{count}</i>}
    </Link>
  );
}

/**
 * One step of buying: back, a title, and the main button always in sight. No tabs, so nothing else asks for a tap.
 * `touch`: an address or a payment. These are touch only, so the Kynex button is not here (and Assistant.tsx closes
 * the microphone on these pages).
 */
export function StepPage({ title, lang, onBack, children, foot, touch }: { title?: string; lang: Lang; onBack?: () => void; children: ReactNode; foot?: ReactNode; touch?: boolean }) {
  return (
    <main className={`nx-s12-page sh-step ${touch ? "touch" : ""}`}>
      <div className="nx-page nx-s12-in">
        <div className="nx-s12-top">
          <div className="flex min-h-[46px] items-center gap-2">
            {onBack ? <RoundBack label={T.back[lang]} onClick={onBack} /> : <span className="w-[46px]" />}
            {title && <h1 className="flex-1 text-center text-[17px] font-semibold">{title}</h1>}
            <span className="w-[46px]" />
          </div>
        </div>
        <div className="nx-s12-mid">{children}</div>
        {foot && <div className="nx-s12-foot">{foot}</div>}
      </div>
      {!touch && <KynexAI lang={lang} />}
    </main>
  );
}

/** A big round tick and one line: the order is placed, the plan has started. */
export function BigTick({ title, note }: { title: string; note?: string }) {
  return (
    <div className="sh-ok" role="status">
      <span>
        <NIco name="check" size={44} />
      </span>
      <h2 className="nx-h2">{title}</h2>
      {note && <p className="nx-sub mt-1">{note}</p>}
    </div>
  );
}

export function QuietCard({ icon, title, note }: { icon: NIcoName; title: string; note?: string }) {
  return (
    <section className="nx-g sh-qu">
      <span className="nx-s12-chip">
        <NIco name={icon} />
      </span>
      <p>
        {title}
        {note && <small>{note}</small>}
      </p>
    </section>
  );
}
