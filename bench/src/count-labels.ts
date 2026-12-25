/** Legacy count labels for exploratory replay. A disputed or non-comparable clip
 * can keep its historical count without contributing to an accuracy aggregate. */
export interface CountLabel {
  reps: number;
  note: string;
  reportOnly: boolean;
}

export function parseCountLabels(tsv: string): Map<string, CountLabel> {
  const labels = new Map<string, CountLabel>();
  for (const line of tsv.split(/\r?\n/)) {
    if (!line.trim() || line.trimStart().startsWith("#")) continue;
    const [id, raw, note = "", status = "scored", ...extra] = line.split("\t");
    const reps = Number(raw);
    if (!id?.trim() || labels.has(id) || !raw?.trim() || !Number.isSafeInteger(reps) || reps < 0 ||
        !["scored", "report-only"].includes(status) || extra.length ||
        (status === "report-only" && !note.trim())) {
      throw Error("Invalid or duplicate count label: " + line);
    }
    labels.set(id, { reps, note, reportOnly: status === "report-only" });
  }
  return labels;
}
