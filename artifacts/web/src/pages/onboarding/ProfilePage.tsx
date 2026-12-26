import { getGetMeQueryKey, useSaveProfile, type Me } from "@kynex/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { useLocation } from "wouter";
import { DateOfBirthField } from "../../components/DateWheel.tsx";
import { PlaceInput } from "../../components/PlaceField.tsx";
import { Shell } from "../../components/Shell.tsx";
import { useLang } from "../../lib/lang.ts";
import { Icon, Step } from "../SignIn.tsx";

/** Mobile Screens v2: Male / Female only. */
const GENDERS = [
  { value: "male", label: "Male", labelHi: "पुरुष" },
  { value: "female", label: "Female", labelHi: "महिला" },
] as const;

type Gender = (typeof GENDERS)[number]["value"];

const LANGUAGES = [
  { value: "en", label: "English", sub: "English", subHi: "अंग्रेज़ी" },
  { value: "hi", label: "हिन्दी", sub: "Hindi", subHi: "हिंदी" },
] as const;

const PIN = "M12 22s7-6.5 7-12a7 7 0 0 0-14 0c0 5.5 7 12 7 12zM12 7.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z";
const CHECK = "M5 12l5 5 9-10";
const PERSON = "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0";

/** Whole years between the date of birth and today. */
function ageFrom(dateOfBirth: string): number | undefined {
  const dob = new Date(dateOfBirth);
  if (Number.isNaN(dob.getTime())) return undefined;
  const now = new Date();
  let age = now.getFullYear() - dob.getFullYear();
  if (now.getMonth() < dob.getMonth() || (now.getMonth() === dob.getMonth() && now.getDate() < dob.getDate())) age--;
  return age >= 0 && age < 130 ? age : undefined;
}

/**
 * "Tell us about you": step 3 of sign-up, and later the Edit profile page from Account
 * (`editing` is then the signed-in patient, and the form starts with their details).
 */
