/**
 * Rutas de arte de la ventana Logros (sprint 27, T6), relativas a `assets-out/demonis/`.
 *
 * Los `artworks/<n>.webp` del RC no siguen el índice de categoría: `1` es el banner ancho de la
 * tarjeta de resumen y las ilustraciones de cada categoría son `2` Progression, `4` Donjons / Boss,
 * `5` Monstres, `9` Méta-succès, `7` Métiers, `3` Exploration y `8` Demonis (comprobado a ojo contra
 * `Demonis/docs/screenshots/succes.png`). El sprint decía `artworks/<índice>`; no encaja con los
 * ficheros.
 */

import { ACHIEVEMENT_CATEGORY_SLUGS, achievementIconPath } from "@dc/game-core";

/** Ilustración de la tarjeta de cada categoría (índice de categoría -> `artworks/<n>`). */
const CATEGORY_ARTWORK: readonly number[] = [1, 2, 4, 5, 9, 7, 3, 8];

export interface AchievementArt {
  /** Base de `assets-out` con barra final; sin ella no hay imágenes. */
  assetsBaseUrl?: string | undefined;
  /** Rutas de `achievements/**` existentes (`achievementIconFiles(manifest)`). */
  iconFiles?: ReadonlySet<string> | undefined;
}

function url(art: AchievementArt, path: string): string | null {
  return art.assetsBaseUrl === undefined
    ? null
    : `${art.assetsBaseUrl}demonis/${path}`;
}

function known(art: AchievementArt, path: string): boolean {
  return art.iconFiles === undefined || art.iconFiles.has(path);
}

/** Ilustración de la tarjeta de la categoría `index` (0 = banner ancho de Síntesis). */
export function artworkUrl(art: AchievementArt, index: number): string | null {
  const n = CATEGORY_ARTWORK[index];
  if (n === undefined) return null;
  const path = `achievements/artworks/${n}.webp`;
  return known(art, path) ? url(art, path) : null;
}

/** Icono de 24 de la fila de categoría. */
export function categoryIconUrl(
  art: AchievementArt,
  index: number,
): string | null {
  const slug = ACHIEVEMENT_CATEGORY_SLUGS[index];
  if (slug === undefined) return null;
  const path = `achievements/category-icons/${slug}.webp`;
  return known(art, path) ? url(art, path) : null;
}

/** Icono de un logro: el propio (`sourceId`), el de monstruo o el de su categoría. */
export function entryIconUrl(
  art: AchievementArt,
  entry: { sourceId: number },
  category: number,
): string | null {
  if (art.iconFiles === undefined) return categoryIconUrl(art, category);
  const path = achievementIconPath(
    entry,
    category === 0 ? null : category,
    art.iconFiles,
  );
  return path === null ? null : url(art, path);
}

/** Medalla de la insignia de puntos y botón del cofre (icono del botón «Logros» del menú «+»). */
export function medalUrl(art: AchievementArt): string | null {
  return url(art, "commands/buttons/achievement.webp");
}

/** `coffre_recompenses.png` no existe en el RC: se usa el trofeo de la categoría «tous». */
export function chestUrl(art: AchievementArt): string | null {
  return categoryIconUrl(art, 0);
}
