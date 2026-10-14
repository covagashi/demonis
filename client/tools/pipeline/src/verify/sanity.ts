/**
 * Test 9.4 (sprint 10, T2): sanidad global sobre todas las texturas de `assets-out`. Recorre cada
 * atlas (su JSON y los píxeles de su página) y los WebP sueltos y aplica las reglas de A §9.4:
 *
 *  - `size`: ancho y alto > 0 y < 2.048 px a escala 2 (los fondos y los iconos de 64/128 no tienen tope);
 *  - `origin`: el (0,0) dentro del rectángulo del lienzo ampliado un 50 %;
 *  - `groundCenter`: un suelo de 1 frame y 53x27 +-3 tiene el origen a +-1 px del centro;
 *  - `empty`: ningún píxel con alfa (textura totalmente transparente);
 *  - `black`: textura totalmente negra y opaca.
 *
 * Una textura vacía se acepta si el aviso de la etapa que la produjo la explica (`shapes-warnings.json`,
 * `sprites-warnings.json`, `spells-warnings.json`) o si está en `known-issues.json`.
 *
 * Decisión provisional del orquestador: `origin` solo es un fallo en texturas completas (suelos,
 * objetos, fondos, iconos y frames horneados de sprites); en piezas de sprites y en frames de
 * hechizos el (0,0) cae legítimamente fuera de la pieza (una mano a 20 px del pie), así que se
 * cuenta pero no falla.
 */

import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

import type { PipelinePaths } from "../config";
import {
  isKnown,
  loadKnownIssues,
  type KnownIssue as ShapeKnown,
} from "../shapes/warnings";
import { toRel, walk } from "../util/fs";
import { type AtlasFrame, PageCache, readSheet } from "./atlas";
import { type KnownIssue, matchKnown } from "./known";

export type SanityRule =
  | "size"
  | "origin"
  | "groundCenter"
  | "empty"
  | "black"
  | "fileSize";

export interface Finding {
  rule: SanityRule;
  /** `<carpeta de la hoja>/<nombre>` o ruta del fichero */
  ruta: string;
  detail: string;
  status: "fail" | "known" | "explained";
  category?: string;
}

export interface CategoryStats {
  sheets: number;
  textures: number;
  /** píxeles de las texturas, para repartir el ahorro de la deduplicación */
  area: number;
  /** área de las texturas cuyo contenido ya salió antes (en esta categoría) */
  duplicateArea: number;
  explained: number;
  known: number;
  failures: number;
  /** fallos por regla */
  byRule: Record<string, number>;
  /** texturas de 1x1 transparentes aceptadas como marcador de vacío */
  emptyMarkers: number;
  /** `origin` fuera del rectángulo en piezas y frames de hechizo (solo informativo) */
  originInfo: number;
  /** bytes en disco de las páginas WebP */
  pageBytes: number;
}

export interface SanityReport {
  textures: number;
  pages: number;
  looseImages: number;
  byCategory: Record<string, CategoryStats>;
  failures: Finding[];
  failureCount: number;
  knownCount: number;
  explainedCount: number;
  /** contenido idéntico entre ficheros distintos (sha1 de los ficheros publicados) */
  duplicateFiles: { files: number; bytes: number };
  seconds: number;
  ok: boolean;
}

interface SheetRef {
  rel: string;
  category: string;
}

/** Categoría de una hoja según su ruta. */
function categoryOf(rel: string): string | null {
  const top = rel.split("/")[0] as string;
  // piezas de los objetos procedurales de mapa: no son texturas completas
  if (rel.startsWith("tiles/programs/")) return "tiles-programs";
  // objetos animados compuestos por piezas (sprint 13 T9): atlas de piezas, como los sprites
  if (rel.startsWith("tiles/composed/")) return "sprites";
  switch (top) {
    case "tiles":
      return "tiles";
    case "sprites":
    case "riders":
    case "creatures":
    case "auras":
      return "sprites";
    case "accessories":
      return "accessories";
    case "spells":
      return "spells";
    case "items":
    case "spellicons":
      return "icons-atlas";
    case "demonis":
      return "demonis";
    default:
      return null;
  }
}

