import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";

import { beforeAll, describe, expect, it } from "vitest";

import type { PipelinePaths } from "../../src/config";
import { type MapsStageResult, stageDataMaps } from "../../src/data/maps";
import type { MapRecord } from "../../src/data/maps-worker";
import { JOBS, readJson, requireRc, runPython, tmpPaths } from "./helpers";

let paths: PipelinePaths;
let result: MapsStageResult;

const mapFile = (stem: string) => path.join(paths.out, "maps", `${stem}.json`);

beforeAll(async () => {
  requireRc();
  paths = tmpPaths("maps");
  result = await stageDataMaps(paths, { jobs: JOBS });
}, 600000);

describe("data-maps", () => {
  it("maps: 16955 files converted with 0 errors", () => {
    expect(result.errors).toEqual([]);
    expect(result.files).toBe(16955);
    const outs = fs
      .readdirSync(path.join(paths.out, "maps"))
      .filter((f) => f !== "index.json");
    expect(outs.length).toBe(16955);
    // un único aviso conocido: el mapa 7787 trae 3600 caracteres para 8x12
    expect(result.warnings.length).toBe(1);
    expect(result.warnings[0]).toContain("7787_0706131721X.swf");
  });

  it("maps: keyed and encrypted counts match research", () => {
    expect(result.keyed).toBe(13908);
    expect(result.unkeyed).toBe(3047);
    expect(result.encrypted).toBe(10213);
    expect(result.clearKeyed).toBe(3695);
    expect(result.clearUnkeyed).toBe(3047);
    // y lo mismo contando los JSON, no solo el resumen de la etapa
    let keyed = 0;
    let encrypted = 0;
    for (const f of fs.readdirSync(path.join(paths.out, "maps"))) {
      if (f === "index.json") continue;
      const r = readJson<MapRecord>(path.join(paths.out, "maps", f));
      if (r.keyed) keyed++;
      if (r.encrypted) encrypted++;
    }
    expect([keyed, encrypted]).toEqual([13908, 10213]);
  });

  it("maps: 10000_0706131721 fields", () => {
    const r = readJson<MapRecord>(mapFile("10000_0706131721X"));
    expect(r).toEqual({
      id: 10000,
      date: "0706131721",
      keyed: true,
      encrypted: true,
      width: 15,
      height: 17,
      backgroundNum: 341,
      ambianceId: 0,
      musicId: 128,
      outdoor: true,
      capabilities: 98,
      canAggro: true,
      canUseObject: true,
      canUseInventory: true,
      canChangeCharac: true,
      mapData: r.mapData,
    });
    expect(r.mapData.length).toBe(9580 * 1);
    expect(r.mapData.startsWith("771f2665")).toBe(true);
  });

  it("maps: index lists 1543 ids with several dates", () => {
    const index = readJson<Record<string, string[]>>(
      path.join(paths.out, "maps", "index.json"),
    );
    expect(Object.keys(index).length).toBe(12580);
    expect(Object.values(index).filter((d) => d.length > 1).length).toBe(1543);
    expect(index["10000"]).toEqual(["0706131721"]);
    // fechas ordenadas y sin repetir; una fecha de texto se conserva tal cual
    for (const d of Object.values(index)) {
      expect(d).toEqual([...new Set(d)].sort());
    }
    expect(index["14000"]).toContain("Serre du Royalmouth - Salle finale");
    // la copia sin fecha `14000.swf` de la 1.14.8 no cuenta como otra fecha
    expect(index["14000"]).toEqual([
      "2112221623",
      "221026f1140",
      "Serre du Royalmouth - Salle finale",
    ]);
  });

  it("maps: absent can* flags are null", () => {
    let nulls = 0;
    for (const f of fs.readdirSync(path.join(paths.out, "maps"))) {
      if (f === "index.json") continue;
      const r = readJson<MapRecord>(path.join(paths.out, "maps", f));
      if (r.canAggro === null || r.canChangeCharac === null) nulls++;
      for (const v of [
        r.canAggro,
        r.canUseObject,
        r.canUseInventory,
        r.canChangeCharac,
      ]) {
        expect(v === null || typeof v === "boolean").toBe(true);
      }
    }
    // Demonis 1.14.8 (11-nov-2026): 4419 mapas sin canAggro o canChangeCharac
    expect(nulls).toBe(4419);
  });

  it("maps json equals python reference on a fixed sample of 200", () => {
    const mapsDir = path.join(paths.rc, "data", "maps");
    const sample = fs
      .readdirSync(mapsDir)
      .filter((f) => f.endsWith(".swf"))
      .sort()
      .slice(0, 200);
    expect(sample.length).toBe(200);
    const ref = path.join(
      fs.mkdtempSync(path.join(os.tmpdir(), "dc-pymaps-")),
      "maps.json",
    );
    runPython("mapdump.py", [mapsDir, ref, "200"]);
    const py = readJson<Record<string, Record<string, unknown>>>(ref);
    expect(Object.keys(py).sort()).toEqual(sample);
    const cantOpt = [
      "canAggro",
      "canUseObject",
      "canUseInventory",
      "canChangeCharac",
    ];
    const different: string[] = [];
    for (const name of sample) {
      const g = py[name] as Record<string, unknown>;
      const stem = name.slice(0, -".swf".length);
      const m = /^(\d+)_(.*?)(X?)$/.exec(stem);
      // la fecha es opaca: la X final es la del nombre
      const date = m?.[2] ?? "";
      const keyed = m?.[3] === "X";
      const w = g.width as number;
      const h = g.height as number;
      const mapData = g.mapData as string;
      const cells = w * h + (w - 1) * (h - 1);
      const expected: Record<string, unknown> = {
        id: g.id,
        date,
        keyed,
        encrypted:
          /^[0-9a-fA-F]*$/.test(mapData) && mapData.length === 20 * cells,
        width: w,
        height: h,
        backgroundNum: g.backgroundNum,
        ambianceId: g.ambianceId,
        musicId: g.musicId,
        outdoor: g.bOutdoor,
        capabilities: g.capabilities,
        mapData,
      };
      // la 1.14.8 escribe 0 y 1 en unos 3.800 mapas; el pipeline los pasa a booleano
      for (const k of cantOpt) {
        const v = g[k];
        expected[k] = !(k in g) ? null : v === 0 || v === 1 ? v === 1 : v;
      }
      const ts = readJson<unknown>(mapFile(stem));
      if (!isDeepStrictEqual(ts, expected)) different.push(name);
    }
    expect(different).toEqual([]);
  });
});
