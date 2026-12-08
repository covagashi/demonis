# Exporta los iconos de objetos (clips/items/<tipo>/<gfx>.swf) a win/it<id>.webp con FFDec.
# Algunos SWF traen el escenario (550x400) con fondo opaco: se quita por relleno desde las esquinas y se recorta.
import json, subprocess, sys, pathlib
from PIL import Image, ImageDraw
FF = str(pathlib.Path(__file__).resolve().parent / "../../../../tools/pipeline/vendor/ffdec/ffdec.jar")
CL = str(pathlib.Path(__file__).resolve().parents[5] / "Demonis/03-retro/resources/app/retroclient/clips/items")
it = json.load(open('win/items.json'))['items']
for i in sys.argv[1:]:
    v = it[i]; out = pathlib.Path(f'win/raw/{i}')
    if not out.exists():
        subprocess.run(['java', '-jar', FF, '-zoom', '3', '-export', 'frame', str(out), f"{CL}/{v['t']}/{v['g']}.swf"], capture_output=True, timeout=300)
    pngs = sorted(out.rglob('*.png'))
    if not pngs: print('SIN', i, v['t'], v['g']); continue
    im = Image.open(pngs[0]).convert('RGBA')
    if im.getpixel((0, 0))[3] == 255:
        w, h = im.size
        for c in [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1)]:
            ImageDraw.floodfill(im, c, (0, 0, 0, 0), thresh=8)
    bb = im.getchannel('A').getbbox(); im = im.crop(bb) if bb else im
    im.thumbnail((96, 96), Image.LANCZOS); im.save(f'win/it{i}.webp', quality=90); print(i, v.get('n'), im.size)
