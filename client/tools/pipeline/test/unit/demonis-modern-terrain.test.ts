import { deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";

import {
  isBigTexture,
  mapResources,
  modernTileEntry,
  selectMaps,
} from "../../src/shapes/demonis-modern-terrain";
import type { ModernRasterMeta } from "../../src/shapes/demonis-modern-terrain-worker";
import {
  buildDmp,
  DMP_INDEX_FORMAT,
  dmpIndexEntry,
  openDmp,
  readDmpEntry,
} from "../../src/shapes/dmp";
import { readModernLoaderBlocks } from "../../src/shapes/modern-loader";

// ---- Ensamblador AVM1 mínimo para los bloques sintéticos ----

type PushVal = string | number | boolean;

/** Un `Push` por valor, como los escribe el compilador del loader. */
function push(...vals: PushVal[]): Buffer {
  return Buffer.concat(vals.map((v) => pushOne(v)));
}

function pushOne(...vals: PushVal[]): Buffer {
  const parts: Buffer[] = [];
  for (const v of vals) {
    if (typeof v === "string") {
      parts.push(Buffer.from([0]), Buffer.from(`${v}\0`, "utf8"));
    } else if (typeof v === "boolean") {
      parts.push(Buffer.from([5, v ? 1 : 0]));
    } else {
      const b = Buffer.alloc(5);
      b[0] = 7;
      b.writeInt32LE(v, 1);
      parts.push(b);
    }
  }
  const body = Buffer.concat(parts);
  const head = Buffer.alloc(3);
  head[0] = 0x96;
  head.writeUInt16LE(body.length, 1);
  return Buffer.concat([head, body]);
}

const op = (code: number): Buffer => Buffer.from([code]);
const GET_VARIABLE = op(0x1c);
const GET_MEMBER = op(0x4e);
const SET_MEMBER = op(0x4f);
const INIT_ARRAY = op(0x42);
const INIT_OBJECT = op(0x43);
const DEFINE_LOCAL = op(0x3c);
const POP = op(0x17);
const IF = Buffer.from([0x9d, 2, 0, 0, 0]);

/** Array AVM1: los elementos se apilan al revés (el primero que sale es el 0). */
function array(items: Buffer[]): Buffer {
  return Buffer.concat([
    ...[...items].reverse(),
    push(items.length),
    INIT_ARRAY,
  ]);
}

const ints = (xs: number[]): Buffer[] => xs.map((x) => push(x));

function mapGraphics(cells: [number, number][]): Buffer {
  return array(cells.map(([g, o]) => array([push(g), push(o)])));
}

function terrainBlock(
  maps: { id: string; graphics: [number, number][]; suns: number[] }[],
  floor: { id: string; cell: number; floor: number },
): Uint8Array {
  const parts: Buffer[] = [
    push("_global"),
    GET_VARIABLE,
    push("DemonisModernTerrain", "root", "clips/gfx/modern-native/", "maps", 0),
    INIT_OBJECT,
    push(2),
    INIT_OBJECT,
    SET_MEMBER,
  ];
  for (const m of maps) {
    parts.push(
      push("_global"),
      GET_VARIABLE,
      push("DemonisModernTerrain"),
      GET_MEMBER,
      push("maps"),
      GET_MEMBER,
      push(m.id, "floors", 0),
      INIT_OBJECT,
      push("graphics"),
      mapGraphics(m.graphics),
      push("suns"),
      array(ints(m.suns)),
      push(3),
      INIT_OBJECT,
      SET_MEMBER,
    );
  }
  parts.push(
    push("_global"),
    GET_VARIABLE,
    push("DemonisModernTerrain"),
    GET_MEMBER,
    push("maps"),
    GET_MEMBER,
    push(floor.id),
    GET_MEMBER,
    push("floors"),
    GET_MEMBER,
    push(floor.cell, floor.floor),
    SET_MEMBER,
    push(true),
    IF,
    Buffer.from([0]),
  );
  return Buffer.concat(parts);
}

function recetteBlock(id: string, suns: number[]): Uint8Array {
  return Buffer.concat([
    push("DemonisFrigostRecette131026"),
    POP,
    IF,
    push("patch", 0),
    INIT_OBJECT,
    DEFINE_LOCAL,
    push("patch"),
    GET_VARIABLE,
    push("suns", 0),
    INIT_OBJECT,
    SET_MEMBER,
    push("patch"),
    GET_VARIABLE,
    push("suns"),
    GET_MEMBER,
    push(id),
    array(ints(suns)),
    SET_MEMBER,
    Buffer.from([0]),
  ]);
}

const cells = (fill: (i: number) => [number, number]): [number, number][] =>
  Array.from({ length: 595 }, (_, i) => fill(i));

describe("demonis-modern-terrain: banco .dmp (sprint 29, T13)", () => {
  const files = [
    {
      name: "foreground.swf",
      data: Buffer.from("FWS-foreground"),
      compress: true,
    },
    { name: "g/1.swf", data: Buffer.from("FWS-ground-1") },
    { name: "o/1000.swf", data: Buffer.alloc(4096, 7), compress: true },
  ];
  const bank = buildDmp(20605, files, (b) => deflateRawSync(b));

  it("reads entries, inflating the compressed ones", () => {
    const opened = openDmp(bank, 20605, dmpIndexEntry(bank, 3));
    expect([...opened.entries.keys()]).toEqual([
      "foreground.swf",
      "g/1.swf",
      "o/1000.swf",
    ]);
    expect(opened.entries.get("g/1.swf")?.compressed).toBe(false);
    expect(opened.entries.get("o/1000.swf")?.compressed).toBe(true);
    expect(readDmpEntry(opened, "foreground.swf")?.toString()).toBe(
      "FWS-foreground",
    );
    expect(readDmpEntry(opened, "o/1000.swf")).toEqual(Buffer.alloc(4096, 7));
    expect(readDmpEntry(opened, "o/9.swf")).toBeNull();
    expect(DMP_INDEX_FORMAT).toBe("demonis-modern-resource-banks-1");
  });

  it("rejects a bank that does not match INDEX.json, the magic or the map", () => {
    expect(() =>
      openDmp(bank, 20605, { ...dmpIndexEntry(bank, 3), bytes: 1 }),
    ).toThrow(/INDEX\.json/);
    expect(() => openDmp(bank, 20605, dmpIndexEntry(bank, 2))).toThrow(
      /esquema/,
    );
    expect(() => openDmp(bank, 20620)).toThrow(/esquema/);
    const bad = Buffer.from(bank);
    bad.write("XXXX", 0, "ascii");
    expect(() => openDmp(bad, 20605)).toThrow(/DMR1/);
  });

  it("rejects names outside the store's whitelist and corrupt data", () => {
    const evil = buildDmp(
      1,
      [{ name: "../x.swf", data: Buffer.from("a") }],
      (b) => deflateRawSync(b),
    );
    expect(() => openDmp(evil, 1)).toThrow(/rechazada/);
    const corrupt = Buffer.from(bank);
    // último byte de los datos (dentro de o/1000.swf, comprimido)
    corrupt[corrupt.length - 1] = (corrupt[corrupt.length - 1] ?? 0) ^ 0xff;
    const opened = openDmp(corrupt, 20605);
    expect(() => readDmpEntry(opened, "o/1000.swf")).toThrow();
  });
});

describe("demonis-modern-terrain: catálogo del loader (sprint 29, T13)", () => {
  const g7 = cells((i) =>
    i === 0 ? [1, 1000] : i === 33 ? [0, 1001] : [0, 0],
  );
  const g9 = cells((i) => [i < 3 ? i + 1 : 0, 0]);
  const blocks = [
    terrainBlock(
      [
        { id: "7", graphics: g7, suns: [7, 142, 289] },
        { id: "9", graphics: g9, suns: [4] },
      ],
      { id: "9", cell: 12, floor: 330 },
    ),
    recetteBlock("7", [7, 289]),
  ];

  it("evaluates graphics, floors and suns, with DemonisFrigostRecette winning", () => {
    const cat = readModernLoaderBlocks(blocks);
    expect(cat.root).toBe("clips/gfx/modern-native/");
    expect([...cat.maps.keys()]).toEqual([7, 9]);
    const m7 = cat.maps.get(7);
    expect(m7?.graphics[0]).toEqual([1, 1000]);
    expect(m7?.graphics[33]).toEqual([0, 1001]);
    expect(m7?.graphics).toHaveLength(595);
    expect(m7?.suns).toEqual([7, 289]);
    expect(cat.maps.get(9)?.suns).toEqual([4]);
    expect(cat.maps.get(9)?.floors).toEqual({ "12": 330 });
    expect(cat.recetteSuns).toBe(1);
    expect(cat.contextSuns).toBe(0);
  });

  it("lists the files a map uses, once and in order", () => {
    const m7 = readModernLoaderBlocks(blocks).maps.get(7);
    expect(m7 && mapResources(m7)).toEqual({
      ground: [1],
      object: [1000, 1001],
    });
  });

  it("fails without the DemonisModernTerrain block", () => {
    expect(() => readModernLoaderBlocks([recetteBlock("7", [1])])).toThrow(
      /modern-native/,
    );
  });
});

describe("demonis-modern-terrain: selección y entradas (sprint 29, T13)", () => {
  const ids = [32011, 20605, 20620, 31400];

  it("selects by id list, by glob and by limit", () => {
    expect(selectMaps(ids, {})).toEqual([20605, 20620, 31400, 32011]);
    expect(selectMaps(ids, { only: "20620, 20605" })).toEqual([20605, 20620]);
    expect(selectMaps(ids, { only: "206*" })).toEqual([20605, 20620]);
    expect(selectMaps(ids, { limit: 1 })).toEqual([20605]);
  });

  it("builds a static tiles.json entry with the box and origin of the texture", () => {
    const meta: ModernRasterMeta = {
      sha256: "a".repeat(64),
      file: "aa/a.png",
      w: 232,
      h: 120,
      canvasW: 116,
      canvasH: 60,
      ox: 57.95,
      oy: -11.8,
      trimX: 0,
      trimY: 0,
      empty: false,
    };
    expect(modernTileEntry("g", 102, meta)).toEqual({
      kind: "static",
      origin: [57.95, -11.8],
      sizePx: [116, 60],
      tex: ["g102_f1"],
    });
  });
});

describe("demonis-modern-terrain: texturas grandes (sprint 29, T13)", () => {
  it("only textures wider or taller than 4094 px at scale 2 go to the scale-1 pages", () => {
    const meta = (w: number, h: number): ModernRasterMeta => ({
      sha256: "b".repeat(64),
      file: "bb/b.png",
      w,
      h,
      canvasW: w / 2,
      canvasH: h / 2,
      ox: 0,
      oy: 0,
      trimX: 0,
      trimY: 0,
      empty: false,
    });
    expect(isBigTexture(meta(2823, 1717))).toBe(false);
    expect(isBigTexture(meta(4094, 100))).toBe(false);
    expect(isBigTexture(meta(4772, 1904))).toBe(true);
  });
});
