import fs from "node:fs";
import path from "node:path";

import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { toRel, walk } from "../../src/util/fs";
import { base, readJson } from "./helpers";

const out = (...p: string[]): string => path.join(base.out, "demonis", ...p);
const src = path.join(base.rc, "demonis");

interface Sheet {
  frames: Record<string, unknown>;
}

describe("demonis images", () => {
  it("673 bestiary portraits in atlas", () => {
    const jsons = fs
      .readdirSync(out("bestiary"))
      .filter((f) => /^portraits-\d+\.json$/.test(f));
    expect(jsons.length).toBeGreaterThan(0);
    const names = new Set<string>();
    for (const j of jsons) {
      const sheet = readJson<Sheet>(out("bestiary", j));
      for (const n of Object.keys(sheet.frames)) names.add(n);
      expect(fs.existsSync(out("bestiary", j.replace(".json", ".webp")))).toBe(
        true,
      );
    }
    expect(names.size).toBe(673);
    // y los 21 iconos de estadísticas van sueltos
    const stats = fs
      .readdirSync(out("bestiary", "stats"))
      .filter((f) => f.endsWith(".webp"));
    expect(stats.length).toBe(21);
  });

  it("every demonis png and jpg has a webp of the same size", async () => {
    const bad: string[] = [];
    let n = 0;
    for (const abs of walk(src)) {
      const rel = toRel(abs, src);
      if (!/\.(png|jpe?g)$/i.test(rel) || rel.startsWith("bestiary/portraits/"))
        continue;
      n++;
      const dst = out(...rel.replace(/\.(png|jpe?g)$/i, ".webp").split("/"));
      if (!fs.existsSync(dst)) {
        bad.push(`${rel}: falta`);
        continue;
      }
      const a = await sharp(abs).metadata();
      const b = await sharp(dst).metadata();
      if (a.width !== b.width || a.height !== b.height) {
        bad.push(`${rel}: ${a.width}x${a.height} -> ${b.width}x${b.height}`);
      }
    }
    expect(n).toBeGreaterThan(400);
    expect(bad.slice(0, 10)).toEqual([]);
    // los SVG se copian tal cual
    expect(fs.readFileSync(out("commands", "buttons", "plus.svg"))).toEqual(
      fs.readFileSync(path.join(src, "commands", "buttons", "plus.svg")),
    );
  }, 300000);

  it("achievements: 233 icons", () => {
    const files: string[] = [];
    for (const abs of walk(out("achievements"))) {
      if (abs.endsWith(".webp")) files.push(abs);
    }
    // 233 SWF + 18 PNG convertidos 1:1
    const pngs = [...walk(path.join(src, "achievements"))].filter((f) =>
      f.endsWith(".png"),
    ).length;
    expect(files.length - pngs).toBe(233);
  });
});
