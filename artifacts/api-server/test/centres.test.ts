import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { after, afterEach, before, describe, test } from "node:test";

delete process.env.DATABASE_URL;
delete process.env.PINCODES_FILE; // the real bundled directory
process.env.LOCAL_DB_DIR = "memory://";
process.env.DEMO_PASSWORD = "test-password-123";
process.env.TEST_SIGN_IN_CODE = "482915";
process.env.KYNEX_OPEN_TESTING = "off";

const { createApp } = await import("../src/app.ts");
const { prepareDatabase } = await import("../src/setup.ts");
const { CENTRES, REGIONS } = await import("../src/centres/list.ts");
const { findCentres } = await import("../src/centres/search.ts");
const { kmBetween, noPositions, roughKm, usePositions } = await import("../src/centres/distance.ts");
const { directory } = await import("../src/places/pincodes.ts");

type Search = Awaited<ReturnType<typeof findCentres>>;
const near = (r: Search) => {
  assert.ok(r && r.found === "near", `expected centres, got ${JSON.stringify(r)}`);
  return r;
};
const names = (r: Search) => near(r).centres.map((c) => c.name);

describe("the centre list", () => {
  test("21 centres, each in a known PIN code of its own city area, with a page and a map link", async () => {
    assert.equal(CENTRES.length, 21);
    assert.equal(new Set(CENTRES.map((c) => c.id)).size, 21);
    const rows = (await directory())!;
    for (const c of CENTRES) {
      const here = rows.filter((r) => r.pin === c.pin);
      assert.ok(here.length, `${c.name}: ${c.pin} is in India Post's directory`);
      assert.ok(here.some((r) => REGIONS[c.region].districts.includes(r.districtKey) && REGIONS[c.region].state.includes(r.state.toLowerCase())), `${c.name} is in ${c.region}`);
      assert.match(c.source, /^https:\/\/www\.qispine\.com\/locate-us\//);
      assert.match(c.mapsUrl, /^https:\/\/(maps|www)\.google\.com\/maps/);
    }
  });
  test("every district name we rely on exists in the directory", async () => {
    const seen = new Set((await directory())!.map((r) => `${r.districtKey}|${r.state.toLowerCase()}`));
    for (const r of Object.values(REGIONS)) for (const d of r.districts) assert.ok(r.state.some((s) => seen.has(`${d}|${s}`)), d);
  });
});

describe("centres near a patient, without distances", () => {
  test("same PIN code first and called closest, then the same district, then the city area", async () => {
    const r = near(await findCentres({ pin: "400076" }));
    assert.equal(r.centres.length, 8);
    assert.equal(r.centres[0]!.name, "Powai");
    assert.equal(r.centres[0]!.closestToHome, true);
    assert.deepEqual(r.centres.map((c) => c.home?.by), ["pin", "district", "district", "district", "district", "city", "city", "city"]);
    assert.deepEqual(r.centres.slice(1, 5).map((c) => c.name), ["Andheri", "Bandra", "Borivali", "Ghatkopar"]);
  });
  test("nothing is called closest when Kynex only knows the district", async () => {
    const r = near(await findCentres({ pin: "400101" })); // Kandivali East: no centre in that PIN code
    assert.ok(r.centres.every((c) => !c.closestToHome && !c.closestToWork));
    assert.equal(r.centres[0]!.home?.by, "district");
  });
  test("work PIN code: closest to home, then closest to work, then the rest", async () => {
    const r = near(await findCentres({ pin: "400092", workPin: "400020" }));
    assert.deepEqual(r.centres.slice(0, 2).map((c) => c.name), ["Borivali", "Marine Lines"]);
    assert.equal(r.centres[0]!.closestToHome, true);
    assert.equal(r.centres[1]!.closestToWork, true);
  });
  test("home and work in different cities shows both; home far away still finds work", async () => {
    assert.deepEqual(near(await findCentres({ pin: "411038", workPin: "400050" })).regions.map((r) => r.name), ["Pune", "Mumbai"]);
    const r = near(await findCentres({ place: "Nagpur", workPin: "411007" }));
    assert.equal(r.centres[0]!.name, "Aundh");
    assert.equal(r.centres[0]!.home, null);
  });
  test("a city by name, in English or Hindi, old names too", async () => {
    for (const p of ["Mumbai", "bombay", "मुंबई", " Navi  Mumbai "]) assert.equal(names(await findCentres({ place: p })).length, 8, p);
    for (const p of ["Bangalore", "बैंगलोर"]) assert.equal(names(await findCentres({ place: p })).length, 3, p);
    for (const p of ["Delhi", "Gurgaon", "नोएडा"]) assert.equal(names(await findCentres({ place: p })).length, 6, p);
    assert.deepEqual(names(await findCentres({ place: "Hyderabad" })), ["Jubilee Hills"]);
  });
  test("a picked suggestion ends in its PIN code, and that is used", async () => {
    const r = near(await findCentres({ place: "Kothrud, Pune, Maharashtra 411038" }));
    assert.equal(r.centres[0]!.name, "Kothrud");
    assert.equal(r.centres[0]!.closestToHome, true);
  });
  test("towns around the big cities count as near; a district called East elsewhere does not", async () => {
    for (const pin of ["410206", "201002", "121001"]) near(await findCentres({ pin })); // Ulwe side, Ghaziabad, Faridabad
    const rows = (await directory())!;
    const other = rows.find((r) => r.districtKey === "hyderabad" && r.state.toLowerCase() !== "telangana") ?? rows.find((r) => r.districtKey === "aurangabad")!;
    assert.deepEqual(await findCentres({ pin: other.pin }), { found: "none" });
  });
  test("no centre there: the app-only journey", async () => {
    for (const q of [{ pin: "440001" }, { place: "Nagpur" }, { place: "Chennai" }, { pin: "700001" }]) assert.deepEqual(await findCentres(q), { found: "none" }, JSON.stringify(q));
  });
  test("asks instead of guessing", async () => {
    assert.deepEqual(await findCentres({ pin: "999999" }), { found: "ask", why: "unknown-pin" });
    assert.deepEqual(await findCentres({ pin: "400050", workPin: "999999" }), { found: "ask", why: "unknown-work-pin" });
    assert.deepEqual(await findCentres({ place: "qwertyuiop" }), { found: "ask", why: "unknown-place" });
  });
});

describe("centres near a patient, once distances are plugged in", () => {
  afterEach(() => noPositions());
  // Made-up positions along one line: 0.09 degrees of latitude is about 10 km.
  const at: Record<string, number> = { "400101": 0, "400092": 0.02, "400053": 0.09, "400050": 0.14, "440001": 5, "402201": 0.3 };
  const plug = () => usePositions((pin) => (at[pin] === undefined ? undefined : { lat: 19 + at[pin]!, lng: 73 }));

  test("ordered by distance, in whole kilometres, never under 2", async () => {
    plug();
    const r = near(await findCentres({ pin: "400101" }));
    assert.deepEqual(r.centres.slice(0, 3).map((c) => [c.name, c.home]), [
      ["Borivali", { by: "km", km: 2 }],
      ["Andheri", { by: "km", km: 10 }],
      ["Bandra", { by: "km", km: 16 }],
    ]);
    assert.equal(r.centres[0]!.closestToHome, true);
    assert.equal(roughKm(0.2), 2);
    assert.equal(kmBetween("400101", "123456"), null);
  });
  test("a far town stays app-only", async () => {
    plug();
    assert.deepEqual(await findCentres({ pin: "440001" }), { found: "none" });
  });
});

describe("the centre pages on the server", () => {
  let base = "";
  let close: () => void = () => {};
  let patient = "";
  let staff = "";
  before(async () => {
    await prepareDatabase();
    const server = createApp().listen(0);
    await new Promise<void>((resolve) => server.once("listening", resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
    close = () => server.close();
    const signIn = async (path: string, body: unknown) => {
      const res = await fetch(`${base}${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      return (res.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
    };
    await signIn("/auth/code", { mobile: "+919999900001" });
    patient = await signIn("/auth/code/verify", { mobile: "+919999900001", code: "482915" });
    staff = await signIn("/auth/sign-in", { email: "clinician1@kynex.test", password: "test-password-123" });
  });
  after(() => close());
  const search = (body: unknown, cookie = patient) => fetch(`${base}/centres/search`, { method: "POST", headers: { "content-type": "application/json", cookie }, body: JSON.stringify(body) });

  test("signed-in patients only", async () => {
    assert.equal((await search({ pin: "400076" }, "")).status, 401);
    assert.equal((await search({ pin: "400076" }, staff)).status, 403);
    assert.equal((await fetch(`${base}/centres`)).status, 401);
  });
  test("finds centres, is never cached, and keeps our own doubts to ourselves", async () => {
    const res = await search({ pin: "400 053" });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("cache-control"), "no-store");
    const text = await res.text();
    assert.equal((JSON.parse(text) as { centres: { name: string }[] }).centres[0]!.name, "Andheri");
    assert.doesNotMatch(text, /"check"|Landmark/);
  });
  test("a wrong PIN code or nothing at all gets a plain answer", async () => {
    for (const body of [{ pin: "4000" }, { pin: "012345" }, { pin: "400053", workPin: "abc" }, {}, { place: "x" }]) assert.equal((await search(body)).status, 400, JSON.stringify(body));
  });
  test("every centre, for someone who only wants to look", async () => {
    const all = (await (await fetch(`${base}/centres`, { headers: { cookie: patient } })).json()) as { phone: string; regions: { centres: unknown[] }[] };
    assert.deepEqual(all.regions.map((r) => r.centres.length), [8, 6, 3, 3, 1]);
    assert.equal(all.phone, "+918655885566");
  });
});
