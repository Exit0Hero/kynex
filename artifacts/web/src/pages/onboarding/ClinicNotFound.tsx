import { SignOutButton } from "../../components/Shell.tsx";
import { Ico } from "../../components/icons.tsx";
import { CLINIC_ENTRY_KEY, Step } from "../SignIn.tsx";

/**
 * Signed in through "Coming from a QI Spine clinic?", but no clinic has added this number.
 * The person can carry on as a direct patient, or sign out and try the number the clinic has.
 */
export function ClinicNotFound() {
  return (
    <Step
      footer={
        <>
          <button
            type="button"
            className="btn-primary"
            onClick={() => {
              sessionStorage.removeItem(CLINIC_ENTRY_KEY);
              window.location.assign("/");
            }}
          >
            Continue on my own
          </button>
          <SignOutButton className="btn-secondary" label="Try another number" />
        </>
      }
    >
      <span className="grid size-14 place-items-center rounded-2xl bg-accent-50 text-accent-600">
        <Ico name="info" size={28} />
      </span>
      <h1 className="h-display text-[28px]">We couldn&apos;t find this number at a QI Spine clinic</h1>
      <p className="text-ink-soft">
        Your clinic may have your other number, or may not have added you yet. Ask them at your next visit, or try another number.
      </p>
      <p className="text-ink-soft">You can also start on your own: a few questions, and a QI Spine physio builds your plan.</p>
    </Step>
  );
}
