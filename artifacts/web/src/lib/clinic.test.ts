import assert from "node:assert/strict";
import { test } from "node:test";
import { CLINIC_PHONE, clinicPhone, clinicPhoneText } from "./clinic.ts";

test("Call my physio only ever dials a real, valid number (never a made-up one)", () => {
  // Empty until QI Spine gives the number; if it is set, it must be a plausible phone number.
  assert.ok(CLINIC_PHONE === "" || /^\+?\d{8,15}$/.test(CLINIC_PHONE.replace(/[\s-]/g, "")));
  if (CLINIC_PHONE === "") {
    assert.equal(clinicPhone(), null);
    assert.equal(clinicPhoneText(), null);
  }
});
