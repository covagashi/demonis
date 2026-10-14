import fs from "node:fs";
import path from "node:path";
import sharp, { type OverlayOptions } from "sharp";

import type { PipelinePaths } from "../config";
import { rasterize } from "../raster/resvg";
import { parseSwf } from "../swf/parse";
import { ensureDir, toRel, walk } from "../util/fs";
import { stableStringify } from "../util/json";
import { loadCensus } from "./icon-common";
import type { TileEntry } from "./tiles";

/** Muestra visual de la etapa `shapes` para la revisión T8 (sprint 07): mosaicos en `BUILD/review/`. */

const CELL = 150;
const COLS = 12;

interface Sample {
  /** `g3`, `o26`, `icons/loader/IconFire`, `backgrounds/1` */
  label: string;
  group: string;
  note: string;
  /** PNG listo para el mosaico (RGBA, ya con tamaño original o reducido) */
  png: Buffer;
  /** posición del (0,0) dentro de la imagen, ya escalada, si se conoce */
  origin?: [number, number];
  /** comando para exportar el mismo símbolo con FFDec */
  ffdec?: string;
}

interface SheetFrame {
  frame: { x: number; y: number; w: number; h: number };
  sourceSize: { w: number; h: number };
  spriteSourceSize: { x: number; y: number; w: number; h: number };
  anchor: { x: number; y: number };
}

/** Elige `n` elementos repartidos de forma uniforme por la lista ordenada (determinista). */
export function evenly<T>(list: T[], n: number): T[] {
  if (n <= 0 || list.length === 0) return [];
  if (list.length <= n) return [...list];
  const out: T[] = [];
  for (let i = 0; i < n; i++) {
    out.push(list[Math.floor(((i + 0.5) * list.length) / n)] as T);
  }
  return out;
}

class AtlasReader {
  private readonly pages = new Map<
    string,
    { raw: Buffer; w: number; h: number }
  >();
  private readonly frames = new Map<string, { image: string; f: SheetFrame }>();

  constructor(
    private readonly outDir: string,
    sheets: string[],
  ) {
    for (const s of sheets) {
      const j = JSON.parse(
        fs.readFileSync(path.join(outDir, ...s.split("/")), "utf8"),
      ) as {
        frames: Record<string, SheetFrame>;
        meta: { image: string };
      };
      const dir = path.dirname(s);
      for (const [name, f] of Object.entries(j.frames)) {
        this.frames.set(name, { image: path.posix.join(dir, j.meta.image), f });
      }
    }
  }

  async texture(
    name: string,
  ): Promise<{ png: Buffer; origin: [number, number] } | null> {
    const e = this.frames.get(name);
    if (!e) return null;
    let page = this.pages.get(e.image);
    if (!page) {
      const { data, info } = await sharp(
        path.join(this.outDir, ...e.image.split("/")),
      )
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      page = { raw: data, w: info.width, h: info.height };
      // una sola página en memoria a la vez
      this.pages.clear();
      this.pages.set(e.image, page);
    }
    const { frame } = e.f;
    if (frame.x + frame.w > page.w || frame.y + frame.h > page.h) {
      throw new Error(
        `${name}: el frame ${JSON.stringify(frame)} no cabe en ${e.image} (${page.w}x${page.h})`,
      );
    }
    const png = await sharp(page.raw, {
      raw: { width: page.w, height: page.h, channels: 4 },
    })
      .extract({ left: frame.x, top: frame.y, width: frame.w, height: frame.h })
      .png()
      .toBuffer();
    // (0,0) del símbolo dentro de la textura recortada, en px de la textura
    const ox = e.f.anchor.x * e.f.sourceSize.w - e.f.spriteSourceSize.x;
    const oy = e.f.anchor.y * e.f.sourceSize.h - e.f.spriteSourceSize.y;
    return { png, origin: [ox, oy] };
  }
}

async function cellImage(s: Sample): Promise<Buffer> {
  const meta = await sharp(s.png).metadata();
  const w = meta.width ?? 1;
  const h = meta.height ?? 1;
  const k = Math.min(1, (CELL - 6) / w, (CELL - 6) / h);
  const rw = Math.max(1, Math.round(w * k));
  const rh = Math.max(1, Math.round(h * k));
  const left = Math.floor((CELL - rw) / 2);
  const top = Math.floor((CELL - rh) / 2);
  const resized =
    k < 1 ? await sharp(s.png).resize(rw, rh).png().toBuffer() : s.png;
  const layers: OverlayOptions[] = [{ input: resized, left, top }];
  if (s.origin) {
    const cx = Math.round(left + s.origin[0] * k);
    const cy = Math.round(top + s.origin[1] * k);
    const cross = `<svg xmlns="http://www.w3.org/2000/svg" width="${CELL}" height="${CELL}"><path d="M${cx - 5} ${cy}H${cx + 5}M${cx} ${cy - 5}V${cy + 5}" stroke="#ff2020" stroke-width="1" fill="none"/></svg>`;
    layers.push({ input: Buffer.from(cross), left: 0, top: 0 });
  }
  return sharp({
    create: {
      width: CELL,
      height: CELL,
      channels: 4,
      background: { r: 188, g: 188, b: 188, alpha: 1 },
    },
  })
    .composite(layers)
    .png()
    .toBuffer();
}

