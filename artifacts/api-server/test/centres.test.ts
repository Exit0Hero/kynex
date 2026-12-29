import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { after, before, describe, test } from "node:test";

delete process.env.DATABASE_URL;
delete process.env.PINCODES_FILE; // the real bundled directory
process.env.LOCAL_DB_DIR = "memory://";
process.env.DEMO_PASSWORD = "test-password-123";
process.env.TEST_SIGN_IN_CODE = "482915";

const { createApp } = await import("../src/app.ts");
const { prepareDatabase } = await import("../src/setup.ts");
const { CENTRES, REGIONS } = await import("../src/centres/list.ts");
const { allCentres, findCentres } = await import("../src/centres/search.ts");
const { centreAt, kmBetween, placeAt, roughKm } = await import("../src/centres/distance.ts");
const { AREA_AT, CENTRE_AT, PIN_AT } = await import("../src/centres/positions.ts");
const { AREAS } = await import("../src/centres/list.ts");
const { directory } = await import("../src/places/pincodes.ts");
const { clock } = await import("../src/care/time.ts");
const { getDb, schema } = await import("@kynex/db");
const { and, inArray, isNotNull } = await import("drizzle-orm");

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

describe("centres near a patient", () => {
  test("same PIN code first and called closest", async () => {
    const r = near(await findCentres("400076"));
    assert.deepEqual([r.centres.length, r.centres[0]!.name, r.centres[0]!.closest, r.place.label, r.place.cityOnly], [8, "Powai", true, "Powai, 400076", false]);
    for (const p of ["400 076", "4 0 0 0 7 6", "my pin code is 400076", "मेरा PIN code ४०००७६ है"]) assert.equal(names(await findCentres(p))[0], "Powai", p);
  });
  test("a place with no known position: the order of before, no kilometres, and nothing called closest", async () => {
    const r = near(await findCentres("400072")); // Sakinaka: its post offices are not in GeoNames
    assert.ok(r.centres.every((c) => !c.closest && c.near.by !== "km"));
    assert.deepEqual(r.centres.map((c) => c.near.by), ["district", "district", "district", "district", "district", "city", "city", "city"]);
    // A centre's own PIN code is still the closest, without kilometres: this one is wide, from Laxmi Nagar to Anand Vihar.
    const k = near(await findCentres("110092"));
    assert.deepEqual([k.centres[0]!.name, k.centres[0]!.closest, k.centres[0]!.near], ["Karkardooma", true, { by: "pin" }]);
    assert.ok(k.centres.every((c) => c.near.by !== "km"));
    // A whole city, even one with a centre of the same name, says nothing about how far away they live.
    for (const p of ["Mumbai", "Noida", "Gurgaon", "Thane", "HSR Layout"]) assert.ok(near(await findCentres(p)).centres.every((c) => c.near.by !== "km"), p);
  });
  test("a city by name, in English or Hindi, old names too: Kynex then asks for the area", async () => {
    for (const p of ["Mumbai", "bombay", "मुंबई", " Navi  Mumbai ", "I live in Mumbai", "मैं मुंबई में रहता हूँ"]) {
      const r = near(await findCentres(p));
      assert.deepEqual([r.centres.length, r.place.cityOnly], [8, true], p);
    }
    for (const p of ["Bangalore", "बैंगलोर"]) assert.equal(names(await findCentres(p)).length, 3, p);
    for (const p of ["Delhi", "दिल्ली"]) assert.equal(names(await findCentres(p)).length, 6, p);
    assert.deepEqual(names(await findCentres("Hyderabad")), ["Jubilee Hills"]);
  });
  test("an area by name, typed, said in a sentence, or in Hindi", async () => {
    for (const [p, region, label] of [
      ["Chembur", "mumbai", "Chembur, Mumbai"],
      ["I stay in Chembur", "mumbai", "Chembur, Mumbai"],
      ["near churchgate station", "mumbai", "Churchgate, Mumbai"],
      ["Andheri West, Mumbai", "mumbai", "Andheri West, Mumbai"],
      ["Koramangala", "bengaluru", "Koramangala, Bengaluru"],
      ["my house is in HSR Layout", "bengaluru", "Hsr Layout, Bengaluru"],
      ["Hinjewadi", "pune", "Hinjewadi, Pune"],
      ["Gachibowli", "hyderabad", "Gachibowli, Hyderabad"],
      ["Lajpat Nagar", "delhi", "Lajpat Nagar, Delhi NCR"],
    ] as const) {
      const r = near(await findCentres(p));
      assert.deepEqual([r.region.id, r.place.label, r.place.cityOnly, r.place.sure], [region, label, false, true], p);
    }
    const c = near(await findCentres("Chembur"));
    assert.equal(c.place.pin, "400071");
    // A centre's own area: that centre is the closest.
    for (const p of ["Bandra", "मैं बांद्रा में रहती हूँ", "Powai", "पवई"]) assert.equal(near(await findCentres(p)).centres[0]!.closest, true, p);
  });
  test("matched only by its sound: read back before it is used", async () => {
    for (const p of ["चेंबूर", "Chembhoor", "मैं चेंबूर में रहता हूँ"]) {
      const r = near(await findCentres(p));
      assert.deepEqual([r.region.id, r.place.sure, /chembur/i.test(r.place.label)], ["mumbai", false, true], p);
    }
  });
  test("the same name in several places: a choice, near our centres first, never a guess", async () => {
    const r = await findCentres("Dwarka");
    assert.ok(r?.found === "ask" && r.why === "several-places");
    assert.equal(r.options.length, 4);
    assert.equal(r.options[0]!.label, "Dwarka, Delhi");
    assert.equal(near(await findCentres(r.options[0]!.pin)).region.id, "delhi");
    assert.equal(near(await findCentres("Dwarka, Delhi")).region.id, "delhi");
    const hi = await findCentres("मैं द्वारका में रहता हूँ");
    assert.ok(hi?.found === "ask" && hi.options.length === 4);
  });
  test("a picked suggestion ends in its PIN code, and that is used", async () => {
    const r = near(await findCentres("Kothrud, Pune, Maharashtra 411038"));
    assert.deepEqual([r.centres[0]!.name, r.centres[0]!.closest, r.place.label], ["Kothrud", true, "Kothrud, Pune"]);
  });
  test("towns around the big cities count as near; a district called East elsewhere does not", async () => {
    for (const pin of ["410206", "201002", "121001"]) near(await findCentres(pin)); // Ulwe side, Ghaziabad, Faridabad
    const rows = (await directory())!;
    const other = rows.find((r) => r.districtKey === "aurangabad")!;
    assert.equal((await findCentres(other.pin))?.found, "none");
  });
  test("no centre there: the app-only journey", async () => {
    for (const q of ["440001", "Nagpur", "I live in Nagpur", "नागपुर", "Civil Lines Nagpur", "Chennai", "700001", "Kerala", "Kochi", "लखनऊ", "Jaipur"]) assert.equal((await findCentres(q))?.found, "none", q);
  });
  test("asks instead of guessing", async () => {
    assert.deepEqual(await findCentres("999999"), { found: "ask", why: "unknown-pin", options: [] });
    for (const q of ["qwertyuiop", "yes please", "I live in a house", "मेरे घर में"]) assert.deepEqual(await findCentres(q), { found: "ask", why: "unknown-place", options: [] }, q);
  });
});

