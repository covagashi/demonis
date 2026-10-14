/**
 * Revisión visual de los efectos (sprint 09 T5): tiras de frames de 30 efectos, 10 por clase
 * (línea de tiempo, paramétricos y procedurales). Lo horneado se dibuja con los frames del atlas;
 * lo que tiene programa (procedurales y `needsProgram`) se ejecuta con `packages/effects-vm`
 * (script `packages/effects-vm/test/support/review-traces.ts`, lanzado como proceso porque el
 * pipeline no puede importar `packages/*`) y se recompone con las piezas `p<id>`/`p<id>r<ratio>`
 * del atlas publicado, es decir, con lo mismo que pintará el sprint 18.
 *
 *   pnpm pipeline spells-review   ->  BUILD/review/spells/t5/<gfx>-{bake,vm}.png, t5-<clase>.png,
 *                                     index.json; WebP pequeñas en sprints/reports/sprint-09/
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

import { Resvg } from "@resvg/resvg-js";
import sharp from "sharp";

import { PIPELINE_DIR, type PipelinePaths } from "../config";
import { ensureDir } from "../util/fs";
import { stableStringify } from "../util/json";
import {
  isAlias,
  isProgramSymbol,
  SPELL_META_FILE,
  SPELL_PROGRAM_FILE,
  type SpellMeta,
  type SpellSymbol,
} from "./types";

export type ReviewGroup = "timeline" | "parametric" | "procedural";

export interface ReviewPick {
  gfx: string;
  group: ReviewGroup;
  /**
   * displayType real: primer valor de `spells.spriteinfo` para `spells.sprite = gfx` en
   * `Demonis/00-kit/db-1.43.7/demonis_game.sql`; sin valor, el de los exports de `scenarios.ts`.
   */
  dt?: number;
  why: string;
}

/** Muestra de T5 (fija, para que las tiras se puedan comparar entre pasadas). */
export const T5_SELECTION: readonly ReviewPick[] = [
  { gfx: "108", group: "timeline", dt: 10, why: "línea de tiempo simple" },
  { gfx: "206", group: "timeline", dt: 11, why: "214 frames" },
  { gfx: "2003", group: "timeline", dt: 21, why: "displayType 21 sin shoot" },
  { gfx: "1213", group: "timeline", dt: 10, why: "166 frames" },
  { gfx: "4800", group: "timeline", dt: 10, why: "efecto de los 4800" },
  {
    gfx: "705",
    group: "timeline",
    dt: 10,
    why: "aproximado: condición opaca y random",
  },
  { gfx: "1101", group: "timeline", dt: 11, why: "aproximado: random" },
  {
    gfx: "511",
    group: "timeline",
    dt: 11,
    why: "aproximado: RemoveSprite que el horneado no ve",
  },
  { gfx: "1001", group: "timeline", dt: 11, why: "aproximado: onClipEvent" },
  {
    gfx: "2019",
    group: "timeline",
    dt: 30,
    why: "aproximado: proyectil con move y shoot",
  },
  {
    gfx: "1009",
    group: "parametric",
    dt: 51,
    why: "anclado a cellFrom (test de T2)",
  },
  { gfx: "309", group: "parametric", dt: 51, why: "anclado" },
  { gfx: "2005", group: "parametric", dt: 51, why: "anclado con shoot" },
  { gfx: "505", group: "parametric", dt: 51, why: "anclado" },
  {
    gfx: "2068",
    group: "parametric",
    dt: 51,
    why: "anclado y aproximado, shoot",
  },
  {
    gfx: "1010",
    group: "parametric",
    dt: 51,
    why: "anclado y aproximado (random)",
  },
  {
    gfx: "604",
    group: "parametric",
    dt: 41,
    why: "desviado: angle y level, duplicate",
  },
  {
    gfx: "912",
    group: "parametric",
    dt: 51,
    why: "desviado: angle y dos anclas",
  },
  {
    gfx: "709",
    group: "parametric",
    dt: 51,
    why: "desviado: dos clips en dos celdas",
  },
  {
    gfx: "2045",
    group: "parametric",
    dt: 51,
    why: "desviado: anclas en acciones de clip",
  },
  { gfx: "1214", group: "procedural", dt: 51, why: "3 botones" },
  { gfx: "2116", group: "procedural", why: "filtros (SWF 8)" },
  { gfx: "1207", group: "procedural", dt: 51, why: "357 morph por ratio" },
  {
    gfx: "1210",
    group: "procedural",
    dt: 40,
    why: "más de 150 hojas, duplicate",
  },
  {
    gfx: "911",
    group: "procedural",
    dt: 51,
    why: "attachMovie(cercle) sin export",
  },
  { gfx: "601", group: "procedural", dt: 31, why: "nunca se borra" },
  { gfx: "213", group: "procedural", dt: 10, why: "MAth en SWF 7" },
  {
    gfx: "202",
    group: "procedural",
    dt: 11,
    why: "variable end, muchas hojas",
  },
  { gfx: "2040", group: "procedural", dt: 30, why: "proyectil" },
  { gfx: "306", group: "procedural", dt: 21, why: "displayType 21 con shoot" },
];

