import { getGetMeQueryKey, useSaveProfile } from "@kynex/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { useLang } from "../../lib/lang.ts";
import { Icon, Step } from "../SignIn.tsx";

/** Mobile Screens v2: Male / Female only. */
const GENDERS = [
  { value: "male", label: "Male" },
  { value: "female", label: "Female" },
] as const;

type Gender = (typeof GENDERS)[number]["value"];

const LANGUAGES = [
  { value: "en", label: "English", sub: "English" },
  { value: "hi", label: "हिन्दी", sub: "Hindi" },
] as const;

const PIN = "M12 22s7-6.5 7-12a7 7 0 0 0-14 0c0 5.5 7 12 7 12zM12 7.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z";
const CHECK = "M5 12l5 5 9-10";

/** Whole years between the date of birth and today. */
function ageFrom(dateOfBirth: string): number | undefined {
  const dob = new Date(dateOfBirth);
  if (Number.isNaN(dob.getTime())) return undefined;
  const now = new Date();
  let age = now.getFullYear() - dob.getFullYear();
  if (now.getMonth() < dob.getMonth() || (now.getMonth() === dob.getMonth() && now.getDate() < dob.getDate())) age--;
  return age >= 0 && age < 130 ? age : undefined;
}

export function ProfilePage() {
  const queryClient = useQueryClient();
  const [, setLang] = useLang();
  const [name, setName] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [gender, setGender] = useState<Gender>();
  const [city, setCity] = useState("");
  const [language, setLanguage] = useState<"en" | "hi">("en");
  const [message, setMessage] = useState<string>();
  const save = useSaveProfile();
  const ready = name.trim() && dateOfBirth && gender && city.trim();
  const age = ageFrom(dateOfBirth);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!ready || !gender) return;
    setMessage(undefined);
    try {
      const res = await save.mutateAsync({
        data: { displayName: name.trim(), dateOfBirth, gender, city: city.trim(), language },
      });
      if (res.status === 200) {
        setLang(language); // the app reads in the language they chose
        queryClient.setQueryData(getGetMeQueryKey(), res);
        return;
      }
      setMessage(res.data.error);
    } catch {
      setMessage("Can't reach Kynex right now. Check your connection and try again.");
    }
  }

  const label = "text-[12.5px] font-semibold text-ink-faint";
  const input = "w-full min-w-0 appearance-none bg-transparent outline-none placeholder:font-normal placeholder:text-[#a0a9b0]";

  return (
    <form onSubmit={submit}>
      <Step
        footer={
          <button type="submit" disabled={!ready || save.isPending} className="btn-primary">
            {save.isPending ? "Saving…" : "Continue"}
          </button>
        }
      >
        <div className="eyebrow">Step 3 of 4</div>
        <h1 className="h-display text-[28px]">Tell us about you</h1>
        <div className="-mt-1 flex flex-col gap-2.5">
          <label className="field flex flex-col py-2.5">
            <span className={label}>Full name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoComplete="name" required className={input} />
          </label>
          <label className="field flex flex-col py-2.5">
            <span className={label}>Date of birth</span>
            <span className="flex items-center gap-2">
              <input type="date" value={dateOfBirth} onChange={(e) => setDateOfBirth(e.target.value)} required className={input} />
              {age !== undefined && <span className="shrink-0 rounded-full bg-brand-100 px-2.5 py-1 text-xs font-bold text-brand-700">{age} years</span>}
            </span>
          </label>
          <div>
            <div className="mb-1.5 ml-1 text-xs font-semibold text-ink-faint">Gender</div>
            <div className="flex rounded-full bg-cream p-1">
              {GENDERS.map((g) => (
                <button
                  key={g.value}
                  type="button"
                  aria-pressed={gender === g.value}
                  onClick={() => setGender(g.value)}
                  className={`flex-1 rounded-full px-3 py-2.5 text-[15px] font-semibold ${gender === g.value ? "bg-white text-ink shadow-[0_1px_4px_rgba(0,0,0,.1)]" : "text-ink-soft"}`}
                >
                  {g.label}
                </button>
              ))}
            </div>
          </div>
          <label className="field flex flex-col py-2.5">
            <span className={label}>Where do you live?</span>
            <span className="flex items-center gap-2">
              <Icon d={PIN} size={18} className="shrink-0 text-accent-600" />
              <input
                value={city}
                onChange={(e) => setCity(e.target.value)}
                maxLength={80}
                autoComplete="address-level2"
                required
                placeholder="Your city"
                className={input}
              />
            </span>
          </label>
          <div>
            <div className="mb-1.5 ml-1 mt-1 text-xs font-semibold text-ink-faint">Language</div>
            <div className="grid grid-cols-2 gap-2.5">
              {LANGUAGES.map((l) => (
                <button
                  key={l.value}
                  type="button"
                  aria-pressed={language === l.value}
                  onClick={() => setLanguage(l.value)}
                  className={`card flex items-center gap-2 px-4 py-3 text-left ${language === l.value ? "!border-2 !border-accent-500 !bg-[#FFF6EC]" : ""}`}
                >
                  <span className="flex-1">
                    <span className="block text-[16.5px] font-semibold">{l.label}</span>
                    <span className="block text-xs text-ink-faint">{l.sub}</span>
                  </span>
                  <span className={`grid size-6 place-items-center rounded-full border-2 ${language === l.value ? "border-accent-500 bg-accent-500 text-ink" : "border-[#C9C3B5]"}`}>
                    {language === l.value && <Icon d={CHECK} size={14} className="[stroke-width:3]" />}
                  </span>
                </button>
              ))}
            </div>
            <p className="ml-1 mt-2 text-xs text-ink-faint">You can change this any time in Settings.</p>
          </div>
        </div>
        {message && (
          <p role="alert" className="rounded-2xl bg-bad-soft px-4 py-3 text-sm font-medium text-bad">
            {message}
          </p>
        )}
      </Step>
    </form>
  );
}
