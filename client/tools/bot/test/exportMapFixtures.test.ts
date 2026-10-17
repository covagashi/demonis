import { describe, expect, it } from "vitest";

import {
  buildDockerArgs,
  parseArgs,
  parseBatchRow,
  parseSqlTuple,
  rowFromSqlTuple,
  toFixture,
} from "../scripts/export-map-fixtures";

describe("export-map-fixtures", () => {
  it("export-map-fixtures: builds the docker exec args without running them", () => {
    const args = buildDockerArgs(10000);
    expect(args.slice(0, 4)).toEqual(["exec", "demonis-mariadb", "sh", "-c"]);
    expect(args[4]).toBe(
      "mariadb -uroot -p\"$MARIADB_ROOT_PASSWORD\" demonis_game -N -B -e 'select id,date,width,heigth,`key`,mapData,places from maps where id=10000'",
    );
  });

  it("export-map-fixtures: parses a mariadb -N -B row", () => {
    const row = parseBatchRow(
      "10000\t0706131721\t15\t17\t554D\tab12\teJ\\tzzaaaaaaaaaa|bb\n",
    );
    expect(row).toEqual({
      id: 10000,
      date: "0706131721",
      width: 15,
      height: 17,
      keyHex: "554D",
      mapDataHex: "ab12",
      places: "eJ\tzzaaaaaaaaaa|bb",
    });
    expect(() => parseBatchRow("1\t2\t3")).toThrow("7 columnas");
  });

  it("export-map-fixtures: parses an INSERT tuple of the dump", () => {
    const line =
      "(4,'0706131721',15,17,'eOe2e3|ezeN','4578','7d04','mons',0,'0,0,0',3,3,-1,6,'0;0;0',0,0,0,0,0,5),";
    expect(parseSqlTuple(line).slice(0, 7)).toEqual([
      4,
      "0706131721",
      15,
      17,
      "eOe2e3|ezeN",
      "4578",
      "7d04",
    ]);
    expect(rowFromSqlTuple(line)).toEqual({
      id: 4,
      date: "0706131721",
      width: 15,
      height: 17,
      places: "eOe2e3|ezeN",
      keyHex: "4578",
      mapDataHex: "7d04",
    });
    // Escapes de mysqldump: \' y ''.
    expect(
      parseSqlTuple("(1,'a\\'b',2,3,'c''d','k','m',0)").slice(0, 5),
    ).toEqual([1, "a'b", 2, 3, "c'd"]);
  });

  it("export-map-fixtures: toFixture adds the sha1 of the decrypted data", () => {
    // Sin clave el dato ya está en claro: sha1("HhfDeaaaaa").
    const fx = toFixture({
      id: 1,
      date: "d",
      width: 15,
      height: 17,
      keyHex: "",
      mapDataHex: "HhfDeaaaaa",
      places: "|",
    });
    expect(fx.sha1Plain).toMatch(/^[0-9a-f]{40}$/);
  });

  it("export-map-fixtures: parses its arguments", () => {
    expect(
      parseArgs(["10000", "6", "--dump", "x.sql", "--out", "o"]),
    ).toMatchObject({
      ids: [10000, 6],
      dump: "x.sql",
      out: "o",
    });
    expect(() => parseArgs([])).toThrow("uso:");
    expect(() => parseArgs(["abc"])).toThrow("desconocido");
    expect(parseArgs(["1"]).dump).toBeNull();
  });
});
