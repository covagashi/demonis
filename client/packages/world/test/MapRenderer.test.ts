import { cellToScreen } from "@dc/game-core/rules";
import type { Container, Filter, Sprite } from "pixi.js";
import { describe, expect, it } from "vitest";

import { ANIM_FPS } from "../src/actors/animPlayer";
import {
  FRIGOST_HIT_RECT,
  FRIGOST_RESOURCE_GFX,
  MASKED_LAYERS,
  ODD_ROTATION_SCALE_X,
  ODD_ROTATION_SCALE_Y,
} from "../src/layers";
import { MapRenderer, preloadMap } from "../src/map/MapRenderer";
import {
  groundTransform,
  object2Frame,
  object2Transform,
} from "../src/map/placement";
import { variantIndex } from "../src/variant";
import { composedJson, fakeSprites } from "./actorFixtures";
import { fakeTiles, loadWorldMap } from "./fixtures";

const OPTS = { animate: false, showGrid: false, warn: () => {} };

function labelsOf(c: Container): string[] {
  return c.children.map((ch) => ch.label);
}

function textureLabel(node: Container): string {
  return (node as Sprite).texture.label ?? "";
}

describe("MapRenderer (sprint 12, T5)", () => {
  it("MapRenderer: layer order matches table", () => {
    const map = loadWorldMap(10000);
    const r = new MapRenderer(map, fakeTiles(), OPTS);
    expect(r.root.label).toBe("map");
    expect(labelsOf(r.root)).toEqual(["maskShape", "masked", "overlay"]);
    const masked = r.root.children[1] as Container;
    expect(labelsOf(masked)).toEqual([...MASKED_LAYERS]);
    expect(masked.mask).toBe(r.root.children[0]);
    const maskBounds = (r.root.children[0] as Container).getLocalBounds();
    expect([
      maskBounds.x,
      maskBounds.y,
      maskBounds.width,
      maskBounds.height,
    ]).toEqual([0, 0, 742, 432]);

    const layers = r.layers();
    // Fondo primero, en el (0,0) del mapa menos su origen y a su tamaño en px de Flash.
    const ground = layers.ground.children;
    expect(ground[0]?.label).toBe("background");
    const bg = ground[0] as Sprite;
    expect([bg.x, bg.y, bg.width, bg.height]).toEqual([-56, -20, 907, 507]);
    expect([bg.anchor.x, bg.anchor.y]).toEqual([0, 0]);
    // Suelos y capa 1 por id de celda creciente, cada uno en `cellToScreen`.
    for (const layer of [layers.ground, layers.object1]) {
      const ids = layer.children
        .filter((c) => c.label !== "background")
        .map((c) => Number(c.label.split(":")[1]));
      expect(ids.length).toBeGreaterThan(0);
      expect(ids).toEqual([...ids].sort((a, b) => a - b));
    }
    const g250 = layers.ground.children.find((c) => c.label === "ground:250");
    const p250 = cellToScreen(250, 15, map.cells[250]?.groundLevel ?? 7);
    expect([g250?.x, g250?.y]).toEqual([p250.x, p250.y]);
    expect(layers.grid.visible).toBe(false);
    expect(layers.object2.sortableChildren).toBe(true);
    for (const name of ["zone", "select", "pointer", "overlay"] as const) {
      expect(layers[name].children).toHaveLength(0);
    }
    r.destroy();
  });

  it("MapRenderer: zIndex of object2 is cell*100", () => {
    const map = loadWorldMap(8954);
    const r = new MapRenderer(map, fakeTiles(), OPTS);
    const children = r.layers().object2.children;
    const expected = map.cells.filter(
      (c) => c.active === 1 && c.layerObject2Num !== 0,
    ).length;
    expect(children).toHaveLength(expected);
    expect(expected).toBe(102);
    for (const ch of children) {
      const cell = Number(ch.label.split(":")[1]);
      expect(ch.zIndex).toBe(cell * 100);
    }
    r.destroy();
  });

  it("MapRenderer: rotation and flip transforms", () => {
    const map6 = loadWorldMap(6);
    const c19 = map6.cells[19];
    expect(c19?.layerGroundNum).toBe(5);
    expect(c19?.layerGroundRot).toBe(1);
    expect(c19?.groundSlope).toBe(1);
    const r = new MapRenderer(map6, fakeTiles(), OPTS);
    const g19 = r.layers().ground.children.find((c) => c.label === "ground:19");
    expect(g19?.rotation).toBeCloseTo(Math.PI / 2, 12);
    expect(g19?.scale.x).toBeCloseTo(ODD_ROTATION_SCALE_X, 12);
    expect(g19?.scale.y).toBeCloseTo(ODD_ROTATION_SCALE_Y, 12);
    r.destroy();

    // Reglas sueltas: 180 sin escala, espejo tras la escala, pendiente sin rotación.
    const base = { groundSlope: 1, layerGroundRot: 0, layerGroundFlip: 0 };
    expect(groundTransform({ ...base, layerGroundRot: 2 })).toEqual({
      rotation: Math.PI,
      scaleX: 1,
      scaleY: 1,
    });
    expect(
      groundTransform({ ...base, layerGroundRot: 3, layerGroundFlip: 1 }),
    ).toEqual({
      rotation: (3 * Math.PI) / 2,
      scaleX: -ODD_ROTATION_SCALE_X,
      scaleY: ODD_ROTATION_SCALE_Y,
    });
    expect(
      groundTransform({
        groundSlope: 4,
        layerGroundRot: 1,
        layerGroundFlip: 1,
      }),
    ).toEqual({ rotation: 0, scaleX: -1, scaleY: 1 });
    expect(object2Transform({ layerObject2Flip: 1 }).scaleX).toBe(-1);

    // Zaap del 7411 (celda 297, objeto 7000 con espejo).
    const map7411 = loadWorldMap(7411);
    const r2 = new MapRenderer(map7411, fakeTiles(), OPTS);
    const zaap = r2
      .layers()
      .object2.children.find((c) => c.label === "object2:297");
    expect(map7411.cells[297]?.layerObject2Flip).toBe(1);
    expect(zaap?.scale.x).toBe(-1);
    expect(zaap?.rotation).toBe(0);
    r2.destroy();
  });

  it("MapRenderer: inactive cells draw nothing", () => {
    const map = loadWorldMap(4);
    const inactive = new Set(
      map.cells.flatMap((c, i) => (c.active === 1 ? [] : [i])),
    );
    expect(inactive.size).toBe(220);
    const r = new MapRenderer(map, fakeTiles(), OPTS);
    const layers = r.layers();
    let drawn = 0;
    for (const layer of [layers.ground, layers.object1, layers.object2]) {
      for (const ch of layer.children) {
        const cell = Number(ch.label.split(":")[1]);
        expect(inactive.has(cell)).toBe(false);
        drawn++;
      }
    }
    const expected = map.cells.reduce(
      (n, c) =>
        c.active !== 1
          ? n
          : n +
            Number(c.layerGroundNum !== 0) +
            Number(c.layerObject1Num !== 0) +
            Number(c.layerObject2Num !== 0),
      0,
    );
    expect(drawn).toBe(expected);
    r.destroy();
  });

  it("MapRenderer: GDF changes texture only", () => {
    // Mapa 4: recursos 7526 (`stop_multi` de 5 frames) interactivos en 151, 164, 178 y 191.
    const map = loadWorldMap(4, [[164, 3]]);
    const tiles = fakeTiles({
      object: { 7526: { kind: "stop_multi", frames: 5 } },
    });
    const r = new MapRenderer(map, tiles, OPTS);
    const layers = r.layers();
    const snapshot = () => Object.values(layers).map((l) => [...l.children]);
    const before = snapshot();
    const obj = layers.object2.children.find(
      (c) => c.label === "object2:151",
    ) as Sprite;
    expect(textureLabel(obj)).toBe("object:7526:1");
    // Un `GDF` anterior a la construcción (celda 164) ya se ve.
    const obj164 = layers.object2.children.find(
      (c) => c.label === "object2:164",
    ) as Sprite;
    expect(textureLabel(obj164)).toBe("object:7526:3");

    expect(r.objectAt(obj.x, obj.y - 5)).toEqual({ cellId: 151, gfxId: 7526 });
    r.setObjectFrame(151, 4, false);
    expect(textureLabel(obj)).toBe("object:7526:4");
    expect([obj.anchor.x, obj.anchor.y]).toEqual([
      tiles.anchorOf(4).x,
      tiles.anchorOf(4).y,
    ]);
    expect(r.objectAt(obj.x, obj.y - 5)).toBeNull();
    // Frame mayor que los que tiene: el último (`gotoAndStop` más allá del final).
    r.setObjectFrame(151, 9, true);
    expect(textureLabel(obj)).toBe("object:7526:5");
    expect(r.objectAt(obj.x, obj.y - 5)).toEqual({ cellId: 151, gfxId: 7526 });
    // Mismos nodos en todas las capas: nada se reconstruyó.
    const after = snapshot();
    expect(after.map((l) => l.length)).toEqual(before.map((l) => l.length));
    after.forEach((l, i) => {
      l.forEach((node, j) => {
        expect(node).toBe(before[i]?.[j]);
      });
    });
    r.destroy();
  });

  it("MapRenderer: GDF frame per class follows gotoAndStop of the Flash", () => {
    const anim = {
      kind: "anim_loop" as const,
      frames: 10,
      fps: 60,
      originPx: [0, 0] as const,
      sizePx: [1, 1] as const,
    };
    expect(object2Frame(anim, 1, 2, undefined)).toEqual({
      index: 1,
      animated: true,
    });
    expect(object2Frame(anim, 1, 2, 3)).toEqual({ index: 3, animated: false });
    const child = { ...anim, kind: "anim_child" as const };
    expect(object2Frame(child, 1, 2, 3)).toEqual({ index: 1, animated: true });
    const rnd = {
      kind: "random_variant" as const,
      frames: 4,
      variants: 4,
      originPx: [0, 0] as const,
      sizePx: [1, 1] as const,
    };
    expect(object2Frame(rnd, 6, 19, undefined).index).toBe(
      variantIndex(6, 19, "object2", 4),
    );
    expect(object2Frame(rnd, 6, 19, 2)).toEqual({ index: 2, animated: false });
    const rndChild = { ...rnd, kind: "random_child" as const };
    expect(object2Frame(rndChild, 6, 19, 2).index).toBe(
      variantIndex(6, 19, "object2", 4),
    );
  });

  it("MapRenderer: animated tiles run at 60 fps and stay on frame 1 without animate", () => {
    const map = loadWorldMap(7787);
    const tiles = fakeTiles({
      object: { 7350: { kind: "anim_child", frames: 320, fps: 60 } },
    });
    const still = new MapRenderer(map, tiles, OPTS);
    const s103 = still
      .layers()
      .object2.children.find((c) => c.label === "object2:103") as Sprite;
    still.tick(1000);
    expect(textureLabel(s103)).toBe("object:7350:1");
    expect(still.animatedCount).toBe(0);
    still.destroy();

    const live = new MapRenderer(map, tiles, { ...OPTS, animate: true });
    const a103 = live
      .layers()
      .object2.children.find((c) => c.label === "object2:103") as Sprite;
    live.tick(0);
    expect(textureLabel(a103)).toBe("object:7350:1");
    live.tick(1000); // 60 frames: el 61
    expect(textureLabel(a103)).toBe("object:7350:61");
    expect([a103.anchor.x, a103.anchor.y]).toEqual([
      tiles.anchorOf(61).x,
      tiles.anchorOf(61).y,
    ]);
    live.tick((320 / 60) * 1000 + 1); // vuelta completa
    expect(textureLabel(a103)).toBe("object:7350:1");
    // `anim_child` con `GDF`: el hijo sigue animado.
    live.setObjectFrame(103, 2, true);
    expect(live.animatedCount).toBeGreaterThan(0);
    live.tick(500);
    expect(textureLabel(a103)).toBe("object:7350:31");
    live.destroy();
  });

  it("MapRenderer: hover filter only on interactive objects and hit area of Frigost", () => {
    const map = loadWorldMap(7411);
    const r = new MapRenderer(map, fakeTiles(), OPTS);
    const filter = {} as Filter;
    const zaap = r
      .layers()
      .object2.children.find((c) => c.label === "object2:297") as Sprite;
    // Área de clic con espejo: el rectángulo (-10..30, -20..10) se refleja en x.
    expect(r.objectAt(zaap.x - 25, zaap.y)).toEqual({
      cellId: 297,
      gfxId: 7000,
    });
    expect(r.objectAt(zaap.x + 25, zaap.y)).toBeNull();
    r.setHover(297, filter);
    expect(zaap.filters).toEqual([filter]);
    expect(r.hoveredCell).toBe(297);
    // Un objeto no interactivo no recibe hover.
    const plain = map.cells.findIndex(
      (c) =>
        c.active === 1 &&
        c.layerObject2Num !== 0 &&
        c.layerObject2Interactive === 0,
    );
    r.setHover(plain, filter);
    expect(r.hoveredCell).toBeNull();
    expect(zaap.filters).toBeNull();
    r.setHover(297, filter);
    r.setObjectFrame(297, 1, false);
    expect(r.hoveredCell).toBeNull();
    r.destroy();

    // Recurso de Frigost: clip vacío con el rectángulo fijo, sin símbolo.
    const cells = map.cells.map((c, i) =>
      i === 250
        ? { ...c, layerObject2Num: 7536, layerObject2Interactive: 0 }
        : c,
    );
    const frigost = new MapRenderer({ ...map, cells }, fakeTiles(), OPTS);
    const node = frigost
      .layers()
      .object2.children.find((c) => c.label === "object2:250") as Container;
    expect("texture" in node).toBe(false);
    expect(node.zIndex).toBe(25_000);
    const p = cellToScreen(250, 15, cells[250]?.groundLevel ?? 7);
    // Sin `GDF` usa el bit de la celda (0): no se puede elegir hasta que `GDF` lo active.
    expect(frigost.objectAt(p.x, p.y - 30)).toBeNull();
    frigost.setObjectFrame(250, 1, true);
    expect(frigost.objectAt(p.x, p.y - 30)).toEqual({
      cellId: 250,
      gfxId: 7536,
    });
    expect(frigost.objectAt(p.x + FRIGOST_HIT_RECT.x - 1, p.y)).toBeNull();
    frigost.destroy();
  });
});

