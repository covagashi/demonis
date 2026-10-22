import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";

import type { Texture } from "pixi.js";
import { describe, expect, it } from "vitest";

import { createSpellFxLibrary } from "../src/spellFx";
import type { SpellFxBakedSymbol } from "../src/spellFxTypes";
import type { SpriteLoader } from "../src/spriteTypes";

/** `assets-out` real: `DC_ASSETS_OUT` o `client/assets-out` (no está versionado). */
const OUT =
  process.env.DC_ASSETS_OUT ??
  path.resolve(import.meta.dirname, "..", "..", "..", "assets-out");
const HAVE_ASSETS = existsSync(path.join(OUT, "spells", "index.json"));
const BASE = "test://assets/";

function fileOf(url: string): string {
  return path.join(OUT, url.slice(BASE.length));
}

/** Lee los JSON de `assets-out`; los atlas dan una textura falsa por cada frame del spritesheet. */
function diskLoader(): SpriteLoader {
  const json = async (url: string): Promise<unknown | null> => {
    const file = fileOf(url);
    if (!existsSync(file)) return null;
    return JSON.parse(await readFile(file, "utf8")) as unknown;
  };
  return {
    json,
    gzipJson: json,
    atlas: (_url, data) => {
      const frames = (data as { frames: Record<string, unknown> }).frames;
      return Promise.resolve(
        Object.fromEntries(
          Object.keys(frames).map((name) => [name, { label: name }]),
        ) as unknown as Record<string, Texture>,
      );
    },
  };
}

describe("spellFx", () => {
  it.skipIf(!HAVE_ASSETS)("spellFx: loads three real effects", async () => {
    const warnings: string[] = [];
    const lib = createSpellFxLibrary(BASE, {
      loader: diskLoader(),
      warn: (m) => warnings.push(m),
    });

    // 108: timeline horneado, sin bucle, con sonido y borrado.
    const timeline = await lib.load("108");
    expect(timeline).not.toBeNull();
    expect(timeline?.cls).toBe("timeline");
    expect(timeline?.program).toBeNull();
    const root = timeline?.symbols.root as SpellFxBakedSymbol;
    expect(root.kind).toBe("baked");
    expect(root.frames).toBe(127);
    expect(root.loopFrom).toBeNull();
    expect(root.bakedFrames).toHaveLength(root.frames);
    expect(root.events.map((e) => e.type)).toEqual(["sound", "remove"]);
    expect(root.events[0]?.soundId).toBe("shield_cara");
    expect(
      lib.texture({ gfx: "108", tex: root.bakedFrames[0]?.tex ?? "" }),
    ).toBeDefined();

    // 30924: move, shoot y duplicate resueltos desde alias de root.
    const moving = await lib.load("30924");
    expect(moving?.program).toBeNull();
    for (const name of ["root", "move", "shoot", "duplicate"] as const) {
      expect(moving?.symbols[name]?.kind).toBe("baked");
    }
    const loop = moving?.symbols.shoot as SpellFxBakedSymbol;
    expect(loop.loopFrom).toBe(15);
    expect(loop.events.some((e) => e.type === "stop")).toBe(false);

    // 511: horneado aproximado con programa (needsProgram); el programa manda.
    const withProgram = await lib.load("511");
    expect(withProgram?.program?.schema).toBe(1);
    expect(withProgram?.program?.gfx).toBe("511");
    expect(withProgram?.symbols.root?.kind).toBe("baked");
    expect(lib.texture({ gfx: "511", tex: "p1" })).toBeDefined();
    expect(lib.texture({ gfx: "511", tex: "f0" })).toBeDefined();

    // 101: procedural, solo símbolos de programa y piezas `p<id>` en el atlas.
    const procedural = await lib.load("101");
    expect(procedural?.cls).toBe("procedural");
    expect(procedural?.program).not.toBeNull();
    expect(procedural?.symbols.root).toEqual({ kind: "program", frames: 1 });
    expect(lib.texture({ gfx: "101", tex: "p1" })).toBeDefined();

    // Caché: la misma promesa.
    expect(lib.load("108")).toBe(lib.load("108"));
    expect(warnings).toEqual([]);
  });

  it("spellFx: missing gfx returns null", async () => {
    const warnings: string[] = [];
    const requests: string[] = [];
    const loader: SpriteLoader = {
      json: (url) => {
        requests.push(url);
        return Promise.resolve(null);
      },
      gzipJson: () => Promise.resolve(null),
      atlas: () => Promise.reject(new Error("no debe pedirse")),
    };
    const lib = createSpellFxLibrary(BASE, {
      loader,
      warn: (m) => warnings.push(m),
    });
    await expect(lib.load("999999")).resolves.toBeNull();
    await expect(lib.load("999999")).resolves.toBeNull();
    expect(requests).toEqual([`${BASE}spells/999999/meta.json`]);
    expect(warnings).toEqual([]);
    expect(lib.texture({ gfx: "999999", tex: "f0" })).toBeUndefined();
  });
});
