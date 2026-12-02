import { getGetMeQueryKey, useSaveProfile } from "@kynex/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { useLang } from "../../lib/lang.ts";

const GENDERS = [
  { value: "female", label: "Female" },
  { value: "male", label: "Male" },
  { value: "other", label: "Other" },
  { value: "prefer_not_to_say", label: "Prefer not to say" },
] as const;

type Gender = (typeof GENDERS)[number]["value"];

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

  // w-full and min-w-0 keep the date picker inside the card on narrow phones.
  const field = "block w-full min-w-0 appearance-none rounded-xl border border-line bg-white px-3 py-2.5 text-base font-normal outline-none focus:border-brand-500";

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 px-5 py-10">
      <header>
        <p className="text-xs font-semibold uppercase tracking-wider text-accent-600">Your profile</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">Tell us about you</h1>
      </header>
      <form onSubmit={submit} className="flex flex-col gap-4 rounded-3xl bg-white p-6 shadow-soft">
        <label className="flex flex-col gap-1 text-sm font-medium">
          Full name
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoComplete="name" required className={field} />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          Date of birth
          <input type="date" value={dateOfBirth} onChange={(e) => setDateOfBirth(e.target.value)} required className={field} />
        </label>
        <fieldset className="flex flex-col gap-2 text-sm font-medium">
          <legend className="mb-1">Gender</legend>
          <div className="grid grid-cols-2 gap-2">
            {GENDERS.map((g) => (
              <button
                key={g.value}
                type="button"
                aria-pressed={gender === g.value}
                onClick={() => setGender(g.value)}
                className={`rounded-xl border px-3 py-2.5 text-left text-sm font-normal ${gender === g.value ? "border-brand-700 bg-brand-50" : "border-line"}`}
              >
                {g.label}
              </button>
            ))}
          </div>
        </fieldset>
        <label className="flex flex-col gap-1 text-sm font-medium">
          City
          <input value={city} onChange={(e) => setCity(e.target.value)} maxLength={80} autoComplete="address-level2" required className={field} />
        </label>
        <fieldset className="flex flex-col gap-2 text-sm font-medium">
          <legend className="mb-1">Language</legend>
          <div className="grid grid-cols-2 gap-2">
            {(["en", "hi"] as const).map((l) => (
              <button
                key={l}
                type="button"
                aria-pressed={language === l}
                onClick={() => setLanguage(l)}
                className={`rounded-xl border px-3 py-2.5 text-sm font-normal ${language === l ? "border-brand-700 bg-brand-50" : "border-line"}`}
              >
                {l === "en" ? "English" : "हिन्दी"}
              </button>
            ))}
          </div>
          <p className="text-xs font-normal text-ink-faint">More languages are coming soon.</p>
        </fieldset>
        {message && (
          <p role="alert" className="rounded-xl bg-bad-soft px-3 py-2 text-sm text-bad">
            {message}
          </p>
        )}
        <button type="submit" disabled={!ready || save.isPending} className="rounded-xl bg-brand-700 px-4 py-3 font-medium text-white disabled:opacity-50">
          {save.isPending ? "Saving…" : "Continue"}
        </button>
      </form>
    </main>
  );
}
