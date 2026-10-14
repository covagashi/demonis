/**
 * T8: recompone un frame desde las piezas (README §10). Construye un SVG con cada pieza como
 * `<image>` (una vez por textura en `<defs>` y un `<use>` por colocación) y lo rasteriza con
 * resvg. Sirve para comparar con el frame completo de arakne y para los mosaicos de tintes.
 */
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import type { PixiSheet } from "../atlas/pixi-sheet";
import { formatNumber } from "../vector/matrix";
import type {
  AccessoryMeta,
  CxJson,
  Matrix6,
  PartDef,
  PartsSpriteMeta,
  PartsTimeline,
  Point,
  TrackPlacement,
} from "./types";

/**
 * `age`: subs por edad de la instancia (runtime); `arakne`: frame min(f, n-1) (oráculo); `tick`: el
 * frame de cada instancia lo da `ComposeOptions.tick` (un tick de `simulate`, sprint 13 T9).
 */
export type NestedFrameModel = "age" | "arakne" | "tick";

export interface ComposeTexture {
  /** data URL o ruta del PNG */
  href: string;
  /** tamaño en píxeles de textura (escala 2) */
  width: number;
  height: number;
  /** posición del (0,0) del carácter dentro de la textura, px de Flash */
  origin: Point;
}

/** Un accesorio ya cargado: su meta y sus texturas. */
export interface ComposeAccessory {
  meta: AccessoryMeta;
  texture(tex: string): ComposeTexture | undefined;
}

export type Colors = readonly [number | null, number | null, number | null];

export interface ComposeOptions {
  nested: NestedFrameModel;
  /** colores 0xRRGGBB por zona (null = textura original) */
  colors?: Colors;
  mountColors?: Colors;
  /** dirección 0..7 (huecos con fix usan mf en 3, 4 y 7) */
  direction?: number;
  /** escala de rasterizado del SVG resultante */
  scale: number;
  /** lienzo en px de Flash y posición del (0,0) del export; por defecto, los límites de la animación */
  canvas?: { width: number; height: number; originX: number; originY: number };
  /** accesorios por ranura (0 arma, 1 sombrero, 2 capa, 3 mascota, 4 escudo) */
  accessories?: Partial<Record<number, ComposeAccessory>>;
  /**
   * Con `nested: "tick"`: frame de cada instancia de sublínea por su clave de `simulate`
   * (`d|sub|i`, anidadas con `/`); una instancia ausente se dibuja en su frame 0.
   */
  tick?: { subs: ReadonlyMap<string, number> };
}

const f6 = (v: number): string => formatNumber(v);
const matrixAttr = (m: Matrix6): string =>
  `matrix(${m.map((v) => f6(v)).join(" ")})`;

function mul(a: Matrix6, b: Matrix6): Matrix6 {
  return [
    a[0] * b[0] + a[2] * b[1],
    a[1] * b[0] + a[3] * b[1],
    a[0] * b[2] + a[2] * b[3],
    a[1] * b[2] + a[3] * b[3],
    a[0] * b[4] + a[2] * b[5] + a[4],
    a[1] * b[4] + a[3] * b[5] + a[5],
  ];
}

const hex = (c: number): string =>
  `#${(c & 0xffffff).toString(16).padStart(6, "0")}`;

const pathParts = (d: string): number[] => d.split(".").map(Number);

/** ¿La máscara `c` (colocación con `clip`) recorta a `p`? (README §9, "Máscaras") */
function maskedBy(c: TrackPlacement, p: TrackPlacement): boolean {
  if (c.clip === undefined || c === p) return false;
  const cd = pathParts(c.d);
  const pd = pathParts(p.d);
  const parent = cd.length - 1;
  if (pd.length <= parent) return false;
  for (let i = 0; i < parent; i++) if (cd[i] !== pd[i]) return false;
  const depth = pd[parent] as number;
  return depth > (cd[parent] as number) && depth <= c.clip;
}

