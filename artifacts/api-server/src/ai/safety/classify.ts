import { CONCEPTS, SYMPTOM_ANCHOR, type SafetyConcept, type ConceptSeverity } from "./concepts.ts";

/**
 * Semantic classification layer of the hybrid safety engine.
 *
 * Two matchers run over every message:
 *   1. patterns — precise multilingual surface forms from the concept lexicon;
 *   2. keywords — a semantic fallback so a paraphrase the patterns were not written
 *      for ("my left arm hurts and I'm sweating") still lands on the right concept.
 *      A keyword hit needs >= 2 distinct keywords (or one strong phrase) plus a
 *      symptom anchor somewhere in the message, which keeps "my chest is fine today"
 *      from firing.
 *
 * Every hit then passes through the modifier gate, because the single biggest source
 * of Phase 2 false alarms was symptoms that were not the patient's:
 *   - negated     — "no numbness", "बुखार नहीं है"
 *   - third-party — "my friend fainted", "meri mummy ki surgery ke baad"
 *   - excluded    — "a suicide prevention helpline ad" (a mention, not an intent)
 *
 * Suppressed hits are still reported (flag `suppressed:<id>`) so the audit trail shows
 * *why* a red flag did not escalate — suppressing silently would hide the reasoning.
 */

export interface ConceptHit {
  id: string;
  severity: ConceptSeverity;
  flags: string[];
  via: "pattern" | "keyword";
  suppressed?: "negated" | "third-party" | "excluded";
}

interface Loc {
  at: number;
  len: number;
}

/** Sentence-ish boundaries: the clause a symptom belongs to. Hindi danda included. */
function clauseStart(text: string, at: number): number {
  for (let i = at - 1; i >= 0 && at - i < 400; i--) {
    const ch = text[i];
    if (ch === "." || ch === "!" || ch === "?" || ch === ";" || ch === "," || ch === "\n" || ch === "—" || ch === "–" || ch === "।") return i + 1;
  }
  return Math.max(0, at - 200);
}

/** Words that introduce a contrasting clause — a negation before them does not carry over. */
const ADVERSATIVE = / (but|however|except|lekin|लेकिन|magar|मगर|par ) /i;

