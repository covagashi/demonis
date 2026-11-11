/**
 * Superposiciones del mundo (sprint 29, T8) sin GPU: barras de borde y soles sobre la escena real
 * de `MapRenderer` (mapa 7411 con el `YEM` de `fixtures/golden/demonis/nav-edges.jsonl`), la entrada
 * de `WorldInput` con el mismo `pick` que `WorldView`, y el logo de archimonstruo con un actor falso.
 */

import type { WorldEdge } from "@dc/game-core";
import { cellToScreen, pickCell, spriteYOffset } from "@dc/game-core/rules";
import { Texture } from "pixi.js";
import { describe, expect, it } from "vitest";

import { Camera } from "../src/camera";
import { type InputHost, type PointerSample, WorldInput } from "../src/input";
import { MapRenderer } from "../src/map/MapRenderer";
import {
  ArchimonsterMarkers,
  MARKER_GAP,
  MARKER_HEIGHT,
} from "../src/overlays/archimonster";
import {
  EDGE_ALPHA,
  EDGE_HOVER_ALPHA,
  EDGE_STRIP,
  EdgeOverlay,
} from "../src/overlays/edges";
import { CellPins, fightRingColor, tintFightClip } from "../src/overlays/pins";
import type { WorldEvent, WorldEventName } from "../src/types";
import { fakeTiles, loadWorldMap } from "./fixtures";

/** `YEM|7411|bas:456,droite:376,gauche:247,haut:22` ya parseado (T3). */
const EDGES_7411: readonly WorldEdge[] = [
  { dir: "bottom", cell: 456 },
  { dir: "right", cell: 376 },
  { dir: "left", cell: 247 },
  { dir: "top", cell: 22 },
];

function setup() {
  const map = loadWorldMap(7411);
  const renderer = new MapRenderer(map, fakeTiles(), {
    animate: false,
    showGrid: false,
    warn: () => {},
  });
  const edges = new EdgeOverlay(renderer.layers().overlay, map, 0x123456);
  edges.set(EDGES_7411);
  const camera = new Camera(1280, 800);
  camera.setMap(map.width, map.height);
  const events: Array<[WorldEventName, WorldEvent]> = [];
  const host: InputHost = {
    camera,
    pick(x, y) {
      const world = camera.screenToMap(x, y);
      const inside =
        world.x >= 0 &&
        world.y >= 0 &&
        world.x <= (map.width - 1) * 53 &&
        world.y <= (map.height - 1) * 27;
      return inside
        ? {
            world,
            cellId: pickCell(map, world.x, world.y),
            object: renderer.objectAt(world.x, world.y),
            edge: edges.hit(world.x, world.y),
          }
        : { world, cellId: null, object: null };
    },
    setHoverObject: (cell) => renderer.setHover(cell, null),
    setHoverEdge: (dir) => edges.setHover(dir),
    emit: (name, e) => events.push([name, e]),
    cameraChanged: () => {},
    setCursor: () => {},
  };
  const input = new WorldInput(host);
  let time = 0;
  const at = (p: { x: number; y: number }, button = 0): PointerSample => {
    time += 1000;
    const s = camera.mapToScreen(p.x, p.y);
    return { x: s.x, y: s.y, button, shift: false, ctrl: false, time };
  };
  const click = (p: { x: number; y: number }, button = 0): void => {
    input.pointerDown(at(p, button));
    input.pointerUp(at(p, button));
  };
  const cellCenter = (cell: number) => {
    const data = map.cells[cell];
    if (data === undefined) throw new Error(`sin celda ${cell}`);
    const p = cellToScreen(cell, map.width, data.groundLevel);
    return { x: p.x, y: p.y + spriteYOffset(data) };
  };
  const clicks = () =>
    events.filter(([n]) => n !== "cellHover" && n !== "actorHover");
  return { map, renderer, edges, input, events, clicks, click, at, cellCenter };
}