interface Ctx {
  meta: PartsSpriteMeta;
  texture(tex: string): ComposeTexture | undefined;
  opts: ComposeOptions;
  defs: string[];
  defined: Set<string>;
  body: string[];
  filters: number;
  masks: number;
  /**
   * Región de los filtros de `cx` (en un `<g>`) y de las máscaras, que viven en el espacio de la raíz:
   * el lienzo con un margen. Con 3.000 px fijos resvg dejaba sin pintar el contenido con filtro
   * dentro de una máscara (`o1542`, sprint 13 T9). Los filtros de tinte y blanco van en el `<use>`
   * (espacio local de la textura) y siguen con 3.000 px.
   */
  region: string;
}

function defTexture(ctx: Ctx, name: string, t: ComposeTexture): string {
  const id = `t_${name}`;
  if (!ctx.defined.has(id)) {
    ctx.defined.add(id);
    ctx.defs.push(
      `<image id="${id}" href="${t.href}" x="${f6(-t.origin[0])}" y="${f6(-t.origin[1])}" width="${f6(t.width / 2)}" height="${f6(t.height / 2)}"/>`,
    );
  }
  return id;
}

function tintFilter(ctx: Ctx, color: number): string {
  const id = `f${ctx.filters++}`;
  ctx.defs.push(
    `<filter id="${id}" filterUnits="userSpaceOnUse" x="-1500" y="-1500" width="3000" height="3000" color-interpolation-filters="sRGB"><feFlood flood-color="${hex(color)}" result="c"/><feComposite in="c" in2="SourceAlpha" operator="in"/></filter>`,
  );
  return id;
}

function cxFilter(ctx: Ctx, cx: CxJson): string {
  const id = `f${ctx.filters++}`;
  // Flash aplica la transformación al color del relleno antes de la cobertura: con la textura ya
  // rasterizada, la suma de alfa se convierte en factor (a' = a * (mul + add / 255)); sumada tal
  // cual, teñiría el rectángulo transparente de la textura (README §9, revisión T8)
  const row = (i: number): string =>
    i === 3
      ? `0 0 0 ${f6((cx.mul[3] as number) + (cx.add[3] as number) / 255)} 0`
      : [0, 1, 2, 3]
          .map((j) => (j === i ? f6(cx.mul[i] as number) : "0"))
          .concat(f6((cx.add[i] as number) / 255))
          .join(" ");
  ctx.defs.push(
    `<filter id="${id}" filterUnits="userSpaceOnUse" ${ctx.region} color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="${[0, 1, 2, 3].map(row).join(" ")}"/></filter>`,
  );
  return id;
}

function whiteFilter(ctx: Ctx): string {
  const id = "fw";
  if (!ctx.defined.has(id)) {
    ctx.defined.add(id);
    ctx.defs.push(
      `<filter id="${id}" filterUnits="userSpaceOnUse" x="-1500" y="-1500" width="3000" height="3000" color-interpolation-filters="sRGB"><feFlood flood-color="#ffffff" result="c"/><feComposite in="c" in2="SourceAlpha" operator="in"/></filter>`,
    );
  }
  return id;
}

interface Inherit {
  zone?: { zone: number; source: "self" | "mount" };
  /** transformación de color acumulada de las sublíneas que contienen a la colocación */
  cx?: CxJson;
}

/**
 * Concatena transformaciones de color como Flash: primero la interior y luego la exterior. Se
 * aplica una sola `feColorMatrix` por pieza: con filtros anidados, resvg dejaba la pieza vacía (el
 * polvo de `1275.swf walkR`, revisión T8).
 */
export function concatCx(
  outer: CxJson | undefined,
  inner: CxJson | undefined,
): CxJson | undefined {
  if (!outer) return inner;
  if (!inner) return outer;
  const o = (k: "mul" | "add", i: number): number => outer[k][i] as number;
  const n = (k: "mul" | "add", i: number): number => inner[k][i] as number;
  return {
    mul: [0, 1, 2, 3].map((i) => o("mul", i) * n("mul", i)) as CxJson["mul"],
    add: [0, 1, 2, 3].map(
      (i) => o("mul", i) * n("add", i) + o("add", i),
    ) as CxJson["add"],
  };
}

