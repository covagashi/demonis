/**
 * Ayudas de texto del Kolizeum (sprints 44 y 45): nombres de división, títulos de temporada y
 * cambios de Elo. Los títulos no viajan por el cable: el servidor guarda la división y el id de
 * temporada y el cliente compone «Leyenda de noviembre de 2026» (`docs/pvp-fantasma.md`).
 */

import { t } from "../../i18n";
import { formatDate } from "../../i18n/format";

/** Ids de división, de Bronce a Leyenda. */
export const DIVISION_IDS: readonly number[] = [0, 1, 2, 3, 4, 5];

/** Clases del filtro de la clasificación: las 12 de Dofus y las 7 de Demonis. */
export const CLASS_FILTER_IDS: readonly number[] = [
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 21, 22, 23, 24, 25, 26, 27,
];

/** Nombre de la división (`Bronce`... `Leyenda`). */
export function divisionName(id: number): string {
  return t(`league.division.${id}`);
}

/** «noviembre de 2026» a partir de `2026-11`. */
export function seasonLabel(season: string): string {
  const [year, month] = season.split("-").map(Number);
  if (year === undefined || month === undefined) return season;
  return formatDate(Date.UTC(year, month - 1, 1), {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** «Leyenda de noviembre de 2026». */
export function seasonTitle(division: number, season: string): string {
  return t("league.title", {
    division: divisionName(division),
    season: seasonLabel(season),
  });
}

/** Cambio de Elo con signo explícito: `+12`, `-9`. */
export function formatChange(change: number): string {
  return change > 0 ? `+${change}` : String(change);
}
