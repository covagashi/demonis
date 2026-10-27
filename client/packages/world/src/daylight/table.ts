/**
 * Tabla del ciclo día/noche (sprint 30, T8; `docs/daynight.md`). Es `T.tz` del lang `timezones`
 * v1141 (`timezones_es_1141.swf`), que el Flash pasa a `NightManager.initialize`
 * (`dofus/Kernel.as:508-509`), copiada tal cual: `[inicio, fin, transformación]` en milisegundos
 * del día. No depende del lang en tiempo de ejecución: la familia no cambia entre versiones.
 */

/**
 * Transformación de color de Flash (`Color.setTransform`): por canal, `c * a / 100 + b` con `c` en
 * 0..255; `ra`/`ga`/`ba` en %, `rb`/`gb`/`bb` sumandos.
 */
export interface DaylightTint {
  ra: number;
  rb: number;
  ga: number;
  gb: number;
  ba: number;
  bb: number;
}

/** Transformación neutra: la de `Container.setColor(undefined)` (`ank/battlefield/mc/Container.as:104-118`). */
export const DAYLIGHT_DAY: Readonly<DaylightTint> = Object.freeze({
  ra: 100,
  rb: 0,
  ga: 100,
  gb: 0,
  ba: 100,
  bb: 0,
});

type Segment = readonly [start: number, end: number, tint: DaylightTint];

const seg = (
  start: number,
  end: number,
  ba: number,
  bb: number,
  ga: number,
  gb: number,
  ra: number,
  rb: number,
): Segment =>
  Object.freeze([start, end, Object.freeze({ ba, bb, ga, gb, ra, rb })]);

/** `T.tz` en el orden del lang (`ba`, `bb`, `ga`, `gb`, `ra`, `rb`). */
export const NIGHT_SEQUENCE: readonly Segment[] = Object.freeze([
  seg(0, 3600000, 100, 0, 100, 0, 100, 0),
  seg(3600000, 5400000, 98, -12, 99, -28, 98, -4),
  seg(5400000, 7200000, 99, -18, 100, -44, 99, -16),
  seg(7200000, 9000000, 100, -24, 100, -61, 100, -28),
  seg(9000000, 10800000, 100, -14, 85, -35, 85, -33),
  seg(10800000, 18000000, 100, -5, 70, -10, 70, -38),
  seg(18000000, 19800000, 96, 6, 76, -8, 76, -32),
  seg(19800000, 21600000, 91, 16, 81, -7, 81, -25),
  seg(21600000, 23400000, 87, 27, 87, -5, 87, -19),
  seg(23400000, 25200000, 94, 14, 94, -2, 94, -9),
  seg(25200000, 86400000, 100, 0, 100, 0, 100, 0),
]);
