/**
 * Sprint 30 (T8): ciclo día/noche. La tabla es la del lang `timezones` v1141 (clave `T.tz`), que el
 * Flash pasa a `NightManager.initialize` (`dofus/Kernel.as:508-509`) y recorre en
 * `NightManager.setState` (`dofus/managers/NightManager.as:90-108`). Regla completa en
 * `docs/daynight.md`.
 */

import { describe, expect, it } from "vitest";

import {
  DAYLIGHT_DAY,
  type DaylightTint,
  daylightAt,
  daylightFor,
  daylightMatrix,
  NIGHT_SEQUENCE,
} from "../../src/daylight";

/** `T.tz` copiado tal cual de `assets-out/lang/es/timezones.json` (`timezones_es_1141.swf`). */
const LANG_TZ: ReadonlyArray<readonly [number, number, DaylightTint]> = [
  [0, 3600000, { ba: 100, bb: 0, ga: 100, gb: 0, ra: 100, rb: 0 }],
  [3600000, 5400000, { ba: 98, bb: -12, ga: 99, gb: -28, ra: 98, rb: -4 }],
  [5400000, 7200000, { ba: 99, bb: -18, ga: 100, gb: -44, ra: 99, rb: -16 }],
  [7200000, 9000000, { ba: 100, bb: -24, ga: 100, gb: -61, ra: 100, rb: -28 }],
  [9000000, 10800000, { ba: 100, bb: -14, ga: 85, gb: -35, ra: 85, rb: -33 }],
  [10800000, 18000000, { ba: 100, bb: -5, ga: 70, gb: -10, ra: 70, rb: -38 }],
  [18000000, 19800000, { ba: 96, bb: 6, ga: 76, gb: -8, ra: 76, rb: -32 }],
  [19800000, 21600000, { ba: 91, bb: 16, ga: 81, gb: -7, ra: 81, rb: -25 }],
  [21600000, 23400000, { ba: 87, bb: 27, ga: 87, gb: -5, ra: 87, rb: -19 }],
  [23400000, 25200000, { ba: 94, bb: 14, ga: 94, gb: -2, ra: 94, rb: -9 }],
  [25200000, 86400000, { ba: 100, bb: 0, ga: 100, gb: 0, ra: 100, rb: 0 }],
];

const DAY_MS = 86_400_000;
/** Un `BT` real cualquiera: medianoche (UTC del valor) del día 19 700 desde 1970. */
const MIDNIGHT = 19_700 * DAY_MS;
const NIGHT_03_30 = MIDNIGHT + 3.5 * 3_600_000;
const DEEP_NIGHT: DaylightTint = {
  ra: 70,
  rb: -38,
  ga: 70,
  gb: -10,
  ba: 100,
  bb: -5,
};

describe("daylight", () => {
  it("daylightAt matches NightManager table", () => {
    expect(NIGHT_SEQUENCE).toEqual(LANG_TZ);
    for (const [start, end, tint] of LANG_TZ) {
      // Primer tramo con `ms < fin` (`NightManager.as:96-104`): el inicio entra, el fin no.
      for (const ms of [start, Math.floor((start + end) / 2), end - 1]) {
        expect(daylightAt(MIDNIGHT + ms), `ms ${ms}`).toEqual(tint);
        // Solo cuentan las horas UTC del valor (`CustomDate.as:40-46`): cualquier día da lo mismo.
        expect(daylightAt(ms), `ms ${ms} día 0`).toEqual(tint);
        expect(daylightAt(ms - DAY_MS), `ms ${ms} día -1`).toEqual(tint);
      }
    }
    expect(daylightAt(NIGHT_03_30)).toEqual(DEEP_NIGHT);
    expect(daylightAt(MIDNIGHT + 12 * 3_600_000)).toEqual(DAYLIGHT_DAY);
    expect(DAYLIGHT_DAY).toEqual({
      ra: 100,
      rb: 0,
      ga: 100,
      gb: 0,
      ba: 100,
      bb: 0,
    });
  });

  it("daylightMatrix is the Flash color transform", () => {
    // `Color.setTransform`: c' = c * a / 100 + b (0..255); la matriz de Pixi va en 0..1.
    // biome-ignore format: matriz 4x5 por filas
    expect(daylightMatrix(DEEP_NIGHT)).toEqual([
      0.7, 0, 0, 0, -38 / 255,
      0, 0.7, 0, 0, -10 / 255,
      0, 0, 1, 0, -5 / 255,
      0, 0, 0, 1, 0,
    ]);
    expect(daylightMatrix(DAYLIGHT_DAY)).toBeNull();
  });

  it("daylight ignored indoors", () => {
    expect(
      daylightFor({ serverMs: NIGHT_03_30, outdoor: false, enabled: true }),
    ).toEqual(DAYLIGHT_DAY);
    expect(
      daylightFor({ serverMs: NIGHT_03_30, outdoor: true, enabled: true }),
    ).toEqual(DEEP_NIGHT);
    // Sin `BT` todavía no se aplica nada (`MapsServersManager.as:162`).
    expect(
      daylightFor({ serverMs: null, outdoor: true, enabled: true }),
    ).toEqual(DAYLIGHT_DAY);
  });

  it("daylight disabled by setting", () => {
    expect(
      daylightFor({ serverMs: NIGHT_03_30, outdoor: true, enabled: false }),
    ).toEqual(DAYLIGHT_DAY);
  });
});