export function ProfilePage({ editing, me }: { editing?: Me; me?: Me } = {}) {
  // Centre patients arrive with what the clinic entered (V2 O8): they confirm or correct it.
  const start = editing ?? me;
  const queryClient = useQueryClient();
  const [, navigate] = useLocation();
  const [lang, setLang] = useLang();
  const en = lang === "en";
  const fromClinic = !editing && me?.origin === "centre";
  const [name, setName] = useState(editing || fromClinic ? (start?.displayName ?? "") : "");
  const [dateOfBirth, setDateOfBirth] = useState(start?.dateOfBirth?.slice(0, 10) ?? "");
  const [gender, setGender] = useState<Gender | undefined>(start?.gender === "male" || start?.gender === "female" ? start.gender : undefined);
  const [city, setCity] = useState(start?.city ?? "");
  const [language, setLanguage] = useState<"en" | "hi">(editing ? lang : "en");
  const [message, setMessage] = useState<string>();
  const save = useSaveProfile();
  // People who join through the app are asked gender and age as the first sign-up questions, as drawn, so this
  // step does not ask twice. Clinic patients never get those questions: they check the details here.
  const birth = !!editing || fromClinic;
  // They are asked where they live there too, with the centres near them (components/centres/LocationStep.tsx).
  const ready = name.trim() && (!birth || city.trim()) && (!fromClinic || (dateOfBirth && gender));
  const age = ageFrom(dateOfBirth);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!ready) return;
    setMessage(undefined);
    try {
      const res = await save.mutateAsync({
        data: { displayName: name.trim(), ...(dateOfBirth ? { dateOfBirth } : {}), ...(gender ? { gender } : {}), ...(city.trim() ? { city: city.trim() } : {}), language },
      });
      if (res.status === 200) {
        setLang(language); // the app reads in the language they chose
        queryClient.setQueryData(getGetMeQueryKey(), res);
        if (editing) navigate("/account");
        return;
      }
      setMessage(res.data.error);
    } catch {
      setMessage(en ? "Can't reach Kynex right now. Check your connection and try again." : "Kynex से अभी कनेक्ट नहीं हो पा रहा। अपना इंटरनेट चेक करें और फिर कोशिश करें।");
    }
  }

  const label = "text-[12.5px] font-semibold text-ink-faint";
  const input = "w-full min-w-0 appearance-none bg-transparent outline-none placeholder:font-normal placeholder:text-[#a0a9b0]";

  const button = (
    <button type="submit" disabled={!ready || save.isPending} className="btn-primary">
      {save.isPending ? (en ? "Saving…" : "सेव हो रहा है…") : editing ? (en ? "Save changes" : "बदलाव सेव करें") : en ? "Continue" : "आगे बढ़ें"}
    </button>
  );
  // Built once per render as plain JSX (not a component), so typing never loses focus.
  const fields = (
    <>
        <div className="-mt-1 flex flex-col gap-2.5">
          <label className="field flex flex-col py-2.5">
            <span className={label}>{en ? "Full name" : "पूरा नाम"}</span>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoComplete="name" required className={input} />
          </label>
          {birth && (
          <>
          <DateOfBirthField
            label={en ? "Date of birth" : "जन्म की तारीख़"}
            value={dateOfBirth}
            onChange={setDateOfBirth}
            right={age !== undefined && <span className="shrink-0 rounded-full bg-brand-100 px-2.5 py-1 text-xs font-bold text-brand-700">{age} {en ? "years" : "साल"}</span>}
          />
          <div>
            <div className="mb-1.5 ml-1 text-xs font-semibold text-ink-faint">{en ? "Gender" : "लिंग"}</div>
            <div className="flex rounded-full bg-cream p-1">
              {GENDERS.map((g) => (
                <button
                  key={g.value}
                  type="button"
                  aria-pressed={gender === g.value}
                  onClick={() => setGender(g.value)}
                  className={`flex-1 rounded-full px-3 py-2.5 text-[15px] font-semibold ${gender === g.value ? "bg-white text-ink shadow-[0_1px_4px_rgba(0,0,0,.1)]" : "text-ink-soft"}`}
                >
                  {en ? g.label : g.labelHi}
                </button>
              ))}
            </div>
          </div>
          </>
          )}
          {birth && (
          <label className="field flex flex-col py-2.5">
            <span className={label}>{en ? "Where do you live?" : "आप कहाँ रहते हैं?"}</span>
            <span className="flex items-center gap-2">
              <Icon d={PIN} size={18} className="shrink-0 text-accent-600" />
              <PlaceInput value={city} onChange={setCity} placeholder={en ? "Area, city or PIN code" : "इलाक़ा, शहर या PIN code"} className={input} />
            </span>
          </label>
          )}
          <div>
            <div className="mb-1.5 ml-1 mt-1 text-xs font-semibold text-ink-faint">{en ? "Language" : "भाषा"}</div>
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
                    <span className="block text-xs text-ink-faint">{en ? l.sub : l.subHi}</span>
                  </span>
                  <span className={`grid size-6 place-items-center rounded-full border-2 ${language === l.value ? "border-accent-500 bg-accent-500 text-ink" : "border-[#C9C3B5]"}`}>
                    {language === l.value && <Icon d={CHECK} size={14} className="[stroke-width:3]" />}
                  </span>
                </button>
              ))}
            </div>
            <p className="ml-1 mt-2 text-xs text-ink-faint">{en ? "You can change this any time in Account." : "आप इसे कभी भी अकाउंट में बदल सकते हैं।"}</p>
          </div>
        </div>
        {message && (
          <p role="alert" className="rounded-2xl bg-bad-soft px-4 py-3 text-sm font-medium text-bad">
            {message}
          </p>
        )}
    </>
  );

  if (editing) {
    return (
      <form onSubmit={submit}>
        <Shell me={editing} title={en ? "Edit profile" : "प्रोफ़ाइल बदलें"} back={{ href: "/account", label: en ? "Account" : "अकाउंट" }}>
          <div className="card flex flex-col gap-4 p-5">{fields}</div>
          {button}
        </Shell>
      </form>
    );
  }
  return (
    <form onSubmit={submit}>
      <Step footer={button}>
        <div className="eyebrow">{en ? "Step 3 of 4" : "स्टेप 3 / 4"}</div>
        <h1 className="h-display text-[28px]">{fromClinic ? (en ? "Check your details" : "अपनी जानकारी चेक करें") : en ? "Tell us about you" : "हमें अपने बारे में बताएं"}</h1>
        {fromClinic && me && (
          <div className="card-navy flex items-center gap-3 p-4">
            <span className="grid size-11 shrink-0 place-items-center rounded-full bg-white/10 text-[#FFB15C]">
              <Icon d={PERSON} size={22} />
            </span>
            <span>
              <span className="block text-xs font-bold text-[#FFB15C]">{en ? `Invited by ${me.clinic.name}` : `${me.clinic.name} ने बुलाया है`}</span>
              <span className="block text-[15px] font-semibold">{me.physioName ? (en ? `${me.physioName}, your physio` : `${me.physioName}, आपके फ़िज़ियो`) : en ? "Your QI Spine clinic" : "आपका QI Spine क्लिनिक"}</span>
            </span>
          </div>
        )}
        {fromClinic && <p className="-mt-2 text-sm text-ink-soft">{en ? "Your clinic filled these in. Correct anything that's wrong." : "ये जानकारी आपके क्लिनिक ने भरी है। कुछ ग़लत हो तो ठीक कर लें।"}</p>}
        {fields}
      </Step>
    </form>
  );
}
