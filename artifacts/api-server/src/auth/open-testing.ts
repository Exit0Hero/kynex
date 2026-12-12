/**
 * Open testing (project head, 12 Dec 2026, D-094), for the test app only: anyone with the link signs in with
 * any mobile number and the fixed code, gets the starter exercises, and can wipe their answers and start again.
 *
 * The fixed code is public, so anyone can open or wipe any number's data: made-up details only.
 * MUST BE OFF BEFORE REAL PATIENTS: set KYNEX_OPEN_TESTING=off. It is also off by itself once an SMS provider
 * is connected (SMS_PROVIDER).
 */
export function openTesting(): boolean {
  return process.env.KYNEX_OPEN_TESTING !== "off" && !process.env.SMS_PROVIDER;
}
