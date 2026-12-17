#!/usr/bin/env python3
"""Download CC0 assets listed in a manifest into raw/<id>/ and record provenance.

Sources: Poly Haven (api.polyhaven.com) and ambientCG (ambientcg.com).
Usage: python3 -I fetch.py manifest.json RAW_DIR
Each asset entry: {"id": "fern_02", "source": "polyhaven", "kind": "model|texture|hdri", "res": "1k"}
                  {"id": "LeafSet019", "source": "ambientcg", "res": "1K-JPG"}
Writes RAW_DIR/<id>/provenance.json with source page, licence, authors and files.
"""
import json, os, sys, urllib.request, zipfile, io, time

UA = {"User-Agent": "game-asset-pipeline/1.0"}

def get(url):
    for attempt in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as r:
                return r.read()
        except Exception as e:
            if attempt == 3: raise
            time.sleep(2 + attempt * 3)

def getjson(url): return json.loads(get(url))

def polyhaven(a, out):
    aid, res = a["id"], a.get("res", "1k")
    info = getjson(f"https://api.polyhaven.com/info/{aid}")
    files = getjson(f"https://api.polyhaven.com/files/{aid}")
    got = []
    if a["kind"] == "model":
        g = files["gltf"][res]["gltf"]
        items = [(os.path.basename(g["url"]), g["url"])] + [(k, v["url"]) for k, v in g["include"].items()]
        if "Alpha" in files and res in files["Alpha"]:  # cut-out foliage keeps its mask in a separate map
            f = files["Alpha"][res]["jpg"]; items.append(("textures/" + os.path.basename(f["url"]), f["url"]))
    elif a["kind"] == "texture":
        maps = a.get("maps", ["Diffuse", "nor_gl", "arm"])
        items = []
        for m in maps:
            if m not in files: continue
            f = files[m][res].get("jpg") or files[m][res].get("png")
            items.append((os.path.basename(f["url"]), f["url"]))
    elif a["kind"] == "hdri":
        f = files["hdri"][res]["hdr"]
        items = [(os.path.basename(f["url"]), f["url"])]
    for rel, url in items:
        p = os.path.join(out, rel); os.makedirs(os.path.dirname(p), exist_ok=True)
        if not os.path.exists(p):
            open(p, "wb").write(get(url))
        got.append(rel)
    return {
        "id": aid, "name": info.get("name"), "source": "Poly Haven",
        "page": f"https://polyhaven.com/a/{aid}", "licence": "CC0 1.0",
        "authors": list((info.get("authors") or {}).keys()), "kind": a["kind"], "res": res, "files": got,
    }

def ambientcg(a, out):
    aid, res = a["id"], a.get("res", "1K-JPG")
    url = f"https://ambientcg.com/get?file={aid}_{res}.zip"
    z = zipfile.ZipFile(io.BytesIO(get(url)))
    got = []
    for n in z.namelist():
        if n.lower().endswith((".jpg", ".png")):
            z.extract(n, out); got.append(n)
    return {
        "id": aid, "name": aid, "source": "ambientCG", "page": f"https://ambientcg.com/view?id={aid}",
        "licence": "CC0 1.0", "authors": ["ambientCG (Lennart Demes)"], "kind": a.get("kind", "texture"),
        "res": res, "files": sorted(got),
    }

def main(manifest, raw):
    assets = json.load(open(manifest))["assets"]
    for a in assets:
        out = os.path.join(raw, a["id"]); prov = os.path.join(out, "provenance.json")
        if os.path.exists(prov): continue
        os.makedirs(out, exist_ok=True)
        rec = polyhaven(a, out) if a["source"] == "polyhaven" else ambientcg(a, out)
        rec["fetched"] = time.strftime("%Y-%m-%d")
        json.dump(rec, open(prov, "w"), indent=1)
        print("ok", a["id"], len(rec["files"]), "files")

if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
