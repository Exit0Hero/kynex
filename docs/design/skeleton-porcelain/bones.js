/* Concept E, "Porcelain": a sculpted 3D skeleton. PROTOTYPE, not app code.
 * In: one frame of points already stabilised by the app, a seen/dim/hidden state per point, the engine's own values.
 * It only draws. On screen every tracked joint sits exactly on its point; depth is used for shading and overlap only.
 * Limbs are solid (tracked). Trunk, pelvis, neck and head are frosted (worked out from tracked points, never measured). */
import * as THREE from "three";
import { mergeGeometries } from "./vendor/BufferGeometryUtils.js";
import { RoomEnvironment } from "./vendor/RoomEnvironment.js";
const V = THREE.Vector3, v = (x, y, z) => new V(x, y, z), TAU = Math.PI * 2;
const I = { nose: 0, earL: 1, earR: 2, shL: 3, shR: 4, elL: 5, elR: 6, wrL: 7, wrR: 8, hiL: 9, hiR: 10, knL: 11, knR: 12, anL: 13, anR: 14, heL: 15, heR: 16, toL: 17, toR: 18 };
const MP = [0, 7, 8, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32];
export const FOCUS = { stand: [], squat: ["hi", "kn", "an"], lunge: ["hi", "kn", "an"], cue: ["hi", "kn", "an"], shoulder: ["sh", "el"], neck: ["neck"], calf: ["an"] };

/* ---------- shapes: smooth closed tubes through rings {p:[x,y,z], a, b} where a = half width, b = half depth ---------- */
function loft(rings, seg = 14, sub = 3) {
  const at = (k, i) => rings[Math.max(0, Math.min(rings.length - 1, i))][k], cr = (a, b, c, d, t) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t), R = [];
  const n = (k, i, t, j) => { const g = (q) => (j === undefined ? at(k, q) : at(k, q)[j]); return cr(g(i - 1), g(i), g(i + 1), g(i + 2), t); };
  for (let i = 0; i < rings.length - 1; i++) for (let s = 0; s < sub; s++) { const t = s / sub; R.push({ p: [0, 1, 2].map((j) => n("p", i, t, j)), a: Math.max(.0005, n("a", i, t)), b: Math.max(.0005, n("b", i, t)) }); }
  R.push(rings.at(-1)); const pos = [], ix = [];
  for (const r of R) for (let k = 0; k <= seg; k++) { const t = (k / seg) * TAU; pos.push(r.p[0] + Math.cos(t) * r.a, r.p[1], r.p[2] + Math.sin(t) * r.b); }
  for (let i = 0; i < R.length - 1; i++) for (let k = 0; k < seg; k++) { const a = i * (seg + 1) + k, b = a + seg + 1; ix.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); g.computeVertexNormals();
  const N = g.attributes.normal; for (let i = 0; i < R.length; i++) { const a = i * (seg + 1), b = a + seg, m = v(N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)).normalize(); N.setXYZ(a, m.x, m.y, m.z); N.setXYZ(b, m.x, m.y, m.z); }
  return g;
}
const ball = (x, y, z, a, b = a, c = a) => { const g = new THREE.SphereGeometry(1, 14, 10); g.scale(a, b, c); g.translate(x, y, z); return g; };
const tube = (pts, r, n = 28) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => v(...p))), Math.ceil(n * .7), r, 6);
function sheet(f, nu = 16, nv = 6) { const pos = [], ix = []; for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) pos.push(...f(i / nu, j / nv)); for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + nv + 1; ix.push(a, b, a + 1, a + 1, b, b + 1); } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); g.computeVertexNormals(); return g; }

