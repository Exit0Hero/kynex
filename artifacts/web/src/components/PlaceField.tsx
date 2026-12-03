import { useEffect, useRef, useState } from "react";

type Suggestion = { id: string; main: string; secondary: string; label: string };

/**
 * An area box with suggestions as you type: area name, district or PIN code, from India Post's
 * PIN code directory kept on the Kynex server. If the directory isn't set up, it is a plain
 * text box: whatever is typed is kept.
 */
export function PlaceInput({
  value,
  onChange,
  className,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  className?: string;
  placeholder?: string;
}) {
  const [list, setList] = useState<Suggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [off, setOff] = useState(false); // no directory on the server: stop asking
  const typed = useRef(false); // only search after the person types, not for a saved value

  useEffect(() => {
    if (off || !typed.current || value.trim().length < 2) {
      setList([]);
      return;
    }
    const ask = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(`/api/places/search?q=${encodeURIComponent(value.trim())}`, { signal: ask.signal });
        if (res.status === 503) return setOff(true);
        if (!res.ok) return setList([]);
        const body = (await res.json()) as { suggestions: Suggestion[] };
        setList(body.suggestions);
        setOpen(true);
      } catch {
        /* typing on, or offline: keep what is typed */
      }
    }, 250);
    return () => (window.clearTimeout(timer), ask.abort());
  }, [value, off]);

  const pick = (s: Suggestion) => {
    typed.current = false;
    onChange(s.label.slice(0, 80));
    setList([]);
    setOpen(false);
  };

  return (
    <span className="relative block w-full">
      <input
        value={value}
        onChange={(e) => ((typed.current = true), onChange(e.target.value))}
        onFocus={() => list.length && setOpen(true)}
        onBlur={() => window.setTimeout(() => setOpen(false), 150)}
        maxLength={80}
        autoComplete="off"
        required
        placeholder={placeholder}
        role="combobox"
        aria-expanded={open && list.length > 0}
        aria-autocomplete="list"
        className={className}
      />
      {open && list.length > 0 && (
        <span role="listbox" className="absolute -left-9 -right-4 top-[calc(100%+12px)] z-30 block overflow-hidden rounded-[18px] border border-line bg-white shadow-[0_12px_32px_rgba(11,34,51,.16)]">
          {list.map((s) => (
            <button
              key={s.id}
              type="button"
              role="option"
              aria-selected={false}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(s)}
              className="block w-full border-b border-[#EFEBE2] px-4 py-3 text-left last:border-b-0 active:bg-accent-50"
            >
              <span className="block text-[15px] font-semibold">{s.main}</span>
              {s.secondary && <span className="block text-xs text-ink-soft">{s.secondary}</span>}
            </button>
          ))}
        </span>
      )}
    </span>
  );
}
