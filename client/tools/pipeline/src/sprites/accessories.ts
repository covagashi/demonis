/** T6: accesorios `<tipo>_<gfx>` (README §1, sprint "Etiquetas de los accesorios"). */
import fs from "node:fs";
import path from "node:path";

import type { AtlasInput } from "../atlas/pack";
import { WEBP_SPRITES } from "../atlas/webp";
import type { PipelinePaths } from "../config";
import { writeAtlas } from "../shapes/atlas-build";
import { loadCensus, swfAbs } from "../shapes/icon-common";
import { parseSwf } from "../swf/parse";
import type { SpriteDef, SwfFile } from "../swf/types";
import { ensureDir, globToRegExp } from "../util/fs";
import { sha1, sha1File } from "../util/hash";
import { stableStringify } from "../util/json";
import { exportSymbols } from "../vector/arakne";
import { spritesCacheTag } from "./cache";
import { type PieceTexture, textureFromSvg } from "./pieces";
import { validateAccessoryMeta } from "./schema";
import type { AccessoryMeta, SideTex, SpriteWarning } from "./types";

export interface AccessoriesResult {
  /** símbolos publicados en OUT/accessories/ */
  written: number;
  outOfChain: number;
  /** símbolos repetidos en varios ficheros (se queda el primero) */
  duplicates: number;
  warnings: SpriteWarning[];
  errors: string[];
}

const SYMBOL_RE = /^(\d+)_(\d+)$/;

interface Claim {
  symbol: string;
  type: number;
  gfx: number;
  file: string;
  abs: string;
  sha1: string;
  charId: number;
  inChain: boolean;
  swf: SwfFile;
}

/** Fotogramas con etiqueta: etiqueta -> primer frame (0-based), en orden de frame. */
export function labelFrames(sprite: SpriteDef): Map<string, number> {
  const out = new Map<string, number>();
  for (const [f, l] of [...sprite.labels].sort((a, b) => a[0] - b[0])) {
    if (!out.has(l)) out.set(l, f);
  }
  return out;
}

/** Orden de la cadena: el de las importaciones de `accessories.swf`, y luego lo que falte. */
function chainOrder(paths: PipelinePaths, chain: string[]): string[] {
  const swf = chain.find((p) => p.endsWith("/accessories.swf"));
  const order: string[] = [];
  if (swf) {
    const sw = parseSwf(fs.readFileSync(swfAbs(paths, swf)));
    for (const imp of sw.imports) {
      const rel = chain.find((p) => p.endsWith(`/${path.basename(imp.url)}`));
      if (rel && !order.includes(rel)) order.push(rel);
    }
  }
  const rest = chain
    .filter((p) => !order.includes(p))
    .sort((a, b) => (a < b ? -1 : 1));
  return [...order, ...rest];
}

/** Frames (0-based) que hacen falta de un símbolo: el 0 y el primero de cada etiqueta. */
export function neededFrames(claim: Claim): number[] {
  const ch = claim.swf.characters.get(claim.charId);
  if (ch?.kind !== "sprite") return [0];
  return [...new Set([0, ...labelFrames(ch.sprite).values()])].sort(
    (a, b) => a - b,
  );
}

/** Textura y firma de contenido de cada fotograma con etiqueta de un símbolo. */
async function renderSymbol(
  claim: Claim,
  svgs: string[] | undefined,
): Promise<{
  textures: Map<string, PieceTexture>;
  sides: Record<string, SideTex>;
  default: SideTex;
  sig: string;
}> {
  const ch = claim.swf.characters.get(claim.charId);
  if (ch?.kind !== "sprite") throw new Error(`${claim.symbol} no es un sprite`);
  const labels = labelFrames(ch.sprite);
  const needed = neededFrames(claim);
  if (!svgs || svgs.length !== needed.length)
    throw new Error("arakne no produjo todos los frames pedidos");
  const svgAt = (f: number): string => svgs[needed.indexOf(f)] as string;
  const textures = new Map<string, PieceTexture>();
  const sides: Record<string, SideTex> = {};
  const sigParts: string[] = [];
  for (const [label, f] of labels) {
    const svg = svgAt(f);
    sigParts.push(`${label}:${sha1(svg)}`);
    const t = await textureFromSvg(svg);
    textures.set(label, { name: label, ...t });
    sides[label] = { tex: label, origin: t.origin };
  }
  // frame 0: la etiqueta que lo cubre, o `_0`
  let def: SideTex;
  const first = [...labels].find(([, f]) => f === 0);
  if (first) def = sides[first[0]] as SideTex;
  else {
    const svg0 = svgAt(0);
    sigParts.push(`_0:${sha1(svg0)}`);
    const t = await textureFromSvg(svg0);
    textures.set("_0", { name: "_0", ...t });
    def = { tex: "_0", origin: t.origin };
  }
  return { textures, sides, default: def, sig: sigParts.join("|") };
}

