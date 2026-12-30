import type { ReportExercise } from "@kynex/api-client-react";
import { findExercise } from "@kynex/motion";
import { assessment, type MovementEpisode } from "@kynex/motion-experimental";
import { useCallback, useMemo, useState } from "react";
import { angleSeries, jointsFor, labelsAt, seenStats, VISIBILITY_WORDS, type JointKey, type LabelSide, type SeriesPoint } from "../lib/joint-angles.ts";
import type { SavedEpisode, SavedMeasurement } from "../lib/measurement-report.ts";
import type { DecodedTrack } from "../lib/track.ts";
import { FigurePlayer, type Mark } from "./Figure.tsx";
import { Badge, Tabs } from "./ui.tsx";

/**
 * Report mockup v2 (approved by the project head, 31 Dec 2026): exercise detail with the replay and joint angles beside
 * the figure, the angle graph (tap to jump the replay), the exercise's form checks, and each measured movement with how
 * clearly the camera saw it. Shown only when the session saved the Sprint 3 measurement block, which needs the
 * `measurementEpisodes` test switch (off for everyone), so regular patients never see it.
 *
 * Every number is an engineering estimate, not clinically checked. Movements the camera did not clearly see are shown
 * as "not used" and are never part of the range or any comparison; hidden joints are never given a number. No target
 * band, score or judgement: the only band is the measurement's own uncertainty.
 */
type Tab = "replay" | "angles" | "moves";

