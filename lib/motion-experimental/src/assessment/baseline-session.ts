/**
 * Sprint 3 Day 6 (criteria bench/results/2026-12-31-sprint3-day6/CRITERIA.md, row S3-9): the personal baseline session.
 * Steps, in this order: camera quality -> neutral capture (calibration) -> pain before -> comfortable movements ->
 * measurement -> record. Engine side only: not wired into the app, nothing on for patients.
 *
 * Rules built in:
 * - The person is never asked to go further: prompts come from one fixed list (BASELINE_PROMPTS) and the tracker's own
 *   coaching cues are never passed on. There is no repetition target: the movement step ends when the caller says the
 *   person has finished, or at a time cap.
 * - Prescribed limits are the physiotherapist's input. The engine copies and freezes them on entry, reads them, and never
 *   returns, proposes, raises or writes a limit. `null` means "no limit set": no limit event is ever raised then.
 * - A value past a set safety limit (in the exercise's movement direction) gives one safety event per movement, with
 *   `shownLive: false`: the engine shows nothing live.
 * - Pain before must be answered (a number 0-10, or null if the person does not answer) before the movement step.
 * - Stopping at any step makes no record and logs a "stopped-by-patient" safety event.
 * Nothing here is a clinical threshold, a clinical measurement or a judgement of the movement.
 */
import { ExerciseTracker } from "../tracker.ts";
import type { ExerciseDefinition, PoseFrame } from "../types.ts";
import type { Side } from "../landmarks.ts";
import { TimelineRecorder, type TimelineEvent } from "../measurement/timeline.ts";
import { deepFreeze } from "./hash.ts";
import { calibrate, CALIBRATION_MIN_MS, type Calibration } from "./calibration.ts";
import { summarise, trialsFromEpisodes, SIMULATED_ENVELOPE, type SideSummary } from "./measure.ts";
import { protocolFor, protocolHash, type AssessmentProtocol } from "./protocol.ts";
import { makeRecord, type AssessmentRecord } from "./record.ts";

export type BaselineStep = "camera-quality" | "neutral" | "pain-before" | "movements" | "measurement" | "record" | "done" | "stopped";

/** Every sentence the controller can show or say. Plain, neutral, no count, no "further". */
export const BASELINE_PROMPTS = {
  cameraQuality: "Place the phone so your whole body is in the picture, in good light.",
  neutral: "Stand still in the start position.",
  neutralAgain: "Please stand still for a moment.",
  painBefore: "Before you start: how much pain do you have right now, from 0 to 10?",
  movements: "Move only as far as is comfortable for you. You can stop at any time.",
  measurement: "Thank you. You can rest now.",
  painAfter: "How much pain do you have now, from 0 to 10?",
  done: "Your starting measurement is saved.",
  stopped: "Stopped. Nothing was saved.",
} as const;
export type BaselinePrompt = (typeof BASELINE_PROMPTS)[keyof typeof BASELINE_PROMPTS];

/** The physiotherapist's movement limits for one prescribed exercise (data document section 6). Read only to the engine. */
export interface PrescribedLimits {
  versionId: string;
  metric: string;
  unit: string;
  side: "both" | "left" | "right";
  workingMin: number | null;
  workingMax: number | null;
  /** Do-not-pass limit, metric units; "past" means further in the exercise's movement direction. null = none. */
  safetyMax: number | null;
}

export interface MeasuredValue {
  value: number | null;
  unit: string;
  status: "measured" | "low-confidence" | "not-measured" | "not-applicable";
  uncertainty?: number | null;
  uncertaintySource?: "simulated";
}

export interface SafetyEvent {
  t: number;
  kind: "beyond-prescribed-limit" | "pain-increase" | "red-flag" | "stopped-by-patient" | "camera-lost-during-movement";
  side: Side | null;
  value: MeasuredValue | null;
  limitVersionId: string | null;
  limit: number | null;
  beyondWithUncertainty: boolean | null;
  shownLive: false;
}

export interface BaselineConfig {
  /** Limits in force, or null for "no limit set" (must be given explicitly). */
  limits: PrescribedLimits | null;
  engineVersion: string;
  view?: "front" | "side";
  /** Longest movement step, ms (default 120 000); the step ends there even if the caller has not finished it. */
  maxMovementMs?: number;
}

/** Engineering hysteresis for the limit event (metric units): the value must come back this far before a new event. */
export const LIMIT_REARM = 5;

const isPain = (p: number | null) => p === null || (Number.isInteger(p) && p >= 0 && p <= 10);

export class BaselineSession {
  readonly #def: ExerciseDefinition;
  readonly #limits: Readonly<PrescribedLimits> | null;
  readonly #engineVersion: string;
  readonly #protocol: AssessmentProtocol;
  readonly #maxMovementMs: number;
  #step: BaselineStep = "camera-quality";
  #prompt: BaselinePrompt = BASELINE_PROMPTS.cameraQuality;
  #timeline: TimelineRecorder | null = null;
  #tracker: ExerciseTracker | null = null;
  #window: PoseFrame[] = [];
  #calibration: Calibration | null = null;
  #painBefore: number | null | undefined = undefined;
  #painAfter: number | null = null;
  #movementsFrom = 0;
  #lastT = 0;
  #summaries: SideSummary[] | null = null;
  #counts: { trials: number; notMeasurable: number; excluded: number } | null = null;
  #safety: SafetyEvent[] = [];
  #past = new Map<Side, boolean>();
  #direction: 1 | -1;

