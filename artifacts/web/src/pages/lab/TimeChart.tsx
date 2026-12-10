/** Movement Lab time-series chart (SVG): proxies over time, gaps where unavailable, optional playback cursor. */
export interface TimeSeries { name: string; color: string; points: [number, number | null][] }

export function TimeChart({ series, cursor, height = 160, unit = "°", windowMs }: { series: TimeSeries[]; cursor?: number; height?: number; unit?: string; windowMs?: [number, number] }) {
  const W = 640, H = height, pad = { l: 40, r: 10, t: 10, b: 22 };
  const all = series.flatMap((s) => s.points);
  const xs = all.map((p) => p[0]);
  const vs = all.map((p) => p[1]).filter((v): v is number => v !== null && Number.isFinite(v));
  if (!xs.length) return <p className="text-sm text-ink-soft">No data yet.</p>;
  const x0 = windowMs?.[0] ?? Math.min(...xs), x1 = Math.max(windowMs?.[1] ?? Math.max(...xs), x0 + 1);
  let y0 = vs.length ? Math.min(...vs) : 0, y1 = vs.length ? Math.max(...vs) : 1;
  if (y1 - y0 < 10) { const m = (y0 + y1) / 2; y0 = m - 5; y1 = m + 5; }
  const X = (t: number) => pad.l + ((t - x0) / (x1 - x0)) * (W - pad.l - pad.r);
  const Y = (v: number) => pad.t + (1 - (v - y0) / (y1 - y0)) * (H - pad.t - pad.b);
  const path = (pts: [number, number | null][]) => {
    let d = "", pen = false;
    for (const [t, v] of pts) { if (t < x0 || t > x1) continue; if (v === null || !Number.isFinite(v)) { pen = false; continue; } d += `${pen ? "L" : "M"}${X(t).toFixed(1)},${Y(v).toFixed(1)}`; pen = true; }
    return d;
  };
  const ticks = [y0, (y0 + y1) / 2, y1];
  return (
    <figure className="w-full">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`Chart of ${series.map((s) => s.name).join(", ")} over time`}>
        {ticks.map((v) => <g key={v}><line x1={pad.l} x2={W - pad.r} y1={Y(v)} y2={Y(v)} stroke="#e5eaf0" /><text x={pad.l - 6} y={Y(v) + 4} textAnchor="end" fontSize="11" fill="#5b6b7a">{Math.round(v)}{unit}</text></g>)}
        <text x={pad.l} y={H - 6} fontSize="11" fill="#5b6b7a">{(x0 / 1000).toFixed(1)} s</text>
        <text x={W - pad.r} y={H - 6} fontSize="11" fill="#5b6b7a" textAnchor="end">{(x1 / 1000).toFixed(1)} s</text>
        {series.map((s) => <path key={s.name} d={path(s.points)} fill="none" stroke={s.color} strokeWidth={2} />)}
        {cursor !== undefined && cursor >= x0 && cursor <= x1 && <line x1={X(cursor)} x2={X(cursor)} y1={pad.t} y2={H - pad.b} stroke="#d96a1c" strokeWidth={1.5} />}
      </svg>
      <figcaption className="flex flex-wrap gap-3 text-xs text-ink-soft">
        {series.map((s) => <span key={s.name} className="inline-flex items-center gap-1"><span className="inline-block h-2 w-3 rounded" style={{ background: s.color }} />{s.name}</span>)}
        <span>Gaps = not available on those frames (never filled in).</span>
      </figcaption>
    </figure>
  );
}
