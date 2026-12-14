"""Inventory of downloaded dataset files (read-only). Complete files only; .crdownload = still downloading.
Zip members are listed without extraction; only README/LICENSE/citation text files (<200 kB) are extracted."""
import json, os, sys, zipfile, collections, re
ROOT = sys.argv[1]; OUT = sys.argv[2]
SKIP_DIRS = {"cache", "raw", "reports", "requests", "tools", "ui-prmd", "inventory", "node_modules", "extracted"}
DOC = re.compile(r"(readme|licen[cs]e|copying|citation|terms|about|description)[^/]*$", re.I)
rows = []
for name in sorted(os.listdir(ROOT)):
    p = os.path.join(ROOT, name)
    if os.path.isdir(p) or name in {"README.md", "RECORDING-PROTOCOL.md", "registry.json", "manifest.json", "index.json"}: continue
    r = {"file": name, "bytes": os.path.getsize(p), "complete": not name.endswith(".crdownload")}
    if r["complete"] and name.lower().endswith(".zip"):
        try:
            with zipfile.ZipFile(p) as z:
                infos = z.infolist()
                r["members"] = len(infos)
                r["uncompressed"] = sum(i.file_size for i in infos)
                r["ext"] = collections.Counter(os.path.splitext(i.filename)[1].lower() or "(none)" for i in infos if not i.is_dir()).most_common(8)
                r["top"] = sorted({i.filename.split("/")[0] for i in infos})[:8]
                docs = [i for i in infos if DOC.search(i.filename) and i.file_size < 200_000 and not i.is_dir()]
                r["docs"] = [i.filename for i in docs][:10]
                d = os.path.join(OUT, "docs", re.sub(r"[^\w.-]+", "_", name))
                for i in docs[:10]:
                    os.makedirs(d, exist_ok=True)
                    with open(os.path.join(d, re.sub(r"[^\w.-]+", "_", i.filename)), "wb") as f: f.write(z.read(i))
        except Exception as e:
            r["error"] = str(e)[:120]
    rows.append(r)
json.dump(rows, open(os.path.join(OUT, "inventory.json"), "w"), indent=1)
done = [r for r in rows if r["complete"]]
print(f"files {len(rows)} complete {len(done)} incomplete {len(rows)-len(done)} completeGB {sum(r['bytes'] for r in done)/1e9:.1f} incompleteGB {sum(r['bytes'] for r in rows if not r['complete'])/1e9:.1f}")
for r in done:
    if "members" in r or "error" in r:
        print(f"{r['file'][:55]:55} {r['bytes']/1e6:8.0f}MB -> {r.get('uncompressed',0)/1e6:8.0f}MB n={r.get('members')} ext={r.get('ext')} top={r.get('top', [])[:3]} docs={len(r.get('docs',[]))} {r.get('error','')}")