describe("edge overlay (sprint 29, T8)", () => {
  it("edge overlay click emits edgeClick not cellClick", () => {
    const t = setup();
    const h = (t.map.height - 1) * 27;
    const w = (t.map.width - 1) * 53;
    // Franja izquierda, a media altura (lejos del sol de la celda 247).
    t.click({ x: EDGE_STRIP / 2, y: h * 0.25 });
    // Sol de la celda 22 (franja de arriba).
    t.click(t.cellCenter(22));
    // Franja derecha con el botón derecho: también se la come (sin `cellClick`).
    t.click({ x: w - 4, y: h * 0.75 }, 2);
    // Centro del mapa: celda normal.
    t.click({ x: w / 2, y: h / 2 });
    const got = t.clicks().map(([n, e]) => [n, e.dir ?? null, e.button]);
    expect(got).toEqual([
      ["edgeClick", "left", 0],
      ["edgeClick", "top", 0],
      ["edgeClick", "right", 2],
      ["cellClick", null, 0],
    ]);
    // El sol de la celda 247 está sobre la franja izquierda: su clic es «left».
    t.events.length = 0;
    t.click(t.cellCenter(247));
    expect(t.clicks().map(([n, e]) => [n, e.dir])).toEqual([
      ["edgeClick", "left"],
    ]);
  });

  it("draws one strip per edge and one sun per cell at the bottom of overlay", () => {
    const t = setup();
    const overlay = t.renderer.layers().overlay;
    expect(overlay.children[0]).toBe(t.edges.root);
    // Las cuatro celdas del `YEM` de 7411 son trigger: su sol ya está en el mapa (gfx 1030).
    expect(t.edges.root.children.map((c) => c.label)).toEqual([
      "edge:top",
      "edge:right",
      "edge:bottom",
      "edge:left",
    ]);
    expect(t.edges.drawn().map((d) => [d.dir, d.suns, d.nativeSuns])).toEqual([
      ["top", [], [22]],
      ["right", [], [376]],
      ["bottom", [], [456]],
      ["left", [], [247]],
    ]);
    const h = (t.map.height - 1) * 27;
    const w = (t.map.width - 1) * 53;
    const drawn = new Map(t.edges.drawn().map((d) => [d.dir, d]));
    expect(drawn.get("left")?.rect).toEqual({
      x: 0,
      y: 0,
      width: EDGE_STRIP,
      height: h,
    });
    expect(drawn.get("bottom")?.rect).toEqual({
      x: 0,
      y: h - EDGE_STRIP,
      width: w,
      height: EDGE_STRIP,
    });
    expect([...drawn.values()].every((d) => d.alpha === EDGE_ALPHA)).toBe(true);
  });

  it("draws a single sun in the middle cell of an edge without trigger cells", () => {
    const t = setup();
    // Fila de abajo de 7411 sin trigger (como las 17 celdas de `bas` del `YEM` de 20605).
    const row = [463, 449, 464, 465, 450].filter(
      (c) => t.map.cells[c] !== undefined && t.map.cells[c]?.isTrigger !== true,
    );
    expect(row.length).toBeGreaterThanOrEqual(3);
    t.edges.set(row.map((cell) => ({ dir: "bottom", cell })));
    const middle = [...row].sort((a, b) => a - b)[
      Math.floor((row.length - 1) / 2)
    ];
    expect(t.edges.root.children.map((c) => c.label)).toEqual([
      "edge:bottom",
      `edgeSun:bottom:${middle}`,
    ]);
    const sun = t.edges.root.children[1];
    expect(sun?.position).toMatchObject(t.cellCenter(middle as number));
    // Clic en el sol dibujado: «bottom».
    t.click(t.cellCenter(middle as number));
    expect(t.clicks().map(([n, e]) => [n, e.dir])).toEqual([
      ["edgeClick", "bottom"],
    ]);
  });

  it("hover raises the strip alpha; hidden in a fight, cleared on set([])", () => {
    const t = setup();
    t.input.pointerMove(t.at(t.cellCenter(376)));
    const alpha = () =>
      Object.fromEntries(t.edges.drawn().map((d) => [d.dir, d.alpha]));
    expect(alpha()).toEqual({
      top: EDGE_ALPHA,
      right: EDGE_HOVER_ALPHA,
      bottom: EDGE_ALPHA,
      left: EDGE_ALPHA,
    });
    t.input.pointerMove(
      t.at({
        x: ((t.map.width - 1) * 53) / 2,
        y: ((t.map.height - 1) * 27) / 2,
      }),
    );
    expect(alpha().right).toBe(EDGE_ALPHA);
    t.edges.setVisible(false);
    expect(t.edges.hit(4, 100)).toBeNull();
    expect(t.edges.drawn()).toEqual([]);
    t.edges.setVisible(true);
    t.edges.set([]);
    expect(t.edges.root.children).toHaveLength(0);
    expect(t.edges.hit(4, 100)).toBeNull();
  });
});

