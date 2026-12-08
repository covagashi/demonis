import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import { resolveSound } from "../../src/audio/sounds";
import type { AudioIndex } from "../../src/audio/types";

const REAL = resolve(import.meta.dirname, "../../../../assets-out/audio");

// `assets-out/` no está versionado: sin él (CI, nube) no hay fichero real que comprobar.
const HAS_REAL = existsSync(resolve(REAL, "index.json"));

// Vitest ejecuta el cuerpo de un describe saltado: sin el fichero no se lee.
describe.skipIf(!HAS_REAL)("audio index real", () => {
  const index = (
    HAS_REAL
      ? JSON.parse(readFileSync(resolve(REAL, "index.json"), "utf8"))
      : {}
  ) as AudioIndex;

  it("audio index matches C6 shape", () => {
    expect(Object.keys(index).sort()).toEqual([
      "ambianceNames",
      "ambiances",
      "effectNames",
      "effects",
      "missing",
      "musicNames",
      "musics",
      "version",
    ]);
    expect(index.version).toBe(1);
    for (const [id, e] of Object.entries(index.effects)) {
      expect(e, id).toEqual({
        file: expect.stringMatching(/^fx\/.+\.mp3$/),
        volume: expect.any(Number),
        loop: expect.any(Boolean),
      });
      expect(existsSync(resolve(REAL, e.file)), e.file).toBe(true);
    }
    for (const [id, m] of Object.entries(index.musics)) {
      expect(m, id).toEqual({
        file: expect.stringMatching(/^music\/.+\.mp3$/),
        volume: expect.any(Number),
        loop: expect.any(Boolean),
      });
      expect(existsSync(resolve(REAL, m.file)), m.file).toBe(true);
    }
    for (const [id, a] of Object.entries(index.ambiances)) {
      expect(Object.keys(a).sort(), id).toEqual([
        "backgrounds",
        "maxDelaySec",
        "minDelaySec",
        "noises",
      ]);
      expect(a.maxDelaySec).toBeGreaterThanOrEqual(a.minDelaySec);
    }
    expect(Object.keys(index.effects)).toHaveLength(762);
    expect(Object.keys(index.musics)).toHaveLength(42);
    expect(Object.keys(index.ambiances)).toHaveLength(20);
    expect(Object.keys(index.ambianceNames)).toHaveLength(20);
    expect(Object.keys(index.musicNames)).toHaveLength(42);
    expect(index.missing).toEqual([758, 759, 760, 766]);
    expect(resolveSound("hit_defaut", index)?.id).toBe(466);
    expect(resolveSound("GAME_EVENT", index)).toBeNull();
  });
});
