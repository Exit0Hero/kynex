import { useState } from "react";
import { Ico } from "./icons.tsx";

export type Invite = { name: string; mobile: string | null; email: string | null; code: string; expiresAt: string };

const WHATSAPP = "M5 3h4l2 5-3 2a11 11 0 0 0 6 6l2-3 5 2v4a2 2 0 0 1-2 2A17 17 0 0 1 3 5a2 2 0 0 1 2-2z";
const MAIL = "M3 6h18v12H3zM3 7l9 6 9-6";

const spaced = (code: string) => `${code.slice(0, 4)} ${code.slice(4)}`;

/** The message the patient gets, on WhatsApp or by email. The link carries the code, so one tap signs them in. */
export function inviteMessage(invite: Invite, from: string): string {
  const first = invite.name.split(/\s+/)[0] ?? invite.name;
  const until = new Date(invite.expiresAt).toLocaleDateString("en-IN", { day: "numeric", month: "long" });
  return [
    `Hi ${first}, ${from} at QI Spine has set up your Kynex exercise plan.`,
    ``,
    `Open this link to start: ${window.location.origin}/clinic?code=${invite.code}`,
    ``,
    `Or open Kynex, tap "Coming from a QI Spine clinic?" and enter your code: ${spaced(invite.code)}`,
    ``,
    `The code works once, until ${until}.`,
  ].join("\n");
}

export const EMAIL_SUBJECT = "Your QI Spine exercise plan is ready on Kynex";

/** The email version: a proper letter, with numbered steps, the emergency line and a sign-off. */
export function inviteEmail(invite: Invite, from: string): string {
  const first = invite.name.split(/\s+/)[0] ?? invite.name;
  const until = new Date(invite.expiresAt).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });
  return [
    `Dear ${first},`,
    ``,
    `${from === "QI Spine" ? "Your physio" : from} at QI Spine has set up your personal exercise plan on Kynex, QI Spine's home exercise app. Your physio will guide you through each exercise, and the app checks your form using your phone's camera.`,
    ``,
    `To get started:`,
    ``,
    `1. Open this link on your phone: ${window.location.origin}/clinic?code=${invite.code}`,
    `2. If the link doesn't open, open Kynex, tap "Coming from a QI Spine clinic?" and enter your code: ${spaced(invite.code)}`,
    ``,
    `Your code works once and is valid until ${until}. If it has expired, reply to this email or call your clinic and we'll send you a new one.`,
    ``,
    `Kynex gives guidance, not a diagnosis. In an emergency, call 108.`,
    ``,
    `Warm regards,`,
    from,
    `QI Spine`,
  ].join("\n");
}

/**
 * Sends the invite from the physio's own phone or computer: WhatsApp opens with the message typed in,
 * and the email app if there's an email. Automatic sending replaces this once QI Spine's
 * WhatsApp Business API and email service are set up.
 */
export function InviteSheet({ invite, from, onClose }: { invite: Invite; from: string; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const text = inviteMessage(invite, from);
  const until = new Date(invite.expiresAt).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });
  const waNumber = (invite.mobile ?? "").replace(/\D/g, "");

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      window.prompt("Copy this message for the patient:", text);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-[rgba(11,34,51,.45)] md:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-label={`Invite ${invite.name}`}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92dvh] w-full max-w-md flex-col gap-4 overflow-y-auto rounded-t-[28px] bg-canvas px-5 pb-[max(env(safe-area-inset-bottom),20px)] pt-3 md:rounded-[28px] md:pb-5 md:pt-5"
      >
        <div className="mx-auto h-1.5 w-10 shrink-0 rounded-full bg-field md:hidden" />
        <div className="text-center">
          <p className="text-[13px] font-semibold uppercase tracking-wide text-ink-faint">Invite code for {invite.name}</p>
          <p className="mt-1 font-mono text-[38px] font-bold tracking-[.12em]">{spaced(invite.code)}</p>
          <p className="text-sm text-ink-soft">Works once, until {until}. A new code replaces this one.</p>
        </div>

        <pre className="whitespace-pre-wrap rounded-2xl bg-white px-4 py-3 font-sans text-[13.5px] leading-relaxed text-ink-soft ring-1 ring-line">{text}</pre>

        <div className="flex flex-col gap-2.5">
          {waNumber ? (
            <a
              href={`https://wa.me/${waNumber}?text=${encodeURIComponent(text)}`}
              target="_blank"
              rel="noreferrer"
              className="flex min-h-[52px] items-center justify-center gap-2 rounded-full bg-[#25D366] px-5 text-[16px] font-bold text-white"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d={WHATSAPP} />
              </svg>
              Send on WhatsApp
            </a>
          ) : (
            <p className="rounded-2xl bg-accent-50 px-4 py-3 text-sm text-ink-soft">No WhatsApp number on file. Copy the message and send it another way.</p>
          )}
          {invite.email && (
            <a
              href={`mailto:${invite.email}?subject=${encodeURIComponent(EMAIL_SUBJECT)}&body=${encodeURIComponent(inviteEmail(invite, from))}`}
              className="btn-secondary gap-2"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d={MAIL} />
              </svg>
              Send by email
            </a>
          )}
          <button type="button" onClick={copy} className="btn-ghost gap-2">
            <Ico name={copied ? "check" : "doc"} size={18} /> {copied ? "Message copied" : "Copy message"}
          </button>
        </div>
        <button type="button" onClick={onClose} className="text-center text-sm font-semibold text-ink-soft underline underline-offset-2">
          Done
        </button>
      </div>
    </div>
  );
}