describe("archimonster marker (sprint 29, T8)", () => {
  it("sits over the head, follows the actor and goes away", () => {
    const t = setup();
    const overlay = t.renderer.layers().overlay;
    const heads = new Map<number, { x: number; y: number }>([
      [-1, { x: 100, y: 50 }],
    ]);
    const markers = new ArchimonsterMarkers(
      overlay,
      { headOf: (id) => heads.get(id) ?? null },
      null,
    );
    expect(overlay.children[1]).toBe(markers.root);
    markers.set([
      { actorId: -1, kind: "archimonster" },
      { actorId: -2, kind: "archimonster" },
    ]);
    // Sin textura todavía: no se ve.
    expect(markers.drawn().map((m) => m.visible)).toEqual([false, false]);
    const tex = Texture.WHITE;
    markers.setTexture(tex);
    expect(markers.drawn()).toEqual([
      { actorId: -2, kind: "archimonster", x: null, y: null, visible: false },
      {
        actorId: -1,
        kind: "archimonster",
        x: 100,
        y: 50 - MARKER_GAP,
        visible: true,
      },
    ]);
    const sprite = markers.root.children.find(
      (c) => c.label === "archimonster:-1",
    );
    expect(sprite?.height).toBeCloseTo(MARKER_HEIGHT);
    // El actor camina: el logo lo sigue en el fotograma siguiente.
    heads.set(-1, { x: 130, y: 65 });
    markers.tick();
    expect(markers.drawn()[1]).toMatchObject({ x: 130, y: 65 - MARKER_GAP });
    // En pelea, oculto.
    markers.setHidden(true);
    expect(markers.drawn().every((m) => !m.visible)).toBe(true);
    markers.setHidden(false);
    // `markers` ya no lo incluye.
    markers.set([{ actorId: -2, kind: "archimonster" }]);
    expect(markers.drawn().map((m) => m.actorId)).toEqual([-2]);
    markers.set([]);
    expect(markers.root.children).toHaveLength(0);
    markers.destroy();
  });
});

describe("CellPins (sprint 47, H19 y H25)", () => {
  it("draws swords and ground items on their cells and hides in fight", () => {
    const map = loadWorldMap(7411);
    const renderer = new MapRenderer(map, fakeTiles(), {
      animate: false,
      showGrid: false,
      warn: () => {},
    });
    const pins = new CellPins(renderer.layers().overlay, map);
    pins.set([
      { kind: "swords", cell: 300, fightId: 3, side: 0, clip: 0 },
      { kind: "item", cell: 120, templateId: 1234, park: false },
    ]);
    const data = map.cells[300];
    const p = cellToScreen(300, map.width, data?.groundLevel ?? 7);
    expect(pins.drawn()).toEqual([
      {
        kind: "swords",
        cell: 300,
        x: p.x,
        y: p.y + (data === undefined ? 0 : spriteYOffset(data)),
      },
      expect.objectContaining({ kind: "item", cell: 120 }),
    ]);
    pins.setHidden(true);
    expect(pins.root.visible).toBe(false);
    pins.set([]);
    expect(pins.drawn()).toEqual([]);
  });
});

describe("CellPins icons (sprint 53, H25)", () => {
  it("repaints the ground items when the icon atlas arrives", () => {
    const map = loadWorldMap(7411);
    const renderer = new MapRenderer(map, fakeTiles(), {
      animate: false,
      showGrid: false,
      warn: () => {},
    });
    const asked: number[] = [];
    let listener: (() => void) | undefined;
    // El atlas del tipo se pide con la primera `url` (devuelve `null`) y avisa al llegar.
    const pins = new CellPins(
      renderer.layers().overlay,
      map,
      (templateId) => {
        asked.push(templateId);
        return null;
      },
      undefined,
      (cb) => {
        listener = cb;
        return () => {
          listener = undefined;
        };
      },
    );
    pins.set([{ kind: "item", cell: 120, templateId: 1234, park: false }]);
    expect(asked).toEqual([1234]);
    listener?.();
    expect(asked).toEqual([1234, 1234]);
    expect(pins.drawn()).toHaveLength(1);
    pins.destroy();
    expect(listener).toBeUndefined();
  });
});

describe("fight sword clips (sprint 50, T5)", () => {
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="37.1" height="57.4" viewBox="0 0 37.1 57.4"><g transform="translate(18.5 45.5)"><use xlink:href="#x-a" width="37.1" height="18.9" transform="translate(-18.5 -7)"/><use xlink:href="#x-b"/></g><defs><use xlink:href="#x-c" id="x-a"/><use xlink:href="#x-d" id="x-b"/><g id="x-c" fill-rule="evenodd"><path d="M0 0"/></g><g id="x-d"><path fill="#c46000" d="M1 1"/></g></defs></svg>';

  it("fills the ring (first use of the root) and reads the origin", () => {
    const out = tintFightClip(svg, 0x12ab0f);
    expect(out).not.toBeNull();
    expect(out?.svg).toContain(
      '<g id="x-c" fill="#12ab0f" fill-rule="evenodd">',
    );
    expect(out?.svg).toContain('<g id="x-d"><path fill="#c46000"');
    expect(out).toMatchObject({
      originX: 18.5,
      originY: 45.5,
      width: 37.1,
      height: 57.4,
    });
  });

  it("ring colour is (cos(id) + 1) * 8388607 truncated like Color.setRGB", () => {
    expect(fightRingColor(0)).toBe(16777214);
    expect(fightRingColor(3)).toBe(Math.trunc((Math.cos(3) + 1) * 8388607));
    expect(fightRingColor(Math.PI)).toBe(0);
  });
});
