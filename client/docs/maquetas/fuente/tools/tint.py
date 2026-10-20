# Variantes de un sprite de actor de Dofus para teñir sus zonas fuera del Flash:
#   orig (colores del SWF), k (todas las zonas en negro), w1/w2/w3 (zona z en blanco, el resto en negro).
# En el navegador: pixel = k + (wz - k) * color_z / 255 por zona (composición lineal exacta).
import os, re, subprocess, sys, pathlib, shutil
FF = sys.argv[1]; SWF = pathlib.Path(sys.argv[2]); OUT = pathlib.Path(sys.argv[3]); ANIMS = sys.argv[4].split(",")
OUT.mkdir(parents=True, exist_ok=True)
J = ["java", "-Djava.awt.headless=true", "-jar", FF]
xml = OUT / "s.xml"; scr = OUT / "scripts"
if not xml.exists(): subprocess.run(J + ["-swf2xml", str(SWF), str(xml)], capture_output=True, timeout=600)
if not scr.exists(): subprocess.run(J + ["-export", "script", str(scr), str(SWF)], capture_output=True, timeout=600)
x = xml.read_text(encoding="utf8")
zones = {}
for f in scr.rglob("*.as"):
    m = re.search(r"DefineSprite_(\d+)", str(f))
    if not m: continue
    for a in re.finditer(r"applyColor\(\s*(?:this\.)?([A-Za-z_][\w]*)\s*,\s*([123])\s*(?:,\s*(\w+))?\)", f.read_text(errors="ignore")):
        if (a.group(3) == "true") != (os.environ.get("RIDE") == "1"): continue   # zonas de montura solo con RIDE=1 (sprite de la montura)
        zones[(m.group(1), a.group(1))] = int(a.group(2))
# id de cada animación exportada
ids = {}
for m in re.finditer(r"<item>(\d+)</item>\s*</tags>\s*<names>\s*<item>([^<]+)</item>", x):
    ids[m.group(2)] = m.group(1)
for m in re.finditer(r"<tags>(.*?)</tags>\s*<names>(.*?)</names>", x, re.S):
    t = re.findall(r"<item>(\d+)</item>", m.group(1)); n = re.findall(r"<item>([^<]+)</item>", m.group(2))
    ids.update(dict(zip(n, t)))
CT = '<colorTransform type="CXFORMWITHALPHA" alphaMultTerm="256" redMultTerm="0" greenMultTerm="0" blueMultTerm="0" alphaAddTerm="0" redAddTerm="{v}" greenAddTerm="{v}" blueAddTerm="{v}" hasAddTerms="true" hasMultTerms="true" nbits="10"/>'
def variant(color_of_zone):
    def fix_sprite(sm):
        sid = sm.group(1); body = sm.group(0)
        def fix_place(pm):
            tag = pm.group(0)
            nm = re.search(r'name="([^"]+)"', tag.split(">", 1)[0])
            if not nm or (sid, nm.group(1)) not in zones: return tag
            v = color_of_zone(zones[(sid, nm.group(1))])
            head, rest = tag.split(">", 1) if not tag.split(">", 1)[0].endswith("/") else (tag[:-2], "</item>")
            head = head.replace('placeFlagHasColorTransform="false"', 'placeFlagHasColorTransform="true"')
            rest = re.sub(r"<colorTransform[^>]*/>", "", rest)
            return head + ">" + CT.format(v=v) + rest
        return re.sub(r'<item type="PlaceObject[23]?Tag"[^>]*?(?:/>|>.*?</item>)', fix_place, body, flags=re.S)
    return re.sub(r'<item type="DefineSpriteTag"[^>]*spriteId="(\d+)"[^>]*>.*?</subTags>', fix_sprite, x, flags=re.S)
VARS = {"orig": None, "k": lambda z: 0, "w1": lambda z: 255 if z == 1 else 0, "w2": lambda z: 255 if z == 2 else 0, "w3": lambda z: 255 if z == 3 else 0}
for v, fn in VARS.items():
    swf = SWF if fn is None else OUT / f"{v}.swf"
    if fn is not None and not swf.exists():
        (OUT / f"{v}.xml").write_text(variant(fn), encoding="utf8")
        subprocess.run(J + ["-xml2swf", str(OUT / f"{v}.xml"), str(swf)], capture_output=True, timeout=600)
        (OUT / f"{v}.xml").unlink()
    todo = [a for a in ANIMS if a in ids and not (OUT / f"{a}-{v}.png").exists()]
    if todo:
        tmp = OUT / f"tmp-{v}"
        subprocess.run(J + ["-format", "sprite:png", "-zoom", "7", "-selectid", ",".join(ids[a] for a in todo), "-export", "sprite", str(tmp), str(swf)], capture_output=True, timeout=900)
        for a in todo:
            src = tmp / f"DefineSprite_{ids[a]}" / "1.png"
            if not src.exists():
                c = sorted(tmp.glob(f"DefineSprite_{ids[a]}*/1.png")); src = c[0] if c else src
            if src.exists(): shutil.move(str(src), OUT / f"{a}-{v}.png")
        shutil.rmtree(tmp, ignore_errors=True)
print(SWF.name, "zonas", len(zones), "anims", [a for a in ANIMS if a in ids])
