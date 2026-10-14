import fs from "node:fs";
import path from "node:path";

import sharp from "sharp";
import { beforeAll, describe, expect, it } from "vitest";

import type { Census } from "../../src/census/types";
import { PIPELINE_DIR } from "../../src/config";
import type { BackgroundEntry } from "../../src/shapes/backgrounds-index";
import type { TileEntry } from "../../src/shapes/tiles";
import { base, readJson } from "./helpers";

interface TilesJson {
  ground: Record<string, TileEntry>;
  object: Record<string, TileEntry>;
  duplicates: {
    id: string;
    files: string[];
    chosen: string;
    sameContent: boolean;
  }[];
  atlases: string[];
}

interface SheetJson {
  frames: Record<
    string,
    {
      frame: { w: number; h: number };
      sourceSize: { w: number; h: number };
      anchor: { x: number; y: number };
    }
  >;
  meta: { image: string; scale: string; size: { w: number; h: number } };
}

let tiles: TilesJson;
let census: Census;
const frames = new Map<string, SheetJson["frames"][string]>();

const out = (...p: string[]): string => path.join(base.out, ...p);

beforeAll(() => {
  if (!fs.existsSync(out("tiles", "tiles.json"))) {
    throw new Error(
      "falta assets-out/tiles/tiles.json: ejecuta `pnpm pipeline shapes-tiles`",
    );
  }
  tiles = readJson<TilesJson>(out("tiles", "tiles.json"));
  census = readJson<Census>(path.join(base.build, "census.json"));
  for (const a of tiles.atlases) {
    const sheet = readJson<SheetJson>(out(...a.split("/")));
    for (const [name, f] of Object.entries(sheet.frames)) frames.set(name, f);
  }
});