export async function exportAccessories(
  paths: PipelinePaths,
  opts: { jobs: number; only?: string; limit?: number },
): Promise<AccessoriesResult> {
  const census = loadCensus(paths);
  const re = opts.only ? globToRegExp(opts.only) : null;
  const files = census.files.filter(
    (f) => f.category === "accessory" && !f.excluded,
  );
  const chainFiles = files.filter((f) => f.sub === "chain").map((f) => f.path);
  const outFiles = files
    .filter((f) => f.sub !== "chain")
    .map((f) => f.path)
    .sort();
  const ordered = [...chainOrder(paths, chainFiles), ...outFiles];
  const warnings: SpriteWarning[] = [];
  const errors: string[] = [];
  const claims = new Map<string, Claim>();
  const dups: Claim[] = [];
  const bySha = new Map(files.map((f) => [f.path, f.sha1]));

  for (const rel of ordered) {
    const abs = swfAbs(paths, rel);
    const swf = parseSwf(fs.readFileSync(abs));
    const inChain = chainFiles.includes(rel);
    const names = [...swf.exports.keys()].filter((n) => SYMBOL_RE.test(n));
    for (const n of names) {
      const m = SYMBOL_RE.exec(n) as RegExpExecArray;
      const claim: Claim = {
        symbol: n,
        type: Number(m[1]),
        gfx: Number(m[2]),
        file: rel,
        abs,
        sha1: bySha.get(rel) ?? (await sha1File(abs)),
        charId: swf.exports.get(n) as number,
        inChain,
        swf,
      };
      if (claims.has(n)) dups.push(claim);
      else claims.set(n, claim);
    }
  }

  const outRoot = path.join(paths.out, "accessories");
  ensureDir(outRoot);
  const cacheAtlas = path.join(paths.cache, "sprites-atlas", "accessories");
  const tag = `${spritesCacheTag()}-acc`;
  let written = 0;
  let outOfChain = 0;
  const sigs = new Map<string, string>();

  const todo = [...claims.values()]
    .filter((c) => !re || re.test(c.file))
    .sort((a, b) => (a.symbol < b.symbol ? -1 : 1));
  const limited = opts.limit !== undefined ? todo.slice(0, opts.limit) : todo;
  /** SVG de todos los símbolos de un fichero con una sola invocación de PHP por lotes */
  const exportFor = async (list: Claim[]): Promise<Map<string, string[]>> => {
    const out = new Map<string, string[]>();
    // los símbolos con las mismas etiquetas en los mismos frames comparten lote de PHP
    const groups = new Map<string, Claim[]>();
    for (const c of list) {
      const k = neededFrames(c).join(",");
      groups.set(k, [...(groups.get(k) ?? []), c]);
    }
    for (const [k, claims] of groups) {
      const want = k.split(",").map(Number);
      // la clave de caché de arakne lleva la lista de frames (límite de ruta de Windows):
      // con muchas etiquetas se piden todos los frames y se escogen aquí
      const few = want.length <= 8;
      const m = await exportSymbols(
        (claims[0] as Claim).abs,
        claims.map((c) => c.symbol),
        {
          by: "export",
          allowMissing: true,
          ...(few ? { frames: want.map((f) => f + 1) } : {}),
        },
        path.join(paths.cache, "arakne"),
      );
      for (const [sym, svgs] of m) {
        out.set(sym, few ? svgs : want.map((f) => svgs[f] as string));
      }
    }
    return out;
  };
  const svgsOf = new Map<string, Map<string, string[]>>();
  for (const file of new Set(limited.map((c) => c.file))) {
    svgsOf.set(file, await exportFor(limited.filter((c) => c.file === file)));
  }
  for (const c of limited) {
    try {
      const r = await renderSymbol(c, svgsOf.get(c.file)?.get(c.symbol));
      sigs.set(c.symbol, r.sig);
      const dir = path.join(outRoot, c.symbol);
      const inputs: AtlasInput[] = [...r.textures.values()].map((t) => ({
        name: t.name,
        png: t.png,
        width: t.width,
        height: t.height,
        anchor: t.empty
          ? { x: 0, y: 0 }
          : { x: (2 * t.origin[0]) / t.width, y: (2 * t.origin[1]) / t.height },
      }));
      const sheets = (
        await writeAtlas({
          outDir: dir,
          baseName: "atlas",
          inputs,
          webp: WEBP_SPRITES,
          cacheDir: cacheAtlas,
          tag,
        })
      ).sheets;
      const meta: AccessoryMeta = {
        schema: 1,
        symbol: c.symbol,
        type: c.type,
        gfx: c.gfx,
        inChain: c.inChain,
        source: path.basename(c.file),
        sourceSha1: c.sha1,
        atlases: sheets,
        default: r.default,
        sides: r.sides,
      };
      const v = validateAccessoryMeta(meta);
      if (!v.ok) {
        errors.push(`${c.symbol}: meta inválido: ${v.errors.join("; ")}`);
        continue;
      }
      fs.writeFileSync(path.join(dir, "meta.json"), stableStringify(meta));
      written += 1;
      if (!c.inChain) outOfChain += 1;
    } catch (e) {
      errors.push(
        `${c.symbol} (${c.file}): ${e instanceof Error ? e.message : String(e)}`,
      );
    }
  }

  // repetidos: gana el primero; aviso si el contenido difiere
  let duplicates = 0;
  const dupList = dups.filter((d) => !re || re.test(d.file));
  const dupSvgs = new Map<string, Map<string, string[]>>();
  for (const file of new Set(dupList.map((d) => d.file))) {
    dupSvgs.set(
      file,
      await exportFor(
        dupList.filter((d) => d.file === file && sigs.has(d.symbol)),
      ),
    );
  }
  for (const d of dupList) {
    const winner = claims.get(d.symbol) as Claim;
    duplicates += 1;
    if (!sigs.has(d.symbol)) continue;
    try {
      const r = await renderSymbol(d, dupSvgs.get(d.file)?.get(d.symbol));
      if (r.sig !== sigs.get(d.symbol)) {
        warnings.push({
          code: "duplicateAccessory",
          file: d.file,
          detail: `${d.symbol}: distinto de ${winner.file}; gana ${winner.file}`,
        });
      }
    } catch (e) {
      errors.push(
        `${d.symbol} (${d.file}, repetido): ${e instanceof Error ? e.message : String(e)}`,
      );
    }
  }
  return { written, outOfChain, duplicates, warnings, errors };
}
