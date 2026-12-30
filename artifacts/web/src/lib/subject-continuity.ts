import type { PoseFrame } from "@kynex/motion";

type Anchor = { x: number; y: number; scale: number; aspect: number; t: number; span?: number;
  /** poseAwareIdentity: all four torso points clearly in view, and the model's world (metre) torso length and shoulder width. */
  reliable?: boolean; worldTorso?: number; worldShoulders?: number };
const TORSO = [[11,23],[12,24]] as const;
const MAX_GAP_MS = 1000;

/**
 * With continuity selection, how long after the last accepted frame a lock may still be resumed while another person is
 * in view (e.g. after someone walked past in front of the patient). Longer gaps need the patient alone again.
 */
export const MULTI_RECOVERY_MS = 2000;
/** Separation, in torso lengths of the larger body, below which two candidates overlap (one may occlude the other). */
export const OVERLAP = 0.6;
/** A runner-up whose continuity score is within this of the best makes the choice ambiguous: the frame is withheld. */
export const AMBIGUITY_MARGIN = 0.35;
/**
 * Re-acquisition (13 Dec 2026, docs/camera-evidence/2026-12-13_person-reacquisition-criteria.md): a recovered person's
 * distance-invariant body size (3D world shoulder width and torso length, median) must lie within this range of the
 * patient's. Same-person 1 s medians in 24 phone recordings: 0.76-1.25. A gross plausibility check, not identity.
 */
export const PROFILE_MIN = 0.75;
export const PROFILE_MAX = 1.33;
/** Adaptive attempt 2 (frozen 24 Dec): a one-person frame's picture torso length may change by < 15 % and its picture
 * shoulder width by < 0.25 torso lengths since the last delivered frame. */
const SHAPE_TORSO_CHANGE = 0.15, SHAPE_SHOULDER_CHANGE = 0.25;
/** PI (frozen 25 Dec 2026): same build = world torso within 8 %, world shoulder width within 12 %; reliable = visibility 0.8, 2 % margin. */
const WORLD_TORSO_SAME = 0.08, WORLD_SHOULDERS_SAME = 0.12, RELIABLE_VIS = 0.8, RELIABLE_MARGIN = 0.02;
const PROFILE_N = 90; // accepted frames kept for the patient's size profile
const PROFILE_MIN_SAMPLES = 15;
const MAX_DISTRACTORS = 6;
/**
 * Amendment BG-M (owner-approved 13 Dec 2026): after exactly ONE missing frame (nothing, or only known background figures),
 * the lock resumes without the 3-frame recovery if the returning frame is continuous, unambiguous, plausibly the patient by
 * body size and captured at most this long after the last delivered frame (timestamps, not frame counts).
 */
export const SHORT_GAP_MS = 250;
/** 24 Dec 2026 brief-loss criteria: a same-lock recovery after a loss under this needs no new readiness (briefResume). */
export const BRIEF_GAP_MAX_MS = 1500;
type Dims = { sh: number | null; to: number | null };
/**
 * Identity lock IL, attempt 1 (frozen 25 Dec 2026, docs/camera-evidence/2026-12-25_identity-p0-investigation.md section 6),
 * switch identityLock, off for every account. T1 someone within IL_NEAR torso lengths; T2 two people became one within
 * IL_OCCLUSION_MS; T3 picture torso and shoulders both step >= 15 % (same direction) within 200 ms with the centre moving
 * >= 0.3 torso. Attempt 2 (section 9): no build-drift trigger; release after 1.5 s of one person whose 0.5 s median build
 * passes the gross check (PROFILE_MIN..PROFILE_MAX of the alone profile), then readiness. Proximity never releases.
 */
export const IL_NEAR = 1.5, IL_OCCLUSION_MS = 1000, IL_STEP_MS = 200, IL_STEP = 0.15, IL_STEP_MOVE = 0.3;
export const IL_DRIFT_MS = 500; // attempt 1's T4 (+-10 % / +-15 %) and release band (+-8 % / +-12 %) were removed in attempt 2
export const IL_RELEASE_MS = 1500;
export type CandidateSummary = { x: number; y: number; scale: number; vis: number };

export interface SubjectOptions {
  /**
   * What to do when the model reports more than one person while a subject is already locked:
   * - "withhold" (default, the behaviour before this option): withhold the frame.
   * - "continuity" (camera switch continuitySelection): keep the candidate that is spatially continuous with the locked
   *   subject, if exactly one is and it is clearly closer than any other and not overlapping another person;
   *   otherwise withhold. Never used to acquire a subject: locking still needs exactly one person.
   */
  multiple?: "withhold" | "continuity";
  /** 24 Dec 2026 brief-loss criteria: a same-lock recovery after a loss under BRIEF_GAP_MAX_MS needs no new readiness. */
  briefResume?: boolean;
  /** Test opt-in: reacquisition must be consecutive, multi-person age uses last accepted frame (implied by hardenedRecovery). */
  strictRecovery?: boolean;
  /**
   * 25 Dec 2026 (72837eb, docs/camera-evidence/2026-12-25_subject-audit.md), switch hardenedReacquisition, test accounts
   * only: recovery observations stay provisional until three agree, abrupt projected-size breaks are quarantined, bystanders
   * are learnt only from accepted selections, and strict recovery. Its own reserved-replay release gate failed, so it is off
   * for patients: off reproduces the previous behaviour exactly.
   */
  hardenedRecovery?: boolean;
  /**
   * 25 Dec 2026 candidate PI (docs/camera-evidence/2026-12-25_pose-aware-identity-criteria.md), switch poseAwareIdentity,
   * off for every account: a sudden size break judged only on clearly visible torso points; a break with the same world
   * build (camera moved or zoomed) is accepted but must show readiness again, a different build is re-acquired. No latch.
   */
  poseAwareIdentity?: boolean;
  /** IL attempt 1 (25 Dec 2026, P0 identity investigation): suspend measurement (`held`) while identity is uncertain. */
  identityLock?: boolean;
  /** Live callers without a diagnostic consumer can skip candidate summary allocations. */
  collectDiagnostics?: boolean;
  /**
   * What the person is anchored on (23 Dec 2026, investigation, off by default; bench/results/2026-12-23-neck-head-framing):
   * - "torso" (default): a shoulder and the hip below it, as before.
   * - "head-shoulders": both shoulders and the nose, for neck exercises filmed from the chest up. Centre = shoulder
   *   midpoint; size = the larger of the shoulder width and twice the nose-to-shoulder distance. Every other rule is the same.
   */
  anchor?: "torso" | "head-shoulders";
}

