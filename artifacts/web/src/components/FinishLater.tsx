import { Link } from "wouter";

/**
 * "Save and finish later", at the top of a sign-up page. It is kept away from the foot of the page, where Next and
 * Continue are: a second tap on one of those must never land on it (screen recording, 23 Dec 2026; lib/signup-flow.ts).
 */
export function FinishLater({ en }: { en: boolean }) {
  return (
    <div className="nx-later">
      <Link href="/">{en ? "Save and finish later" : "सेव करें, बाद में पूरा करें"}</Link>
    </div>
  );
}
