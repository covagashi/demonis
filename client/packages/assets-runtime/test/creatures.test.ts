import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { gunzipSync } from "node:zlib";

import { describe, expect, it } from "vitest";

import { creatureFor } from "../src/creatures";
import { createSpriteLibrary } from "../src/sprites";
import type { SpriteLoader } from "../src/spriteTypes";

/** `assets-out` real: `DC_ASSETS_OUT` o `client/assets-out` (no está versionado). */
const OUT =
  process.env.DC_ASSETS_OUT ??
  path.resolve(import.meta.dirname, "..", "..", "..", "assets-out");
const HAVE_ASSETS = existsSync(
  path.join(OUT, "creatures", "1747", "meta.json.gz"),
);
const BASE = "test://assets/";

function diskLoader(): SpriteLoader {
  const file = (url: string): string => path.join(OUT, url.slice(BASE.length));
  return {
    json: async (url) =>
      existsSync(file(url))
        ? (JSON.parse(await readFile(file(url), "utf8")) as unknown)
        : null,
    gzipJson: async (url) =>
      existsSync(file(url))
        ? (JSON.parse(
            gunzipSync(await readFile(file(url))).toString(),
          ) as unknown)
        : null,
    atlas: () => Promise.resolve({}),
  };
}

describe("creatureFor", () => {
  it("creatureFor: class 8 gives sprite 82", () => {
    expect(creatureFor({ kind: "character", classId: 8 })).toEqual({
      kind: "sprite",
      gfx: 82,
    });
    expect(creatureFor({ kind: "character", classId: 1 })).toEqual({
      kind: "sprite",
      gfx: 12,
    });
    expect(creatureFor({ kind: "character", classId: 12 })).toEqual({
      kind: "sprite",
      gfx: 122,
    });
  });

  it("creatureFor: class 23 gives creature 1886", () => {
    expect(creatureFor({ kind: "character", classId: 23 })).toEqual({
      kind: "creature",
      gfx: 1886,
    });
    const table: Record<number, number> = {
      21: 1537,
      22: 1538,
      24: 3087,
      25: 3372,
      26: 3941,
      27: 7251,
    };
    for (const [classId, gfx] of Object.entries(table)) {
      expect(
        creatureFor({ kind: "character", classId: Number(classId) }),
      ).toEqual({ kind: "creature", gfx });
    }
    for (const classId of [0, 13, 20, 28, -1]) {
      expect(creatureFor({ kind: "character", classId })).toBeNull();
    }
  });

  it("creatureFor: boss template gives 1748", () => {
    for (const templateId of [58, 1188, 4197]) {
      expect(creatureFor({ kind: "monster", templateId })).toEqual({
        kind: "creature",
        gfx: 1748,
      });
    }
    expect(creatureFor({ kind: "monster", templateId: 31 })).toEqual({
      kind: "creature",
      gfx: 1747,
    });
  });

  it("creatureFor: summon gives null", () => {
    expect(creatureFor({ kind: "none" })).toBeNull();
  });

  it.skipIf(!HAVE_ASSETS)(
    "creatureFor: every result exists in assets-out",
    async () => {
      const lib = createSpriteLibrary(BASE, { loader: diskLoader() });
      const results = [
        ...[
          1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 21, 22, 23, 24, 25, 26, 27,
        ].map((classId) => creatureFor({ kind: "character", classId })),
        creatureFor({ kind: "monster", templateId: 31 }),
        creatureFor({ kind: "monster", templateId: 58 }),
      ];
      expect(results).toHaveLength(21);
      for (const result of results) {
        expect(result).not.toBeNull();
        if (result === null) continue;
        const meta = await lib.load(result.kind, result.gfx);
        expect(meta, `${result.kind} ${result.gfx}`).not.toBeNull();
        expect(Object.keys(meta?.anims ?? {}).length).toBeGreaterThan(0);
      }
    },
  );
});