/** Spatial continuity only, not identity recognition: it does not recognise who anyone is.
 * It never chooses among people at acquisition. Missing/ambiguous frames are withheld; a similar-looking person who
 * takes the patient's exact place (same position and size) can still evade this guard. */
export class SubjectContinuity {
  private anchor: Anchor | null = null;
  private recovery = 0;
  private interrupted = false;
  private readonly multiple: "withhold" | "continuity";
  private readonly collectDiagnostics: boolean;
  private readonly strictRecovery: boolean;
  private readonly hardened: boolean;
  private readonly poseAware: boolean;
  /** PI: the next accepted frame must show readiness again (same build after a size break). */
  private shapeReady = false;
  // A rejected observation can support the next recovery check but can never move the accepted lock.
  private tentative: Anchor | null = null;
  private projectionDoubt = false;
  private readonly anchorOn: "torso" | "head-shoulders";
  /** Diagnostics: why the last multi-person frame was decided as it was. */
  lastDecision: "single" | "kept-continuous" | "ambiguous" | "overlap" | "none-continuous" | "acquire-multiple" | null = null;
  /** Diagnostics: why the last select() delivered or withheld its frame (every call). */
  lastReason: string | null = null;
  /** Diagnostics: the last frame's candidates, image centre / torso scale / torso visibility only (2 decimals). */
  lastCandidates: CandidateSummary[] = [];
  /**
   * BG2/BG3 (13 Dec 2026, background-contamination criteria): true when the frame just delivered resumes the lock after
   * MAX_GAP_MS or more without a delivered frame (full re-acquisition or the quick 3-frame recovery). Continuity is then
   * uncertain, so the tracker must ask for a fresh readiness confirmation before counting.
   */
  needsReadiness = false;
  /** Diagnostics: body-size ratios of the last re-acquisition or stale recovery (candidate / patient). */
  lastRatios: { sh: number | null; to: number | null } | null = null;
  private profile: Dims[] = [];
  /** People seen while the patient was clearly kept (poster, TV, reflection, bystander): never acquired. */
  private distractors: Anchor[] = [];
  /** Where each distractor was first seen: a distractor still within its own continuity gate of that spot is stationary. */
  private distractorOrigins: Anchor[] = [];
  private reacq: { anchor: Anchor; since: number; n: number; dims: (Dims & { t: number })[] } | null = null;
  /** Loss recovery (Sprint 2 Day 5, read-only signal): frames with nobody at all since the lock was last accepted. */
  private missSinceLock = false;
  /** Loss recovery: more than one person was in view since the lock was last accepted. */
  private multiSinceLock = false;
  /** Loss recovery: the current streak began with a same-lock recovery after a no-pose stretch. */
  private recoveredAfterMiss = false;

  /**
   * Loss recovery (Sprint 2 Day 5, bench/results/2026-12-30-sprint2-day5/CRITERIA.md, attempt 2; read-only, changes no
   * decision). "recovering": this frame is withheld only while the SAME lock is re-confirmed after a stretch with nobody
   * in view (no re-acquisition, readiness, size doubt, hold, or second person since). "settling": the same lock was
   * re-confirmed that way and the only open doubt is that it has been back for fewer than 3 frames. Otherwise null.
   */
  get sameLockRecovery(): "recovering" | "settling" | null {
    if (!this.anchor || this.reacq || this.sizeDoubt || this.held || this.needsReadiness || this.verifyNext || this.multiSinceLock) return null;
    if (this.lastReason === "recovering" && this.interrupted && this.missSinceLock) return "recovering";
    if (this.recoveredAfterMiss && !this.interrupted && !this.softMiss && this.streak < 3) return "settling";
    return null;
  }
  private recDims: Dims[] = [];
  private lastAcceptedT: number | null = null;
  /** BG-M: one isolated missing frame seen while the lock was live (the lock is not interrupted by it). */
  private softMiss = false;
  /** BG-M "continuity remains strong": frames delivered in a row since the last interruption (needs >= 3, the recovery count). */
  private streak = 0;
  /** BG-M/BG13: a returning person failed the body-size check; their eventual resumption needs readiness. */
  private sizeDoubt = false;
  /** Adaptive person inference (24 Dec 2026 port of 14 Dec Stage 2): a one-person frame could not confirm the patient. */
  private verifyNext = true;
  /** Adaptive (attempt 2): picture torso length and shoulder width of the last delivered frame. */
  private lastShape: { to: number; sh: number } | null = null;
  private static shape(f: PoseFrame): { to: number; sh: number } | null {
    const i = f.image, ok = (k: number) => !!i[k] && Number.isFinite(i[k]!.x + i[k]!.y);
    if (![11, 12, 23, 24].every(ok)) return null;
    const mx = (a: number, b: number) => [(i[a]!.x + i[b]!.x) / 2, (i[a]!.y + i[b]!.y) / 2] as const;
    const s = mx(11, 12), h = mx(23, 24);
    const to = Math.hypot(s[0] - h[0], s[1] - h[1]), sh = Math.hypot(i[11]!.x - i[12]!.x, i[11]!.y - i[12]!.y);
    return to > 0 ? { to, sh } : null;
  }

  /**
   * Adaptive person inference: true when the next frame must come from two-person inference. A one-person result can
   * only confirm an already-strong lock; it never shows that nobody else is there, so any loss, interruption, recovery,
   * re-acquisition, readiness doubt or rejected one-person frame forces a two-person check.
   */
  get needsVerification(): boolean {
    return this.verifyNext || !this.anchor || this.interrupted || this.softMiss || this.reacq !== null || this.streak < 3 || this.sizeDoubt;
  }

