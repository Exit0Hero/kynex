import type { ReactNode } from "react";

/** Small pieces shared by the patient's Kin pages and the family member's pages. */

/** Relationships a patient can choose for a person they add (upstream added mother and father, 26 Dec 2026). */
export type Relation = "spouse" | "son" | "daughter" | "mother" | "father" | "friend" | "other";

const RELATION: Record<Relation, { en: string; hi: string }> = {
  spouse: { en: "Spouse", hi: "जीवनसाथी" },
  son: { en: "Son", hi: "बेटा" },
  daughter: { en: "Daughter", hi: "बेटी" },
  mother: { en: "Mother", hi: "माँ" },
  father: { en: "Father", hi: "पिता" },
  friend: { en: "Friend", hi: "दोस्त" },
  other: { en: "Other", hi: "अन्य" },
};

export const relationLabel = (r: Relation, en: boolean) => RELATION[r][en ? "en" : "hi"];
export const nameLabel = (name: string, _en: boolean) => name;

/** The three things a patient can allow, in the order drawn. */
export const PERMISSIONS = [
  { key: "progress", en: "See my progress", hi: "मेरी प्रगति देखें" },
  { key: "reports", en: "See my session reports", hi: "मेरी सेशन रिपोर्ट देखें" },
  { key: "messages", en: "Send me messages", hi: "मुझे संदेश भेजें" },
] as const;

/** A round letter for a person, as drawn. */
export function KinAvatar({ name, size = 46 }: { name: string; size?: number }) {
  return (
    <span className="nx-av" style={{ width: size, height: size, fontSize: size > 50 ? 20 : 15 }} aria-hidden>
      {(name.trim()[0] ?? "K").toUpperCase()}
    </span>
  );
}

/** A switch row: title, a line under it, and the orange switch. */
export function SwitchRow({ title, note, on, onChange, disabled }: { title: string; note?: string; on: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={on} disabled={disabled} className="nx-row" onClick={() => onChange(!on)}>
      <span className="rl">
        {title}
        {note && <small>{note}</small>}
      </span>
      <span className="nx-tog" aria-hidden />
    </button>
  );
}

/** "Watch me live": drawn and agreed, not built yet (D-138). Shows as a switch that cannot be turned on, with "Coming soon". */
export function SoonRow({ title, note, en }: { title: string; note?: string; en: boolean }) {
  return (
    <div className="nx-row" aria-disabled="true" style={{ opacity: 0.72 }}>
      <span className="rl">
        {title}
        {note && <small>{note}</small>}
      </span>
      <span className="whitespace-nowrap rounded-full bg-[rgba(244,128,32,.13)] px-2 py-1 text-note font-semibold text-[#b85a0b]">{en ? "Coming soon" : "जल्द आ रहा है"}</span>
      <span className="nx-tog" aria-hidden />
    </div>
  );
}

/** A locked line: something the patient has not shared. */
export function LockedRow({ icon, title, note }: { icon: ReactNode; title: string; note: string }) {
  return (
    <div className="nx-row">
      <span className="chip">{icon}</span>
      <span className="rl">
        {title}
        <small>{note}</small>
      </span>
    </div>
  );
}
