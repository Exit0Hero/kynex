/**
 * Movement Lab "Orchestration" tab (Movement Intelligence V1, day 3). Picks models for the chosen exercise with the
 * deterministic policy, runs them one at a time on a recorded video at its own pace, and shows the plan with reasons,
 * the execution order, latency, skipped requests and verification records. Experimental; nothing here reaches exercise
 * sessions, counting or saved results. The live camera is off while this tab is open.
 */
import { useEffect, useMemo, useState } from "react";
import { EXERCISES, orchestration } from "@kynex/motion-experimental";
import { runOrchestration, type RunResult } from "../../lib/models/orchestration-run.ts";
import { createAdapters } from "../../lib/models/adapters.ts";

const fmt = (v: number | undefined, d = 0) => (v === undefined || !Number.isFinite(v) ? "–" : v.toFixed(d));
const EX = (Array.isArray(EXERCISES) ? EXERCISES : Object.values(EXERCISES)) as { id: string }[];

export function OrchestrationPanel() {
  const [exerciseId, setExerciseId] = useState("squat");
  const [src, setSrc] = useState<{ url: string; name: string } | null>(null);
  const [frames, setFrames] = useState(30);
  const [seconds, setSeconds] = useState(6);
  const [budgetMs, setBudgetMs] = useState(150);
  const [tol, setTol] = useState(0.01);
  const [view, setView] = useState<"front" | "side" | "unknown">("unknown");
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<RunResult | null>(null);
  const [bio, setBio] = useState<ReturnType<typeof orchestration.summariseBiomechanics> | null>(null);
  const [temporal, setTemporal] = useState<ReturnType<typeof orchestration.summariseTemporalMovement> | null>(null);
  const [comp, setComp] = useState<ReturnType<typeof orchestration.summariseCompensation> | null>(null);
  const [limbs, setLimbs] = useState<ReturnType<typeof orchestration.summariseLimbReliability> | null>(null);
  const [continuity, setContinuity] = useState<ReturnType<typeof orchestration.summariseAnatomicalContinuity> | null>(null);
  const [exerciseEvidence, setExerciseEvidence] = useState<ReturnType<typeof orchestration.summariseExerciseIntelligence> | null>(null);
  const [viewEvidence, setViewEvidence] = useState<ReturnType<typeof orchestration.summariseViewpointEvidence> | null>(null);
  const [adaptive, setAdaptive] = useState<ReturnType<typeof orchestration.summariseAdaptiveAnatomy> | null>(null);
  const [confidence, setConfidence] = useState<ReturnType<typeof orchestration.summariseMeasurementConfidence> | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => () => { if (src) URL.revokeObjectURL(src.url); }, [src]);

  // Plan preview before running: no measured costs yet, all models as registered.
  const preview = useMemo(() => {
    try { return orchestration.planFor(exerciseId, { models: createAdapters().map((a) => a.descriptor), budgetMs, estimatesMs: new Map() }); } catch { return null; }
  }, [exerciseId, budgetMs]);
  const policy = orchestration.POLICY_BY_ID.get(exerciseId);

  async function run() {
    if (!src) return;
    setBusy(true); setError(null); setRes(null); setBio(null); setTemporal(null); setComp(null); setLimbs(null); setContinuity(null); setExerciseEvidence(null); setViewEvidence(null); setAdaptive(null); setConfidence(null);
    try {
      const r = await runOrchestration(exerciseId, src.url, { frames, seconds, budgetMs, ...(tol ? { toleranceDiag: tol } : {}), view });
      setRes(r);
      setBio(orchestration.summariseBiomechanics(r.frames, view));
      setTemporal(orchestration.summariseTemporalMovement(r.frames, view));
      setComp(orchestration.summariseCompensation(r.frames, view));
      setLimbs(orchestration.summariseLimbReliability(r.frames, view));
      setContinuity(orchestration.summariseAnatomicalContinuity(r.frames, view));
      setExerciseEvidence(orchestration.summariseExerciseIntelligence(r.frames, view));
      setViewEvidence(orchestration.summariseViewpointEvidence(r.frames, view));
      setAdaptive(orchestration.summariseAdaptiveAnatomy(r.frames, view));
      setConfidence(orchestration.summariseMeasurementConfidence(r.frames, view));
      (window as unknown as { __orchestration?: unknown }).__orchestration = r;
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    setBusy(false);
  }

  const last = res?.frames.at(-1);
  const order = last ? last.executions.map((e) => `${e.modelId}${e.target ? ` (${e.target})` : ""}: ${e.outcome}`).join(" → ") : "";
  const verif = res ? summariseVerification(res.frames) : [];
  const quality = res ? orchestration.summariseRegionalEvidence(res.frames) : null;

  return (
    <section className="card flex flex-col gap-3 p-4 text-sm" data-testid="orchestration">
      <p className="text-ink-soft">Exercise-aware model selection on a recorded video, one model at a time. Experimental: nothing here affects exercise sessions. Verification records what a second model saw; it never marks a measurement as verified.</p>
      <div className="flex flex-wrap items-center gap-2">
        <label>Exercise <select value={exerciseId} disabled={busy} onChange={(e) => setExerciseId(e.target.value)} data-testid="orch-exercise">{EX.map((x) => <option key={x.id} value={x.id}>{x.id}</option>)}</select></label>
        <input type="file" accept="video/*" disabled={busy} data-testid="orch-video" onChange={(e) => { const f = e.target.files?.[0]; if (f) { if (src) URL.revokeObjectURL(src.url); setSrc({ url: URL.createObjectURL(f), name: f.name }); } }} />
        <label>Frames <input type="number" min={2} max={120} value={frames} className="w-16 rounded border px-1" onChange={(e) => setFrames(Math.max(2, Math.min(120, Number(e.target.value) || 2)))} /></label>
        <label>Over seconds <input type="number" min={1} max={60} value={seconds} className="w-16 rounded border px-1" onChange={(e) => setSeconds(Math.max(1, Math.min(60, Number(e.target.value) || 1)))} /></label>
        <label>Budget ms <input type="number" min={20} max={2000} value={budgetMs} className="w-20 rounded border px-1" onChange={(e) => setBudgetMs(Math.max(20, Math.min(2000, Number(e.target.value) || 20)))} /></label>
        <label title="Known camera viewpoint (used to suppress verification on a mismatch and to choose comparable measurements)">Viewpoint <select value={view} disabled={busy} onChange={(e) => setView(e.target.value as typeof view)} data-testid="orch-view">{["unknown", "front", "side"].map((v) => <option key={v} value={v}>{v}</option>)}</select></label>
        <label title="Experimental sensitivity values; none is an accuracy threshold">Arbitration tolerance <select value={tol} disabled={busy} onChange={(e) => setTol(Number(e.target.value))} data-testid="orch-tolerance">{[0, 0.005, 0.01, 0.02].map((v) => <option key={v} value={v}>{v ? `${v * 100}% of diagonal` : "off"}</option>)}</select></label>
        <button className="btn-primary btn-compact" disabled={!src || busy} onClick={() => void run()} data-testid="orch-run">{busy ? "Preparing models / analysing…" : "Run orchestration"}</button>
      </div>
      {policy && <p><b>Policy:</b> {policy.rationale} Required: {orchestration.requiredIds(exerciseId).join(", ")}.</p>}
      {error && <p className="text-red-600">{error}</p>}
      <PlanTable title={res ? "Plan (with measured costs)" : "Plan preview (costs not measured yet)"} plan={res?.plan ?? preview ?? []} />
      {res && (
        <>
          <p data-testid="orch-stats">Frames offered {res.stats.submitted}, delivered {res.stats.delivered}, superseded {res.stats.superseded}, stale {res.stats.stale}, errors {res.stats.errors}, most models running at once {res.stats.maxConcurrent}. Model start-up {fmt(res.setupMs)} ms; preflight {fmt(res.readinessMs)} ms. Warmed on preflight: {res.preflightModels.join(", ") || "none"}.</p>
          <p><b>Execution order (last frame):</b> {order}</p>
          {last?.regionalQuality && <div data-testid="orch-regional-quality">
            <b>Day 6B regional diagnostics (geometric candidates only; no regional fusion votes)</b>
            {last.regionalQuality.candidates.map((c, i) => <p key={i}>{c.target}: {c.decision.eligible ? "geometric candidate" : "withheld"} — {c.decision.reason}</p>)}
            {last.regionalQuality.feet.map(f => <p key={f.side}>{f.side} foot pitch: {f.value === null ? "unavailable" : fmt(f.value, 1) + "°"} — {f.reason}</p>)}
            <p>Head inclination relative to shoulders: {last.regionalQuality.head.value === null ? "unavailable" : fmt(last.regionalQuality.head.value, 1) + "°"} — {last.regionalQuality.head.reason}</p>
          </div>}
          <table className="w-full text-left text-xs" data-testid="orch-latency"><thead><tr><th>Model</th><th>Calls</th><th>Latency p50 (ms)</th><th>Skipped calls</th></tr></thead>
            <tbody>{Object.entries(perModel(res.frames)).map(([id, m]) => <tr key={id}><td>{id}</td><td>{m.ok}</td><td>{fmt(res.latencyP50[id], 1)}</td><td>{m.skipped}{m.reasons.size ? ` (${[...m.reasons].join("; ")})` : ""}</td></tr>)}</tbody></table>
          {quality && <div data-testid="orch-regional-summary">
            <p><b>Regional evidence across delivered frames:</b> {quality.delivered} frames; foot proxy available left {quality.feet.left}, right {quality.feet.right}; relative head tilt {quality.head}.</p>
            {quality.targets.map(x => <p key={x.target}>{x.target}: {x.candidates}/{x.calls} successful calls geometric candidates; {x.withheld} withheld, {x.noDiagnostic} missing diagnostic, {x.skipped} skipped/cancelled, {x.errors} errors.</p>)}
          </div>}
          {bio && <div data-testid="orch-biomechanics"><b>Day 7A — image-plane biomechanics (research only; no clinical ROM)</b>
            <p>Delivered frames: {bio.delivered}; angle ranges include only observed samples. Velocity excludes missing frames and gaps over 250 ms. Segment ratios reflect projection, not bone length.</p>
            <table className="w-full text-left text-xs"><thead><tr><th>Measurement</th><th>Observed</th><th>Min–max (°)</th><th>Peak sampled speed (°/s)</th><th>Intervals</th><th>Projected segment ratio</th></tr></thead><tbody>{bio.rows.map(x => <tr key={x.id}><td>{x.id}</td><td>{x.observed}/{bio.delivered}</td><td>{fmt(x.min ?? undefined,1)} – {fmt(x.max ?? undefined,1)}</td><td>{fmt(x.peakSpeed ?? undefined,1)}</td><td>{x.intervals}</td><td>{fmt(x.segmentRatioMin ?? undefined,2)} – {fmt(x.segmentRatioMax ?? undefined,2)}</td></tr>)}</tbody></table>
            <p>Front-view shoulder difference: {fmt(bio.bilateralMax ?? undefined,1)}° maximum across {bio.bilateralCount} paired frames; not a compensation diagnosis.</p>
          </div>}
          {temporal && <div data-testid="orch-temporal" className="overflow-x-auto">
            <b>Day 7B — temporal movement evidence (research only)</b>
            <p>Delivered frames: {temporal.delivered}; operator-supplied view: {temporal.view}. Dynamics use consecutive observed samples, 10–250 ms apart, with unchanged image dimensions, exercise and generation. Peak sampled acceleration is noise-sensitive. A 5°/s deadband is not proof of a pause.</p>
            <p>Excursion gates are exploratory, not prescribed repetitions: start at or below 20°, reach at least 60°, return at or below 20°, at least 300 ms and four intervals. Enabled only for squat knee flexion, elbow flexion and shoulder abduction channels. No counting across missing frames. Partial means a returned excursion reaching 30–&lt;60°, not an incomplete clinical repetition.</p>
            <table className="w-full text-left text-xs"><thead><tr><th>Channel</th><th>Observed / delivered</th><th>Segments / intervals</th><th>Increasing / decreasing / deadband (s)</th><th>Peak speed (°/s)</th><th>Peak sampled acceleration (°/s²)</th><th>Full / partial</th><th>Interrupted / unfinished / undersampled</th><th>Amplitude / duration spread (° / s)</th></tr></thead>
              <tbody>{temporal.rows.map(x => <tr key={x.id}><td>{x.id}</td><td>{x.observed}/{temporal.delivered}</td><td>{x.segments} / {x.intervals}</td><td>{fmt(x.increasingMs/1000,2)} / {fmt(x.decreasingMs/1000,2)} / {fmt(x.deadbandMs/1000,2)}</td><td>{fmt(x.peakSpeed ?? undefined,1)}</td><td>{fmt(x.peakSampledAcceleration ?? undefined,1)} ({x.accelerationIntervals} intervals)</td><td>{x.cycleEnabled ? `${x.cycles.length} / ${x.partial}` : "not enabled"}</td><td>{x.cycleEnabled ? `${x.interrupted} / ${x.unfinished} / ${x.undersampled}` : "–"}</td><td>{x.cycleEnabled ? `${fmt(x.cycleAmplitudeSpread?.spread,1)} / ${fmt(x.cycleDurationSpread === null ? undefined : x.cycleDurationSpread.spread/1000,2)}` : "–"}</td></tr>)}</tbody>
            </table>
            {temporal.rows.filter(x => x.cycles.length > 0).map(x => <p key={x.id}>{x.id}: last full candidate to peak / from peak {fmt(x.cycles.at(-1)!.timeToPeakMs/1000,2)} / {fmt(x.cycles.at(-1)!.timeFromPeakMs/1000,2)} s; amplitude {fmt(x.cycles.at(-1)!.amplitudeDeg,1)}°. Not a patient repetition or muscle contraction phase.</p>)}
          </div>}
          {comp && <div data-testid="orch-compensation" className="overflow-x-auto">
            <b>Day 7C — projected movement indicators (research only)</b>
            <p>Exercise: {comp.exercise ?? "unsupported or mixed"}; view: {comp.view}. These are descriptive image-plane angles, not incorrect-form decisions. Normal movement may exceed the exploratory thresholds. Camera roll and out-of-plane motion can distort them. Sustained intervals require at least 400 ms and three observed samples, with consecutive frame IDs and 10–250 ms capture gaps. No patient feedback.</p>
            <table className="w-full text-left text-xs"><thead><tr><th>Indicator</th><th>Observed / delivered</th><th>Peak (°)</th><th>Research threshold (°)</th><th>Samples at or above</th><th>Sustained runs</th><th>Longest (ms)</th></tr></thead><tbody>{comp.rows.map(x => <tr key={x.id}><td>{x.id}</td><td>{x.observed}/{comp.delivered}</td><td>{fmt(x.peak ?? undefined,1)}</td><td>{x.threshold}</td><td>{x.above}</td><td>{x.events}</td><td>{x.events ? x.longestMs : "–"}</td></tr>)}</tbody></table>
          </div>}
          {limbs && <div data-testid="orch-limb-reliability" className="overflow-x-auto">
            <b>Day 8A — stable observed limb selection (research only)</b>
            <p>View: {limbs.view}; {limbs.delivered} delivered frames, {limbs.invalidPrimary} invalid primary frames, {limbs.invalidOrder} out-of-order frames. A channel locks after three consecutive preferences: only one observed side, or at least 25% greater shortest projected segment. This is not physical near/far identification. No fallback, backfill or patient feedback. Context changes start independent runs.</p>
            {limbs.rows.length === 0 ? <p>Unsupported viewpoint; no limb selected.</p> :
              <table className="w-full text-left text-xs"><thead><tr><th>Channel / context run</th><th>Left / right / both observed</th><th>Locked side / frame</th><th>Selected / missing / unlocked</th><th>Alternate only (withheld)</th><th>Selected consecutive intervals</th><th>Selected range (°)</th></tr></thead><tbody>
                {limbs.rows.flatMap(row => row.runs.map((x,i) => <tr key={row.id + i}><td>{row.id} / {i+1} ({x.context.exerciseId}, generation {x.context.generation})</td><td>{x.leftObserved} / {x.rightObserved} / {x.bothObserved} of {x.frames}</td><td>{x.side ?? "unlocked"} / {x.lockFrame ?? "–"}</td><td>{x.selectedObserved} / {x.selectedMissing} / {x.unlocked}</td><td>{x.alternateOnly}</td><td>{x.selectedIntervals}</td><td>{fmt(x.selectedMin ?? undefined,1)} – {fmt(x.selectedMax ?? undefined,1)}</td></tr>))}
              </tbody></table>}
          </div>}
          {continuity && <div data-testid="orch-anatomical-continuity" className="overflow-x-auto">
            <b>Day 8B — selected-limb temporal continuity (research only)</b>
            <p>Uses only the Day 8A locked side. No interpolation or backfill. Adjacent samples with both a change of at least 35° and speed above 600°/s are withheld as possible jumps, not proven tracking errors. A plausible subsequent observation can start a fresh segment. Missing frames, gaps and context changes never share dynamics.</p>
            {continuity.rows.length === 0 ? <p>Unsupported viewpoint; no trajectory.</p> :
              <table className="w-full text-left text-xs"><thead><tr><th>Channel / run / side</th><th>Accepted / selected</th><th>Jump / recovery starts</th><th>Segments / intervals</th><th>Longest segment (samples)</th><th>Peak sampled speed (°/s)</th><th>Peak sampled acceleration (°/s²)</th><th>Full / partial / interrupted excursions</th></tr></thead><tbody>
                {continuity.rows.flatMap(row => row.runs.map((x,i) => <tr key={row.id+i}><td>{row.id} / {i+1} / {x.side ?? "unlocked"}</td><td>{x.accepted} / {x.selectedObserved}</td><td>{x.jumpWithheld} / {x.recoveryStarts}</td><td>{x.segments} / {x.intervals}</td><td>{x.longestSegment}</td><td>{fmt(x.peakSpeed ?? undefined,1)}</td><td>{fmt(x.peakSampledAcceleration ?? undefined,1)}</td><td>{x.cycleEnabled ? [x.cycles.length,x.partial,x.interrupted].join(" / ") : "not enabled"}</td></tr>))}
              </tbody></table>}
          </div>}
          {exerciseEvidence && <div data-testid="orch-exercise-evidence" className="overflow-x-auto">
            <b>Day 8C — exercise-specific measurement evidence (research only)</b>
            <p>{exerciseEvidence.exerciseId ?? "No single exercise"}: {exerciseEvidence.status}. {exerciseEvidence.limitation}</p>
            <p>Each independent context needs at least 50% accepted observations and a consecutive segment of three or more samples. These are research coverage thresholds, not clinical accuracy or form criteria.</p>
            {exerciseEvidence.targets.map(t => <div key={t.channel}>
              <p><b>{t.channel}</b> — {t.purpose}, required research view {t.view}, {t.status}. Unassigned delivered frames: {t.unassignedFrames}.</p>
              <p>Required observed landmarks on locked side: {t.requiredLandmarks.left.map(s=>s.replace("body.left_","")).join(", ")} (same triplet on right).</p>
              {t.runs.map((r,i) => <p key={i}>Run {i+1}, {r.side ?? "unlocked"}: {r.status}; accepted {r.accepted}/{r.offered} ({fmt(100*r.coverage,1)}%); longest segment {r.longestSegment}; excursion candidates {r.excursionCandidates ?? "withheld or disabled"}.</p>)}
            </div>)}
          </div>}
          {viewEvidence && <div data-testid="orch-viewpoint-evidence">
            <b>Day 8D — estimated torso viewpoint (research only)</b>
            <p>Model-estimated hip and shoulder turns must agree, with observed image landmarks and three consecutive frames. Frontal orientation cannot distinguish front from back. This is not calibrated camera yaw, pitch or roll. It does not change the operator-supplied view or enable measurements.</p>
            <table className="w-full text-left text-xs"><thead><tr><th>Estimated orientation</th><th>Raw frames</th><th>Stable frames</th></tr></thead><tbody>
              {(["front-or-back","diagonal","side","unknown"] as const).map(v=><tr key={v}><td>{v}</td><td>{viewEvidence.raw[v]}</td><td>{viewEvidence.stable[v]}</td></tr>)}
            </tbody></table>
            <p>Operator view: {viewEvidence.operatorView}; compatible stable orientation {viewEvidence.matchedOperator}, conflicting {viewEvidence.conflictedOperator}, uncompared {viewEvidence.uncompared}. Reacquisitions (including initial) {viewEvidence.acquisitions}; consecutive stable intervals {viewEvidence.stableIntervals}.</p>
            <p>Frame evidence: {Object.entries(viewEvidence.reasons).map(([reason,count])=>reason+" "+count).join("; ")}.</p>
            <div data-testid="orch-viewpoint-geometry">
              <b>Day 8E — orientation evidence gaps</b>
              <p>Valid ordered torso pairs {viewEvidence.geometry.paired}/{viewEvidence.delivered}; unavailable {viewEvidence.geometry.unavailable}. Boundary abstentions: one pair {viewEvidence.geometry.boundaryOne}, both pairs {viewEvidence.geometry.boundaryBoth}. Known raw orientation awaiting stability {viewEvidence.geometry.stablePending}.</p>
              <p>Hip/shoulder turn difference: mean {fmt(viewEvidence.geometry.meanPairDifference ?? undefined,1)}°, maximum {fmt(viewEvidence.geometry.maxPairDifference ?? undefined,1)}°. Model geometry only, not calibrated angle accuracy.</p>
              <table className="w-full text-left text-xs"><thead><tr><th>Hip / shoulder turn bands</th>{Object.keys(viewEvidence.geometry.pairBands).map(b=><th key={b}>{b}</th>)}</tr></thead><tbody>
                {Object.entries(viewEvidence.geometry.pairBands).map(([band,counts])=><tr key={band}><td>{band}</td>{Object.entries(counts).map(([b,n])=><td key={b}>{n}</td>)}</tr>)}
              </tbody></table>
            </div>
          </div>}
          {adaptive && <div className="overflow-x-auto" data-testid="orch-adaptive-anatomy">
            <b>Day 9B — visibility-aware anatomical epochs (research only)</b>
            <p>{adaptive.status}. A locked side is released only after three consecutive alternate-only observations; a new epoch needs three fresh observations. No trajectories or repetitions are joined across epochs. Conflicting raw orientation is withheld; unknown orientation is not confirmation. Operator viewpoint still required.</p>
            {adaptive.rows.map(r=><div key={r.channel}>
              <b>{r.channel}</b>
              <p>Selected {r.selected}/{r.delivered}; accepted {r.accepted}; unassigned {r.unassigned}; missing {r.missing}; invalid {r.invalid}; orientation conflicts {r.conflict}; unknown estimates {r.unknownOrientation}. Occlusion releases {r.releases}; new opposite-side epochs {r.handoffs}.</p>
              <table className="w-full text-left text-xs"><thead><tr><th>Side</th><th>Frames</th><th>Accepted / offered</th><th>Intervals</th><th>End reason</th></tr></thead><tbody>
                {r.epochs.map((e,i)=><tr key={i}><td>{e.side}</td><td>{e.startFrame}–{e.endFrame}</td><td>{e.accepted}/{e.offered}</td><td>{e.intervals}</td><td>{e.endReason}</td></tr>)}
              </tbody></table>
            </div>)}
          </div>}
          {confidence && <div className="overflow-x-auto" data-testid="orch-measurement-confidence">
            <b>Day 9C — joint measurement evidence (research only)</b>
            <p>{confidence.status}. Grades describe evidence, not a probability of accuracy. Each side and epoch is independent; no clinical ROM or repetition claim.</p>
            {confidence.rows.map(r=><div key={r.channel}>
              <b>{r.channel}: {r.grade} ({r.purpose})</b>
              <p>Accepted {r.accepted}/{r.delivered}; unassigned {r.unassigned}; missing {r.missing}; invalid {r.invalid}; orientation conflicts {r.conflict}. {r.reason ?? ""}</p>
              <p>Left geometry: {Object.entries(r.availability.left).filter(([,n])=>n>0).map(([k,n])=>k+" "+n).join("; ") || "none"}. Right geometry: {Object.entries(r.availability.right).filter(([,n])=>n>0).map(([k,n])=>k+" "+n).join("; ") || "none"}.</p>
              <table className="w-full text-left text-xs"><thead><tr><th>Side / frames</th><th>Grade</th><th>Accepted</th><th>Orientation compatible / unknown (selected)</th><th>Reasons</th></tr></thead><tbody>
                {r.epochs.map((e,i)=><tr key={i}><td>{e.side} {e.startFrame}–{e.endFrame}</td><td>{e.grade}</td><td>{e.accepted}/{e.offered}</td><td>{e.orientationCompatible}/{e.orientationUnknown}</td><td>{e.reasons.join("; ") || "none"}</td></tr>)}
              </tbody></table>
            </div>)}
          </div>}
          <p><b>Skipped frames:</b> {res.skips.length ? res.skips.map((s) => `#${s.frameId} ${s.reason}`).join(", ") : "none"}</p>
          {(() => { const a = summariseArbitration(res.frames); return a && <p data-testid="orch-arbitration"><b>Arbitration</b> (primary kept; others only support or flag it; unknown-subject observations never confirm): {Object.entries(a.outcomes).map(([k, v]) => `${k} ${v}`).join(", ")}. Rejected: {Object.entries(a.rejected).map(([k, v]) => `${k} ${v}`).join(", ") || "none"}.</p>; })()}
          <table className="w-full text-left text-xs" data-testid="orch-verification"><thead><tr><th>Required point</th><th>Primary uncertain/missing</th><th>Secondary observed</th><th>Secondary missing</th><th>Not run</th><th>Median distance (px)</th></tr></thead>
            <tbody>{verif.map((v) => <tr key={v.id}><td>{v.id}</td><td>{v.doubt}</td><td>{v.observed}</td><td>{v.missing}</td><td>{v.notRun}</td><td>{fmt(v.medianPx, 1)}</td></tr>)}</tbody></table>
        </>
      )}
    </section>
  );
}