function colorFor(
  ctx: Ctx,
  zone: number,
  source: "self" | "mount",
): number | null {
  const own = ctx.opts.colors?.[zone - 1] ?? null;
  if (source === "mount") return ctx.opts.mountColors?.[zone - 1] ?? own;
  return own;
}

function drawImage(
  ctx: Ctx,
  out: string[],
  texName: string,
  t: ComposeTexture,
  m: Matrix6,
  filterId: string | null,
): void {
  const id = defTexture(ctx, texName, t);
  const use = `<use href="#${id}" transform="${matrixAttr(m)}"${filterId ? ` filter="url(#${filterId})"` : ""}/>`;
  out.push(use);
}

function drawPiece(
  ctx: Ctx,
  out: string[],
  def: PartDef,
  pl: Extract<TrackPlacement, { part: string }>,
  m: Matrix6,
  inherit: Inherit,
  whiteOnly: boolean,
): void {
  if (!("tex" in def)) return;
  let texName = def.tex;
  let filterId: string | null = null;
  const zone =
    inherit.zone ??
    ("zone" in def ? { zone: def.zone, source: def.zoneSource } : undefined);
  if (whiteOnly) {
    filterId = whiteFilter(ctx);
  } else if (zone) {
    const color = colorFor(ctx, zone.zone, zone.source);
    if (color !== null) {
      texName = `${def.tex}m`;
      filterId = tintFilter(ctx, color);
    }
  }
  const t0 = ctx.texture(texName);
  if (!t0) return;
  // textura rasterizada a escala 2 * res (README §9): se dibuja con su tamaño en px de Flash
  const res = def.res ?? 1;
  const t: ComposeTexture =
    res === 1
      ? t0
      : {
          ...t0,
          width: t0.width / res,
          height: t0.height / res,
          origin: [t0.origin[0] / res, t0.origin[1] / res],
        };
  const inner: string[] = [];
  drawImage(ctx, inner, texName, t, m, filterId);
  const cx = concatCx(inherit.cx, pl.cx);
  if (cx && !whiteOnly && inner.length > 0) {
    const id = cxFilter(ctx, cx);
    out.push(`<g filter="url(#${id})">${inner.join("")}</g>`);
  } else out.push(...inner);
}

function subFrame(
  ctx: Ctx,
  sub: PartsTimeline,
  rootFrame: number,
  age: number,
  key: string,
): number {
  const n = sub.frames + sub.deadFrames;
  if (ctx.opts.nested === "tick") return ctx.opts.tick?.subs.get(key) ?? 0;
  if (ctx.opts.nested === "arakne") return Math.min(rootFrame, n - 1);
  return age % Math.max(1, n);
}

/** Edad (frames consecutivos presentes hasta `f`) de la instancia de una sublínea. */
function ageOf(
  tl: PartsTimeline,
  f: number,
  d: string,
  sub: string,
  i: number,
): number {
  let age = 0;
  for (let g = f - 1; g >= 0; g--) {
    const here = (tl.track[g] ?? []).some(
      (p) => "sub" in p && p.d === d && p.sub === sub && p.i === i,
    );
    if (!here) break;
    age += 1;
  }
  return age;
}