  /**
   * Adaptive person inference: a frame from ONE-person inference. Primary-only evidence: it may continue a strong lock
   * (continuous, brief since the last delivered frame, plausible body size, not a known background figure) but never
   * acquires, recovers, re-acquires, learns body size, or learns or expires background figures. Only "nobody at all"
   * counts as a miss (the patient is not there); everything else that is doubtful counts as nothing.
   * Anything doubtful is withheld WITHOUT changing the lock, and the next frame is two-person (needsVerification).
   */
  selectPrimaryOnly(frames: readonly PoseFrame[]): PoseFrame | null {
    if (this.collectDiagnostics) this.lastCandidates = frames.map((f) => this.summary(f));
    this.lastRatios = null;
    this.needsReadiness = false;
    this.briefResumed = false;
    this.lastDecision = "single";
    const doubt = (why: string): null => { this.verifyNext = true; this.lastReason = `verify:${why}`; return null; };
    // Attempt 2: a single body that fails position, shape or size is a different body, and is rejected exactly as the
    // two-person path rejects one body outside the gate (the lock is interrupted); then a two-person check.
    const different = (why: string): null => { this.reject(why); this.verifyNext = true; this.lastReason = `verify:${why}`; return null; };
    if (this.needsVerification) return doubt("required");
    if (frames.length === 0) {
      // Nobody at all: the one-person model would have found the patient, so this IS a miss for the patient (it says
      // nothing about anyone else). Counted like a two-person miss, so a vanishing patient is interrupted as quickly as
      // in the two-person path (14 Dec substitution excess), then the next frame is two-person.
      this.reject("missing");
      this.verifyNext = true;
      this.lastReason = "verify:missing";
      return null;
    }
    if (frames.length > 1) return doubt("several");
    const frame = frames[0]!;
    const next = this.describe(frame);
    const prev = this.anchor;
    if (!next || !prev) return doubt("malformed");
    if (next.t <= prev.t) return doubt("stale");
    if (this.lastAcceptedT === null || next.t - this.lastAcceptedT > SHORT_GAP_MS) return doubt("gap");
    if (this.isDistractor(next)) return doubt("known-distractor");
    if (this.continuity(prev, next) === null) return different("outside-gate");
    const shape = SubjectContinuity.shape(frame), last = this.lastShape;
    if (!shape) return doubt("malformed");
    if (last && (Math.abs(shape.to / last.to - 1) >= SHAPE_TORSO_CHANGE || Math.abs(shape.sh - last.sh) >= SHAPE_SHOULDER_CHANGE * last.to)) return different("shape");
    const d = this.dims(frame);
    if (!this.plausible(d ? [d] : [])) return different("size");
    this.lastShape = shape;
    this.anchor = next;
    this.lastReason = "continuous-single";
    this.lastAcceptedT = frame.t; // not accepted(): one-person frames never teach the body-size profile
    this.streak++;
    this.identityCheck(frames, frame);
    return frame;
  }

  constructor(opts: SubjectOptions = {}) {
    this.multiple = opts.multiple ?? "withhold";
    this.collectDiagnostics = opts.collectDiagnostics !== false;
    this.hardened = opts.hardenedRecovery === true;
    this.poseAware = opts.poseAwareIdentity === true;
    this.strictRecovery = this.hardened || opts.strictRecovery === true;
    this.anchorOn = opts.anchor ?? "torso";
    this.briefResume = opts.briefResume === true;
    this.identityLock = opts.identityLock === true;
  }
  private readonly identityLock: boolean;
  /** IL: true while identity is uncertain. The delivered frame must not be measured (no reps, angles or feedback). */
  held = false;
  /** IL diagnostics: the trigger that started the current hold (T1-T4), or null. */
  holdReason: string | null = null;
  private ilProfile: Dims[] = [];
  private ilRecent: (Dims & { t: number })[] = [];
  private ilLastNearT = -Infinity;
  private ilPrev: { t: number; x: number; y: number; scale: number; to: number; sh: number } | null = null;
  private ilReleaseSince: number | null = null;

  /** IL: update `held` from this frame's candidates and the delivered frame (null = nothing delivered). */
  private identityCheck(frames: readonly PoseFrame[], out: PoseFrame | null): void {
    if (!this.identityLock) return;
    const as = frames.map((f) => this.describe(f)).filter((a): a is Anchor => !!a);
    const t = frames[0]?.t;
    let near = false;
    for (let i = 0; i < as.length; i++) for (let j = i + 1; j < as.length; j++) {
      if (Math.hypot(as[i]!.x - as[j]!.x, as[i]!.y - as[j]!.y) / Math.max(as[i]!.scale, as[j]!.scale) < IL_NEAR) near = true;
    }
    if (near && t !== undefined) this.ilLastNearT = t;
    if (!out) { this.ilReleaseSince = null; return; }
    const a = this.describe(out), shape = SubjectContinuity.shape(out), d = this.dims(out);
    if (d) { this.ilRecent.push({ ...d, t: out.t }); while (this.ilRecent.length && this.ilRecent[0]!.t < out.t - IL_DRIFT_MS) this.ilRecent.shift(); }
    const med = (v: number[]) => (v.length ? [...v].sort((x, y) => x - y)[v.length >> 1]! : null);
    const ratio = (k: "sh" | "to") => {
      const p = med(this.ilProfile.map((x) => x[k]).filter((x): x is number => x !== null));
      const c = med(this.ilRecent.map((x) => x[k]).filter((x): x is number => x !== null));
      return this.ilProfile.length >= PROFILE_MIN_SAMPLES && p && c ? c / p : null;
    };
    const rTo = ratio("to"), rSh = ratio("sh");
    let trigger: string | null = null;
    if (near) trigger = "T1-near";
    else if (frames.length === 1 && out.t - this.ilLastNearT <= IL_OCCLUSION_MS) trigger = "T2-occlusion";
    else if (a && shape && this.ilPrev && out.t - this.ilPrev.t <= IL_STEP_MS) {
      const dTo = shape.to / this.ilPrev.to - 1, dSh = shape.sh / this.ilPrev.sh - 1;
      const move = Math.hypot(a.x - this.ilPrev.x, a.y - this.ilPrev.y) / Math.max(a.scale, this.ilPrev.scale);
      if (dTo * dSh > 0 && Math.min(Math.abs(dTo), Math.abs(dSh)) >= IL_STEP && move >= IL_STEP_MOVE) trigger = "T3-size-step";
    }
    // Attempt 2 (frozen 25 Dec 2026, section 9): T4 build drift removed as a trigger (it fired on patients alone).
    if (a && shape) this.ilPrev = { t: out.t, x: a.x, y: a.y, scale: a.scale, to: shape.to, sh: shape.sh };
    if (trigger) { this.held = true; this.holdReason = trigger; this.ilReleaseSince = null; return; }
    if (!this.held) {
      if (frames.length === 1 && d) { this.ilProfile.push(d); if (this.ilProfile.length > PROFILE_N) this.ilProfile.shift(); }
      return;
    }
    // Attempt 2: release on the existing gross build check (re-acquisition range) instead of +-8 % / +-12 %.
    const buildOk = [rTo, rSh].every((r) => r === null || (r >= PROFILE_MIN && r <= PROFILE_MAX));
    if (frames.length !== 1 || !buildOk) { this.ilReleaseSince = null; return; }
    this.ilReleaseSince ??= out.t;
    if (out.t - this.ilReleaseSince >= IL_RELEASE_MS) { this.held = false; this.holdReason = null; this.ilReleaseSince = null; this.needsReadiness = true; }
  }
  private readonly briefResume: boolean;
  /** True when the frame just delivered was a brief resume (24 Dec 2026 criteria): the same lock, no readiness needed. */
  briefResumed = false;

