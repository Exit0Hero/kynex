import { createCipheriv, createECDH, createPrivateKey, createPublicKey, hkdfSync, randomBytes, sign } from "node:crypto";

/**
 * Web push with Node's own crypto, no extra package:
 * the message is locked so only that browser can read it (RFC 8291, RFC 8188 "aes128gcm"), and the request
 * carries a signed note saying who is sending (VAPID, RFC 8292).
 */

export interface PushKeys {
  publicKey: string;
  privateKey: string;
  /** "mailto:..." or "https://...": where the push service can reach us about a problem. */
  contact: string;
}

export interface WebDevice {
  endpoint: string;
  p256dh: string;
  auth: string;
}

/** Our keys from the environment, or null when they are not set up (then nothing is ever sent). */
export function pushKeys(env: NodeJS.ProcessEnv = process.env): PushKeys | null {
  const { KYNEX_PUSH_PUBLIC_KEY: publicKey, KYNEX_PUSH_PRIVATE_KEY: privateKey, KYNEX_PUSH_CONTACT: contact } = env;
  if (!publicKey || !privateKey || !contact || !/^(mailto:|https:\/\/)/.test(contact)) return null;
  if (unb64(publicKey).length !== 65 || unb64(privateKey).length !== 32) return null;
  return { publicKey, privateKey, contact };
}

/** The master switch. Until KYNEX_PUSH is "on" and the keys are set, messages are listed in the app but no phone is contacted. */
export const pushReady = (): PushKeys | null => (process.env.KYNEX_PUSH === "on" ? pushKeys() : null);

const b64 = (b: Uint8Array) => Buffer.from(b).toString("base64url");
const unb64 = (s: string) => Buffer.from(s, "base64url");

/** The push services browsers really use. Anything else is refused, so the server can't be made to call other addresses. */
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /^web\.push\.apple\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/];

export function allowedEndpoint(endpoint: string, production = process.env.NODE_ENV === "production"): boolean {
  let u: URL;
  try {
    u = new URL(endpoint);
  } catch {
    return false;
  }
  if (u.username || u.password || endpoint.length > 1000) return false;
  if (!production && u.protocol === "http:" && u.hostname === "127.0.0.1") return true; // the tests' stand-in push service
  return u.protocol === "https:" && !u.port && PUSH_HOSTS.some((h) => h.test(u.hostname));
}

/** A browser's keys must be a real point on the curve and a 16-byte secret. */
export function validDeviceKeys(p256dh: string, auth: string): boolean {
  try {
    if (unb64(auth).length !== 16 || unb64(p256dh).length !== 65) return false;
    const ecdh = createECDH("prime256v1");
    ecdh.generateKeys();
    ecdh.computeSecret(unb64(p256dh));
    return true;
  } catch {
    return false;
  }
}

const RECORD_SIZE = 4096;
/** Push services must accept 4096 bytes; 103 of them are the header, the marker and the lock's own tag. */
export const MAX_MESSAGE_BYTES = RECORD_SIZE - 86 - 17;

/** Locks a message for one browser. `fixed` is only for checking against the worked example in RFC 8291. */
export function encrypt(text: string, device: Pick<WebDevice, "p256dh" | "auth">, fixed?: { salt: Buffer; privateKey: Buffer }): Buffer {
  const plain = Buffer.from(text, "utf8");
  if (plain.length > MAX_MESSAGE_BYTES) throw new Error("Notification is too long.");
  const theirs = unb64(device.p256dh);
  const ecdh = createECDH("prime256v1");
  if (fixed) ecdh.setPrivateKey(fixed.privateKey);
  else ecdh.generateKeys();
  const ours = ecdh.getPublicKey();
  const salt = fixed?.salt ?? randomBytes(16);
  const ikm = Buffer.from(hkdfSync("sha256", ecdh.computeSecret(theirs), unb64(device.auth), Buffer.concat([Buffer.from("WebPush: info\0"), theirs, ours]), 32));
  const key = Buffer.from(hkdfSync("sha256", ikm, salt, "Content-Encoding: aes128gcm\0", 16));
  const nonce = Buffer.from(hkdfSync("sha256", ikm, salt, "Content-Encoding: nonce\0", 12));
  const cipher = createCipheriv("aes-128-gcm", key, nonce);
  // 0x02 marks the last (here the only) record.
  const body = Buffer.concat([cipher.update(Buffer.concat([plain, Buffer.from([2])])), cipher.final(), cipher.getAuthTag()]);
  const size = Buffer.alloc(4);
  size.writeUInt32BE(RECORD_SIZE);
  return Buffer.concat([salt, size, Buffer.from([ours.length]), ours, body]);
}

/** The signed note that says the message is from us. Valid for 12 hours (push services refuse more than 24). */
export function vapidHeader(endpoint: string, keys: PushKeys, now = Date.now()): string {
  const point = unb64(keys.publicKey);
  const jwk = { kty: "EC", crv: "P-256", x: b64(point.subarray(1, 33)), y: b64(point.subarray(33, 65)) };
  const head = b64(Buffer.from(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const claims = b64(Buffer.from(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: keys.contact })));
  const key = createPrivateKey({ key: { ...jwk, d: keys.privateKey }, format: "jwk" });
  const signature = sign("sha256", Buffer.from(`${head}.${claims}`), { key, dsaEncoding: "ieee-p1363" });
  return `vapid t=${head}.${claims}.${b64(signature)}, k=${keys.publicKey}`;
}

/** For tests: the public half as a key object. */
export const publicKeyOf = (publicKey: string) => {
  const point = unb64(publicKey);
  return createPublicKey({ key: { kty: "EC", crv: "P-256", x: b64(point.subarray(1, 33)), y: b64(point.subarray(33, 65)) }, format: "jwk" });
};

/** sent; gone = the browser no longer accepts messages, forget it; later = try again; refused = our mistake, don't repeat. */
export type SendResult = "sent" | "gone" | "later" | "refused";

export async function sendWebPush(device: WebDevice, message: string, keys: PushKeys, options: { ttlSeconds: number; urgent: boolean }): Promise<SendResult> {
  if (!allowedEndpoint(device.endpoint)) return "refused";
  let status: number;
  try {
    const res = await fetch(device.endpoint, {
      method: "POST",
      headers: {
        Authorization: vapidHeader(device.endpoint, keys),
        "Content-Encoding": "aes128gcm",
        "Content-Type": "application/octet-stream",
        TTL: String(Math.max(0, Math.floor(options.ttlSeconds))),
        Urgency: options.urgent ? "high" : "normal",
      },
      body: new Uint8Array(encrypt(message, device)),
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
    status = res.status;
    await res.body?.cancel();
  } catch {
    return "later";
  }
  if (status >= 200 && status < 300) return "sent";
  if (status === 404 || status === 410) return "gone";
  if (status === 429 || status >= 500) return "later";
  // The address is not logged: it identifies a person's phone.
  console.error(`A push service refused a message (${status}).`);
  return "refused";
}