/* Long bones run from (0,0,0) to (0,-1,0). +x = outer side of the body, +z = front. Each part: [geometry, "bone" | "cap"]; caps are the gliding ends, tinted when the exercise uses that joint. */
const femur = () => [
  [ball(0, 0, 0, .07), "cap0"], [loft([{ p: [.01, -.005, 0], a: .036, b: .036 }, { p: [.07, -.045, 0], a: .04, b: .038 }, { p: [.105, -.1, -.004], a: .05, b: .045 }, { p: [.095, -.19, .002], a: .041, b: .04 }, { p: [.07, -.38, .014], a: .034, b: .035 }, { p: [.045, -.6, .016], a: .034, b: .034 }, { p: [.02, -.8, .006], a: .042, b: .037 }, { p: [.004, -.92, -.004], a: .066, b: .045 }, { p: [0, -.985, -.01], a: .07, b: .046 }, { p: [0, -1.0, -.01], a: .03, b: .03 }]), "bone"],
  [ball(.118, -.062, -.006, .036, .046, .036), "bone"], [ball(.038, -.975, -.012, .037, .047, .056), "cap1"], [ball(-.038, -.978, -.012, .037, .049, .056), "cap1"]];
const shin = () => [
  [loft([{ p: [0, -.035, -.004], a: .07, b: .048 }, { p: [0, -.06, -.004], a: .075, b: .052 }, { p: [-.002, -.12, .004], a: .052, b: .045 }, { p: [-.008, -.25, .01], a: .035, b: .038 }, { p: [-.012, -.5, .006], a: .029, b: .031 }, { p: [-.012, -.75, 0], a: .028, b: .028 }, { p: [-.008, -.9, 0], a: .038, b: .034 }, { p: [-.006, -.97, 0], a: .044, b: .036 }, { p: [-.004, -.985, 0], a: .028, b: .026 }]), "bone"],
  [ball(0, -.038, -.004, .071, .016, .049), "cap0"], [ball(-.044, -.985, 0, .017, .032, .02), "bone"],
  [loft([{ p: [.072, -.085, -.022], a: .012, b: .012 }, { p: [.074, -.11, -.022], a: .02, b: .02 }, { p: [.062, -.2, -.02], a: .0125, b: .0125 }, { p: [.05, -.55, -.014], a: .0115, b: .0115 }, { p: [.048, -.88, -.008], a: .014, b: .014 }, { p: [.048, -.98, -.004], a: .02, b: .019 }, { p: [.046, -1.03, -.004], a: .011, b: .011 }], 14), "bone"]];
const humerus = () => [
  [ball(0, 0, 0, .078), "cap0"], [loft([{ p: [.012, -.01, 0], a: .05, b: .05 }, { p: [.022, -.06, 0], a: .058, b: .052 }, { p: [.02, -.16, 0], a: .043, b: .041 }, { p: [.014, -.4, 0], a: .034, b: .034 }, { p: [.006, -.65, 0], a: .032, b: .031 }, { p: [0, -.84, 0], a: .047, b: .031 }, { p: [0, -.95, 0], a: .07, b: .032 }, { p: [0, -.995, 0], a: .05, b: .03 }]), "bone"],
  [ball(.03, -.985, .004, .03, .035, .035), "cap1"], [ball(-.026, -.985, .004, .034, .038, .038), "cap1"]];
const forearm = () => [
  [loft([{ p: [-.022, .05, -.026], a: .02, b: .02 }, { p: [-.022, .01, -.022], a: .034, b: .03 }, { p: [-.022, -.1, -.006], a: .03, b: .032 }, { p: [-.03, -.4, 0], a: .021, b: .022 }, { p: [-.034, -.75, 0], a: .018, b: .018 }, { p: [-.034, -.95, 0], a: .023, b: .021 }, { p: [-.034, -.985, 0], a: .014, b: .014 }], 14), "bone"],
  [loft([{ p: [.03, -.035, .006], a: .022, b: .022 }, { p: [.03, -.06, .006], a: .029, b: .029 }, { p: [.026, -.13, .004], a: .019, b: .019 }, { p: [.036, -.45, .004], a: .022, b: .021 }, { p: [.026, -.8, .002], a: .027, b: .023 }, { p: [.016, -.95, .002], a: .041, b: .027 }, { p: [.014, -.99, .002], a: .028, b: .02 }], 14), "bone"],
  [ball(.018, -1.025, .002, .026, .022, .02), "cap1"], [ball(-.02, -1.02, .002, .024, .02, .019), "bone"], [ball(.0, -1.058, .003, .036, .018, .019), "bone"]];