function listSheets(paths: PipelinePaths): SheetRef[] {
  const out: SheetRef[] = [];
  for (const abs of walk(paths.out)) {
    const rel = toRel(abs, paths.out);
    if (!rel.endsWith(".json")) continue;
    const cat = categoryOf(rel);
    if (cat === null) continue;
    const base = path.posix.basename(rel);
    const isSheet =
      /^atlas-\d+\.json$/.test(base) ||
      (rel.startsWith("tiles/atlas/") &&
        /^(ground|object)-\d+\.json$/.test(base)) ||
      ((rel.startsWith("items/") || rel.startsWith("spellicons/")) &&
        /-(64|128)\.json$/.test(base)) ||
      /^portraits-\d+\.json$/.test(base);
    if (isSheet) out.push({ rel, category: cat });
  }
  return out;
}

interface Explained {
  /** texturas vacías que el aviso de una etapa explica: `<carpeta>/<nombre>` */
  empty: Set<string>;
}

function emptyExplanations(paths: PipelinePaths): Explained {
  const empty = new Set<string>();
  const readJson = <T>(f: string): T | undefined => {
    try {
      return JSON.parse(
        fs.readFileSync(path.join(paths.build, f), "utf8"),
      ) as T;
    } catch {
      return undefined;
    }
  };
  const sh = readJson<{
    warnings: { rule: string; texture: string; explained?: string }[];
  }>("shapes-warnings.json");
  for (const w of sh?.warnings ?? []) {
    if (w.rule === "empty" || w.rule === "arakneEmpty") {
      empty.add(`tiles/atlas/${w.texture}`);
      empty.add(`#${w.texture}`);
    }
  }
  const pieces = (file: string, dirOf: (f: string) => string | null): void => {
    const w = readJson<{
      warnings: { code: string; file: string; detail: string }[];
    }>(file);
    for (const x of w?.warnings ?? []) {
      if (x.code !== "emptyPiece") continue;
      const dir = dirOf(x.file);
      if (!dir) continue;
      // `p12r0` o `3 de 50: p22r0, p22r21845` (hechizos)
      const names = x.detail.includes(":")
        ? (x.detail.split(":")[1] ?? "")
        : x.detail;
      for (const n of names
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)) {
        empty.add(`${dir}/${n}`);
        empty.add(`${dir}/${n}m`);
      }
    }
  };
  pieces("sprites-warnings.json", (f) => {
    const m =
      /^clips\/(sprites\/chevauchor|sprites|auras|creatures)\/(.+)\.swf$/.exec(
        f,
      );
    if (!m) return null;
    const kind = m[1] === "sprites/chevauchor" ? "riders" : (m[1] as string);
    return `${kind}/${m[2]}`;
  });
  pieces("spells-warnings.json", (f) => {
    const m = /^clips\/spells\/(.+)\.swf$/.exec(f);
    return m ? `spells/${m[1]}` : null;
  });
  return { empty };
}

/** `sha1` de los píxeles de un frame (clave de deduplicación). */
function frameHash(
  page: { data: Buffer; width: number },
  r: { x: number; y: number; w: number; h: number },
): string {
  const h = createHash("sha1");
  h.update(`${r.w}x${r.h}:`);
  for (let y = 0; y < r.h; y++) {
    const from = ((r.y + y) * page.width + r.x) * 4;
    h.update(page.data.subarray(from, from + r.w * 4));
  }
  return h.digest("hex");
}

/** ¿Hay algún píxel con alfa? ¿Es todo negro opaco? */
function pixelFlags(
  page: { data: Buffer; width: number },
  r: { x: number; y: number; w: number; h: number },
): { anyAlpha: boolean; allBlackOpaque: boolean } {
  let anyAlpha = false;
  let allBlack = true;
  for (let y = 0; y < r.h; y++) {
    let i = ((r.y + y) * page.width + r.x) * 4;
    for (let x = 0; x < r.w; x++, i += 4) {
      const a = page.data[i + 3] as number;
      if (a > 0) anyAlpha = true;
      if (
        allBlack &&
        !(
          a >= 250 &&
          (page.data[i] as number) <= 8 &&
          (page.data[i + 1] as number) <= 8 &&
          (page.data[i + 2] as number) <= 8
        )
      ) {
        allBlack = false;
      }
    }
  }
  return { anyAlpha, allBlackOpaque: allBlack };
}

