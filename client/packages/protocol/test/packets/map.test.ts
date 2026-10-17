import { describe, expect, it } from "vitest";

import { DEFAULT_PARSE_CONTEXT } from "../../src/context";
import { parseServer, type ServerPacket } from "../../src/registry";

const parse = (line: string): ServerPacket =>
  parseServer(line, DEFAULT_PARSE_CONTEXT);

const MAP_DATA = "HhaaeaaaaaaaaaaaaaaaaaaaaQ";

describe("map packets", () => {
  it("parses GDM short", () => {
    expect(parse("GDM|10298|0802221745|3a045c")).toEqual({
      kind: "map.data",
      mapId: 10298,
      date: "0802221745",
      key: "3a045c",
    });
  });

  it("parses GDM short with an empty key (unencrypted map)", () => {
    expect(parse("GDM|21000|2609062100|")).toEqual({
      kind: "map.data",
      mapId: 21000,
      date: "2609062100",
      key: "",
    });
  });

  it("parses GDM full", () => {
    expect(
      parse(`GDM|10298|0802221745||15|17|0|1|2|1|3|${MAP_DATA}|1`),
    ).toEqual({
      kind: "map.dataFull",
      mapId: 10298,
      date: "0802221745",
      width: 15,
      height: 17,
      backgroundId: 0,
      musicId: 1,
      ambianceId: 2,
      outdoor: true,
      capabilities: 3,
      mapData: MAP_DATA,
    });
    expect(
      parse(`GDM|1|0802221745||15|17|0|1|2|0|0|${MAP_DATA}|1`),
    ).toMatchObject({ outdoor: false });
  });

  it("GDM with 7 fields is malformed", () => {
    expect(parse("GDM|10298|0802221745||15|17|0").kind).toBe("malformed");
    expect(parse("GDM|1|2").kind).toBe("malformed");
  });

  it("parses GDK", () => {
    expect(parse("GDK")).toEqual({ kind: "map.loaded" });
  });

  it("parses fC", () => {
    expect(parse("fC0")).toEqual({ kind: "map.fightCount", count: 0 });
    expect(parse("fC12")).toMatchObject({ count: 12 });
    expect(parse("fC").kind).toBe("malformed");
  });
  // SocketManager.java:338-349: ejemplo del sprint 11 (mapa 10000, 15x17; los primeros 6 campos
  // de celda son los reales del mapa descifrado, el resto se acorta).
  it("parses GDM full for map 10000", () => {
    const data = "HhfDeaaaaaHhfDeaaaaaHhfDeaaaaa";
    expect(
      parse(`GDM|10000|0706131721||15|17|341|128|0|1|1|${data}|1`),
    ).toEqual({
      kind: "map.dataFull",
      mapId: 10000,
      date: "0706131721",
      width: 15,
      height: 17,
      backgroundId: 341,
      musicId: 128,
      ambianceId: 0,
      outdoor: true,
      capabilities: 1,
      mapData: data,
    });
  });

  it("GDM full keeps a still encrypted mapData untouched", () => {
    const hex = "7d046f10265f2a0b";
    expect(parse(`GDM|7787|0706131721||8|12|0|0|0|0|0|${hex}|1`)).toMatchObject(
      {
        kind: "map.dataFull",
        mapData: hex,
      },
    );
  });
});

describe("GDF packets", () => {
  it("parses GDF with interactive flag", () => {
    expect(parse("GDF|170;1;1|230;1;1")).toEqual({
      kind: "map.objectFrames",
      entries: [
        { cell: 170, frame: 1, interactive: true },
        { cell: 230, frame: 1, interactive: true },
      ],
    });
    expect(parse("GDF|5;2;0")).toEqual({
      kind: "map.objectFrames",
      entries: [{ cell: 5, frame: 2, interactive: false }],
    });
  });

  it("parses GDF doors without flag", () => {
    const doors = parse("GDF|294;2|309;2");
    expect(doors).toEqual({
      kind: "map.objectFrames",
      entries: [
        { cell: 294, frame: 2 },
        { cell: 309, frame: 2 },
      ],
    });
    // Sin tercer campo la clave no existe (exactOptionalPropertyTypes).
    if (doors.kind !== "map.objectFrames") throw new Error("kind");
    expect(Object.keys(doors.entries[0] ?? {})).toEqual(["cell", "frame"]);
    expect(parse("GDF|294;4;0|336;4;0")).toEqual({
      kind: "map.objectFrames",
      entries: [
        { cell: 294, frame: 4, interactive: false },
        { cell: 336, frame: 4, interactive: false },
      ],
    });
  });

  it("parses GDF without entries and with trailing separator", () => {
    expect(parse("GDF")).toEqual({ kind: "map.objectFrames", entries: [] });
    expect(parse("GDF|")).toEqual({ kind: "map.objectFrames", entries: [] });
    expect(parse("GDF|294;1;0|336;1;0|")).toEqual({
      kind: "map.objectFrames",
      entries: [
        { cell: 294, frame: 1, interactive: false },
        { cell: 336, frame: 1, interactive: false },
      ],
    });
    expect(parse("GDF|1;1||2;1")).toMatchObject({
      entries: [{ cell: 1 }, { cell: 2 }],
    });
  });

  it("GDF malformed entries", () => {
    for (const line of [
      "GDF|abc;1",
      "GDF|-1;1",
      "GDF|1.5;1",
      "GDF|5;0",
      "GDF|5;-2",
      "GDF|5;x",
      "GDF|5",
      "GDF|5;",
      "GDF|;1",
      "GDF|1;1|7",
      "GDFx",
    ]) {
      expect(parse(line).kind, line).toBe("malformed");
    }
  });
});

describe("restrictions packet", () => {
  it("parses AR6bk as 8192", () => {
    expect(parse("AR6bk")).toEqual({
      kind: "account.restrictions",
      value: 8192,
    });
  });

  it("parses AR3K as 128", () => {
    expect(parse("AR3K")).toEqual({ kind: "account.restrictions", value: 128 });
  });

  it("parses AR6bK (setGfxId) as 8192 too", () => {
    expect(parse("AR6bK")).toEqual({
      kind: "account.restrictions",
      value: 8192,
    });
  });

  it("AR with no value or garbage is malformed", () => {
    expect(parse("AR").kind).toBe("malformed");
    expect(parse("AR6b!").kind).toBe("malformed");
    expect(parse("AR 6bk").kind).toBe("malformed");
  });
});
