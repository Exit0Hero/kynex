import type { Question } from "@kynex/api-client-react";
import { useState } from "react";
import { goalsForAge, WRITE_OWN } from "../../lib/goals.ts";
import { AREAS_HI, optionText, sliderEnds } from "../../lib/questions-hi.ts";
import { Ico } from "../icons.tsx";
import { BodyFigure } from "../next/BodyFigure.tsx";
import { NIco, type NIcoName } from "../next/NIco.tsx";

/** The body areas for the body map. The 3D model comes later; for now the areas are tapped from this list. */
export const BODY_AREAS = [
  "Head",
  "Neck",
  "Shoulder",
  "Upper back",
  "Chest",
  "Elbow",
  "Wrist or hand",
  "Lower back",
  "Hip",
  "Buttock",
  "Thigh",
  "Knee",
  "Calf",
  "Ankle or foot",
];

const CHIP = "min-h-12 rounded-2xl border-[1.5px] px-4 py-3 text-left text-[15px] font-semibold transition-colors";
const on = (selected: boolean) => (selected ? "border-accent-500 bg-[#FFF6EC] text-accent-700" : "border-field bg-white text-ink");

/** Shows one question's answer control for its answer type, and saves when the answer changes. */
export function QuestionInput({
  question,
  value,
  onSave,
  lang,
  age,
}: {
  question: Question;
  value: unknown;
  onSave: (value: unknown) => void;
  lang: "en" | "hi";
  /** The patient's age, to show the Life Goals for their age group. */
  age?: number;
}) {
  const type = question.answerType;
  const en = lang === "en";

  if (type === "Single choice" || type === "Time of day" || type === "Single choice (5-point)" || type === "Yes / No toggle" || type === "Single choice (cards)") {
    // A few plain choices on cards are big picture tiles; longer lists are rows with an icon.
    if (type === "Single choice (cards)" && question.options.includes("Male")) {
      // "To begin, are you…": two tiles, and "Prefer not to say" as a quieter button under them.
      return (
        <div className="nx-tiles">
          {question.options.map((o) => {
            const tile = o === "Male" || o === "Female";
            return (
              <button key={o} type="button" aria-pressed={value === o} onClick={() => onSave(o)} className={`nx-g ${tile ? "" : "nx-wide"}`}>
                {tile && <NIco name={iconFor(o)} />}
                {optionText(question, o, lang)}
              </button>
            );
          })}
        </div>
      );
    }
    if (type === "Single choice (cards)" && question.options.length <= 4) {
      return (
        <div className="nx-tiles">
          {question.options.map((o) => (
            <button key={o} type="button" aria-pressed={value === o} onClick={() => onSave(o)} className="nx-g">
              <NIco name={iconFor(o)} />
              {optionText(question, o, lang)}
            </button>
          ))}
        </div>
      );
    }
    return (
      <div className="nx-opts">
        {question.options.map((o) => (
          <button key={o} type="button" aria-pressed={value === o} onClick={() => onSave(o)} className="nx-optb">
            <span className="oi">
              <NIco name={iconFor(o)} />
            </span>
            {optionText(question, o, lang)}
          </button>
        ))}
      </div>
    );
  }

  if (type === "Multiple choice") {
    const picked = Array.isArray(value) ? (value as string[]) : [];
    // "None", "No" and the like stand alone: picking one clears the others, and picking another clears it.
    const alone = (o: string) => /^(no|none|none of these|nothing yet|nothing helps)$/i.test(o);
    const toggle = (o: string) => {
      if (picked.includes(o)) return onSave(picked.filter((p) => p !== o));
      onSave(alone(o) ? [o] : [...picked.filter((p) => !alone(p)), o]);
    };
    return (
      <div className="nx-opts">
        {question.options.map((o) => (
          <button key={o} type="button" aria-pressed={picked.includes(o)} onClick={() => toggle(o)} className="nx-optb">
            <span className="oi">
              <NIco name={picked.includes(o) ? "check" : iconFor(o)} />
            </span>
            {optionText(question, o, lang)}
          </button>
        ))}
      </div>
    );
  }

  if (type === "Slider 0-10") {
    return <SliderInput min={question.minValue ?? 0} max={question.maxValue ?? 10} ends={sliderEnds(question, question.unit, lang)} value={value} onSave={onSave} en={en} label={question.prompt} />;
  }

  if (type === "Steps: link app or type") {
    const steps = typeof value === "object" && value !== null ? (value as { steps?: number }).steps : undefined;
    return <StepsInput steps={steps} onSave={(n) => onSave({ steps: n })} lang={lang} />;
  }

  if (type === "Goal picker") {
    const goal = (typeof value === "object" && value !== null ? value : {}) as { choice?: string; text?: string };
    return <GoalPicker choice={goal.choice} text={goal.text} age={age} lang={lang} onSave={onSave} />;
  }

  if (type === "Body map") {
    const picked = Array.isArray(value) ? (value as string[]) : [];
    const toggle = (a: string) => onSave(picked.includes(a) ? picked.filter((p) => p !== a) : [...picked, a]);
    return (
      <div className="flex flex-col gap-3">
        <BodyFigure picked={picked} onToggle={toggle} front={en ? "Front" : "सामने"} back={en ? "Back" : "पीछे"} />
        <p className="text-center text-[13px] text-ink-soft">{en ? "Touch the body where it hurts, or pick the names." : "जहाँ दर्द है, शरीर पर या नाम पर टैप करें।"}</p>
        <div className="flex flex-wrap justify-center gap-2">
          {BODY_AREAS.map((a) => (
            <button key={a} type="button" aria-pressed={picked.includes(a)} onClick={() => toggle(a)} className={`min-h-10 rounded-full border px-3.5 text-[14.5px] ${picked.includes(a) ? "border-[#28405d] bg-[#28405d] font-semibold text-white" : "border-white bg-white/60"}`}>
              {en ? a : (AREAS_HI[a] ?? a)}
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (type === "Text x3, each rated 0-10") {
    return <ActivitiesInput value={value} onSave={onSave} />;
  }

  return <p className="text-sm text-bad">{en ? "This question type isn’t shown in this version of the app." : "यह सवाल इस version में नहीं दिखता।"}</p>;
}

/** A line icon that suits an answer's words (never an emoji). */
function iconFor(option: string): NIcoName {
  const o = option.toLowerCase();
  if (o === "male") return "male";
  if (o === "female") return "female";
  if (/^no\b|none|never|not at all|nowhere/.test(o)) return "no";
  if (/^yes/.test(o)) return "check";
  if (/morning/.test(o)) return "sun";
  if (/night|evening|sleep/.test(o)) return "moon";
  if (/minute|hour|day|week|month|year|since|long/.test(o)) return "clock";
  if (/surgery|severe|fall|accident|worse|emergency/.test(o)) return "alert";
  if (/above|better|improv/.test(o)) return "up";
  if (/below/.test(o)) return "down";
  if (/sit|stand|bend|walk|lift|climb/.test(o)) return "user";
  return "dot";
}

function SliderInput({ min, max, ends, value, onSave, en, label }: { min: number; max: number; ends: [string, string]; value: unknown; onSave: (v: unknown) => void; en: boolean; label: string }) {
  const [left, right] = ends;
  const current = typeof value === "number" ? value : undefined;
  const [draft, setDraft] = useState<number>(current ?? min);
  const [moved, setMoved] = useState(current !== undefined);
  return (
    <div className="nx-g p-[18px]">
      <p className="nx-num">
        <span>{moved ? draft : "–"}</span>
        <small>{moved ? `${en ? "of" : "/"} ${max}` : en ? "Slide to choose" : "चुनने के लिए सरकाएँ"}</small>
      </p>
      <input
        className="nx-heat mt-3"
        type="range"
        min={min}
        max={max}
        step={1}
        value={draft}
        aria-label={label}
        onPointerDown={() => setMoved(true)}
        onChange={(e) => {
          setMoved(true);
          setDraft(Number(e.target.value));
        }}
        onPointerUp={(e) => onSave(Number((e.target as HTMLInputElement).value))}
        onKeyUp={(e) => onSave(Number((e.target as HTMLInputElement).value))}
      />
      <div className="nx-ends3">
        <span>{left}</span>
        <span>{right}</span>
      </div>
    </div>
  );
}

function StepsInput({ steps, onSave, lang }: { steps: number | undefined; onSave: (n: number) => void; lang: "en" | "hi" }) {
  const [text, setText] = useState(steps !== undefined ? String(steps) : "");
  return (
    <div className="flex flex-col gap-2">
      <label className="flex items-center gap-3">
        <input
          type="number"
          inputMode="numeric"
          min={0}
          max={50000}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onBlur={() => text !== "" && onSave(Math.round(Number(text)))}
          className="w-40 rounded-[18px] border-[1.5px] border-field bg-white px-4 py-3 text-lg outline-none focus:border-accent-500"
        />
        <span className="text-sm text-ink-soft">{lang === "en" ? "steps a day (a rough number is fine)" : "रोज़ के कदम (अंदाज़ा ठीक है)"}</span>
      </label>
    </div>
  );
}

function GoalPicker({ choice, text, age, lang, onSave }: { choice?: string; text?: string; age?: number; lang: "en" | "hi"; onSave: (v: unknown) => void }) {
  const goals = goalsForAge(age);
  const [writing, setWriting] = useState(choice === WRITE_OWN);
  const [own, setOwn] = useState(text ?? "");
  const en = lang === "en";
  const saveOwn = () => own.trim() && onSave({ choice: WRITE_OWN, text: own.trim() });
  return (
    <div className="flex flex-col gap-2.5">
      <div className="grid grid-cols-2 gap-2.5">
        {goals.map((g) => {
          const picked = !writing && choice === g.label;
          return (
            <button
              key={g.label}
              type="button"
              aria-pressed={picked}
              onClick={() => (setWriting(false), onSave({ choice: g.label }))}
              className={`flex flex-col items-start gap-2 rounded-[20px] border-[1.5px] p-3 text-left transition-colors ${picked ? "border-accent-500 bg-[#FFF6EC]" : "border-field bg-white"}`}
            >
              <span className={`grid size-[38px] place-items-center rounded-xl ${picked ? "bg-accent-500 text-ink" : "bg-brand-50 text-brand-700"}`}>
                <Ico name={g.icon} size={19} />
              </span>
              <span className="text-[14.5px] font-semibold leading-tight">{en ? g.label : g.hi}</span>
              <span className="text-xs leading-snug text-ink-soft">{en ? g.sub : g.subHi}</span>
            </button>
          );
        })}
      </div>
      <button
        type="button"
        aria-pressed={writing}
        onClick={() => setWriting(true)}
        className={`${CHIP} flex items-center justify-center gap-2 ${on(writing)}`}
      >
        <Ico name="edit" size={16} /> {en ? "Write my own goal" : "अपना लक्ष्य लिखें"}
      </button>
      {writing && (
        <label className="flex flex-col gap-1">
          <textarea
            autoFocus
            rows={2}
            value={own}
            maxLength={100}
            onChange={(e) => setOwn(e.target.value)}
            onBlur={saveOwn}
            placeholder={en ? "For example: dance at my daughter's wedding" : "जैसे: बेटी की शादी में नाचना"}
            className="resize-none rounded-[18px] border-[1.5px] border-field bg-white px-4 py-3 text-[15px] outline-none focus:border-accent-500"
          />
          <span className="text-right text-xs text-ink-faint">{own.length}/100</span>
        </label>
      )}
    </div>
  );
}

function ActivitiesInput({ value, onSave }: { value: unknown; onSave: (v: unknown) => void }) {
  const rows = Array.isArray(value) ? (value as { text: string; rating: number }[]) : [];
  const [drafts, setDrafts] = useState<{ text: string; rating: number }[]>(() => [0, 1, 2].map((i) => rows[i] ?? { text: "", rating: 5 }));
  const save = () => {
    const filled = drafts.filter((d) => d.text.trim() !== "").map((d) => ({ text: d.text.trim(), rating: d.rating }));
    onSave(filled.length ? filled : undefined);
  };
  return (
    <div className="flex flex-col gap-4">
      {drafts.map((d, i) => (
        <div key={i} className="flex flex-col gap-2 card p-4">
          <input
            value={d.text}
            maxLength={80}
            placeholder={`Activity ${i + 1}`}
            onChange={(e) => setDrafts((all) => all.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))}
            onBlur={save}
            className="rounded-[18px] border-[1.5px] border-field bg-white px-4 py-2.5 outline-none focus:border-accent-500"
          />
          <label className="flex items-center gap-3 text-xs text-ink-faint">
            How hard is it now? {d.rating}/10
            <input
              type="range"
              min={0}
              max={10}
              value={d.rating}
              onChange={(e) => setDrafts((all) => all.map((x, j) => (j === i ? { ...x, rating: Number(e.target.value) } : x)))}
              onPointerUp={save}
              onKeyUp={save}
              className="flex-1 accent-[#FF7800]"
            />
          </label>
        </div>
      ))}
    </div>
  );
}
