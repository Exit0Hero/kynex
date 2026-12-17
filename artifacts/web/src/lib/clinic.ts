/**
 * The clinic's phone number for "Call my physio" (the project head, 18 Dec 2026). It lives only here.
 * QI Spine has not given the number yet, so it is empty: until it is set the Call sheet says the number is coming
 * soon and offers Message instead. Never put a made-up number here: the button dials it.
 * Write it with the country code, for example "+912000000000" (digits and a leading + only).
 */
export const CLINIC_PHONE: string = "";

/** The number to dial, or null while none is set (or if what is set does not look like a phone number). */
export function clinicPhone(): string | null {
  const n = CLINIC_PHONE.replace(/[\s-]/g, "");
  return /^\+?\d{8,15}$/.test(n) ? n : null;
}

/** The number written for people to read: +91 98765 43210. */
export function clinicPhoneText(): string | null {
  const n = clinicPhone();
  if (!n) return null;
  const m = /^\+91(\d{5})(\d{5})$/.exec(n);
  return m ? `+91 ${m[1]} ${m[2]}` : n;
}
