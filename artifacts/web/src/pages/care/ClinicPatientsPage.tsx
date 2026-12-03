import { getListClinicPatientsQueryKey, useAcknowledgeSafetyFlag, useAddClinicPatient, useListClinicPatients, type Me } from "@kynex/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Card, Shell } from "../../components/Shell.tsx";
import { Avatar, Ico } from "../../components/icons.tsx";
import { DateOfBirthField } from "../../components/DateWheel.tsx";
import { Badge } from "../../components/ui.tsx";
import { failed, ok } from "../../lib/api.ts";

const STAGE: Record<"profile" | "questionnaire" | "ready", string> = {
  profile: "Signing up",
  questionnaire: "Questionnaire to do",
  ready: "Ready for physio",
};

const FLAG: Record<string, string> = {
  urgent_call: "Urgent call needed",
  call_112: "Told to call 112",
  review_before_exercise: "Review before exercise",
  alert: "Safety alert",
};

/** Every patient at the clinic. Flagged patients come first; each flag can be acknowledged once the clinic has spoken to them. */
export function ClinicPatientsPage({ me }: { me: Me }) {
  const queryClient = useQueryClient();
  // Refreshes every 30 seconds, so a flag appears here within a minute of the patient answering.
  const list = useListClinicPatients({ query: { queryKey: getListClinicPatientsQueryKey(), refetchInterval: 30_000 } });
  const acknowledge = useAcknowledgeSafetyFlag();
  const add = useAddClinicPatient();
  const [mobile, setMobile] = useState("");
  const [name, setName] = useState("");
  const [dob, setDob] = useState("");
  const [gender, setGender] = useState<"male" | "female">();
  const [copied, setCopied] = useState(false);
  const inviteLink = `${window.location.origin}/clinic`;
  async function copyInvite() {
    const text = `Your QI Spine physio has added you to Kynex. Open ${inviteLink} and sign in with this mobile number.`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setMessage(`Copy this link for the patient: ${inviteLink}`);
    }
  }
  const [message, setMessage] = useState<string>();

  const patients = ok(list)?.patients ?? [];

  async function ack(flagId: string) {
    setMessage(undefined);
    const res = await acknowledge.mutateAsync({ flagId }).catch(() => undefined);
    if (res?.status === 204) await queryClient.invalidateQueries({ queryKey: getListClinicPatientsQueryKey() });
    else setMessage("The flag wasn't cleared. Please try again.");
  }

  async function addPatient(e: FormEvent) {
    e.preventDefault();
    setMessage(undefined);
    const digits = mobile.replace(/\D/g, "");
    const national = digits.length === 12 && digits.startsWith("91") ? digits.slice(2) : digits;
    if (!/^[6-9][0-9]{9}$/.test(national)) return setMessage("Enter a 10-digit Indian mobile number.");
    const res = await add.mutateAsync({ data: { mobile: `+91${national}`, displayName: name.trim(), ...(dob ? { dateOfBirth: dob } : {}), ...(gender ? { gender } : {}) } }).catch(() => undefined);
    if (res?.status === 201) {
      setMobile("");
      setName("");
      setDob("");
      setGender(undefined);
      await queryClient.invalidateQueries({ queryKey: getListClinicPatientsQueryKey() });
      setMessage("Added. Send them the invite link: they sign in with this number and skip the questionnaire.");
    } else {
      setMessage(res && "error" in res.data ? res.data.error : "They weren't added. Please try again.");
    }
  }

  const field = "rounded-[18px] border-[1.5px] border-field bg-white px-4 py-3 text-base font-normal outline-none focus:border-accent-500";

  const toAct = patients.filter((p) => p.openFlags.length > 0 || p.stage === "ready").length;
  const firstName = me.displayName.split(/\s+/)[0] ?? me.displayName;
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  return (
    <Shell me={me} title={`${greeting}, ${firstName}`} subtitle="Needs attention" wide>
      <div className="flex flex-wrap gap-2">
        <Badge tone="good">
          <i className="inline-block size-[7px] rounded-full bg-good" /> On duty
        </Badge>
        <Badge tone="brand">{me.clinic.name}</Badge>
        {!list.isPending && !failed(list) && <Badge tone="warn">{toAct} to act on</Badge>}
      </div>
      {failed(list) && <p className="text-bad">{failed(list)}</p>}

      {message && (
        <p role="status" className="rounded-2xl bg-brand-100 px-4 py-3 text-sm font-medium text-brand-700">
          {message}
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr] lg:items-start">
        <section className="card px-4 py-1">
          {list.isPending && <p className="py-4 text-ink-soft">Loading…</p>}
          {!list.isPending && !patients.length && <p className="py-4 text-sm text-ink-soft">No patients yet.</p>}
          {patients.map((p) => {
            const flagged = p.openFlags.length > 0;
            return (
              <div key={p.id} className="flex flex-col gap-2 border-b border-[#EFEBE2] py-3.5 last:border-b-0">
                <div className="flex items-center gap-3.5">
                  <Avatar name={p.displayName} size={46} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15.5px] font-semibold">{p.displayName}</span>
                    <span className={`block text-sm ${flagged ? "font-semibold text-bad" : "text-ink-soft"}`}>
                      {flagged
                        ? `${FLAG[p.openFlags[0]!.kind] ?? "Safety flag"} · question ${p.openFlags[0]!.questionId}`
                        : `${STAGE[p.stage]} · ${p.origin === "centre" ? "Centre" : "Direct"} · ${p.mobile ?? "No mobile"}`}
                    </span>
                  </span>
                  <Badge tone={flagged ? "bad" : p.stage === "ready" ? "warn" : "brand"}>{flagged ? "Alert" : p.stage === "ready" ? "Review" : "Signing up"}</Badge>
                </div>
                {p.openFlags.map((f) => (
                  <div key={f.id} role="alert" className="ml-[60px] flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-bad-soft px-3.5 py-2.5 text-sm text-bad">
                    <span>
                      {FLAG[f.kind] ?? "Safety flag"} · question {f.questionId}
                      {f.stopped ? " · questionnaire stopped" : ""}
                    </span>
                    <button type="button" disabled={acknowledge.isPending} onClick={() => ack(f.id)} className="rounded-full bg-white px-3.5 py-1.5 font-semibold text-bad disabled:opacity-60">
                      I've spoken to them
                    </button>
                  </div>
                ))}
              </div>
            );
          })}
        </section>

        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="card p-4">
              <p className="text-[28px] font-bold">{patients.length}</p>
              <p className="text-xs text-ink-soft">patients</p>
            </div>
            <div className="card p-4">
              <p className="text-[28px] font-bold">{patients.filter((p) => p.openFlags.length > 0).length}</p>
              <p className="text-xs text-ink-soft">open safety flags</p>
            </div>
          </div>
          <Card title="Add a centre patient">
            <form onSubmit={addPatient} className="mt-2 flex flex-col gap-3">
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Full name" maxLength={80} required className={field} />
              <input value={mobile} onChange={(e) => setMobile(e.target.value)} placeholder="Mobile (+91)" inputMode="tel" required className={field} />
              <DateOfBirthField label="Date of birth (optional)" value={dob} onChange={setDob} />
              <div className="flex rounded-full bg-cream p-1">
                {(["male", "female"] as const).map((g) => (
                  <button
                    key={g}
                    type="button"
                    aria-pressed={gender === g}
                    onClick={() => setGender(gender === g ? undefined : g)}
                    className={`flex-1 rounded-full px-3 py-2.5 text-[15px] font-semibold ${gender === g ? "bg-white text-ink shadow-[0_1px_4px_rgba(0,0,0,.1)]" : "text-ink-soft"}`}
                  >
                    {g === "male" ? "Male" : "Female"}
                  </button>
                ))}
              </div>
              <button type="submit" disabled={add.isPending} className="btn-primary">
                Add patient
              </button>
            </form>
            <p className="mt-2 text-xs text-ink-faint">Centre patients skip the questionnaire, because the physio already has their details. What you fill in here arrives pre-filled for them to confirm.</p>
            <button type="button" onClick={copyInvite} className="btn-secondary mt-3 w-full gap-2">
              <Ico name={copied ? "check" : "send"} size={18} /> {copied ? "Invite message copied" : "Copy invite message"}
            </button>
          </Card>
        </div>
      </div>
    </Shell>
  );
}
