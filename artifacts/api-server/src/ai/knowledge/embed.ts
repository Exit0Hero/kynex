/**
 * Local, deterministic retrieval maths: keyword scoring (BM25-style inverse document
 * frequency) plus a hashed token-vector cosine similarity as the "semantic" half.
 *
 * Both run without any external service, which keeps tests exact and the corpus private. A
 * hosted embedding model can be dropped in later by implementing `Embedder` — the chunk table
 * already stores whatever vector the embedder produces.
 */

export interface Embedder {
  readonly name: string;
  embed(text: string): number[];
}

export const EMBED_DIMS = 64;

const STOPWORDS = new Set(
  `a an and are as at be but by for from has have i in is it of on or that the this to was we you your my me my with what which when how do does did can could should would will not no yes if then than too very just also about into over under after before more most some such only same own so`.split(
    " ",
  ),
);

/** Lower-cased, de-punctuated tokens; keeps Devanagari as-is so Hindi content is searchable. */
export function tokenize(text: string): string[] {
  return (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter((t) => t.length > 1 && !STOPWORDS.has(t));
}

/** FNV-1a, good enough for bucketing tokens into fixed dimensions. */
function fnv1a(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/**
 * Hashed bag-of-words vector, L2-normalised: overlapping vocabulary produces higher cosine,
 * which gives a stable "roughly same meaning" signal without a model or a network call.
 */
export class HashEmbedder implements Embedder {
  readonly name = "hash-bow-v1";

  embed(text: string): number[] {
    const vec = new Array<number>(EMBED_DIMS).fill(0);
    const counts = new Map<string, number>();
    for (const t of tokenize(text)) counts.set(t, (counts.get(t) ?? 0) + 1);
    for (const [token, tf] of counts) {
      const h = fnv1a(token);
      const dim = h % EMBED_DIMS;
      // Two hash bits pick a sign so collisions partially cancel instead of only adding up.
      const sign = (h & 0x10000) !== 0 ? 1 : -1;
      vec[dim]! += sign * (1 + Math.log(tf));
    }
    const norm = Math.sqrt(vec.reduce((a, x) => a + x * x, 0));
    if (norm === 0) return vec;
    return vec.map((x) => x / norm);
  }
}

export const localEmbedder: Embedder = new HashEmbedder();

export function cosine(a: number[], b: number[]): number {
  if (!a.length || !b.length) return 0;
  const n = Math.min(a.length, b.length);
  let dot = 0;
  for (let i = 0; i < n; i++) dot += a[i]! * b[i]!;
  return dot; // both sides are L2-normalised at embed time
}

/**
 * BM25-style keyword score, normalised to 0..1 against the query terms. Rare terms across the
 * chunk collection weigh more than common ones, so "flare-up" beats "the".
 */
export function keywordScore(queryTerms: string[], chunkTerms: string[], documentFreq: Map<string, number>, corpusSize: number): number {
  if (!queryTerms.length) return 0;
  const chunkSet = new Set(chunkTerms);
  let sum = 0;
  let maxPossible = 0;
  for (const term of new Set(queryTerms)) {
    const df = documentFreq.get(term) ?? 0;
    const idf = Math.log(1 + (corpusSize + 1) / (df + 1));
    maxPossible += idf;
    if (chunkSet.has(term)) sum += idf;
  }
  return maxPossible > 0 ? sum / maxPossible : 0;
}
