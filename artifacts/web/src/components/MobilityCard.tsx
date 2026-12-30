import { getGetPatientMobilityQueryKey, setMobilityPermission, useGetPatientMobility } from "@kynex/api-client-react";
import { must, ok, useAction } from "../lib/api.ts";
import { dateText, dayOf } from "../lib/format.ts";
import { changeText, JOINT_NAME, mobilityReport, sideText } from "../lib/mobility-report.ts";
import { Card } from "./Shell.tsx";
import { Button, ErrorText } from "./ui.tsx";

/** The physio's view of a patient's mobility test, and the forward bend permission. Shown for trial accounts only. */
export function MobilityCard({ patientId, name }: { patientId: string; name: string }) {
  const q = useGetPatientMobility(patientId, { query: { queryKey: getGetPatientMobilityQueryKey(patientId) } });
  const m = ok(q);
  const { run, busy, error } = useAction();
  if (!m?.available) return null;
  const report = mobilityReport(m.tests, dayOf);
  const last = m.tests[0];
  return (
    <Card title="Mobility test">
      {report ? (
        <>
          <p className="text-sm text-ink-soft">
            {dateText(report.day)}
            {report.baselineDay ? `, compared with ${dateText(report.baselineDay)}` : ", baseline"}
          </p>
          <ul className="mt-2 grid gap-x-6 sm:grid-cols-2">
            {report.rows.map((r) => (
              <li key={`${r.joint}${r.side}`} className="flex items-baseline gap-2 border-t border-line py-1.5 text-sm">
                <span className="flex-1">
                  {JOINT_NAME[r.joint].en} {sideText(r.side, true).toLowerCase()}
                </span>
                <b>{r.value === null ? "Not clearly seen" : `${r.value}°`}</b>
                <span className="text-ink-soft">{changeText(r.change, true)}</span>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="text-sm text-ink-soft">No finished mobility test yet.</p>
      )}
      {last?.status === "stopped" && <p className="mt-2 text-sm text-bad">The last test ({dateText(dayOf(new Date(last.createdAt)))}) was stopped because of pain.</p>}
      <p className="mt-2 text-xs text-ink-soft">Camera estimate, not a clinical measurement.</p>
      <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-line pt-3">
        <p className="min-w-0 flex-1 text-sm">
          <b>Forward bend: {m.forwardBend ? "allowed" : "off"}</b>
          <br />
          <span className="text-ink-soft">{m.forwardBend ? `${name} is asked to bend forward from standing.` : `${name} is not asked to bend forward, and hips are not measured.`}</span>
        </p>
        <Button tone="plain" disabled={busy} onClick={() => void run(() => must(setMobilityPermission(patientId, { forwardBend: !m.forwardBend })))}>
          {m.forwardBend ? "Turn off" : "Allow forward bend"}
        </Button>
      </div>
      {error && <ErrorText>{error}</ErrorText>}
    </Card>
  );
}