const COLS = 8;
const CELL = 150;
const HEAD = 22;
const PICKS = 16;
const ANGLE = 30;
const DIST = 200;
const TARGET = {
  x: Math.round(DIST * Math.cos((ANGLE * Math.PI) / 180) * 100) / 100,
  y: Math.round(DIST * Math.sin((ANGLE * Math.PI) / 180) * 100) / 100,
};

export interface KnownSpellIssue {
  /** `gfx` */
  match: string;
  reason: string;
  firma: string;
}

export function loadSpellKnownIssues(): KnownSpellIssue[] {
  const p = path.join(PIPELINE_DIR, "spells", "known-issues.json");
  if (!fs.existsSync(p)) return [];
  const raw = JSON.parse(fs.readFileSync(p, "utf8")) as KnownSpellIssue[];
  for (const k of raw) {
    if (!k.match || !k.reason || !k.firma) {
      throw new Error(
        `spells/known-issues.json: entrada inválida ${JSON.stringify(k)}`,
      );
    }
  }
  return raw;
}

// ---------------------------------------------------------------------------
// Texturas
// ---------------------------------------------------------------------------

interface Tex {
  /** PNG a escala 2 */
  png: Buffer;
  /** tamaño en px de Flash */
  w: number;
  h: number;
  /** posición del (0,0) de la pieza dentro de la textura, en px de Flash */
  ox: number;
  oy: number;
}

class Textures {
  private frames = new Map<
    string,
    {
      image: string;
      x: number;
      y: number;
      w: number;
      h: number;
      ax: number;
      ay: number;
    }
  >();
  private pages = new Map<string, Buffer>();
  private cache = new Map<string, Tex | null>();

  constructor(
    private readonly dir: string,
    atlases: readonly string[],
  ) {
    for (const a of atlases) {
      const sheet = JSON.parse(fs.readFileSync(path.join(dir, a), "utf8")) as {
        meta: { image: string };
        frames: Record<
          string,
          {
            frame: { x: number; y: number; w: number; h: number };
            anchor?: { x: number; y: number };
          }
        >;
      };
      for (const [name, fr] of Object.entries(sheet.frames)) {
        this.frames.set(name, {
          image: sheet.meta.image,
          ...fr.frame,
          ax: fr.anchor?.x ?? 0,
          ay: fr.anchor?.y ?? 0,
        });
      }
    }
  }

  async get(name: string): Promise<Tex | null> {
    if (this.cache.has(name)) return this.cache.get(name) ?? null;
    const fr = this.frames.get(name);
    let tex: Tex | null = null;
    if (fr && fr.w > 1 && fr.h > 1) {
      let page = this.pages.get(fr.image);
      if (!page) {
        page = fs.readFileSync(path.join(this.dir, fr.image));
        this.pages.set(fr.image, page);
      }
      const png = await sharp(page)
        .extract({ left: fr.x, top: fr.y, width: fr.w, height: fr.h })
        .png()
        .toBuffer();
      tex = {
        png,
        w: fr.w / 2,
        h: fr.h / 2,
        ox: (fr.ax * fr.w) / 2,
        oy: (fr.ay * fr.h) / 2,
      };
    }
    this.cache.set(name, tex);
    return tex;
  }
}