/* Foot, in units of its own length: heel at 0, toes at +z = 1. */
const foot = () => { const o = [[ball(0, .1, .15, .07, .085, .2), "bone"], [ball(0, .07, .03, .078, .075, .1), "bone"], [ball(0, .15, .3, .078, .075, .17), "bone"], [ball(0, .2, .22, .085, .075, .12), "cap0"], [loft([{ p: [0, .12, .3], a: .085, b: .03 }, { p: [0, .12, .34], a: .1, b: .07 }, { p: [0, .1, .36], a: .05, b: .05 }]), "bone"], [ball(-.04, .14, .4, .055, .05, .075), "bone"], [ball(.055, .1, .4, .05, .045, .08), "bone"]];
  for (let k = 0; k < 5; k++) { const x = -.085 + k * .046, e = -.115 + k * .062, L = .78 - Math.max(0, k - 1) * .042, r = k ? .015 : .023; o.push([tube([[x, .125 - k * .01, .44], [(x + e) / 2, .1 - k * .012, .44 + (L - .44) * .5], [e, .035, L]], r, 12), "bone"], [ball(e, .034, L + .01, r * 1.5, r * 1.45, r * 1.6), "bone"], [tube([[e, .032, L + .03], [e * 1.02, .03, L + .1]], r * .82, 6), "bone"], [ball(e * 1.03, .026, L + .15 - (k ? .02 : 0), r * .95, r * .8, r * 1.9), "bone"]); } return o; };
/* Hand: illustration along the forearm; only the wrist is tracked. */
const hand = () => { const o = []; for (let i = 0; i < 4; i++) { const x = -.036 + i * .024, e = x * 1.5, L = [.185, .205, .195, .16][3 - i]; o.push([tube([[x * .7, .0, 0], [x, -.05, .004], [e, -.1, .004]], .0095, 10), "glass"], [tube([[e, -.112, .004], [e * 1.08, -.112 - (L - .1) * .55, .012], [e * 1.06, -L, .028]], .0078, 10), "glass"], [ball(e, -.106, .005, .0115, .0115, .0115), "glass"], [ball(e * 1.06, -L, .028, .0078), "glass"]); } o.push([tube([[-.03, .0, .01], [-.062, -.045, .022], [-.078, -.1, .034]], .0095, 12), "glass"], [ball(-.078, -.1, .034, .0095), "glass"]); return o; };
const patella = () => [[loft([{ p: [0, .05, 0], a: .006, b: .006 }, { p: [0, .038, 0], a: .034, b: .018 }, { p: [0, .008, .003], a: .042, b: .024 }, { p: [0, -.03, 0], a: .024, b: .017 }, { p: [0, -.052, 0], a: .004, b: .004 }]), "bone"]];
/* Trunk pieces, in units of the trunk length; origin at the pelvis middle, +y to the neck base. W = half shoulder width. */
function ribs() { const o = []; for (let k = 0; k < 9; k++) { const t = k / 8, y = .9 - t * .47, w = .2 + .135 * Math.sin(Math.min(1, t * 1.25 + .18) * 1.72), d = .13 + .055 * Math.sin(t * 2.3), drop = .07 + t * .085, end = k < 7 ? .03 : .11 + (k - 7) * .05;
    for (const s of [-1, 1]) { const P = []; for (let j = 0; j <= 9; j++) { const a = (j / 9) * (k < 7 ? .97 : .84) * Math.PI, c = Math.sin(a) * w; P.push([s * Math.max(c, j > 7 ? end : .018), y - drop * (j / 9) * 1.15 + (j > 7 && k < 7 ? .03 * (j - 7) * t : 0), -Math.cos(a) * d * .98]); } o.push([tube(P, .0125, 34), "glass"]); } }
  o.push([loft([{ p: [0, .835, .118], a: .008, b: .008 }, { p: [0, .82, .12], a: .05, b: .013 }, { p: [0, .76, .132], a: .032, b: .012 }, { p: [0, .6, .158], a: .037, b: .012 }, { p: [0, .5, .168], a: .022, b: .01 }, { p: [0, .455, .168], a: .005, b: .005 }]), "glass"]); return o; }
