import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

import type { Texture } from "pixi.js";
import { afterEach, describe, expect, it, vi } from "vitest";

import { adaptAccessoryMeta, adaptSpriteMeta } from "../src/adapters/sprint08";
import { createDefaultSpriteLoader } from "../src/defaultSpriteLoader";
import {
  animTextureNames,
  createSpriteLibrary,
  findAnim,
  matrixAt,
  SPRITE_META_CACHE_COUNT,
} from "../src/sprites";
import type {
  PartsSpriteMeta,
  PlaceTable,
  PoseTable,
  SpriteLoader,
  SpriteMeta,
} from "../src/spriteTypes";

/** Contenido de una tabla de colocaciones o de poses, como en el fichero. */
function rows(table: PlaceTable | PoseTable): unknown[] {
  return Array.from({ length: table.length }, (_, i) => {
    const row = table.get(i);
    return row !== undefined && Symbol.iterator in row ? [...row] : row;
  });
}

const BASE = "test://assets/";
const FIXTURES = fileURLToPath(new URL("./fixtures/sprites/", import.meta.url));

type Request =
  | { kind: "json"; url: string }
  | { kind: "gzipJson"; url: string }
  | { kind: "atlas"; url: string }
  | { kind: "release"; url: string };

interface FakeTexture {
  label: string;
}

interface Rig {
  loader: SpriteLoader;
  requests: Request[];
  warnings: string[];
  warn: (message: string) => void;
  count: (kind: Request["kind"], suffix?: string) => number;
  /** URL que fallan con un error de red (se quitan de la lista para reintentar). */
  failing: Set<string>;
  /** Contenido que sustituye al de los ficheros (clave: ruta relativa a `BASE`). */
  overrides: Map<string, unknown>;
}

const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 1));

/**
 * Cargador falso: sirve los JSON de `test/fixtures/sprites/` (`sprites/<n>/` con `n >= 100` es un
 * alias de `sprites/1/`, para llenar la caché de metas) y fabrica texturas con forma de textura.
 * Un fichero que no existe es un 404 (`null`).
 */