/** Sprites visibles con la textura `name` dentro de `node`, con su `x` local (en orden de dibujo). */
function piecesNamed(node: Container, name: string): number[] {
  const out: number[] = [];
  const walk = (c: Container): void => {
    if (!c.visible) return;
    if ((c as Sprite).texture?.label === name) out.push(c.x);
    for (const ch of c.children) walk(ch as Container);
  };
  walk(node);
  return out;
}

describe("MapRenderer: objetos compuestos (sprint 13, T10)", () => {
  it("MapRenderer: composed object uses PartsClip and skips baked pages", async () => {
    const map = loadWorldMap(10000);
    const cells = map.cells;
    const object2 = (except: number[]) =>
      cells.findIndex(
        (c) =>
          c.active === 1 &&
          c.layerObject2Num !== 0 &&
          !FRIGOST_RESOURCE_GFX.has(c.layerObject2Num) &&
          !except.includes(c.layerObject2Num),
      );
    // Capa 2: un `anim_loop` sin hijo de 3 frames de raíz (como el 1943) y un `anim_child` (como el
    // 242); capa 1: otro `anim_child`. Gfx distintos y que no se repiten en otra capa.
    const cellLoop = object2([]);
    const gfxLoop = cells[cellLoop]?.layerObject2Num ?? 0;
    const cellChild = object2([gfxLoop]);
    const gfxChild = cells[cellChild]?.layerObject2Num ?? 0;
    const inLayer2 = new Set(cells.map((c) => c.layerObject2Num));
    const cellLayer1 = cells.findIndex(
      (c) =>
        c.active === 1 &&
        c.layerObject1Num !== 0 &&
        !inLayer2.has(c.layerObject1Num),
    );
    const gfxLayer1 = cells[cellLayer1]?.layerObject1Num ?? 0;
    const composed = [gfxLoop, gfxChild, gfxLayer1];
    expect(new Set(composed).size).toBe(3);
    for (const c of cells) {
      expect([gfxLoop, gfxChild]).not.toContain(c.layerObject1Num);
      expect(gfxLayer1).not.toBe(c.layerObject2Num);
    }
    const anim = (kind: "anim_loop" | "anim_child") =>
      ({ kind, frames: 3, fps: 60, composed: true }) as const;
    const infos = {
      object: {
        [gfxLoop]: anim("anim_loop"),
        [gfxChild]: anim("anim_child"),
        [gfxLayer1]: anim("anim_child"),
      },
    };
    const at = (k: number) => (k * 1000) / ANIM_FPS;
    const askedOf = (tiles: ReturnType<typeof fakeTiles>): Set<number> => {
      const asked = new Set<number>();
      const texture = tiles.texture;
      tiles.texture = (layer, id, n) => {
        if (layer === "object") asked.add(id);
        return texture(layer, id, n);
      };
      return asked;
    };

    // Con `sprites`: `_root` de las piezas, ningún frame horneado pedido ni cargado.
    const tiles = fakeTiles(infos);
    const asked = askedOf(tiles);
    const sprites = fakeSprites({
      [`object:${gfxLoop}`]: composedJson(gfxLoop, 3),
      [`object:${gfxChild}`]: composedJson(gfxChild),
      [`object:${gfxLayer1}`]: composedJson(gfxLayer1),
    });
    await preloadMap(map, tiles, {}, sprites);
    const objectLoads = tiles.loads
      .filter((l) => l.layer === "object")
      .flatMap((l) => l.ids);
    expect(objectLoads.length).toBeGreaterThan(0);
    for (const id of composed) expect(objectLoads).not.toContain(id);
    expect(sprites.loads).toEqual(
      composed.map((gfxId) => ({ kind: "object", gfxId, anims: ["_root"] })),
    );

    const r = new MapRenderer(map, tiles, {
      animate: true,
      showGrid: false,
      warn: () => {},
      sprites,
    });
    for (const id of composed) expect(asked.has(id)).toBe(false);
    expect(r.composedCount).toBe(
      cells.filter(
        (c) =>
          c.active === 1 &&
          (composed.includes(c.layerObject1Num) ||
            composed.includes(c.layerObject2Num)),
      ).length,
    );
    const layers = r.layers();
    const nodeLoop = layers.object2.children.find(
      (c) => c.label === `object2:${cellLoop}`,
    ) as Container;
    const nodeChild = layers.object2.children.find(
      (c) => c.label === `object2:${cellChild}`,
    ) as Container;
    const node1 = layers.object1.children.find(
      (c) => c.label === `object1:${cellLayer1}`,
    ) as Container;
    // Misma posición, `zIndex` y transformaciones que el sprite al que sustituye.
    const p = cellToScreen(
      cellLoop,
      map.width,
      cells[cellLoop]?.groundLevel ?? 7,
    );
    expect([nodeLoop.x, nodeLoop.y, nodeLoop.zIndex]).toEqual([
      p.x,
      p.y,
      cellLoop * 100,
    ]);
    expect(nodeLoop.scale.x).toBe(
      object2Transform(cells[cellLoop] ?? ({} as never)).scaleX,
    );
    expect(nodeLoop.children[0]?.label).toBe("partsClip");
    expect(node1.children[0]?.label).toBe("partsClip");

    // Tick `n` = frame horneado `n + 1`: la sub sigue su cabeza (x 0, 5, -3) y la raíz del
    // `anim_loop` añade `p2` desde su frame 1.
    r.tick(0);
    expect(piecesNamed(nodeLoop, "p1")).toEqual([0]);
    expect(piecesNamed(nodeLoop, "p2")).toEqual([]);
    r.tick(at(1));
    expect(piecesNamed(nodeLoop, "p1")).toEqual([5]);
    expect(piecesNamed(nodeLoop, "p2")).toEqual([0]);
    expect(piecesNamed(nodeChild, "p1")).toEqual([5]);
    expect(piecesNamed(node1, "p1")).toEqual([5]);
    r.tick(at(2));
    expect(piecesNamed(node1, "p1")).toEqual([-3]);

    // `GDF` 1: la raíz del `anim_loop` se para en su frame 0 (sin `p2`) y la sub sigue; el
    // `anim_child` no cambia.
    r.setObjectFrame(cellLoop, 1, undefined);
    r.setObjectFrame(cellChild, 1, undefined);
    expect(piecesNamed(nodeLoop, "p2")).toEqual([]);
    expect(piecesNamed(nodeLoop, "p1")).toEqual([-3]);
    r.tick(at(4));
    expect(piecesNamed(nodeLoop, "p2")).toEqual([]);
    expect(piecesNamed(nodeLoop, "p1")).toEqual([5]);
    expect(piecesNamed(nodeChild, "p1")).toEqual([5]);
    // Un frame de `GDF` más allá del final se acota a `frames`, como `gotoAndStop`.
    r.setObjectFrame(cellLoop, 9, undefined);
    expect(piecesNamed(nodeLoop, "p2")).toEqual([0]);
    r.destroy();

    // `animate: false`: frame 0 de todo, sin avanzar.
    const still = new MapRenderer(map, tiles, {
      animate: false,
      showGrid: false,
      warn: () => {},
      sprites,
    });
    const stillNode = still
      .layers()
      .object1.children.find(
        (c) => c.label === `object1:${cellLayer1}`,
      ) as Container;
    still.tick(at(1));
    expect(piecesNamed(stillNode, "p1")).toEqual([0]);
    expect(still.animatedCount).toBe(0);
    still.destroy();

    // Sin `sprites`, horneados como antes; sin la meta de uno, ese va horneado (y se carga).
    const bakedTiles = fakeTiles(infos);
    const bakedAsked = askedOf(bakedTiles);
    await preloadMap(map, bakedTiles, {});
    expect(bakedTiles.loads.flatMap((l) => l.ids)).toEqual(
      expect.arrayContaining(composed),
    );
    new MapRenderer(map, bakedTiles, OPTS).destroy();
    for (const id of composed) expect(bakedAsked.has(id)).toBe(true);

    const partial = fakeTiles(infos);
    const partialAsked = askedOf(partial);
    const fewer = fakeSprites({
      [`object:${gfxLoop}`]: composedJson(gfxLoop, 3),
    });
    await preloadMap(map, partial, {}, fewer);
    const partialLoads = partial.loads.flatMap((l) => l.ids);
    expect(partialLoads).toContain(gfxChild);
    expect(partialLoads).not.toContain(gfxLoop);
    const mixed = new MapRenderer(map, partial, { ...OPTS, sprites: fewer });
    expect(partialAsked.has(gfxChild)).toBe(true);
    expect(partialAsked.has(gfxLoop)).toBe(false);
    mixed.destroy();
  });
});