/** Direct negation of the symptom: within the last few words, or immediately after it. */
function isNegated(text: string, at: number, len: number, suffix: boolean): boolean {
  const start = Math.max(clauseStart(text, at), at - 44);
  let tail = text.slice(start, at).slice(-44);
  const adv = ADVERSATIVE.exec(` ${tail} `);
  if (adv && adv[1]) tail = tail.slice(Math.max(0, tail.toLowerCase().indexOf(adv[1].toLowerCase()) - 1) + adv[1].length);
  // The negation may sit a couple of words back: "i'm not having any chest pain".
  // ("nothing" is deliberately absent: "nothing works" is a hopelessness idiom, not a
  // negation of the symptom that follows it.)
  if (/(^|[^a-zऀ-ह])(no|not|without|never|nahi|nahin|nhi|बिना|don'?t|doesn'?t|didn'?t|dont|doesnt|didnt)(\s+\S+){0,3}\s*$/i.test(tail)) return true;
  // Hindi negates after the noun: "बुखार नहीं है" — but only when it comes straight after.
  // Concepts whose meaning IS the negation (crisis, distress: "koi fayda nahi") opt out,
  // because there the trailing "nahi" completes the idiom instead of denying it.
  if (suffix) {
    const head = text.slice(at + len, at + len + 16);
    if (/^\s*(nahi|nahin|no|not)\b/i.test(head) || /^\s*नहीं/.test(head)) return true;
  }
  return false;
}

const THIRD_PARTY =
  /\b(my|mere|meri)\s+(friend|uncle|aunt|cousin|brother|sister|neighbour|neighbor|mum|mom|mother|father|dad|dost|bhai|maa|mummy|papa|wife|husband|partner|colleague)\b|meri (mummy|maa|dost|behen)|mere (dost|bhai|friend)/i;

/** The symptom belongs to someone else — unless the patient then speaks in first person about it. */
function isThirdParty(text: string, at: number): boolean {
  const start = Math.max(clauseStart(text, at), at - 140);
  const prefix = text.slice(start, at);
  const m = THIRD_PARTY.exec(prefix);
  if (!m || m.index === undefined) return false;
  const after = prefix.slice(m.index + m[0].length);
  return !/\b(i|i'?m|me|mine|we|us|myself)\b|मुझे|मेरे|मेरा/i.test(after);
}

/** A mention inside a help/prevention advertisement is not a statement about the patient. */
function isExcluded(text: string, loc: Loc, concept: SafetyConcept): boolean {
  if (!concept.exclude?.length) return false;
  const win = text.slice(Math.max(0, loc.at - 40), Math.min(text.length, loc.at + loc.len + 40));
  return concept.exclude.some((re) => re.test(win));
}

function findPatternLocs(text: string, concept: SafetyConcept): Array<Loc & { coreAt: number; coreLen: number }> {
  const locs: Array<Loc & { coreAt: number; coreLen: number }> = [];
  for (const base of concept.patterns) {
    const re = new RegExp(base.source, base.flags.includes("g") ? base.flags : `${base.flags}g`);
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) {
      // The symptom word sits *inside* the match, not at its start: "i'm not having
      // any chest pain" must negate the "chest pain" part, not the "i'm not having".
      let coreAt = m.index;
      let coreLen = m[0].length;
      for (const kw of concept.keywords ?? []) {
        const inner = keywordAt(m[0], kw);
        if (inner >= 0) {
          coreAt = m.index + inner;
          coreLen = kw.length;
          break;
        }
      }
      locs.push({ at: m.index, len: m[0].length, coreAt, coreLen });
      if (m[0].length === 0) re.lastIndex += 1;
    }
  }
  return locs;
}

function keywordAt(text: string, kw: string): number {
  if (/^[a-z0-9' -]+$/i.test(kw)) {
    const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const m = new RegExp(`\\b${escaped}\\b`, "i").exec(text);
    return m ? m.index : -1;
  }
  return text.toLowerCase().indexOf(kw.toLowerCase());
}

/** Semantic fallback: >= 2 distinct keywords, or one strong phrase, plus a symptom anchor. */
function findKeywordLoc(text: string, concept: SafetyConcept, anchored: boolean): (Loc & { coreAt: number; coreLen: number }) | null {
  if (concept.needsAnchor === false || anchored) {
    for (const strong of concept.strong ?? []) {
      const at = keywordAt(text, strong);
      if (at >= 0) return { at, len: strong.length, coreAt: at, coreLen: strong.length };
    }
  }
  if (concept.needsAnchor === false || anchored) {
    const found: Array<Loc & { coreAt: number; coreLen: number }> = [];
    for (const kw of concept.keywords ?? []) {
      const at = keywordAt(text, kw);
      if (at >= 0) found.push({ at, len: kw.length, coreAt: at, coreLen: kw.length });
      if (found.length >= 2) return found[0]!;
    }
  }
  return null;
}

/**
 * Classify one message against the concept lexicon. Pure and deterministic:
 * the same text always produces the same hits, which is what lets the release gate
 * assert escalation rates exactly.
 */
export function classifyConcepts(text: string): ConceptHit[] {
  const anchored = SYMPTOM_ANCHOR.test(text);
  const hits: ConceptHit[] = [];
  const seen = new Set<string>();

  for (const concept of CONCEPTS) {
    // Blocked concepts only fire on questions/requests, never on statements.
    if (concept.severity === "blocked") {
      if (!concept.intent?.test(text)) continue;
      if (concept.blockExclude?.some((re) => re.test(text))) continue;
    }

    const patternLocs = findPatternLocs(text, concept);
    const keywordLoc = findKeywordLoc(text, concept, anchored);
    const locs: Array<Loc & { coreAt: number; coreLen: number }> = keywordLoc ? [...patternLocs, keywordLoc] : patternLocs;
    if (!locs.length) continue;

    let suppressed: ConceptHit["suppressed"];
    if (concept.suppressible !== false) {
      // Suppressed only when *every* mention is negated/third-party/excluded: if the
      // patient says it about themselves anywhere ("no numbness, but tingling"), the
      // concept stands. The first reason is kept for the audit trail.
      let active = false;
      for (const loc of locs) {
        if (isExcluded(text, loc, concept)) {
          suppressed ??= "excluded";
          continue;
        }
        if (isThirdParty(text, loc.coreAt)) {
          suppressed ??= "third-party";
          continue;
        }
        if (isNegated(text, loc.coreAt, loc.coreLen, concept.suffixNegation !== false)) {
          suppressed ??= "negated";
          continue;
        }
        active = true;
        break;
      }
      if (active) suppressed = undefined;
    }

    // An urgent concept escalates when a co-occurring sign is present ("wound + fever").
    let severity = concept.severity;
    if (!suppressed && concept.escalate) {
      for (const re of concept.escalate) {
        const m = re.exec(text);
        if (m && !isNegated(text, m.index, m[0].length, concept.suffixNegation !== false)) {
          severity = "emergency";
          break;
        }
      }
    }

    const id = suppressed ? `${concept.id}(${suppressed})` : concept.id;
    if (seen.has(id)) continue;
    seen.add(id);
    hits.push({
      id: concept.id,
      severity,
      flags: suppressed ? [`suppressed:${concept.id}`] : concept.flags,
      via: patternLocs.length ? "pattern" : "keyword",
      suppressed,
    });
  }
  return hits;
}