function drawTimeline(
  ctx: Ctx,
  out: string[],
  tl: PartsTimeline,
  f: number,
  rootFrame: number,
  parent: Matrix6,
  inherit: Inherit,
  whiteOnly: boolean,
  prefix = "",
): void {
  const frame = tl.track[Math.min(f, tl.track.length - 1)] ?? [];
  const mirror = [3, 4, 7].includes(ctx.opts.direction ?? 1);
  // sub destino de `hide`: se queda en el frame 1 si el hueco tiene accesorio
  const hidden = new Set<string>();
  for (const pl of frame) {
    if (!("part" in pl)) continue;
    const def = ctx.meta.parts[pl.part];
    if (def && "accessorySlot" in def && def.hide) {
      const acc = ctx.opts.accessories?.[def.accessorySlot];
      if (acc) hidden.add(def.hide);
    }
  }
  const masks: { pl: TrackPlacement; id: string }[] = [];
  for (const pl of frame) {
    if (pl.clip !== undefined) {
      // máscara: la pieza en blanco dentro de <mask>
      const id = `mk${ctx.masks++}`;
      const inner: string[] = [];
      if ("part" in pl) {
        const def = ctx.meta.parts[pl.part];
        if (def) drawPiece(ctx, inner, def, pl, mul(parent, pl.m), {}, true);
      }
      ctx.defs.push(
        `<mask id="${id}" maskUnits="userSpaceOnUse" ${ctx.region}>${inner.join("")}</mask>`,
      );
      masks.push({ pl, id });
      continue;
    }
    const layer: string[] = [];
    if ("sub" in pl) {
      const sub = ctx.meta.subs[pl.sub];
      if (sub) {
        const key = `${prefix}${pl.d}|${pl.sub}|${pl.i}`;
        const sf =
          pl.name && hidden.has(pl.name)
            ? 1
            : pl.name && ctx.meta.parts && frameHasHole(frame, ctx, pl.name)
              ? 0
              : subFrame(
                  ctx,
                  sub,
                  rootFrame,
                  ageOf(tl, f, pl.d, pl.sub, pl.i),
                  key,
                );
        const cx = concatCx(inherit.cx, pl.cx);
        const zone = pl.zone
          ? { zone: pl.zone, source: pl.zoneSource ?? "self" }
          : inherit.zone;
        const subInherit: Inherit = {
          ...(zone ? { zone } : {}),
          ...(cx ? { cx } : {}),
        };
        drawTimeline(
          ctx,
          layer,
          sub,
          sf,
          rootFrame,
          mul(parent, pl.m),
          subInherit,
          whiteOnly,
          `${key}/`,
        );
      }
    } else {
      const def = ctx.meta.parts[pl.part];
      if (!def) continue;
      if ("accessorySlot" in def) {
        const acc = ctx.opts.accessories?.[def.accessorySlot];
        if (!acc) continue;
        const side = acc.meta.sides[def.side] ?? acc.meta.default;
        const t = acc.texture(side.tex);
        if (!t) continue;
        const m = def.fix && mirror && pl.mf ? pl.mf : pl.m;
        const id = defTexture(ctx, `acc_${acc.meta.symbol}_${side.tex}`, {
          ...t,
          origin: side.origin,
        });
        layer.push(
          `<use href="#${id}" transform="${matrixAttr(mul(parent, m))}"/>`,
        );
      } else if ("tex" in def) {
        drawPiece(ctx, layer, def, pl, mul(parent, pl.m), inherit, whiteOnly);
      }
    }
    // recortes activos
    let wrapped = layer.join("");
    for (const mk of masks) {
      if (maskedBy(mk.pl, pl))
        wrapped = `<g mask="url(#${mk.id})">${wrapped}</g>`;
    }
    out.push(wrapped);
  }
}

function frameHasHole(
  frame: readonly TrackPlacement[],
  ctx: Ctx,
  name: string,
): boolean {
  // el destino de `hide` sin accesorio se queda en el frame 0
  for (const pl of frame) {
    if (!("part" in pl)) continue;
    const def = ctx.meta.parts[pl.part];
    if (def && "accessorySlot" in def && def.hide === name) return true;
  }
  return false;
}

function regionOf(c: {
  width: number;
  height: number;
  originX: number;
  originY: number;
}): string {
  // el espejo (scale(-1 1)) invierte x: región simétrica en x
  const half = Math.max(c.originX, c.width - c.originX) + 8;
  return `x="${f6(-half)}" y="${f6(-c.originY - 8)}" width="${f6(2 * half)}" height="${f6(c.height + 16)}"`;
}