  /**
   * Association with a remembered background figure (BG1): the continuity gate plus a stable image size. A poster, TV,
   * reflection or bystander keeps its size from frame to frame; a candidate of clearly different size (e.g. the patient
   * next to a small partial "ghost" pose on the patient's own legs) is not that figure. Reuses PROFILE_MIN/PROFILE_MAX
   * (disclosed in the criteria); the patient's own continuity gate is unchanged.
   */
  private sameFigure(i: number, next: Anchor, sameFrameOk = true): number | null {
    // Size is compared with where the figure was FIRST seen: updating it frame by frame would let a chain of small
    // steps (ghost 0.14 -> 0.16 -> 0.21 -> patient 0.24, seen in subject_001_bicep_curl_bad_diagonal) absorb the patient.
    const prev = this.distractors[i]!, ratio = next.scale / this.distractorOrigins[i]!.scale;
    if (ratio < PROFILE_MIN || ratio > PROFILE_MAX) return null;
    return this.continuity(prev, next, sameFrameOk);
  }

  /** Continuity of a candidate with the anchor: null when outside the gate, else a score (lower = more continuous). */
  private continuity(prev: Anchor, next: Anchor, sameFrameOk = false): number | null {
    if ((sameFrameOk ? next.t < prev.t : next.t <= prev.t) || Math.abs(next.aspect - prev.aspect) > .01) return null;
    const ratio = next.scale / prev.scale;
    const displacement = Math.hypot(next.x-prev.x,next.y-prev.y) / Math.max(prev.scale,next.scale);
    // Allow normal torso movement and foreshortening; never expand the spatial gate after loss.
    if (ratio < .45 || ratio > 2.2 || displacement > .95) return null;
    return displacement + Math.abs(Math.log(ratio));
  }

  private pick(frames: readonly PoseFrame[]): PoseFrame | null {
    const prev = this.anchor;
    if (!prev) { this.lastDecision = "acquire-multiple"; return null; }
    const described = frames.map((f) => ({ f, a: this.describe(f) }));
    // A malformed candidate could be anyone, including an occluder: never decide around it.
    if (described.some((d) => !d.a)) { this.lastDecision = "ambiguous"; return null; }
    const scored = described.map((d) => ({ ...d, s: this.continuity(prev, d.a!) })).sort((x, y) => (x.s ?? Infinity) - (y.s ?? Infinity));
    const best = scored[0]!, second = scored[1]!;
    if (best.s === null) { this.lastDecision = "none-continuous"; return null; }
    if (second.s !== null && second.s - best.s < AMBIGUITY_MARGIN) { this.lastDecision = "ambiguous"; return null; }
    // BG1/QA-D1: after a loss, never resume on a candidate that could be a stationary distractor at the lock (learn nothing).
    if (this.interrupted && this.lockAmbiguous(best.a!)) { this.lastDecision = "ambiguous"; return null; }
    for (const o of scored.slice(1)) {
      const sep = Math.hypot(o.a!.x - best.a!.x, o.a!.y - best.a!.y) / Math.max(o.a!.scale, best.a!.scale);
      if (sep < OVERLAP) { this.lastDecision = "overlap"; return null; }
    }
    this.lastDecision = "kept-continuous";
    if (!this.hardened) for (const o of scored.slice(1)) this.learnDistractor(o.a!);
    return best.f;
  }

