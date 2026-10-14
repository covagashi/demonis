/**
 * Tiras de frames de las trazas del spike (sprint 09 T1): recompone cada paso con las piezas
 * horneadas como en el modo `parts` del sprint 08 (`exportPieceTextures`) y lo rasteriza con resvg.
 * Solo sirve para revisar a ojo que la máquina produce lo esperado; el pintado real es del sprint 18.
 *
 *   npx tsx src/spells/spike/strips.ts            # tras `run.ts traces`
 */
import fs from "node:fs";
import path from "node:path";

import sharp from "sharp";

import { resolvePaths } from "../../config";
import { rasterize } from "../../raster/resvg";
import { SCALE } from "../../shapes/common";
import { exportPieceTextures, type PieceRequest } from "../../sprites/pieces";
import { sha1File } from "../../util/hash";
import type { TraceResult } from "./scenarios";

const paths = resolvePaths({});
const DIR = path.join(paths.build, "review", "spells", "spike");
const COLS = 8;
const CELL = 240;

type Clip = (string | number | number[])[];

function pieceRequest(piece: string): PieceRequest {
  const m = /^(\d+)(?:r(\d+))?$/.exec(piece);
  if (!m) throw new Error(`pieza rara ${piece}`);
  const req: PieceRequest = {
    tex: `p${piece}`,
    charId: Number(m[1]),
    mask: false,
  };
  if (m[2] !== undefined) req.ratio = Number(m[2]);
  return req;
}

