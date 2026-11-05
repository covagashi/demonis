import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

import type { Texture } from "pixi.js";
import { describe, expect, it } from "vitest";

import { backgroundKeys, createTileLibrary } from "../src/tiles";
import type { TileLoader } from "../src/tileTypes";

const BASE = "test://assets/";
const FIXTURES = fileURLToPath(
  new URL("./fixtures/sample-out/", import.meta.url),
);

type Request =
  | { kind: "json"; url: string }
  | { kind: "atlas"; url: string }
  | { kind: "image"; url: string }
  | { kind: "release"; url: string };

interface FakeTexture {
  label: string;
  orig: { width: number; height: number };
  defaultAnchor: { x: number; y: number };
}

interface Rig {
  loader: TileLoader;
  requests: Request[];
  warnings: string[];
  warn: (message: string) => void;
  count: (kind: Request["kind"], suffix?: string) => number;
}

interface AtlasData {
  frames: Record<
    string,
    { anchor: { x: number; y: number }; sourceSize: { w: number; h: number } }
  >;
  meta: { scale: string };
}

/** Cargador falso: lee los JSON de `test/fixtures/sample-out/` y fabrica texturas con forma de textura. */
function createRig(failing: ReadonlySet<string> = new Set()): Rig {
  const requests: Request[] = [];
  const warnings: string[] = [];
  const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 1));
  const loader: TileLoader = {
    async json(url) {
      requests.push({ kind: "json", url });
      await tick();
      const text = await readFile(FIXTURES + url.slice(BASE.length), "utf8");
      return JSON.parse(text) as unknown;
    },
    async atlas(imageUrl, data) {
      requests.push({ kind: "atlas", url: imageUrl });
      await tick();
      if (failing.has(imageUrl)) throw new Error("red caída");
      const page = data as AtlasData;
      const scale = Number(page.meta.scale);
      const out: Record<string, Texture> = {};
      for (const [name, frame] of Object.entries(page.frames)) {
        const fake: FakeTexture = {
          label: `${imageUrl}#${name}`,
          orig: {
            width: frame.sourceSize.w / scale,
            height: frame.sourceSize.h / scale,
          },
          defaultAnchor: frame.anchor,
        };
        out[name] = fake as unknown as Texture;
      }
      return out;
    },
    async image(url) {
      requests.push({ kind: "image", url });
      await tick();
      const fake: FakeTexture = {
        label: url,
        orig: { width: 1247, height: 881 },
        defaultAnchor: { x: 0, y: 0 },
      };
      return fake as unknown as Texture;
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
    count: (kind, suffix) =>
      requests.filter(
        (r) =>
          r.kind === kind && (suffix === undefined || r.url.endsWith(suffix)),
      ).length,
  };
}

async function readyLibrary(
  failing?: ReadonlySet<string>,
  cacheBudgetBytes?: number,
) {
  const rig = createRig(failing);
  const library = createTileLibrary(BASE, {
    loader: rig.loader,
    warn: rig.warn,
    ...(cacheBudgetBytes !== undefined ? { cacheBudgetBytes } : {}),
  });
  await library.ready();
  return { rig, library };
}

const label = (texture: Texture | undefined) =>
  (texture as unknown as FakeTexture | undefined)?.label;