  select(frames: readonly PoseFrame[]): PoseFrame | null {
    this.verifyNext = false;
    const out = this.selectTwo(frames);
    this.lastShape = out ? SubjectContinuity.shape(out) : null;
    this.identityCheck(frames, out);
    return out;
  }
  private selectTwo(frames: readonly PoseFrame[]): PoseFrame | null {
    if (this.collectDiagnostics) this.lastCandidates = frames.map((f) => this.summary(f));
    this.lastRatios = null;
    this.needsReadiness = false;
    this.briefResumed = false;
    // Candidates must describe the same camera exposure. Do not expire
    // tracked distractors or move the anchor using an inconsistent batch.
    const first = frames[0];
    if (first && frames.length > 1 && frames.some(f => f.t !== first.t || f.aspect !== first.aspect)) {
      this.reacq = null;
      this.lastDecision = "ambiguous";
      return this.reject("inconsistent-batch");
    }
    // A delayed batch must never start an alternative lock in the past.
    if (first && this.anchor && first.t <= (this.hardened ? Math.max(this.anchor.t, this.tentative?.t ?? -Infinity, this.reacq?.anchor.t ?? -Infinity) : this.anchor.t)) {
      this.reacq = null;
      return this.reject("stale-batch");
    }
    if (first && Number.isFinite(first.t)) this.expireDistractors(first.t);
    if (frames.length === 0 && this.anchor) this.missSinceLock = true;
    if (frames.length > 1) this.multiSinceLock = true;
    const gapBefore = this.lastAcceptedT;
    const r = this.selectContinuous(frames);
    if (r) {
      this.reacq = null;
      // Never teach the lock about bystanders using a merely provisional selection.
      if (this.hardened) for (const other of frames) if (other !== r) this.learnDistractor(this.describe(other)!);
      if (this.lastReason === "recovered" && ((gapBefore !== null && r.t - gapBefore >= MAX_GAP_MS) || this.sizeDoubt)) {
        // Brief resume: the same lock (continuity gate, three consecutive frames, plausible size) back within 1.5 s, with a
        // single candidate in view. Anything else (size doubt, longer loss) needs readiness as before.
        const brief = this.briefResume && !this.sizeDoubt && frames.length === 1 && gapBefore !== null && r.t - gapBefore < BRIEF_GAP_MAX_MS;
        if (brief) this.briefResumed = true; else this.needsReadiness = true;
      }
      if (this.shapeReady) { this.needsReadiness = true; this.shapeReady = false; }
      if (this.lastReason === "recovered" || this.lastReason === "resumed-after-miss") this.sizeDoubt = false;
      this.accepted(r); return r;
    }
    // Re-acquire only when nothing is continuous with the (stale) lock: never while the existing recovery is counting.
    if (this.anchor && (this.lastReason === "outside-gate" || this.lastReason === "known-distractor" || this.lastReason === "multiple" || this.lastReason === "lock-ambiguous")) {
      const re = this.tryReacquire(frames);
      if (re) { this.needsReadiness = true; this.accepted(re); return re; }
    } else if (this.strictRecovery || this.lastReason !== "missing") this.reacq = null;
    return null;
  }

  /**
   * Two-person inference can return only the occluder. A replacement at the same depth in the
   * model's world coordinates can still have a very different projected scale. Require a sudden
   * break in both image dimensions plus independent evidence of interruption or displacement.
   * Compare to the accepted lock, never to a rolling sequence of rejected candidates.
   */
  /** PI diagnostics: the outcome of the last size break. */
  lastShapeCheck: "same-build" | "different-build" | null = null;
  /** PI: HR's size-break test, on clearly visible torso points only. */
  private shapeBreak(prev: Anchor, next: Anchor): boolean {
    if (!prev.reliable || !next.reliable || !prev.span || !next.span || next.t - prev.t > SHORT_GAP_MS) return false;
    if (!this.interrupted && !this.softMiss &&
        Math.hypot(next.x - prev.x, next.y - prev.y) < OVERLAP * Math.max(prev.scale, next.scale)) return false;
    const torso = next.scale / prev.scale - 1, shoulders = next.span / prev.span - 1;
    return torso * shoulders > 0 && Math.min(Math.abs(torso), Math.abs(shoulders)) >= SHAPE_TORSO_CHANGE;
  }
  /** PI: the model's metre-scale build is zoom-invariant (1-2.5 % across edit cuts) but only weakly person-specific. */
  private sameBuild(prev: Anchor, next: Anchor): boolean {
    if (!prev.worldTorso || !next.worldTorso || !prev.worldShoulders || !next.worldShoulders) return false;
    return Math.abs(next.worldTorso / prev.worldTorso - 1) <= WORLD_TORSO_SAME &&
      Math.abs(next.worldShoulders / prev.worldShoulders - 1) <= WORLD_SHOULDERS_SAME;
  }

  private projectionConflict(prev: Anchor, next: Anchor): boolean {
    if (!this.projectionDoubt) {
      if (this.profile.length < PROFILE_MIN_SAMPLES || next.t - prev.t > SHORT_GAP_MS) return false;
      if (!this.interrupted && !this.softMiss &&
          Math.hypot(next.x - prev.x, next.y - prev.y) < OVERLAP * Math.max(prev.scale, next.scale)) return false;
    }
    if (!prev.span || !next.span) return this.projectionDoubt;
    const torso = next.scale / prev.scale - 1, shoulders = next.span / prev.span - 1;
    if (this.projectionDoubt) {
      // A turn or a single uncertain measurement cannot release the guard.
      return Math.abs(torso) >= SHAPE_TORSO_CHANGE || Math.abs(shoulders) >= SHAPE_TORSO_CHANGE;
    }
    if (torso * shoulders <= 0 || Math.min(Math.abs(torso), Math.abs(shoulders)) < SHAPE_TORSO_CHANGE) return false;
    this.projectionDoubt = this.sizeDoubt = true;
    return true;
  }