export function composeFrameSvg(
  meta: PartsSpriteMeta,
  anim: string,
  frame: number,
  texture: (tex: string) => ComposeTexture | undefined,
  opts: ComposeOptions,
): string {
  const a = meta.anims[anim];
  if (!a) throw new Error(`la animación ${anim} no existe`);
  const pad = 2;
  const b = a.boundsPx;
  const canvas = opts.canvas ?? {
    width: b[1] - b[0] + 2 * pad,
    height: b[3] - b[2] + 2 * pad,
    originX: -b[0] + pad,
    originY: -b[2] + pad,
  };
  const ctx: Ctx = {
    meta,
    texture,
    opts,
    defs: [],
    defined: new Set(),
    body: [],
    filters: 0,
    masks: 0,
    region: regionOf(canvas),
  };
  const out: string[] = [];
  drawTimeline(ctx, out, a, frame, frame, [1, 0, 0, 1, 0, 0], {}, false);
  const mirror = [3, 4, 7].includes(opts.direction ?? 1);
  const root = mirror
    ? `translate(${f6(canvas.width - canvas.originX)} ${f6(canvas.originY)}) scale(-1 1)`
    : `translate(${f6(canvas.originX)} ${f6(canvas.originY)})`;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${f6(canvas.width)}px" height="${f6(canvas.height)}px">`,
    `<defs>${ctx.defs.join("")}</defs>`,
    `<g transform="${root}">${out.join("")}</g>`,
    "</svg>",
  ].join("");
}

// ---------------------------------------------------------------------------
// Lectura de las texturas publicadas (los atlas WebP que escribe la etapa)
// ---------------------------------------------------------------------------

/** Texturas de una carpeta de salida (`meta.json` + `atlas-<n>.{webp,json}`), recortadas del atlas. */
export class AtlasReader {
  private readonly frames = new Map<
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
  private readonly pages = new Map<string, Buffer>();
  private readonly cache = new Map<string, ComposeTexture>();

  constructor(
    private readonly dir: string,
    atlases: readonly string[],
  ) {
    for (const a of atlases) {
      const sheet = JSON.parse(
        fs.readFileSync(path.join(dir, a), "utf8"),
      ) as PixiSheet;
      for (const [name, fr] of Object.entries(sheet.frames)) {
        this.frames.set(name, {
          image: sheet.meta.image,
          x: fr.frame.x,
          y: fr.frame.y,
          w: fr.frame.w,
          h: fr.frame.h,
          ax: fr.anchor.x,
          ay: fr.anchor.y,
        });
      }
    }
  }

  has(name: string): boolean {
    return this.frames.has(name);
  }

  /** Textura recortada de su página (PNG en un data URL). */
  async load(name: string): Promise<ComposeTexture | undefined> {
    const hit = this.cache.get(name);
    if (hit) return hit;
    const fr = this.frames.get(name);
    if (!fr) return undefined;
    let page = this.pages.get(fr.image);
    if (!page) {
      page = fs.readFileSync(path.join(this.dir, fr.image));
      this.pages.set(fr.image, page);
    }
    const png = await sharp(page)
      .extract({ left: fr.x, top: fr.y, width: fr.w, height: fr.h })
      .png()
      .toBuffer();
    const t: ComposeTexture = {
      href: `data:image/png;base64,${png.toString("base64")}`,
      width: fr.w,
      height: fr.h,
      origin: [(fr.ax * fr.w) / 2, (fr.ay * fr.h) / 2],
    };
    this.cache.set(name, t);
    return t;
  }

  /** Carga todas las texturas pedidas y devuelve el buscador síncrono que usa `composeFrameSvg`. */
  async preload(
    names: Iterable<string>,
  ): Promise<(tex: string) => ComposeTexture | undefined> {
    for (const n of names) await this.load(n);
    return (tex) => this.cache.get(tex);
  }

  names(): string[] {
    return [...this.frames.keys()];
  }
}