function spine() { const o = [], S = (t) => -.085 - .055 * Math.sin((t - .32) * 4.1); for (let k = 0; k < 17; k++) { const t = .07 + k * .0585, r = .049 - k * .00135; o.push([loft([{ p: [0, t - .021, S(t)], a: r * .7, b: r * .55 }, { p: [0, t - .017, S(t)], a: r, b: r * .8 }, { p: [0, t, S(t)], a: r * .86, b: r * .7 }, { p: [0, t + .017, S(t)], a: r, b: r * .8 }, { p: [0, t + .021, S(t)], a: r * .7, b: r * .55 }], 16, 3), "glass"], [ball(0, t - .012, S(t) - r * 1.15, .011, .018, .024), "glass"]); } return o; }
function pelvis() { const o = [], th = .012; for (const s of [-1, 1]) {
    const crest = (u) => { const a = u * 2.35 - .5; return [s * (.045 + .125 * Math.sin(Math.min(1.5, u * 2))), .075 + .125 * Math.sin(Math.min(2.9, a + .62)) - u * .02, -.1 + u * .2]; }, rim = (u) => [s * (.045 + .05 * Math.sin(u * 2.4)), -.03 - u * .035, -.085 + u * .14];
    for (const side of [-1, 1]) o.push([sheet((u, w) => { const a = crest(u), b = rim(u), f = w * w * (3 - 2 * w), bow = Math.sin(w * Math.PI) * .018; return [b[0] + (a[0] - b[0]) * f + s * (side * th * .5 - bow), b[1] + (a[1] - b[1]) * w, b[2] + (a[2] - b[2]) * w]; }), "glass"]);
    o.push([tube([0, .15, .3, .45, .6, .75, .9, 1].map(crest), .0155, 40), "glass"]);
    o.push([loft([{ p: [s * .1, -.045, .03], a: .05, b: .05 }, { p: [s * .11, -.085, .02], a: .058, b: .055 }, { p: [s * .1, -.13, 0], a: .04, b: .042 }, { p: [s * .085, -.185, -.02], a: .032, b: .034 }, { p: [s * .08, -.2, -.02], a: .014, b: .014 }]), "glass"]);
    o.push([tube([[s * .1, -.07, .05], [s * .05, -.085, .085], [s * .012, -.1, .09]], .017, 16), "glass"], [tube([[s * .014, -.115, .088], [s * .045, -.155, .05], [s * .08, -.185, -.01]], .0135, 16), "glass"]); }
  o.push([loft([{ p: [0, .055, -.085], a: .068, b: .03 }, { p: [0, .045, -.088], a: .074, b: .036 }, { p: [0, -.02, -.115], a: .05, b: .026 }, { p: [0, -.085, -.118], a: .026, b: .016 }, { p: [0, -.125, -.1], a: .008, b: .007 }]), "glass"], [ball(0, -.103, .09, .012, .022, .014), "glass"]); return o; }
/* Head, in units of ear-to-ear half width; no face on purpose. */
const head = () => [[loft([{ p: [0, 1.62, -.22], a: .02, b: .02 }, { p: [0, 1.58, -.22], a: .36, b: .42 }, { p: [0, 1.36, -.22], a: .72, b: .88 }, { p: [0, .92, -.22], a: .9, b: 1.14 }, { p: [0, .45, -.2], a: .9, b: 1.14 }, { p: [0, .05, -.12], a: .86, b: 1.02 }, { p: [0, -.28, .02], a: .8, b: .84 }, { p: [0, -.62, .16], a: .7, b: .68 }, { p: [0, -.92, .28], a: .55, b: .52 }, { p: [0, -1.1, .36], a: .36, b: .36 }, { p: [0, -1.16, .38], a: .02, b: .02 }], 24, 4), "glass"]];