function createRig(): Rig {
  const requests: Request[] = [];
  const warnings: string[] = [];
  const failing = new Set<string>();
  const overrides = new Map<string, unknown>();

  async function read(url: string, asked = url): Promise<unknown | null> {
    await tick();
    if (failing.has(asked)) throw new Error("red caída");
    let path = url.slice(BASE.length);
    const override = overrides.get(path);
    if (override !== undefined) return override;
    path = path.replace(/^sprites\/(\d{3,})\//, "sprites/1/");
    try {
      return JSON.parse(await readFile(FIXTURES + path, "utf8")) as unknown;
    } catch (error) {
      if ((error as { code?: string }).code === "ENOENT") return null;
      throw error;
    }
  }

  const loader: SpriteLoader = {
    json(url) {
      requests.push({ kind: "json", url });
      return read(url);
    },
    gzipJson(url) {
      requests.push({ kind: "gzipJson", url });
      return read(url.replace(/\.gz$/, ""), url);
    },
    async atlas(imageUrl, data) {
      requests.push({ kind: "atlas", url: imageUrl });
      await tick();
      if (failing.has(imageUrl)) throw new Error("red caída");
      const out: Record<string, Texture> = {};
      for (const name of Object.keys(
        (data as { frames: Record<string, unknown> }).frames,
      )) {
        const fake: FakeTexture = { label: `${imageUrl}#${name}` };
        out[name] = fake as unknown as Texture;
      }
      return out;
    },
    release(url) {
      requests.push({ kind: "release", url });
    },
  };
  return {
    loader,
    requests,
    warnings,
    warn: (message) => warnings.push(message),
    failing,
    overrides,
    count: (kind, suffix) =>
      requests.filter(
        (r) =>
          r.kind === kind && (suffix === undefined || r.url.endsWith(suffix)),
      ).length,
  };
}

function newLibrary(cacheBudgetBytes?: number) {
  const rig = createRig();
  const library = createSpriteLibrary(BASE, {
    loader: rig.loader,
    warn: rig.warn,
    ...(cacheBudgetBytes !== undefined ? { cacheBudgetBytes } : {}),
  });
  return { rig, library };
}

const label = (texture: Texture | undefined) =>
  (texture as unknown as FakeTexture | undefined)?.label;

const fixture = async (path: string) =>
  JSON.parse(await readFile(FIXTURES + path, "utf8")) as unknown;

const parts = (meta: SpriteMeta | null): PartsSpriteMeta => {
  if (meta === null || meta.mode !== "parts") throw new Error("no es parts");
  return meta;
};

/** Páginas: `sprites/1` = 256x128x4 y 64x64x4; `sprites/2` = 128x64x4. */
const PAGE_1_0 = 256 * 128 * 4;
const PAGE_1_1 = 64 * 64 * 4;
const PAGE_2_0 = 128 * 64 * 4;

describe("sprites", () => {
  it("sprites: load parts meta", async () => {
    const { rig, library } = newLibrary();

    expect(library.meta("sprite", 1)).toBeUndefined();
    const meta = parts(await library.load("sprite", 1));

    expect(meta).toMatchObject({
      gfxId: 1,
      kind: "sprite",
      mode: "parts",
      special: false,
      atlases: ["atlas-0.json", "atlas-1.json"],
    });
    expect(library.meta("sprite", 1)).toBe(meta);
    // Sin expandir: las tablas y las pistas son las del fichero.
    const raw = (await fixture("sprites/1/meta.json")) as Record<
      string,
      unknown
    >;
    expect(meta.parts).toEqual(raw.parts);
    expect(meta.subs["7"]?.track).toEqual([1]);
    expect(rows(meta.places)).toEqual(raw.places);
    expect(rows(meta.poses)).toEqual([[0, 1, 2], [3], [4, 5]]);
    expect(meta.cxs).toEqual(raw.cxs);
    expect(meta.anims.walkR).toMatchObject({
      frames: 2,
      track: [2, 2],
      next: "staticr",
      loops: { loop: 0 },
    });
    expect(meta.anims.walkR?.events).toEqual([
      { f: 1, type: "end" },
      {
        f: 1,
        type: "sound",
        id: "paso",
        cond: [{ k: "random", draw: 0, n: 2, op: "==", v: 0 }],
      },
    ]);
    expect(meta.anims.DieR?.deadFrames).toBe(3);

    // Matrices: Float32Array y una sola tupla por índice.
    expect(meta.mats).toBeInstanceOf(Float32Array);
    expect(meta.mats.length).toBe(12);
    expect(matrixAt(meta, 0)).toEqual([1, 0, 0, 1, 0, 0]);
    expect(matrixAt(meta, 1)).toEqual([0.5, 0, 0, 0.5, 3, 4]);
    expect(matrixAt(meta, 1)).toBe(matrixAt(meta, 1));
    expect(() => matrixAt(meta, 2)).toThrow(RangeError);

    // Nombres en minúsculas.
    expect(meta.animKeys.get("dier")).toBe("DieR");
    expect(findAnim(meta, "DieR")).toBe("DieR");
    expect(findAnim(meta, "dier")).toBe("DieR");
    expect(findAnim(meta, "WALKR")).toBe("walkR");
    expect(findAnim(meta, "nada")).toBeNull();

    // Texturas por animación, con máscaras y subs.
    expect([...animTextureNames(meta, "staticR")].sort()).toEqual([
      "p1",
      "p2",
      "p2m",
      "p3",
    ]);
    expect([...animTextureNames(meta, "walkr")]).toEqual(["p4"]);
    expect([...animTextureNames(meta, "dier")]).toEqual(["p4"]);
    expect(animTextureNames(meta, "nada").size).toBe(0);

    // Solo se leyeron la meta y los .json de las páginas, ninguna imagen.
    expect(rig.count("gzipJson")).toBe(1);
    expect(rig.count("gzipJson", "sprites/1/meta.json.gz")).toBe(1);
    expect(rig.count("json", "sprites/1/atlas-0.json")).toBe(1);
    expect(rig.count("json", "sprites/1/atlas-1.json")).toBe(1);
    expect(rig.count("atlas")).toBe(0);
    expect(library.memory()).toEqual({
      bytes: 0,
      pinnedBytes: 0,
      pages: 0,
      metas: 1,
    });

    // Lo que no es schema 2 o carece de campos no se adapta.
    expect(() => adaptSpriteMeta({ ...raw, schema: 1 })).toThrow(/schema/);
    expect(() => adaptSpriteMeta({ ...raw, anims: undefined })).toThrow();
    expect(() => adaptSpriteMeta({ ...raw, mats: [1, 2, 3] })).toThrow(/mats/);
    expect(() => adaptSpriteMeta(null)).toThrow();
    expect(rig.warnings).toEqual([]);
  });

  it("sprites: baked meta adapted", async () => {
    const { library } = newLibrary();
    const meta = await library.load("sprite", 2);
    if (meta === null || meta.mode !== "baked") throw new Error("no es baked");

    expect(meta.special).toBe(true);
    expect(meta.atlases).toEqual(["atlas-0.json"]);
    const idle = meta.anims.staticR;
    expect(idle).toMatchObject({
      frames: 2,
      deadFrames: 0,
      loopFrom: 1,
      next: null,
      loops: {},
      events: [{ f: 1, type: "end" }],
    });
    expect(idle?.bakedFrames).toEqual([
      { tex: "f1", origin: [4.5, 9] },
      { tex: "f2", origin: [4.5, 9.5] },
    ]);
    // `loopFrom: null` (termina con un `anim`) se conserva; los eventos no llevan `cond` ni `remove`.
    const hit = meta.anims.hitR;
    expect(hit?.loopFrom).toBeNull();
    expect(hit?.next).toBe("staticr");
    expect(hit?.events).toEqual([
      { f: 0, type: "sound", id: "golpe" },
      { f: 0, type: "anim", name: "staticr" },
    ]);
    expect(
      Object.values(meta.anims).every((anim) => anim.deadFrames === 0),
    ).toBe(true);
    expect(findAnim(meta, "hitr")).toBe("hitR");
    expect([...animTextureNames(meta, "staticR")]).toEqual(["f1", "f2"]);
    expect([...animTextureNames(meta, "hitR")]).toEqual(["f3"]);

    // Y se sube la página por el nombre de sus fotogramas horneados.
    const owner = {};
    await library.loadAnims("sprite", 2, ["hitr"], owner);
    expect(label(library.texture("sprite", 2, "f3"))).toBe(
      `${BASE}sprites/2/atlas-0.webp#f3`,
    );
  });

  it("sprites: missing gfx resolves null once", async () => {
    const { rig, library } = newLibrary();

    expect(library.meta("sprite", 99)).toBeUndefined();
    expect(await library.load("sprite", 99)).toBeNull();
    expect(await library.load("sprite", 99)).toBeNull();
    expect(library.meta("sprite", 99)).toBeNull();
    expect(rig.count("gzipJson", "sprites/99/meta.json.gz")).toBe(1);
    // loadAnims sobre un gfx que no existe no rechaza ni vuelve a pedir nada.
    await expect(
      library.loadAnims("sprite", 99, ["static"], {}),
    ).resolves.toBeUndefined();
    expect(rig.count("gzipJson")).toBe(1);
    expect(library.texture("sprite", 99, "p1")).toBeUndefined();
    // Otro tipo con el mismo id es otra carpeta.
    expect(await library.load("creature", 99)).toBeNull();
    expect(rig.count("gzipJson")).toBe(2);
    expect(rig.warnings).toEqual([]);

    // Un fallo que no es 404 avisa una vez, resuelve null y NO se recuerda.
    rig.failing.add(`${BASE}sprites/1/meta.json.gz`);
    expect(await library.load("sprite", 1)).toBeNull();
    expect(await library.load("sprite", 1)).toBeNull();
    expect(rig.count("gzipJson", "sprites/1/meta.json.gz")).toBe(2);
    expect(library.meta("sprite", 1)).toBeUndefined();
    expect(rig.warnings).toHaveLength(1);
    rig.failing.clear();
    expect(await library.load("sprite", 1)).not.toBeNull();

    // Una meta que no se adapta (schema viejo) es null recordado, con un aviso.
    rig.overrides.set("sprites/50/meta.json", { schema: 1 });
    expect(await library.load("sprite", 50)).toBeNull();
    expect(await library.load("sprite", 50)).toBeNull();
    expect(rig.count("gzipJson", "sprites/50/meta.json.gz")).toBe(1);
    expect(library.meta("sprite", 50)).toBeNull();
    expect(rig.warnings).toHaveLength(2);
    expect(rig.warnings[1]).toContain("schema");
  });

  it("sprites: concurrent loads share promise", async () => {
    const { rig, library } = newLibrary();
    const a = {};
    const b = {};

    const results = await Promise.all([
      library.load("sprite", 1),
      library.load("sprite", 1),
      library.loadAnims("sprite", 1, ["staticR"], a),
      library.loadAnims("sprite", 1, ["staticR", "walkR"], b),
      library.load("sprite", 1),
    ]);

    expect(results[0]).not.toBeNull();
    expect(results[1]).toBe(results[0]);
    expect(results[4]).toBe(results[0]);
    expect(rig.count("gzipJson")).toBe(1);
    expect(rig.count("json", "sprites/1/atlas-0.json")).toBe(1);
    expect(rig.count("json", "sprites/1/atlas-1.json")).toBe(1);
    // Cada página se sube una sola vez aunque la pidan dos dueños a la vez.
    expect(rig.count("atlas", "sprites/1/atlas-0.webp")).toBe(1);
    expect(rig.count("atlas", "sprites/1/atlas-1.webp")).toBe(1);
    expect(library.memory().pinnedBytes).toBe(PAGE_1_0 + PAGE_1_1);
  });

  it("sprites: rider path", async () => {
    const { rig, library } = newLibrary();
    const owner = {};

    const meta = parts(await library.load("rider", 3));
    expect(meta.kind).toBe("rider");
    expect(rig.count("gzipJson", "riders/3/meta.json.gz")).toBe(1);
    expect(meta.parts.c9).toEqual({ chevauchor: true });
    expect([...animTextureNames(meta, "staticR_Front")]).toEqual(["p1"]);

    await library.loadAnims("rider", 3, ["staticr_back"], owner);
    expect(rig.count("atlas", "riders/3/atlas-0.webp")).toBe(1);
    expect(label(library.texture("rider", 3, "p1"))).toBe(
      `${BASE}riders/3/atlas-0.webp#p1`,
    );

    // `sprite 3` es otra clave y otra carpeta: no existe y no hereda el jinete.
    expect(library.meta("sprite", 3)).toBeUndefined();
    expect(library.texture("sprite", 3, "p1")).toBeUndefined();
    expect(await library.load("sprite", 3)).toBeNull();
    expect(rig.count("gzipJson", "sprites/3/meta.json.gz")).toBe(1);
  });

  it("sprites: accessory side frames", async () => {
    const { rig, library } = newLibrary();
    const owner = {};

    expect(library.accessoryTexture("16_1", "L")).toBeUndefined();
    const meta = await library.accessory("16_1", owner);
    expect(meta).toMatchObject({
      symbol: "16_1",
      type: 16,
      gfx: 1,
      atlases: ["atlas-0.json"],
      default: { tex: "R", origin: [10.8, 13.55] },
    });
    expect(Object.keys(meta?.sides ?? {}).sort()).toEqual([
      "B",
      "F",
      "L",
      "R",
      "S",
    ]);
    expect(meta?.sides.L).toEqual({ tex: "L", origin: [10.8, 13.55] });
    expect(rig.count("json", "accessories/16_1/meta.json")).toBe(1);
    expect(rig.count("atlas", "accessories/16_1/atlas-0.webp")).toBe(1);

    expect(label(library.accessoryTexture("16_1", "L"))).toBe(
      `${BASE}accessories/16_1/atlas-0.webp#L`,
    );
    expect(library.accessoryTexture("16_1", "WR")).toBeUndefined();
    expect(library.memory().pinnedBytes).toBe(96 * 120 * 4);

    // Otro dueño comparte la página sin volver a subirla; soltar uno no la suelta.
    const other = {};
    await library.accessory("16_1", other);
    expect(rig.count("atlas")).toBe(1);
    library.release(owner);
    expect(library.memory().pinnedBytes).toBe(96 * 120 * 4);
    library.release(other);
    expect(library.memory().pinnedBytes).toBe(0);

    // Un accesorio que no existe es null (404 recordado).
    expect(await library.accessory("99_9", owner)).toBeNull();
    expect(await library.accessory("99_9", owner)).toBeNull();
    expect(rig.count("json", "accessories/99_9/meta.json")).toBe(1);

    expect(() => adaptAccessoryMeta({ schema: 2 })).toThrow(/schema/);
    expect(rig.warnings).toEqual([]);
  });

  it("sprites: loadAnims uploads only the pages of those anims", async () => {
    const { rig, library } = newLibrary();
    const owner = {};

    await library.loadAnims("sprite", 1, ["staticR", "no-existe"], owner);
    expect(rig.count("atlas")).toBe(1);
    expect(rig.count("atlas", "sprites/1/atlas-0.webp")).toBe(1);
    expect(label(library.texture("sprite", 1, "p1"))).toBe(
      `${BASE}sprites/1/atlas-0.webp#p1`,
    );
    // Máscara y pieza de la sub salen de la misma página.
    expect(library.texture("sprite", 1, "p2m")).toBeDefined();
    expect(library.texture("sprite", 1, "p3")).toBeDefined();
    // La otra página no está subida y no se pidió su imagen.
    expect(library.texture("sprite", 1, "p4")).toBeUndefined();
    expect(library.memory()).toMatchObject({
      bytes: PAGE_1_0,
      pinnedBytes: PAGE_1_0,
      pages: 1,
      metas: 1,
    });

    // Una animación de la otra página (nombre en minúsculas) sube solo esa.
    await library.loadAnims("sprite", 1, ["walkr"], owner);
    expect(rig.count("atlas")).toBe(2);
    expect(label(library.texture("sprite", 1, "p4"))).toBe(
      `${BASE}sprites/1/atlas-1.webp#p4`,
    );
    expect(library.memory()).toMatchObject({
      bytes: PAGE_1_0 + PAGE_1_1,
      pinnedBytes: PAGE_1_0 + PAGE_1_1,
      pages: 2,
    });

    // Repetir no vuelve a subir nada.
    await library.loadAnims("sprite", 1, ["staticR", "walkR"], owner);
    expect(rig.count("atlas")).toBe(2);
    expect(rig.count("json", "sprites/1/atlas-0.json")).toBe(1);

    // Un fallo de imagen avisa una vez, deja la textura sin subir y se reintenta después.
    const other = newLibrary();
    other.rig.failing.add(`${BASE}sprites/1/atlas-1.webp`);
    await other.library.loadAnims("sprite", 1, ["walkR"], {});
    await other.library.loadAnims("sprite", 1, ["walkR"], {});
    expect(other.library.texture("sprite", 1, "p4")).toBeUndefined();
    expect(other.rig.count("atlas", "atlas-1.webp")).toBe(2);
    expect(other.rig.warnings).toHaveLength(1);
    other.rig.failing.clear();
    await other.library.loadAnims("sprite", 1, ["walkR"], {});
    expect(other.library.texture("sprite", 1, "p4")).toBeDefined();
  });

  it("sprites: released pages stay cached until the budget", async () => {
    // Cabe la página 0 de sprites/1 (131.072) más la 1 (16.384), no con la de sprites/2 (32.768).
    const { rig, library } = newLibrary(150_000);
    const a = {};
    const b = {};
    const c = {};

    await library.loadAnims("sprite", 1, ["staticR"], a);
    await library.loadAnims("sprite", 1, ["walkR"], b);
    expect(library.memory().pinnedBytes).toBe(PAGE_1_0 + PAGE_1_1);

    // Soltar al dueño no descarga: la página queda en la caché y la textura sigue ahí.
    library.release(a);
    expect(library.memory()).toMatchObject({
      bytes: PAGE_1_0 + PAGE_1_1,
      pinnedBytes: PAGE_1_1,
      pages: 2,
    });
    expect(rig.count("release")).toBe(0);
    expect(library.texture("sprite", 1, "p1")).toBeDefined();
    library.release(a);

    // Volver a pedirla desde la caché no sube nada: queda retenida otra vez.
    await library.loadAnims("sprite", 1, ["staticR"], a);
    expect(rig.count("atlas", "sprites/1/atlas-0.webp")).toBe(1);
    expect(library.memory().pinnedBytes).toBe(PAGE_1_0 + PAGE_1_1);
    library.release(a);

    // Otro sprite llena la caché: pasado el presupuesto se descarga lo más antiguo sin dueño,
    // y nunca lo retenido por `b`.
    await library.loadAnims("sprite", 2, ["staticR"], c);
    library.release(c);
    expect(rig.requests.filter((r) => r.kind === "release")).toEqual([
      { kind: "release", url: `${BASE}sprites/1/atlas-0.webp` },
    ]);
    expect(library.texture("sprite", 1, "p1")).toBeUndefined();
    expect(library.texture("sprite", 1, "p4")).toBeDefined();
    expect(library.texture("sprite", 2, "f1")).toBeDefined();
    expect(library.memory()).toMatchObject({
      bytes: PAGE_1_1 + PAGE_2_0,
      pinnedBytes: PAGE_1_1,
      pages: 2,
    });

    // La página descargada vuelve a subirse al pedirla (con su .json releído).
    await library.loadAnims("sprite", 1, ["staticR"], a);
    expect(rig.count("atlas", "sprites/1/atlas-0.webp")).toBe(2);
    expect(rig.count("json", "sprites/1/atlas-0.json")).toBe(2);
    expect(library.texture("sprite", 1, "p1")).toBeDefined();
  });

  it("sprites: gzip meta through default loader", async () => {
    const requested: string[] = [];
    const bodies = new Map<string, Uint8Array | string>();
    const put = async (path: string, as: "gzip" | "plain" | "plain-gz") => {
      const text = await readFile(FIXTURES + path, "utf8");
      if (as === "gzip") bodies.set(`${BASE}${path}.gz`, gzipSync(text));
      else if (as === "plain-gz") bodies.set(`${BASE}${path}.gz`, text);
      else bodies.set(`${BASE}${path}`, text);
    };
    await put("sprites/1/meta.json", "gzip");
    await put("sprites/1/atlas-0.json", "plain");
    await put("sprites/1/atlas-1.json", "plain");
    // El protocolo de la app podría servir el cuerpo ya descomprimido: también vale.
    await put("sprites/2/meta.json", "plain-gz");
    await put("sprites/2/atlas-0.json", "plain");

    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        requested.push(url);
        if (url.endsWith("/sprites/77/meta.json.gz")) {
          return new Response("boom", { status: 500 });
        }
        const body = bodies.get(url);
        if (body === undefined) return new Response(null, { status: 404 });
        return new Response(body as BodyInit, { status: 200 });
      }),
    );

    const loader = createDefaultSpriteLoader();
    expect(await loader.gzipJson(`${BASE}sprites/9/meta.json.gz`)).toBeNull();
    expect(await loader.json(`${BASE}sprites/9/atlas-0.json`)).toBeNull();
    await expect(
      loader.gzipJson(`${BASE}sprites/77/meta.json.gz`),
    ).rejects.toThrow(/HTTP 500/);

    const warnings: string[] = [];
    const library = createSpriteLibrary(BASE, {
      loader,
      warn: (m) => warnings.push(m),
    });
    const meta = parts(await library.load("sprite", 1));
    expect(meta.mode).toBe("parts");
    expect(meta.mats).toBeInstanceOf(Float32Array);
    expect(meta.mats.length).toBe(12);
    expect(meta.animKeys.get("dier")).toBe("DieR");
    expect(rows(meta.poses)).toEqual([[0, 1, 2], [3], [4, 5]]);
    expect(requested).toContain(`${BASE}sprites/1/meta.json.gz`);
    expect(requested).toContain(`${BASE}sprites/1/atlas-1.json`);

    // Cuerpo sin gzip en una URL .gz y un 404.
    const baked = await library.load("sprite", 2);
    expect(baked?.mode).toBe("baked");
    expect(await library.load("sprite", 9)).toBeNull();
    expect(library.meta("sprite", 9)).toBeNull();
    expect(warnings).toEqual([]);

    // Un 500 avisa una vez y no se recuerda.
    expect(await library.load("sprite", 77)).toBeNull();
    expect(await library.load("sprite", 77)).toBeNull();
    expect(warnings).toHaveLength(1);
    expect(
      requested.filter((u) => u.endsWith("/sprites/77/meta.json.gz")),
    ).toHaveLength(3);
  });

  it("sprites: release during load retains nothing", async () => {
    const { library } = newLibrary();
    const owner = {};

    const pending = library.loadAnims("sprite", 1, ["staticR"], owner);
    library.release(owner);
    await pending;
    expect(library.memory().pinnedBytes).toBe(0);

    // El dueño sigue siendo válido para pedidos posteriores.
    await library.loadAnims("sprite", 1, ["walkR"], owner);
    expect(library.memory().pinnedBytes).toBe(PAGE_1_1);
  });

  it("sprites: metas LRU keeps the retained ones", async () => {
    const { library } = newLibrary();
    const owner = {};

    await library.loadAnims("sprite", 1, ["staticR"], owner);
    const total = SPRITE_META_CACHE_COUNT + 6;
    for (let n = 100; n < 100 + total; n++) {
      expect(await library.load("sprite", n)).not.toBeNull();
    }

    // Las 6 más antiguas sin páginas retenidas se olvidaron; la retenida y las nuevas siguen.
    expect(library.meta("sprite", 100)).toBeUndefined();
    expect(library.meta("sprite", 105)).toBeUndefined();
    expect(library.meta("sprite", 106)).toBeDefined();
    expect(library.meta("sprite", 100 + total - 1)).toBeDefined();
    expect(library.meta("sprite", 1)).toBeDefined();
    expect(library.memory().metas).toBe(SPRITE_META_CACHE_COUNT + 1);
    expect(library.texture("sprite", 1, "p1")).toBeDefined();

    // Al soltarla pasa a la LRU y desplaza a la más antigua.
    library.release(owner);
    expect(library.memory().metas).toBe(SPRITE_META_CACHE_COUNT);
    expect(library.meta("sprite", 107)).toBeUndefined();
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});
