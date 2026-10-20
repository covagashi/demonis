# Extrae las capas de clips/artworks/breeds/slide/<clase><sexo>.swf: sprite "illu" con sus colocaciones.
import json, re, subprocess, sys, pathlib
B = pathlib.Path(sys.argv[1]); OUT = pathlib.Path(sys.argv[2]); FF = sys.argv[3]
OUT.mkdir(parents=True, exist_ok=True)
res = {}
for cls in range(1, 13):
    for sex in (0, 1):
        name = f"{cls}{sex}"; swf = B / "slide" / f"{name}.swf"
        if not swf.exists(): continue
        d = OUT / name; d.mkdir(exist_ok=True)
        if not (d/"s.xml").exists(): subprocess.run(["java","-Djava.awt.headless=true","-jar",FF,"-swf2xml",str(swf),str(d/"s.xml")],capture_output=True,timeout=300)
        if not (d/"1.png").exists(): subprocess.run(["java","-Djava.awt.headless=true","-jar",FF,"-format","shape:png","-zoom","1","-export","shape",str(d),str(swf)],capture_output=True,timeout=300)
        x = (d/"s.xml").read_text(encoding="utf8")
        # límites de cada forma
        bounds = {}
        for m in re.finditer(r'<item type="DefineShape\d?Tag"[^>]*shapeId="(\d+)"[^>]*>(?:\s*<edgeBounds[^>]*/>)?\s*<shapeBounds[^>]*Xmax="(-?\d+)" Xmin="(-?\d+)" Ymax="(-?\d+)" Ymin="(-?\d+)"', x):
            sid, xmax, xmin, ymax, ymin = m.groups(); bounds[int(sid)] = (int(xmin)/20, int(ymin)/20, int(xmax)/20, int(ymax)/20)
        # sprites de una sola forma (zonas)
        sprite_shape = {}
        for m in re.finditer(r'<item type="DefineSpriteTag"[^>]*spriteId="(\d+)"[^>]*>(.*?)</subTags>', x, re.S):
            ids = re.findall(r'characterId="(\d+)"', m.group(2))
            if len(ids) == 1: sprite_shape[int(m.group(1))] = int(ids[0])
        # el sprite que contiene "illu" en la raíz: el último DefineSprite con varias colocaciones
        sprites = list(re.finditer(r'<item type="DefineSpriteTag"[^>]*spriteId="(\d+)"[^>]*>(.*?)</subTags>', x, re.S))
        illu = max(sprites, key=lambda m: m.group(2).count("PlaceObject"))
        layers = []
        for m in re.finditer(r'<item type="PlaceObject\d?Tag"([^>]*)>(.*?)</item>', illu.group(2), re.S):
            a, body = m.groups()
            cid = int(re.search(r'characterId="(\d+)"', a).group(1)); depth = int(re.search(r'depth="(\d+)"', a).group(1))
            nm = re.search(r'name="([^"]*)"', a); nm = nm.group(1) if nm else None
            mt = re.search(r'<matrix[^>]*>', body).group(0)
            sx = float(re.search(r'scaleX="([^"]*)"', mt).group(1)) if 'hasScale="true"' in mt else 1.0
            sy = float(re.search(r'scaleY="([^"]*)"', mt).group(1)) if 'hasScale="true"' in mt else 1.0
            tx = int(re.search(r'translateX="(-?\d+)"', mt).group(1))/20; ty = int(re.search(r'translateY="(-?\d+)"', mt).group(1))/20
            sid = sprite_shape.get(cid, cid)
            if sid not in bounds: continue
            x0, y0, x1, y1 = bounds[sid]
            png = d / f"{sid}.png"
            if not png.exists(): continue
            layers.append(dict(depth=depth, zone=nm, png=str(png), x=tx + x0*sx, y=ty + y0*sy, w=(x1-x0)*sx, h=(y1-y0)*sy))
        layers.sort(key=lambda l: l["depth"])
        res[name] = layers
        print(name, [(l["zone"], round(l["w"])) for l in layers], flush=True)
json.dump(res, open(OUT/"layers.json","w"), indent=1)
