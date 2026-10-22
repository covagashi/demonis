/**
 * Memoria de vídeo (revisión final del sprint 12, pregunta 23): cada escena retiene sus páginas
 * en la biblioteca a nombre propio y suelta las de la anterior cuando ya retiene las suyas.
 */
import { describe, expect, it } from "vitest";

import { createWorldView } from "../src/WorldView";
import { fakeTiles, loadWorldMap } from "./fixtures";

describe("WorldView y la memoria de la biblioteca", () => {
  it("WorldView retains the pages of its scene and releases the previous one after", async () => {
    const tiles = fakeTiles();
    const view = createWorldView({
      animate: false,
      showGrid: false,
      assets: tiles,
    });
    view.showSession({
      sessionId: "a",
      map: loadWorldMap(10000),
      actors: new Map(),
      fight: null,
    });
    await view.sceneReady();
    const first = tiles.ownerLog.map((e) => e.owner);
    expect(first).toHaveLength(3); // suelos, objetos y fondo
    const ownerA = first[0];
    expect(ownerA).toBeDefined();
    expect(first.every((o) => o === ownerA)).toBe(true);
    expect(tiles.ownerLog.some((e) => e.op === "release")).toBe(false);

    // Cambio de héroe a otro mapa: la nueva escena retiene antes de soltar la anterior.
    view.showSession({
      sessionId: "b",
      map: loadWorldMap(6),
      actors: new Map(),
      fight: null,
    });
    await view.sceneReady();
    const second = tiles.ownerLog.slice(3);
    expect(second.map((e) => e.op)).toEqual([
      "load",
      "load",
      "load",
      "release",
    ]);
    const ownerB = second[0]?.owner;
    expect(ownerB).not.toBe(ownerA);
    expect(second[3]?.owner).toBe(ownerA);

    // Dos peticiones seguidas: la descartada también se suelta; la viva no.
    view.showSession({
      sessionId: "c",
      map: loadWorldMap(4),
      actors: new Map(),
      fight: null,
    });
    view.showSession({
      sessionId: "d",
      map: loadWorldMap(7411),
      actors: new Map(),
      fight: null,
    });
    await view.sceneReady();
    const released = tiles.ownerLog
      .filter((e) => e.op === "release")
      .map((e) => e.owner);
    const loads = tiles.ownerLog.filter((e) => e.op === "load");
    const ownerC = loads[6]?.owner;
    const ownerD = loads[9]?.owner;
    expect(released).toContain(ownerB);
    expect(released).toContain(ownerC);
    expect(released).not.toContain(ownerD);

    // Sin mapa (GDM corto) se sigue reteniendo lo anterior: volver al mismo mapa no recarga nada.
    const before = tiles.ownerLog.length;
    view.showSession({
      sessionId: "d",
      map: null,
      actors: new Map(),
      fight: null,
    });
    await view.sceneReady();
    expect(tiles.ownerLog.length).toBe(before);
    view.showSession({
      sessionId: "f",
      map: loadWorldMap(8954),
      actors: new Map(),
      fight: null,
    });
    await view.sceneReady();
    const ownerF = tiles.ownerLog.at(-2)?.owner;
    expect(tiles.ownerLog.at(-1)).toEqual({ op: "release", owner: ownerD });
    // Al destruir no queda nada retenido.
    view.destroy();
    expect(tiles.ownerLog.at(-1)).toEqual({ op: "release", owner: ownerF });
  });
});