const COL = { bone: 0xf0e7d6, glass: 0xdbe7f7, cap: 0xf8f4ec, on: 0x5cc8dc, cue: 0xe2574f };
export function make(canvas, { focus = false } = {}) {
  const gl = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "low-power" }); gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 1.12;
  const scene = new THREE.Scene(), pm = new THREE.PMREMGenerator(gl); scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .62; pm.dispose();
  const cam = new THREE.OrthographicCamera(0, 1, 0, -1, -4000, 4000), key = new THREE.DirectionalLight(0xfff3e2, 2.1), rim = new THREE.DirectionalLight(0xbcd6ff, 1.5); key.position.set(-.5, .9, 1); rim.position.set(.9, .25, -.35); scene.add(key, rim);
  const parts = {}; let last = null;
  function part(name, list) { const g = new THREE.Group(), mats = {}; g.matrixAutoUpdate = false; const by = {}; for (const [geo, kind] of list) (by[kind] ||= []).push(geo.index ? geo.toNonIndexed() : geo); for (const kind in by) { const geo = mergeGeometries(by[kind].map((x) => { x.deleteAttribute("uv"); return x; })), m = mats[kind] = new THREE.MeshStandardMaterial(kind === "glass" ? { color: COL.glass, roughness: .3, metalness: 0, transparent: true, opacity: .62, side: THREE.DoubleSide } : { color: kind === "bone" ? COL.bone : COL.cap, roughness: kind === "bone" ? .5 : .24, metalness: 0, transparent: true }); g.add(new THREE.Mesh(geo, m)); } scene.add(g); parts[name] = { g, mats, a: 0 }; }
  for (const s of ["L", "R"]) { part("femur" + s, femur()); part("shin" + s, shin()); part("patella" + s, patella()); part("humerus" + s, humerus()); part("forearm" + s, forearm()); part("foot" + s, foot()); part("hand" + s, hand()); part("clav" + s, [[loft([{ p: [0, 0, 0], a: .05, b: .05 }, { p: [0, -.08, .01], a: .042, b: .04 }, { p: [0, -.35, .05], a: .03, b: .03 }, { p: [0, -.7, -.02], a: .03, b: .028 }, { p: [0, -.95, -.02], a: .045, b: .03 }, { p: [0, -1, 0], a: .02, b: .016 }], 14), "glass"]]); }
  part("ribs", ribs()); part("spine", spine()); part("pelvis", pelvis()); part("head", head()); part("neck", [0, 1, 2, 3, 4, 5, 6].map((k) => [loft([{ p: [0, k / 7, 0], a: .1, b: .09 }, { p: [0, k / 7 + .015, 0], a: .135, b: .115 }, { p: [0, k / 7 + .055, 0], a: .115, b: .1 }, { p: [0, k / 7 + .095, 0], a: .135, b: .115 }, { p: [0, k / 7 + .11, 0], a: .1, b: .09 }], 16, 3), "glass"]));
  const M = new THREE.Matrix4();
  /* Places a part: origin, y axis, hint for x, scale per axis. */
  function put(name, o, y, xHint, sx, sy, sz, alpha) { const p = parts[name]; p.want = alpha; if (!o) return; const Y = y.clone().normalize(), X = xHint.clone().addScaledVector(Y, -xHint.dot(Y)); if (X.lengthSq() < 1e-6) X.set(1, 0, 0); X.normalize(); const Z = X.clone().cross(Y); M.makeBasis(X.multiplyScalar(sx), Y.multiplyScalar(sy), Z.multiplyScalar(sz)); M.setPosition(o); p.g.matrix.copy(M); p.g.matrixWorldNeedsUpdate = true; }
  function draw(f, map, o) {
    const W = o.w, H = o.h, dpr = o.dpr || 1; if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) { gl.setPixelRatio(dpr); gl.setSize(W, H, false); cam.right = W; cam.bottom = -H; cam.updateProjectionMatrix(); }
    const dt = last === null || o.reset ? 1e3 : Math.max(0, Math.min(200, o.now - last)); last = o.now;
    const st = (k) => f.c[I[k]], raw = (k) => { const i = I[k], q = map(f.p[i * 2], f.p[i * 2 + 1]); return v(q.x, -q.y, 0); }, P = {}; for (const k in I) P[k] = raw(k);
    const mid = (a, b) => a.clone().add(b).multiplyScalar(.5), T = o.unit, Zs = T / .5, z = f.z;   // unit: median trunk length on screen, about half a metre
    [["shL", 0], ["shR", 1], ["hiL", 2], ["hiR", 3], ["knL", 4], ["knR", 5], ["anL", 6], ["anR", 7], ["elL", 0], ["elR", 1], ["heL", 6], ["heR", 7], ["toL", 6], ["toR", 7], ["wrL", 0], ["wrR", 1]].forEach(([k, i]) => { P[k].z = -z[i] * Zs; });
    const vis = (...k) => Math.min(...k.map((x) => (st(x) === 2 ? 1 : st(x) === 1 ? .32 : 0))), onSet = o.focus || [], cue = new Set(f.fj || []);
    const pel = mid(P.hiL, P.hiR), neck = mid(P.shL, P.shR), up = neck.clone().sub(pel), trunk = Math.max(T * .5, up.length()); let side = P.hiL.clone().sub(P.hiR); const shSide = P.shL.clone().sub(P.shR);
    if (side.lengthSq() < (T * .08) ** 2) side = shSide.clone(); const fwd0 = side.clone().cross(up).normalize();
    /* The body half nearer the picture's left may be the person's left or right; the front is then +z or -z. */
    const shW = Math.max(shSide.length(), T * .28), hipW = Math.max(side.length(), T * .2), k = T, tv = Math.min(vis("shL", "shR"), vis("hiL", "hiR"));
    const sideAt = (h) => shSide.clone().setLength(1).multiplyScalar(h).add(side.clone().setLength(1).multiplyScalar(1 - h));
    for (const s of ["L", "R"]) { const out = s === "L" ? 1 : -1, hi = P["hi" + s], kn = P["kn" + s], an = P["an" + s], sh = P["sh" + s], el = P["el" + s], wr = P["wr" + s], X = side.clone().multiplyScalar(1);
      /* Outer side is +x for the left leg; the right leg is the mirror image (negative x scale). */
      const lim = (name, a, b, hint, r, al) => { const d = a.clone().sub(b), L = d.length(); put(name, a, d, hint, r * out, L, r, al); };
      lim("femur" + s, hi, kn, X, k * .95, vis("hi" + s, "kn" + s)); lim("shin" + s, kn, an, X, k * .92, vis("kn" + s, "an" + s));
      const th = hi.clone().sub(kn).normalize(), sn = kn.clone().sub(an).normalize(), ax = th.clone().add(sn).normalize(), xh = X.clone().normalize(), fr = xh.clone().cross(ax).normalize(), bend = Math.acos(Math.max(-1, Math.min(1, th.dot(sn))));
      put("patella" + s, kn.clone().addScaledVector(fr, k * .056).addScaledVector(ax, k * .012), ax, X, k * out, k, k, vis("hi" + s, "kn" + s, "an" + s));
      lim("humerus" + s, sh, el, shSide, k * .74, vis("sh" + s, "el" + s)); lim("forearm" + s, el, wr, shSide, k * .74, vis("el" + s, "wr" + s));
      /* Foot: pinned at the tracked ankle and toe. Seen head on, the missing length goes towards the front, so it is not squashed. */
      const d = P["to" + s].clone().sub(an), full = k * .36; d.z += Math.sqrt(Math.max(0, full * full - d.x * d.x - d.y * d.y)) * (Math.abs(fwd0.z) > .35 ? Math.sign(fwd0.z) : 0); const FL = Math.max(d.length(), full * .8) / .66, D0 = d.clone().normalize(); let Xf = sn.clone().cross(D0); if (Xf.lengthSq() < .01) Xf = xh.clone(); Xf.normalize(); const Z = D0.clone().applyAxisAngle(Xf, -.31), Y = Z.clone().cross(Xf), m = Xf.dot(xh) < 0 ? -1 : 1, O = an.clone().addScaledVector(Y, -.235 * FL).addScaledVector(Z, -.24 * FL);
      { const q = parts["foot" + s]; q.want = vis("an" + s, "to" + s); M.makeBasis(Xf.clone().multiplyScalar(FL * .92 * m * out), Y.multiplyScalar(FL * .92), Z.multiplyScalar(FL)); M.setPosition(O); q.g.matrix.copy(M); q.g.matrixWorldNeedsUpdate = true; }
      const hd = wr.clone().sub(el).normalize(); put("hand" + s, wr.clone().addScaledVector(hd, k * .035), hd.clone().negate(), shSide, k * out, k, k, vis("el" + s, "wr" + s) * .9);
      const st0 = neck.clone().addScaledVector(up.clone().normalize(), -trunk * .1).addScaledVector(fwd0, trunk * .1).addScaledVector(shSide.clone().normalize(), out * trunk * .035), cd = st0.clone().sub(sh); put("clav" + s, st0, cd, fwd0, k * .6, cd.length(), k * .6, vis("sh" + s) * tv); }
    const upn = up.clone(), rw = Math.min(1.12, Math.max(.45, shW / (trunk * .78)));
    put("ribs", pel, upn, shSide, trunk * 1.0 * Math.max(.72, rw), trunk, trunk, tv); put("spine", pel, upn, sideAt(.5), trunk, trunk, trunk, tv); put("pelvis", pel, upn, side, Math.max(hipW / .2, trunk * .72), trunk * .92, trunk * .92, vis("hiL", "hiR"));
    const em = mid(P.earL, P.earR), ed = P.earL.clone().sub(P.earR), nf = P.nose.clone().sub(em), hw = T * .145, yaw = Math.max(-1, Math.min(1, nf.x / (hw * 1.5))), roll = Math.abs(ed.x) > hw * .5 ? Math.atan2(ed.y, ed.x) + (ed.x < 0 ? Math.PI : 0) : 0;
    const hx = v(Math.cos(roll) * Math.sqrt(1 - yaw * yaw), Math.sin(roll), -yaw), hy = v(-Math.sin(roll), Math.cos(roll), 0), ha = Math.min(vis("nose"), 1) || (st("earL") || st("earR") ? .5 : 0);
    put("head", em.clone(), hy, hx, hw, hw, hw, ha); const base = em.clone().addScaledVector(hy, -hw * .5), nd = base.clone().sub(neck); put("neck", neck, nd, sideAt(1), k * .36, nd.length(), k * .36, Math.min(ha || 0, vis("shL", "shR")));
    /* fade, colour, focus */
    const ease = 1 - Math.exp(-dt / 90), near = { femur: ["hi", "kn"], shin: ["kn", "an"], patella: ["kn"], foot: ["an"], hand: ["el"], humerus: ["sh", "el"], forearm: ["el"], clav: ["sh"], ribs: ["sh"], spine: ["neck"], neck: ["neck"], head: ["neck"], pelvis: ["hi"] };
    const ends = { femur: ["hi", "kn"], shin: ["kn", "an"], foot: ["an"], humerus: ["sh", "el"], forearm: ["el", "wr"] };
    for (const name in parts) { const p = parts[name], base = name.replace(/[LR]$/, ""), sd = name.slice(base.length), used = !onSet.length || near[base].some((j) => onSet.includes(j)); p.a += (p.want * (focus && !used ? .38 : 1) - p.a) * ease; p.g.visible = p.a > .02;
      for (const kind in p.mats) { const m = p.mats[kind]; m.opacity = p.a * (kind === "glass" ? (onSet.includes("neck") && /neck|spine/.test(base) ? .86 : base === "head" ? .42 : .6) : 1); m.depthWrite = p.a > .5; if (kind.startsWith("cap")) { const j = (ends[base] || [])[+kind[3]], hot = onSet.includes(j), bad = cue.has(MP[I[j + sd]]); m.color.set(bad ? COL.cue : hot ? COL.on : COL.cap); } if (kind === "bone") { const e = { shin: ["kn", "an"], femur: ["hi", "kn"], foot: ["an"], humerus: ["sh", "el"], forearm: ["el", "wr"], patella: ["kn"] }[base]; m.color.set(e && e.every((j) => cue.has(MP[I[j + sd]])) ? 0xf0a49c : COL.bone); } if (base === "neck") m.color.set(onSet.includes("neck") ? 0x8fdbe8 : COL.glass); } }
    gl.render(scene, cam);
  }
  return { draw, dispose() { gl.dispose(); } , info: () => gl.info.render };
}
