/**
 * Small facts the sign-up needs before it starts to talk (approved 28 Dec 2026): whether the phone already allows the
 * microphone, and whether "Can you hear me?" has been answered on this phone. The volume message comes only the first
 * time on each phone (project head's word), so its answer is kept on the phone and not on the account.
 */
const HEARD_KEY = "kynex.signup.heard";

export function heardBefore(): boolean {
  try {
    return localStorage.getItem(HEARD_KEY) === "1";
  } catch {
    return false;
  }
}
export function saveHeard(): void {
  try {
    localStorage.setItem(HEARD_KEY, "1");
  } catch {
    /* private mode: it is asked again next time */
  }
}

/** "ask": the approved pop-up comes first. "go": the phone allows it, or blocks it and will not ask (the page then says so). */
export async function micFirst(saidYes: boolean): Promise<"ask" | "go"> {
  // An iPhone forgets its answer each time: someone who has said yes to Kynex here only gets the phone's own question.
  if (saidYes) return "go";
  try {
    const p = await navigator.permissions.query({ name: "microphone" as PermissionName });
    return p.state === "prompt" ? "ask" : "go";
  } catch {
    return "ask"; // This phone cannot say.
  }
}

/** Which words the volume message uses. */
export const deviceKind = (coarse: boolean, width: number): "phone" | "tablet" | "computer" => (!coarse ? "computer" : width >= 700 ? "tablet" : "phone");
