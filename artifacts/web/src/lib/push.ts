/**
 * Notifications on this phone or browser. No screen uses this yet: the pop-up, list and settings are drawn and
 * wait for approval (docs/NOTIFICATIONS.md).
 */

export type PushHere =
  /** Kynex can ask now. */
  | "can_ask"
  /** Allowed already. */
  | "on"
  /** Refused: only the phone's or browser's own settings can undo it. */
  | "blocked"
  /** iPhone or iPad in a browser tab: add Kynex to the Home Screen first. */
  | "add_to_home_screen"
  /** This browser cannot do it. */
  | "unavailable";

export interface Surroundings {
  userAgent: string;
  touchPoints: number;
  /** Opened from its own icon, not in a browser tab. */
  standalone: boolean;
  hasPush: boolean;
  permission: NotificationPermission | undefined;
}

/** iPads say they are Macs, but a Mac has no touch screen. */
export const isAppleMobile = (s: Pick<Surroundings, "userAgent" | "touchPoints">) =>
  /iPhone|iPad|iPod/.test(s.userAgent) || (/Macintosh/.test(s.userAgent) && s.touchPoints > 1);

export function pushHere(s: Surroundings = surroundings()): PushHere {
  if (isAppleMobile(s) && !s.standalone) return "add_to_home_screen";
  if (!s.hasPush || s.permission === undefined) return "unavailable";
  return s.permission === "granted" ? "on" : s.permission === "denied" ? "blocked" : "can_ask";
}

function surroundings(): Surroundings {
  return {
    userAgent: navigator.userAgent,
    touchPoints: navigator.maxTouchPoints,
    standalone: matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true,
    hasPush: "serviceWorker" in navigator && "PushManager" in window,
    permission: "Notification" in window ? Notification.permission : undefined,
  };
}

export function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const text = atob(base64url.replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i += 1) out[i] = text.charCodeAt(i);
  return out;
}

/**
 * Asks the phone's own question and gives this device's address to save on the server. Call it straight from a
 * tap: iPhones refuse the question otherwise. `publicKey` comes from GET /me/notification-settings.
 */
export async function turnOnPush(publicKey: string): Promise<{ state: PushHere; device?: { endpoint: string; p256dh: string; auth: string } }> {
  const here = pushHere();
  if (here !== "can_ask" && here !== "on") return { state: here };
  if (here === "can_ask" && (await Notification.requestPermission()) !== "granted") return { state: pushHere() };
  const worker = await navigator.serviceWorker.register("/push-sw.js", { scope: "/", updateViaCache: "none" });
  await navigator.serviceWorker.ready;
  const applicationServerKey = keyBytes(publicKey);
  let sub = await worker.pushManager.getSubscription();
  const used = sub?.options.applicationServerKey;
  // Made with an older key of ours: it would never receive anything.
  if (sub && used && !new Uint8Array(used).every((b, i) => b === applicationServerKey[i])) {
    await sub.unsubscribe();
    sub = null;
  }
  sub ??= await worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey });
  const { endpoint, keys } = sub.toJSON();
  return endpoint && keys?.p256dh && keys.auth ? { state: "on", device: { endpoint, p256dh: keys.p256dh, auth: keys.auth } } : { state: "unavailable" };
}

/** Takes this browser off (the phone's permission itself can only be taken back in its settings). */
export async function turnOffPush(): Promise<void> {
  const worker = await navigator.serviceWorker?.getRegistration("/");
  await (await worker?.pushManager.getSubscription())?.unsubscribe();
}

/** A notification was tapped while Kynex was open. During an exercise session nothing moves. */
export function onNotificationOpened(go: (link: string) => void, inSession: () => boolean): () => void {
  const hear = (e: MessageEvent<{ type?: string; link?: string }>) => {
    if (e.data?.type === "kynex-open" && e.data.link && !inSession()) go(e.data.link);
  };
  navigator.serviceWorker?.addEventListener("message", hear);
  return () => navigator.serviceWorker?.removeEventListener("message", hear);
}