  private selectContinuous(frames: readonly PoseFrame[]): PoseFrame | null {
    // QA defect 1: after a loss whose last known position coincides with a known distractor (e.g. the patient walked
    // past a poster), continuity cannot tell them apart: only full re-acquisition may resume the lock.
    // BG1: decided per candidate (lockAmbiguous(candidate)): a stationary distractor makes the lock ambiguous only for a
    // candidate that could be that distractor by size; the patient's own pose next to a small partial ghost is not.
    let frame: PoseFrame;
    if (frames.length === 1) { frame = frames[0]!; this.lastDecision = "single"; }
    else if (frames.length > 1 && this.multiple === "continuity" && this.canPickAmongMany(frames[0]!.t)) {
      const chosen = this.pick(frames);
      if (!chosen) return this.reject("multiple");
      frame = chosen;
    } else return this.reject(frames.length ? "multiple" : "missing");
    const next = this.describe(frame);
    if (!next) return this.reject("malformed");
    if (this.interrupted && frames.length === 1 && this.lockAmbiguous(next)) return this.reject("lock-ambiguous");
    const prev = this.anchor;
    if (!prev) { this.anchor = next; this.lastReason = "acquired"; return frame; }
    if (frames.length === 1 && this.isDistractor(next)) return this.reject("known-distractor");
    if (this.hardened && this.projectionConflict(prev, next)) return this.reject("projection-discontinuity");
    if (this.poseAware && this.shapeBreak(prev, next)) {
      if (this.sameBuild(prev, next)) { this.shapeReady = true; this.lastShapeCheck = "same-build"; }
      else { this.lastShapeCheck = "different-build"; return this.reject("shape-discontinuity"); }
    }
    if (this.continuity(prev, next) === null) return this.reject("outside-gate");
    if (next.t - (this.tentative ?? prev).t >= MAX_GAP_MS) {
      // A new gap invalidates observations accumulated before it.
      this.interrupted = true;
      this.recovery = 0;
      this.tentative = null;
      this.recDims = [];
      this.softMiss = false;
    }
    if (this.softMiss && !this.interrupted) {
      // BG-M: resume after one isolated miss only when brief (capture time) and plausibly the patient by body size.
      this.softMiss = false;
      const d = this.dims(frame);
      const brief = this.lastAcceptedT !== null && next.t - this.lastAcceptedT <= SHORT_GAP_MS;
      const sizeOk = this.plausible(d ? [d] : []);
      if (!sizeOk) this.sizeDoubt = true;
      if (brief && sizeOk) { this.anchor = next; this.lastReason = "resumed-after-miss"; return frame; }
      this.interrupted = true; this.recovery = 0; this.recDims = [];
    }
    if (this.interrupted) {
      // Require three successive accepted observations before resuming measurement.
      if (this.hardened && this.tentative && this.continuity(this.tentative, next) === null) {
        this.recovery = 0;
        this.recDims = [];
      }
      this.recovery++;
      if (this.hardened) this.tentative = next; else this.anchor = next;
      const d = this.dims(frame); if (d) this.recDims.push(d);
      if (this.recovery < 3) { this.lastReason = "recovering"; return null; }
      // Check the recent observations even after brief interruptions. A
      // measured mismatch requires readiness again on the eventual return.
      if (!this.plausible(this.recDims) || (d && !this.plausible([d]))) {
        this.sizeDoubt = true;
        this.recovery = 2; this.recDims = this.recDims.slice(-2); this.lastReason = "size-mismatch"; return null;
      }
      this.interrupted = false;
      this.anchor = next;
      this.recovery = 0;
      this.recDims = [];
      this.lastReason = "recovered";
    } else { this.anchor = next; this.lastReason = frames.length > 1 ? "kept-continuous" : "continuous"; }
    return frame;
  }

  /**
   * Multi-person frames may be decided only while the lock is fresh: not interrupted, or interrupted (e.g. by an overlap)
   * for less than MULTI_RECOVERY_MS since the last accepted frame. Resuming still takes three consecutive accepted frames,
   * each continuous with the last accepted position and clearly closer to it than anyone else.
   */
  private canPickAmongMany(t: number): boolean {
    if (!this.anchor) return true; // pick() refuses acquisition itself
    // Tentative observations move anchor.t but cannot renew the lock.
    return this.lastAcceptedT !== null && Number.isFinite(t) && t > this.lastAcceptedT &&
      t - this.lastAcceptedT < MULTI_RECOVERY_MS;
  }

  private reject(reason = "rejected"): null {
    // BG-M: the first missing frame (nothing, or only a known background figure) while the lock is live does not interrupt
    // it; a second consecutive miss, or any other rejection (ambiguous, overlap, outside the gate...), does.
    if (this.anchor && !this.interrupted && !this.softMiss && this.streak >= 3 && (reason === "missing" || reason === "known-distractor")) {
      this.softMiss = true; this.lastReason = reason; return null;
    }
    this.softMiss = false;
    this.streak = 0;
    this.interrupted = this.anchor !== null;
    this.tentative = null;
    this.recovery = 0;
    this.recDims = [];
    this.lastReason = reason;
    return null;
  }

  /**
   * Re-acquisition after a loss (RQ1-RQ13): ignoring known distractors, exactly one person must remain, be seen
   * continuously (each frame within the continuity gate of the previous, gaps < MAX_GAP_MS) for >= MAX_GAP_MS and
   * >= 3 frames, and be plausibly the patient by body size. Two or more unexplained people: withhold.
   */
  private tryReacquire(frames: readonly PoseFrame[]): PoseFrame | null {
    const desc = frames.map((f) => ({ f, a: this.describe(f) }));
    if (desc.some((d) => !d.a)) { this.reacq = null; this.lastReason = "reacq-malformed"; return null; }
    const ignoreLock = this.lockAmbiguous();
    const matched = this.matchDistractors(desc.map((d) => d.a!), ignoreLock);
    const rest = desc.filter((_, i) => !matched[i]);
    if (rest.length !== 1) { if (this.strictRecovery || rest.length > 1) this.reacq = null; this.lastReason = rest.length ? "reacq-several" : "reacq-only-distractors"; return null; }
    const { f } = rest[0]!; const a = rest[0]!.a!;
    if (this.hardened && this.projectionDoubt && this.anchor && this.projectionConflict(this.anchor, a)) {
      this.reacq = null; this.lastReason = "projection-discontinuity"; return null;
    }
    // Never decide around an overlapping person (the existing OVERLAP protection): a swap could have happened.
    if (desc.some((o) => o.a !== a && Math.hypot(o.a!.x - a.x, o.a!.y - a.y) / Math.max(o.a!.scale, a.scale) < OVERLAP)) {
      this.reacq = null; this.lastReason = "reacq-overlap"; return null;
    }
    const d = this.dims(f);
    if (this.reacq && a.t - this.reacq.anchor.t < MAX_GAP_MS && this.continuity(this.reacq.anchor, a) !== null) {
      this.reacq.anchor = a;
      this.reacq.n++;
      if (d) {
        this.reacq.dims.push({ ...d, t: a.t });
        if (this.reacq.dims.length > PROFILE_N) this.reacq.dims.shift();
      }
    } else this.reacq = { anchor: a, since: a.t, n: 1, dims: d ? [{ ...d, t: a.t }] : [] };
    if (this.reacq.n < 3 || a.t - this.reacq.since < MAX_GAP_MS) { this.lastReason = "reacq-observing"; return null; }
    // Reject a contradictory delivery frame even when the preceding median fits.
    // Slide the evidence window instead of discarding valid recent observations
    // when someone else occupied the same position earlier.
    this.reacq.dims = this.reacq.dims.filter(sample => a.t - sample.t <= MAX_GAP_MS);
    if (!this.plausible(this.reacq.dims) || (d && !this.plausible([d]))) {
      this.sizeDoubt = true;
      this.lastReason = "reacq-size-mismatch";
      return null;
    }
    this.anchor = a; this.interrupted = false; this.recovery = 0; this.recDims = []; this.reacq = null;
    this.sizeDoubt = false;
    this.lastReason = "reacquired";
    return f;
  }