function PlanTable({ title, plan }: { title: string; plan: orchestration.PlanEntry[] }) {
  return (
    <div className="overflow-x-auto"><p className="font-semibold">{title}</p>
      <table className="w-full text-left text-xs" data-testid="orch-plan"><thead><tr><th>Model</th><th>Role</th><th>Runs</th><th>Reason</th></tr></thead>
        <tbody>{plan.map((e) => <tr key={`${e.modelId}-${e.role}`}><td>{e.modelId}</td><td>{e.role}</td><td>{e.run ? (e.role === "verification" ? "when triggered" : "yes") : "no"}</td><td>{e.reason}</td></tr>)}</tbody></table>
    </div>
  );
}

function perModel(frames: orchestration.OrchestratedFrame[]) {
  const out: Record<string, { ok: number; skipped: number; reasons: Set<string> }> = {};
  for (const f of frames) for (const e of f.executions) {
    const m = out[e.modelId] ??= { ok: 0, skipped: 0, reasons: new Set() };
    if (e.outcome === "ok") m.ok++; else { m.skipped++; if (e.detail) m.reasons.add(e.detail.slice(0, 90)); }
  }
  return out;
}

function summariseVerification(frames: orchestration.OrchestratedFrame[]) {
  const m = new Map<string, { id: string; doubt: number; observed: number; missing: number; notRun: number; d: number[] }>();
  for (const f of frames) for (const v of f.verification) {
    const s = m.get(v.id) ?? { id: v.id, doubt: 0, observed: 0, missing: 0, notRun: 0, d: [] };
    if (v.primary !== "observed") s.doubt++;
    if (v.secondary === "observed") { s.observed++; if (v.distancePx !== undefined) s.d.push(v.distancePx); } else if (v.secondary === "missing") s.missing++; else s.notRun++;
    m.set(v.id, s);
  }
  return [...m.values()].map((s) => ({ ...s, medianPx: s.d.length ? [...s.d].sort((a, b) => a - b)[Math.floor(s.d.length / 2)]! : undefined }));
}

function summariseArbitration(frames: orchestration.OrchestratedFrame[]) {
  if (!frames.some((f) => f.arbitration)) return null;
  const outcomes: Record<string, number> = {}, rejected: Record<string, number> = {};
  for (const f of frames) {
    for (const p of f.arbitration?.points ?? []) if (p.space === "image-normalized") outcomes[p.agreement] = (outcomes[p.agreement] ?? 0) + 1;
    for (const r of f.arbitration?.rejected ?? []) { const k = `${r.modelId} ${r.reason}`; rejected[k] = (rejected[k] ?? 0) + 1; }
  }
  for (const f of frames) if (f.association) { const k = `association ${f.association.decision}`; rejected[k] = (rejected[k] ?? 0) + 1; }
  return { outcomes, rejected };
}
