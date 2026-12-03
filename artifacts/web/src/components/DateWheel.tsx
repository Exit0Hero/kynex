import { useEffect, useRef, useState } from "react";

const ROW = 44; // height of one row in the wheel, in pixels
const VISIBLE = 5; // rows showing at once; the middle one is the choice

const MONTHS_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const MONTHS_HI = ["जनवरी", "फ़रवरी", "मार्च", "अप्रैल", "मई", "जून", "जुलाई", "अगस्त", "सितंबर", "अक्टूबर", "नवंबर", "दिसंबर"];

const pad = (n: number) => String(n).padStart(2, "0");
const daysIn = (year: number, month: number) => new Date(year, month + 1, 0).getDate();

/** "1992-11-18" → "18 November 1992". */
export function formatDate(iso: string, lang: "en" | "hi" = "en"): string {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return "";
  return `${d} ${(lang === "en" ? MONTHS_EN : MONTHS_HI)[m - 1]} ${y}`;
}

/** One scrolling column. Snaps to a row; the row in the middle band is the value. */
function Wheel({ items, index, onChange, label }: { items: string[]; index: number; onChange: (i: number) => void; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const timer = useRef<number>(undefined);
  const settling = useRef(false);

  // Keep the scroll position on the value (first show, or when the day list shortens).
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (Math.round(el.scrollTop / ROW) !== index) {
      settling.current = true;
      el.scrollTo({ top: index * ROW });
      window.setTimeout(() => (settling.current = false), 80);
    }
  }, [index, items.length]);

  return (
    <div className="relative flex-1">
      <div
        ref={ref}
        role="listbox"
        aria-label={label}
        tabIndex={0}
        onScroll={(e) => {
          if (settling.current) return;
          const el = e.currentTarget;
          window.clearTimeout(timer.current);
          timer.current = window.setTimeout(() => {
            const i = Math.max(0, Math.min(items.length - 1, Math.round(el.scrollTop / ROW)));
            if (i !== index) onChange(i);
          }, 90);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") (e.preventDefault(), onChange(Math.min(items.length - 1, index + 1)));
          if (e.key === "ArrowUp") (e.preventDefault(), onChange(Math.max(0, index - 1)));
        }}
        className="snap-y snap-mandatory overflow-y-scroll overscroll-contain outline-none [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        style={{ height: ROW * VISIBLE, paddingBlock: ROW * Math.floor(VISIBLE / 2) }}
      >
        {items.map((t, i) => {
          const away = Math.abs(i - index);
          return (
            <div
              key={t}
              role="option"
              aria-selected={i === index}
              onClick={() => onChange(i)}
              className="grid snap-center place-items-center text-[19px] transition-[opacity,transform] duration-150"
              style={{
                height: ROW,
                fontWeight: i === index ? 700 : 500,
                opacity: away === 0 ? 1 : away === 1 ? 0.5 : 0.22,
                transform: `scale(${away === 0 ? 1 : 0.9})`,
              }}
            >
              {t}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Date of birth as three wheels in one row (day, month, year), each scrolled up or down,
 * like the phone's own date picker. Value is "YYYY-MM-DD".
 */
export function DateWheel({ value, onChange, lang = "en" }: { value: string; onChange: (iso: string) => void; lang?: "en" | "hi" }) {
  const now = new Date();
  const maxYear = now.getFullYear();
  const minYear = maxYear - 100;
  const [y0, m0, d0] = (value || "1990-01-01").split("-").map(Number) as [number, number, number];
  const year = Math.min(maxYear, Math.max(minYear, y0));
  const month = m0 - 1;
  const day = Math.min(d0, daysIn(year, month));

  const years = Array.from({ length: maxYear - minYear + 1 }, (_, i) => String(minYear + i));
  const months = lang === "en" ? MONTHS_EN : MONTHS_HI;
  const days = Array.from({ length: daysIn(year, month) }, (_, i) => String(i + 1));

  const set = (y: number, m: number, d: number) => onChange(`${y}-${pad(m + 1)}-${pad(Math.min(d, daysIn(y, m)))}`);

  return (
    <div className="relative flex gap-1 rounded-[20px] bg-white px-2">
      <div aria-hidden className="pointer-events-none absolute inset-x-2 rounded-xl bg-accent-50 ring-1 ring-accent-200" style={{ top: ROW * 2, height: ROW }} />
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 z-10 h-16 rounded-t-[20px] bg-gradient-to-b from-white to-transparent" />
      <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-16 rounded-b-[20px] bg-gradient-to-t from-white to-transparent" />
      <div className="relative flex w-full">
        <div className="w-[22%]">
          <Wheel label={lang === "en" ? "Day" : "दिन"} items={days} index={day - 1} onChange={(i) => set(year, month, i + 1)} />
        </div>
        <div className="flex-1">
          <Wheel label={lang === "en" ? "Month" : "महीना"} items={months} index={month} onChange={(i) => set(year, i, day)} />
        </div>
        <div className="w-[28%]">
          <Wheel label={lang === "en" ? "Year" : "साल"} items={years} index={year - minYear} onChange={(i) => set(minYear + i, month, day)} />
        </div>
      </div>
    </div>
  );
}

/** A date-of-birth field: shows the date; tapping opens the wheels in a sheet from the bottom. */
export function DateOfBirthField({
  value,
  onChange,
  label,
  right,
  lang = "en",
}: {
  value: string;
  onChange: (iso: string) => void;
  label: string;
  right?: React.ReactNode;
  lang?: "en" | "hi";
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value || "1990-01-01");
  return (
    <>
      <button
        type="button"
        onClick={() => (setDraft(value || "1990-01-01"), setOpen(true))}
        className="field flex w-full flex-col py-2.5 text-left"
      >
        <span className="text-[12.5px] font-semibold text-ink-faint">{label}</span>
        <span className="flex min-h-6 items-center gap-2">
          <span className={`flex-1 ${value ? "" : "font-normal text-[#a0a9b0]"}`}>{value ? formatDate(value, lang) : lang === "en" ? "Day, month and year" : "दिन, महीना और साल"}</span>
          {right}
        </span>
      </button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-[rgba(11,34,51,.45)] md:items-center" onClick={() => setOpen(false)}>
          <div
            role="dialog"
            aria-label={label}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-t-[28px] bg-canvas px-5 pb-[max(env(safe-area-inset-bottom),20px)] pt-3 md:rounded-[28px] md:pb-5"
          >
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-field md:hidden" />
            <p className="mb-3 text-center text-[16px] font-bold">{label}</p>
            <DateWheel value={draft} onChange={setDraft} lang={lang} />
            <button type="button" onClick={() => (onChange(draft), setOpen(false))} className="btn-primary mt-4 w-full">
              {lang === "en" ? `Set ${formatDate(draft)}` : `${formatDate(draft, "hi")} चुनें`}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