const newStats = (): CategoryStats => ({
  sheets: 0,
  textures: 0,
  area: 0,
  duplicateArea: 0,
  explained: 0,
  known: 0,
  failures: 0,
  byRule: {},
  emptyMarkers: 0,
  originInfo: 0,
  pageBytes: 0,
});

export interface SanityOpts {
  known: KnownIssue[];
  /** como mucho N hojas por categoría (pruebas) */
  limitSheets?: number;
  /** máximo de fallos que se guardan con detalle */
  maxListed?: number;
  /** ejemplos por categoría y regla (por defecto 100) */
  perRule?: number;
  log?: (msg: string) => void;
}

/** Sha1 duplicado entre ficheros publicados (a partir de `manifest.json`, si existe). */
function duplicateFiles(paths: PipelinePaths): {
  files: number;
  bytes: number;
} {
  const p = path.join(paths.out, "manifest.json");
  if (!fs.existsSync(p)) return { files: 0, bytes: 0 };
  const m = JSON.parse(fs.readFileSync(p, "utf8")) as {
    files: Record<string, string>;
  };
  const by = new Map<string, string[]>();
  for (const [rel, h] of Object.entries(m.files)) {
    const l = by.get(h) ?? [];
    l.push(rel);
    by.set(h, l);
  }
  let files = 0;
  let bytes = 0;
  for (const l of by.values()) {
    if (l.length < 2) continue;
    for (const rel of l.slice(1)) {
      try {
        const size = fs.statSync(path.join(paths.out, ...rel.split("/"))).size;
        if (size > 0) {
          files++;
          bytes += size;
        }
      } catch {
        // fichero retirado desde el manifest
      }
    }
  }
  return { files, bytes };
}

