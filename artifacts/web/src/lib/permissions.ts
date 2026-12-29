/**
 * The four permissions Kynex asks for, and what each one switches on. The pop-up for each one explains
 * why before the browser or phone asks. The answer is kept on this device.
 *
 * On the web, camera, microphone and notifications use the browser's own prompts. Contacts only exists
 * in the Android app (a browser has no contacts list), and the phone's own prompt for every permission
 * comes with the Android app build.
 */

export type PermissionId = "camera" | "microphone" | "contacts" | "notifications";
export type PermissionState = "on" | "off" | "not_asked" | "unavailable";

export const PERMISSIONS: {
  id: PermissionId;
  title: string;
  why: string;
  wontWork: string;
}[] = [
  {
    id: "camera",
    title: "Kynex needs your camera",
    why: "To watch your form and count your reps while you exercise.",
    wontWork: "Without it, exercise sessions can't start.",
  },
  {
    id: "microphone",
    title: "Kynex needs your microphone",
    why: "So you can talk to Kynex, answer by voice and join video visits with your physio.",
    wontWork: "Without it, voice answers and video visits won't work.",
  },
  {
    id: "contacts",
    title: "Kynex would like your contacts",
    why: "So you can pick family members from your contacts and add them to Kin.",
    wontWork: "Without it, picking family from your contacts won't work.",
  },
  {
    id: "notifications",
    title: "Kynex would like to send notifications",
    why: "For session reminders and messages from your physio.",
    wontWork: "Without it, you won't get reminders or message alerts.",
  },
];

const KEY = "kynex.permissions";

type Stored = Partial<Record<PermissionId, PermissionState>>;

export function readPermissions(): Stored {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}") as Stored;
  } catch {
    return {};
  }
}

export function savePermission(id: PermissionId, state: PermissionState) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...readPermissions(), [id]: state }));
  } catch {
    // private mode: the choice isn't remembered and the pop-ups show again next time
  }
}

/** The state to show: what was saved, or what the browser reports when there is no save yet. */
export function stateOf(id: PermissionId): PermissionState {
  const saved = readPermissions()[id];
  if (saved) return saved;
  return "not_asked";
}

/** Asks the browser for one permission. Returns the state it ends in. */
export async function askBrowser(id: PermissionId): Promise<PermissionState> {
  if (id === "contacts") return "unavailable"; // Android app only
  try {
    if (id === "camera" || id === "microphone") {
      if (!navigator.mediaDevices?.getUserMedia) return "unavailable";
      const stream = await navigator.mediaDevices.getUserMedia(id === "camera" ? { video: true } : { audio: true });
      stream.getTracks().forEach((t) => t.stop()); // we only wanted the permission, not the feed
      return "on";
    }
    if (id === "notifications") {
      if (!("Notification" in window)) return "unavailable";
      const result = await Notification.requestPermission();
      return result === "granted" ? "on" : "off";
    }
  } catch {
    return "off"; // refused, or the device has no camera or microphone
  }
  return "off";
}

/** Phones and tablets have a touch screen; a computer doesn't, and has no contacts list. */
export const isPhoneOrTablet = () => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;

/**
 * The permissions asked right after the sign-up: contacts only on phones and tablets. Notifications are not among
 * them: Kynex asks after the first finished session (approved 26 Dec 2026, components/notify/AskReminders.tsx).
 */
export const permissionsAskedHere = () => PERMISSIONS.filter((p) => p.id !== "notifications" && (p.id !== "contacts" || isPhoneOrTablet()));

/** Whether the pop-ups have been gone through on this device (for the permissions asked here). */
export function permissionsDone(): boolean {
  const saved = readPermissions();
  return permissionsAskedHere().every((p) => saved[p.id] !== undefined);
}