export function MeasurementDetail({ e, m, track, marks }: { e: ReportExercise; m: SavedMeasurement; track: DecodedTrack; marks: Mark[] }) {
  const slug = e.exercise.slug;
  const [tab, setTab] = useState<Tab>("replay");
  const [t, setT] = useState(0);
  const [seek, setSeek] = useState<{ ms: number; n: number } | undefined>(undefined);
  const jump = useCallback((ms: number) => setSeek((s) => ({ ms, n: (s?.n ?? 0) + 1 })), []);
  const joints = useMemo(() => jointsFor(slug), [slug]);
  const [pick, setPick] = useState(0);
  const chosen = joints[Math.min(pick, joints.length - 1)]!;
  const eps = m.episodes;

  const { summaries, counts } = useMemo(() => {
    const { trials } = assessment.trialsFromEpisodes(eps as unknown as MovementEpisode[]);
    const measured = eps.filter((x) => x.status === "measured");
    return {
      summaries: assessment.summarise(slug, e.target.unit ?? "deg", trials, null),
      counts: { measured: measured.length, used: measured.filter((x) => x.reliable).length, unclear: measured.filter((x) => !x.reliable).length, notMeasured: eps.length - measured.length },
    };
  }, [eps, slug, e.target.unit]);
  const bandOf = (side: SavedEpisode["side"]) => {
    const s = summaries.find((x) => x.side === side);
    return s ? Math.ceil(s.uncertainty * 2) / 2 : null;
  };
  const unit = e.target.unit === "deg" || !e.target.unit ? "°" : ` ${e.target.unit}`;

  const labels = useMemo(() => labelsAt(track, eps, slug, t), [track, eps, slug, t]);
  const replay = (
    <FigurePlayer
      track={track}
      marks={marks}
      autoPlay={false}
      compact
      frameStep
      seek={seek}
      onTime={setT}
      overlay={<AngleTags labels={labels} />}
    />
  );
  const graph = (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Which angle the graph shows">
        {joints.map((j, i) => (
          <button
            key={`${j.key}-${j.side}`}
            type="button"
            aria-pressed={i === pick}
            onClick={() => setPick(i)}
            className={`rounded-full border px-3 py-1 text-xs font-semibold ${i === pick ? "border-brand-700 bg-brand-700 text-white" : "border-line bg-white text-ink-soft"}`}
          >
            {jointName(j.key, j.side)}
          </button>
        ))}
      </div>
      <AngleGraph track={track} eps={eps} jkey={chosen.key} side={chosen.side} t={t} onSeek={jump} label={jointName(chosen.key, chosen.side)} />
    </div>
  );
  const checks = <FormChecks e={e} marks={marks} onSeek={jump} />;
  const moves = <Movements eps={eps} bandOf={bandOf} unit={unit} onSeek={jump} />;

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-line p-3" data-measurement-detail>
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        {summaries.filter((s) => s.activeRange).map((s) => (
          <p key={String(s.side)} className="text-sm">
            <span className="text-ink-soft">{s.side ? `${s.side === "left" ? "Left" : "Right"} range today ` : "Range today "}</span>
            <b className="text-xl tabular-nums">{Math.round(s.activeRange!.median)}{unit}</b>
            <span className="text-ink-soft"> ± {Math.ceil(s.uncertainty * 2) / 2}</span>
          </p>
        ))}
        <Badge tone="plain">Engineering estimate, not clinically checked</Badge>
      </div>
      <p className="text-xs text-ink-soft">
        {counts.measured} movements measured, {counts.used} used{counts.unclear ? `, ${counts.unclear} not clearly seen (not used)` : ""}
        {counts.notMeasured ? `, ${counts.notMeasured} too short or not measurable` : ""}. Your baseline and weekly comparison will show here once a baseline is set.
      </p>
      <Tabs<Tab>
        value={tab}
        onChange={setTab}
        options={[
          { key: "replay", label: "Replay" },
          { key: "angles", label: "Joint angles" },
          { key: "moves", label: "Each movement" },
        ]}
      />
      {tab === "replay" && (
        <>
          <div className="grid gap-3 lg:grid-cols-2">
            {replay}
            {graph}
          </div>
          <div className="hidden gap-3 lg:grid lg:grid-cols-2">
            {checks}
            {moves}
          </div>
        </>
      )}
      {tab === "angles" && (
        <div className="grid gap-3 lg:grid-cols-2">
          {graph}
          <ul className="flex flex-col gap-1 text-sm">
            {labels.map((l) => (
              <li key={`${l.key}-${l.side}`} className="flex justify-between border-b border-line/60 py-1">
                <span>{l.name}</span>
                <span className={l.state === "seen" ? "tabular-nums" : "text-ink-faint"}>{l.value === null ? l.word : `${l.value}° ${l.word}`}</span>
              </li>
            ))}
            <li className="pt-1 text-xs text-ink-soft">At {(t / 1000).toFixed(1)} s. Angles come from the replay figure and are approximate.</li>
          </ul>
        </div>
      )}
      {tab === "moves" && (
        <div className="grid gap-3 lg:grid-cols-2">
          {moves}
          {checks}
        </div>
      )}
      <p className="text-xs text-ink-soft">
        Engineering estimates from the camera, not clinically checked. Joints the camera did not clearly see are never given a
        number, and those movements are not used in your range or in any comparison. Ranges are measured from where each
        movement started. The video, if any, stays on your phone.
      </p>
    </div>
  );
}

const jointName = (key: JointKey, side: LabelSide) =>
  key === "trunk" ? "Trunk lean" : `${side === "left" ? "Left" : "Right"} ${key}`;

function AngleTags({ labels }: { labels: ReturnType<typeof labelsAt> }) {
  // Facing the camera, the person's left side is on the right of the picture.
  const col = (xs: typeof labels, side: "left" | "right") => (
    <div className={`pointer-events-none absolute top-3 flex flex-col gap-1.5 ${side === "left" ? "right-2 items-end" : "left-2"}`}>
      {xs.map((l) => (
        <div key={`${l.key}-${l.side}`} className="rounded-lg border border-line bg-white/90 px-2 py-0.5 text-[10.5px] leading-tight shadow-soft" data-angle-tag={l.state}>
          <span className="block uppercase tracking-wide text-ink-soft" style={{ fontSize: "9.5px" }}>{l.name}</span>
          {l.value === null ? <span className="text-ink-faint">{l.word === "not seen" ? "– not seen" : "–"}</span> : <><b className="text-base tabular-nums">{l.value}°</b> <span className="text-ink-soft">{l.word}</span></>}
        </div>
      ))}
    </div>
  );
  return (
    <>
      {col(labels.filter((l) => l.side !== "left"), "right")}
      {col(labels.filter((l) => l.side === "left"), "left")}
    </>
  );
}

