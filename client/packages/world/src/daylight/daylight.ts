/**
 * Ciclo día/noche (sprint 30, T8): regla de `dofus.managers.NightManager` del Flash
 * (`docs/daynight.md`). Funciones puras; `WorldView.setDaylight` aplica el resultado.
 */

import { DAYLIGHT_DAY, type DaylightTint, NIGHT_SEQUENCE } from "./table";

/** `CustomDate.MS_PER_DAY` (`ank/utils/CustomDate.as:7`). */
const MS_PER_DAY = 86_400_000;

/**
 * Transformación de la hora del servidor `serverMs` (el valor de `BT`, que ya lleva +1 h):
 * milisegundos del día por las horas UTC (`CustomDate.getCurrentMillisInDay`, `CustomDate.as:40-46`)
 * y primer tramo con `ms < fin` (`NightManager.setState`, `NightManager.as:90-108`).
 */
export function daylightAt(serverMs: number): DaylightTint {
  const ms = ((serverMs % MS_PER_DAY) + MS_PER_DAY) % MS_PER_DAY;
  for (const [, end, tint] of NIGHT_SEQUENCE) {
    if (ms < end) return tint;
  }
  return DAYLIGHT_DAY;
}

/**
 * Lo que se aplica al mapa: la tabla solo con la opción activa, en un mapa exterior y con la hora
 * del servidor conocida; si no, la neutra (`NightManager.setReferenceTime`, `NightManager.as:40-52`,
 * y `MapsServersManager.as:162-165`).
 */
export function daylightFor(input: {
  serverMs: number | null;
  outdoor: boolean;
  enabled: boolean;
}): DaylightTint {
  if (!input.enabled || !input.outdoor || input.serverMs === null) {
    return DAYLIGHT_DAY;
  }
  return daylightAt(input.serverMs);
}

/** Misma transformación (las dos neutras o los seis valores iguales). */
export function sameDaylight(a: DaylightTint, b: DaylightTint): boolean {
  return (
    a.ra === b.ra &&
    a.rb === b.rb &&
    a.ga === b.ga &&
    a.gb === b.gb &&
    a.ba === b.ba &&
    a.bb === b.bb
  );
}

/**
 * Matriz 4x5 de `ColorMatrixFilter` de Pixi v8 (quinta columna en 0..1) para `tint`; `null` si es
 * la neutra (sin filtro, sin pasada de render).
 */
export function daylightMatrix(tint: DaylightTint): number[] | null {
  if (sameDaylight(tint, DAYLIGHT_DAY)) return null;
  // biome-ignore format: matriz 4x5 por filas
  return [
    tint.ra / 100, 0, 0, 0, tint.rb / 255,
    0, tint.ga / 100, 0, 0, tint.gb / 255,
    0, 0, tint.ba / 100, 0, tint.bb / 255,
    0, 0, 0, 1, 0,
  ];
}
