import fs from "node:fs";
import path from "node:path";

import { beforeAll, describe, expect, it } from "vitest";

import type { Census, CensusFile } from "../../src/census/types";
import { dirBytes } from "../../src/shapes/warnings";
import { readSpriteMeta, readSpriteMetaFile } from "../../src/sprites/packed";
import { validateSpriteMeta } from "../../src/sprites/schema";
import {
  SPRITE_META_FILE,
  type SpriteMeta,
  type SpriteWarning,
} from "../../src/sprites/types";
import { base, readJson } from "./helpers";

/** Cede el turno: vitest se comunica con su worker por RPC y la lectura de GB de JSON lo bloquea. */
const tick = (): Promise<void> => new Promise((r) => setImmediate(r));

let census: Census;
let files: CensusFile[];

const dirOf = (f: CensusFile): string => {
  const id = path.basename(f.path, ".swf");
  if (f.category === "rider") return path.join(base.out, "riders", id);
  if (f.sub === "creature") return path.join(base.out, "creatures", id);
  if (f.sub === "aura") return path.join(base.out, "auras", id);
  return path.join(base.out, "sprites", id);
};

beforeAll(() => {
  if (!fs.existsSync(path.join(base.out, "sprites"))) {
    throw new Error(
      "falta assets-out/sprites: ejecuta `pnpm pipeline sprites`",
    );
  }
  census = readJson<Census>(path.join(base.build, "census.json"));
  files = census.files.filter(
    (f) => (f.category === "sprite" || f.category === "rider") && !f.excluded,
  );
});

