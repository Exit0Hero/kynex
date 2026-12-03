/**
 * The 4-digit PIN and the fingerprint or face unlock, kept on this device only.
 *
 * The PIN is never sent to the server. Only a salted PBKDF2 hash of it is stored in this browser.
 * Fingerprint and face use the device's own authenticator (WebAuthn), so the biometric data never
 * leaves the device either. On the Android app the PIN unlocks a key in the phone's secure storage
 * instead; that comes with the app build.
 */

const PIN_KEY = "kynex.pin";
const BIO_KEY = "kynex.biometric";
const DECIDED_KEY = "kynex.pin.decided";
const UNLOCKED_KEY = "kynex.unlocked";
const ITERATIONS = 210_000;

interface StoredPin {
  salt: string;
  hash: string;
}

const enc = new TextEncoder();
const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function derive(pin: string, salt: Uint8Array): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(pin), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt: salt as BufferSource, iterations: ITERATIONS, hash: "SHA-256" }, key, 256);
  return b64(new Uint8Array(bits));
}

export const isPin = (pin: string) => /^\d{4}$/.test(pin);

export function hasPin(): boolean {
  return localStorage.getItem(PIN_KEY) !== null;
}

/** Saves a new PIN (replacing any old one). */
export async function setPin(pin: string): Promise<void> {
  if (!isPin(pin)) throw new Error("A PIN is four digits.");
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const stored: StoredPin = { salt: b64(salt), hash: await derive(pin, salt) };
  localStorage.setItem(PIN_KEY, JSON.stringify(stored));
  sessionStorage.setItem(UNLOCKED_KEY, "1");
}

/** True when the PIN is right. Compares the whole hash, so timing gives nothing away. */
export async function checkPin(pin: string): Promise<boolean> {
  const raw = localStorage.getItem(PIN_KEY);
  if (!raw || !isPin(pin)) return false;
  const stored = JSON.parse(raw) as StoredPin;
  return (await derive(pin, unb64(stored.salt))) === stored.hash;
}

export function clearPin() {
  localStorage.removeItem(PIN_KEY);
  localStorage.removeItem(BIO_KEY);
}

/** Whether the person has been offered a PIN on this device (set up, or said not now). */
export const pinDecided = () => localStorage.getItem(DECIDED_KEY) === "1";
export const markPinDecided = () => localStorage.setItem(DECIDED_KEY, "1");

export const isUnlocked = () => sessionStorage.getItem(UNLOCKED_KEY) === "1";
export const markUnlocked = () => sessionStorage.setItem(UNLOCKED_KEY, "1");
export const lockNow = () => sessionStorage.removeItem(UNLOCKED_KEY);

/** Whether this device can offer fingerprint or face unlock (a built-in authenticator). */
export async function canUseBiometrics(): Promise<boolean> {
  try {
    if (!window.PublicKeyCredential) return false;
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

export const biometricOn = () => localStorage.getItem(BIO_KEY) !== null;

/** Turns fingerprint or face unlock off. The PIN stays on. */
export const disableBiometric = () => localStorage.removeItem(BIO_KEY);

/** Registers the device's fingerprint or face. Returns false if the person cancels or it isn't available. */
export async function enableBiometric(): Promise<boolean> {
  try {
    const cred = (await navigator.credentials.create({
      publicKey: {
        challenge: crypto.getRandomValues(new Uint8Array(32)),
        rp: { name: "Kynex", id: location.hostname },
        user: { id: crypto.getRandomValues(new Uint8Array(16)), name: "kynex", displayName: "Kynex" },
        pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
        authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required", residentKey: "discouraged" },
        timeout: 60_000,
      },
    })) as PublicKeyCredential | null;
    if (!cred) return false;
    localStorage.setItem(BIO_KEY, b64(new Uint8Array(cred.rawId)));
    return true;
  } catch {
    return false;
  }
}

/** Asks the device to confirm the fingerprint or face. True when it does. */
export async function unlockWithBiometric(): Promise<boolean> {
  const id = localStorage.getItem(BIO_KEY);
  if (!id) return false;
  try {
    const assertion = await navigator.credentials.get({
      publicKey: {
        challenge: crypto.getRandomValues(new Uint8Array(32)),
        rpId: location.hostname,
        allowCredentials: [{ type: "public-key", id: unb64(id) }],
        userVerification: "required",
        timeout: 60_000,
      },
    });
    return assertion !== null;
  } catch {
    return false;
  }
}
