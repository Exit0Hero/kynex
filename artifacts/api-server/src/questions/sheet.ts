/**
 * Reads the Questions sheet (exported as CSV) and checks every row before anything is published.
 * Pure functions, so the checks can be tested without a database.
 *
 * The sheet's rules are the ones written on its "How to edit" tab. A row that breaks one of them
 * stops the whole import, and the report says which row and column.
 */

/** Columns the sheet must have, in any order. */
export const REQUIRED_COLUMNS = [
  "ID",
  "Order",
  "Chapter no",
  "Chapter",
  "Screen (F3 group)",
  "Question (what Kynex says)",
  "Answer type",
  "Options (separated by |)",
  "Min",
  "Max",
  "Unit",
  "Required",
  "Show only if",
  "Safety action",
  "Re-ask every",
  "Note for physio / team",
  "Active",
] as const;

/** Answer types the app knows how to show. A new type needs app work, so it is refused here. */
export const ANSWER_TYPES = [
  "Single choice",
  "Single choice (cards)",
  "Single choice (5-point)",
  "Multiple choice",
  "Yes / No toggle",
  "Slider 0-10",
  "Body map",
  "Number: age",
  "Number: height",
  "Number: weight",
  "Steps: link app or type",
  "Goal picker",
  "Text x3, each rated 0-10",
  "Time of day",
] as const;

/** Answer types that need a list of options on the sheet. */
const NEEDS_OPTIONS = new Set<string>([
  "Single choice",
  "Single choice (cards)",
  "Single choice (5-point)",
  "Multiple choice",
  "Yes / No toggle",
  "Goal picker",
  "Time of day",
  "Steps: link app or type",
]);

/** Answer types that need a minimum and maximum. */
const NEEDS_RANGE = new Set<string>(["Slider 0-10", "Number: age", "Number: height", "Number: weight", "Steps: link app or type"]);

/** "Show only if" conditions the app can evaluate. Anything else is refused until the app supports it. */
export const SHOW_ONLY_IF = [
  "",
  "Main area is back or neck",
  "Gender = Female and age 16-50",
  "Gender = Female and age over 45",
  "Gender = Female and main area is back",
  "Gender = Female",
  "Gender = Female and has children",
  "Worst pain is 7 or more",
] as const;

/** Safety actions the app can act on. Each one stops or flags the questionnaire in a known way. */
export const SAFETY_ACTIONS = [
  "",
  "Yes: stop, urgent call from physio",
  "Yes: physio reviews before exercise",
  "Yes: show call 112 now",
  "In both legs' or 'Around my private parts': safety alert",
] as const;

/** How often a question is asked again. */
export const REASK_OPTIONS = ["", "4 weeks"] as const;

export interface SheetError {
  /** The sheet row number (row 1 is the header). */
  row: number;
  column: string;
  message: string;
}

export interface SheetQuestion {
  questionId: string;
  sortOrder: number;
  chapterNo: number;
  chapter: string;
  screen: number;
  prompt: string;
  answerType: string;
  options: string[];
  minValue: number | null;
  maxValue: number | null;
  unit: string;
  required: boolean;
  showOnlyIf: string;
  safetyAction: string;
  reaskEvery: string;
  note: string;
  active: boolean;
}

export type SheetResult = { ok: true; questions: SheetQuestion[]; activeCount: number } | { ok: false; errors: SheetError[] };

