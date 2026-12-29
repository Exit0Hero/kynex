import { getListClinicPatientsQueryKey, useAcknowledgeSafetyFlag, useAddClinicPatient, useCreateClinicInvite, useListClinicPatients, type Me } from "@kynex/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Card, Shell } from "../../components/Shell.tsx";
import { Avatar, Ico } from "../../components/icons.tsx";
import { DateOfBirthField } from "../../components/DateWheel.tsx";
import { Badge } from "../../components/ui.tsx";
import { InviteSheet, type Invite } from "../../components/InviteSheet.tsx";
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
  const share = useCreateClinicInvite();
  const [mobile, setMobile] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [dob, setDob] = useState("");
  const [gender, setGender] = useState<"male" | "female">();
  const [message, setMessage] = useState<string>();
  /** The invite being shared: a new patient's first code, or a fresh one from Share. */
  const [invite, setInvite] = useState<Invite>();
  const [sharing, setSharing] = useState<string>();

  async function shareInvite(p: { id: string; displayName: string; mobile: string | null; email: string | null }) {
    setMessage(undefined);
    setSharing(p.id);
    const res = await share.mutateAsync({ patientId: p.id }).catch(() => undefined);
    setSharing(undefined);
    if (res?.status === 201) setInvite({ name: p.displayName, mobile: p.mobile, email: p.email, code: res.data.code, expiresAt: res.data.expiresAt });
    else setMessage("A code couldn't be made. Please try again.");
  }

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
    if (!/^[6-9][0-9]{9}$/.test(national)) return setMessage("Enter the patient's 10-digit WhatsApp number.");
    const mail = email.trim();
    if (mail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) return setMessage("Check the email address, or leave it empty.");
    const res = await add
      .mutateAsync({ data: { mobile: `+91${national}`, displayName: name.trim(), ...(mail ? { email: mail } : {}), ...(dob ? { dateOfBirth: dob } : {}), ...(gender ? { gender } : {}) } })
      .catch(() => undefined);
    if (res?.status === 201) {
      const { patient, invite: first } = res.data;
      setMobile("");
      setName("");
      setEmail("");
      setDob("");
      setGender(undefined);
      await queryClient.invalidateQueries({ queryKey: getListClinicPatientsQueryKey() });
      setInvite({ name: patient.displayName, mobile: patient.mobile, email: patient.email, code: first.code, expiresAt: first.expiresAt });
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
                    {p.safetyNotAsked && <span className="block text-sm text-ink-soft">Safety check: not asked</span>}
                    {p.signsMentioned && <span className="block text-sm font-medium text-ink">Mentioned while talking: “{p.signsMentioned}”</span>}
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1.5 sm:flex-row sm:items-center sm:gap-2">
                    <Badge tone={flagged ? "bad" : p.stage === "ready" ? "warn" : "brand"}>{flagged ? "Alert" : p.stage === "ready" ? "Review" : "Signing up"}</Badge>
                    <button
                      type="button"
                      disabled={sharing === p.id}
                      onClick={() => shareInvite(p)}
                      className="flex items-center gap-1.5 rounded-full border border-line bg-white px-3 py-1.5 text-[13px] font-semibold text-ink disabled:opacity-60"
                    >
                      <Ico name="send" size={15} /> {sharing === p.id ? "…" : "Share"}
                    </button>
                  </span>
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
              <input value={mobile} onChange={(e) => setMobile(e.target.value)} placeholder="WhatsApp number (+91)" inputMode="tel" autoComplete="off" required className={field} />
              <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email (optional)" type="email" inputMode="email" autoComplete="off" maxLength={120} className={field} />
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
              <button type="submit" disabled={add.isPending} className="btn-primary gap-2">
                <Ico name="send" size={18} /> {add.isPending ? "Adding…" : "Add and send invite"}
              </button>
            </form>
            <p className="mt-2 text-xs text-ink-faint">
              They get an 8-digit code on WhatsApp (and email, if given) that opens their account with your plan. They skip the questionnaire. To send a new code later, tap Share next to their name.
            </p>
          </Card>
        </div>
      </div>
      {invite && <InviteSheet invite={invite} from={me.role === "clinician" ? me.displayName : me.clinic.name} onClose={() => setInvite(undefined)} />}
    </Shell>
  );
}
