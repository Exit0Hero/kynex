import type { ButtonHTMLAttributes, ReactNode } from "react";

export function Button({
  tone = "primary",
  className = "",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: "primary" | "accent" | "plain" | "danger" | "quiet" }) {
  const look = {
    primary: "!rounded-full bg-accent-500 text-ink font-bold shadow-[var(--shadow-cta)] hover:bg-[#ff8a1f]",
    accent: "!rounded-full bg-accent-500 text-ink font-bold hover:bg-[#ff8a1f]",
    plain: "!rounded-full border-[1.5px] border-field bg-white text-ink hover:bg-canvas",
    danger: "!rounded-full border-[1.5px] border-[#F0C9C9] bg-white text-bad hover:bg-bad-soft",
    quiet: "text-accent-600 font-semibold underline underline-offset-2",
  }[tone];
  return (
    <button
      type="button"
      className={`rounded-xl px-4 py-2.5 text-sm font-semibold disabled:opacity-50 ${tone === "quiet" ? "px-0 py-0" : ""} ${look} ${className}`}
      {...rest}
    />
  );
}

export function Badge({ children, tone = "brand" }: { children: ReactNode; tone?: "brand" | "bad" | "good" | "warn" | "plain" }) {
  const look = {
    brand: "bg-brand-100 text-brand-700",
    bad: "bg-bad-soft text-bad",
    good: "bg-good-soft text-good",
    warn: "bg-accent-100 text-[#A33F00]",
    plain: "bg-cream text-ink-soft",
  }[tone];
  return <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${look}`}>{children}</span>;
}

export function Tabs<T extends string>({ value, options, onChange }: { value: T; options: { key: T; label: string; count?: number }[]; onChange: (v: T) => void }) {
  return (
    <div role="tablist" className="-mx-5 flex gap-1 overflow-x-auto px-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {options.map((o) => (
        <button
          key={o.key}
          role="tab"
          type="button"
          aria-selected={value === o.key}
          onClick={() => onChange(o.key)}
          className={`min-h-11 shrink-0 rounded-full border-[1.5px] px-4 text-[14.5px] font-semibold ${value === o.key ? "border-accent-500 bg-accent-50 text-accent-700" : "border-field bg-white text-ink-soft"}`}
        >
          {o.label}
          {o.count ? <span className={`ml-1.5 rounded-full px-1.5 text-xs ${value === o.key ? "bg-accent-100" : "bg-bad-soft text-bad"}`}>{o.count}</span> : null}
        </button>
      ))}
    </div>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span className="font-medium">{label}</span>
      {children}
      {hint && <span className="text-xs text-ink-faint">{hint}</span>}
    </label>
  );
}

export const inputCls = "rounded-[18px] border-[1.5px] border-field bg-white px-4 py-3 text-base outline-none focus:border-accent-500 focus:shadow-[0_0_0_4px_rgba(255,120,0,.12)]";

export function ErrorText({ children }: { children: ReactNode }) {
  if (!children) return null;
  return (
    <p role="alert" className="rounded-2xl bg-bad-soft px-4 py-3 text-sm font-medium text-bad">
      {children}
    </p>
  );
}

export function Notice({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="rounded-2xl bg-brand-100 px-4 py-3 text-sm font-medium text-brand-700">
      {children}
    </p>
  );
}

export function Loading() {
  return <p className="text-ink-soft">Loading…</p>;
}

/** 0-10 pain buttons. */
export function PainScale({ value, onChange, lang = "en" }: { value: number | null; onChange: (v: number) => void; lang?: "en" | "hi" }) {
  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-11 gap-[3px]">
        {Array.from({ length: 11 }, (_, n) => (
          <button
            key={n}
            type="button"
            aria-pressed={value === n}
            aria-label={`${n} out of 10`}
            onClick={() => onChange(n)}
            className={`h-11 rounded-xl text-[15px] font-bold ${value === n ? "bg-brand-700 text-white" : "border border-field bg-white text-ink"}`}
          >
            {n}
          </button>
        ))}
      </div>
      <div className="flex justify-between text-xs text-ink-faint">
        <span className="font-semibold">{lang === "en" ? "No pain" : "कोई दर्द नहीं"}</span>
        <span className="font-semibold">{lang === "en" ? "Worst imaginable" : "सबसे ज़्यादा दर्द"}</span>
      </div>
    </div>
  );
}

export const FEELINGS = [
  { key: "easy", en: "Easy", hi: "आसान", tone: "good" },
  { key: "ok", en: "OK", hi: "ठीक", tone: "brand" },
  { key: "hard", en: "Hard", hi: "मुश्किल", tone: "warn" },
  { key: "painful", en: "Painful", hi: "दर्द हुआ", tone: "bad" },
] as const;

export const feelingWord = (f: string | null, lang: "en" | "hi" = "en") => FEELINGS.find((x) => x.key === f)?.[lang] ?? "–";

export const ATTENTION_TONE: Record<string, "bad" | "warn" | "brand"> = {
  "red-flag": "bad",
  symptom: "bad",
  pain: "bad",
  painful: "warn",
  missed: "warn",
  form: "warn",
  review: "brand",
};