describe("tiles", () => {
  it("tiles: info returns kind and frames", async () => {
    const { library } = await readyLibrary();

    // Suelos.
    expect(library.info("ground", 3)).toEqual({
      kind: "stop_multi",
      frames: 4,
      originPx: [27.8, 14.65],
      sizePx: [55.5, 29.5],
    });
    expect(library.info("ground", 39)).toMatchObject({
      kind: "random_variant",
      frames: 3,
      variants: 3,
    });
    expect(library.info("ground", 41)).toMatchObject({
      kind: "random_child",
      frames: 2,
      variants: 2,
    });
    expect(library.info("ground", 5)).toMatchObject({
      kind: "static",
      frames: 1,
    });
    expect(library.info("ground", 1)).toMatchObject({
      kind: "static",
      frames: 1,
      isBackground: true,
    });
    expect(library.info("ground", 3)).not.toHaveProperty("variants");
    expect(library.info("ground", 3)).not.toHaveProperty("fps");
    expect(library.info("ground", 5)).not.toHaveProperty("isBackground");

    // Objetos.
    expect(library.info("object", 1)).toMatchObject({
      kind: "static",
      frames: 1,
    });
    expect(library.info("object", 253)).toMatchObject({
      kind: "anim_loop",
      frames: 2,
      fps: 60,
    });
    expect(library.info("object", 112)).toMatchObject({
      kind: "anim_child",
      frames: 3,
      fps: 60,
      originPx: [51.45, 49.9],
      sizePx: [78, 76],
    });
    expect(library.info("object", 112)).not.toHaveProperty("variants");
    expect(library.info("object", 14)).toMatchObject({
      kind: "random_child",
      frames: 3,
      variants: 3,
    });
    expect(library.info("object", 389)).toMatchObject({
      kind: "procedural",
      frames: 1,
    });

    // Los ids no cruzan de capa y los desconocidos no existen.
    expect(library.info("object", 3)).toBeUndefined();
    expect(library.info("ground", 999)).toBeUndefined();
  });

  it("tiles: composed index marks TileInfo", async () => {
    // `tiles/composed/index.json` = { objects: [112, 9999] } (9999 no está en tiles.json).
    const { rig, library } = await readyLibrary();
    expect(library.info("object", 112)?.composed).toBe(true);
    expect(library.info("object", 253)).not.toHaveProperty("composed");
    expect(library.info("object", 9999)).toBeUndefined();
    expect(rig.count("json", "tiles/composed/index.json")).toBe(1);
    expect(rig.warnings).toEqual([]);
    // `load` sigue cargando los frames horneados de un id compuesto (los usa el mundo sin `sprites`).
    await library.load("object", [112]);
    expect(label(library.texture("object", 112, 1))).toBe(
      `${BASE}tiles/atlas/object-0.webp#o112_f1`,
    );

    // Sin índice (404): ninguno compuesto y sin aviso; con otro fallo, aviso y ninguno.
    for (const [error, warns] of [
      ["HTTP 404 al pedir tiles/composed/index.json", 0],
      ["HTTP 500 al pedir tiles/composed/index.json", 1],
    ] as const) {
      const other = createRig();
      const json = other.loader.json.bind(other.loader);
      const lib = createTileLibrary(BASE, {
        loader: {
          ...other.loader,
          json: (url) =>
            url.endsWith("tiles/composed/index.json")
              ? Promise.reject(new Error(error))
              : json(url),
        },
        warn: other.warn,
      });
      await lib.ready();
      expect(lib.info("object", 112)).not.toHaveProperty("composed");
      expect(lib.info("object", 112)?.kind).toBe("anim_child");
      expect(other.warnings).toHaveLength(warns);
    }
  });

  it("tiles: info is undefined until ready resolves", async () => {
    const rig = createRig();
    const library = createTileLibrary(BASE, {
      loader: rig.loader,
      warn: rig.warn,
    });
    expect(library.info("ground", 3)).toBeUndefined();
    expect(library.texture("ground", 3, 1)).toBeUndefined();
    expect(rig.warnings).toEqual([]);
    await Promise.all([library.ready(), library.ready()]);
    expect(library.info("ground", 3)).toBeDefined();
    await library.ready();
    // tiles.json, backgrounds/index.json, tiles/composed/index.json (sprint 13, T10), el intento
    // de tiles/atlas/index.json (sprint 37, T4; aquí no existe) y las 3 páginas: una sola lectura
    // aunque ready se repita.
    expect(rig.count("json")).toBe(7);
  });

  it("tiles: lazy loads one atlas per first use", async () => {
    const { rig, library } = await readyLibrary();

    // ready() solo lee datos: ninguna imagen.
    expect(rig.count("json")).toBe(7);
    expect(rig.count("atlas")).toBe(0);
    expect(rig.count("image")).toBe(0);
    expect(library.texture("ground", 3, 1)).toBeUndefined();
    expect(rig.warnings).toEqual([]);

    // El suelo 3 reparte sus 4 texturas en dos páginas: se piden las dos, y solo ellas.
    await library.load("ground", [3]);
    expect(rig.count("atlas")).toBe(2);
    expect(rig.count("atlas", "tiles/atlas/ground-0.webp")).toBe(1);
    expect(rig.count("atlas", "tiles/atlas/ground-1.webp")).toBe(1);
    expect(label(library.texture("ground", 3, 1))).toBe(
      `${BASE}tiles/atlas/ground-0.webp#g3_f1`,
    );
    expect(label(library.texture("ground", 3, 2))).toBe(
      `${BASE}tiles/atlas/ground-0.webp#g3_f2`,
    );
    expect(label(library.texture("ground", 3, 3))).toBe(
      `${BASE}tiles/atlas/ground-1.webp#g3_f3`,
    );
    expect(label(library.texture("ground", 3, 4))).toBe(
      `${BASE}tiles/atlas/ground-1.webp#g3_f4`,
    );

    // Otros ids de páginas ya cargadas no vuelven a pedir nada; la página nueva se pide una vez,
    // también con llamadas concurrentes.
    await Promise.all([
      library.load("ground", [39, 5]),
      library.load("ground", [41]),
      library.load("object", [1]),
      library.load("object", [253, 112]),
      library.load("object", [14]),
    ]);
    expect(rig.count("atlas")).toBe(3);
    expect(rig.count("atlas", "tiles/atlas/object-0.webp")).toBe(1);
    expect(label(library.texture("ground", 39, 3))).toBe(
      `${BASE}tiles/atlas/ground-0.webp#g39_f3`,
    );
    expect(label(library.texture("object", 112, 2))).toBe(
      `${BASE}tiles/atlas/object-0.webp#o112_f2`,
    );

    // Ids desconocidos y vacíos se ignoran sin rechazar.
    await expect(library.load("ground", [999, 1])).resolves.toBeUndefined();
    await expect(library.load("object", [])).resolves.toBeUndefined();
    expect(rig.count("atlas")).toBe(3);
    expect(rig.warnings).toEqual([]);
  });

  it("tiles: with tiles/atlas/index.json, ready reads no page and each page is read when loaded", async () => {
    const rig = createRig();
    const read = async (rel: string) =>
      JSON.parse(await readFile(FIXTURES + rel, "utf8")) as {
        atlases: string[];
        frames: Record<string, unknown>;
        meta: { image: string; size?: { w: number; h: number } };
      };
    const { atlases } = await read("tiles/tiles.json");
    const pages: Array<{
      image: string;
      size: [number, number];
      frames: string[];
    }> = [];
    for (const path of atlases) {
      const page = await read(path);
      pages.push({
        image: page.meta.image,
        size: [page.meta.size?.w ?? 0, page.meta.size?.h ?? 0],
        frames: Object.keys(page.frames),
      });
    }
    const json = rig.loader.json.bind(rig.loader);
    rig.loader.json = async (url) => {
      if (url === `${BASE}tiles/atlas/index.json`) {
        rig.requests.push({ kind: "json", url });
        return { v: 1, atlases, pages };
      }
      return json(url);
    };
    const library = createTileLibrary(BASE, {
      loader: rig.loader,
      warn: rig.warn,
    });
    await library.ready();
    // tiles.json, backgrounds/index.json, tiles/composed/index.json y el índice: ninguna página.
    expect(rig.count("json")).toBe(4);
    expect(rig.count("json", "ground-0.json")).toBe(0);
    await library.load("ground", [3]);
    expect(rig.count("json", "ground-0.json")).toBe(1);
    expect(rig.count("json", "ground-1.json")).toBe(1);
    expect(rig.count("json", "object-0.json")).toBe(0);
    expect(rig.count("atlas")).toBe(2);
    expect(label(library.texture("ground", 3, 3))).toBe(
      `${BASE}tiles/atlas/ground-1.webp#g3_f3`,
    );
    expect(rig.warnings).toEqual([]);
  });

  it("tiles: an index that does not match tiles.json is ignored", async () => {
    const rig = createRig();
    const json = rig.loader.json.bind(rig.loader);
    rig.loader.json = async (url) =>
      url === `${BASE}tiles/atlas/index.json`
        ? { v: 1, atlases: ["tiles/atlas/otra.json"], pages: [] }
        : json(url);
    const library = createTileLibrary(BASE, {
      loader: rig.loader,
      warn: rig.warn,
    });
    await library.ready();
    expect(rig.count("json", "ground-0.json")).toBe(1);
    await library.load("ground", [3]);
    expect(label(library.texture("ground", 3, 1))).toBe(
      `${BASE}tiles/atlas/ground-0.webp#g3_f1`,
    );
  });

  it("tiles: concurrent first load requests each page once", async () => {
    const { rig, library } = await readyLibrary();
    await Promise.all([
      library.load("ground", [3]),
      library.load("ground", [3]),
      library.load("ground", [39]),
      library.load("object", [1]),
      library.load("object", [253]),
    ]);
    expect(rig.count("atlas")).toBe(3);
  });

  it("tiles: failed page warns once and never rejects", async () => {
    const failing = new Set([`${BASE}tiles/atlas/ground-1.webp`]);
    const { rig, library } = await readyLibrary(failing);
    await expect(library.load("ground", [3, 41])).resolves.toBeUndefined();
    await expect(library.load("ground", [3])).resolves.toBeUndefined();
    expect(rig.warnings).toHaveLength(1);
    expect(rig.warnings[0]).toContain("ground-1.webp");
    expect(library.texture("ground", 3, 1)).toBeDefined();
    expect(library.texture("ground", 3, 3)).toBeUndefined();
    expect(rig.count("atlas", "tiles/atlas/ground-1.webp")).toBe(1);
  });

  it("tiles: frame out of range warns once", async () => {
    const { rig, library } = await readyLibrary();
    await library.load("ground", [39]);

    expect(library.texture("ground", 39, 4)).toBeUndefined();
    expect(library.texture("ground", 39, 4)).toBeUndefined();
    expect(library.texture("ground", 39, 0)).toBeUndefined();
    expect(library.texture("ground", 39, 1.5)).toBeUndefined();
    expect(rig.warnings).toHaveLength(1);
    expect(rig.warnings[0]).toContain("ground 39");

    // Id inexistente y fondo suelto: un aviso por capa e id.
    expect(library.texture("ground", 999, 1)).toBeUndefined();
    expect(library.texture("ground", 999, 1)).toBeUndefined();
    expect(library.texture("object", 999, 1)).toBeUndefined();
    expect(library.texture("ground", 1, 1)).toBeUndefined();
    expect(library.texture("ground", 1, 1)).toBeUndefined();
    expect(rig.warnings).toHaveLength(4);

    // Índices válidos de una página aún sin cargar: sin aviso.
    expect(library.texture("object", 1, 1)).toBeUndefined();
    expect(library.texture("ground", 39, 1)).toBeDefined();
    expect(rig.warnings).toHaveLength(4);
  });

  it("tiles: background prefers backgrounds folder", async () => {
    const { rig, library } = await readyLibrary();

    // El suelo 341 también existe en el atlas, pero gana la entrada de backgrounds/index.json.
    expect(library.info("ground", 341)).toBeDefined();
    expect(library.background(10000, 341)).toBeUndefined();
    await Promise.all([
      library.loadBackground(10000, 341),
      library.loadBackground(10001, 341),
    ]);
    expect(rig.count("image")).toBe(1);
    expect(rig.count("atlas")).toBe(0);
    const bg = library.background(10000, 341);
    expect(bg?.key).toBe("341");
    expect(label(bg?.texture)).toBe(`${BASE}backgrounds/341.webp`);
    expect(bg?.originPx).toEqual([56, 20]);
    expect(bg?.sizePx).toEqual([907, 507]);
    expect(library.background(10001, 341)).toBe(bg);

    // El de biblioteca 20694 desde un mapa normal no es el de Frigost.
    await library.loadBackground(10000, 20694);
    const lib = library.background(10000, 20694);
    expect(lib?.key).toBe("ground/20694");
    expect(label(lib?.texture)).toBe(`${BASE}backgrounds/20694.webp`);
    expect(lib?.originPx).toEqual([0, -0.05]);
    expect(lib?.sizePx).toEqual([742, 432]);

    // Sin entrada en el índice, cae al suelo del atlas con su ancla y tamaño en px de Flash.
    await library.loadBackground(10000, 5);
    expect(rig.count("atlas", "tiles/atlas/ground-0.webp")).toBe(1);
    const tile = library.background(10000, 5);
    expect(tile?.key).toBe("tile/5");
    expect(label(tile?.texture)).toBe(`${BASE}tiles/atlas/ground-0.webp#g5_f1`);
    expect(tile?.originPx).toEqual([34, 18]);
    expect(tile?.sizePx).toEqual([68, 36]);

    // Sin fondo, o inexistente (aviso una sola vez).
    await library.loadBackground(10000, 0);
    expect(library.background(10000, 0)).toBeUndefined();
    expect(rig.warnings).toEqual([]);
    await library.loadBackground(10000, 777);
    expect(library.background(10000, 777)).toBeUndefined();
    expect(library.background(10000, 777)).toBeUndefined();
    expect(rig.warnings).toHaveLength(1);
  });

  it("tiles: frigost maps use frigost backgrounds", async () => {
    // Los cinco casos del README de @dc/world, sección 8.
    expect(backgroundKeys(10000, 341)).toEqual(["ground/341", "341"]);
    expect(backgroundKeys(21000, 21000)).toEqual(["21000", "ground/21000"]);
    expect(backgroundKeys(20694, 20694)).toEqual(["20694", "ground/20694"]);
    expect(backgroundKeys(10000, 20694)).toEqual(["ground/20694", "20694"]);
    expect(backgroundKeys(21897, 5)).toEqual(["ground/5", "5"]);

    // Bordes de los rangos y sin fondo.
    const frigost = (mapId: number) => backgroundKeys(mapId, 7)[0] === "7";
    for (const mapId of [21000, 21895, 21900, 21920, 20694, 20697]) {
      expect(frigost(mapId), `mapa ${mapId}`).toBe(true);
    }
    for (const mapId of [20693, 20698, 20999, 21896, 21899, 21921]) {
      expect(frigost(mapId), `mapa ${mapId}`).toBe(false);
    }
    expect(backgroundKeys(21000, 0)).toEqual([]);

    // Resolución completa: Frigost se dibuja a sizePx, no a la escala del bitmap.
    const { rig, library } = await readyLibrary();
    await library.loadBackground(21000, 21000);
    const frigostBg = library.background(21000, 21000);
    expect(frigostBg?.key).toBe("21000");
    expect(label(frigostBg?.texture)).toBe(
      `${BASE}backgrounds/frigost/21000.webp`,
    );
    expect(frigostBg?.sizePx).toEqual([743, 434]);
    expect(frigostBg?.originPx).toEqual([0, 0]);

    await library.loadBackground(20694, 20694);
    const clash = library.background(20694, 20694);
    expect(clash?.key).toBe("20694");
    expect(label(clash?.texture)).toBe(`${BASE}backgrounds/frigost/20694.webp`);
    expect(clash?.sizePx).toEqual([743, 434]);
    expect(rig.warnings).toEqual([]);
  });

  // Revisión final del sprint 12 (pregunta 23): memoria de vídeo acotada.
  // Cada página del fixture mide 1024x128 RGBA = 524.288 bytes.
  const PAGE = 1024 * 128 * 4;

  it("tiles: lowering the cache budget releases the oldest unowned pages at once (sprint 38, T5)", async () => {
    const { rig, library } = await readyLibrary(undefined, 4 * PAGE);
    const a = {};
    const b = {};
    await library.load("object", [1], a);
    await library.load("ground", [5], b);
    library.release(a);
    library.release(b);
    expect(rig.count("release")).toBe(0);
    library.setCacheBudget(PAGE);
    expect(rig.requests.filter((r) => r.kind === "release")).toEqual([
      { kind: "release", url: `${BASE}tiles/atlas/object-0.webp` },
    ]);
    library.setCacheBudget(0);
    expect(rig.count("release")).toBe(2);
    expect(library.memory()).toMatchObject({ bytes: 0, pinnedBytes: 0 });
  });

  it("tiles: pages no scene uses are released beyond the cache budget", async () => {
    const { rig, library } = await readyLibrary(undefined, PAGE + 1000);
    const a = {};
    const b = {};
    await library.load("object", [1], a);
    await library.load("ground", [5], b);
    expect(library.memory()).toEqual({
      bytes: 2 * PAGE,
      pinnedBytes: 2 * PAGE,
      pages: 2,
      images: 0,
    });

    // Sin dueño, una página cabe en la caché: no se descarga nada.
    library.release(a);
    expect(rig.count("release")).toBe(0);
    expect(library.texture("object", 1, 1)).toBeDefined();

    // Dos páginas sin dueño no caben: se descarga la usada hace más tiempo (object-0).
    library.release(b);
    expect(rig.requests.filter((r) => r.kind === "release")).toEqual([
      { kind: "release", url: `${BASE}tiles/atlas/object-0.webp` },
    ]);
    expect(library.texture("object", 1, 1)).toBeUndefined();
    expect(library.texture("ground", 5, 1)).toBeDefined();
    expect(library.memory()).toMatchObject({ bytes: PAGE, pinnedBytes: 0 });

    // Volver a pedirla relee su JSON y su imagen; ahora sale la otra.
    await library.load("object", [1]);
    expect(rig.count("atlas", "tiles/atlas/object-0.webp")).toBe(2);
    expect(rig.count("json", "tiles/atlas/object-0.json")).toBe(2);
    expect(library.texture("object", 1, 1)).toBeDefined();
    expect(library.texture("ground", 5, 1)).toBeUndefined();
    expect(rig.count("release", "tiles/atlas/ground-0.webp")).toBe(1);
    expect(rig.warnings).toEqual([]);
  });

  it("tiles: pinned pages and backgrounds are never released", async () => {
    const { rig, library } = await readyLibrary(undefined, 0);
    const scene = {};
    await library.load("ground", [3], scene);
    await library.loadBackground(10000, 341, scene);
    // Presupuesto 0: lo que tiene dueño se queda aunque no quepa.
    expect(rig.count("release")).toBe(0);
    expect(library.texture("ground", 3, 4)).toBeDefined();
    expect(library.background(10000, 341)).toBeDefined();
    expect(library.memory()).toMatchObject({ pages: 2, images: 1 });

    // Otro dueño que comparte una página la mantiene al soltar el primero.
    const other = {};
    await library.load("ground", [41], other);
    library.release(scene);
    expect(rig.count("release", "tiles/atlas/ground-0.webp")).toBe(1);
    expect(rig.count("release", "backgrounds/341.webp")).toBe(1);
    expect(rig.count("release", "tiles/atlas/ground-1.webp")).toBe(0);
    expect(library.background(10000, 341)).toBeUndefined();
    expect(library.texture("ground", 41, 2)).toBeDefined();
    library.release(other);
    expect(rig.count("release")).toBe(3);
    expect(library.memory()).toEqual({
      bytes: 0,
      pinnedBytes: 0,
      pages: 0,
      images: 0,
    });
  });
});
