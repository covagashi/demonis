import re, subprocess, sys, pathlib
B = pathlib.Path(sys.argv[1]); S = pathlib.Path(sys.argv[2]); FF = sys.argv[3]; OUT = pathlib.Path(sys.argv[4]); OUT.mkdir(exist_ok=True)
for d in sorted(S.iterdir()):
    if not (d/"s.xml").exists(): continue
    x = (d/"s.xml").read_text(encoding="utf8")
    m = re.search(r'characterId="(\d+)"[^>]*name="illu"', x)
    if not m: print(d.name, "sin illu"); continue
    sid = m.group(1)
    tmp = d/"illu"
    subprocess.run(["java","-Djava.awt.headless=true","-jar",FF,"-format","sprite:png","-zoom","2","-selectid",sid,"-export","sprite",str(tmp),str(B/"slide"/f"{d.name}.swf")],capture_output=True,timeout=300)
    pngs = list(tmp.rglob("*.png"))
    if pngs:
        pngs[0].replace(OUT/f"{d.name}.png"); print(d.name, sid, "ok")
    else: print(d.name, sid, "sin png")
