import type { PacketOf } from "@dc/protocol";
import { describe, expect, it } from "vitest";

import { buildMapState } from "../../src/map/mapState";
import { cellCountFor } from "../../src/rules";
import { loadMapFixture, plainOf } from "../rules/mapFixtures";

function fullPacket(
  id: number,
  mapData: string,
  over: Partial<PacketOf<"map.dataFull">> = {},
): PacketOf<"map.dataFull"> {
  const fx = loadMapFixture(id);
  return {
    kind: "map.dataFull",
    mapId: id,
    date: fx.date,
    width: fx.width,
    height: fx.height,
    backgroundId: 341,
    musicId: 128,
    ambianceId: 0,
    outdoor: true,
    capabilities: 1,
    mapData,
    ...over,
  };
}

describe("buildMapState", () => {
  it("buildMapState: decodes a decrypted GDM full for map 10000", () => {
    const r = buildMapState(fullPacket(10000, plainOf(10000)));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.grid).toMatchObject({
      width: 15,
      height: 17,
      cellCount: 479,
      irregular: false,
      backgroundId: 341,
      musicId: 128,
      ambianceId: 0,
      outdoor: true,
      capabilities: 1,
    });
    expect(r.grid.cells).toHaveLength(479);
    expect(r.grid.cells[0]?.raw).toBe("HhfDeaaaaa");
  });

  it("buildMapState: falls back to local decrypt", () => {
    // El servidor dejó el dato cifrado (clave inválida en BD): la clave llega en el GDM corto.
    const fx = loadMapFixture(10000);
    const r = buildMapState(fullPacket(10000, fx.mapDataHex), fx.keyHex);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.grid.cells).toHaveLength(479);
    expect(r.grid.cells.map((c) => c.raw).join("")).toBe(plainOf(10000));
  });

  it("buildMapState: still encrypted data without a key is an error", () => {
    const fx = loadMapFixture(10000);
    const r = buildMapState(fullPacket(10000, fx.mapDataHex), "");
    expect(r).toEqual({
      ok: false,
      error: "mapData cifrado y sin clave para descifrarlo",
    });
  });

  it("buildMapState: a wrong key is an error, not garbage cells", () => {
    const fx = loadMapFixture(10000);
    const wrong = loadMapFixture(6).keyHex;
    const r = buildMapState(fullPacket(10000, fx.mapDataHex), wrong);
    expect(r.ok).toBe(false);
  });

  it("buildMapState: data that is neither plain nor decryptable is an error", () => {
    expect(buildMapState(fullPacket(10000, "Hhfdeaaaa!"), "4142").ok).toBe(
      false,
    );
    expect(buildMapState(fullPacket(10000, "HhfDeaaaaaH"), "").ok).toBe(false);
    expect(buildMapState(fullPacket(10000, plainOf(10000)), "zz").ok).toBe(
      true,
    ); // el dato en claro no necesita la clave
  });

  it("buildMapState: rejects invalid dimensions", () => {
    const r = buildMapState(fullPacket(10000, plainOf(10000), { width: 0 }));
    expect(r.ok).toBe(false);
    expect(
      buildMapState(fullPacket(10000, plainOf(10000), { height: -1 })).ok,
    ).toBe(false);
  });

  it("buildMapState: irregular map flag", () => {
    // Mapa 7787: la BD dice 8x12 (173 celdas) pero el mapData trae 180: las 7 últimas son la
    // fila impar que sobra bajo la última fila par. Se conservan todas (el servidor las tiene:
    // CryptManager.java:78-118 crea un GameCase por cada 10 caracteres).
    const r = buildMapState(fullPacket(7787, plainOf(7787)));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(cellCountFor(8, 12)).toBe(173);
    expect(r.grid.cells).toHaveLength(180);
    expect(r.grid.cellCount).toBe(180);
    expect(r.grid.irregular).toBe(true);
    // Los mapas regulares no se marcan.
    for (const id of [10000, 6, 4, 7411, 8954]) {
      const ok = buildMapState(fullPacket(id, plainOf(id)));
      expect(ok.ok && ok.grid.irregular, `mapa ${id}`).toBe(false);
    }
  });

  it("buildMapState: map 1 (no key, 2970 cells) keeps the cells and is irregular", () => {
    const r = buildMapState(fullPacket(1, plainOf(1)));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.grid.cellCount).toBe(2970);
    expect(r.grid.irregular).toBe(true);
  });

  it("buildMapState: map 7787 trailing cells are active and walkable for the server", () => {
    const r = buildMapState(fullPacket(7787, plainOf(7787)));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    for (let id = 173; id < 180; id++) {
      const cell = r.grid.cells[id];
      expect(cell?.active, `celda ${id}`).toBe(1);
      expect(cell?.serverWalkable, `celda ${id}`).toBe(true);
    }
  });
});
