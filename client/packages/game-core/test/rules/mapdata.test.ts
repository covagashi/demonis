import { describe, expect, it } from "vitest";

import {
  cellCountFor,
  decodeCell,
  decodeMapData,
  decryptMapData,
  HASH,
  MapDataError,
} from "../../src/rules";
import { cellsOf, loadMapFixture, plainOf, sha1Hex } from "./mapFixtures";

/** sha1 del `mapData` descifrado (sprint 11, «Mapas de prueba»). */
const SHA1: Record<number, string> = {
  10000: "e827b531f95649907811a1cd8fe1b0a4a5171537",
  6: "5feabf5c26dcaba9485130735227b8fcdd70e5a1",
  4: "a49032920847fc3111a3c2e65209b7a11a377eed",
  7411: "c46f14569487ac7d919aa8b159f919b88d4c9f60",
  8954: "82e34fc2cf216524df798e0f28ef87b5f7459236",
};

/** Cifra `plain` como lo haría el servidor (XOR con la clave, en hexadecimal). */
function encrypt(plain: string, key: string, checksum: number): string {
  return [...plain]
    .map((ch, i) =>
      (ch.charCodeAt(0) ^ key.charCodeAt((i + checksum * 2) % key.length))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("");
}

describe("decryptMapData", () => {
  for (const id of [10000, 6, 4, 7411, 8954]) {
    it(`decryptMapData: map ${id} matches sha1`, async () => {
      expect(await sha1Hex(plainOf(id))).toBe(SHA1[id]);
      expect(loadMapFixture(id).sha1Plain).toBe(SHA1[id]);
    });
  }

  it("decryptMapData: map 10000 has 479 cells and starts with HhfDeaaaaa", () => {
    const plain = plainOf(10000);
    expect(plain.length).toBe(4790);
    expect(plain.startsWith("HhfDeaaaaa")).toBe(true);
    expect(decodeMapData(plain)).toHaveLength(479);
  });

  it("decryptMapData: map 1 has no key and 2970 cells (irregular)", () => {
    const fx = loadMapFixture(1);
    expect(fx.keyHex).toBe("");
    expect(decryptMapData(fx.mapDataHex, fx.keyHex)).toBe(fx.mapDataHex);
    expect(cellsOf(1)).toHaveLength(2970);
    expect(cellCountFor(fx.width, fx.height)).toBe(479);
  });

  it("decryptMapData: empty key returns the data untouched", () => {
    expect(decryptMapData("HhfDeaaaaa", "")).toBe("HhfDeaaaaa");
  });

  it("decryptMapData: unescapes %XX as latin1 and leaves + alone", () => {
    // Clave "AB" (hex 4142): checksum = (65 % 16 + 66 % 16) % 16 = (1 + 2) % 16 = 3.
    expect(decryptMapData(encrypt("%41+", "AB", 3), "4142")).toBe("A+");
  });

  it("decryptMapData: a %XX above 0x7F is one latin1 char (not UTF-8)", () => {
    expect(decryptMapData(encrypt("%E9", "AB", 3), "4142")).toBe("é");
  });

  it("decryptMapData: the key is unescaped too", () => {
    // Clave hex 254142 = "%AB" no es un %XX válido: queda tal cual (3 caracteres).
    // Clave hex 25343125 = "%41%" -> "A%"; checksum = (65 % 16 + 37 % 16) % 16 = (1 + 5) = 6.
    expect(decryptMapData(encrypt("Hh", "A%", 6), "25343125")).toBe("Hh");
  });
});

interface CellCase {
  at: string;
  map: number;
  cell: number;
  raw: string;
  expected: Record<string, unknown>;
}

const ZERO_LAYERS = {
  layerGroundRot: 0,
  layerGroundFlip: 0,
  layerObject1Num: 0,
  layerObject1Rot: 0,
  layerObject1Flip: 0,
  layerObject2Flip: 0,
  layerObject2Interactive: 0,
  layerObject2Num: 0,
};

const CASES: CellCase[] = [
  {
    at: "10000:0",
    map: 10000,
    cell: 0,
    raw: "HhfDeaaaaa",
    expected: {
      ...ZERO_LAYERS,
      active: 1,
      lineOfSight: 1,
      groundLevel: 7,
      movement: 0,
      layerGroundNum: 349,
      groundSlope: 1,
    },
  },
  {
    at: "10000:14",
    map: 10000,
    cell: 14,
    raw: "Hhaaeaaaaa",
    expected: {
      active: 1,
      lineOfSight: 1,
      groundLevel: 7,
      movement: 0,
      layerGroundNum: 0,
      serverWalkable: false,
    },
  },
  {
    at: "10000:15",
    map: 10000,
    cell: 15,
    raw: "HhfDeaaa0L",
    expected: { movement: 0, layerGroundNum: 349, layerObject2Num: 3365 },
  },
  {
    at: "10000:300",
    map: 10000,
    cell: 300,
    raw: "Ghaaeaaa0r",
    expected: { lineOfSight: 0, movement: 0, layerObject2Num: 3345 },
  },
  {
    at: "10000:421",
    map: 10000,
    cell: 421,
    raw: "Hhqaeqgaaa",
    expected: { movement: 2, layerObject1Num: 1030, isTrigger: true },
  },
  { at: "4:0", map: 4, cell: 0, raw: "bhaaeaaaaa", expected: { active: 0 } },
  {
    at: "4:407",
    map: 4,
    cell: 407,
    raw: "HiGaOaaaaa",
    expected: { groundLevel: 8, movement: 4, groundSlope: 10 },
  },
  {
    at: "4:421",
    map: 4,
    cell: 421,
    raw: "Hjiaeaaaaa",
    expected: { groundLevel: 9, movement: 1 },
  },
  {
    at: "4:151",
    map: 4,
    cell: 151,
    raw: "Hhiaej2d1M",
    expected: {
      movement: 1,
      layerObject1Num: 630,
      layerObject2Interactive: 1,
      layerObject2Num: 7526,
    },
  },
  {
    at: "4:166",
    map: 4,
    cell: 166,
    raw: "HhHggaaaaa",
    expected: { layerGroundNum: 70, layerGroundFlip: 1 },
  },
  {
    at: "6:19",
    map: 6,
    cell: 19,
    raw: "HxWfeaaaaa",
    expected: {
      layerGroundRot: 1,
      groundLevel: 7,
      movement: 6,
      layerGroundNum: 5,
    },
  },
  {
    at: "6:182",
    map: 6,
    cell: 182,
    raw: "HhGX0aaaaa",
    expected: { groundSlope: 13, layerGroundNum: 49 },
  },
  {
    at: "7411:297",
    map: 7411,
    cell: 297,
    raw: "HhiaeaahTy",
    expected: {
      movement: 1,
      layerObject2Interactive: 1,
      layerObject2Num: 7000,
      layerObject2Flip: 1,
    },
  },
  {
    at: "8954:468",
    map: 8954,
    cell: 468,
    raw: "GaaaeaaaAV",
    expected: { lineOfSight: 0, groundLevel: 0, layerObject2Num: 1711 },
  },
];

describe("decodeCell", () => {
  for (const c of CASES) {
    it(`decodeCell: ${c.at}`, () => {
      // La celda del mapa descifrado es la `raw` de la tabla y se decodifica a lo esperado.
      const cell = cellsOf(c.map)[c.cell];
      expect(cell?.raw).toBe(c.raw);
      expect(decodeCell(c.raw)).toMatchObject({ raw: c.raw, ...c.expected });
      expect(cell).toMatchObject(c.expected);
    });
  }

  it("decodeCell: derived fields", () => {
    // serverWalkable: movement != 0 y no uno de los dos patrones especiales (CryptManager.java:99-104).
    expect(decodeCell("Hhqaeqgaaa").serverWalkable).toBe(true);
    expect(decodeCell("bhGaeaaaaa").serverWalkable).toBe(false);
    expect(decodeCell("Hhaaeaaaaa").serverWalkable).toBe(false);
    // height = (slope == 1 ? 0 : 0.5) + (level - 7) (GameCase.java:81-89, MapHandler.as:893-899).
    expect(decodeCell("HhfDeaaaaa").height).toBe(0);
    expect(decodeCell("HiGaOaaaaa").height).toBe(1.5);
    expect(decodeCell("GaaaeaaaAV").height).toBe(-7);
    expect(decodeCell("HhfDeaaaaa").isUnwalkableObject).toBe(false);
    expect(decodeCell("HhfDeaaaaa").isTrigger).toBe(false);
  });

  it("decodeCell: object layers 1029, 4088 and 7020", () => {
    // layerObject2Num = ((b0 & 2) << 12) + ((b7 & 1) << 12) + (b8 << 6) + b9
    const withObject2 = (num: number): string => {
      const hi = Math.floor(num / 64);
      const lo = num % 64;
      // b0 = 'H' (33) sin el bit 2; b7 = 'a' (0) con el bit 0 si num >= 4096.
      const b7 = num >= 4096 ? HASH[1] : HASH[0];
      const b8 = HASH[(hi % 64) % 64];
      return `Hhaaeaa${b7}${b8}${HASH[lo]}`;
    };
    expect(decodeCell(withObject2(1029)).isTrigger).toBe(true);
    expect(decodeCell(withObject2(1029)).layerObject2Num).toBe(1029);
    expect(decodeCell(withObject2(4088)).layerObject2Num).toBe(4088);
    expect(decodeCell(withObject2(4088)).isTrigger).toBe(true);
    expect(decodeCell(withObject2(7020)).layerObject2Num).toBe(7020);
    expect(decodeCell(withObject2(7020)).isUnwalkableObject).toBe(true);
    expect(decodeCell(withObject2(7020)).isTrigger).toBe(false);
  });

  it("decodeCell: rejects wrong length or non HASH input", () => {
    expect(() => decodeCell("Hhfd")).toThrow(MapDataError);
    expect(() => decodeCell("Hhfdeaaaa!")).toThrow(MapDataError);
  });
});

describe("decodeMapData", () => {
  it("decodeMapData: map 10000 movement histogram {0:241,2:4,4:234}", () => {
    const cells = cellsOf(10000);
    const hist: Record<number, number> = {};
    for (const c of cells) hist[c.movement] = (hist[c.movement] ?? 0) + 1;
    expect(hist).toEqual({ 0: 241, 2: 4, 4: 234 });
    expect(cells.every((c) => c.active === 1)).toBe(true);
  });

  it("decodeMapData: map 10000 serverWalkable count 238", () => {
    expect(cellsOf(10000).filter((c) => c.serverWalkable)).toHaveLength(238);
  });

  it("decodeMapData: map 4 has 220 inactive cells", () => {
    expect(cellsOf(4).filter((c) => c.active === 0)).toHaveLength(220);
  });

  it("decodeMapData: the five test maps have 479 cells", () => {
    for (const id of [10000, 6, 4, 7411, 8954]) {
      const fx = loadMapFixture(id);
      expect(cellsOf(id)).toHaveLength(cellCountFor(fx.width, fx.height));
    }
  });

  it("decodeMapData: rejects non HASH input", () => {
    expect(() => decodeMapData("Hhfdeaaaa!")).toThrow(MapDataError);
    expect(() => decodeMapData("Hhfdeaaaa+Hhfdeaaaaa")).toThrow(MapDataError);
  });

  it("decodeMapData: rejects a length that is not a multiple of 10", () => {
    expect(() => decodeMapData("HhfDeaaaaaH")).toThrow(MapDataError);
  });

  it("decodeMapData: empty input is an empty map", () => {
    expect(decodeMapData("")).toEqual([]);
  });

  it("cellCountFor: w*h + (w-1)*(h-1)", () => {
    expect(cellCountFor(15, 17)).toBe(479);
    expect(cellCountFor(8, 12)).toBe(173);
    expect(HASH).toHaveLength(64);
  });
});