  private accepted(f: PoseFrame): void {
    this.tentative = null;
    this.projectionDoubt = false;
    this.lastAcceptedT = f.t;
    // A fresh lock (acquired, recovered, re-acquired) starts a new streak: it is not yet strong continuity.
    this.streak = this.lastReason === "acquired" || this.lastReason === "recovered" || this.lastReason === "reacquired" ? 1 : this.streak + 1;
    if (this.streak === 1) this.recoveredAfterMiss = this.lastReason === "recovered" && this.missSinceLock && !this.multiSinceLock;
    this.missSinceLock = false;
    this.multiSinceLock = false;
    const d = this.dims(f);
    if (d) { this.profile.push(d); if (this.profile.length > PROFILE_N) this.profile.shift(); }
  }

  /** Distance-invariant body size from the 3D world landmarks (metres), or null if not measurable. */
  private dims(f: PoseFrame): Dims | null {
    const w = f.world;
    const ok = (i: number) => !!w[i] && (w[i]!.visibility ?? 1) >= .2 && Number.isFinite(w[i]!.x + w[i]!.y + w[i]!.z);
    const d = (a: number, b: number) => Math.hypot(w[a]!.x - w[b]!.x, w[a]!.y - w[b]!.y, w[a]!.z - w[b]!.z);
    const sh = ok(11) && ok(12) ? d(11, 12) : null;
    // Torso length from whichever side(s) are measurable (side-on views often expose one shoulder/hip pair).
    const sides = ([[11, 23], [12, 24]] as const).filter(([s, h]) => ok(s) && ok(h)).map(([s, h]) => d(s, h));
    const to = sides.length ? sides.reduce((x, y) => x + y, 0) / sides.length : null;
    const r = { sh: sh && sh > 0 ? sh : null, to: to && to > 0 ? to : null };
    return r.sh === null && r.to === null ? null : r;
  }

  /** Body size plausibly the patient's; true when no profile exists yet (then it is like the first acquisition). */
  /**
   * Body size plausibly the patient's. Inconclusive (no profile yet, or no measure available on both sides): allowed,
   * like the first acquisition, and recorded in lastRatios as null values (QA defect 2: unmeasurable is not a mismatch).
   */
  private plausible(cand: Dims[]): boolean {
    const med = (v: number[]) => (v.length ? [...v].sort((x, y) => x - y)[v.length >> 1]! : null);
    const ratio = (k: "sh" | "to") => {
      const p = this.profile.map((x) => x[k]).filter((x): x is number => x !== null), c = cand.map((x) => x[k]).filter((x): x is number => x !== null);
      return p.length >= PROFILE_MIN_SAMPLES && c.length ? med(c)! / med(p)! : null;
    };
    const sh = ratio("sh"), to = ratio("to");
    const r2 = (x: number | null) => (x === null ? null : Math.round(x * 100) / 100);
    this.lastRatios = { sh: r2(sh), to: r2(to) };
    return [sh, to].every((x) => x === null || (x >= PROFILE_MIN && x <= PROFILE_MAX));
  }

  /**
   * The (stale) lock lies within the continuity gate of a known STATIONARY distractor (poster, TV, mirror, a person
   * standing still): position alone cannot tell them apart. A distractor that has moved away from where it was first
   * seen (someone crossing) does not make the lock ambiguous, so the patient resumes as before (subject-selection test).
   */
  private lockAmbiguous(candidate?: Anchor): boolean {
    const k = this.anchor;
    if (!k) return false;
    return this.distractors.some((d, i) => {
      if (this.continuity(this.distractorOrigins[i]!, d, true) === null) return false;
      // BG1: a candidate that cannot be this distractor (clearly different image size) is not confused with it.
      if (candidate && this.sameFigure(i, candidate) === null) return false;
      const ratio = d.scale / k.scale, disp = Math.hypot(d.x - k.x, d.y - k.y) / Math.max(d.scale, k.scale);
      return ratio >= .45 && ratio <= 2.2 && disp <= .95;
    });
  }

  private learnDistractor(a: Anchor): void {
    const i = this.distractors.findIndex((_, k) => this.sameFigure(k, a) !== null);
    if (i >= 0) this.distractors[i] = a;
    else {
      this.distractors.push(a); this.distractorOrigins.push(a);
      if (this.distractors.length > MAX_DISTRACTORS) { this.distractors.shift(); this.distractorOrigins.shift(); }
    }
  }

  /**
   * QA round 2: a distractor not seen for MULTI_RECOVERY_MS (the existing 2 s) is forgotten, so a poster or TV that has
   * gone can no longer shut out the patient who later stands where it was.
   */
  private expireDistractors(t: number): void {
    for (let i = this.distractors.length - 1; i >= 0; i--) {
      if (t - this.distractors[i]!.t >= MULTI_RECOVERY_MS) { this.distractors.splice(i, 1); this.distractorOrigins.splice(i, 1); }
    }
  }