describe("kilometres", () => {
  // Read separately from GeoNames, by hand, and compared with what the app uses.
  const KNOWN: [string, number, number][] = [
    ["chembur", 19.0348, 72.8929],
    ["whitefield", 12.9716, 77.7473],
    ["andheri west", 19.1309, 72.8526],
    ["bandra west", 19.0667, 72.8333],
  ];
  test("known places are where they should be", () => {
    for (const [name, lat, lng] of KNOWN) assert.ok(kmBetween(placeAt({ area: name }), { lat, lng })! < 1.5, name);
    for (const [id, lat, lng] of [["powai", 19.1164, 72.9047], ["bandra", 19.0667, 72.8333], ["navi-mumbai", 19.0787, 73.0006], ["dwarka", 28.5915, 77.0531]] as const) assert.ok(kmBetween(centreAt(id), { lat, lng })! < 0.5, id);
    assert.ok(kmBetween(placeAt({ pin: "400071" }), placeAt({ area: "chembur" }))! < 0.5);
  });
  test("every centre has a position, inside its own city", () => {
    const middle = { mumbai: { lat: 19.08, lng: 72.9 }, delhi: { lat: 28.58, lng: 77.2 }, bengaluru: { lat: 12.97, lng: 77.6 }, pune: { lat: 18.52, lng: 73.85 }, hyderabad: { lat: 17.42, lng: 78.45 } };
    assert.deepEqual(Object.keys(CENTRE_AT).sort(), CENTRES.map((c) => c.id).sort());
    for (const c of CENTRES) assert.ok(kmBetween(centreAt(c.id), middle[c.region])! < 25, c.name);
  });
  test("no PIN code or area is in another state or a far corner: each sits near its own district's others", async () => {
    const rows = (await directory())!;
    const districts = new Map<string, { lat: number; lng: number }[]>();
    const of = new Map<string, string>();
    for (const r of rows) {
      const p = PIN_AT.get(r.pin);
      if (!p || of.has(r.pin) || !Object.values(REGIONS).some((x) => x.districts.includes(r.districtKey) && x.state.includes(r.state.toLowerCase()))) continue;
      of.set(r.pin, r.districtKey);
      districts.set(r.districtKey, [...(districts.get(r.districtKey) ?? []), p]);
    }
    assert.equal(of.size, PIN_AT.size);
    const mid = (v: number[]) => v.sort((a, b) => a - b)[v.length >> 1]!;
    for (const [pin, d] of of) {
      const all = districts.get(d)!;
      assert.ok(kmBetween(PIN_AT.get(pin), { lat: mid(all.map((p) => p.lat)), lng: mid(all.map((p) => p.lng)) })! < (["pune", "raigad", "thane", "palghar", "ranga reddy", "bengaluru rural"].includes(d) ? 150 : 45), `${pin} ${d}`);
    }
    const known = new Map(Object.entries(AREAS).flatMap(([id, l]) => l.split(", ").map((n) => [n, id] as const)));
    for (const [n, p] of AREA_AT) {
      const region = known.get(n);
      assert.ok(region, `${n} is an area we know`);
      assert.ok(Math.min(...CENTRES.filter((c) => c.region === region).map((c) => kmBetween(p, centreAt(c.id))!)) < 45, n);
    }
  });
  test("ordered by distance, in whole kilometres, never under 2, with the credit", async () => {
    for (const p of ["400071", "Chembur", "मैं 400071 में रहता हूँ"]) {
      const r = near(await findCentres(p));
      assert.deepEqual(r.centres.slice(0, 4).map((c) => [c.name, c.near]), [
        ["Ghatkopar", { by: "km", km: 6 }],
        ["Bandra", { by: "km", km: 7 }],
        ["Powai", { by: "km", km: 9 }],
        ["Vashi", { by: "km", km: 12 }],
      ], p);
      assert.deepEqual(r.centres.map((c) => c.closest), [true, false, false, false, false, false, false, false]);
    }
    for (const p of ["Powai", "400076", "Bandra", "400050"]) assert.deepEqual(near(await findCentres(p)).centres[0]!.near, { by: "km", km: 2 }, p);
    const w = near(await findCentres("Whitefield"));
    assert.deepEqual([w.centres[0]!.name, w.centres[0]!.near], ["Indiranagar", { by: "km", km: 10 }]);
    assert.equal(near(await findCentres("400101")).centres[0]!.name, "Borivali");
    assert.equal(roughKm(0.2), 2);
    assert.match(allCentres().credit, /GeoNames.*CC BY 4\.0/);
  });
  test("the same name in another state is not taken for ours", async () => {
    const rows = (await directory())!;
    // Bandra, Andheri and Chembur outside Maharashtra have no position here, so they can never be given a distance.
    const other = rows.filter((r) => ["andheri", "bandra", "vashi", "dwarka", "powai", "indiranagar", "jayanagar"].includes(r.key) && !Object.values(REGIONS).some((x) => x.districts.includes(r.districtKey) && x.state.includes(r.state.toLowerCase())));
    assert.ok(other.length > 0);
    for (const r of other) {
      assert.equal(placeAt({ pin: r.pin }), undefined, `${r.main}, ${r.state}`);
      assert.equal((await findCentres(r.pin))?.found, "none", `${r.main}, ${r.state}`);
    }
    // Same state, far away: this Kandivali is the one in Mumbai, not the one GeoNames has 150 km south.
    assert.ok(kmBetween(placeAt({ area: "kandivali" }), centreAt("borivali"))! < 6);
  });
  test("an unknown place has no distance", async () => {
    assert.equal(kmBetween(placeAt({ pin: "123456", area: "nowhere" }), centreAt("powai")), null);
    assert.equal(kmBetween(placeAt({ pin: "400071" }), centreAt("nowhere")), null);
    assert.equal((await findCentres("440001"))?.found, "none");
  });
});