describe("sprites stage", () => {
  it("every non excluded sprite has a valid meta", async () => {
    // 1.220 sprites del censo (1.236 menos los 16 sin exports) y 86 jinetes
    expect(files.filter((f) => f.category === "sprite").length).toBe(1220);
    expect(files.filter((f) => f.category === "rider").length).toBe(86);
    const bad: string[] = [];
    for (const f of files) {
      await tick();
      const dir = dirOf(f);
      const p = path.join(dir, SPRITE_META_FILE);
      if (!fs.existsSync(p)) {
        bad.push(`${f.path}: falta ${SPRITE_META_FILE}`);
        continue;
      }
      if (fs.existsSync(path.join(dir, "meta.json"))) {
        bad.push(`${f.path}: queda un meta.json del formato anterior`);
      }
      const v = validateSpriteMeta(readSpriteMetaFile(dir));
      if (!v.ok) {
        bad.push(`${f.path}: ${v.errors.slice(0, 2).join("; ")}`);
        continue;
      }
      const meta = v.value;
      if (meta.sourceSha1 !== f.sha1) {
        bad.push(`${f.path}: sourceSha1 distinto del censo`);
      }
      // las texturas citadas existen en los atlas
      const frames = new Set<string>();
      for (const a of meta.atlases) {
        const sheet = readJson<{ frames: Record<string, unknown> }>(
          path.join(dir, a),
        );
        for (const n of Object.keys(sheet.frames)) frames.add(n);
      }
      const need = new Set<string>();
      if (meta.mode === "parts") {
        for (const d of Object.values(meta.parts)) {
          if ("tex" in d) need.add(d.tex);
          if ("mask" in d) need.add(d.mask);
        }
      } else {
        for (const a of Object.values(meta.anims)) {
          for (const b of a.bakedFrames) need.add(b.tex);
        }
      }
      for (const n of need) {
        if (!frames.has(n)) {
          bad.push(`${f.path}: la textura ${n} no está en el atlas`);
          break;
        }
      }
    }
    expect(bad.slice(0, 20)).toEqual([]);
  });

  it("every sprite is in parts mode unless placement filters force baked", async () => {
    // revisión T8 (decisión provisional del orquestador): el censo hornea 801 ficheros, pero
    // solo se hornean los que en piezas perderían filtros de colocación, necesitarían más de 1.000
    // texturas, piezas de más de 4.096 px o piezas que arakne no exporta (aviso bakedFallback)
    const sprites = files.filter((f) => f.category === "sprite");
    const parts = sprites.filter((f) => f.sprite?.mode === "parts").length;
    const baked = sprites.filter((f) => f.sprite?.mode === "baked").length;
    expect(parts).toBe(419);
    expect(baked).toBe(801);
    const forced = new Set(
      readJson<{ warnings: SpriteWarning[] }>(
        path.join(base.build, "sprites-warnings.json"),
      )
        .warnings.filter((w) => w.code === "bakedFallback")
        .map((w) => w.file),
    );
    let gotBaked = 0;
    for (const f of sprites) {
      await tick();
      const m = readSpriteMetaFile(dirOf(f));
      if (m.mode === "baked") gotBaked++;
      expect(m.mode).toBe(forced.has(f.path) ? "baked" : "parts");
      if (f.sprite?.mode === "parts") expect(forced.has(f.path)).toBe(false);
      expect(m.kind).toBe(
        f.sub === "creature"
          ? "creature"
          : f.sub === "aura"
            ? "aura"
            : "sprite",
      );
    }
    expect(gotBaked).toBe(forced.size);
    // medido en la revisión T8: 32 sprites (19 por filtros de colocación o del envoltorio, 4 por más
    // de 1.000 piezas, 5 por piezas de más de 4.096 px y 4 por piezas que arakne no exporta) y 2 auras
    // (el censo cuenta las auras como sprites)
    expect(gotBaked).toBe(34);
    for (const f of files.filter((x) => x.category === "rider")) {
      expect(readSpriteMetaFile(dirOf(f)).mode).toBe("parts");
    }
  });

  it("special sprites are flagged", async () => {
    // todo fichero con scripts que el runtime no representa (Math.random, setInterval,
    // onEnterFrame, attachMovie) sale `special` con su motivo; el censo marca además 10.swf solo
    // por `random(n)`, que aquí son átomos de condición y no `special`
    const flagged: string[] = [];
    const missing: string[] = [];
    for (const f of files) {
      await tick();
      const m = readSpriteMetaFile(dirOf(f));
      const script =
        (f.calls?.["Math.random"] ?? 0) > 0 ||
        (f.calls?.["'setInterval'()"] ?? 0) > 0 ||
        (f.calls?.["r:1.attachMovie"] ?? 0) > 0;
      if (script && !m.special) missing.push(f.path);
      if (m.special) {
        flagged.push(f.path);
        expect(m.specialReasons?.length).toBeGreaterThan(0);
      } else expect(m.specialReasons).toBeUndefined();
    }
    expect(missing).toEqual([]);
    expect(flagged.length).toBeGreaterThan(0);
    const aura3: SpriteMeta = readSpriteMeta(path.join(base.out, "auras", "3"));
    expect(aura3.special).toBe(true);
    expect(aura3.specialReasons).toContain("script");
    const feca = readSpriteMetaFile(path.join(base.out, "sprites", "10"));
    expect(feca.special).toBe(false);
  });

  it("9 demonis creatures go to creatures/ and do not overwrite sprites 1537 and 1538", () => {
    const creatures = files.filter((f) => f.sub === "creature");
    expect(creatures.length).toBe(9);
    for (const f of creatures) {
      const id = path.basename(f.path, ".swf");
      const m = readSpriteMetaFile(path.join(base.out, "creatures", id));
      expect(m.kind).toBe("creature");
      expect(m.sourceSha1).toBe(f.sha1);
    }
    for (const id of ["1537", "1538"]) {
      const c = readSpriteMetaFile(path.join(base.out, "creatures", id));
      const s = readSpriteMetaFile(path.join(base.out, "sprites", id));
      expect(s.kind).toBe("sprite");
      expect(c.kind).toBe("creature");
      expect(s.sourceSha1).not.toBe(c.sourceSha1);
    }
  });

  it("sprites output stays within the provisional size budget", () => {
    // revisión T8: 739 MiB medidos (antes 6.463 MiB); el presupuesto definitivo es del sprint 10
    const total = ["sprites", "riders", "creatures", "auras", "accessories"]
      .map((d) => dirBytes(path.join(base.out, d)))
      .reduce((a, b) => a + b, 0);
    expect(total / 2 ** 20).toBeLessThan(800);
    // ningún meta del formato anterior
    for (const d of ["sprites", "riders", "creatures", "auras"]) {
      for (const id of fs.readdirSync(path.join(base.out, d))) {
        expect(fs.existsSync(path.join(base.out, d, id, "meta.json"))).toBe(
          false,
        );
      }
    }
  });
});