// ---------------------------------------------------------------------------
// Tiras
// ---------------------------------------------------------------------------

/** Hoja de una celda: textura, matriz en px de Flash, color y máscaras (formato de las trazas). */
interface Item {
  tex: string;
  m: number[];
  cx?: number[];
  mask?: number;
  masks?: number[];
}

interface Cell {
  label: string;
  items: Item[];
}

/** Hoja de la traza `[pieza, a, b, c, d, tx, ty, cx?, [-1, mask]?, [-2, ...masks]?]`. */
type TraceClip = (string | number | number[])[];

function itemOfClip(c: TraceClip): Item {
  const it: Item = { tex: `p${c[0]}`, m: c.slice(1, 7) as number[] };
  for (const extra of c.slice(7)) {
    if (!Array.isArray(extra)) continue;
    if (extra[0] === -1) it.mask = extra[1] as number;
    else if (extra[0] === -2) it.masks = extra.slice(1);
    else it.cx = extra;
  }
  return it;
}

async function renderStrip(
  title: string,
  cells: Cell[],
  textures: Textures,
  marks: { x: number; y: number; color: string }[],
): Promise<Buffer> {
  // encuadre común: hojas de todas las celdas y las marcas
  let box = [
    Number.POSITIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
    Number.POSITIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
  ];
  const grow = (x: number, y: number): void => {
    box = [
      Math.min(box[0] as number, x),
      Math.max(box[1] as number, x),
      Math.min(box[2] as number, y),
      Math.max(box[3] as number, y),
    ];
  };
  // las marcas (origen y destino) no amplían el encuadre: se ven si caen dentro
  const used = new Map<string, Tex>();
  for (const cell of cells) {
    for (const it of cell.items) {
      const t = await textures.get(it.tex);
      if (!t) continue;
      used.set(it.tex, t);
      if (it.mask !== undefined) continue;
      const [a, b, c, d, tx, ty] = it.m as [
        number,
        number,
        number,
        number,
        number,
        number,
      ];
      for (const [x, y] of [
        [-t.ox, -t.oy],
        [t.w - t.ox, -t.oy],
        [-t.ox, t.h - t.oy],
        [t.w - t.ox, t.h - t.oy],
      ] as [number, number][]) {
        grow(a * x + c * y + tx, b * x + d * y + ty);
      }
    }
  }
  if (!Number.isFinite(box[0] as number)) box = [-10, 10, -10, 10];
  const bw = Math.max(1, (box[1] as number) - (box[0] as number));
  const bh = Math.max(1, (box[3] as number) - (box[2] as number));
  const k = Math.min((CELL - 12) / bw, (CELL - 26) / bh, 2);

  const rows = Math.ceil(cells.length / COLS);
  const W = COLS * CELL;
  const H = HEAD + rows * CELL;
  const defs: string[] = [];
  for (const [name, t] of used) {
    defs.push(
      `<image id="${name}" x="${-t.ox}" y="${-t.oy}" width="${t.w}" height="${t.h}" preserveAspectRatio="none" href="data:image/png;base64,${t.png.toString("base64")}"/>`,
    );
  }
  const body: string[] = [
    `<text x="6" y="15" font-size="13" fill="#e8e8e8">${esc(title)}</text>`,
  ];
  let fid = 0;
  cells.forEach((cell, i) => {
    const cx0 = (i % COLS) * CELL;
    const cy0 = HEAD + Math.floor(i / COLS) * CELL;
    body.push(
      `<rect x="${cx0 + 1}" y="${cy0 + 1}" width="${CELL - 2}" height="${CELL - 2}" fill="#2a2d33"/>`,
      `<text x="${cx0 + 5}" y="${cy0 + 14}" font-size="11" fill="#bbb">${esc(cell.label)}</text>`,
    );
    const ox = cx0 + 6 - (box[0] as number) * k;
    const oy = cy0 + 20 - (box[2] as number) * k;
    const maskUses = new Map<number, string[]>();
    const items: { use: string; masks: number[] }[] = [];
    for (const it of cell.items) {
      if (!used.has(it.tex)) continue;
      let use = `<use href="#${it.tex}" transform="matrix(${it.m.join(" ")})"`;
      if (it.cx) {
        // La suma de alfa va solo a lo cubierto por la forma (en Flash fuera de la forma no hay
        // píxel): se pliega en el multiplicador, a' = a * (am + aa / 255), exacto con rellenos
        // opacos. Sumarla a toda la textura pinta su rectángulo (604).
        const [rm, gm, bm, am, ra, ga, ba, aa] = it.cx as number[];
        const id = `c${i}_${fid++}`;
        defs.push(
          `<filter id="${id}" x="-50%" y="-50%" width="200%" height="200%" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="${rm} 0 0 0 ${(ra ?? 0) / 255} 0 ${gm} 0 0 ${(ga ?? 0) / 255} 0 0 ${bm} 0 ${(ba ?? 0) / 255} 0 0 0 ${Math.max(0, (am ?? 1) + (aa ?? 0) / 255)} 0"/></filter>`,
        );
        use += ` filter="url(#${id})"`;
      }
      use += "/>";
      if (it.mask !== undefined) {
        maskUses.set(it.mask, [...(maskUses.get(it.mask) ?? []), use]);
      } else items.push({ use, masks: it.masks ?? [] });
    }
    const maskName = (n: number): string => `m${i}_${n}`;
    for (const [n, uses] of maskUses) {
      defs.push(
        `<mask id="${maskName(n)}" mask-type="alpha" style="mask-type:alpha" maskUnits="userSpaceOnUse" x="-8000" y="-8000" width="16000" height="16000">${uses.join("")}</mask>`,
      );
    }
    const markSvg = marks
      .map(
        (mk) =>
          `<path d="M${mk.x - 4 / k} ${mk.y}H${mk.x + 4 / k}M${mk.x} ${mk.y - 4 / k}V${mk.y + 4 / k}" stroke="${mk.color}" stroke-width="${1 / k}"/>`,
      )
      .join("");
    body.push(
      `<svg x="${cx0 + 1}" y="${cy0 + 1}" width="${CELL - 2}" height="${CELL - 2}" overflow="hidden"><g transform="matrix(${k} 0 0 ${k} ${ox - cx0 - 1} ${oy - cy0 - 1})">${markSvg}${items
        .map((it) =>
          it.masks.reduceRight(
            (inner, n) => `<g mask="url(#${maskName(n)})">${inner}</g>`,
            it.use,
          ),
        )
        .join("")}</g></svg>`,
    );
  });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>${defs.join("")}</defs><rect width="${W}" height="${H}" fill="#16181c"/>${body.join("")}</svg>`;
  // con fuentes del sistema para los rótulos (el rasterizado del pipeline no las carga)
  const img = new Resvg(svg, {
    font: { loadSystemFonts: true, defaultFontFamily: "Arial" },
  }).render();
  return Buffer.from(img.asPng());
}

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** `n` ticks repartidos de forma pareja, siempre con el primero y el último. */
export function evenTicks(frames: number, n = PICKS): number[] {
  if (frames <= n) return Array.from({ length: frames }, (_, i) => i);
  return Array.from({ length: n }, (_, i) =>
    Math.round((i * (frames - 1)) / (n - 1)),
  );
}

/** Símbolo horneado que se dibuja: la raíz, o `shoot` si la raíz no tiene nada que ver. */
function bakedSymbol(
  meta: SpellMeta,
): { name: string; sym: SpellSymbol } | null {
  const resolve = (name: string): SpellSymbol | null => {
    let s = meta.symbols[name];
    if (!s || isProgramSymbol(s)) return null;
    if (isAlias(s)) s = meta.symbols[s.alias];
    return s && !isProgramSymbol(s) && !isAlias(s) ? s : null;
  };
  const root = resolve("root");
  if (root && root.frames > 2) return { name: "root", sym: root };
  const shoot = resolve("shoot");
  if (shoot) return { name: "shoot", sym: shoot };
  return root ? { name: "root", sym: root } : null;
}

function bakedCells(sym: SpellSymbol): Cell[] {
  const evAt = new Map<number, string[]>();
  for (const e of sym.events) {
    evAt.set(e.f, [...(evAt.get(e.f) ?? []), e.type]);
  }
  const ticks = new Set(evenTicks(sym.bakedFrames.length));
  for (const e of sym.events) if (e.type === "end") ticks.add(e.f);
  return [...ticks]
    .filter((t) => t < sym.bakedFrames.length)
    .sort((a, b) => a - b)
    .map((t) => {
      const bf = sym.bakedFrames[t];
      const ev = evAt.get(t);
      return {
        label: `f${t}${ev ? ` ${ev.join(",")}` : ""}`,
        items: bf ? [{ tex: bf.tex, m: [1, 0, 0, 1, 0, 0] }] : [],
      };
    });
}

interface ReviewTraceFile {
  steps: number;
  doneAt: number | null;
  endAt: number[];
  events: { s: number; ev: { type: string; id?: string }[] }[];
  maxClips: number;
  picked: { s: number; ev?: { type: string }[]; c: TraceClip[] }[];
  warnings: Record<string, number>;
  unresolved: Record<string, number>;
}

export interface SpellReviewEntry {
  gfx: string;
  group: ReviewGroup;
  cls: string;
  dt: number;
  why: string;
  needsProgram: boolean;
  special: string[];
  bake?: { symbol: string; frames: number; end: number[]; remove: number[] };
  vm?: {
    steps: number;
    doneAt: number | null;
    endAt: number[];
    maxClips: number;
    warnings: Record<string, number>;
    unresolved: Record<string, number>;
  };
  known?: string;
}

export interface SpellReviewOutput {
  rows: number;
  file: string;
  code: number;
}

/** displayType por exports, como `defaultScenario` de `effects-vm/test/support/scenarios.ts`. */
function exportsDt(meta: SpellMeta): number {
  const has = (n: string): boolean => meta.symbols[n] !== undefined;
  if (has("move") && has("shoot")) return 30;
  if (has("duplicate")) return has("shoot") ? 41 : 40;
  if (has("shoot")) return 20;
  return 51;
}

export async function stageSpellsReview(
  paths: PipelinePaths,
): Promise<SpellReviewOutput> {
  const outDir = path.join(paths.build, "review", "spells", "t5");
  ensureDir(outDir);
  const repo = path.resolve(PIPELINE_DIR, "..", "..");
  const reportDir = path.join(repo, "sprints", "reports", "sprint-09");
  ensureDir(reportDir);
  const known = new Map(loadSpellKnownIssues().map((k) => [k.match, k]));

  const metas = new Map<string, SpellMeta>();
  const requests: unknown[] = [];
  for (const p of T5_SELECTION) {
    const dir = path.join(paths.out, "spells", p.gfx);
    const meta = JSON.parse(
      fs.readFileSync(path.join(dir, SPELL_META_FILE), "utf8"),
    ) as SpellMeta;
    metas.set(p.gfx, meta);
    if (meta.program) {
      const dt = p.dt ?? exportsDt(meta);
      const inputs: Record<string, unknown> = {
        level: 3,
        angle: ANGLE,
        displayType: dt,
        seed: 1,
      };
      if (dt === 50 || dt === 51) {
        inputs.cellFrom = { x: 0, y: 0 };
        inputs.cellTo = TARGET;
      }
      requests.push({
        gfx: p.gfx,
        program: path.join(dir, SPELL_PROGRAM_FILE),
        inputs,
        target: TARGET,
        picks: PICKS,
      });
    }
  }
  const selFile = path.join(outDir, "selection.json");
  fs.writeFileSync(selFile, `${JSON.stringify(requests, null, 1)}\n`);
  const log = execFileSync(
    process.execPath,
    [
      "--import",
      "tsx",
      path.join(
        "packages",
        "effects-vm",
        "test",
        "support",
        "review-traces.ts",
      ),
      selFile,
      outDir,
    ],
    { cwd: repo, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] },
  );
  process.stdout.write(log);

  const entries: SpellReviewEntry[] = [];
  const byGroup = new Map<ReviewGroup, Buffer[]>();
  for (const p of T5_SELECTION) {
    const meta = metas.get(p.gfx) as SpellMeta;
    const dir = path.join(paths.out, "spells", p.gfx);
    const textures = new Textures(dir, meta.atlases);
    const dt = p.dt ?? exportsDt(meta);
    const entry: SpellReviewEntry = {
      gfx: p.gfx,
      group: p.group,
      cls: meta.cls,
      dt,
      why: p.why,
      needsProgram: meta.needsProgram === true,
      special: [
        ...(meta.specialReasons ?? []),
        ...(meta.randomized ? ["random"] : []),
      ],
    };
    const k = known.get(p.gfx);
    if (k) entry.known = k.reason;
    const strips: Buffer[] = [];
    const baked = bakedSymbol(meta);
    if (baked) {
      const { name, sym } = baked;
      entry.bake = {
        symbol: name,
        frames: sym.bakedFrames.length,
        end: sym.events.filter((e) => e.type === "end").map((e) => e.f),
        remove: sym.events.filter((e) => e.type === "remove").map((e) => e.f),
      };
      const title = `${p.gfx} ${meta.cls} horneado (${name}, escenario por defecto${meta.anchor ? `, ancla ${meta.anchor}` : ""}): ${sym.bakedFrames.length} frames, end ${entry.bake.end.join(",") || "-"}, remove ${entry.bake.remove.join(",") || "-"}`;
      const png = await renderStrip(title, bakedCells(sym), textures, [
        { x: 0, y: 0, color: "#888" },
      ]);
      fs.writeFileSync(path.join(outDir, `${p.gfx}-bake.png`), png);
      strips.push(png);
    }
    if (meta.program) {
      const t = JSON.parse(
        fs.readFileSync(path.join(outDir, `${p.gfx}.trace.json`), "utf8"),
      ) as ReviewTraceFile;
      entry.vm = {
        steps: t.steps,
        doneAt: t.doneAt,
        endAt: t.endAt,
        maxClips: t.maxClips,
        warnings: t.warnings,
        unresolved: t.unresolved,
      };
      const title = `${p.gfx} ${meta.cls} programa (effects-vm, displayType ${dt}): ${t.steps} pasos, end ${t.endAt.join(",") || "-"}, fin ${t.doneAt ?? "-"}, máx ${t.maxClips} hojas`;
      const cells: Cell[] = t.picked.map((s) => ({
        label: `p${s.s}${s.ev ? ` ${s.ev.map((e) => e.type).join(",")}` : ""}`,
        items: s.c.map(itemOfClip),
      }));
      const marks = [{ x: 0, y: 0, color: "#888" }];
      if (dt !== 10 && dt !== 11 && dt !== 12)
        marks.push({ x: TARGET.x, y: TARGET.y, color: "#e05050" });
      const png = await renderStrip(title, cells, textures, marks);
      fs.writeFileSync(path.join(outDir, `${p.gfx}-vm.png`), png);
      strips.push(png);
    }
    byGroup.set(p.group, [...(byGroup.get(p.group) ?? []), ...strips]);
    entries.push(entry);
  }

  for (const [group, strips] of byGroup) {
    const metasH = await Promise.all(strips.map((s) => sharp(s).metadata()));
    const W = Math.max(...metasH.map((m) => m.width ?? 0));
    const H = metasH.reduce((n, m) => n + (m.height ?? 0), 0);
    let top = 0;
    const layers = strips.map((input, i) => {
      const l = { input, left: 0, top };
      top += metasH[i]?.height ?? 0;
      return l;
    });
    const mosaic = await sharp({
      create: {
        width: W,
        height: H,
        channels: 3,
        background: { r: 22, g: 24, b: 28 },
      },
    })
      .composite(layers)
      .png()
      .toBuffer();
    fs.writeFileSync(path.join(outDir, `t5-${group}.png`), mosaic);
    // copia pequeña para el informe: media escala, WebP q60
    await sharp(mosaic)
      .resize(Math.round(W / 2))
      .webp({ quality: 60 })
      .toFile(path.join(reportDir, `t5-${group}.webp`));
  }
  fs.writeFileSync(
    path.join(outDir, "index.json"),
    stableStringify({ cell: CELL, cols: COLS, entries }),
  );
  console.log(
    `spells-review: ${entries.length} efectos (${[...byGroup].map(([g, s]) => `${g} ${s.length} tiras`).join(", ")}) en ${outDir}`,
  );
  return { rows: entries.length, file: outDir, code: 0 };
}