/** Splits CSV text into rows of cells. Handles quotes, commas and line breaks inside quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        quoted = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }
  if (cell !== "" || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  // Drop fully empty lines (trailing newlines, blank rows left in the sheet).
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

const isYesNo = (v: string) => v === "Yes" || v === "No";

/** Checks the whole sheet. Returns the questions, or every error found (so one import shows them all). */
export function checkSheet(csvText: string): SheetResult {
  const rows = parseCsv(csvText);
  const errors: SheetError[] = [];
  if (rows.length < 2) {
    return { ok: false, errors: [{ row: 1, column: "", message: "The sheet has no questions under the header row." }] };
  }

  const header = rows[0]!.map((h) => h.trim());
  const col = (name: string) => header.indexOf(name);
  const missing = REQUIRED_COLUMNS.filter((c) => col(c) === -1);
  if (missing.length > 0) {
    return {
      ok: false,
      errors: [{ row: 1, column: missing.join(", "), message: "These columns are missing from the sheet header." }],
    };
  }

  const seen = new Map<string, number>();
  const orders = new Map<number, number>();
  const questions: SheetQuestion[] = [];

  rows.slice(1).forEach((cells, index) => {
    const row = index + 2;
    const get = (name: string) => (cells[col(name)] ?? "").trim();
    const fail = (column: string, message: string) => errors.push({ row, column, message });

    const questionId = get("ID");
    if (!/^\d+\.\d+$/.test(questionId)) fail("ID", `"${questionId}" should look like 2.10. Format the cell as text.`);
    else if (seen.has(questionId)) fail("ID", `"${questionId}" is already used on row ${seen.get(questionId)}.`);
    else seen.set(questionId, row);

    const order = toInt(get("Order"));
    if (order === undefined || order < 1) fail("Order", "Order must be a whole number from 1.");
    else if (orders.has(order)) fail("Order", `Order ${order} is already used on row ${orders.get(order)}.`);
    else orders.set(order, row);

    const chapterNo = toInt(get("Chapter no"));
    if (chapterNo === undefined || chapterNo < 1) fail("Chapter no", "Chapter number must be a whole number from 1.");
    const chapter = get("Chapter");
    if (!chapter) fail("Chapter", "Every question needs a chapter name.");

    const screen = toInt(get("Screen (F3 group)"));
    if (screen === undefined || screen < 1) fail("Screen (F3 group)", "Screen number must be a whole number from 1.");

    const prompt = get("Question (what Kynex says)");
    if (!prompt) fail("Question (what Kynex says)", "Every question needs the words Kynex says.");
    if (prompt.length > 300) fail("Question (what Kynex says)", "Keep the question under 300 characters.");

    const answerType = get("Answer type");
    if (!(ANSWER_TYPES as readonly string[]).includes(answerType)) {
      fail("Answer type", `"${answerType}" isn't an answer type the app knows. Pick one from the drop-down.`);
    }

    const optionsText = get("Options (separated by |)");
    const options = optionsText ? optionsText.split("|").map((o) => o.trim()).filter(Boolean) : [];
    const dynamicOptions = optionsText.startsWith("Areas picked in ");
    if (NEEDS_OPTIONS.has(answerType) && options.length === 0 && !dynamicOptions) {
      fail("Options (separated by |)", `"${answerType}" needs its options, separated by |.`);
    }

    const minValue = toInt(get("Min"));
    const maxValue = toInt(get("Max"));
    if (NEEDS_RANGE.has(answerType)) {
      if (minValue === undefined || maxValue === undefined) fail("Min", `"${answerType}" needs a Min and a Max.`);
      else if (minValue >= maxValue) fail("Min", "Min must be less than Max.");
    }

    const required = get("Required");
    if (!isYesNo(required)) fail("Required", "Required must be Yes or No.");

    const active = get("Active");
    if (!isYesNo(active)) fail("Active", "Active must be Yes or No.");

    const showOnlyIf = get("Show only if");
    if (!(SHOW_ONLY_IF as readonly string[]).includes(showOnlyIf)) {
      fail("Show only if", `"${showOnlyIf}" isn't a condition the app can check yet.`);
    }

    const safetyAction = get("Safety action");
    if (!(SAFETY_ACTIONS as readonly string[]).includes(safetyAction)) {
      fail("Safety action", `"${safetyAction}" isn't a safety action the app knows.`);
    }

    const reaskEvery = get("Re-ask every");
    if (!(REASK_OPTIONS as readonly string[]).includes(reaskEvery)) fail("Re-ask every", "Re-ask every must be blank or 4 weeks.");

    questions.push({
      questionId,
      sortOrder: order ?? 0,
      chapterNo: chapterNo ?? 0,
      chapter,
      screen: screen ?? 0,
      prompt,
      answerType,
      options,
      minValue: minValue ?? null,
      maxValue: maxValue ?? null,
      unit: get("Unit"),
      required: required === "Yes",
      showOnlyIf,
      safetyAction,
      reaskEvery,
      note: get("Note for physio / team"),
      active: active === "Yes",
    });
  });

  const activeCount = questions.filter((q) => q.active).length;
  if (activeCount === 0) errors.push({ row: 1, column: "Active", message: "At least one question must be Active = Yes." });
  if (errors.length > 0) return { ok: false, errors };
  questions.sort((a, b) => a.sortOrder - b.sortOrder);
  return { ok: true, questions, activeCount };
}

/** A whole number, or undefined if the cell isn't one. */
function toInt(v: string): number | undefined {
  if (!/^-?\d+$/.test(v.trim())) return undefined;
  return Number(v.trim());
}
