/**
 * Dirección -> símbolo de animación y espejo (sprint 13, T4). VERIFICADO-CLIENTE
 * `ank/battlefield/mc/Sprite.as:450-620` (`setAnim`). Lógica pura, sin Pixi.
 */

import type { SpriteMeta } from "@dc/assets-runtime";

/** Sufijo de export por dirección 0..7. */
export const DIR_SUFFIX: readonly string[] = [
  "S",
  "R",
  "F",
  "R",
  "S",
  "L",
  "B",
  "L",
];

/** Direcciones que se dibujan con espejo (`_xscale = -100`) salvo `noFlip`. */
export const MIRRORED_DIRS: ReadonlySet<number> = new Set([3, 4, 7]);

/** Capa de montura: el cuerpo (`""`), `_Back` (detrás del jinete) o `_Front` (delante). */
export type AnimLayer = "" | "_Back" | "_Front";

/**
 * `symbol = <anim><sufijo><capa>` con `anim` en minúsculas; `flipX` = dirección en
 * `MIRRORED_DIRS` y no `noFlip`.
 */
export function symbolFor(
  anim: string,
  dir: number,
  noFlip: boolean,
  layer: AnimLayer = "",
): { symbol: string; suffix: string; flipX: boolean } {
  const d = ((Math.trunc(dir) % 8) + 8) % 8;
  const suffix = DIR_SUFFIX[d] ?? "S";
  return {
    symbol: `${anim.toLowerCase()}${suffix}${layer}`,
    suffix,
    flipX: !noFlip && MIRRORED_DIRS.has(d),
  };
}

/**
 * Clave real de `meta.anims` que se dibuja: `<anim><suf><capa>` y, si no existe,
 * `static<suf><capa>` (búsqueda sin mayúsculas con `meta.animKeys`); si tampoco, `null` (no se
 * dibuja nada, como el Flash). `flipX` es siempre el de la dirección pedida.
 */
export function resolveSymbol(
  meta: Pick<SpriteMeta, "animKeys">,
  anim: string,
  dir: number,
  noFlip: boolean,
  layer: AnimLayer = "",
): { key: string; flipX: boolean } | null {
  const wanted = symbolFor(anim, dir, noFlip, layer);
  const key =
    meta.animKeys.get(wanted.symbol.toLowerCase()) ??
    meta.animKeys.get(
      symbolFor("static", dir, noFlip, layer).symbol.toLowerCase(),
    );
  return key === undefined ? null : { key, flipX: wanted.flipX };
}
