# Monta las maquetas:
#  - pippop-creacion.html: template.html con img.json, datos y ventanas incrustados; las imágenes van aparte (hud/, win/, login/, srv/, spr/).
#  - pippop-maquetas.html: igual pero autocontenido (todas las imágenes y sprites en data URI) para enviarlo como un solo fichero.
import base64, json, pathlib, re
R = pathlib.Path(__file__).resolve().parent.parent
s = (R / "template.html").read_text()
for k, f in [("/*IMAGES*/", "img.json"), ("/*WINDATA*/", "win/windata.js"), ("/*VENTANAS*/", "win/ventanas.js"), ("/*FIGHTDATA*/", "fight/fightdata.js"), ("/*COMBATE*/", "fight/combate.js"), ("/*NPCDATA*/", "npc/npcdata.js"), ("/*DIALOGOS*/", "npc/dialogos.js"), ("/*JOBDATA*/", "win/jobdata.js"), ("/*OFICIOS*/", "job/oficios.js"), ("/*MENUDATA*/", "menu/menudata.js"), ("/*WORLDMAP*/", "menu/worldmap.js"), ("/*MENUS*/", "menu/menus.js"), ("/*SHOPDATA*/", "shop/shopdata.js"), ("/*COMERCIO*/", "shop/comercio.js"), ("/*RIDEDATA*/", "ride/ridedata.js"), ("/*MONTURAS*/", "ride/monturas.js")]:
    assert s.count(k) == 1, k
    s = s.replace(k, (R / f).read_text())
(R / "pippop-creacion.html").write_text(s)

uri = lambda p: "data:image/webp;base64," + base64.b64encode((R / p).read_bytes()).decode()
dyn = re.compile(r'(hud|win|login|srv|fight|npc|job)/([a-z]*)\$\{([^}]+)\}\.webp')
used = set()
for d, pre, _ in dyn.findall(s):
    used |= {str(p.relative_to(R)) for p in (R / d).glob(f"{pre}*.webp")}
used |= {str(p.relative_to(R)) for p in (R / 'npc').glob('a*.webp')}   # retratos de PNJ: la ruta viene de npc/npcdata.js
s1 = dyn.sub(lambda m: "${A('%s/%s' + (%s) + '.webp')}" % (m.group(1), m.group(2), m.group(3)), s)
for p in sorted(set(re.findall(r'url\(((?:hud|srv|login|win|fight|npc|job)/[\w.]+\.webp)\)', s1))):
    s1 = s1.replace(f"url({p})", f"url({uri(p)})")
spr = {p.stem: json.loads(p.read_text()) for p in (R / "spr").glob("*.json")}
s1 = s1.replace("fetch(`spr/${gfx}.json`)", "Promise.resolve({ ok: !!SPR[gfx], json: async () => SPR[gfx] })")
assets = {p: uri(p) for p in sorted(used)}
head = "<script>\nconst ASSET = " + json.dumps(assets) + ";\nconst A = p => ASSET[p] || p;\nconst SPR = " + json.dumps(spr, separators=(',', ':')) + ";\n</script>\n"
i = s1.index("<script>")
s1 = s1[:i] + head + s1[i:]
(R / "pippop-maquetas.html").write_text(s1)
print(len(s), len(s1), len(assets), len(spr))
