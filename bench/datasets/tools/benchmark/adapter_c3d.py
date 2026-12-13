"""Minimal C3D reader (no dependencies): marker positions + labels, preserved as MARKERS (never renamed to joints).
Interpreting markers as anatomical joints requires an explicit mapping file. Supports Intel (PC) files, integer or
float point data. Usage: python adapter_c3d.py <file.c3d> [out.obs.json.gz]"""
import gzip, json, struct, sys

def read_c3d(path):
    b = open(path, "rb").read()
    pblock = b[0]
    if b[1] != 0x50: raise ValueError("not a C3D file")
    proc = b[(pblock - 1) * 512 + 3]
    if proc not in (84, 85): raise ValueError(f"processor type {proc} not supported (Intel and DEC only)")
    dec = proc == 85
    def fl(buf, o, n=1):  # DEC F_floating -> IEEE: swap 16-bit words, divide by 4
        if not dec: return struct.unpack_from(f"<{n}f", buf, o)
        out = []
        for i in range(n):
            q = buf[o + 4 * i: o + 4 * i + 4]
            out.append(struct.unpack("<f", bytes([q[2], q[3], q[0], q[1]]))[0] / 4 if any(q) else 0.0)
        return tuple(out)
    n_pts, = struct.unpack_from("<H", b, 2)
    first, last = struct.unpack_from("<HH", b, 6)
    scale, = fl(b, 12); data_start, analog_per_frame = struct.unpack_from("<HH", b, 16); rate, = fl(b, 20)
    params, groups, off = {}, {}, (pblock - 1) * 512 + 4
    while True:
        nlen, gid = struct.unpack_from("<bb", b, off)
        if nlen == 0: break
        name = b[off + 2: off + 2 + abs(nlen)].decode("latin-1").upper()
        nxt, = struct.unpack_from("<h", b, off + 2 + abs(nlen))
        p = off + 2 + abs(nlen) + 2
        if gid < 0: groups[-gid] = name
        else:
            t, nd = struct.unpack_from("<bB", b, p); dims = list(b[p + 2: p + 2 + nd]); q = p + 2 + nd
            size = abs(t); count = 1
            for d in dims: count *= d
            raw = b[q: q + size * count]
            if t == -1:  # characters: last-dimension strings
                w = dims[0] if dims else 1
                val = [raw[i: i + w].decode("latin-1").strip() for i in range(0, len(raw), w)] if dims else raw.decode("latin-1")
            else:
                fmt = {1: "b", 2: "h", 4: "f"}[size]
                val = (list(fl(raw, 0, count)) if size == 4 else list(struct.unpack(f"<{count}{fmt}", raw))) if count else []
            params[(gid, name)] = val
        if nxt == 0: break
        off = off + 2 + abs(nlen) + nxt
    get = lambda g, n: next((v for (gid, name), v in params.items() if groups.get(gid) == g and name == n), None)
    labels = (get("POINT", "LABELS") or [])[:n_pts]
    units = get("POINT", "UNITS")
    nf = last - first + 1
    is_float = scale < 0
    sz = 4 if is_float else 2
    stride = n_pts * 4 * sz + analog_per_frame * sz
    frames, o = [], (data_start - 1) * 512
    nf = min(nf, (len(b) - o) // stride)  # some files declare more frames than they contain
    for i in range(nf):
        vals = fl(b, o + i * stride, n_pts * 4) if is_float else struct.unpack_from(f"<{n_pts * 4}h", b, o + i * stride)
        pts = []
        for k in range(n_pts):
            x, y, z, r = vals[4 * k: 4 * k + 4]
            resid = int(r) if is_float else r
            # residual < 0 = invalid; all-zero = invalid; |v| >= 32000 = int16-limit sentinel seen in CMU files (13 Dec)
            valid = resid >= 0 and not (x == 0 and y == 0 and z == 0) and max(abs(x), abs(y), abs(z)) * (1 if is_float else abs(scale)) < 32000
            s = 1 if is_float else abs(scale)
            pts.append([x * s, y * s, z * s] if valid else None)
        frames.append({"t": i * 1000.0 / rate, "kp3d": pts})
    return {"processor": "DEC" if dec else "Intel", "declaredFrames": last - first + 1, "labels": labels, "units": (units[0] if isinstance(units, list) and units else units), "rate": rate, "frames": frames, "nPoints": n_pts}

if __name__ == "__main__":
    d = read_c3d(sys.argv[1])
    obs = {"format": "kynex-obs/1", "dataset": "cmu-mocap", "sequence": sys.argv[1].split("/")[-1], "camera": {"kind": "mocap"},
           "coords": {"system": "Vicon lab frame (as recorded)", "units": d["units"], "verified": False, "dims": 3},
           "joints": d["labels"], "mapping": None, "frames": d["frames"],
           "licence": {"name": "not verified locally", "verified": False, "commercialUse": None, "status": "QUARANTINED"}}
    if len(sys.argv) > 2: json.dump(obs, gzip.open(sys.argv[2], "wt"))
    ok = [p for f in d["frames"] for p in f["kp3d"] if p]
    zs = sorted(p[2] for p in ok)
    print(json.dumps({"proc": d["processor"], "declared": d["declaredFrames"], "points": d["nPoints"], "frames": len(d["frames"]), "rate": d["rate"], "units": d["units"],
                      "labels": d["labels"][:6], "validShare": round(len(ok) / max(1, len(d["frames"]) * d["nPoints"]), 3),
                      "zRange": [round(zs[0]), round(zs[-1])] if zs else None}))