describe("the centre pages on the server", () => {
  let base = "";
  let close: () => void = () => {};
  let one = "";
  let two = "";
  let staff = "";
  const realNow = clock.now;
  before(async () => {
    // Saturday 26 December 2026, 3:10 pm in India.
    clock.now = () => new Date("2026-12-26T09:40:00Z");
    await prepareDatabase();
    const server = createApp().listen(0);
    await new Promise<void>((resolve) => server.once("listening", resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
    close = () => server.close();
    const signIn = async (path: string, body: unknown) => {
      const res = await fetch(`${base}${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      return (res.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
    };
    const patient = async (mobile: string) => {
      await signIn("/auth/code", { mobile });
      return signIn("/auth/code/verify", { mobile, code: "482915" });
    };
    one = await patient("+919999900001");
    two = await patient("+919999900011");
    staff = await signIn("/auth/sign-in", { email: "clinician1@kynex.test", password: "test-password-123" });
  });
  after(() => {
    clock.now = realNow;
    close();
  });
  const send = (method: string, path: string, body?: unknown, cookie = one) => fetch(`${base}${path}`, { method, headers: { "content-type": "application/json", cookie }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const json = async (r: Promise<Response>) => (await (await r).json()) as any; // eslint-disable-line @typescript-eslint/no-explicit-any
  const search = (place: unknown, cookie = one) => send("POST", "/centres/search", { place }, cookie);
  const times = async (from: string, to = from, id = "powai") => (await json(send("GET", `/centres/${id}/times?from=${from}&to=${to}`))) as { days: { day: string; open: boolean; slots: { minute: number; startsAt: string; state: string }[] }[]; test: boolean };
  const free = async (day: string, id = "powai") => (await times(day, day, id)).days[0]!.slots.filter((s) => s.state === "free");
  const book = (startsAt: string, cookie = one, centreId = "powai") => send("PUT", "/centre-visit", { centreId, startsAt }, cookie);

  test("signed-in patients only", async () => {
    assert.equal((await search("400076", "")).status, 401);
    assert.equal((await search("400076", staff)).status, 403);
    for (const p of ["/centres", "/journey", "/centres/powai/times"]) assert.equal((await fetch(`${base}${p}`)).status, 401, p);
    assert.equal((await book("2026-12-28T05:00:00.000Z", staff)).status, 403);
  });
  test("finds centres, is never cached, and keeps our own doubts to ourselves", async () => {
    const res = await search("400 053");
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("cache-control"), "no-store");
    const text = await res.text();
    assert.equal((JSON.parse(text) as { centres: { name: string }[] }).centres[0]!.name, "Andheri");
    assert.doesNotMatch(text, /"check"|Landmark/);
    for (const p of [undefined, "", "x", 5, "a".repeat(301)]) assert.equal((await search(p)).status, 400, String(p).slice(0, 9));
  });
  test("every centre, for someone who only wants to look", async () => {
    const all = (await json(send("GET", "/centres"))) as { regions: { centres: unknown[] }[]; credit: string };
    assert.deepEqual(all.regions.map((r) => r.centres.length), [8, 6, 3, 3, 1]);
    assert.match(all.credit, /GeoNames/);
  });

  test("the journey: not known, worked out from an older profile, then chosen", async () => {
    assert.deepEqual(await json(send("GET", "/journey")), { way: null, chosen: false, nearCentre: null, centre: null, visit: null });
    assert.equal((await send("PUT", "/me/profile", { displayName: "Test", language: "en", city: "Chembur", dateOfBirth: "1980-01-01", gender: "female" })).status, 200);
    assert.deepEqual([(await json(send("GET", "/journey"))).way, (await json(send("GET", "/signup12"))).placeDone], ["centre", false]);
    for (const bad of [{}, { way: "centre" }, { way: "centre", centreId: "nowhere" }, { way: "app", pin: "12" }]) assert.equal((await send("PUT", "/journey", bad)).status, 400, JSON.stringify(bad));
    const app = await json(send("PUT", "/journey", { way: "app", place: "Nagpur", pin: "" }));
    assert.deepEqual([app.way, app.chosen, app.nearCentre, app.centre], ["app", true, false, null]);
    const c = await json(send("PUT", "/journey", { way: "centre", centreId: "powai", place: "Chembur, Mumbai", pin: "400071" }));
    assert.deepEqual([c.way, c.chosen, c.nearCentre, c.centre.name], ["centre", true, true, "Powai"]);
    assert.equal((await json(send("GET", "/signup12"))).placeDone, true);
    assert.equal((await json(send("GET", "/auth/me"))).city, "Chembur, Mumbai");
    // Name and language alone leave where they live as it is.
    await send("PUT", "/me/profile", { displayName: "Test", language: "en" });
    assert.equal((await json(send("GET", "/auth/me"))).city, "Chembur, Mumbai");
  });

  test("the calendar: half hours from 9 to 7:30, Sundays closed, past times past, taken times the same every time", async () => {
    const t = await times("2026-12-26", "2027-01-03");
    assert.equal(t.days.length, 9);
    for (const d of t.days) assert.deepEqual([d.slots.length, d.slots[0]!.minute, d.slots.at(-1)!.minute], [22, 540, 1170], d.day);
    assert.equal(t.days[2]!.slots[0]!.startsAt, "2026-12-28T03:30:00.000Z"); // 9:00 am in India
    const by = (day: string) => new Set(t.days.find((d) => d.day === day)!.slots.map((s) => s.state));
    assert.deepEqual([...by("2026-12-27")], ["closed"]);
    assert.deepEqual([...by("2027-01-03")], ["closed"]);
    // Today: 3:30 is only 20 minutes away, 4:00 is the first that could be free.
    for (const s of t.days[0]!.slots) assert.equal(s.state === "past", s.minute < 16 * 60, String(s.minute));
    assert.deepEqual(by("2026-12-28"), new Set(["free", "taken"]));
    assert.deepEqual(await times("2026-12-26", "2027-01-03"), t);
    assert.notDeepEqual((await times("2026-12-28", "2026-12-28", "bandra")).days[0]!.slots.map((s) => s.state), t.days[2]!.slots.map((s) => s.state));
    assert.equal((await times("2027-02-25")).days[0]!.open, false); // more than 60 days ahead
    assert.equal(t.test, true);
    process.env.KYNEX_SAMPLE_CENTRE_TIMES = "off";
    const real = await times("2026-12-28");
    delete process.env.KYNEX_SAMPLE_CENTRE_TIMES;
    assert.deepEqual([real.test, real.days[0]!.slots.every((s) => s.state === "free")], [false, true]);
    assert.equal((await send("GET", "/centres/nowhere/times")).status, 404);
  });

  test("booking, moving and cancelling; one visit at a time; the time is then taken for others", async () => {
    const [a, b] = await free("2026-12-28");
    const booked = await json(book(a!.startsAt));
    assert.deepEqual([booked.way, booked.visit.centre.id, booked.visit.day, booked.visit.minute, booked.visit.test], ["centre", "powai", "2026-12-28", a!.minute, true]);
    assert.equal((await times("2026-12-28")).days[0]!.slots.find((s) => s.minute === a!.minute)!.state, "taken");
    const second = await book(a!.startsAt, two);
    assert.equal(second.status, 409);
    assert.equal(((await second.json()) as { why: string }).why, "taken");
    // Moving frees the old time.
    const moved = await json(book(b!.startsAt));
    assert.deepEqual([moved.visit.id, moved.visit.minute], [booked.visit.id, b!.minute]);
    assert.equal((await book(a!.startsAt, two)).status, 200);
    // The new time is somebody else's: the old one is kept.
    assert.equal((await book(a!.startsAt)).status, 409);
    assert.equal((await json(send("GET", "/journey"))).visit.minute, b!.minute);
    // The doctor's own calendar engine does not show or change it.
    assert.deepEqual((await json(send("GET", "/appointments?from=2026-12-01&to=2027-01-31"))).appointments, []);
    const gone = await json(send("DELETE", "/centre-visit"));
    assert.deepEqual([gone.way, gone.visit], ["centre", null]);
    assert.equal((await send("DELETE", "/centre-visit")).status, 404);
    assert.ok((await free("2026-12-28")).some((s) => s.minute === b!.minute));
    assert.equal((await send("DELETE", "/centre-visit", undefined, two)).status, 200);
  });
  test("times that cannot be booked are refused", async () => {
    const day = (await times("2026-12-29")).days[0]!;
    const why = async (at: string) => ((await (await book(at)).json()) as { why?: string }).why;
    assert.equal(await why(day.slots.find((s) => s.state === "taken")!.startsAt), "taken");
    assert.equal(await why("2026-12-27T05:00:00.000Z"), "closed"); // Sunday
    assert.equal(await why("2026-12-26T04:30:00.000Z"), "past");
    assert.equal(await why("2026-12-29T05:07:00.000Z"), "closed"); // not a half hour
    assert.equal(await why("2026-12-29T14:30:00.000Z"), "closed"); // 8:00 pm
    assert.equal((await book("soon")).status, 400);
  });
  test("two people press the same time at the same moment: one gets it", async () => {
    const [a, b] = await free("2026-12-30");
    const both = await Promise.all([book(a!.startsAt), book(a!.startsAt, two)]);
    assert.deepEqual(both.map((r) => r.status).sort(), [200, 409]);
    // One person pressing two times at once still has one visit.
    await Promise.all([book(b!.startsAt), book((await free("2026-12-31"))[0]!.startsAt)]);
    const { db } = await getDb();
    const mine = await db.select().from(schema.appointments).where(and(isNotNull(schema.appointments.centreId), inArray(schema.appointments.status, ["booked"])));
    const per = new Map<string, number>();
    for (const m of mine) per.set(m.patientId, (per.get(m.patientId) ?? 0) + 1);
    assert.ok([...per.values()].every((n) => n === 1), JSON.stringify([...per]));
    // Even around the app's own checks, the database refuses the second.
    const v = mine[0]!;
    const { id: _id, ...copy } = v;
    await assert.rejects(db.insert(schema.appointments).values(copy));
  });
});
