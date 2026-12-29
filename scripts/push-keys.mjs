// Makes the three keys for notifications and prints them once. Run it in the Replit shell and copy the values
// straight into Replit Secrets. Never paste them into chat, a document or the code.
// Changing the first two later means every phone has to allow notifications again.
import { createECDH, randomBytes } from "node:crypto";

const pair = createECDH("prime256v1");
pair.generateKeys();
console.log(`KYNEX_PUSH_PUBLIC_KEY   ${pair.getPublicKey("base64url")}`);
// The private key is always written as 32 bytes, also when it starts with a zero.
const key = pair.getPrivateKey();
console.log(`KYNEX_PUSH_PRIVATE_KEY  ${Buffer.concat([Buffer.alloc(32 - key.length), key]).toString("base64url")}`);
// Only the scheduled job knows this one (replit-reminder-job/README.md).
console.log(`KYNEX_NOTIFY_RUN_KEY    ${randomBytes(32).toString("hex")}`);
