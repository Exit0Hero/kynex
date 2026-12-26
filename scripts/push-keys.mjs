// Makes a new pair of notification keys and prints them once. Run it in the Replit shell and copy the two values
// straight into Replit Secrets. Never paste them into chat, a document or the code.
// Changing the keys later means every phone has to allow notifications again.
import { createECDH } from "node:crypto";

const pair = createECDH("prime256v1");
pair.generateKeys();
console.log(`KYNEX_PUSH_PUBLIC_KEY   ${pair.getPublicKey("base64url")}`);
// The private key is always written as 32 bytes, also when it starts with a zero.
const key = pair.getPrivateKey();
console.log(`KYNEX_PUSH_PRIVATE_KEY  ${Buffer.concat([Buffer.alloc(32 - key.length), key]).toString("base64url")}`);