describe("tiles", () => {
  it("tiles index covers 835 ground ids and 6310 object ids", () => {
    expect(Object.keys(tiles.ground).length).toBe(835);
    expect(Object.keys(tiles.object).length).toBe(6310);
    // cada textura nombrada existe en algún atlas y cada fondo tiene su fichero
    const missing: string[] = [];
    for (const fam of [tiles.ground, tiles.object]) {
      for (const [id, e] of Object.entries(fam)) {
        if (e.isBackground) {
          if (!e.file || !fs.existsSync(out(...e.file.split("/"))))
            missing.push(id);
        } else for (const t of e.tex ?? []) if (!frames.has(t)) missing.push(t);
      }
    }
    expect(missing.slice(0, 10)).toEqual([]);
  });

  it("every atlas frame lies inside its page", async () => {
    const bad: string[] = [];
    for (const a of tiles.atlases) {
      const sheet = readJson<
        SheetJson & {
          frames: Record<
            string,
            { frame: { x: number; y: number; w: number; h: number } }
          >;
        }
      >(out(...a.split("/")));
      const m = await sharp(
        out(
          ...path.posix
            .join(path.posix.dirname(a), sheet.meta.image)
            .split("/"),
        ),
      ).metadata();
      expect([m.width, m.height], a).toEqual([
        sheet.meta.size.w,
        sheet.meta.size.h,
      ]);
      expect(sheet.meta.size.w, a).toBeLessThanOrEqual(4096);
      expect(sheet.meta.size.h, a).toBeLessThanOrEqual(4096);
      for (const [name, f] of Object.entries(sheet.frames)) {
        const r = f.frame;
        // 1 px de extrusión alrededor de cada textura
        if (
          r.x < 1 ||
          r.y < 1 ||
          r.x + r.w + 1 > sheet.meta.size.w ||
          r.y + r.h + 1 > sheet.meta.size.h
        ) {
          bad.push(`${a} ${name}`);
        }
      }
    }
    expect(bad.slice(0, 10)).toEqual([]);
  }, 120000);

  it("ground 3 has 15 slope frames with centered origin", () => {
    const g = tiles.ground["3"];
    expect(g?.kind).toBe("stop_multi");
    expect(g?.frames).toBe(15);
    expect(g?.tex?.length).toBe(15);
    expect(g?.tex?.[0]).toBe("g3_f1");
    const [ox, oy] = g?.origin ?? [0, 0];
    const [w, h] = g?.sizePx ?? [0, 0];
    // frame 1 (suelo plano): rombo de ~55x29 con el (0,0) en su centro
    expect(Math.abs(ox - w / 2)).toBeLessThanOrEqual(1.5);
    expect(Math.abs(oy - h / 2)).toBeLessThanOrEqual(1.5);
    expect(w).toBeGreaterThanOrEqual(50);
    expect(w).toBeLessThanOrEqual(60);
  });

  it("ground 510 has 3 random variants", () => {
    const g = tiles.ground["510"];
    expect(g?.kind).toBe("random_variant");
    expect(g?.variants).toBe(3);
    expect(g?.tex).toEqual(["g510_f1", "g510_f2", "g510_f3"]);
  });

  it("object 26 is an anim_loop of 246 frames at 60 fps", () => {
    const o = tiles.object["26"];
    expect(o?.kind).toBe("anim_loop");
    expect(o?.frames).toBe(246);
    expect(o?.fps).toBe(60);
    expect(o?.tex?.length).toBe(246);
  });

  it("duplicates follow census chosen file (27)", () => {
    expect(tiles.duplicates.length).toBe(27);
    expect(census.duplicates.length).toBe(27);
    const chosen = new Map(census.duplicates.map((d) => [d.id, d.chosen]));
    for (const d of tiles.duplicates) {
      expect(d.chosen, `id ${d.id}`).toBe(chosen.get(d.id));
      expect(d.files).toContain(d.chosen);
      // el id existe una sola vez en el índice (no uno por fichero)
      expect(tiles.object[d.id]).toBeDefined();
    }
  });

  it("frigost backgrounds: 921 webp at 1247x881", async () => {
    const dir = out("backgrounds", "frigost");
    const files = fs.readdirSync(dir).filter((f) => f.endsWith(".webp"));
    expect(files.length).toBe(921);
    const odd: string[] = [];
    for (const f of files) {
      const m = await sharp(path.join(dir, f)).metadata();
      if (m.width !== 1247 || m.height !== 881)
        odd.push(`${f} ${m.width}x${m.height}`);
    }
    expect(odd).toEqual([]);
  }, 120000);

  it("backgrounds index has origin and size for every background file", () => {
    const index = readJson<Record<string, BackgroundEntry>>(
      out("backgrounds", "index.json"),
    );
    const onDisk: string[] = [];
    for (const f of fs.readdirSync(out("backgrounds"))) {
      if (f.endsWith(".webp")) onDisk.push(`backgrounds/${f}`);
    }
    for (const f of fs.readdirSync(out("backgrounds", "frigost"))) {
      if (f.endsWith(".webp")) onDisk.push(`backgrounds/frigost/${f}`);
    }
    const indexed = new Set(Object.values(index).map((e) => e.file));
    expect(onDisk.filter((f) => !indexed.has(f))).toEqual([]);
    expect(Object.keys(index).length).toBe(onDisk.length);
    for (const [id, e] of Object.entries(index)) {
      expect(e.originPx.length, id).toBe(2);
      expect(e.sizePx.length, id).toBe(2);
      expect(e.sizePx[0] > 0 && e.sizePx[1] > 0, id).toBe(true);
      expect(fs.existsSync(out(...e.file.split("/"))), id).toBe(true);
    }
    // los frigost conservan la clave del id; el id repetido de la biblioteca pasa a `ground/<id>`
    expect(index["20694"]?.file).toBe("backgrounds/frigost/20694.webp");
    expect(index["ground/20694"]?.file).toBe("backgrounds/20694.webp");
    expect(index["1"]?.bitmapPx).toEqual([1000, 631]);
  });

  it("no texture breaks the size and origin sanity rules", () => {
    const { warnings } = readJson<{
      warnings: {
        rule: string;
        texture: string;
        detail: string;
        known: boolean;
      }[];
    }>(path.join(base.build, "shapes-warnings.json"));
    const unknown = warnings.filter((w) => !w.known);
    expect(unknown.map((w) => `${w.rule} ${w.texture}: ${w.detail}`)).toEqual(
      [],
    );
    // y todo lo que está en known-issues.json lleva un motivo
    const known = readJson<{ reason: string }[]>(
      path.join(PIPELINE_DIR, "shapes", "known-issues.json"),
    );
    for (const k of known) expect(k.reason.length).toBeGreaterThan(10);
  });
});