async function writeMosaic(file: string, samples: Sample[]): Promise<void> {
  const rows = Math.ceil(samples.length / COLS);
  const layers: OverlayOptions[] = [];
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i] as Sample;
    layers.push({
      input: await cellImage(s),
      left: (i % COLS) * (CELL + 2) + 2,
      top: Math.floor(i / COLS) * (CELL + 2) + 2,
    });
  }
  await sharp({
    create: {
      width: COLS * (CELL + 2) + 2,
      height: rows * (CELL + 2) + 2,
      channels: 4,
      background: { r: 255, g: 255, b: 255, alpha: 1 },
    },
  })
    .composite(layers)
    .png()
    .toFile(file);
}

const byNum = (a: string, b: string): number => Number(a) - Number(b);

export async function stageShapesReview(
  paths: PipelinePaths,
): Promise<{ code: number; dir: string }> {
  const t0 = Date.now();
  const dir = path.join(paths.build, "review");
  fs.rmSync(dir, { recursive: true, force: true });
  ensureDir(dir);
  const tilesPath = path.join(paths.out, "tiles", "tiles.json");
  if (!fs.existsSync(tilesPath))
    throw new Error("falta tiles/tiles.json: ejecuta shapes-tiles");
  const tiles = JSON.parse(fs.readFileSync(tilesPath, "utf8")) as {
    ground: Record<string, TileEntry>;
    object: Record<string, TileEntry>;
    duplicates: { id: string; files: string[]; chosen: string }[];
    atlases: string[];
  };
  const census = loadCensus(paths);
  const atlas = new AtlasReader(path.join(paths.out), tiles.atlases);
  const cls = new Map<string, string>();
  const fileOf = new Map<string, string>();
  const chosen = new Map(tiles.duplicates.map((d) => [d.id, d.chosen]));
  for (const f of census.files) {
    if (!f.symbols) continue;
    const prefix = f.category === "object" ? "o" : "g";
    const base = path.posix.basename(f.path);
    for (const [id, sym] of Object.entries(f.symbols)) {
      if (prefix === "o" && (chosen.get(id) ?? base) !== base) continue;
      cls.set(`${prefix}${id}`, sym.cls);
      fileOf.set(`${prefix}${id}`, f.path);
    }
  }
  const ffdecCache = new Map<string, Map<string, number>>();
  const characterId = (rel: string, id: string): number | undefined => {
    let m = ffdecCache.get(rel);
    if (!m) {
      const sw = parseSwf(
        fs.readFileSync(path.join(paths.rc, ...rel.split("/"))),
        { wantActions: false },
      );
      m = new Map(sw.exports);
      ffdecCache.set(rel, m);
    }
    return m.get(id);
  };
  const ffdecCmd = (label: string): string | undefined => {
    const rel = fileOf.get(label);
    if (!rel) return undefined;
    const cid = characterId(rel, label.slice(1));
    if (cid === undefined) return undefined;
    return `java -Xmx1536m -jar tools/pipeline/vendor/ffdec/ffdec.jar -format sprite:png -selectid ${cid} -export sprite <dir> ${rel}`;
  };

  const pick = (fam: "ground" | "object", c: string, n: number): string[] => {
    const prefix = fam === "ground" ? "g" : "o";
    const ids = Object.entries(tiles[fam])
      .filter(([id, e]) => !e.isBackground && cls.get(`${prefix}${id}`) === c)
      .map(([id]) => id)
      .sort(byNum);
    return evenly(ids, n);
  };

  async function collect(
    fam: "ground" | "object",
    plan: { cls: string; n: number }[],
    extraIds: string[] = [],
  ): Promise<Sample[]> {
    const prefix = fam === "ground" ? "g" : "o";
    const ids: { id: string; why: string }[] = [];
    const seen = new Set<string>();
    const add = (id: string, why: string): void => {
      if (!seen.has(id)) {
        seen.add(id);
        ids.push({ id, why });
      }
    };
    for (const id of extraIds) add(id, "duplicado");
    for (const p of plan)
      for (const id of pick(fam, p.cls, p.n)) add(id, p.cls);
    const out: Sample[] = [];
    for (const { id, why } of ids) {
      const e = tiles[fam][id];
      const name = e?.tex?.[0];
      const t = name ? await atlas.texture(name) : null;
      if (!t) continue;
      const ffdec = ffdecCmd(`${prefix}${id}`);
      out.push({
        label: `${prefix}${id}`,
        group: why,
        note: `${why} ${e?.kind ?? ""} f1 de ${e?.tex?.length ?? 0}`,
        png: t.png,
        origin: t.origin,
        ...(ffdec ? { ffdec } : {}),
      });
    }
    return out;
  }

  const ground = await collect("ground", [
    { cls: "static", n: 28 },
    { cls: "random_variant", n: 12 },
    { cls: "stop_multi", n: 4 },
    { cls: "random_child", n: 16 },
  ]);
  const dupIds = tiles.duplicates.map((d) => d.id).sort(byNum);
  const objects = await collect(
    "object",
    [
      { cls: "procedural", n: 7 },
      { cls: "stop_multi", n: 10 },
      { cls: "random_variant", n: 10 },
      { cls: "anim_loop", n: 10 },
      { cls: "anim_child", n: 10 },
      { cls: "random_child", n: 10 },
      { cls: "static", n: 58 },
    ],
    evenly(dupIds, 5),
  );

  // 20 iconos de UI (SVG de icons/), rasterizados con resvg a escala 2
  const iconsRoot = path.join(paths.out, "icons");
  const svgs = fs.existsSync(iconsRoot)
    ? [...walk(iconsRoot)]
        .map((a) => toRel(a, paths.out))
        .filter((r) => r.endsWith(".svg"))
        .sort()
    : [];
  const icons: Sample[] = [];
  for (const rel of evenly(svgs, 20)) {
    const svg = fs.readFileSync(
      path.join(paths.out, ...rel.split("/")),
      "utf8",
    );
    try {
      icons.push({
        label: rel,
        group: "icono",
        note: "SVG de UI a escala 2",
        png: rasterize(svg, 2).png,
      });
    } catch {
      // un SVG que resvg no pinta se omite del mosaico (queda en los avisos de la etapa)
    }
  }

  // 10 fondos
  const bgIndexPath = path.join(paths.out, "backgrounds", "index.json");
  const bgs: Sample[] = [];
  if (fs.existsSync(bgIndexPath)) {
    const index = JSON.parse(fs.readFileSync(bgIndexPath, "utf8")) as Record<
      string,
      { file: string; originPx: [number, number]; sizePx: [number, number] }
    >;
    const keys = Object.keys(index).sort();
    for (const k of evenly(keys, 10)) {
      const e = index[k] as {
        file: string;
        originPx: [number, number];
        sizePx: [number, number];
      };
      const png = await sharp(path.join(paths.out, ...e.file.split("/")))
        .resize(CELL - 6, CELL - 6, { fit: "inside" })
        .png()
        .toBuffer();
      bgs.push({
        label: `backgrounds/${k}`,
        group: "fondo",
        note: `tamaño ${e.sizePx.join("x")}, origen ${e.originPx.join(",")}`,
        png,
      });
    }
  }

  const sets: [string, Sample[]][] = [
    ["suelos", ground],
    ["objetos", objects],
    ["iconos", icons],
    ["fondos", bgs],
  ];
  const index: Record<
    string,
    { label: string; group: string; note: string; ffdec?: string }[]
  > = {};
  for (const [name, list] of sets) {
    await writeMosaic(path.join(dir, `${name}.png`), list);
    index[name] = list.map((s) => ({
      label: s.label,
      group: s.group,
      note: s.note,
      ...(s.ffdec ? { ffdec: s.ffdec } : {}),
    }));
  }
  fs.writeFileSync(
    path.join(dir, "index.json"),
    stableStringify({
      cell: CELL,
      columns: COLS,
      note: "Cada mosaico se lee por filas de 12 celdas, en el orden de la lista; la cruz roja es el (0,0) del símbolo.",
      mosaics: index,
    }),
  );
  console.log(
    `shapes-review: suelos=${ground.length} objetos=${objects.length} iconos=${icons.length} fondos=${bgs.length} en ${path.relative(process.cwd(), dir)}, ${((Date.now() - t0) / 1000).toFixed(0)} s`,
  );
  return { code: 0, dir };
}
