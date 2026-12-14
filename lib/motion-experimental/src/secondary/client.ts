/**
 * Persistent secondary-model client: the main-thread side of one secondary inference worker.
 *
 * Guarantees (each covered by test/secondary-client.test.ts):
 *   - a model is loaded once per worker and reused for every request; concurrent load() calls share one load;
 *   - at most ONE request in flight: infer() while busy returns null immediately (the image is released);
 *   - every request carries a unique id, the session number and the primary frame time it was taken at; replies with
 *     another id or session (after end()/begin()) are discarded;
 *   - a request that misses its timeout resolves { status: "timeout" }; the client stays busy until the worker
 *     answers late (that answer is discarded) or the hard limit passes, when the worker is terminated and recreated on
 *     the next load (a hung model must not block the session);
 *   - load failures resolve { ok: false } and never throw into the camera loop;
 *   - end() terminates the worker and releases everything; any pending request resolves { status: "ended" }.
 * The transport is abstract so the logic runs (and is tested) without a browser.
 */
import type { SecondaryKind } from "./orchestrator.ts";

export interface Releasable { close?: () => void }
/** Region of the source image to analyse, normalised 0-1 (may extend past the edges; outside is black). */
export interface Roi { x: number; y: number; width: number; height: number }

export type ToSecondary =
  | { type: "load"; kind: SecondaryKind; session: number; base: string; backend?: "webgl" | "wasm" | "cpu"; fault?: string }
  | { type: "infer"; kind: SecondaryKind; id: number; session: number; t: number; image: Releasable; roi?: Roi }
  | { type: "unload"; kind: SecondaryKind };

export type FromSecondary =
  | { type: "loaded"; kind: SecondaryKind; session: number; loadMs: number; backend: string }
  | { type: "load-error"; kind: SecondaryKind; session: number; message: string }
  | { type: "result"; kind: SecondaryKind; id: number; session: number; t: number; inferMs: number; width: number; height: number; keypoints: Float32Array; roi?: Roi }
  | { type: "infer-error"; kind: SecondaryKind; id: number; session: number; message: string };

export interface SecondaryTransport {
  post(msg: ToSecondary, transfer?: unknown[]): void;
  onMessage(cb: (msg: FromSecondary) => void): void;
  /** Worker script crashed or failed to start. */
  onFailure?(cb: (message: string) => void): void;
  terminate(): void;
}

export type InferOutcome =
  | { status: "ok"; kind: SecondaryKind; t: number; inferMs: number; width: number; height: number; keypoints: Float32Array; roi?: Roi }
  | { status: "timeout" | "error" | "ended" | "not-loaded"; message?: string };

export interface ClientOptions {
  /** Base URL of the app's static files. */
  base?: string;
  /** TEST ONLY (development builds): injected worker fault, "crash-after:N" | "delay:MS" | "fail-load". */
  fault?: string;
  /** Preferred TF.js backend; the worker falls back webgl -> wasm -> cpu. */
  backend?: "webgl" | "wasm" | "cpu";
  timeoutMs?: number;
  hardTimeoutMs?: number;
  loadTimeoutMs?: number;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (h: unknown) => void;
}

interface Pending { id: number; resolve: (o: InferOutcome) => void; timer: unknown; hard: unknown; timedOut: boolean }

export class SecondaryClient {
  private readonly makeTransport: () => SecondaryTransport;
  private readonly o: Required<Omit<ClientOptions, "setTimer" | "clearTimer" | "backend" | "fault">> & { backend?: ClientOptions["backend"]; fault?: string };
  private readonly setTimer: (fn: () => void, ms: number) => unknown;
  private readonly clearTimer: (h: unknown) => void;
  private transport: SecondaryTransport | null = null;
  private session = 0;
  private nextId = 1;
  private pending: Pending | null = null;
  private readonly ready = new Set<SecondaryKind>();
  private loads = new Map<SecondaryKind, Promise<{ ok: boolean; message?: string }>>();
  private loadWaiters = new Map<SecondaryKind, (r: { ok: boolean; message?: string; loadMs?: number; backend?: string }) => void>();
  /** Diagnostics. */
  readonly stats = { requests: 0, results: 0, timeouts: 0, errors: 0, busyRejects: 0, lateDiscarded: 0, foreignDiscarded: 0, restarts: 0 };
  backend: string | null = null;
  loadMs: number | null = null;

  constructor(makeTransport: () => SecondaryTransport, opts: ClientOptions = {}) {
    this.makeTransport = makeTransport;
    this.o = { ...(opts.backend ? { backend: opts.backend } : {}), ...(opts.fault ? { fault: opts.fault } : {}), base: opts.base ?? "", timeoutMs: opts.timeoutMs ?? 400, hardTimeoutMs: opts.hardTimeoutMs ?? 3000, loadTimeoutMs: opts.loadTimeoutMs ?? 20000 };
    this.setTimer = opts.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
    this.clearTimer = opts.clearTimer ?? ((h) => clearTimeout(h as ReturnType<typeof setTimeout>));
  }

  get busy(): boolean { return this.pending !== null; }
  isReady(kind: SecondaryKind): boolean { return this.ready.has(kind); }
  get sessionId(): number { return this.session; }

  /** Starts a session (call when the camera starts). Ends any previous one. */
  begin(): number {
    this.end();
    return ++this.session;
  }

  private ensure(): SecondaryTransport {
    if (this.transport) return this.transport;
    const tr = this.makeTransport();
    this.transport = tr;
    tr.onMessage((m) => { if (this.transport === tr) this.receive(m); });
    tr.onFailure?.((message) => { if (this.transport === tr) this.crash(message); });
    return tr;
  }