  constructor(def: ExerciseDefinition, cfg: BaselineConfig) {
    if (cfg.limits === undefined) throw new Error('limits must be given: a PrescribedLimits value, or null for "no limit set"');
    this.#def = def;
    this.#limits = cfg.limits === null ? null : deepFreeze(structuredClone(cfg.limits));
    this.#engineVersion = cfg.engineVersion;
    this.#maxMovementMs = cfg.maxMovementMs ?? 120_000;
    this.#protocol = protocolFor(def.id, { view: cfg.view ?? def.view, laterality: def.laterality });
    this.#direction = def.reps && def.reps.target < def.reps.rest ? -1 : 1;
  }

  get step(): BaselineStep { return this.#step; }
  get prompt(): BaselinePrompt { return this.#prompt; }
  /** The version id of the limits in force, or null for "no limit set". The limits themselves are never returned. */
  get limitVersionId(): string | null { return this.#limits?.versionId ?? null; }

  /** Plain state for display or logging. No repetition count target, no limit values. */
  state() {
    return {
      step: this.#step, prompt: this.#prompt, limitVersionId: this.limitVersionId,
      painBefore: this.#painBefore ?? null, painAfter: this.#painAfter,
      calibrationAccepted: this.#calibration?.accepted ?? null,
      summaries: this.#summaries, counts: this.#counts, safetyEvents: this.#safety.length,
    };
  }

  /** The caller's camera check (framing, light) at frame-clock time t. Moves on only when it is ok. */
  cameraQuality(t: number, check: { ok: boolean; reasons?: string[] }): void {
    this.#expect("camera-quality");
    this.#ensureTimeline(t);
    this.#seen(t);
    this.#timeline!.mark(t, "setup", undefined, check.ok ? "camera ok" : `camera: ${(check.reasons ?? []).join("; ") || "not ok"}`);
    if (!check.ok) return;
    this.#tracker = new ExerciseTracker(this.#def, { measurementEpisodes: true, peakRefinement: true });
    this.#timeline!.mark(t, "calibration", undefined, "neutral capture started");
    this.#go("neutral", BASELINE_PROMPTS.neutral);
  }

  /** Every camera frame from the neutral step on. */
  frame(f: PoseFrame): void {
    if (this.#step === "done" || this.#step === "stopped" || !this.#tracker) return;
    this.#seen(f.t);
    const events = this.#tracker.update(f);
    // The tracker's own coaching cues (e.g. on a partial movement) are deliberately ignored here.
    this.#timeline!.frame(f, this.#tracker.snapshot(), events);
    if (this.#step === "neutral") this.#neutral(f);
    else if (this.#step === "movements") {
      this.#watchLimits(f.t);
      if (f.t - this.#movementsFrom >= this.#maxMovementMs) this.finishMovements(f.t);
    }
  }

  #neutral(f: PoseFrame): void {
    this.#window.push(f);
    const span = f.t - this.#window[0]!.t;
    if (span < CALIBRATION_MIN_MS) return;
    const cal = calibrate(this.#def, this.#window);
    if (cal.accepted) {
      this.#calibration = cal;
      this.#timeline!.mark(f.t, "transition", undefined, "neutral captured");
      this.#go("pain-before", BASELINE_PROMPTS.painBefore);
    } else {
      this.#window = [];
      this.#prompt = BASELINE_PROMPTS.neutralAgain;
      this.#timeline!.mark(f.t, "calibration", undefined, `taken again: ${cal.reasons.join("; ")}`);
    }
  }

  /** Pain before (0-10, or null when the person does not answer). Required before the movement step. */
  painBefore(t: number, level: number | null): void {
    this.#expect("pain-before");
    this.#seen(t);
    if (!isPain(level)) throw new RangeError(`pain must be a whole number 0-10, or null; got ${level}`);
    this.#painBefore = level;
    this.#timeline!.mark(t, "pain-report", "before", level === null ? "not answered" : String(level));
    this.#movementsFrom = t;
    this.#timeline!.mark(t, "transition", undefined, "movements");
    this.#go("movements", BASELINE_PROMPTS.movements);
  }

  /** The person has finished (or the time cap was reached): measure the movements made in the movement step. */
  finishMovements(t: number): void {
    this.#expect("movements");
    this.#seen(t);
    this.#go("measurement", BASELINE_PROMPTS.measurement);
    this.#timeline!.mark(t, "rest", undefined, "movements finished");
    const result = this.#tracker!.finish();
    const episodes = (result.measurement?.episodes ?? []).filter((e) => e.startMs >= this.#movementsFrom);
    const { trials, notMeasurable, excluded } = trialsFromEpisodes(episodes);
    this.#summaries = summarise(this.#def.id, this.#def.metric.unit, trials, this.#calibration);
    const sum = (o: Record<string, number | undefined>) => Object.values(o).reduce<number>((a, b) => a + (b ?? 0), 0);
    this.#counts = { trials: trials.length, notMeasurable: sum(notMeasurable), excluded: sum(excluded) };
    this.#go("record", BASELINE_PROMPTS.painAfter);
  }

  /** Pain after (0-10, or null). Optional; call before makeBaseline. */
  painAfter(t: number, level: number | null): void {
    this.#expect("record");
    this.#seen(t);
    if (!isPain(level)) throw new RangeError(`pain must be a whole number 0-10, or null; got ${level}`);
    this.#painAfter = level;
    this.#timeline!.mark(t, "pain-report", "after", level === null ? "not answered" : String(level));
  }

  /** Makes the baseline record (createdAt supplied by the caller; the engine reads no clock). */
  async makeBaseline(createdAt: string, evidence: AssessmentRecord["evidence"] = { tier: "SIMULATED", clinicallyValidated: false }): Promise<AssessmentRecord> {
    this.#expect("record");
    const cal = this.#calibration!;
    const rec = await makeRecord({
      kind: "baseline", week: 0, createdAt, exerciseId: this.#def.id, protocolId: this.#protocol.id, protocolHash: await protocolHash(this.#protocol),
      engineVersion: this.#engineVersion,
      calibration: { accepted: cal.accepted, reasons: cal.reasons, sides: cal.sides, turnDeg: cal.turnDeg, view: cal.view, shoulderToTorso: cal.shoulderToTorso },
      summaries: this.#summaries ?? [], evidence, pain: { before: this.#painBefore ?? null, after: this.#painAfter }, limitVersionId: this.limitVersionId,
    }, null);
    this.#go("done", BASELINE_PROMPTS.done);
    return rec;
  }

  /** The person stopped (at any step): no record is made. */
  stop(t: number): void {
    if (this.#step === "done" || this.#step === "stopped") return;
    this.#ensureTimeline(t);
    this.#seen(t);
    const ev: SafetyEvent = { t: Math.round(t - this.#t0()), kind: "stopped-by-patient", side: null, value: null, limitVersionId: this.limitVersionId, limit: null, beyondWithUncertainty: null, shownLive: false };
    this.#safety.push(ev);
    this.#timeline!.mark(t, "safety-event", "stopped-by-patient");
    this.#go("stopped", BASELINE_PROMPTS.stopped);
  }

  safetyEvents(): SafetyEvent[] { return this.#safety.map((e) => structuredClone(e)); }

  /** The timeline so far; once done or stopped it is closed with "exercise-end". */
  timeline(): TimelineEvent[] {
    if (!this.#timeline) return [];
    return this.#step === "done" || this.#step === "stopped" ? this.#timeline.finish(this.#lastT) : this.#timeline.list();
  }

  /** The session clock only moves forward: the timeline ends at the latest time seen (frame or caller call). */
  #seen(t: number): void { if (t > this.#lastT) this.#lastT = t; }
  #t0Value: number | null = null;
  #t0(): number { return this.#t0Value ?? 0; }
  #ensureTimeline(t: number): void {
    if (this.#timeline) return;
    this.#t0Value = t;
    this.#timeline = new TimelineRecorder(t);
    this.#lastT = t;
  }

  #watchLimits(t: number): void {
    const lim = this.#limits;
    if (!lim || lim.safetyMax === null) return; // "no limit set": never a limit event
    const values = this.#tracker!.snapshot().values;
    for (const [side, v] of Object.entries(values) as [Side, number | null][]) {
      if (lim.side !== "both" && lim.side !== side) continue;
      if (v === null || v === undefined || !Number.isFinite(v)) continue;
      const over = (v - lim.safetyMax) * this.#direction; // > 0: past the limit in the movement direction
      const past = this.#past.get(side) ?? false;
      if (!past && over > 0) {
        this.#past.set(side, true);
        const u = this.#def.metric.unit === "deg" ? SIMULATED_ENVELOPE.p95Deg : null;
        const laterality = this.#def.laterality === "bilateral" ? null : side;
        this.#safety.push({
          t: Math.round(t - this.#t0()), kind: "beyond-prescribed-limit", side: laterality,
          value: { value: v, unit: this.#def.metric.unit, status: "measured", uncertainty: u, ...(u !== null ? { uncertaintySource: "simulated" as const } : {}) },
          limitVersionId: lim.versionId, limit: lim.safetyMax, beyondWithUncertainty: u === null ? null : over - u > 0, shownLive: false,
        });
        this.#timeline!.mark(t, "safety-event", "beyond-prescribed-limit", laterality ?? "both");
      } else if (past && over < -LIMIT_REARM) this.#past.set(side, false);
    }
  }

  #expect(s: BaselineStep): void { if (this.#step !== s) throw new Error(`baseline session is at "${this.#step}", not "${s}"`); }
  #go(s: BaselineStep, p: BaselinePrompt): void { this.#step = s; this.#prompt = p; }
}
