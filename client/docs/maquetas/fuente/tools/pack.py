# Empaqueta cada sprite en spr/<gfx>.json: por dirección, imagen original, base (zonas en negro) y máscara de zonas
# (R, G, B = cobertura de las zonas 1, 2 y 3, calculada como luminancia de blanco menos negro).
import base64, io, json, sys, pathlib
import numpy as np
from PIL import Image
ACT = pathlib.Path(sys.argv[1]); OUT = pathlib.Path(sys.argv[2]); OUT.mkdir(parents=True, exist_ok=True)
def b64(im, lossless=False):
    b = io.BytesIO(); im.save(b, "WEBP", lossless=lossless, quality=90 if not lossless else 100, method=6)
    return "data:image/webp;base64," + base64.b64encode(b.getvalue()).decode()
total = 0
for d in sorted(ACT.iterdir(), key=lambda p: int(p.name)):
    res = {}
    for a in "SRLFB":
        f = {v: d / f"static{a}-{v}.png" for v in ["orig", "k", "w1", "w2", "w3"]}
        if not all(p.exists() for p in f.values()): continue
        A = {v: np.asarray(Image.open(p).convert("RGBA")).astype(np.int16) for v, p in f.items()}
        if len({x.shape for x in A.values()}) != 1: print(d.name, a, "tamaños distintos"); continue
        m = np.zeros(A["k"].shape[:2] + (3,), np.uint8)
        for i, w in enumerate(["w1", "w2", "w3"]):
            diff = (A[w][..., :3] - A["k"][..., :3]).clip(0, 255).mean(axis=2)
            m[..., i] = diff.astype(np.uint8)
        h, w_ = A["k"].shape[:2]
        res[a] = {"w": int(w_), "h": int(h),
                  "o": b64(Image.fromarray(A["orig"].astype(np.uint8))),
                  "k": b64(Image.fromarray(A["k"].astype(np.uint8))),
                  "m": b64(Image.fromarray(m), lossless=True)}
    if res:
        s = json.dumps(res); (OUT / f"{d.name}.json").write_text(s); total += len(s)
        print(d.name, list(res), len(s) // 1024, "KiB")
print("total", total // 1024, "KiB")
