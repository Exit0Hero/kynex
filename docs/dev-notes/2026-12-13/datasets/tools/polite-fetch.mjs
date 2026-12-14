// Polite fetch for Wikimedia: honours Retry-After on 429/503, exponential backoff, max 5 tries.
const UA = { "User-Agent": "KynexDatasetPipeline/0.1 (internal research tooling)" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export async function politeFetch(url, gapMs = 3000) {
  let wait = 15000;
  for (let i = 0; i < 5; i++) {
    await sleep(gapMs);
    const r = await fetch(url, { headers: UA });
    if (r.status !== 429 && r.status !== 503) return r;
    const ra = Number(r.headers.get("retry-after"));
    await sleep(Number.isFinite(ra) && ra > 0 ? ra * 1000 : wait); wait = Math.min(wait * 2, 240000);
  }
  return { ok: false, status: 429 };
}