export async function runSanity(
  paths: PipelinePaths,
  opts: SanityOpts,
): Promise<SanityReport> {
  const t0 = Date.now();
  const log = opts.log ?? (() => {});
  const maxListed = opts.maxListed ?? 700;
  const shapeKnown: ShapeKnown[] = loadKnownIssues();
  const explained = emptyExplanations(paths);
  const byCategory: Record<string, CategoryStats> = {};
  const stat = (c: string): CategoryStats => (byCategory[c] ??= newStats());
  const failures: Finding[] = [];
  const listedPerKey = new Map<string, number>();
  let failureCount = 0;
  let knownCount = 0;
  let explainedCount = 0;
  const seen = new Map<string, Set<string>>();

  const record = (
    category: string,
    rule: SanityRule,
    ruta: string,
    detail: string,
    isExplained: boolean,
    shapeW?: { texture: string; symbol: string },
  ): void => {
    const s = stat(category);
    if (isExplained) {
      s.explained++;
      explainedCount++;
      return;
    }
    const kn =
      matchKnown(opts.known, "9.4", ruta, rule) !== undefined ||
      (shapeW !== undefined &&
        (rule === "empty"
          ? ["empty", "arakneEmpty", "emptyArtwork", "emptyIcon"]
          : [rule]
        ).some((r) =>
          isKnown(
            {
              stage: "verify",
              texture: shapeW.texture,
              symbol: shapeW.symbol,
              rule: r,
              detail,
            },
            shapeKnown,
          ),
        ));
    if (kn) {
      s.known++;
      knownCount++;
      return;
    }
    s.failures++;
    s.byRule[rule] = (s.byRule[rule] ?? 0) + 1;
    failureCount++;
    // como mucho 100 ejemplos por categoría y regla
    const key = `${category}/${rule}`;
    const n = listedPerKey.get(key) ?? 0;
    if (n < (opts.perRule ?? 100) && failures.length < maxListed) {
      listedPerKey.set(key, n + 1);
      failures.push({ rule, ruta, detail, status: "fail", category });
    }
  };

  // suelos de 1 frame (regla groundCenter)
  const singleGround = new Set<string>();
  const tilesPath = path.join(paths.out, "tiles", "tiles.json");
  if (fs.existsSync(tilesPath)) {
    const t = JSON.parse(fs.readFileSync(tilesPath, "utf8")) as {
      ground: Record<string, { tex?: string[]; isBackground?: boolean }>;
    };
    for (const [id, e] of Object.entries(t.ground)) {
      if (!e.isBackground && e.tex?.length === 1) singleGround.add(`g${id}_f1`);
    }
  }

  const sheets = listSheets(paths);
  const perCat = new Map<string, number>();
  const pages = new PageCache(paths.out);
  let textures = 0;
  let pageCount = 0;
  for (const sh of sheets) {
    const n = perCat.get(sh.category) ?? 0;
    if (opts.limitSheets !== undefined && n >= opts.limitSheets) continue;
    perCat.set(sh.category, n + 1);
    const cat = stat(sh.category);
    cat.sheets++;
    const frames = readSheet(paths.out, sh.rel);
    if (frames.length === 0) continue;
    const dir = path.posix.dirname(sh.rel);
    const seenHashes = seen.get(sh.category) ?? new Set<string>();
    seen.set(sh.category, seenHashes);
    // una página por hoja
    const image = (frames[0] as AtlasFrame).image;
    cat.pageBytes += fs.statSync(
      path.join(paths.out, ...image.split("/")),
    ).size;
    pageCount++;
    const page = await pages.raw(image);
    const scale = (frames[0] as AtlasFrame).scale;
    for (const f of frames) {
      textures++;
      cat.textures++;
      const ruta = `${dir}/${f.name}`;
      const symbol = f.name.split("_f")[0] as string;
      // iconos de objeto: la etapa los avisa como `items/<tipo>/<nombre>`
      const im = /^items\/([^/]+?)-(?:64|128)\.json$/.exec(sh.rel);
      const shapeW = im
        ? { texture: `items/${im[1]}/${f.name}`, symbol: `items/${im[1]}` }
        : { texture: f.name, symbol };
      const area = f.frame.w * f.frame.h;
      cat.area += area;
      // el frame debe caber en su página
      if (
        f.frame.w <= 0 ||
        f.frame.h <= 0 ||
        f.frame.x < 0 ||
        f.frame.y < 0 ||
        f.frame.x + f.frame.w > page.width ||
        f.frame.y + f.frame.h > page.height
      ) {
        record(
          sh.category,
          "size",
          ruta,
          `frame ${JSON.stringify(f.frame)} fuera de la página ${page.width}x${page.height}`,
          false,
          shapeW,
        );
        continue;
      }
      const flags = pixelFlags(page, f.frame);
      if (!flags.anyAlpha) {
        // un 1x1 transparente es el marcador de "nada que dibujar" de las etapas (frames horneados vacíos,
        // lados de accesorios sin contenido, piezas vacías): solo en los suelos y objetos hace falta que
        // el aviso de la etapa lo explique con la lista de visualización del SWF
        const marker =
          f.frame.w === 1 && f.frame.h === 1 && sh.category !== "tiles";
        if (marker) cat.emptyMarkers++;
        const ex =
          marker ||
          explained.empty.has(ruta) ||
          explained.empty.has(`#${f.name}`) ||
          (f.name.endsWith("m") &&
            explained.empty.has(`${dir}/${f.name.slice(0, -1)}`));
        record(
          sh.category,
          "empty",
          ruta,
          `textura de ${f.frame.w}x${f.frame.h} totalmente transparente`,
          ex,
          shapeW,
        );
        continue;
      }
      if (flags.allBlackOpaque && area > 4) {
        record(
          sh.category,
          "black",
          ruta,
          `textura de ${f.frame.w}x${f.frame.h} totalmente negra y opaca`,
          false,
          shapeW,
        );
      }
      const h = frameHash(page, f.frame);
      if (seenHashes.has(h)) cat.duplicateArea += area;
      else seenHashes.add(h);
      // tamaño del lienzo a escala 2: los iconos (escala 1) no tienen tope
      const W = f.source.w;
      const H = f.source.h;
      if (!(W > 0 && H > 0) || (scale === "2" && (W >= 2048 || H >= 2048))) {
        record(
          sh.category,
          "size",
          ruta,
          `lienzo de ${W}x${H} px a escala ${scale} (debe ser > 0 y < 2048)`,
          false,
          shapeW,
        );
      }
      // origen
      const ax = f.anchor.x;
      const ay = f.anchor.y;
      if (typeof ax === "number" && typeof ay === "number" && W > 0 && H > 0) {
        const ox = ax * W;
        const oy = ay * H;
        const outside =
          ox < -0.5 * W || ox > 1.5 * W || oy < -0.5 * H || oy > 1.5 * H;
        const complete =
          sh.category === "tiles" ||
          sh.category === "icons-atlas" ||
          sh.category === "demonis" ||
          (sh.category === "sprites" && /^f\d+$/.test(f.name));
        if (outside) {
          if (complete) {
            // los suelos y objetos se miden sobre el lienzo en px de Flash (como el aviso `origin` de la etapa)
            const k = scale === "2" ? 2 : 1;
            record(
              sh.category,
              "origin",
              ruta,
              `origen (${(ox / k).toFixed(2)}, ${(oy / k).toFixed(2)}) fuera del lienzo ${W / k}x${H / k} ampliado un 50 %`,
              false,
              shapeW,
            );
          } else {
            cat.originInfo++;
          }
        }
        if (sh.category === "tiles" && singleGround.has(f.name)) {
          const w = W / 2;
          const h2 = H / 2;
          if (
            Math.abs(w - 53) <= 3 &&
            Math.abs(h2 - 27) <= 3 &&
            (Math.abs(ox / 2 - w / 2) > 1.001 ||
              Math.abs(oy / 2 - h2 / 2) > 1.001)
          ) {
            record(
              sh.category,
              "groundCenter",
              ruta,
              `suelo de ${w}x${h2} con el origen en (${(ox / 2).toFixed(2)}, ${(oy / 2).toFixed(2)}), centro (${w / 2}, ${h2 / 2})`,
              false,
              shapeW,
            );
          }
        }
      }
    }
    if (pageCount % 100 === 0)
      log(`sanity: ${pageCount} páginas, ${textures} texturas`);
  }

  // imágenes sueltas: fondos, artworks e imágenes de Demonis
  let loose = 0;
  const looseRoots = ["backgrounds", "artworks", "demonis"];
  for (const root of looseRoots) {
    const dirAbs = path.join(paths.out, root);
    if (!fs.existsSync(dirAbs)) continue;
    const cat = stat(`loose-${root}`);
    for (const abs of walk(dirAbs)) {
      if (!abs.endsWith(".webp")) continue;
      const rel = toRel(abs, paths.out);
      // los WebP de páginas de atlas ya se revisaron
      if (
        /(^|\/)(atlas-\d+|portraits-\d+|(up|back)-(64|128)|\d+-(64|128))\.webp$/.test(
          rel,
        )
      )
        continue;
      const m = await sharp(abs).metadata();
      const w = m.width ?? 0;
      const h = m.height ?? 0;
      loose++;
      cat.textures++;
      cat.area += w * h;
      cat.pageBytes += fs.statSync(abs).size;
      if (!(w > 0 && h > 0)) {
        record(`loose-${root}`, "size", rel, `imagen de ${w}x${h}`, false);
        continue;
      }
      // artworks vacíos (1x1 transparentes): los explican los avisos de la etapa
      if (w * h <= 1) {
        record(
          `loose-${root}`,
          "empty",
          rel,
          "imagen de 1x1 (marcador de vacío)",
          false,
          {
            texture: rel,
            symbol: rel,
          },
        );
        continue;
      }
      const stats = await sharp(abs).stats();
      const hasAlpha = m.hasAlpha === true && stats.channels.length >= 4;
      const alphaMax = hasAlpha ? (stats.channels[3]?.max ?? 0) : 255;
      if (alphaMax === 0) {
        record(
          `loose-${root}`,
          "empty",
          rel,
          `imagen de ${w}x${h} totalmente transparente`,
          false,
          { texture: rel, symbol: rel },
        );
      } else {
        const rgbMax = Math.max(
          stats.channels[0]?.max ?? 0,
          stats.channels[1]?.max ?? 0,
          stats.channels[2]?.max ?? 0,
        );
        const alphaMin = hasAlpha ? (stats.channels[3]?.min ?? 0) : 255;
        if (rgbMax <= 8 && alphaMin >= 250) {
          record(
            `loose-${root}`,
            "black",
            rel,
            `imagen de ${w}x${h} totalmente negra y opaca`,
            false,
            { texture: rel, symbol: rel },
          );
        }
      }
    }
  }

  return {
    textures,
    pages: pageCount,
    looseImages: loose,
    byCategory,
    failures,
    failureCount,
    knownCount,
    explainedCount,
    duplicateFiles: duplicateFiles(paths),
    seconds: Math.round((Date.now() - t0) / 1000),
    ok: failureCount === 0,
  };
}
