import fs from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { base, readJson } from "./helpers";

const out = (...p: string[]): string => path.join(base.out, ...p);

interface Sheet {
  frames: Record<string, { frame: { w: number; h: number } }>;
  meta: { image: string; scale: string };
}

const countFrames = (jsons: string[]): number =>
  jsons.reduce((n, f) => n + Object.keys(readJson<Sheet>(f).frames).length, 0);

function listFiles(dir: string, ext: string): string[] {
  const res: string[] = [];
  const walk = (d: string): void => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith(ext)) res.push(p);
    }
  };
  walk(dir);
  return res;
}

describe("icons and artworks", () => {
  it("items: 6899 icons in 125 type atlases at 64 and 128", () => {
    for (const size of [64, 128]) {
      const jsons = fs
        .readdirSync(out("items"))
        .filter((f) => f.endsWith(`-${size}.json`))
        .map((f) => out("items", f));
      expect(jsons.length, `atlas de ${size}`).toBe(125);
      expect(countFrames(jsons), `iconos de ${size}`).toBe(6899);
      for (const j of jsons) {
        const sheet = readJson<Sheet>(j);
        expect(fs.existsSync(out("items", sheet.meta.image))).toBe(true);
        for (const f of Object.values(sheet.frames)) {
          expect([f.frame.w, f.frame.h]).toEqual([size, size]);
        }
      }
    }
  });

  it("spell icons: 675 up and 3 back", () => {
    for (const size of [64, 128]) {
      expect(countFrames([out("spellicons", `up-${size}.json`)])).toBe(675);
      expect(countFrames([out("spellicons", `back-${size}.json`)])).toBe(3);
      expect(fs.existsSync(out("spellicons", `up-${size}.webp`))).toBe(true);
      expect(fs.existsSync(out("spellicons", `back-${size}.webp`))).toBe(true);
    }
  });

  it("artworks: 1350 webp", () => {
    expect(listFiles(out("artworks"), ".webp").length).toBe(1350);
  });

  it("loader icons are svg and contain no UI_ screens", () => {
    const files = fs.readdirSync(out("icons", "loader"));
    expect(files.length).toBeGreaterThan(40);
    for (const f of files) {
      expect(f.endsWith(".svg"), f).toBe(true);
      expect(/^UI/.test(f), f).toBe(false);
      expect(/Icon|^Flag/.test(f), f).toBe(true);
      expect(fs.readFileSync(out("icons", "loader", f), "utf8")).toContain(
        "<svg",
      );
    }
  });

  it("effects and states icons: 42 and 72 svg", () => {
    // effectsicons.swf exporta 42 símbolos; IconQte es solo un campo de texto (known-issues.json)
    expect(
      fs.readdirSync(out("icons", "effects")).filter((f) => f.endsWith(".svg"))
        .length,
    ).toBe(41);
    expect(
      fs.readdirSync(out("icons", "states")).filter((f) => f.endsWith(".svg"))
        .length,
    ).toBe(72);
  });
});