  /**
   * Distractor matching for one frame, one candidate per remembered distractor (QA round 2): each distractor is claimed
   * only by the candidate that continues it best, so a patient walking through a poster cannot drag the poster's entry
   * along (which locked the patient out). A candidate continuing the lock at least as well is never a distractor
   * (unless ignoreLock). Matched entries are updated.
   */
  private matchDistractors(as: readonly Anchor[], ignoreLock: boolean): boolean[] {
    const best = as.map((a) => {
      const sp = this.anchor && !ignoreLock ? this.continuity(this.anchor, a) : null;
      let bi = -1, bs = Infinity;
      this.distractors.forEach((_, i) => { const s = this.sameFigure(i, a); if (s !== null && s < bs) { bs = s; bi = i; } });
      return bi >= 0 && !(sp !== null && sp <= bs) ? { bi, bs } : null;
    });
    const out = as.map(() => false);
    for (let i = 0; i < this.distractors.length; i++) {
      let w = -1;
      best.forEach((b, k) => { if (b && b.bi === i && (w < 0 || b.bs < best[w]!.bs)) w = k; });
      if (w >= 0) { out[w] = true; this.distractors[i] = as[w]!; }
    }
    return out;
  }

  /** A candidate that continues a known distractor better than it continues the patient's lock. Updates that distractor. */
  private isDistractor(a: Anchor, ignoreLock = false): boolean {
    const sp = this.anchor && !ignoreLock ? this.continuity(this.anchor, a) : null;
    let best = -1, bs = Infinity;
    this.distractors.forEach((_, i) => { const s = this.sameFigure(i, a); if (s !== null && s < bs) { bs = s; best = i; } });
    if (best < 0 || (sp !== null && sp <= bs)) return false;
    this.distractors[best] = a;
    return true;
  }

  private summary(f: PoseFrame): CandidateSummary {
    const a = this.describe(f);
    const v = [11, 12, 23, 24].map((i) => f.image[i]?.visibility ?? 0);
    const r = (x: number) => Math.round(x * 100) / 100;
    return a ? { x: r(a.x / (a.aspect || 1)), y: r(a.y), scale: r(a.scale), vis: r(v.reduce((s, x) => s + x, 0) / 4) } : { x: -1, y: -1, scale: 0, vis: r(v.reduce((s, x) => s + x, 0) / 4) };
  }

  private describe(f: PoseFrame): Anchor | null {
    if (!Number.isFinite(f.t) || !Number.isFinite(f.aspect) || f.aspect <= 0 ||
        f.image.length !== 33 || f.world.length !== 33) return null;
    // Nonfinite geometry must not enter smoothing, metric or drawing state.
    for (let i = 0; i < 33; i++) {
      const p = f.image[i], w = f.world[i];
      if (!p || !w || !Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.z) ||
          !Number.isFinite(w.x) || !Number.isFinite(w.y) || !Number.isFinite(w.z)) return null;
    }
    const visible = (i: number) => {
      const p = f.image[i] as (typeof f.image[number] & { presence?: number }) | undefined;
      return p && p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1 &&
        Number.isFinite(p.visibility ?? 1) && (p.visibility ?? 1) >= .2 &&
        Number.isFinite(p.presence ?? 1) && (p.presence ?? 1) >= .5 ? p : null;
    };
    if (this.anchorOn === "head-shoulders") {
      const n = visible(0), l = visible(11), r = visible(12);
      if (!n || !l || !r) return null;
      const mx = (l.x + r.x) / 2 * f.aspect, my = (l.y + r.y) / 2;
      const scale = Math.max(Math.hypot((l.x - r.x) * f.aspect, l.y - r.y), 2 * Math.hypot(n.x * f.aspect - mx, n.y - my));
      if (!Number.isFinite(scale) || scale < .025) return null;
      return { x: mx, y: my, scale, aspect: f.aspect, t: f.t };
    }
    const pairs = TORSO.flatMap(([s,h]) => {
      const shoulder = visible(s), hip = visible(h);
      return shoulder && hip ? [{ sx:shoulder.x*f.aspect, sy:shoulder.y,
        hx:hip.x*f.aspect, hy:hip.y }] : [];
    });
    // A side-on exercise may expose only one shoulder/hip pair.
    if (!pairs.length) return null;
    const mean = (key: "sx"|"sy"|"hx"|"hy") => pairs.reduce((n,p)=>n+p[key],0)/pairs.length;
    const sx=mean("sx"), sy=mean("sy"), hx=mean("hx"), hy=mean("hy");
    const scale=Math.hypot(sx-hx,sy-hy);
    if (!Number.isFinite(scale) || scale < .025) return null;
    const span = pairs.length === 2 ? Math.hypot(pairs[0]!.sx - pairs[1]!.sx, pairs[0]!.sy - pairs[1]!.sy) : 0;
    const base = {x:(sx+hx)/2,y:(sy+hy)/2,scale,aspect:f.aspect,t:f.t,
      ...(span >= SHAPE_SHOULDER_CHANGE * scale ? {span} : {})};
    if (!this.poseAware) return base;
    const clear = (i: number) => { const p = f.image[i]!; return p.x >= RELIABLE_MARGIN && p.x <= 1 - RELIABLE_MARGIN &&
      p.y >= RELIABLE_MARGIN && p.y <= 1 - RELIABLE_MARGIN && (p.visibility ?? 0) >= RELIABLE_VIS; };
    const w = f.world, mid = (a: number, b: number) => ({ x: (w[a]!.x + w[b]!.x) / 2, y: (w[a]!.y + w[b]!.y) / 2, z: (w[a]!.z + w[b]!.z) / 2 });
    const ws = mid(11, 12), wh = mid(23, 24);
    return { ...base, reliable: [11, 12, 23, 24].every(clear),
      worldTorso: Math.hypot(ws.x - wh.x, ws.y - wh.y, ws.z - wh.z), worldShoulders: Math.hypot(w[11]!.x - w[12]!.x, w[11]!.y - w[12]!.y, w[11]!.z - w[12]!.z) };
  }
}