async function strip(gfx: string, picks: number[]): Promise<void> {
  const trace = JSON.parse(
    fs.readFileSync(path.join(DIR, `${gfx}.trace.json`), "utf8"),
  ) as Omit<TraceResult, "vm">;
  const steps = picks
    .map((s) => trace.steps[s])
    .filter((s): s is NonNullable<typeof s> => s !== undefined);
  const pieces = new Set<string>();
  for (const s of steps) for (const c of s.c) pieces.add(String(c[0]));
  const swf = path.join(paths.rc, "clips", "spells", `${gfx}.swf`);
  const tex = await exportPieceTextures(
    swf,
    await sha1File(swf),
    [...pieces].map(pieceRequest),
    paths.cache,
  );
  const byName = new Map(tex.map((t) => [t.name, t]));

  // encuadre común: caja de todas las hojas de los pasos elegidos
  let box = [Infinity, -Infinity, Infinity, -Infinity];
  for (const s of steps)
    for (const c of s.c) {
      const t = byName.get(`p${c[0]}`);
      if (!t || t.empty) continue;
      const [a, b, cc, d, tx, ty] = c.slice(1, 7) as number[];
      const x0 = -t.origin[0];
      const y0 = -t.origin[1];
      const x1 = x0 + t.width / SCALE;
      const y1 = y0 + t.height / SCALE;
      for (const [x, y] of [
        [x0, y0],
        [x1, y0],
        [x0, y1],
        [x1, y1],
      ] as [number, number][]) {
        const px = (a ?? 1) * x + (cc ?? 0) * y + (tx ?? 0);
        const py = (b ?? 0) * x + (d ?? 1) * y + (ty ?? 0);
        box = [
          Math.min(box[0] ?? 0, px),
          Math.max(box[1] ?? 0, px),
          Math.min(box[2] ?? 0, py),
          Math.max(box[3] ?? 0, py),
        ];
      }
    }
  const bw = Math.max(1, (box[1] ?? 1) - (box[0] ?? 0));
  const bh = Math.max(1, (box[3] ?? 1) - (box[2] ?? 0));
  const k = Math.min((CELL - 20) / bw, (CELL - 30) / bh, 2);

  const rows = Math.ceil(steps.length / COLS);
  const W = COLS * CELL;
  const H = rows * CELL;
  const defs: string[] = [];
  for (const p of pieces) {
    const t = byName.get(`p${p}`);
    if (!t || t.empty) continue;
    defs.push(
      `<image id="p${p}" x="${-t.origin[0]}" y="${-t.origin[1]}" width="${t.width / SCALE}" height="${t.height / SCALE}" href="data:image/png;base64,${t.png.toString("base64")}"/>`,
    );
  }
  const body: string[] = [];
  let fid = 0;
  steps.forEach((s, i) => {
    const cx0 = (i % COLS) * CELL;
    const cy0 = Math.floor(i / COLS) * CELL;
    body.push(
      `<rect x="${cx0 + 1}" y="${cy0 + 1}" width="${CELL - 2}" height="${CELL - 2}" fill="#2a2d33"/>`,
      `<text x="${cx0 + 6}" y="${cy0 + 16}" font-size="12" fill="#ccc">${gfx} paso ${s.s}${s.ev ? ` ${s.ev.map((e) => e.type).join(",")}` : ""}</text>`,
    );
    const ox = cx0 + 10 - (box[0] ?? 0) * k;
    const oy = cy0 + 24 - (box[2] ?? 0) * k;
    const masks = new Map<number, string[]>();
    const items: { use: string; masks: number[] }[] = [];
    for (const c of s.c as Clip[]) {
      if (!byName.get(`p${c[0]}`) || byName.get(`p${c[0]}`)?.empty) continue;
      const m = (c.slice(1, 7) as number[]).join(" ");
      let use = `<use href="#p${c[0]}" transform="matrix(${m})"`;
      let maskId: number | undefined;
      let inMasks: number[] = [];
      for (const extra of c.slice(7)) {
        if (!Array.isArray(extra)) continue;
        if (extra[0] === -1) maskId = extra[1];
        else if (extra[0] === -2) inMasks = extra.slice(1);
        else {
          const [rm, gm, bm, am, ra, ga, ba, aa] = extra;
          const id = `f${fid++}`;
          defs.push(
            `<filter id="${id}" x="-50%" y="-50%" width="200%" height="200%" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="${rm} 0 0 0 ${(ra ?? 0) / 255} 0 ${gm} 0 0 ${(ga ?? 0) / 255} 0 0 ${bm} 0 ${(ba ?? 0) / 255} 0 0 0 ${Math.max(0, am ?? 1)} ${(aa ?? 0) / 255}"/></filter>`,
          );
          use += ` filter="url(#${id})"`;
        }
      }
      use += "/>";
      if (maskId !== undefined) {
        masks.set(maskId, [...(masks.get(maskId) ?? []), use]);
      } else items.push({ use, masks: inMasks });
    }
    const maskName = (n: number) => `m${i}_${n}`;
    for (const [n, uses] of masks)
      defs.push(
        `<mask id="${maskName(n)}" mask-type="alpha" style="mask-type:alpha" maskUnits="userSpaceOnUse" x="-4000" y="-4000" width="8000" height="8000">${uses.join("")}</mask>`,
      );
    body.push(
      `<g transform="matrix(${k} 0 0 ${k} ${ox} ${oy})">${items
        .map((it) =>
          it.masks.reduceRight(
            (inner, n) => `<g mask="url(#${maskName(n)})">${inner}</g>`,
            it.use,
          ),
        )
        .join("")}</g>`,
    );
  });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>${defs.join("")}</defs><rect width="${W}" height="${H}" fill="#16181c"/>${body.join("")}</svg>`;
  const r = rasterize(svg, 1);
  const out = path.join(DIR, `${gfx}-strip.png`);
  fs.writeFileSync(out, r.png);
  const webpDir = path.join(
    paths.build,
    "..",
    "..",
    "sprints",
    "reports",
    "sprint-09",
    "spike",
  );
  fs.mkdirSync(webpDir, { recursive: true });
  await sharp(r.png)
    .webp({ quality: 80 })
    .toFile(path.join(webpDir, `${gfx}-strip.webp`));
  console.log(`${gfx}: ${steps.length} pasos, ${pieces.size} piezas -> ${out}`);
}

function picksFor(n: number, count = 16): number[] {
  const out: number[] = [];
  for (let i = 0; i < count; i++)
    out.push(Math.round((i * (n - 1)) / (count - 1)));
  return [...new Set(out)];
}

async function main(): Promise<void> {
  for (const gfx of ["2906", "1203", "2900", "101", "1013"]) {
    const t = JSON.parse(
      fs.readFileSync(path.join(DIR, `${gfx}.trace.json`), "utf8"),
    ) as { steps: unknown[] };
    await strip(gfx, picksFor(t.steps.length));
  }
}

await main();
