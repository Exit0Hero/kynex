/** Source-pose centres are proxies. Only an explicit full mask proves absence. */
export type Centre = [number, number];
export interface SourceFrame {
  patient: Centre | null;
  others: Centre[];
  absent?: boolean;
  covered?: boolean;
}

export function scoreSelection(source: SourceFrame, selected: Centre | null, aspect: number) {
  const patient = source.patient;
  const visible = !!patient && !source.absent && !source.covered;
  if (!selected) return { visible, who: "-" as const };
  if (source.absent) return { visible, who: "absent" as const };
  if (!visible || !patient) return { visible, who: "unknown" as const };
  const distance = (c: Centre) => Math.hypot((c[0] - selected[0]) * aspect, c[1] - selected[1]);
  const own = distance(patient);
  const other = Math.min(...source.others.map(distance));
  if (own === other) return { visible, who: "unknown" as const };
  return { visible, who: other < own ? "other" as const : "patient" as const };
}
