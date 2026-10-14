import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  checksum,
  cryptPassword,
  decryptMapData,
  prepareKey,
} from "../src/probe/gd-probe";

interface MapRow {
  mapId: number;
  date: string;
  width: number;
  heigth: number;
  bgID: number;
  musicID: number;
  ambianceID: number;
  outDoor: number;
  capabilities: number;
  key: string;
  mapData: string;
}

const row = JSON.parse(
  readFileSync(new URL("./data/map-10000.json", import.meta.url), "utf8"),
) as MapRow;

const HASH = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_";

describe("gd-probe", () => {
  it("gd-probe decrypts map 10000 like the research vector", () => {
    const prepared = prepareKey(row.key);
    // Vector VERIFICADO de docs/research/01-protocolo.md 7.2: clave preparada de
    // 137 caracteres, checksum F (desplazamiento c = 30).
    expect(prepared.length).toBe(137);
    expect(checksum(prepared)).toBe("F");
    const data = decryptMapData(row.mapData, row.key);
    const expected =
      (row.width * row.heigth + (row.width - 1) * (row.heigth - 1)) * 10;
    expect(expected).toBe(4790);
    expect(data.length).toBe(expected);
    expect(data.startsWith("HhfDeaaaaa")).toBe(true);
    for (const c of data) {
      expect(HASH.includes(c)).toBe(true);
    }
  });

  it("cryptPassword matches the AS2 vector", () => {
    // Password.java:26-59 / Crypt.as:7-25
    expect(cryptPassword("admin", "abcdefghijklmnopqrstuvwxyzabcdef")).toBe(
      "#1NIOMPWQTRZ",
    );
  });
});
