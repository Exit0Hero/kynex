import { getListClinicPatientsQueryKey, useAcknowledgeSafetyFlag, useAddClinicPatient, useListClinicPatients, type Me } from "@kynex/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Card, Shell } from "../../components/Shell.tsx";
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
    const res = await add.mutateAsync({ data: { mobile: `+91${national}`, displayName: name.trim() } }).catch(() => undefined);
    if (res?.status === 201) {
      setMobile("");
      setName("");
      await queryClient.invalidateQueries({ queryKey: getListClinicPatientsQueryKey() });
      setMessage("Added. They can sign in with this number and skip the questionnaire.");
    } else {
      setMessage(res && "error" in res.data ? res.data.error : "They weren't added. Please try again.");
    }
  }

  const field = "rounded-xl border border-line px-3 py-2.5 text-base font-normal outline-none focus:border-brand-500";

  return (
    <Shell me={me} title="Clinic patients">
      <p className="-mt-2 text-sm text-ink-soft">
        {list.isPending ? "Loading…" : failed(list) ? failed(list) : `${patients.length} patient${patients.length === 1 ? "" : "s"} at ${me.clinic.name}.`}
      </p>

      {message && (
        <p role="status" className="rounded-xl bg-brand-50 px-4 py-2 text-sm text-brand-800">
          {message}
        </p>
      )}

      <Card title="Add a centre patient">
        <form onSubmit={addPatient} className="mt-2 grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Full name" maxLength={80} required className={field} />
          <input value={mobile} onChange={(e) => setMobile(e.target.value)} placeholder="Mobile (+91)" inputMode="tel" required className={field} />
          <button type="submit" disabled={add.isPending} className="rounded-xl bg-brand-700 px-4 py-2.5 font-medium text-white disabled:opacity-60">
            Add patient
          </button>
        </form>
        <p className="mt-2 text-xs text-ink-faint">Centre patients skip the questionnaire, because the physio already has their details.</p>
      </Card>

      <Card title="Patients">
        <ul className="divide-y divide-line">
          {patients.map((p) => (
            <li key={p.id} className="flex flex-col gap-2 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium">{p.displayName}</span>
                <span className="text-xs text-ink-soft">
                  {p.mobile ?? "No mobile"} · {p.origin === "centre" ? "Centre" : "Direct"} · {STAGE[p.stage]}
                </span>
              </div>
              {p.openFlags.map((f) => (
                <div key={f.id} role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-bad-soft px-3 py-2 text-sm text-bad">
                  <span>
                    {FLAG[f.kind] ?? "Safety flag"} · question {f.questionId}
                    {f.stopped ? " · questionnaire stopped" : ""}
                  </span>
                  <button type="button" disabled={acknowledge.isPending} onClick={() => ack(f.id)} className="rounded-lg bg-white px-3 py-1.5 font-medium text-bad disabled:opacity-60">
                    I've spoken to them
                  </button>
                </div>
              ))}
            </li>
          ))}
        </ul>
      </Card>
    </Shell>
  );
}