function AngleGraph({ track, eps, jkey, side, t, onSeek, label }: { track: DecodedTrack; eps: readonly SavedEpisode[]; jkey: JointKey; side: LabelSide; t: number; onSeek: (ms: number) => void; label: string }) {
  const runs = useMemo(() => angleSeries(track, eps, jkey, side), [track, eps, jkey, side]);
  const st = useMemo(() => seenStats(runs), [runs]);
  const total = Math.max(1, (track.frames / track.fps) * 1000);
  const W = 420, H = 190, L = 34, R = 10, T = 14, B = 22;
  const vals = runs.flat().map((p) => p.value);
  const lo = vals.length ? Math.floor(Math.min(...vals) / 10) * 10 : 0;
  const hi = vals.length ? Math.max(lo + 20, Math.ceil(Math.max(...vals) / 10) * 10) : 90;
  const x = (ms: number) => L + (ms / total) * (W - L - R);
  const y = (v: number) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  const path = (r: SeriesPoint[]) => r.map((p, i) => `${i ? "L" : "M"}${x(p.ms).toFixed(1)} ${y(p.value).toFixed(1)}`).join(" ");
  return (
    <div className="flex flex-col gap-1">
      <p className="text-sm text-ink-soft">
        {label} {st ? <>· max <b className="text-ink">{Math.round(st.max)}°</b> · average peak {Math.round(st.avg)}°</> : "· not clearly seen in this session"}
      </p>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="max-h-64 w-full cursor-pointer"
        role="img"
        aria-label={`${label} angle over the session${st ? `, maximum ${Math.round(st.max)} degrees` : ""}. Tap to jump the replay.`}
        onClick={(ev) => {
          const r = (ev.currentTarget as SVGSVGElement).getBoundingClientRect();
          const px = ((ev.clientX - r.left) / r.width) * W;
          onSeek(Math.max(0, Math.min(total, ((px - L) / (W - L - R)) * total)));
        }}
      >
        <line x1={L} y1={H - B} x2={W - R} y2={H - B} stroke="#cfd7e3" />
        <line x1={L} y1={T} x2={L} y2={H - B} stroke="#cfd7e3" />
        {[lo, (lo + hi) / 2, hi].map((v) => (
          <text key={v} x={2} y={y(v) + 4} fontSize="11" fill="#566170">{Math.round(v)}°</text>
        ))}
        {st && (
          <>
            <line x1={L} y1={y(st.avg)} x2={W - R} y2={y(st.avg)} stroke="#566170" strokeDasharray="2 4" />
            <text x={L + 2} y={y(st.avg) - 4} fontSize="10.5" fill="#566170">average peak {Math.round(st.avg)}°</text>
          </>
        )}
        {runs.map((r, i) => (
          <path key={i} d={path(r)} fill="none" stroke={r[0]!.reliable ? "#28405d" : "#b9c2cf"} strokeWidth={2.5} strokeDasharray={r[0]!.reliable ? undefined : "5 4"} />
        ))}
        {st && (
          <>
            <circle cx={x(st.maxMs)} cy={y(st.max)} r={4} fill="#2f7d51" />
            <text x={Math.min(W - 60, x(st.maxMs) - 20)} y={Math.max(11, y(st.max) - 8)} fontSize="11" fill="#2f7d51">max {Math.round(st.max)}°</text>
          </>
        )}
        <line x1={x(t)} y1={T} x2={x(t)} y2={H - B} stroke="#f48020" strokeWidth={2} />
      </svg>
      <p className="text-xs text-ink-soft">Tap the graph to jump the replay to that moment. Dashed grey: joint partly hidden, not used. Gaps: between movements.</p>
    </div>
  );
}