  load(kind: SecondaryKind): Promise<{ ok: boolean; message?: string }> {
    const existing = this.loads.get(kind);
    if (existing) return existing;
    const session = this.session;
    let tr: SecondaryTransport;
    try { tr = this.ensure(); } catch (e) { return Promise.resolve({ ok: false, message: e instanceof Error ? e.message : String(e) }); }
    const p = new Promise<{ ok: boolean; message?: string }>((resolve) => {
      const timer = this.setTimer(() => done({ ok: false, message: "model load timed out" }), this.o.loadTimeoutMs);
      const done = (r: { ok: boolean; message?: string; loadMs?: number; backend?: string }) => {
        if (this.loadWaiters.get(kind) !== done) return;
        this.loadWaiters.delete(kind);
        this.clearTimer(timer);
        if (!r.ok) this.loads.delete(kind); // a later session may retry
        else { this.ready.add(kind); this.loadMs = r.loadMs ?? null; this.backend = r.backend ?? null; }
        resolve({ ok: r.ok, ...(r.message ? { message: r.message } : {}) });
      };
      this.loadWaiters.set(kind, done);
      try { tr.post({ type: "load", kind, session, base: this.o.base, ...(this.o.backend ? { backend: this.o.backend } : {}), ...(this.o.fault ? { fault: this.o.fault } : {}) }); } catch (e) { done({ ok: false, message: e instanceof Error ? e.message : String(e) }); }
    });
    this.loads.set(kind, p);
    return p;
  }

  /**
   * One inference of `kind` on `image` (taken at primary frame time t). Null when busy (the image is released).
   * The image is transferred to the worker, which releases it.
   */
  infer(kind: SecondaryKind, t: number, image: Releasable, roi?: Roi): Promise<InferOutcome> | null {
    if (this.pending) { this.stats.busyRejects++; image.close?.(); return null; }
    if (!this.transport || !this.ready.has(kind)) { image.close?.(); return Promise.resolve({ status: "not-loaded" }); }
    const id = this.nextId++;
    this.stats.requests++;
    const tr = this.transport;
    return new Promise<InferOutcome>((resolve) => {
      const pending: Pending = { id, resolve, timer: null, hard: null, timedOut: false };
      pending.timer = this.setTimer(() => {
        if (this.pending !== pending || pending.timedOut) return;
        pending.timedOut = true;
        this.stats.timeouts++;
        resolve({ status: "timeout" });
      }, this.o.timeoutMs);
      pending.hard = this.setTimer(() => {
        if (this.pending !== pending) return;
        // Hung worker: terminate it; the next load() creates a fresh one.
        this.stats.restarts++;
        this.pending = null;
        this.killTransport();
      }, this.o.hardTimeoutMs);
      this.pending = pending;
      try { tr.post({ type: "infer", kind, id, session: this.session, t, image, ...(roi ? { roi } : {}) }, [image]); }
      catch (e) { this.finish(pending); this.stats.errors++; image.close?.(); resolve({ status: "error", message: e instanceof Error ? e.message : String(e) }); }
    });
  }

  private finish(p: Pending) {
    this.clearTimer(p.timer);
    this.clearTimer(p.hard);
    if (this.pending === p) this.pending = null;
  }

  private receive(m: FromSecondary) {
    if (m.type === "loaded" || m.type === "load-error") {
      if (m.session !== this.session) { this.stats.foreignDiscarded++; return; }
      this.loadWaiters.get(m.kind)?.(m.type === "loaded" ? { ok: true, loadMs: m.loadMs, backend: m.backend } : { ok: false, message: m.message });
      return;
    }
    const p = this.pending;
    if (!p || m.id !== p.id || m.session !== this.session) { this.stats.foreignDiscarded++; return; }
    this.finish(p);
    if (p.timedOut) { this.stats.lateDiscarded++; return; }
    if (m.type === "result") {
      this.stats.results++;
      p.resolve({ status: "ok", kind: m.kind, t: m.t, inferMs: m.inferMs, width: m.width, height: m.height, keypoints: m.keypoints, ...(m.roi ? { roi: m.roi } : {}) });
    } else {
      this.stats.errors++;
      p.resolve({ status: "error", message: m.message });
    }
  }

  /** The worker died: settle everything as failed; the next load() starts a new worker. */
  private crash(message: string) {
    const p = this.pending;
    if (p) { this.finish(p); this.stats.errors++; if (!p.timedOut) p.resolve({ status: "error", message }); }
    this.pending = null;
    for (const w of [...this.loadWaiters.values()]) w({ ok: false, message });
    this.killTransport();
  }

  private killTransport() {
    const tr = this.transport;
    this.transport = null;
    this.loads.clear();
    this.ready.clear();
    for (const w of [...this.loadWaiters.values()]) w({ ok: false, message: "worker terminated" });
    this.loadWaiters.clear();
    try { tr?.terminate(); } catch { /* already gone */ }
  }

  /** Releases a model the orchestrator unloaded (memory cap). */
  unload(kind: SecondaryKind): void {
    this.ready.delete(kind);
    if (!this.loads.delete(kind)) return;
    try { this.transport?.post({ type: "unload", kind }); } catch { /* worker gone */ }
  }

  /** Ends the session: terminates the worker, releases models, settles any pending request. */
  end(): void {
    const p = this.pending;
    if (p) { this.finish(p); if (!p.timedOut) p.resolve({ status: "ended" }); }
    this.pending = null;
    this.killTransport();
  }
}