function FormChecks({ e, marks, onSeek }: { e: ReportExercise; marks: Mark[]; onSeek: (ms: number) => void }) {
  const def = findExercise(e.exercise.slug);
  const faults = def?.faults ?? [];
  if (!faults.length || !e.reps.length) return null;
  const n = e.reps.length;
  return (
    <div className="flex flex-col gap-1">
      <p className="text-sm font-semibold">Form checks for this exercise</p>
      <table className="w-full text-left text-sm">
        <tbody>
          {faults.map((f) => {
            const hit = e.reps.map((r, i) => ({ r, i })).filter(({ r }) => r.faults.includes(f.id));
            const unjudged = e.reps.filter((r) => r.analysis?.formChecks?.[f.id] === "not-assessed").length;
            const first = hit[0] ? marks[hit[0].i] : undefined;
            return (
              <tr key={f.id} className="border-t border-line/60 align-top">
                <td className="py-1 pr-2">{f.message.en}</td>
                <td className="py-1 pr-2 text-ink-soft">
                  {hit.length ? `seen in ${hit.length} of ${n}` : `not seen in ${n - unjudged} checked`}
                  {unjudged ? `; not clearly visible in ${unjudged}` : ""}
                </td>
                <td className="py-1 text-right">
                  {first && (
                    <button type="button" className="text-xs font-semibold text-brand-700 underline" onClick={() => onSeek(first.startMs)}>
                      Show in replay ›
                    </button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="text-xs text-ink-soft">Plain facts only; your physio decides what they mean.</p>
    </div>
  );
}

function Movements({ eps, bandOf, unit, onSeek }: { eps: readonly SavedEpisode[]; bandOf: (s: SavedEpisode["side"]) => number | null; unit: string; onSeek: (ms: number) => void }) {
  if (!eps.length) return <p className="text-sm text-ink-soft">No movement was measured.</p>;
  return (
    <div className="flex flex-col gap-1 overflow-x-auto">
      <p className="text-sm font-semibold">Each movement</p>
      <table className="w-full text-left text-sm tabular-nums">
        <thead className="text-xs text-ink-soft">
          <tr><th className="pr-2">#</th><th className="pr-2">Side</th><th className="pr-2">Range</th><th className="pr-2">Band</th><th className="pr-2">Camera could see</th><th>Used</th></tr>
        </thead>
        <tbody>
          {eps.map((x, i) => {
            const used = x.status === "measured" && x.reliable && x.activeRange !== null;
            const band = bandOf(x.side);
            return (
              <tr key={i} className={`cursor-pointer border-t border-line/60 align-top ${used ? "" : "text-ink-faint"}`} onClick={() => onSeek(x.peakMs)} title={x.exclusions[0] ?? x.reason ?? ""}>
                <td className="py-1 pr-2">{i + 1}</td>
                <td className="py-1 pr-2">{x.side}</td>
                <td className="py-1 pr-2">{used ? `${Math.round(x.activeRange!)}${unit}` : "–"}</td>
                <td className="whitespace-nowrap py-1 pr-2">{used && band !== null ? `± ${band}` : "–"}</td>
                <td className="py-1 pr-2">
                  {x.status === "measured" ? <Badge tone={x.visibility === "fully-seen" ? "good" : "warn"}>{VISIBILITY_WORDS[x.visibility]}</Badge> : <span>{(x.reason ?? "not measured").replace(/-/g, " ")}</span>}
                </td>
                <td className="py-1">{used ? "Yes" : "No"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="text-xs text-ink-soft">Tap a row to see it in the replay. Hidden joints are never filled in.</p>
    </div>
  );
}
